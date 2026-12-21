function roundMoney(value) {
  const amount = Number(value);
  return Number.isFinite(amount) ? Math.round((amount + Number.EPSILON) * 100) / 100 : 0;
}

export function getNextScheduledEmi(loan) {
  const next = (loan?.schedule || []).find((row) => row.status !== 'paid');
  if (!next) return roundMoney(loan?.emiAmount || 0);
  return roundMoney(
    Math.max(0, (Number(next.principalComponent) || 0) - (Number(next.paidPrincipal) || 0))
      + Math.max(0, (Number(next.interestComponent) || 0) - (Number(next.paidInterest) || 0)),
  );
}

/**
 * Applies editable EMI values while keeping the scheduled principal allocation fixed.
 * The same helper is used by the browser preview and the authoritative loan API.
 */
export function applyEmiOverrides(calculation, overrides = {}) {
  const sourceRows = Array.isArray(calculation?.schedule) ? calculation.schedule : [];
  if (!sourceRows.length) return calculation;

  const rawEntries = Array.isArray(overrides)
    ? overrides.map((item) => [item?.installmentNo, item?.emiAmount])
    : Object.entries(overrides || {});
  const overrideMap = new Map();
  for (const [rawInstallmentNo, rawAmount] of rawEntries) {
    if (rawAmount === '' || rawAmount === null || rawAmount === undefined) continue;
    const installmentNo = Number(rawInstallmentNo);
    const parsedAmount = Number(rawAmount);
    if (!Number.isFinite(parsedAmount)) {
      throw new Error(`Installment ${installmentNo}: enter a valid EMI amount.`);
    }
    const emiAmount = roundMoney(parsedAmount);
    if (!Number.isInteger(installmentNo) || installmentNo < 1 || installmentNo > sourceRows.length) {
      throw new Error('An EMI override refers to an invalid installment.');
    }
    if (emiAmount < 0) {
      throw new Error(`Installment ${installmentNo}: EMI must be zero or greater.`);
    }
    overrideMap.set(installmentNo, emiAmount);
  }

  const principal = roundMoney(calculation.principal);
  const tenure = sourceRows.length;
  const repaymentType = calculation.repaymentType || 'emi';
  const interestType = calculation.interestType || 'flat';
  const periodsPerYear = calculation.frequency === 'weekly' ? 52 : calculation.frequency === 'daily' ? 365 : 12;
  const periodicRate = Math.max(0, Number(calculation.annualRate) || 0) / 100 / periodsPerYear;
  const baseFlatInterest = roundMoney(sourceRows.reduce((sum, row) => sum + (Number(row.interestComponent) || 0), 0));
  let remainingPrincipal = principal;
  let remainingFlatInterest = baseFlatInterest;

  const schedule = sourceRows.map((row, index) => {
    const installmentNo = Number(row.installmentNo) || index + 1;
    const isLast = index === sourceRows.length - 1;
    const openingBalance = roundMoney(remainingPrincipal);
    const originalPrincipal = roundMoney(Number(row.principalComponent) || 0);
    const principalComponent = repaymentType === 'interest_only'
      ? originalPrincipal
      : isLast ? openingBalance : roundMoney(principal / tenure);
    let calculatedInterest;
    if (interestType === 'reducing' && repaymentType !== 'interest_only') {
      calculatedInterest = roundMoney(openingBalance * periodicRate);
    } else if (interestType === 'flat' && repaymentType !== 'interest_only') {
      calculatedInterest = isLast ? remainingFlatInterest : roundMoney(baseFlatInterest / tenure);
    } else {
      calculatedInterest = roundMoney(Number(row.interestComponent) || 0);
    }
    remainingFlatInterest = roundMoney(Math.max(0, remainingFlatInterest - calculatedInterest));

    const calculatedEmiAmount = roundMoney(principalComponent + calculatedInterest);
    const hasOverride = overrideMap.has(installmentNo);
    const emiAmount = hasOverride ? overrideMap.get(installmentNo) : calculatedEmiAmount;
    if (emiAmount < principalComponent) {
      throw new Error(`Installment ${installmentNo}: EMI cannot be below its fixed principal of ₹${principalComponent.toFixed(2)}.`);
    }
    const interestComponent = hasOverride ? roundMoney(emiAmount - principalComponent) : calculatedInterest;
    const penaltyAmount = roundMoney(Number(row.penaltyAmount ?? row.penaltyDue) || 0);
    const closingBalance = roundMoney(Math.max(0, openingBalance - principalComponent));
    remainingPrincipal = closingBalance;

    return {
      ...row,
      openingBalance,
      principalComponent,
      calculatedInterestComponent: calculatedInterest,
      interestComponent,
      calculatedEmiAmount,
      emiAmount,
      emiOverridden: hasOverride,
      penaltyAmount,
      totalDueAmount: roundMoney(emiAmount + penaltyAmount),
      closingBalance,
    };
  });

  const totalInterest = roundMoney(schedule.reduce((sum, row) => sum + row.interestComponent, 0));
  const totalPayable = roundMoney(schedule.reduce((sum, row) => sum + row.emiAmount, 0));
  return {
    ...calculation,
    emiAmount: schedule[0]?.emiAmount || 0,
    calculatedEmiAmount: schedule[0]?.calculatedEmiAmount || 0,
    emiOverridden: Boolean(schedule[0]?.emiOverridden),
    fixedPrincipalPerInstallment: roundMoney(principal / tenure),
    totalInterest,
    totalPayable,
    schedule,
  };
}

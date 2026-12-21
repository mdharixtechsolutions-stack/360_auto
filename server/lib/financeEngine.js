/**
 * 360Auto — Pure Finance, Amortization, Payment Split, Foreclosure & Aging Engine
 * Pure ES Module JavaScript (shared between Web UI, Express API, and Mobile App).
 */

export function roundMoney(val) {
  const num = Number(val);
  if (!Number.isFinite(num)) return 0;
  return Math.round((num + Number.EPSILON) * 100) / 100;
}

export function getPeriodsPerYear(frequency = 'monthly') {
  if (frequency === 'weekly') return 52;
  if (frequency === 'daily') return 365;
  return 12;
}

export function addPeriod(startDateStr, offset, frequency = 'monthly') {
  const base = startDateStr ? new Date(startDateStr) : new Date();
  const d = new Date(Date.UTC(base.getUTCFullYear(), base.getUTCMonth(), base.getUTCDate()));
  if (frequency === 'weekly') {
    d.setUTCDate(d.getUTCDate() + offset * 7);
  } else if (frequency === 'daily') {
    d.setUTCDate(d.getUTCDate() + offset);
  } else {
    d.setUTCMonth(d.getUTCMonth() + offset);
  }
  return d.toISOString().slice(0, 10);
}

/**
 * Generates an EMI Amortization Schedule supporting Flat, Reducing, and Custom interest rates.
 */
export function calculateLoanSchedule({
  principal,
  annualRate,
  tenure,
  frequency = 'monthly',
  interestType = 'flat',
  interestTiming = 'post',
  repaymentType = 'emi',
  firstEmiDate,
  customEmi = null,
  processingFee = 0,
  docFee = 0,
  preInterestAmount = null,
}) {
  const P = Math.max(0, Number(principal) || 0);
  const rAnnual = Math.max(0, Number(annualRate) || 0);
  const n = Math.max(1, Math.floor(Number(tenure) || 1));
  const periodsPerYear = getPeriodsPerYear(frequency);
  const start = firstEmiDate || addPeriod(new Date().toISOString().slice(0, 10), 1, frequency);
  const processingFeeAmount = roundMoney(Math.max(0, Number(processingFee) || 0));
  const docFeeAmount = roundMoney(Math.max(0, Number(docFee) || 0));
  const roundEmi = (amount) => frequency === 'monthly' && repaymentType === 'emi'
    ? Math.round(amount)
    : roundMoney(amount);

  const schedule = [];
  let emiAmount = 0;
  let totalInterest = 0;

  if (repaymentType === 'interest_only') {
    const periodicRate = rAnnual / 100 / periodsPerYear;
    const interestDue = roundMoney(P * periodicRate);
    emiAmount = interestDue;
    totalInterest = roundMoney(interestDue * n);
    for (let i = 1; i <= n; i += 1) {
      const isLast = i === n;
      const principalPart = isLast ? roundMoney(P) : 0;
      const dueAmount = roundMoney(principalPart + interestDue);
      schedule.push({
        installmentNo: i,
        dueDate: addPeriod(start, i - 1, frequency),
        openingBalance: roundMoney(P),
        emiAmount: dueAmount,
        principalComponent: principalPart,
        interestComponent: interestDue,
        closingBalance: isLast ? 0 : roundMoney(P),
        status: 'upcoming',
        paidPrincipal: 0,
        paidInterest: 0,
        paidPenalty: 0,
        paidBounce: 0,
      });
    }
  } else if (interestType === 'flat') {
    const years = n / periodsPerYear;
    totalInterest = roundMoney(P * (rAnnual / 100) * years);
    const totalPayable = roundMoney(P + totalInterest);
    emiAmount = roundEmi(totalPayable / n);
    const principalPerPeriod = roundMoney(P / n);
    const wholeRupeeEmi = frequency === 'monthly' && repaymentType === 'emi';
    const flatInterestPerPeriod = roundMoney(totalInterest / n);

    let balance = P;
    let remainingInterest = totalInterest;

    for (let i = 1; i <= n; i += 1) {
      const isLast = i === n;
      const opening = roundMoney(balance);
      const principalPart = isLast
        ? roundMoney(balance)
        : wholeRupeeEmi ? principalPerPeriod : roundMoney(emiAmount - flatInterestPerPeriod);
      const interestPart = wholeRupeeEmi
        ? roundMoney(Math.max(0, emiAmount - principalPart))
        : isLast ? roundMoney(remainingInterest) : flatInterestPerPeriod;
      const dueAmount = roundMoney(principalPart + interestPart);
      balance = roundMoney(Math.max(0, balance - principalPart));
      remainingInterest = roundMoney(Math.max(0, remainingInterest - interestPart));

      schedule.push({
        installmentNo: i,
        dueDate: addPeriod(start, i - 1, frequency),
        openingBalance: opening,
        emiAmount: dueAmount,
        principalComponent: principalPart,
        interestComponent: interestPart,
        closingBalance: balance,
        status: 'upcoming',
        paidPrincipal: 0,
        paidInterest: 0,
        paidPenalty: 0,
        paidBounce: 0,
      });
    }
  } else if (interestType === 'custom' && customEmi && Number(customEmi) > 0) {
    const targetEmi = roundMoney(customEmi);
    const totalTarget = roundMoney(targetEmi * n);
    totalInterest = roundMoney(Math.max(0, totalTarget - P));
    emiAmount = targetEmi;
    const baseInterest = roundMoney(totalInterest / n);

    let balance = P;
    let remInt = totalInterest;

    for (let i = 1; i <= n; i += 1) {
      const isLast = i === n;
      const opening = roundMoney(balance);
      const interestPart = isLast ? roundMoney(remInt) : baseInterest;
      const principalPart = isLast ? roundMoney(balance) : roundMoney(Math.max(0, targetEmi - interestPart));
      const dueAmount = roundMoney(principalPart + interestPart);
      balance = roundMoney(Math.max(0, balance - principalPart));
      remInt = roundMoney(Math.max(0, remInt - interestPart));

      schedule.push({
        installmentNo: i,
        dueDate: addPeriod(start, i - 1, frequency),
        openingBalance: opening,
        emiAmount: dueAmount,
        principalComponent: principalPart,
        interestComponent: interestPart,
        closingBalance: balance,
        status: 'upcoming',
        paidPrincipal: 0,
        paidInterest: 0,
        paidPenalty: 0,
        paidBounce: 0,
      });
    }
  } else {
    // Standard Reducing Balance (PMT formula)
    const periodicRate = rAnnual / 100 / periodsPerYear;
    let exactEmi = 0;
    if (periodicRate === 0) {
      exactEmi = roundMoney(P / n);
    } else {
      const factor = Math.pow(1 + periodicRate, n);
      exactEmi = (P * periodicRate * factor) / (factor - 1);
    }
    emiAmount = roundEmi(exactEmi);
    const emiRoundingAdjustment = periodicRate > 0 && frequency === 'monthly' && repaymentType === 'emi'
      ? roundMoney(emiAmount - exactEmi)
      : 0;

    let balance = P;
    for (let i = 1; i <= n; i += 1) {
      const isLast = i === n;
      const opening = roundMoney(balance);
      const interestPart = roundMoney(opening * periodicRate + emiRoundingAdjustment);
      const principalPart = isLast ? roundMoney(balance) : roundMoney(Math.max(0, emiAmount - interestPart));
      const dueAmount = roundMoney(principalPart + interestPart);
      balance = roundMoney(Math.max(0, balance - principalPart));
      totalInterest = roundMoney(totalInterest + interestPart);

      schedule.push({
        installmentNo: i,
        dueDate: addPeriod(start, i - 1, frequency),
        openingBalance: opening,
        emiAmount: dueAmount,
        principalComponent: principalPart,
        interestComponent: interestPart,
        closingBalance: balance,
        status: 'upcoming',
        paidPrincipal: 0,
        paidInterest: 0,
        paidPenalty: 0,
        paidBounce: 0,
      });
    }
  }

  const defaultPreInterest = roundMoney(P * (rAnnual / 100) / 12);
  const preInterestDeducted = interestTiming === 'pre'
    ? roundMoney(preInterestAmount !== null && preInterestAmount !== undefined && preInterestAmount !== ''
      ? Math.max(0, Number(preInterestAmount) || 0)
      : defaultPreInterest)
    : 0;
  const finalSchedule = schedule;
  const finalEmiAmount = emiAmount;
  totalInterest = roundMoney(schedule.reduce((sum, row) => sum + row.interestComponent, 0));
  const totalPayable = roundMoney(schedule.reduce((sum, row) => sum + row.emiAmount, 0));
  const netDisbursedAmount = roundMoney(Math.max(0, P - preInterestDeducted - processingFeeAmount - docFeeAmount));
  return {
    principal: roundMoney(P),
    annualRate: rAnnual,
    tenure: n,
    frequency,
    interestType,
    interestTiming: interestTiming === 'pre' ? 'pre' : 'post',
    preInterestDeducted,
    processingFee: processingFeeAmount,
    docFee: docFeeAmount,
    netDisbursedAmount,
    repaymentType,
    emiAmount: finalEmiAmount,
    totalInterest,
    totalPayable,
    firstEmiDate: finalSchedule[0]?.dueDate || start,
    maturityDate: finalSchedule[finalSchedule.length - 1]?.dueDate || start,
    schedule: finalSchedule,
  };
}

/**
 * Waterfall payment auto-split:
 * 1. Bounce charges -> 2. OD/Penalty -> 3. Accrued Interest -> 4. Principal -> 5. Advance balance
 */
export function allocateReceiptPayment({
  amountReceived,
  bounceDue = 0,
  penaltyDue = 0,
  interestDue = 0,
  principalDue = 0,
  rebateWaiver = 0,
}) {
  let pool = roundMoney(Math.max(0, Number(amountReceived) || 0));
  const waiver = roundMoney(Math.max(0, Number(rebateWaiver) || 0));

  const bounceSplit = roundMoney(Math.min(pool, Math.max(0, Number(bounceDue) || 0)));
  pool = roundMoney(pool - bounceSplit);

  const effectivePenaltyDue = roundMoney(Math.max(0, (Number(penaltyDue) || 0) - waiver));
  const penaltySplit = roundMoney(Math.min(pool, effectivePenaltyDue));
  pool = roundMoney(pool - penaltySplit);

  const interestSplit = roundMoney(Math.min(pool, Math.max(0, Number(interestDue) || 0)));
  pool = roundMoney(pool - interestSplit);

  const principalSplit = roundMoney(Math.min(pool, Math.max(0, Number(principalDue) || 0)));
  pool = roundMoney(pool - principalSplit);

  const advanceCredit = roundMoney(Math.max(0, pool));

  return {
    amountReceived: roundMoney(Math.max(0, Number(amountReceived) || 0)),
    bounceSplit,
    penaltySplit,
    interestSplit,
    principalSplit,
    rebateWaiver: waiver,
    advanceCredit,
    totalAllocated: roundMoney(bounceSplit + penaltySplit + interestSplit + principalSplit + advanceCredit),
  };
}

/**
 * Foreclosure / Pre-closure settlement calculator.
 */
export function calculateForeclosureQuote({
  outstandingPrincipal,
  accruedInterest = 0,
  foreclosureChargePct = 4,
  odPenaltyDue = 0,
  bounceDue = 0,
  rebateWaiver = 0,
}) {
  const remPrincipal = roundMoney(Math.max(0, Number(outstandingPrincipal) || 0));
  const interest = roundMoney(Math.max(0, Number(accruedInterest) || 0));
  const penalty = roundMoney(Math.max(0, Number(odPenaltyDue) || 0));
  const bounce = roundMoney(Math.max(0, Number(bounceDue) || 0));
  const rebate = roundMoney(Math.max(0, Number(rebateWaiver) || 0));
  const foreclosureCharge = roundMoney(remPrincipal * (Math.max(0, Number(foreclosureChargePct) || 0) / 100));

  const grossAmount = roundMoney(remPrincipal + interest + penalty + bounce + foreclosureCharge);
  const netSettlement = roundMoney(Math.max(0, grossAmount - rebate));

  return {
    remainingPrincipal: remPrincipal,
    accruedInterest: interest,
    foreclosureCharge,
    odPenaltyDue: penalty,
    bounceDue: bounce,
    rebateWaiver: rebate,
    grossAmount,
    netSettlement,
  };
}

/**
 * Seizure & Auction Settlement Bill calculator.
 */
export function calculateAuctionSettlement({
  totalLoanDue,
  daysInYard,
  dailyYardRent = 150,
  towingCharges = 0,
  legalCharges = 0,
  auctionSaleAmount = 0,
}) {
  const yardRentTotal = roundMoney(Math.max(0, Number(daysInYard) || 0) * Math.max(0, Number(dailyYardRent) || 0));
  const towing = roundMoney(Math.max(0, Number(towingCharges) || 0));
  const legal = roundMoney(Math.max(0, Number(legalCharges) || 0));
  const loanDue = roundMoney(Math.max(0, Number(totalLoanDue) || 0));
  const totalRecoverable = roundMoney(loanDue + yardRentTotal + towing + legal);
  const sale = roundMoney(Math.max(0, Number(auctionSaleAmount) || 0));
  const netLossGain = roundMoney(sale - totalRecoverable);

  return {
    totalLoanDue: loanDue,
    yardRentTotal,
    towingCharges: towing,
    legalCharges: legal,
    totalRecoverable,
    auctionSaleAmount: sale,
    netLossGain,
    outcome: netLossGain >= 0 ? 'surplus' : 'shortfall',
  };
}

/**
 * Classifies Days Past Due (DPD) into aging buckets.
 */
export function getAgingBucket(dpdDays) {
  const d = Math.max(0, Number(dpdDays) || 0);
  if (d === 0) return 'Current';
  if (d <= 30) return '1-30 Days';
  if (d <= 60) return '31-60 Days';
  if (d <= 90) return '61-90 Days';
  return '90+ Days';
}

export function formatINR(amount) {
  const num = Number(amount) || 0;
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: 0,
  }).format(num);
}

export function formatINRExact(amount) {
  const num = Number(amount) || 0;
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(num);
}

export function buildUpiUri({ upiId, payeeName, amount, note }) {
  const safeUpi = encodeURIComponent(upiId || '360auto@upi');
  const safeName = encodeURIComponent(payeeName || '360Auto Finance');
  const safeAmt = roundMoney(amount).toFixed(2);
  const safeNote = encodeURIComponent(note || 'Vehicle Loan EMI Payment');
  return `upi://pay?pa=${safeUpi}&pn=${safeName}&am=${safeAmt}&cu=INR&tn=${safeNote}`;
}

export function buildWhatsAppLink(phone, message) {
  const digits = String(phone || '').replace(/[^\d]/g, '');
  const fullNumber = digits.length === 10 ? `91${digits}` : digits;
  return `https://wa.me/${fullNumber}?text=${encodeURIComponent(message || '')}`;
}

/**
 * Fixed Deposit (FD) maturity & periodic interest payout calculator.
 */
export function calculateFdMaturity({
  depositAmount,
  annualRate,
  tenureMonths,
  payoutFrequency = 'maturity',
  startDate,
}) {
  const P = roundMoney(Math.max(0, Number(depositAmount) || 0));
  const r = Math.max(0, Number(annualRate) || 0);
  const months = Math.max(1, Math.floor(Number(tenureMonths) || 1));
  const years = months / 12;
  const start = startDate || new Date().toISOString().slice(0, 10);
  const maturityDate = addPeriod(start, months, 'monthly');

  let totalInterest = 0;
  let periodicPayout = 0;
  let maturityAmount = P;

  if (payoutFrequency === 'monthly') {
    periodicPayout = roundMoney((P * (r / 100)) / 12);
    totalInterest = roundMoney(periodicPayout * months);
    maturityAmount = P;
  } else if (payoutFrequency === 'quarterly') {
    periodicPayout = roundMoney((P * (r / 100)) / 4);
    totalInterest = roundMoney(P * (r / 100) * years);
    maturityAmount = P;
  } else {
    // Cumulative FD compounded quarterly
    const quarters = 4 * years;
    const compounded = P * Math.pow(1 + r / 400, quarters);
    maturityAmount = roundMoney(compounded);
    totalInterest = roundMoney(Math.max(0, maturityAmount - P));
    periodicPayout = 0;
  }

  return {
    depositAmount: P,
    annualRate: r,
    tenureMonths: months,
    payoutFrequency,
    startDate: start,
    maturityDate,
    periodicPayout,
    totalInterest,
    maturityAmount,
    totalPayout: roundMoney(P + totalInterest),
  };
}

export function calculateInsuranceMargin(collected = 0, paid = 0) {
  const c = roundMoney(Math.max(0, Number(collected) || 0));
  const p = roundMoney(Math.max(0, Number(paid) || 0));
  return { collected: c, paid: p, margin: roundMoney(c - p) };
}

export function calculateSeizureMargin(customerRecoveryCharge = 0, staffBata = 0) {
  const c = roundMoney(Math.max(0, Number(customerRecoveryCharge) || 0));
  const b = roundMoney(Math.max(0, Number(staffBata) || 0));
  return { customerRecoveryCharge: c, staffBata: b, netMargin: roundMoney(c - b) };
}

/**
 * Converts an annual interest percentage (p.a.) into equivalent monthly %.
 */
export function annualToMonthlyRate(annualRate = 0) {
  const r = Math.max(0, Number(annualRate) || 0);
  return Number((r / 12).toFixed(4));
}

/**
 * Validates Cash / Bank / Split payment breakdown sums exactly to totalAmount.
 */
export function validateSplitAmounts(mode, totalAmount, cashAmount = 0, bankAmount = 0) {
  const total = roundMoney(Math.max(0, Number(totalAmount) || 0));
  if (total <= 0) {
    return {
      valid: false, cash: 0, bank: 0, cashAmount: 0, bankAmount: 0, diff: 0,
      error: 'Enter a valid amount greater than ₹0.',
    };
  }
  if (mode === 'cash') {
    return { valid: true, cash: total, bank: 0, cashAmount: total, bankAmount: 0, diff: 0, error: null };
  }
  if (mode === 'split') {
    const c = roundMoney(Math.max(0, Number(cashAmount) || 0));
    const b = roundMoney(Math.max(0, Number(bankAmount) || 0));
    const diff = roundMoney(total - (c + b));
    const ok = Math.abs(diff) <= 0.01;
    return {
      valid: ok,
      cash: c,
      bank: b,
      cashAmount: c,
      bankAmount: b,
      diff,
      error: ok ? null : `Cash + Bank must equal ${formatINR(total)} (diff: ${formatINR(Math.abs(diff))}).`,
    };
  }
  return { valid: true, cash: 0, bank: total, cashAmount: 0, bankAmount: total, diff: 0, error: null };
}

/**
 * Calculates next-day auto penalty for a missed installment.
 * Triggers starting DPD >= 1 (very next day after missed due date).
 */
export function calculateNextDayPenalty(installment, penaltyType = 'percentage', penaltyRate = 0, asOfDate = null) {
  if (!installment || installment.status === 'paid' || !installment.dueDate) {
    return { dpd: 0, penaltyAmount: 0 };
  }
  const ref = asOfDate ? new Date(`${String(asOfDate).slice(0, 10)}T00:00:00Z`) : new Date();
  const refUtc = Date.UTC(ref.getUTCFullYear(), ref.getUTCMonth(), ref.getUTCDate());
  const due = new Date(`${String(installment.dueDate).slice(0, 10)}T00:00:00Z`);
  const dueUtc = Date.UTC(due.getUTCFullYear(), due.getUTCMonth(), due.getUTCDate());
  const dpd = Math.floor((refUtc - dueUtc) / 86400000);
  if (dpd < 1) return { dpd: 0, penaltyAmount: 0 };

  const baseDue = roundMoney(
    Math.max(0, (Number(installment.emiAmount) || 0) - (Number(installment.paidPrincipal) || 0) - (Number(installment.paidInterest) || 0))
  );
  if (baseDue <= 0) return { dpd: 0, penaltyAmount: 0 };

  const rate = Math.max(0, Number(penaltyRate) || 0);
  if (penaltyType === 'fixed') {
    return { dpd, penaltyAmount: roundMoney(rate) };
  }
  // Percentage per 30-day cycle accrued daily starting day 1 overdue
  return { dpd, penaltyAmount: roundMoney(baseDue * (rate / 100) * (dpd / 30)) };
}

/**
 * Computes full Settlement payoff quote using the configured Settings Settlement %.
 */
export function calculateSettlementQuote({
  totalLoanAmount = 0,
  alreadyPaid = 0,
  outstandingPrincipal = null,
  settlementPct = 2.5,
  penaltyDue = 0,
  waiver = 0,
}) {
  const total = roundMoney(Math.max(0, Number(totalLoanAmount) || 0));
  const paid = roundMoney(Math.max(0, Number(alreadyPaid) || 0));
  const balPrincipal = roundMoney(
    outstandingPrincipal !== null && outstandingPrincipal !== undefined
      ? Math.max(0, Number(outstandingPrincipal) || 0)
      : Math.max(0, total - paid)
  );
  const pct = Math.max(0, Number(settlementPct) || 0);
  const settlementInterest = roundMoney(balPrincipal * (pct / 100));
  const penalty = roundMoney(Math.max(0, Number(penaltyDue) || 0));
  const lessWaiver = roundMoney(Math.max(0, Number(waiver) || 0));
  const grossSettlement = roundMoney(balPrincipal + settlementInterest + penalty);
  const finalSettlementAmount = roundMoney(Math.max(0, grossSettlement - lessWaiver));

  return {
    totalLoanAmount: total,
    alreadyPaid: paid,
    balancePrincipal: balPrincipal,
    settlementPct: pct,
    settlementInterest,
    penaltyDue: penalty,
    waiver: lessWaiver,
    grossSettlement,
    finalSettlementAmount,
  };
}

/**
 * Sums Indian currency denomination counts into total physical cash.
 */
export function calculateDenominationTotal(counts = {}) {
  const notes = [500, 200, 100, 50, 20, 10];
  const noteTotal = notes.reduce((sum, denom) => sum + denom * Math.max(0, Math.floor(Number(counts[denom]) || 0)), 0);
  const coins = roundMoney(Math.max(0, Number(counts.coins) || 0));
  return roundMoney(noteTotal + coins);
}

/**
 * Great-circle Haversine distance in kilometers between two { lat, lng } points.
 */
export function calculateHaversineKm(a, b) {
  if (!a || !b) return 0;
  const toRad = (deg) => (deg * Math.PI) / 180;
  const R = 6371;
  const dLat = toRad((Number(b.lat) || 0) - (Number(a.lat) || 0));
  const dLng = toRad((Number(b.lng) || 0) - (Number(a.lng) || 0));
  const lat1 = toRad(Number(a.lat) || 0);
  const lat2 = toRad(Number(b.lat) || 0);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(lat1) * Math.cos(lat2) * Math.sin(dLng / 2) ** 2;
  const c = 2 * Math.atan2(Math.sqrt(h), Math.sqrt(1 - h));
  return Math.round(R * c * 100) / 100;
}

/**
 * Classifies document expiry (RC, Insurance, FC, Permit) into 30/15/7-day alert levels.
 */
export function getExpiryAlertLevel(expiryDate, asOfDate = null) {
  if (!expiryDate) return { daysRemaining: null, level: 'none' };
  const ref = asOfDate ? new Date(`${String(asOfDate).slice(0, 10)}T00:00:00Z`) : new Date();
  const refUtc = Date.UTC(ref.getUTCFullYear(), ref.getUTCMonth(), ref.getUTCDate());
  const exp = new Date(`${String(expiryDate).slice(0, 10)}T00:00:00Z`);
  const expUtc = Date.UTC(exp.getUTCFullYear(), exp.getUTCMonth(), exp.getUTCDate());
  const days = Math.floor((expUtc - refUtc) / 86400000);
  if (days < 0) return { daysRemaining: days, level: 'expired' };
  if (days <= 7) return { daysRemaining: days, level: '7d' };
  if (days <= 15) return { daysRemaining: days, level: '15d' };
  if (days <= 30) return { daysRemaining: days, level: '30d' };
  return { daysRemaining: days, level: 'ok' };
}

export const LEDGER_CATEGORIES = [
  { id: 'Capital Account', label: 'Capital Amount', group: 'Capital', subGroup: 'Capital', color: 'violet' },
  { id: 'Bank Accounts', label: 'Bank Accounts', group: 'Asset', subGroup: 'Bank', color: 'cyan' },
  { id: 'Cash-in-Hand', label: 'Cash-in-Hand', group: 'Asset', subGroup: 'Cash', color: 'teal' },
  { id: 'Loans & Advances', label: 'Loans & Advances (Assets)', group: 'Asset', subGroup: 'Loans', color: 'blue' },
  { id: 'Fixed Deposits / Investor Capital', label: 'Fixed Deposits / Investor Capital', group: 'Liability', subGroup: 'Deposits', color: 'amber' },
  { id: 'Interest, Penalty & Fee Income', label: 'Interest, Penalty & Fee Income', group: 'Income', subGroup: 'Revenue', color: 'emerald' },
  { id: 'Seizing Bata, Insurance & Office Expenses', label: 'Seizing Bata, Insurance & Office Expenses', group: 'Expense', subGroup: 'Operating', color: 'rose' },
];

export function isDebitNormalGroup(group) {
  return group === 'Asset' || group === 'Expense';
}

/**
 * Recalculates an active loan schedule after adding a Top-Up principal amount.
 * Preserves already-paid installments and schedules the new combined balance across newTenure periods.
 */
export function calculateTopUpSchedule({
  currentLoan,
  topUpAmount,
  newAnnualRate = null,
  newTenure = null,
  interestType = null,
  interestTiming = null,
  firstNewDueDate = null,
}) {
  const extra = roundMoney(Math.max(0, Number(topUpAmount) || 0));
  if (!currentLoan || extra <= 0) {
    throw new Error('Valid active loan and positive top-up amount are required.');
  }
  const existingPrincipal = roundMoney(Math.max(0, Number(currentLoan.outstandingPrincipal) || 0));
  const combinedPrincipal = roundMoney(existingPrincipal + extra);
  const paidRows = (currentLoan.schedule || []).filter((r) => r.status === 'paid');
  const remainingCount = Math.max(1, (currentLoan.schedule || []).filter((r) => r.status !== 'paid').length);
  const resolvedTenure = Math.max(1, Math.floor(Number(newTenure) || remainingCount || 12));
  const resolvedRate = newAnnualRate !== null && newAnnualRate !== undefined && newAnnualRate !== ''
    ? Math.max(0, Number(newAnnualRate))
    : Math.max(0, Number(currentLoan.annualInterestRate) || 14);
  const resolvedType = interestType || currentLoan.interestType || 'flat';
  const resolvedTiming = interestTiming || currentLoan.interestTiming || 'post';
  const freq = currentLoan.frequency || 'monthly';
  const nextDueStart = firstNewDueDate || (currentLoan.schedule || []).find((r) => r.status !== 'paid')?.dueDate || addPeriod(new Date().toISOString().slice(0, 10), 1, freq);

  const recalc = calculateLoanSchedule({
    principal: combinedPrincipal,
    annualRate: resolvedRate,
    tenure: resolvedTenure,
    frequency: freq,
    interestType: resolvedType,
    interestTiming: resolvedTiming,
    repaymentType: currentLoan.repaymentType || 'emi',
    firstEmiDate: nextDueStart,
  });

  const reindexedNewRows = recalc.schedule.map((row, idx) => ({
    ...row,
    installmentNo: paidRows.length + idx + 1,
    status: idx === 0 ? 'due' : 'upcoming',
    isTopUpSegment: true,
  }));

  return {
    topUpAmount: extra,
    previousOutstandingPrincipal: existingPrincipal,
    newPrincipalAmount: roundMoney((Number(currentLoan.principalAmount) || 0) + extra),
    newOutstandingPrincipal: combinedPrincipal,
    newOutstandingInterest: resolvedTiming === 'pre' ? 0 : recalc.totalInterest,
    newEmiAmount: recalc.emiAmount,
    newAnnualRate: resolvedRate,
    newTenure: paidRows.length + reindexedNewRows.length,
    interestType: resolvedType,
    interestTiming: resolvedTiming,
    preInterestDeducted: recalc.preInterestDeducted,
    netTopUpDisbursed: resolvedTiming === 'pre' ? roundMoney(Math.max(0, extra - recalc.preInterestDeducted)) : extra,
    maturityDate: recalc.maturityDate,
    schedule: [...paidRows, ...reindexedNewRows],
  };
}

/**
 * Builds a chronological Debit/Credit running-balance statement for a specific ledger.
 */
export function computeLedgerStatement(ledger, vouchers = []) {
  if (!ledger) return { openingBalance: 0, totalDr: 0, totalCr: 0, closingBalance: 0, entries: [] };
  const isDrNormal = isDebitNormalGroup(ledger.group);
  const matching = (vouchers || [])
    .filter((v) => v.debitLedger === ledger.name || v.creditLedger === ledger.name)
    .slice()
    .sort((a, b) => String(a.date || '').localeCompare(String(b.date || '')) || String(a.id || '').localeCompare(String(b.id || '')));

  let totalDr = 0;
  let totalCr = 0;
  for (const v of matching) {
    const amt = roundMoney(Number(v.amount) || 0);
    if (v.debitLedger === ledger.name) totalDr = roundMoney(totalDr + amt);
    if (v.creditLedger === ledger.name) totalCr = roundMoney(totalCr + amt);
  }
  const currentBalance = roundMoney(Number(ledger.balance) || 0);
  const netMovement = isDrNormal ? roundMoney(totalDr - totalCr) : roundMoney(totalCr - totalDr);
  const openingBalance = roundMoney(currentBalance - netMovement);

  let running = openingBalance;
  const entries = matching.map((v) => {
    const amt = roundMoney(Number(v.amount) || 0);
    const debit = v.debitLedger === ledger.name ? amt : 0;
    const credit = v.creditLedger === ledger.name ? amt : 0;
    running = isDrNormal ? roundMoney(running + debit - credit) : roundMoney(running + credit - debit);
    return {
      id: v.id,
      voucherNo: v.voucherNo,
      date: v.date,
      branchId: v.branchId,
      type: v.type,
      contraLedger: debit > 0 ? v.creditLedger : v.debitLedger,
      narration: v.narration,
      debit,
      credit,
      runningBalance: running,
      balanceSide: running >= 0 ? (isDrNormal ? 'Dr' : 'Cr') : (isDrNormal ? 'Cr' : 'Dr'),
    };
  });

  return {
    openingBalance,
    totalDr,
    totalCr,
    closingBalance: currentBalance,
    isDrNormal,
    entries,
  };
}

/**
 * Verifies strict double-entry Trial Balance equality:
 * Total Dr (Assets + Expenses) === Total Cr (Liabilities + Capital + Income)
 */
export function verifyTrialBalance(ledgers = []) {
  let totalAssets = 0;
  let totalExpenses = 0;
  let totalLiabilities = 0;
  let totalCapital = 0;
  let totalIncome = 0;

  for (const l of ledgers) {
    const bal = roundMoney(Number(l.balance) || 0);
    if (l.group === 'Asset') totalAssets = roundMoney(totalAssets + bal);
    else if (l.group === 'Expense') totalExpenses = roundMoney(totalExpenses + bal);
    else if (l.group === 'Liability') totalLiabilities = roundMoney(totalLiabilities + bal);
    else if (l.group === 'Capital') totalCapital = roundMoney(totalCapital + bal);
    else if (l.group === 'Income') totalIncome = roundMoney(totalIncome + bal);
  }

  const totalDr = roundMoney(totalAssets + totalExpenses);
  const totalCr = roundMoney(totalLiabilities + totalCapital + totalIncome);
  const netProfit = roundMoney(totalIncome - totalExpenses);
  const diff = roundMoney(totalDr - totalCr);
  const balanceSheetDiff = roundMoney(totalAssets - (totalLiabilities + totalCapital + netProfit));

  return {
    totalAssets,
    totalExpenses,
    totalLiabilities,
    totalCapital,
    totalIncome,
    netProfit,
    totalDr,
    totalCr,
    diff,
    balanceSheetDiff,
    balanced: Math.abs(diff) < 0.01 && Math.abs(balanceSheetDiff) < 0.01,
  };
}

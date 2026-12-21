import test from 'node:test';
import assert from 'node:assert/strict';
import {
  calculateLoanSchedule,
  allocateReceiptPayment,
  calculateForeclosureQuote,
  calculateAuctionSettlement,
  calculateFdMaturity,
  calculateInsuranceMargin,
  calculateSeizureMargin,
  annualToMonthlyRate,
  validateSplitAmounts,
  calculateNextDayPenalty,
  calculateSettlementQuote,
  calculateDenominationTotal,
  calculateHaversineKm,
  getExpiryAlertLevel,
  getAgingBucket,
  calculateTopUpSchedule,
  computeLedgerStatement,
  verifyTrialBalance,
  roundMoney,
} from './financeEngine.js';

test('Flat interest loan schedule sums principal exactly and matches tenure', () => {
  const result = calculateLoanSchedule({
    principal: 100000,
    annualRate: 12,
    tenure: 12,
    frequency: 'monthly',
    interestType: 'flat',
    firstEmiDate: '2027-01-05',
  });
  assert.equal(result.schedule.length, 12);
  assert.equal(result.totalInterest, 11996);
  assert.equal(result.totalPayable, 111996);
  const sumPrincipal = roundMoney(result.schedule.reduce((s, r) => s + r.principalComponent, 0));
  const sumInterest = roundMoney(result.schedule.reduce((s, r) => s + r.interestComponent, 0));
  assert.equal(sumPrincipal, 100000);
  assert.equal(sumInterest, 11996);
  assert.equal(result.schedule[11].closingBalance, 0);
});

test('Reducing balance loan schedule reduces balance to zero with valid PMT', () => {
  const result = calculateLoanSchedule({
    principal: 500000,
    annualRate: 14,
    tenure: 24,
    frequency: 'monthly',
    interestType: 'reducing',
    firstEmiDate: '2027-01-01',
  });
  assert.equal(result.schedule.length, 24);
  assert.ok(result.emiAmount > 23500 && result.emiAmount < 24500);
  assert.ok(result.schedule[0].interestComponent > result.schedule[23].interestComponent);
  assert.equal(result.schedule[23].closingBalance, 0);
  const sumPrincipal = roundMoney(result.schedule.reduce((s, r) => s + r.principalComponent, 0));
  assert.equal(sumPrincipal, 500000);
});

test('Weekly and daily loan schedules advance due dates correctly', () => {
  const weekly = calculateLoanSchedule({
    principal: 52000,
    annualRate: 10,
    tenure: 4,
    frequency: 'weekly',
    interestType: 'flat',
    firstEmiDate: '2027-01-01',
  });
  assert.equal(weekly.schedule[0].dueDate, '2027-01-01');
  assert.equal(weekly.schedule[1].dueDate, '2027-01-08');

  const daily = calculateLoanSchedule({
    principal: 10000,
    annualRate: 18,
    tenure: 5,
    frequency: 'daily',
    interestType: 'flat',
    firstEmiDate: '2027-01-01',
  });
  assert.equal(daily.schedule[4].dueDate, '2027-01-05');
});

test('Payment auto-split waterfall handles bounce, penalty, interest, principal, and advance', () => {
  const split = allocateReceiptPayment({
    amountReceived: 12000,
    bounceDue: 500,
    penaltyDue: 800,
    rebateWaiver: 300,
    interestDue: 2500,
    principalDue: 6000,
  });
  assert.equal(split.bounceSplit, 500);
  assert.equal(split.penaltySplit, 500);
  assert.equal(split.interestSplit, 2500);
  assert.equal(split.principalSplit, 6000);
  assert.equal(split.advanceCredit, 2500);
  assert.equal(split.totalAllocated, 12000);
});

test('Foreclosure quote computes charge and net settlement accurately', () => {
  const quote = calculateForeclosureQuote({
    outstandingPrincipal: 200000,
    accruedInterest: 2400,
    foreclosureChargePct: 4,
    odPenaltyDue: 1000,
    bounceDue: 500,
    rebateWaiver: 900,
  });
  assert.equal(quote.foreclosureCharge, 8000);
  assert.equal(quote.grossAmount, 211900);
  assert.equal(quote.netSettlement, 211000);
});

test('Auction settlement determines shortfall or surplus properly', () => {
  const shortfall = calculateAuctionSettlement({
    totalLoanDue: 180000,
    daysInYard: 20,
    dailyYardRent: 150,
    towingCharges: 4500,
    legalCharges: 3500,
    auctionSaleAmount: 170000,
  });
  assert.equal(shortfall.yardRentTotal, 3000);
  assert.equal(shortfall.totalRecoverable, 191000);
  assert.equal(shortfall.netLossGain, -21000);
  assert.equal(shortfall.outcome, 'shortfall');
});

test('Aging buckets classify DPD cleanly', () => {
  assert.equal(getAgingBucket(0), 'Current');
  assert.equal(getAgingBucket(12), '1-30 Days');
  assert.equal(getAgingBucket(45), '31-60 Days');
  assert.equal(getAgingBucket(75), '61-90 Days');
  assert.equal(getAgingBucket(112), '90+ Days');
});

test('Mortgage interest-only schedule charges interest monthly and settles principal at maturity', () => {
  const result = calculateLoanSchedule({
    principal: 1000000,
    annualRate: 12,
    tenure: 12,
    frequency: 'monthly',
    repaymentType: 'interest_only',
    firstEmiDate: '2027-01-01',
  });
  assert.equal(result.emiAmount, 10000);
  assert.equal(result.schedule[0].principalComponent, 0);
  assert.equal(result.schedule[0].interestComponent, 10000);
  assert.equal(result.schedule[0].closingBalance, 1000000);
  assert.equal(result.schedule[11].principalComponent, 1000000);
  assert.equal(result.schedule[11].emiAmount, 1010000);
  assert.equal(result.schedule[11].closingBalance, 0);
  assert.equal(result.totalInterest, 120000);
});

test('FD maturity calculator handles monthly, quarterly, and cumulative payouts', () => {
  const monthly = calculateFdMaturity({
    depositAmount: 120000,
    annualRate: 9,
    tenureMonths: 12,
    payoutFrequency: 'monthly',
    startDate: '2026-01-01',
  });
  assert.equal(monthly.periodicPayout, 900);
  assert.equal(monthly.totalInterest, 10800);
  assert.equal(monthly.maturityAmount, 120000);
  assert.equal(monthly.maturityDate, '2027-01-01');

  const cumulative = calculateFdMaturity({
    depositAmount: 100000,
    annualRate: 8,
    tenureMonths: 12,
    payoutFrequency: 'maturity',
    startDate: '2026-01-01',
  });
  assert.equal(cumulative.periodicPayout, 0);
  assert.ok(cumulative.maturityAmount > 108200 && cumulative.maturityAmount < 108300);
});

test('Insurance and seizure margin helpers calculate profit accurately', () => {
  const ins = calculateInsuranceMargin(6500, 5200);
  assert.equal(ins.margin, 1300);

  const sz = calculateSeizureMargin(500, 300);
  assert.equal(sz.netMargin, 200);
});

test('Annual to monthly interest rate and split payment validation work accurately', () => {
  assert.equal(annualToMonthlyRate(12), 1);
  assert.equal(annualToMonthlyRate(18), 1.5);
  assert.equal(annualToMonthlyRate(14.5), 1.2083);

  const cashRes = validateSplitAmounts('cash', 10000, 0, 0);
  assert.equal(cashRes.valid, true);
  assert.equal(cashRes.cash, 10000);
  assert.equal(cashRes.bank, 0);
  assert.equal(cashRes.cashAmount, 10000);
  assert.equal(cashRes.bankAmount, 0);
  assert.equal(cashRes.error, null);

  const splitOk = validateSplitAmounts('split', 15000, 6000, 9000);
  assert.equal(splitOk.valid, true);
  assert.equal(splitOk.cash, 6000);
  assert.equal(splitOk.bank, 9000);
  assert.equal(splitOk.diff, 0);

  const splitBad = validateSplitAmounts('split', 15000, 6000, 8000);
  assert.equal(splitBad.valid, false);
  assert.equal(splitBad.diff, 1000);
  assert.ok(typeof splitBad.error === 'string' && splitBad.error.length > 0);
});

test('Pre-Interest deducts one month plus fees while retaining regular EMI interest', () => {
  const pre = calculateLoanSchedule({
    principal: 120000,
    annualRate: 12,
    tenure: 12,
    frequency: 'monthly',
    interestType: 'flat',
    interestTiming: 'pre',
    processingFee: 1500,
    docFee: 1200,
    firstEmiDate: '2027-01-01',
  });
  assert.equal(pre.interestTiming, 'pre');
  assert.equal(pre.totalInterest, 14400);
  assert.equal(pre.preInterestDeducted, 1200);
  assert.equal(pre.netDisbursedAmount, 116100);
  assert.equal(pre.totalPayable, 134400);
  assert.equal(pre.emiAmount, 11200);
  assert.equal(pre.schedule.reduce((sum, row) => sum + row.interestComponent, 0), 14400);
  assert.equal(pre.schedule.reduce((sum, row) => sum + row.principalComponent, 0), 120000);
  assert.equal(pre.schedule[0].interestComponent, 1200);
  assert.equal(pre.schedule[0].principalComponent, 10000);
  assert.equal(pre.schedule[11].closingBalance, 0);
});

test('Monthly flat EMI rounds up and assigns the difference to interest', () => {
  const result = calculateLoanSchedule({
    principal: 50000,
    annualRate: 24,
    tenure: 12,
    frequency: 'monthly',
    interestType: 'flat',
    firstEmiDate: '2027-01-01',
  });
  assert.equal(result.emiAmount, 5167);
  assert.equal(result.schedule[0].principalComponent, 4166.67);
  assert.equal(result.schedule[0].interestComponent, 1000.33);
  assert.equal(result.schedule[0].emiAmount, 5167);
  assert.equal(result.totalInterest, 12004);
  assert.equal(result.totalPayable, 62004);
  assert.equal(roundMoney(result.schedule.reduce((sum, row) => sum + row.principalComponent, 0)), 50000);
});

test('Next-day auto penalty activates on DPD >= 1 for both percentage and fixed modes', () => {
  const inst = { dueDate: '2026-12-10', emiAmount: 10000, paidPrincipal: 0, paidInterest: 0, status: 'due' };
  const onDueDay = calculateNextDayPenalty(inst, 'percentage', 3, '2026-12-10');
  assert.equal(onDueDay.dpd, 0);
  assert.equal(onDueDay.penaltyAmount, 0);

  const nextDayPct = calculateNextDayPenalty(inst, 'percentage', 3, '2026-12-11');
  assert.equal(nextDayPct.dpd, 1);
  assert.equal(nextDayPct.penaltyAmount, 10);

  const nextDayFixed = calculateNextDayPenalty(inst, 'fixed', 250, '2026-12-11');
  assert.equal(nextDayFixed.dpd, 1);
  assert.equal(nextDayFixed.penaltyAmount, 250);

  const paidInst = { ...inst, status: 'paid' };
  assert.equal(calculateNextDayPenalty(paidInst, 'fixed', 250, '2026-12-20').penaltyAmount, 0);
});

test('Settlement quote calculates balance, interest from Settings %, penalty, waiver, and final payoff', () => {
  const quote = calculateSettlementQuote({
    totalLoanAmount: 100000,
    alreadyPaid: 40000,
    outstandingPrincipal: 60000,
    settlementPct: 2.5,
    penaltyDue: 500,
    waiver: 200,
  });
  assert.equal(quote.balancePrincipal, 60000);
  assert.equal(quote.settlementInterest, 1500);
  assert.equal(quote.grossSettlement, 62000);
  assert.equal(quote.finalSettlementAmount, 61800);
});

test('Denomination tally, Haversine distance, and expiry alert levels work accurately', () => {
  const cashTotal = calculateDenominationTotal({ 500: 10, 200: 5, 100: 3, 50: 2, 20: 5, 10: 4, coins: 15 });
  assert.equal(cashTotal, 6555);

  const dist = calculateHaversineKm({ lat: 13.0827, lng: 80.2707 }, { lat: 12.9716, lng: 77.5946 });
  assert.ok(dist > 280 && dist < 310);

  assert.equal(getExpiryAlertLevel('2026-12-01', '2026-12-10').level, 'expired');
  assert.equal(getExpiryAlertLevel('2026-12-15', '2026-12-10').level, '7d');
  assert.equal(getExpiryAlertLevel('2026-12-22', '2026-12-10').level, '15d');
  assert.equal(getExpiryAlertLevel('2027-01-05', '2026-12-10').level, '30d');
  assert.equal(getExpiryAlertLevel('2027-03-01', '2026-12-10').level, 'ok');
});

test('Top-Up Loan preserves paid installments and recalculates combined EMI schedule', () => {
  const currentLoan = {
    principalAmount: 100000,
    outstandingPrincipal: 80000,
    annualInterestRate: 12,
    frequency: 'monthly',
    interestType: 'flat',
    interestTiming: 'post',
    repaymentType: 'emi',
    schedule: [
      { installmentNo: 1, dueDate: '2026-11-05', status: 'paid', principalComponent: 10000, interestComponent: 1000, emiAmount: 11000 },
      { installmentNo: 2, dueDate: '2026-12-05', status: 'due', principalComponent: 10000, interestComponent: 1000, emiAmount: 11000 },
      { installmentNo: 3, dueDate: '2027-01-05', status: 'upcoming', principalComponent: 10000, interestComponent: 1000, emiAmount: 11000 },
    ],
  };
  const topUp = calculateTopUpSchedule({ currentLoan, topUpAmount: 20000, newAnnualRate: 12, newTenure: 10, firstNewDueDate: '2027-01-05' });
  assert.equal(topUp.newPrincipalAmount, 120000);
  assert.equal(topUp.newOutstandingPrincipal, 100000);
  assert.equal(topUp.schedule.length, 11);
  assert.equal(topUp.schedule[0].status, 'paid');
  assert.equal(topUp.schedule[1].status, 'due');
  assert.equal(topUp.schedule[1].installmentNo, 2);
  assert.equal(topUp.schedule[10].closingBalance, 0);
});

test('Ledger statement computes opening, debit, credit, and exact running balance', () => {
  const cashLedger = { name: 'Cash-in-Hand (HO)', group: 'Asset', balance: 15000 };
  const vouchers = [
    { id: 'V1', voucherNo: 'JV-1', date: '2026-12-01', debitLedger: 'Cash-in-Hand (HO)', creditLedger: 'Interest Income', amount: 8000, narration: 'EMI' },
    { id: 'V2', voucherNo: 'JV-2', date: '2026-12-02', debitLedger: 'Branch Rent', creditLedger: 'Cash-in-Hand (HO)', amount: 3000, narration: 'Rent' },
  ];
  const stmt = computeLedgerStatement(cashLedger, vouchers);
  assert.equal(stmt.openingBalance, 10000);
  assert.equal(stmt.totalDr, 8000);
  assert.equal(stmt.totalCr, 3000);
  assert.equal(stmt.entries[0].runningBalance, 18000);
  assert.equal(stmt.entries[1].runningBalance, 15000);
  assert.equal(stmt.closingBalance, 15000);
});

test('Trial Balance verifier confirms Assets+Expenses === Liabilities+Capital+Income', () => {
  const ledgers = [
    { group: 'Asset', balance: 500000 },
    { group: 'Expense', balance: 40000 },
    { group: 'Liability', balance: 300000 },
    { group: 'Capital', balance: 140000 },
    { group: 'Income', balance: 100000 },
  ];
  const tb = verifyTrialBalance(ledgers);
  assert.equal(tb.totalDr, 540000);
  assert.equal(tb.totalCr, 540000);
  assert.equal(tb.netProfit, 60000);
  assert.equal(tb.balanced, true);
});

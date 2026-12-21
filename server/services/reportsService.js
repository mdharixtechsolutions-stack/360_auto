import { getExpiryAlertLevel, roundMoney, verifyTrialBalance } from '../lib/financeEngine.js';
import { readReportState } from '../repositories/reportsRepository.js';
import { getNextScheduledEmi } from '../../shared/emiSchedule.js';

export function buildSummary(state) {
  const db = readReportState(state);
  const today = new Date().toISOString().slice(0, 10);
  const activeLoans = db.loans.filter((l) => ['active', 'overdue'].includes(l.status));
  const activeVehicleLoans = activeLoans.filter((l) => l.loanType === 'vehicle');
  const activeMortgageLoans = activeLoans.filter((l) => l.loanType === 'mortgage');
  const totalLoanAmount = roundMoney(db.loans.filter((l) => l.status !== 'rejected').reduce((s, l) => s + l.principalAmount, 0));

  const todayReceipts = db.receipts.filter((r) => r.receiptDate === today);
  const todayPrincipal = roundMoney(todayReceipts.reduce((s, r) => s + (r.principalSplit || 0), 0));
  const todayInterest = roundMoney(todayReceipts.reduce((s, r) => s + (r.interestSplit || 0), 0));
  const todayPenalty = roundMoney(todayReceipts.reduce((s, r) => s + (r.penaltySplit || 0) + (r.bounceSplit || 0), 0));
  const todayCash = roundMoney(todayReceipts.reduce((s, r) => {
    if (r.paymentMode === 'cash') return s + (r.amountReceived || 0);
    if (r.paymentMode === 'split') return s + (Number(r.cashAmount) || 0);
    return s;
  }, 0));
  const todayUpiBank = roundMoney(todayReceipts.reduce((s, r) => {
    if (r.paymentMode === 'split') return s + (Number(r.bankAmount) || 0);
    if (r.paymentMode !== 'cash') return s + (r.amountReceived || 0);
    return s;
  }, 0));
  const todaySplit = roundMoney(todayReceipts.filter((r) => r.paymentMode === 'split').reduce((s, r) => s + (r.amountReceived || 0), 0));

  const overdueLoans = activeLoans.filter((l) => l.dpdDays > 0 || l.status === 'overdue');
  const pendingDuesAmount = roundMoney(
    overdueLoans.reduce((s, l) => s + getNextScheduledEmi(l) + l.odPenaltyDue + l.bounceChargesDue, 0)
  );
  const keyPendingCount = db.loans.filter(
    (l) => l.loanType === 'vehicle' && ['active', 'overdue', 'seized'].includes(l.status) && l.vehicle && !l.vehicle.duplicateKeySubmitted
  ).length;
  const docPendingCount = db.loans.filter(
    (l) => (Array.isArray(l.missingDocs) && l.missingDocs.length > 0)
      || (l.loanType === 'vehicle' && l.vehicle?.rcStatus === 'pending')
      || (l.loanType === 'mortgage' && l.mortgage?.docHandoverStatus === 'pending')
  ).length;
  const seizedCount = db.seizures.filter((s) => s.status === 'in_yard').length;

  const cashLedger = db.ledgers.find((l) => l.subGroup === 'Cash');
  const bankBalance = roundMoney(db.ledgers.filter((l) => l.subGroup === 'Bank').reduce((s, l) => s + l.balance, 0));

  const alerts = [];
  for (const l of overdueLoans) {
    const cust = db.customers.find((c) => c.id === l.customerId);
    alerts.push({
      id: `ALT-OD-${l.id}`,
      severity: l.dpdDays > 30 ? 'critical' : 'warning',
      title: `Overdue ${l.loanType === 'mortgage' ? 'Mortgage' : 'Vehicle'} EMI · ${l.dpdDays}d DPD`,
      detail: `${l.loanNo} · ${cust?.fullName || ''} · Due ₹${Math.round(getNextScheduledEmi(l) + l.odPenaltyDue + l.bounceChargesDue).toLocaleString('en-IN')}`,
      targetView: l.loanType === 'mortgage' ? 'pending-mortgage' : 'pending-vehicle',
    });
  }
  if (keyPendingCount > 0) {
    alerts.push({
      id: 'ALT-KEYS',
      severity: 'warning',
      title: `${keyPendingCount} Duplicate Key(s) Pending`,
      detail: 'Active vehicle loans awaiting duplicate key submission',
      targetView: 'pending-keys',
    });
  }
  if (docPendingCount > 0) {
    alerts.push({
      id: 'ALT-DOCS',
      severity: 'warning',
      title: `${docPendingCount} Loan(s) With Missing Docs`,
      detail: 'Pending RC, HP endorsement, Insurance, or original Title Deeds',
      targetView: 'pending-docs',
    });
  }
  const todayLoans = db.loans.filter((l) => l.disbursementDate === today && l.status !== 'rejected');
  const todayLoansCount = todayLoans.length;
  const todayLoansAmount = roundMoney(todayLoans.reduce((s, l) => s + (l.principalAmount || 0), 0));
  const todayFollowupsCount = (db.followups || []).filter((f) => f.ptpDate === today).length;
  const todayDuesAmount = roundMoney(
    activeLoans.reduce((s, l) => {
      const dueRow = (l.schedule || []).find((r) => r.status !== 'paid' && r.dueDate === today);
      return s + (dueRow ? dueRow.emiAmount : 0);
    }, 0)
  );
  const pendingListCount = overdueLoans.length + keyPendingCount + docPendingCount;
  const pendingApprovalsCount = (db.backdatedApprovals || []).filter((a) => a.status === 'pending').length;
  const syncConflictsCount = (db.syncConflicts || []).filter((c) => c.status === 'open').length;

  const nowMs = Date.now();
  let expiryAlertsCount = 0;
  for (const l of db.loans) {
    if (l.loanType === 'vehicle' && l.vehicle) {
      const checks = [
        ['Insurance', l.vehicle.insuranceExpiry],
        ['FC', l.vehicle.fcExpiry],
        ['Permit', l.vehicle.permitExpiry],
      ];
      for (const [label, dt] of checks) {
        if (!dt) continue;
        const { daysRemaining, level } = getExpiryAlertLevel(dt, today);
        if (['expired', '7d', '15d', '30d'].includes(level)) {
          expiryAlertsCount += 1;
          alerts.push({
            id: `ALT-${label.toUpperCase()}-${l.id}`,
            severity: level === 'expired' || level === '7d' ? 'critical' : 'warning',
            title: `${label} ${daysRemaining < 0 ? 'Expired' : `Expiring in ${daysRemaining}d`}`,
            detail: `${l.vehicle.regNo} · ${l.vehicle.brand} ${l.vehicle.model}`,
            targetView: 'pending-expiry',
          });
        }
      }
    }
  }

  const closedLoans = db.loans.filter((l) => ['closed', 'foreclosed'].includes(l.status));
  const closedLoansCount = closedLoans.length;
  const closedLoansAmount = roundMoney(closedLoans.reduce((s, l) => s + (Number(l.principalAmount) || 0), 0));
  const principalBalance = roundMoney(activeLoans.reduce((s, l) => s + (Number(l.outstandingPrincipal) || 0), 0));
  const interestReceivable = roundMoney(activeLoans.reduce((s, l) => s + (Number(l.outstandingInterest) || 0), 0));
  const fds = db.fixedDeposits || [];
  const activeFds = fds.filter((f) => f.status === 'active');
  const closedFds = fds.filter((f) => f.status !== 'active');
  const activeFdCount = activeFds.length;
  const activeFdAmount = roundMoney(activeFds.reduce((s, f) => s + (Number(f.depositAmount) || 0), 0));
  const closedFdCount = closedFds.length;
  const closedFdAmount = roundMoney(closedFds.reduce((s, f) => s + (Number(f.depositAmount) || 0), 0));
  const trialBalance = verifyTrialBalance(db.ledgers || []);

  return {
    activeTotalCount: activeLoans.length,
    activeVehicleCount: activeVehicleLoans.length,
    activeMortgageCount: activeMortgageLoans.length,
    closedLoansCount,
    closedLoansAmount,
    principalBalance,
    interestReceivable,
    activeFdCount,
    activeFdAmount,
    closedFdCount,
    closedFdAmount,
    trialBalance,
    totalLoanAmount,
    todayPrincipal,
    todayInterest,
    todayPenalty,
    todayCollectionTotal: roundMoney(todayPrincipal + todayInterest + todayPenalty),
    todayCash,
    todayUpiBank,
    todaySplit,
    todayReceiptsCount: todayReceipts.length,
    todayLoansCount,
    todayLoansAmount,
    todayFollowupsCount,
    todayDuesAmount,
    pendingDuesCount: overdueLoans.length,
    pendingDuesAmount,
    pendingListCount,
    keyPendingCount,
    docPendingCount,
    seizedCount,
    expiryAlertsCount,
    pendingApprovalsCount,
    syncConflictsCount,
    cashInHand: roundMoney(cashLedger?.balance || 0),
    bankBalance,
    alerts,
  };
}

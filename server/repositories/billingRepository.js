import { getRequestScope } from '../lib/requestScope.js';

export function findLedgerByName(state, name, branchId, bookType) {
  const scope = getRequestScope();
  const activeBranchId = String(branchId || scope?.branchId || '');
  const activeBookType = bookType || scope?.bookType || 'accounted';
  return (state.ledgers || []).find(
    (ledger) => ledger.name === name
      && (!activeBranchId || String(ledger.branchId || activeBranchId) === activeBranchId)
      && (ledger.bookType || 'accounted') === activeBookType,
  ) || null;
}

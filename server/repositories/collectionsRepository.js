import { getRequestScope } from '../lib/requestScope.js';

function isInActiveScope(record, scope) {
  if (!scope) return true;
  return String(record?.branchId || '') === String(scope.branchId)
    && (record.bookType || 'accounted') === scope.bookType;
}

export function findCollectionReplay(state, clientUuid) {
  if (!clientUuid) return null;
  const scope = getRequestScope();
  const receipt = (state.receipts || []).find((item) => (
    item.clientUuid === clientUuid || item.client_uuid === clientUuid
  ) && isInActiveScope(item, scope));
  if (receipt) {
    return {
      kind: 'receipt',
      receipt,
      loan: (state.loans || []).find((item) => item.id === receipt.loanId && isInActiveScope(item, scope)) || null,
    };
  }

  const conflict = (state.syncConflicts || []).find((item) => item.clientUuid === clientUuid && isInActiveScope(item, scope));
  if (conflict) return { kind: 'conflict', item: conflict };

  const approval = (state.backdatedApprovals || []).find((item) => item.clientUuid === clientUuid && isInActiveScope(item, scope));
  if (approval) return { kind: 'approval', item: approval };

  return null;
}

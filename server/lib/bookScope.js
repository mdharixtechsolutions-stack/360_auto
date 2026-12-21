export const BUSINESS_COLLECTIONS = [
  'locations', 'agents', 'dealers', 'customers', 'loans', 'fixedDeposits',
  'seizures', 'receipts', 'ledgers', 'vouchers', 'attendance', 'salarySlips',
  'followups', 'dayEndClosings', 'blacklist', 'bounces', 'cashHandovers',
  'investors', 'backdatedApprovals', 'syncConflicts', 'routeStops', 'syncQueue',
  'auditLogs',
];

export const BRANCH_COLLECTIONS = [...BUSINESS_COLLECTIONS, 'users', 'loginHistory'];

const BUSINESS_COLLECTION_SET = new Set(BUSINESS_COLLECTIONS);
const LEDGER_TYPES = ['accounted', 'unaccounted'];

function ledgerImpact(ledger, amount, isDebit) {
  const normalDebit = ['Asset', 'Expense'].includes(ledger.group);
  return isDebit === normalDebit ? amount : -amount;
}

function scopeLedgerBooks(state, fallbackBranchId, fallbackBookType) {
  const accounts = state.ledgers || [];
  if (!accounts.length) return false;
  if (accounts.some((account) => account.branchId || account.bookType)) {
    let changed = false;
    const branches = (state.branches || []).filter(
      (branch) => String(branch.status || 'active').toLowerCase() === 'active',
    );
    const branchIds = branches.map((branch) => String(branch.id));
    if (!branchIds.length) branchIds.push(fallbackBranchId);
    const templates = new Map();
    for (const account of accounts) {
      if (!account.branchId || !account.bookType) {
        account.branchId = account.branchId || fallbackBranchId;
        account.bookType = account.bookType === 'unaccounted' ? 'unaccounted' : fallbackBookType;
        changed = true;
      }
      if (!templates.has(account.name)) templates.set(account.name, account);
    }
    const existing = new Set(accounts.map(
      (account) => `${account.branchId}|${account.bookType}|${account.name}`,
    ));
    for (const branchId of branchIds) {
      for (const bookType of LEDGER_TYPES) {
        for (const [name, template] of templates) {
          const key = `${branchId}|${bookType}|${name}`;
          if (existing.has(key)) continue;
          accounts.push({
            ...template,
            id: `${template.id}-${branchId}-${bookType}`,
            branchId,
            bookType,
            balance: 0,
          });
          existing.add(key);
          changed = true;
        }
      }
    }
    return changed;
  }

  const branches = (state.branches || []).filter(
    (branch) => String(branch.status || 'active').toLowerCase() === 'active',
  );
  const branchIds = branches.map((branch) => String(branch.id));
  if (!branchIds.length) branchIds.push(fallbackBranchId);
  const initialBranchId = branchIds.includes(fallbackBranchId) ? fallbackBranchId : branchIds[0];
  const totalVoucherImpact = new Map(accounts.map((account) => [account.name, 0]));

  for (const voucher of state.vouchers || []) {
    const amount = Number(voucher.amount) || 0;
    const debit = accounts.find((account) => account.name === voucher.debitLedger);
    const credit = accounts.find((account) => account.name === voucher.creditLedger);
    if (debit) totalVoucherImpact.set(debit.name, totalVoucherImpact.get(debit.name) + ledgerImpact(debit, amount, true));
    if (credit) totalVoucherImpact.set(credit.name, totalVoucherImpact.get(credit.name) + ledgerImpact(credit, amount, false));
  }

  const scopedAccounts = new Map();
  for (const branchId of branchIds) {
    for (const bookType of LEDGER_TYPES) {
      for (const account of accounts) {
        const openingBalance = Number(account.balance || 0) - totalVoucherImpact.get(account.name);
        const copy = {
          ...account,
          id: `${account.id}-${branchId}-${bookType}`,
          branchId,
          bookType,
          balance: bookType === 'accounted' && branchId === initialBranchId ? openingBalance : 0,
        };
        scopedAccounts.set(`${branchId}|${bookType}|${account.name}`, copy);
      }
    }
  }

  for (const voucher of state.vouchers || []) {
    const branchId = String(voucher.branchId || initialBranchId);
    const bookType = voucher.bookType === 'unaccounted' ? 'unaccounted' : 'accounted';
    const amount = Number(voucher.amount) || 0;
    const debit = scopedAccounts.get(`${branchId}|${bookType}|${voucher.debitLedger}`);
    const credit = scopedAccounts.get(`${branchId}|${bookType}|${voucher.creditLedger}`);
    if (debit) debit.balance += ledgerImpact(debit, amount, true);
    if (credit) credit.balance += ledgerImpact(credit, amount, false);
  }
  state.ledgers = [...scopedAccounts.values()];
  return true;
}

export function effectiveBookType(record) {
  return record?.bookType === 'unaccounted' ? 'unaccounted' : 'accounted';
}

export function hasUnaccountedPermission(user) {
  if (!user) return false;
  const override = user.customPermissions?.accountingBooks?.unaccounted;
  if (['superadmin', 'admin'].includes(user.roleSlug)) return override === true;
  if (typeof override === 'boolean') return override;
  return user.permissions?.accountingBooks?.unaccounted === true;
}

export function allowedBranchesForUser(state, user) {
  const activeBranches = (state.branches || []).filter(
    (branch) => String(branch.status || 'active').toLowerCase() === 'active',
  );
  if (['superadmin', 'admin'].includes(user?.roleSlug)) return activeBranches;

  const allowedIds = new Set(
    Array.isArray(user?.allowedBranchIds) && user.allowedBranchIds.length
      ? user.allowedBranchIds.map(String)
      : [String(user?.branchId || '')],
  );
  return activeBranches.filter((branch) => allowedIds.has(String(branch.id)));
}

export function normalizeBusinessState(state, defaultScope = {}) {
  const fallbackBranchId = String(defaultScope.branchId || state.branches?.[0]?.id || 'BR-1');
  const fallbackBookType = defaultScope.bookType === 'unaccounted' ? 'unaccounted' : 'accounted';
  const loansById = new Map((state.loans || []).map((loan) => [String(loan.id), loan]));
  const customersById = new Map((state.customers || []).map((customer) => [String(customer.id), customer]));
  let changed = scopeLedgerBooks(state, fallbackBranchId, fallbackBookType);

  for (const collection of BUSINESS_COLLECTIONS) {
    if (!Array.isArray(state[collection])) continue;
    for (const record of state[collection]) {
      if (!record.bookType) {
        record.bookType = fallbackBookType;
        changed = true;
      } else if (!['accounted', 'unaccounted'].includes(record.bookType)) {
        record.bookType = fallbackBookType;
        changed = true;
      }

      if (!record.branchId) {
        const linkedLoan = record.loanId ? loansById.get(String(record.loanId)) : null;
        const linkedCustomer = record.customerId ? customersById.get(String(record.customerId)) : null;
        record.branchId = linkedLoan?.branchId || linkedCustomer?.branchId || fallbackBranchId;
        changed = true;
      }
    }
  }
  for (const record of [...(state.users || []), ...(state.loginHistory || [])]) {
    if (record.branchId) continue;
    const user = record.userId ? (state.users || []).find((item) => String(item.id) === String(record.userId)) : null;
    record.branchId = user?.branchId || fallbackBranchId;
    changed = true;
  }
  return changed;
}

function isRecordInScope(record, collection, scope, sqlRecordIds) {
  if (!record || typeof record !== 'object') return true;
  if (BUSINESS_COLLECTION_SET.has(collection)) {
    if (effectiveBookType(record) !== scope.bookType) return false;
    if (String(record.branchId || '') !== String(scope.branchId || '')) return false;
    const collectionIds = sqlRecordIds?.get(collection);
    if (collectionIds && !collectionIds.has(String(record.id))) return false;
    return true;
  }
  if (BRANCH_COLLECTIONS.includes(collection) && record.branchId
    && String(record.branchId) !== String(scope.branchId)) return false;
  return true;
}

export function filterStateForScope(state, scope, sqlRecordIds = null) {
  const filtered = { ...state };
  for (const collection of [...BUSINESS_COLLECTIONS, 'users', 'loginHistory']) {
    if (Array.isArray(state[collection])) {
      filtered[collection] = state[collection].filter(
        (record) => isRecordInScope(record, collection, scope, sqlRecordIds),
      );
    }
  }
  return filtered;
}

export function filterApiPayload(payload, scope) {
  if (Array.isArray(payload)) {
    return payload
      .filter((record) => {
        if (!record || typeof record !== 'object') return true;
        if (record.bookType && effectiveBookType(record) !== scope.bookType) return false;
        return !record.branchId || String(record.branchId) === String(scope.branchId);
      })
      .map((record) => filterApiPayload(record, scope));
  }
  if (!payload || typeof payload !== 'object') return payload;

  if (payload.bookType && effectiveBookType(payload) !== scope.bookType) return null;
  if (payload.branchId && String(payload.branchId) !== String(scope.branchId)) return null;

  return Object.fromEntries(
    Object.entries(payload).map(([key, value]) => [key, filterApiPayload(value, scope)]),
  );
}

function findScopedRecord(state, id) {
  if (!id) return null;
  for (const collection of BRANCH_COLLECTIONS) {
    const found = (state[collection] || []).find((record) => String(record.id) === String(id));
    if (found) return { collection, record: found };
  }
  return null;
}

export function requestTargetsInScope(req, state, scope) {
  const paramRecord = findScopedRecord(state, req.params?.id);
  if (paramRecord && !isRecordInScope(paramRecord.record, paramRecord.collection, scope)) return false;

  const inspectReferences = (value) => {
    if (!value || typeof value !== 'object') return true;
    if (Array.isArray(value)) return value.every(inspectReferences);
    for (const [key, child] of Object.entries(value)) {
      if (/^(?:loan|customer|fd|receipt|voucher|seizure|staff|user|account|ledger).*Id$/i.test(key) && typeof child === 'string') {
        const record = findScopedRecord(state, child);
        if (record && !isRecordInScope(record.record, record.collection, scope)) return false;
      }
      if (!inspectReferences(child)) return false;
    }
    return true;
  };
  return inspectReferences(req.body);
}

export function applyMutationScope(req, scope) {
  if (!['POST', 'PUT', 'PATCH'].includes(req.method) || !req.body || typeof req.body !== 'object') return;
  if (req.path.startsWith('/api/master/branches') || req.path === '/api/auth/context') return;
  const apply = (value) => {
    if (!value || typeof value !== 'object') return;
    if (Array.isArray(value)) {
      value.forEach(apply);
      return;
    }
    if (Object.prototype.hasOwnProperty.call(value, 'branchId')) value.branchId = scope.branchId;
    if (Object.prototype.hasOwnProperty.call(value, 'bookType')) value.bookType = scope.bookType;
    Object.values(value).forEach(apply);
  };
  apply(req.body);
  req.body.branchId = scope.branchId;
  req.body.bookType = scope.bookType;
}

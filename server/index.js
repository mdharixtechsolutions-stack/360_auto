import 'dotenv/config';
import express from 'express';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createServer as createViteServer } from 'vite';
import {
  checkDatabaseHealth,
  closeMySqlPool,
  generateDocNumber,
  initializeMySqlStore,
  logAudit,
  logLogin,
  nextId,
  getScopedRecordIds,
  serializeDatabaseWrite,
  waitForPendingSave,
  withTransaction,
} from './db/mysql.js';
import { pool } from './db/pool.js';
import { getState, persistState } from './repositories/stateRepository.js';
import { hashPassword, verifyPassword } from './lib/cryptoAuth.js';
import { buildSummary } from './services/reportsService.js';
import { sanitizeUser, resolveLoginBranch, issueAuthTokens, refreshAuthSession } from './services/authService.js';
import { findUserById, findUserByIdentifier, listActiveBranches } from './repositories/authRepository.js';
import { getLoan, calculateLoanPlan, calculateTopUpPlan } from './services/loansService.js';
import { resolveCollectionReplay, allocateCollection } from './services/collectionsService.js';
import { resolvePaymentAmounts, resolvePortfolioLedger, settlementAmountMatchesQuote } from './services/billingService.js';
import { postJournalEntry, reverseJournalEntry } from './services/accountsService.js';
import {
  getSeizure,
  calculateSeizureSettlement,
  resolveSeizurePaymentCorrection,
} from './services/seizureService.js';
import { resolveFdMaturityClose } from './services/fdService.js';
import { validateConfig } from './config.js';
import { authenticate } from './middleware/auth.js';
import { authorize, requireRoles } from './middleware/rbac.js';
import { decodeCompanyLogoDataUrl } from './lib/companyLogo.js';
import { generateBranchCode } from '../shared/branchCode.js';
import { formatApkSize, inspectApkDirectory, isSafeHttpsUrl } from './lib/apkRelease.js';
import {
  createImportedLoanRecords,
  getLoanImportReferences,
  validateLoanImportRows,
} from './services/loanImportService.js';
import {
  normalizeVehicleCondition,
  normalizeVehicleLoanFields,
  validateVehicleLoanFields,
} from './lib/vehicleLoan.js';
import {
  allowedBranchesForUser,
  BUSINESS_COLLECTIONS,
  filterApiPayload,
  filterStateForScope,
  normalizeBusinessState,
} from './lib/bookScope.js';
import {
  calculateForeclosureQuote,
  calculateSettlementQuote,
  calculateDenominationTotal,
  calculateFdMaturity,
  roundMoney,
} from './lib/financeEngine.js';
import {
  INDIAN_STATES,
  normalizeAadhaar,
  normalizePan,
  formatVehicleRegistration,
  STATE_REGISTRATION_FORMATS,
  validateAadhaar,
  validateIndianMobile,
  validatePan,
  validateVehicleRegistration,
} from '../shared/indianValidation.js';
import { applyEmiOverrides } from '../shared/emiSchedule.js';

export const app = express();
const PORT = Number(process.env.PORT || 3000);
const DEMO_MODE_ENABLED = false;
const DEFAULT_ADMIN_USERNAME = 'admin123';
const DEFAULT_ADMIN_PASSWORD = '123456';
const SERVER_DIR = path.dirname(fileURLToPath(import.meta.url));
const UPLOADS_DIR = path.join(SERVER_DIR, 'uploads');

function isValidIsoDate(value) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const parsed = new Date(`${value}T00:00:00.000Z`);
  return Number.isFinite(parsed.getTime()) && parsed.toISOString().slice(0, 10) === value;
}
function readDateRange(query) {
  const fromDate = String(query.fromDate || '').trim();
  const toDate = String(query.toDate || '').trim();
  if ((fromDate && !isValidIsoDate(fromDate)) || (toDate && !isValidIsoDate(toDate))) {
    return { error: 'Date filters must use valid YYYY-MM-DD values.' };
  }
  if (fromDate && toDate && fromDate > toDate) {
    return { error: 'The start date must be on or before the end date.' };
  }
  return { fromDate, toDate };
}

function parseJsonPayload(value) {
  if (typeof value !== 'string') return value;
  return JSON.parse(value);
}

async function validateScopedLoanImport(connection, rawRows, scope, defaultLoanType) {
  if (!Array.isArray(rawRows) || rawRows.length === 0 || rawRows.length > 500) {
    return validateLoanImportRows(rawRows, { defaultLoanType });
  }
  const { customerIds, loanNumbers } = getLoanImportReferences(rawRows);
  const knownCustomerIds = new Set();
  const existingLoanNumbers = new Set();

  if (customerIds.length) {
    const placeholders = customerIds.map(() => '?').join(', ');
    const [customers] = await connection.execute(
      `SELECT id FROM customers WHERE branch_id = ? AND book_type = ? AND id IN (${placeholders})`,
      [scope.branchId, scope.bookType, ...customerIds],
    );
    customers.forEach((customer) => knownCustomerIds.add(String(customer.id)));
  }
  if (loanNumbers.length) {
    const placeholders = loanNumbers.map(() => '?').join(', ');
    const [loans] = await connection.execute(
      `SELECT loan_no AS loanNo FROM loans WHERE branch_id = ? AND book_type = ? AND loan_no IN (${placeholders}) FOR UPDATE`,
      [scope.branchId, scope.bookType, ...loanNumbers],
    );
    loans.forEach((loan) => existingLoanNumbers.add(String(loan.loanNo).toLowerCase()));
  }

  return validateLoanImportRows(rawRows, {
    customerIds: knownCustomerIds,
    existingLoanNumbers,
    defaultLoanType,
  });
}

app.use(express.json({ limit: '10mb' }));
app.use('/uploads', express.static(UPLOADS_DIR, {
  dotfiles: 'deny',
  index: false,
  maxAge: '1d',
}));
app.use((req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  next();
});
app.use((req, res, next) => {
  const sendJson = res.json.bind(res);
  res.json = (body) => {
    const scopedBody = req.user && !['/api/state', '/api/auth/context'].includes(req.path)
      ? filterApiPayload(body, req.scope)
      : body;
    return waitForPendingSave()
    .then(() => sendJson(scopedBody))
    .catch((error) => {
      console.error(`MySQL transaction failed: ${error.message}`);
      if (res.headersSent) return res;
      res.status(500);
      return sendJson({ error: 'Database transaction failed.' });
    });
  };
  next();
});

// ---------------------------------------------------------------------------
// AUTH ROUTES
// ---------------------------------------------------------------------------
app.get('/api/auth/status', (req, res) => {
  res.json({ demoModeEnabled: DEMO_MODE_ENABLED, adminConfigured: true });
});

app.get('/api/public/branding', (req, res) => {
  const company = getState().company || {};
  res.setHeader('Cache-Control', 'no-store');
  res.json({
    name: company.name || '360Auto Finance',
    logoUrl: company.logoUrl || '',
  });
});

app.get('/api/auth/branches', (req, res) => {
  const db = getState();
  const activeBranches = listActiveBranches(db)
    .map((b) => ({
      id: b.id,
      code: b.code,
      name: b.name,
      status: b.status || 'active',
    }));
  res.json({ branches: activeBranches });
});

app.post('/api/auth/setup', (req, res) => {
  const db = getState();
  if (process.env.ADMIN_BOOTSTRAP_PASSCODE?.trim() || db.meta.adminClaimed || db.users.some((user) => ['superadmin', 'admin'].includes(user.roleSlug))) {
    return res.status(409).json({ error: 'Admin password already configured.' });
  }
  const { passcode, branchId } = req.body || {};
  if (!passcode || String(passcode).trim().length < 6) {
    return res.status(400).json({ error: 'Password must be at least 6 characters.' });
  }
  const admin = db.users.find((u) => u.roleSlug === 'superadmin' || u.roleSlug === 'admin');
  const { branch, error: branchErr } = resolveLoginBranch(db, branchId, admin?.branchId, admin);
  if (branchErr) return res.status(400).json({ error: branchErr });
  db.meta.adminClaimed = true;
  if (admin) admin.passwordHash = hashPassword(String(passcode).trim());
  const branchScopedAdmin = { ...admin, activeBranchId: branch?.id || admin.branchId };
  logAudit(branchScopedAdmin, { moduleKey: 'settings', action: 'UPDATE', entity: 'Admin Auth', details: `Claimed superadmin password${branch ? ` · Branch ${branch.code}` : ''}` });
  logLogin(branchScopedAdmin, 'Initial Setup', `Web Desktop${branch ? ` · ${branch.code}` : ''}`, 'success');
  persistState();
  const safeUser = {
    ...sanitizeUser(admin),
    branchId: branch?.id || admin.branchId,
    activeBranchId: branch?.id || admin.branchId,
    activeBranchCode: branch?.code || '',
    activeBranchName: branch?.name || '',
  };
  const tokens = issueAuthTokens(admin, branch, false);
  res.json({
    ...tokens,
    user: safeUser,
    branch,
  });
});

app.post('/api/auth/login', (req, res) => {
  const db = getState();
  const { email, username, password, branchId } = req.body || {};
  const identifier = String(username || email || '').trim().toLowerCase();
  const user = identifier === DEFAULT_ADMIN_USERNAME
    ? db.users.find((candidate) => ['superadmin', 'admin'].includes(candidate.roleSlug))
    : findUserByIdentifier(db, identifier);
  if (!user) return res.status(401).json({ error: 'Invalid credentials.' });
  if (user.isLocked) return res.status(403).json({ error: 'Account locked by Administrator.' });
  const { branch, error: branchErr } = resolveLoginBranch(db, branchId, user.branchId, user);
  if (branchErr) return res.status(400).json({ error: branchErr });
  const envPass = process.env.ADMIN_BOOTSTRAP_PASSCODE?.trim();
  const isSuper = user.roleSlug === 'superadmin' || user.roleSlug === 'admin';
  const ok = (isSuper && identifier === DEFAULT_ADMIN_USERNAME && password === DEFAULT_ADMIN_PASSWORD)
    || (isSuper && envPass && password === envPass)
    || (isSuper && user.passwordHash && verifyPassword(password, user.passwordHash));
  if (!ok) {
    logLogin({ ...user, activeBranchId: branch?.id || user.branchId }, 'Password / JWT', `Web Desktop${branch ? ` · ${branch.code}` : ''}`, 'failed');
    persistState();
    return res.status(401).json({ error: 'Invalid username or password.' });
  }
  const branchScopedUser = { ...user, activeBranchId: branch?.id || user.branchId };
  logAudit(branchScopedUser, { moduleKey: 'staff', action: 'LOGIN', entity: user.email, details: `Signed in via credentials${branch ? ` · Branch ${branch.code}` : ''}` });
  logLogin(branchScopedUser, 'Password / JWT', `Web Desktop${branch ? ` · ${branch.code}` : ''}`, 'success');
  persistState();
  const safeUser = {
    ...sanitizeUser(user),
    branchId: branch?.id || user.branchId,
    activeBranchId: branch?.id || user.branchId,
    activeBranchCode: branch?.code || '',
    activeBranchName: branch?.name || '',
  };
  const tokens = issueAuthTokens(user, branch, false);
  res.json({
    ...tokens,
    user: safeUser,
    branch,
  });
});

app.post('/api/auth/demo-session', authenticate, (req, res) => {
  if (!['superadmin', 'admin'].includes(req.user.roleSlug)) {
    return res.status(403).json({ error: 'Only an administrator can switch role previews.' });
  }
  const db = getState();
  const targetRole = req.body?.roleSlug === 'admin' ? 'superadmin' : (req.body?.roleSlug === 'agent' ? 'collection_staff' : req.body?.roleSlug);
  const user = db.users.find((u) => u.roleSlug === targetRole && !u.isLocked) || db.users[0];
  const { branch, error: branchErr } = resolveLoginBranch(db, req.body?.branchId, user.branchId, user);
  if (branchErr) return res.status(400).json({ error: branchErr });
  logLogin({ ...user, activeBranchId: branch?.id || user.branchId }, 'Demo Session', `Web Preview${branch ? ` · ${branch.code}` : ''}`, 'success');
  persistState();
  const safeUser = {
    ...sanitizeUser(user),
    branchId: branch?.id || user.branchId,
    activeBranchId: branch?.id || user.branchId,
    activeBranchCode: branch?.code || '',
    activeBranchName: branch?.name || '',
  };
  const tokens = issueAuthTokens(user, branch, true);
  res.json({
    ...tokens,
    user: safeUser,
    branch,
  });
});

app.post('/api/auth/refresh', (req, res) => {
  const session = refreshAuthSession(req.body?.refreshToken, getState());
  if (!session) return res.status(401).json({ error: 'Refresh token is invalid or expired.' });
  return res.json(session);
});

app.post('/api/auth/context', authenticate, (req, res) => {
  const db = getState();
  const requestedBranchId = String(req.body?.branchId || req.user.activeBranchId);
  if (!req.user.allowedBranchIds.includes(requestedBranchId)) {
    return res.status(403).json({ error: 'The selected branch is not assigned to this user.' });
  }
  const bookType = req.body?.bookType === 'unaccounted' ? 'unaccounted' : 'accounted';
  if (bookType === 'unaccounted' && !req.user.canAccessUnaccounted) {
    return res.status(403).json({ error: 'Unaccounted books are not authorized for this user.' });
  }
  const user = findUserById(db, req.user.id);
  const branch = db.branches.find((item) => String(item.id) === requestedBranchId);
  if (!user || !branch || String(branch.status || 'active').toLowerCase() !== 'active') {
    return res.status(400).json({ error: 'The selected branch is invalid or inactive.' });
  }
  const tokens = issueAuthTokens(user, branch, req.user.demo, bookType);
  return res.json({ ...tokens, branch, bookType });
});

// ---------------------------------------------------------------------------
// FULL ERP STATE
// ---------------------------------------------------------------------------
app.get('/api/state', authenticate, async (req, res) => {
  const db = getState();
  let sqlRecordIds;
  try {
    await waitForPendingSave();
    sqlRecordIds = await getScopedRecordIds(req.scope.branchId, req.scope.bookType);
  } catch (error) {
    console.error(`Unable to query records for the active scope: ${error.message}`);
    return res.status(500).json({ error: 'Unable to load records for the active branch and book.' });
  }
  const scopedState = filterStateForScope(db, req.scope, sqlRecordIds);
  const allowedBranches = allowedBranchesForUser(db, findUserById(db, req.user.id));
  res.json({
    user: req.user,
    company: db.company,
    settings: db.settings,
    branches: allowedBranches,
    allowedBranches,
    activeBranchId: req.scope.branchId,
    bookType: req.scope.bookType,
    allowedBookTypes: req.user.canAccessUnaccounted ? ['accounted', 'unaccounted'] : ['accounted'],
    locations: scopedState.locations,
    vehicleCatalog: db.vehicleCatalog,
    agents: scopedState.agents,
    dealers: scopedState.dealers,
    roles: db.roles,
    users: scopedState.users.map(sanitizeUser),
    attendance: scopedState.attendance || [],
    salarySlips: scopedState.salarySlips || [],
    loginHistory: (scopedState.loginHistory || []).slice(0, 120),
    customers: scopedState.customers,
    loans: scopedState.loans,
    fixedDeposits: scopedState.fixedDeposits || [],
    receipts: scopedState.receipts,
    seizures: scopedState.seizures,
    followups: scopedState.followups,
    ledgers: scopedState.ledgers,
    vouchers: scopedState.vouchers,
    dayEndClosings: scopedState.dayEndClosings,
    templates: db.templates,
    auditLogs: (scopedState.auditLogs || []).slice(0, 80),
    syncQueue: scopedState.syncQueue,
    blacklist: scopedState.blacklist || [],
    bounces: scopedState.bounces || [],
    cashHandovers: scopedState.cashHandovers || [],
    investors: scopedState.investors || [],
    backdatedApprovals: scopedState.backdatedApprovals || [],
    syncConflicts: scopedState.syncConflicts || [],
    routeStops: scopedState.routeStops || [],
    mobileAppConfig: db.mobileAppConfig || {},
    appReleases: db.appReleases || [],
    summary: buildSummary(scopedState),
  });
});

// ---------------------------------------------------------------------------
// MASTER MODULE (Branches, Locations, Vehicle, Agent, Dealer)
// ---------------------------------------------------------------------------
app.post('/api/master/branches', authenticate, authorize('master', 'create'), (req, res) => {
  const db = getState();
  const { name, address, phone, status = 'active' } = req.body || {};
  if (!String(name || '').trim()) return res.status(400).json({ error: 'Branch name is required.' });
  const code = generateBranchCode(name, db.branches);
  const branch = { id: nextId('BR'), name: String(name).trim(), code, address: address || '', phone: phone || '', status };
  db.branches.push(branch);
  logAudit(req.user, { moduleKey: 'master', action: 'CREATE', entity: branch.code, details: `Added branch ${name}` });
  persistState();
  res.status(201).json({ branch });
});

app.put('/api/master/branches/:id', authenticate, authorize('master', 'edit'), (req, res) => {
  const db = getState();
  const branch = db.branches.find((b) => b.id === req.params.id);
  if (!branch) return res.status(404).json({ error: 'Branch not found.' });
  const nextName = req.body.name ?? branch.name;
  const nameChanged = String(nextName).trim() !== String(branch.name).trim();
  Object.assign(branch, {
    name: nextName,
    code: nameChanged ? generateBranchCode(nextName, db.branches, branch.id) : branch.code,
    address: req.body.address ?? branch.address,
    phone: req.body.phone ?? branch.phone,
    status: req.body.status ?? branch.status,
  });
  persistState();
  res.json({ branch });
});

app.delete('/api/master/branches/:id', authenticate, authorize('master', 'delete'), (req, res) => {
  const db = getState();
  db.branches = db.branches.filter((b) => b.id !== req.params.id);
  persistState();
  res.json({ ok: true });
});

app.post('/api/master/locations', authenticate, authorize('master', 'create'), (req, res) => {
  const db = getState();
  const { branchId = 'BR-1', state, district, city, taluk, place, area = '', status = 'active' } = req.body || {};
  if (!state || !district || !city || !taluk || !place) {
    return res.status(400).json({ error: 'State, District, City, Taluk, and Place are required.' });
  }
  const loc = { id: nextId('LOC'), branchId, state, district, city, taluk, place, area, pincode: '', status };
  db.locations.push(loc);
  logAudit(req.user, { moduleKey: 'master', action: 'CREATE', entity: place, details: `Added location ${state} -> ${district} -> ${city} -> ${taluk} -> ${place}` });
  persistState();
  res.status(201).json({ location: loc });
});

app.put('/api/master/locations/:id', authenticate, authorize('master', 'edit'), (req, res) => {
  const db = getState();
  const loc = db.locations.find((l) => l.id === req.params.id);
  if (!loc) return res.status(404).json({ error: 'Location not found.' });
  Object.assign(loc, {
    branchId: req.body.branchId ?? loc.branchId,
    state: req.body.state ?? loc.state,
    district: req.body.district ?? loc.district,
    city: req.body.city ?? loc.city,
    taluk: req.body.taluk ?? loc.taluk,
    place: req.body.place ?? loc.place,
    area: req.body.area ?? loc.area ?? '',
    pincode: req.body.pincode ?? loc.pincode,
    status: req.body.status ?? loc.status,
  });
  delete loc.targetDaily;
  persistState();
  res.json({ location: loc });
});

app.delete('/api/master/locations/:id', authenticate, authorize('master', 'delete'), (req, res) => {
  const db = getState();
  db.locations = db.locations.filter((l) => l.id !== req.params.id);
  persistState();
  res.json({ ok: true });
});

app.post('/api/master/vehicles', authenticate, authorize('master', 'create'), (req, res) => {
  const db = getState();
  const { type, brand, model, variant } = req.body || {};
  if (!brand || !model) return res.status(400).json({ error: 'Brand and model are required.' });
  const item = { id: nextId('VC'), type: type || '2W', brand, model, variant: variant || 'STD' };
  db.vehicleCatalog.unshift(item);
  logAudit(req.user, { moduleKey: 'master', action: 'CREATE', entity: `${brand} ${model}`, details: `Added vehicle catalog entry (${type || '2W'})` });
  persistState();
  res.status(201).json({ item });
});

app.put('/api/master/vehicles/:id', authenticate, authorize('master', 'edit'), (req, res) => {
  const db = getState();
  const v = db.vehicleCatalog.find((x) => x.id === req.params.id);
  if (!v) return res.status(404).json({ error: 'Vehicle not found.' });
  Object.assign(v, {
    type: req.body.type ?? v.type,
    brand: req.body.brand ?? v.brand,
    model: req.body.model ?? v.model,
    variant: req.body.variant ?? v.variant,
  });
  delete v.rtoCode;
  delete v.exShowroom;
  persistState();
  res.json({ item: v });
});

app.delete('/api/master/vehicles/:id', authenticate, authorize('master', 'delete'), (req, res) => {
  const db = getState();
  db.vehicleCatalog = db.vehicleCatalog.filter((x) => x.id !== req.params.id);
  persistState();
  res.json({ ok: true });
});

app.post('/api/master/agents', authenticate, authorize('master', 'create'), (req, res) => {
  const db = getState();
  const { branchId = 'BR-1', fullName, phone, assignedLocations, commissionPct, status = 'active' } = req.body || {};
  if (!fullName || !phone) return res.status(400).json({ error: 'Agent name and phone required.' });
  const phoneError = validateIndianMobile(phone, { required: true });
  if (phoneError) return res.status(400).json({ error: phoneError, fieldErrors: { phone: phoneError } });
  const agent = {
    id: nextId('AGT'),
    branchId,
    code: `AG-${String(db.agents.length + 1).padStart(3, '0')}`,
    fullName, phone, userId: null,
    assignedLocations: Array.isArray(assignedLocations) ? assignedLocations : ['LOC-1'],
    commissionPct: Number(commissionPct) || 1.5,
    status,
  };
  db.agents.push(agent);
  persistState();
  res.status(201).json({ agent });
});

app.put('/api/master/agents/:id', authenticate, authorize('master', 'edit'), (req, res) => {
  const db = getState();
  const agent = db.agents.find((a) => a.id === req.params.id);
  if (!agent) return res.status(404).json({ error: 'Agent not found.' });
  if (req.body.phone !== undefined) {
    const phoneError = validateIndianMobile(req.body.phone, { required: true });
    if (phoneError) return res.status(400).json({ error: phoneError, fieldErrors: { phone: phoneError } });
  }
  Object.assign(agent, {
    branchId: req.body.branchId ?? agent.branchId,
    fullName: req.body.fullName ?? agent.fullName,
    phone: req.body.phone ?? agent.phone,
    assignedLocations: req.body.assignedLocations ?? agent.assignedLocations,
    commissionPct: req.body.commissionPct !== undefined ? Number(req.body.commissionPct) : agent.commissionPct,
    status: req.body.status ?? agent.status,
  });
  delete agent.monthlyTarget;
  persistState();
  res.json({ agent });
});

app.delete('/api/master/agents/:id', authenticate, authorize('master', 'delete'), (req, res) => {
  const db = getState();
  db.agents = db.agents.filter((a) => a.id !== req.params.id);
  persistState();
  res.json({ ok: true });
});

app.post('/api/master/dealers', authenticate, authorize('master', 'create'), (req, res) => {
  const db = getState();
  const { branchId = 'BR-1', showroomName, contactPerson, phone, city, commissionType, commissionValue } = req.body || {};
  if (!showroomName || !phone) return res.status(400).json({ error: 'Showroom name and phone required.' });
  const phoneError = validateIndianMobile(phone, { required: true });
  if (phoneError) return res.status(400).json({ error: phoneError, fieldErrors: { phone: phoneError } });
  const dealer = {
    id: nextId('DLR'),
    branchId,
    code: `DL-${101 + db.dealers.length}`,
    showroomName, contactPerson: contactPerson || '', phone, city: city || 'Chennai',
    commissionType: commissionType || 'percentage', commissionValue: Number(commissionValue) || 2.0,
    payoutPaid: 0, payoutPending: 0, status: 'active',
  };
  db.dealers.push(dealer);
  persistState();
  res.status(201).json({ dealer });
});

app.put('/api/master/dealers/:id', authenticate, authorize('master', 'edit'), (req, res) => {
  const db = getState();
  const d = db.dealers.find((x) => x.id === req.params.id);
  if (!d) return res.status(404).json({ error: 'Dealer not found.' });
  if (req.body.phone !== undefined) {
    const phoneError = validateIndianMobile(req.body.phone, { required: true });
    if (phoneError) return res.status(400).json({ error: phoneError, fieldErrors: { phone: phoneError } });
  }
  Object.assign(d, {
    branchId: req.body.branchId ?? d.branchId,
    showroomName: req.body.showroomName ?? d.showroomName,
    contactPerson: req.body.contactPerson ?? d.contactPerson,
    phone: req.body.phone ?? d.phone,
    city: req.body.city ?? d.city,
    commissionType: req.body.commissionType ?? d.commissionType,
    commissionValue: req.body.commissionValue !== undefined ? Number(req.body.commissionValue) : d.commissionValue,
    payoutPaid: req.body.payoutPaid !== undefined ? Number(req.body.payoutPaid) : d.payoutPaid,
    payoutPending: req.body.payoutPending !== undefined ? Number(req.body.payoutPending) : d.payoutPending,
  });
  persistState();
  res.json({ dealer: d });
});

app.delete('/api/master/dealers/:id', authenticate, authorize('master', 'delete'), (req, res) => {
  const db = getState();
  db.dealers = db.dealers.filter((x) => x.id !== req.params.id);
  persistState();
  res.json({ ok: true });
});

// ---------------------------------------------------------------------------
// CUSTOMER
// ---------------------------------------------------------------------------
app.get('/api/customers', authenticate, authorize('customer', 'view'), async (req, res) => {
  const range = readDateRange(req.query);
  if (range.error) return res.status(400).json({ error: range.error });
  try {
    await waitForPendingSave();
    const conditions = ['branch_id = ?', 'book_type = ?'];
    const values = [req.scope.branchId, req.scope.bookType];
    const createdDate = "STR_TO_DATE(LEFT(JSON_UNQUOTE(JSON_EXTRACT(payload, '$.createdAt')), 10), '%Y-%m-%d')";
    if (range.fromDate) {
      conditions.push(`${createdDate} >= ?`);
      values.push(range.fromDate);
    }
    if (range.toDate) {
      conditions.push(`${createdDate} <= ?`);
      values.push(range.toDate);
    }
    const [rows] = await pool.execute(
      `SELECT payload FROM customers WHERE ${conditions.join(' AND ')} ORDER BY full_name, id`,
      values,
    );
    return res.json({
      records: rows.map((row) => parseJsonPayload(row.payload)),
      fromDate: range.fromDate,
      toDate: range.toDate,
      branchId: req.scope.branchId,
      bookType: req.scope.bookType,
    });
  } catch (error) {
    console.error(`Unable to query customers for the active date range: ${error.message}`);
    return res.status(500).json({ error: 'Unable to load customers for the selected date range.' });
  }
});

app.post('/api/customers', authenticate, authorize('customer', 'create'), (req, res) => {
  const db = getState();
  const b = req.body || {};
  if (!b.fullName || !b.phone) return res.status(400).json({ error: 'Name and phone are required.' });
  const fieldErrors = {
    phone: validateIndianMobile(b.phone, { required: true }),
    aadhaar: validateAadhaar(b.aadhaar),
    pan: validatePan(b.pan),
  };
  Object.keys(fieldErrors).forEach((key) => { if (!fieldErrors[key]) delete fieldErrors[key]; });
  if (Object.keys(fieldErrors).length) return res.status(400).json({ error: 'Check the customer identity details.', fieldErrors });
  const cust = {
    id: nextId('CUST'), branchId: b.branchId || 'BR-1', code: `C-${1001 + db.customers.length}`,
    locationId: b.locationId || 'LOC-1', fullName: String(b.fullName).trim(), phone: b.phone,
    createdAt: new Date().toISOString(),
    state: b.state || '', district: b.district || '', city: b.city || 'Chennai',
    place: b.place || '', area: b.area || '', address: b.address || '', occupation: b.occupation || 'Self-Employed',
    monthlyIncome: Number(b.monthlyIncome) || 35000,
    aadhaar: normalizeAadhaar(b.aadhaar), pan: normalizePan(b.pan), dl: b.dl || '',
    kycStatus: 'pending',
    docs: { aadhaar: Boolean(b.aadhaar), pan: Boolean(b.pan), dl: Boolean(b.dl), rc: false, idProof: Boolean(b.aadhaar || b.pan) },
    coApplicant: { name: b.coApplicantName || '', phone: b.coApplicantPhone || '', relation: b.coApplicantRelation || 'Spouse', aadhaarPan: b.coApplicantAadhaarPan || '', address: b.coApplicantAddress || '' },
    guarantor: { name: b.guarantorName || '', phone: b.guarantorPhone || '' },
    photoUrl: b.photoUrl || null,
  };
  db.customers.unshift(cust);
  logAudit(req.user, { moduleKey: 'customer', action: 'CREATE', entity: cust.code, details: `Created customer profile ${cust.fullName}` });
  persistState();
  res.status(201).json({ customer: cust });
});

app.put('/api/customers/:id', authenticate, authorize('customer', 'edit'), (req, res) => {
  const db = getState();
  const cust = db.customers.find((c) => c.id === req.params.id);
  if (!cust) return res.status(404).json({ error: 'Customer not found.' });
  const b = req.body || {};
  const fieldErrors = {};
  if (b.phone !== undefined) fieldErrors.phone = validateIndianMobile(b.phone, { required: true });
  if (b.aadhaar !== undefined) fieldErrors.aadhaar = validateAadhaar(b.aadhaar);
  if (b.pan !== undefined) fieldErrors.pan = validatePan(b.pan);
  Object.keys(fieldErrors).forEach((key) => { if (!fieldErrors[key]) delete fieldErrors[key]; });
  if (Object.keys(fieldErrors).length) return res.status(400).json({ error: 'Check the customer identity details.', fieldErrors });
  Object.assign(cust, {
    branchId: b.branchId ?? cust.branchId,
    locationId: b.locationId ?? cust.locationId,
    fullName: b.fullName ?? cust.fullName,
    phone: b.phone ?? cust.phone,
    state: b.state ?? cust.state,
    district: b.district ?? cust.district,
    city: b.city ?? cust.city,
    place: b.place ?? cust.place,
    area: b.area ?? cust.area,
    address: b.address ?? cust.address,
    occupation: b.occupation ?? cust.occupation,
    monthlyIncome: b.monthlyIncome !== undefined ? Number(b.monthlyIncome) : cust.monthlyIncome,
    aadhaar: b.aadhaar !== undefined ? normalizeAadhaar(b.aadhaar) : cust.aadhaar,
    pan: b.pan !== undefined ? normalizePan(b.pan) : cust.pan,
    dl: b.dl ?? cust.dl,
    photoUrl: b.photoUrl ?? cust.photoUrl,
  });
  persistState();
  res.json({ customer: cust });
});

app.delete('/api/customers/:id', authenticate, authorize('customer', 'delete'), (req, res) => {
  const db = getState();
  db.customers = db.customers.filter((c) => c.id !== req.params.id);
  persistState();
  res.json({ ok: true });
});

app.patch('/api/customers/:id/kyc', authenticate, authorize('customer', 'edit'), (req, res) => {
  const db = getState();
  const cust = db.customers.find((c) => c.id === req.params.id);
  if (!cust) return res.status(404).json({ error: 'Customer not found.' });
  if (req.body.docs) cust.docs = { ...cust.docs, ...req.body.docs };
  if (req.body.kycStatus) cust.kycStatus = req.body.kycStatus;
  persistState();
  res.json({ customer: cust });
});

// ---------------------------------------------------------------------------
// LOAN ENTRY (Vehicle + Mortgage + Inline New Customer + Media/Signature/Thumb)
// ---------------------------------------------------------------------------
app.get('/api/loans', authenticate, authorize('loans', 'view'), async (req, res) => {
  const range = readDateRange(req.query);
  if (range.error) return res.status(400).json({ error: range.error });
  try {
    await waitForPendingSave();
    const conditions = ['branch_id = ?', 'book_type = ?'];
    const values = [req.scope.branchId, req.scope.bookType];
    const loanDate = "STR_TO_DATE(LEFT(COALESCE(JSON_UNQUOTE(JSON_EXTRACT(payload, '$.disbursementDate')), JSON_UNQUOTE(JSON_EXTRACT(payload, '$.createdAt'))), 10), '%Y-%m-%d')";
    if (range.fromDate) {
      conditions.push(`${loanDate} >= ?`);
      values.push(range.fromDate);
    }
    if (range.toDate) {
      conditions.push(`${loanDate} <= ?`);
      values.push(range.toDate);
    }
    const [rows] = await pool.execute(
      `SELECT payload FROM loans WHERE ${conditions.join(' AND ')} ORDER BY loan_no, id`,
      values,
    );
    return res.json({
      records: rows.map((row) => parseJsonPayload(row.payload)),
      fromDate: range.fromDate,
      toDate: range.toDate,
      branchId: req.scope.branchId,
      bookType: req.scope.bookType,
    });
  } catch (error) {
    console.error(`Unable to query loans for the active date range: ${error.message}`);
    return res.status(500).json({ error: 'Unable to load loans for the selected date range.' });
  }
});

app.post('/api/loans/import/preview', authenticate, authorize('loans', 'create'), async (req, res) => {
  const rows = Array.isArray(req.body?.rows) ? req.body.rows : [];
  const defaultLoanType = ['vehicle', 'mortgage'].includes(req.body?.loanType) ? req.body.loanType : '';
  try {
    await waitForPendingSave();
    const preview = await validateScopedLoanImport(pool, rows, req.scope, defaultLoanType);
    return res.json({
      totalRows: preview.totalRows,
      validCount: preview.validCount,
      errors: preview.errors,
      duplicateWarnings: preview.duplicateWarnings,
      branchId: req.scope.branchId,
      bookType: req.scope.bookType,
    });
  } catch (error) {
    console.error(`Unable to validate loan import preview: ${error.message}`);
    return res.status(500).json({ error: 'Unable to validate the import against the active branch and book.' });
  }
});

app.post('/api/loans/import', authenticate, authorize('loans', 'create'), async (req, res) => {
  const rows = Array.isArray(req.body?.rows) ? req.body.rows : [];
  const idempotencyKey = String(req.body?.idempotencyKey || '').trim();
  const defaultLoanType = ['vehicle', 'mortgage'].includes(req.body?.loanType) ? req.body.loanType : '';
  if (!idempotencyKey || idempotencyKey.length > 191) {
    return res.status(400).json({ code: 'INVALID_IDEMPOTENCY_KEY', error: 'A valid import idempotency key is required.' });
  }
  const db = getState();
  const batchId = crypto.randomUUID();
  let insertedLoans = [];
  let auditRecord = null;
  const batchScope = req.scope;
  try {
    await waitForPendingSave();
    const result = await serializeDatabaseWrite(async () => {
      const importedResult = await withTransaction(async (connection) => {
      const [existingBatches] = await connection.execute(
        'SELECT payload FROM loan_import_batches WHERE branch_id = ? AND book_type = ? AND idempotency_key = ? FOR UPDATE',
        [batchScope.branchId, batchScope.bookType, idempotencyKey],
      );
      if (existingBatches.length) {
        const payload = parseJsonPayload(existingBatches[0].payload) || {};
        return { ...payload, duplicate: true };
      }

      const validation = await validateScopedLoanImport(connection, rows, batchScope, defaultLoanType);
      if (validation.errors.length) {
        const error = new Error('One or more rows failed validation. No rows were imported.');
        error.code = 'LOAN_IMPORT_VALIDATION';
        error.validation = validation;
        throw error;
      }
      if (!validation.validRows.length) {
        const error = new Error('There are no valid loan rows to import.');
        error.code = 'LOAN_IMPORT_VALIDATION';
        error.validation = validation;
        throw error;
      }

      await connection.execute(
        'INSERT INTO loan_import_batches (id, branch_id, book_type, idempotency_key, created_by, payload) VALUES (?, ?, ?, ?, ?, ?)',
        [
          batchId,
          batchScope.branchId,
          batchScope.bookType,
          idempotencyKey,
          req.user.id,
          JSON.stringify({ status: 'processing' }),
        ],
      );

      insertedLoans = createImportedLoanRecords(validation.validRows, {
        branchId: batchScope.branchId,
        bookType: batchScope.bookType,
        createdBy: req.user.id,
      });
      for (const loan of insertedLoans) {
        await connection.execute(
          'INSERT INTO loans (id, branch_id, book_type, customer_id, loan_no, loan_type, status, principal_amount, payload) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)',
          [
            loan.id, loan.branchId, loan.bookType, loan.customerId, loan.loanNo,
            loan.loanType, loan.status, loan.principalAmount, JSON.stringify(loan),
          ],
        );
        if (loan.vehicle) {
          const vehicle = loan.vehicle;
          await connection.execute(
            `INSERT INTO vehicles (
              id, branch_id, book_type, loan_id, dealer_id, registration_no, vehicle_condition,
              proforma_invoice_no, ex_showroom_price, on_road_price, road_tax_reg_amount,
              down_payment, expected_delivery_date, previous_owner, rc_no, rc_date,
              mfg_year, odometer_km, market_valuation, ltv_pct, fc_expiry, permit_expiry,
              insurance_company, insurance_policy_no, insurance_start_date, insurance_expiry,
              insurance_collected, insurance_paid, hypothecation_status, noc_status,
              broker_payout, seller_payout, payload
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
            [
              `${loan.id}-vehicle`, loan.branchId, loan.bookType, loan.id, null,
              vehicle.regNo || null, loan.vehicleCondition, null, null, null, null, null,
              null, vehicle.previousOwner || null, vehicle.rcNo || null, vehicle.rcDate || null,
              vehicle.mfgYear || null, vehicle.odometerKm ?? null, vehicle.marketValuation ?? null,
              null, null, null, null, null, null, null, 0, 0, null, null, null, null,
              JSON.stringify(vehicle),
            ],
          );
        }
        for (const [index, schedule] of loan.schedule.entries()) {
          await connection.execute(
            'INSERT INTO loan_schedules (id, branch_id, book_type, loan_id, installment_no, due_date, status, payload) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
            [
              `${loan.id}-schedule-${schedule.installmentNo || index + 1}`,
              loan.branchId,
              loan.bookType,
              loan.id,
              schedule.installmentNo || index + 1,
              schedule.dueDate || null,
              schedule.status || null,
              JSON.stringify(schedule),
            ],
          );
        }
        await connection.execute(
          'INSERT INTO app_data (collection_name, record_id, branch_id, book_type, payload) VALUES (?, ?, ?, ?, ?)',
          ['loans', loan.id, loan.branchId, loan.bookType, JSON.stringify(loan)],
        );
      }

      const now = new Date().toISOString();
      auditRecord = {
        id: `AUD-IMPORT-${crypto.randomUUID()}`,
        timestamp: now,
        branchId: batchScope.branchId,
        bookType: batchScope.bookType,
        userName: req.user.fullName || 'System',
        roleSlug: req.user.roleSlug || 'system',
        moduleKey: 'loans',
        action: 'IMPORT',
        entity: `Loan import ${batchId}`,
        details: `Imported ${insertedLoans.length} opening-balance loan(s); no ledger or disbursement postings were created.`,
        source: 'web',
        ip: req.ip || '',
        userAgent: req.get('user-agent') || '',
      };
      await connection.execute(
        'INSERT INTO audit_logs (id, branch_id, book_type, module_key, action, entity, created_at, payload) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
        [
          auditRecord.id, auditRecord.branchId, auditRecord.bookType, auditRecord.moduleKey,
          auditRecord.action, auditRecord.entity, auditRecord.timestamp, JSON.stringify(auditRecord),
        ],
      );
      await connection.execute(
        'INSERT INTO app_data (collection_name, record_id, branch_id, book_type, payload) VALUES (?, ?, ?, ?, ?)',
        ['auditLogs', auditRecord.id, auditRecord.branchId, auditRecord.bookType, JSON.stringify(auditRecord)],
      );

      const response = {
        status: 'completed',
        imported: insertedLoans.length,
        loanIds: insertedLoans.map((loan) => loan.id),
        loanNumbers: insertedLoans.map((loan) => loan.loanNo),
        batchId,
      };
      await connection.execute(
        'UPDATE loan_import_batches SET payload = ? WHERE id = ?',
        [JSON.stringify(response), batchId],
      );
        return response;
      });
      if (!importedResult.duplicate) {
        db.loans.unshift(...insertedLoans);
        if (auditRecord) db.auditLogs.unshift(auditRecord);
        if (db.auditLogs.length > 250) db.auditLogs.length = 250;
        if (db.meta) db.meta.lastUpdated = new Date().toISOString();
      }
      return importedResult;
    });

    if (result.duplicate) return res.status(200).json({ ...result, duplicate: true });
    return res.status(201).json({ ...result, duplicate: false });
  } catch (error) {
    if (error.code === 'LOAN_IMPORT_VALIDATION') {
      return res.status(422).json({
        code: 'IMPORT_VALIDATION_FAILED',
        error: error.message,
        totalRows: error.validation.totalRows,
        validCount: error.validation.validCount,
        errors: error.validation.errors,
        duplicateWarnings: error.validation.duplicateWarnings,
      });
    }
    if (error.code === 'ER_DUP_ENTRY') {
      try {
        const [batches] = await pool.execute(
          'SELECT payload FROM loan_import_batches WHERE branch_id = ? AND book_type = ? AND idempotency_key = ? LIMIT 1',
          [batchScope.branchId, batchScope.bookType, idempotencyKey],
        );
        if (batches.length) {
          return res.status(200).json({ ...(parseJsonPayload(batches[0].payload) || {}), duplicate: true });
        }
      } catch (lookupError) {
        console.error(`Unable to resolve loan import idempotency replay: ${lookupError.message}`);
      }
      return res.status(409).json({
        code: 'DUPLICATE_LOAN_NUMBER',
        error: 'A loan number already exists in the active branch and book. No rows were imported.',
      });
    }
    console.error(`Loan import transaction failed: ${error.message}`);
    return res.status(500).json({ error: 'Loan import failed. The database transaction was rolled back.' });
  }
});

app.post('/api/loans', authenticate, authorize('loans', 'create'), (req, res) => {
  const db = getState();
  const b = req.body || {};
  const loanType = b.loanType === 'mortgage' ? 'mortgage' : 'vehicle';
  const coApplicantPhoneError = b.coApplicant?.phone ? validateIndianMobile(b.coApplicant.phone) : '';
  if (coApplicantPhoneError) {
    return res.status(400).json({ error: coApplicantPhoneError, fieldErrors: { coApplicantPhone: coApplicantPhoneError } });
  }
  const vehicleFieldErrors = loanType === 'vehicle' ? validateVehicleLoanFields(b) : {};
  if (Object.keys(vehicleFieldErrors).length) {
    return res.status(400).json({ error: 'Check the vehicle details and try again.', fieldErrors: vehicleFieldErrors });
  }
  const vehicleCondition = normalizeVehicleCondition(b.vehicleCondition ?? b.vehicle_condition) || 'NEW';
  const vehicleFields = loanType === 'vehicle' ? normalizeVehicleLoanFields(b) : {};
  const principal = Number(b.principalAmount);
  if (!Number.isFinite(principal) || principal <= 0) {
    return res.status(400).json({ error: 'Positive loan principal is required.' });
  }
  const procFee = roundMoney(Number(b.processingFee) || 0);
  const docFee = roundMoney(Number(b.docFee) || 0);
  if (procFee < 0 || docFee < 0) {
    return res.status(400).json({ error: 'Processing and document charges cannot be negative.' });
  }
  if (b.interestTiming === 'pre' && b.preInterestAmount !== '' && b.preInterestAmount !== null
    && b.preInterestAmount !== undefined && (!Number.isFinite(Number(b.preInterestAmount)) || Number(b.preInterestAmount) < 0)) {
    return res.status(400).json({ error: 'One-month pre-interest must be a valid non-negative amount.' });
  }
  const calculatedOneMonthPreInterest = roundMoney(principal * (Math.max(0, Number(b.annualInterestRate) || 14) / 100) / 12);
  const upfrontInterest = b.interestTiming === 'pre'
    ? roundMoney(b.preInterestAmount !== '' && b.preInterestAmount !== null && b.preInterestAmount !== undefined
      ? Math.max(0, Number(b.preInterestAmount) || 0)
      : calculatedOneMonthPreInterest)
    : 0;
  if (roundMoney(procFee + docFee + upfrontInterest) >= principal) {
    return res.status(400).json({ error: 'Fees and upfront interest must be less than the loan principal.' });
  }
  const repaymentType = loanType === 'mortgage' && b.repaymentType === 'interest_only' ? 'interest_only' : 'emi';
  const interestTiming = b.interestTiming === 'pre' ? 'pre' : 'post';
  const baseCalc = calculateLoanPlan({
    principal,
    annualRate: Number(b.annualInterestRate) || 14,
    tenure: Number(b.tenure) || 24,
    frequency: b.frequency || 'monthly',
    interestType: b.interestType || 'flat',
    interestTiming,
    repaymentType,
    firstEmiDate: b.firstEmiDate,
    processingFee: procFee,
    docFee,
    preInterestAmount: b.preInterestAmount,
  });
  let calc;
  try {
    calc = applyEmiOverrides(baseCalc, b.emiOverrides || {});
  } catch (error) {
    return res.status(400).json({ error: error.message, fieldErrors: { emiOverrides: error.message } });
  }
  if (calc.netDisbursedAmount <= 0) {
    return res.status(400).json({ error: 'Fees and upfront interest must be less than the loan principal.' });
  }

  let linkedCustomerId = b.customerId;
  let createdCustomer = null;

  // Support "New Customer" auto-creation directly inside Loan Entry
  if (b.customerMode === 'new' && b.newCustomer?.fullName && b.newCustomer?.phone) {
    const nc = b.newCustomer;
    const identityErrors = {
      phone: validateIndianMobile(nc.phone, { required: true }),
      aadhaar: validateAadhaar(nc.aadhaar),
      pan: validatePan(nc.pan),
    };
    Object.keys(identityErrors).forEach((key) => { if (!identityErrors[key]) delete identityErrors[key]; });
    if (Object.keys(identityErrors).length) {
      return res.status(400).json({ error: 'Check the new customer identity details.', fieldErrors: identityErrors });
    }
    createdCustomer = {
      id: nextId('CUST'),
      branchId: b.branchId || 'BR-1',
      code: `C-${1001 + db.customers.length}`,
      locationId: b.locationId || 'LOC-1',
      fullName: String(nc.fullName).trim(),
      phone: nc.phone,
      createdAt: new Date().toISOString(),
      state: nc.state || '',
      district: nc.district || '',
      city: nc.city || 'Chennai',
      place: nc.place || '',
      area: nc.area || '',
      address: nc.address || '',
      occupation: nc.occupation || 'Self-Employed',
      monthlyIncome: Number(nc.monthlyIncome) || 35000,
      aadhaar: normalizeAadhaar(nc.aadhaar),
      pan: normalizePan(nc.pan),
      dl: nc.dl || '',
      kycStatus: 'pending',
      docs: { aadhaar: Boolean(nc.aadhaar), pan: Boolean(nc.pan), dl: Boolean(nc.dl), rc: false, idProof: Boolean(nc.aadhaar || nc.pan) },
      coApplicant: b.coApplicant || { name: '', phone: '', relation: 'Spouse', aadhaarPan: '', address: '' },
      guarantor: { name: '', phone: '' },
      photoUrl: b.media?.customerPhoto || null,
    };
    db.customers.unshift(createdCustomer);
    linkedCustomerId = createdCustomer.id;
  }

  if (!linkedCustomerId) {
    return res.status(400).json({ error: 'Existing customer selection or new customer name & mobile are required.' });
  }
  if (!createdCustomer && !db.customers.some((customer) => customer.id === linkedCustomerId)) {
    return res.status(400).json({ error: 'Select a valid customer ID before saving the loan.', fieldErrors: { customerId: 'Customer ID was not found.' } });
  }
  if (loanType === 'vehicle' && b.regNo) {
    const registrationError = validateVehicleRegistration(b.regNo, db.settings?.vehicleRegistrationFormats);
    if (registrationError) {
      return res.status(400).json({ error: 'Check the vehicle registration number.', fieldErrors: { regNo: registrationError } });
    }
  }

  const loanNo = generateDocNumber(loanType === 'mortgage' ? 'mortgage_loan' : 'vehicle_loan');
  const missingDocs = [];
  if (loanType === 'vehicle') {
    if (b.rcStatus === 'pending') missingDocs.push('RC Book');
    if (b.hpStatus === 'pending') missingDocs.push('HP Endorsement');
  } else if (b.docHandoverStatus === 'pending') {
    missingDocs.push('Original Sale Deed');
  }

  const hasCommissionPartner = Boolean(b.agentId || b.dealerId);
  const commissionAmt = hasCommissionPartner ? roundMoney(Number(b.commissionAmount) || 0) : 0;
  const commissionPaid = hasCommissionPartner ? roundMoney(Number(b.commissionPaid) || 0) : 0;
  const procFeePct = b.processingFeePct !== undefined ? Number(b.processingFeePct) || 0 : (principal > 0 ? roundMoney((procFee / principal) * 100) : 0);
  const assignedEmployee = b.assignedEmployeeId
    ? db.users.find((user) => user.id === b.assignedEmployeeId && !user.isLocked)
    : null;
  if (b.assignedEmployeeId && !assignedEmployee) {
    return res.status(400).json({ error: 'Select a valid employee from the Staff directory.', fieldErrors: { assignedEmployeeId: 'Employee was not found.' } });
  }

  const loan = {
    id: nextId('LN'),
    loanNo,
    loanType,
    branchId: b.branchId || 'BR-1',
    customerId: linkedCustomerId,
    locationId: b.locationId || 'LOC-1',
    agentId: b.agentId || null,
    dealerId: b.dealerId || null,
    assignedEmployeeId: assignedEmployee?.id || null,
    assignedEmployeeName: assignedEmployee?.fullName || null,
    vehicleCondition: loanType === 'vehicle' ? vehicleCondition : null,
    vehicle: loanType === 'vehicle' ? {
      ...vehicleFields,
      type: b.vehicleType || '2W',
      brand: b.brand || 'Honda',
      model: b.model || 'Activa 6G',
      variant: b.variant || 'DLX',
      year: Number(b.year || b.mfgYear) || 2026,
      regNo: String(b.regNo || `TN-NEW-${Math.floor(Math.random() * 9000 + 1000)}`).toUpperCase(),
      chassisNo: String(b.chassisNo || `CH${Date.now()}`).toUpperCase(),
      engineNo: String(b.engineNo || `EN${Math.floor(Math.random() * 900000)}`).toUpperCase(),
      rtoCode: b.rtoCode || 'TN-09',
      valuation: Number(b.valuation) || principal * 1.2,
      duplicateKeySubmitted: Boolean(b.duplicateKeySubmitted),
      rcStatus: b.rcStatus || 'pending',
      hpStatus: b.hpStatus || 'pending',
      insuranceCompany: b.insuranceCompany || 'HDFC ERGO',
      insurancePolicyNo: b.insurancePolicyNo || '',
      insuranceStartDate: b.insuranceStartDate || new Date().toISOString().slice(0, 10),
      insuranceExpiry: b.insuranceExpiry || new Date(Date.now() + 365 * 86400000).toISOString().slice(0, 10),
      fcExpiry: b.fcExpiry || '',
      permitExpiry: b.permitExpiry || '',
      insuranceCollected: roundMoney(Number(b.insuranceCollected) || 0),
      insurancePaid: roundMoney(Number(b.insurancePaid) || 0),
      insuranceMargin: roundMoney((Number(b.insuranceCollected) || 0) - (Number(b.insurancePaid) || 0)),
      vehicleCondition,
    } : null,
    mortgage: loanType === 'mortgage' ? {
      propertyType: b.propertyType || 'Residential House & Land',
      pattaNo: b.pattaNo || '',
      chittaNo: b.chittaNo || '',
      docNo: b.docNo || '',
      surveyNo: b.surveyNo || '',
      areaSqft: b.areaSqft || '',
      marketValue: Number(b.marketValue) || principal * 2,
      guidelineValue: Number(b.guidelineValue) || principal * 1.4,
      docHandoverStatus: b.docHandoverStatus || 'pending',
    } : null,
    principalAmount: roundMoney(principal),
    interestType: calc.interestType,
    interestTiming: calc.interestTiming,
    preInterestAmount: calc.preInterestDeducted,
    preInterestDeducted: calc.preInterestDeducted,
    netDisbursedAmount: calc.netDisbursedAmount,
    repaymentType: calc.repaymentType || repaymentType,
    annualInterestRate: calc.annualRate,
    tenure: calc.tenure,
    frequency: calc.frequency,
    emiAmount: calc.emiAmount,
    calculatedEmiAmount: calc.calculatedEmiAmount,
    emiOverridden: calc.emiOverridden,
    fixedPrincipalPerInstallment: calc.fixedPrincipalPerInstallment,
    totalInterest: calc.totalInterest,
    totalPayable: calc.totalPayable,
    processingFee: procFee,
    processingFeePct: procFeePct,
    docFee,
    penaltyType: b.penaltyType === 'fixed' ? 'fixed' : 'percentage',
    penaltyRate: Number(b.penaltyRate) || 0,
    commissionType: b.commissionType === 'fixed' ? 'fixed' : 'percentage',
    commissionAmount: commissionAmt,
    commissionPaid,
    coApplicant: b.coApplicant || { name: '', phone: '', relation: 'Spouse', aadhaarPan: '', address: '' },
    media: {
      customerPhoto: b.media?.customerPhoto || null,
      vehiclePhoto: b.media?.vehiclePhoto || null,
      rcBookPhoto: b.media?.rcBookPhoto || null,
      thumbScan: b.media?.thumbScan || null,
      signature: b.media?.signature || null,
      insurancePolicyCopy: b.media?.insurancePolicyCopy || null,
    },
    outstandingPrincipal: roundMoney(principal),
    outstandingInterest: calc.totalInterest,
    odPenaltyDue: 0,
    bounceChargesDue: 0,
    advanceBalance: 0,
    dpdDays: 0,
    status: 'active',
    disbursementDate: new Date().toISOString().slice(0, 10),
    firstEmiDate: calc.firstEmiDate,
    maturityDate: calc.maturityDate,
    nocNo: null,
    missingDocs,
    schedule: calc.schedule.map((r, i) => (i === 0 ? { ...r, status: 'due' } : r)),
    createdAt: new Date().toISOString(),
  };

  const disbursementMode = ['cash', 'bank', 'split'].includes(b.disbursementMode) ? b.disbursementMode : 'bank';
  const disbursementAmount = roundMoney(calc.netDisbursedAmount);
  const disbursedCash = disbursementMode === 'cash' ? disbursementAmount : (disbursementMode === 'split' ? roundMoney(Number(b.disbursedCashAmount) || 0) : 0);
  const disbursedBank = disbursementMode === 'bank' ? disbursementAmount : (disbursementMode === 'split' ? roundMoney(Number(b.disbursedBankAmount) || 0) : 0);
  if (disbursementMode === 'split' && Math.abs(roundMoney(disbursedCash + disbursedBank) - disbursementAmount) > 0.01) {
    return res.status(400).json({ error: 'For Split disbursement, Cash + Bank amounts must equal the Net Disbursement.' });
  }

  loan.disbursementMode = disbursementMode;
  loan.disbursedCashAmount = disbursedCash;
  loan.disbursedBankAmount = disbursedBank;
  loan.monthlyInterestRate = Number(((Number(calc.annualRate) || 0) / 12).toFixed(4));

  db.loans.unshift(loan);

  // Track dealer commission payout pending if dealer linked
  if (loan.dealerId && commissionAmt > commissionPaid) {
    const dealer = db.dealers.find((d) => d.id === loan.dealerId);
    if (dealer) dealer.payoutPending = roundMoney((dealer.payoutPending || 0) + (commissionAmt - commissionPaid));
  }

  if (disbursedCash > 0) {
    postJournalEntry({
      type: 'disbursement',
      branchId: loan.branchId,
      debitLedgerName: loanType === 'mortgage' ? 'Mortgage Loan Portfolio' : 'Vehicle Loan Portfolio',
      creditLedgerName: 'Cash-in-Hand (HO)',
      amount: disbursedCash,
      narration: `${loanType === 'mortgage' ? 'Mortgage' : 'Vehicle'} Loan ${loanNo} disbursed (Cash)`,
      createdBy: req.user.fullName,
    });
  }
  if (disbursedBank > 0) {
    postJournalEntry({
      type: 'disbursement',
      branchId: loan.branchId,
      debitLedgerName: loanType === 'mortgage' ? 'Mortgage Loan Portfolio' : 'Vehicle Loan Portfolio',
      creditLedgerName: 'HDFC Bank Current A/c',
      amount: disbursedBank,
      narration: `${loanType === 'mortgage' ? 'Mortgage' : 'Vehicle'} Loan ${loanNo} disbursed (Bank)`,
      createdBy: req.user.fullName,
    });
  }
  if (calc.preInterestDeducted > 0) {
    postJournalEntry({
      type: 'income',
      branchId: loan.branchId,
      debitLedgerName: loanType === 'mortgage' ? 'Mortgage Loan Portfolio' : 'Vehicle Loan Portfolio',
      creditLedgerName: 'Interest Income',
      amount: calc.preInterestDeducted,
      narration: `One-month pre-interest deducted from disbursement · ${loanNo}`,
      createdBy: req.user.fullName,
    });
  }
  const withheldFees = roundMoney(procFee + docFee);
  if (withheldFees > 0) {
    postJournalEntry({
      type: 'income',
      branchId: loan.branchId,
      debitLedgerName: loanType === 'mortgage' ? 'Mortgage Loan Portfolio' : 'Vehicle Loan Portfolio',
      creditLedgerName: 'Processing & Doc Fees',
      amount: withheldFees,
      narration: `Processing and document charges deducted from disbursement · ${loanNo}`,
      createdBy: req.user.fullName,
    });
  }

  // Auto-post Insurance Collected & Actual Spend ledgers for Vehicle Loans
  if (loan.loanType === 'vehicle' && loan.vehicle) {
    if (loan.vehicle.insuranceCollected > 0) {
      postJournalEntry({
        type: 'income',
        branchId: loan.branchId,
        debitLedgerName: 'ICICI Collection UPI A/c',
        creditLedgerName: 'Insurance Collected (Customer)',
        amount: loan.vehicle.insuranceCollected,
        narration: `Insurance collected · ${loanNo} (${loan.vehicle.insurancePolicyNo || loan.vehicle.insuranceCompany})`,
        createdBy: req.user.fullName,
      });
    }
    if (loan.vehicle.insurancePaid > 0) {
      postJournalEntry({
        type: 'expense',
        branchId: loan.branchId,
        debitLedgerName: 'Insurance Vendor Spend',
        creditLedgerName: 'HDFC Bank Current A/c',
        amount: loan.vehicle.insurancePaid,
        narration: `Insurance paid to ${loan.vehicle.insuranceCompany} · ${loanNo}`,
        createdBy: req.user.fullName,
      });
    }
  }

  logAudit(req.user, { moduleKey: 'loans', action: 'CREATE', entity: loanNo, details: `Created ${loanType} loan ₹${principal}` });
  persistState();
  res.status(201).json({ loan, customer: createdCustomer });
});

app.put('/api/loans/:id', authenticate, authorize('loans', 'edit'), (req, res) => {
  const db = getState();
  const loan = getLoan(db, req.params.id);
  if (!loan) return res.status(404).json({ error: 'Loan not found.' });
  const b = req.body || {};
  if (b.coApplicant?.phone) {
    const phoneError = validateIndianMobile(b.coApplicant.phone);
    if (phoneError) return res.status(400).json({ error: phoneError, fieldErrors: { coApplicantPhone: phoneError } });
  }
  const vehicleFieldErrors = loan.loanType === 'vehicle' ? validateVehicleLoanFields(b) : {};
  if (Object.keys(vehicleFieldErrors).length) {
    return res.status(400).json({ error: 'Check the vehicle details and try again.', fieldErrors: vehicleFieldErrors });
  }
  if (loan.loanType === 'vehicle' && b.regNo) {
    const registrationError = validateVehicleRegistration(b.regNo, db.settings?.vehicleRegistrationFormats);
    if (registrationError) {
      return res.status(400).json({ error: 'Check the vehicle registration number.', fieldErrors: { regNo: registrationError } });
    }
  }
  if (b.branchId) loan.branchId = b.branchId;
  if (b.locationId) loan.locationId = b.locationId;
  if (b.agentId !== undefined) loan.agentId = b.agentId || null;
  if (b.dealerId !== undefined) loan.dealerId = b.dealerId || null;
  if (b.assignedEmployeeId !== undefined) {
    const assignedEmployee = b.assignedEmployeeId
      ? db.users.find((user) => user.id === b.assignedEmployeeId && !user.isLocked)
      : null;
    if (b.assignedEmployeeId && !assignedEmployee) {
      return res.status(400).json({
        error: 'Select a valid employee from the Staff directory.',
        fieldErrors: { assignedEmployeeId: 'Employee was not found.' },
      });
    }
    loan.assignedEmployeeId = assignedEmployee?.id || null;
    loan.assignedEmployeeName = assignedEmployee?.fullName || null;
  }
  if (b.penaltyType) loan.penaltyType = b.penaltyType === 'fixed' ? 'fixed' : 'percentage';
  if (b.penaltyRate !== undefined) loan.penaltyRate = Number(b.penaltyRate) || 0;
  if (b.commissionAmount !== undefined) loan.commissionAmount = roundMoney(Number(b.commissionAmount) || 0);
  if (b.commissionPaid !== undefined) loan.commissionPaid = roundMoney(Number(b.commissionPaid) || 0);
  if (!loan.agentId && !loan.dealerId) {
    loan.commissionAmount = 0;
    loan.commissionPaid = 0;
  }
  if (loan.loanType === 'mortgage' && b.repaymentType) {
    loan.repaymentType = b.repaymentType === 'interest_only' ? 'interest_only' : 'emi';
  }
  if (b.coApplicant) loan.coApplicant = { ...loan.coApplicant, ...b.coApplicant };
  if (b.media) loan.media = { ...loan.media, ...b.media };
  if (loan.loanType === 'vehicle' && loan.vehicle) {
    const requestedCondition = b.vehicleCondition ?? b.vehicle_condition;
    if (requestedCondition !== undefined) {
      loan.vehicleCondition = normalizeVehicleCondition(requestedCondition) || loan.vehicleCondition || 'NEW';
      loan.vehicle.vehicleCondition = loan.vehicleCondition;
    }
    Object.assign(loan.vehicle, normalizeVehicleLoanFields(b, loan.vehicle));
    if (b.year !== undefined && b.year !== '') loan.vehicle.year = Number(b.year) || loan.vehicle.year;
    for (const k of ['brand', 'model', 'variant', 'regNo', 'chassisNo', 'engineNo', 'rtoCode', 'rcStatus', 'hpStatus', 'insuranceCompany', 'insurancePolicyNo', 'insuranceStartDate', 'insuranceExpiry', 'fcExpiry', 'permitExpiry']) {
      if (b[k] !== undefined) loan.vehicle[k] = k === 'regNo' ? formatVehicleRegistration(b[k]) : b[k];
    }
    if (b.duplicateKeySubmitted !== undefined) loan.vehicle.duplicateKeySubmitted = Boolean(b.duplicateKeySubmitted);
    if (b.valuation !== undefined) loan.vehicle.valuation = Number(b.valuation) || 0;
    const prevCollected = loan.vehicle.insuranceCollected || 0;
    const prevPaid = loan.vehicle.insurancePaid || 0;
    if (b.insuranceCollected !== undefined) loan.vehicle.insuranceCollected = roundMoney(Number(b.insuranceCollected) || 0);
    if (b.insurancePaid !== undefined) loan.vehicle.insurancePaid = roundMoney(Number(b.insurancePaid) || 0);
    loan.vehicle.insuranceMargin = roundMoney((loan.vehicle.insuranceCollected || 0) - (loan.vehicle.insurancePaid || 0));
    const deltaCol = roundMoney((loan.vehicle.insuranceCollected || 0) - prevCollected);
    const deltaPaid = roundMoney((loan.vehicle.insurancePaid || 0) - prevPaid);
    if (deltaCol > 0) {
      postJournalEntry({
        type: 'income', branchId: loan.branchId,
        debitLedgerName: 'ICICI Collection UPI A/c', creditLedgerName: 'Insurance Collected (Customer)',
        amount: deltaCol, narration: `Insurance adjustment collected · ${loan.loanNo}`, createdBy: req.user.fullName,
      });
    }
    if (deltaPaid > 0) {
      postJournalEntry({
        type: 'expense', branchId: loan.branchId,
        debitLedgerName: 'Insurance Vendor Spend', creditLedgerName: 'HDFC Bank Current A/c',
        amount: deltaPaid, narration: `Insurance adjustment paid · ${loan.loanNo}`, createdBy: req.user.fullName,
      });
    }
  }
  if (loan.loanType === 'mortgage' && loan.mortgage) {
    for (const k of ['propertyType', 'pattaNo', 'chittaNo', 'docNo', 'surveyNo', 'areaSqft', 'docHandoverStatus']) {
      if (b[k] !== undefined) loan.mortgage[k] = b[k];
    }
    if (b.marketValue !== undefined) loan.mortgage.marketValue = Number(b.marketValue) || 0;
    if (b.guidelineValue !== undefined) loan.mortgage.guidelineValue = Number(b.guidelineValue) || 0;
  }
  logAudit(req.user, { moduleKey: 'loans', action: 'UPDATE', entity: loan.loanNo, details: 'Updated loan details / KYC / insurance' });
  persistState();
  res.json({ loan });
});

app.delete('/api/loans/:id', authenticate, authorize('loans', 'delete'), (req, res) => {
  const db = getState();
  const loan = getLoan(db, req.params.id);
  if (!loan) return res.status(404).json({ error: 'Loan not found.' });
  db.loans = db.loans.filter((l) => l.id !== req.params.id);
  logAudit(req.user, { moduleKey: 'loans', action: 'DELETE', entity: loan.loanNo, details: 'Deleted loan record' });
  persistState();
  res.json({ ok: true });
});

app.patch('/api/loans/:id/key-status', authenticate, authorize('pending', 'edit'), (req, res) => {
  const db = getState();
  const loan = getLoan(db, req.params.id);
  if (!loan || !loan.vehicle) return res.status(404).json({ error: 'Vehicle loan not found.' });
  loan.vehicle.duplicateKeySubmitted = Boolean(req.body.submitted);
  persistState();
  res.json({ loan });
});

app.patch('/api/loans/:id/doc-status', authenticate, authorize('pending', 'edit'), (req, res) => {
  const db = getState();
  const loan = getLoan(db, req.params.id);
  if (!loan) return res.status(404).json({ error: 'Loan not found.' });
  if (req.body.markAllReceived) {
    loan.missingDocs = [];
    if (loan.vehicle) { loan.vehicle.rcStatus = 'received'; loan.vehicle.hpStatus = 'endorsed'; }
    if (loan.mortgage) { loan.mortgage.docHandoverStatus = 'received'; }
  }
  persistState();
  res.json({ loan });
});

app.post('/api/loans/:id/top-up', authenticate, authorize('loans', 'edit'), (req, res) => {
  const db = getState();
  const loan = getLoan(db, req.params.id);
  if (!loan) return res.status(404).json({ error: 'Loan not found.' });
  if (!['active', 'overdue'].includes(loan.status)) {
    return res.status(400).json({ error: 'Top-Up is only allowed for active or overdue loans.' });
  }
  const b = req.body || {};
  const topUpAmount = roundMoney(Number(b.topUpAmount) || 0);
  if (topUpAmount <= 0) return res.status(400).json({ error: 'Positive Top-Up amount is required.' });

  const calc = calculateTopUpPlan({
    currentLoan: loan,
    topUpAmount,
    newAnnualRate: b.newAnnualRate,
    newTenure: b.newTenure,
    interestType: b.interestType,
    interestTiming: b.interestTiming,
  });

  loan.principalAmount = calc.newPrincipalAmount;
  loan.outstandingPrincipal = calc.newOutstandingPrincipal;
  loan.outstandingInterest = calc.newOutstandingInterest;
  loan.emiAmount = calc.newEmiAmount;
  loan.annualInterestRate = calc.newAnnualRate;
  loan.monthlyInterestRate = Number((calc.newAnnualRate / 12).toFixed(4));
  loan.tenure = calc.newTenure;
  loan.interestType = calc.interestType;
  loan.interestTiming = calc.interestTiming;
  loan.maturityDate = calc.maturityDate;
  loan.schedule = calc.schedule;
  loan.topUpHistory = [
    ...(Array.isArray(loan.topUpHistory) ? loan.topUpHistory : []),
    {
      id: nextId('TOP'),
      date: new Date().toISOString().slice(0, 10),
      amount: topUpAmount,
      netDisbursed: calc.netTopUpDisbursed,
      paymentMode: b.paymentMode === 'cash' ? 'cash' : 'bank',
      newEmiAmount: calc.newEmiAmount,
      newAnnualRate: calc.newAnnualRate,
      remarks: String(b.remarks || 'Top-Up principal added'),
      createdBy: req.user.fullName,
    },
  ];

  const creditLedger = b.paymentMode === 'cash' ? 'Cash-in-Hand (HO)' : 'HDFC Bank Current A/c';
  const portfolioLedger = resolvePortfolioLedger(db, loan.loanType);
  postJournalEntry({
    type: 'disbursement',
    branchId: loan.branchId || 'BR-1',
    debitLedgerName: portfolioLedger,
    creditLedgerName: creditLedger,
    amount: topUpAmount,
    narration: `Top-Up Loan ${loan.loanNo} (+₹${topUpAmount})`,
    createdBy: req.user.fullName,
  });

  logAudit(req.user, {
    moduleKey: 'loans',
    action: 'UPDATE',
    entity: loan.loanNo,
    details: `Top-Up ₹${topUpAmount} added · New EMI ₹${calc.newEmiAmount}`,
  });
  persistState();
  res.json({ loan, topUp: calc });
});

app.post('/api/loans/:id/re-loan', authenticate, authorize('loans', 'edit'), (req, res) => {
  const db = getState();
  const loan = getLoan(db, req.params.id);
  if (!loan) return res.status(404).json({ error: 'Loan not found.' });
  if (['closed', 'foreclosed'].includes(loan.status)) {
    return res.status(400).json({ error: 'Loan is already closed.' });
  }
  const b = req.body || {};
  const principalBal = roundMoney(Math.max(0, Number(loan.outstandingPrincipal) || 0));
  const interestDue = roundMoney(Math.max(0, Number(b.accruedInterest ?? Math.min(loan.outstandingInterest || 0, roundMoney((loan.emiAmount || 0) * 0.2)))));
  const odPenaltyOrig = roundMoney(Number(loan.odPenaltyDue) || 0);
  const bounceOrig = roundMoney(Number(loan.bounceChargesDue) || 0);
  const penaltyDue = roundMoney(odPenaltyOrig + bounceOrig);
  const totalSettled = roundMoney(principalBal + interestDue + penaltyDue);
  const mode = b.paymentMode === 'cash' ? 'cash' : 'bank_transfer';
  const targetDate = new Date().toISOString().slice(0, 10);

  loan.status = 'closed';
  loan.reLoanClosed = true;
  loan.outstandingPrincipal = 0;
  loan.outstandingInterest = 0;
  loan.odPenaltyDue = 0;
  loan.bounceChargesDue = 0;
  loan.dpdDays = 0;
  loan.nocNo = generateDocNumber('noc');
  if (loan.vehicle) loan.vehicle.hpStatus = 'noc_issued';
  (loan.schedule || []).forEach((row) => {
    if (row.status !== 'paid') {
      row.status = 'paid';
      row.paidPrincipal = row.principalComponent;
      row.paidInterest = row.interestComponent;
      row.paidAt = targetDate;
    }
  });

  const receiptNo = generateDocNumber('receipt');
  const receipt = {
    id: nextId('RCP'),
    receiptNo,
    branchId: loan.branchId || 'BR-1',
    loanId: loan.id,
    customerId: loan.customerId,
    receiptType: 're_loan_closure',
    paymentMode: mode,
    cashAmount: mode === 'cash' ? totalSettled : 0,
    bankAmount: mode === 'cash' ? 0 : totalSettled,
    amountReceived: totalSettled,
    principalSplit: principalBal,
    interestSplit: interestDue,
    penaltySplit: odPenaltyOrig,
    bounceSplit: bounceOrig,
    waiverAmount: 0,
    advanceCredit: 0,
    balanceAfter: 0,
    collectedBy: req.user.id,
    receiptDate: targetDate,
    syncSource: 'web',
    remarks: `Closed for Re-Loan · ${b.remarks || 'Refinance transfer'}`,
  };
  db.receipts.unshift(receipt);

  const debitLedger = mode === 'cash' ? 'Cash-in-Hand (HO)' : 'HDFC Bank Current A/c';
  const portfolioLedger = resolvePortfolioLedger(db, loan.loanType);
  if (principalBal > 0) {
    postJournalEntry({
      type: 'receipt', branchId: loan.branchId || 'BR-1',
      debitLedgerName: debitLedger, creditLedgerName: portfolioLedger,
      amount: principalBal, narration: `Re-Loan closure principal · ${loan.loanNo} (${receiptNo})`, createdBy: req.user.fullName,
    });
  }
  if (interestDue > 0) {
    postJournalEntry({
      type: 'receipt', branchId: loan.branchId || 'BR-1',
      debitLedgerName: debitLedger, creditLedgerName: 'Interest Income',
      amount: interestDue, narration: `Re-Loan closure interest · ${loan.loanNo} (${receiptNo})`, createdBy: req.user.fullName,
    });
  }
  if (penaltyDue > 0) {
    postJournalEntry({
      type: 'receipt', branchId: loan.branchId || 'BR-1',
      debitLedgerName: debitLedger, creditLedgerName: 'Penalty & Bounce Income',
      amount: penaltyDue, narration: `Re-Loan closure penalty/bounce · ${loan.loanNo} (${receiptNo})`, createdBy: req.user.fullName,
    });
  }

  const prefill = {
    loanType: loan.loanType,
    customerMode: 'existing',
    customerId: loan.customerId,
    branchId: loan.branchId,
    locationId: loan.locationId,
    agentId: loan.agentId,
    dealerId: loan.dealerId || '',
    assignedEmployeeId: loan.assignedEmployeeId || '',
    reLoanFromId: loan.id,
    reLoanFromNo: loan.loanNo,
    principalAmount: loan.principalAmount,
    annualInterestRate: loan.annualInterestRate,
    tenure: loan.tenure,
    interestType: loan.interestType,
    interestTiming: loan.interestTiming || 'post',
    coApplicant: loan.coApplicant || { name: '', phone: '', relation: 'Spouse', aadhaarPan: '', address: '' },
    media: loan.media || {},
    ...(loan.loanType === 'vehicle' && loan.vehicle ? {
      vehicleType: loan.vehicle.type || '2W',
      brand: loan.vehicle.brand || '',
      model: loan.vehicle.model || '',
      variant: loan.vehicle.variant || '',
      year: loan.vehicle.year || 2026,
      regNo: loan.vehicle.regNo || '',
      chassisNo: loan.vehicle.chassisNo || '',
      engineNo: loan.vehicle.engineNo || '',
      rtoCode: loan.vehicle.rtoCode || '',
      valuation: loan.vehicle.valuation || loan.principalAmount,
      insuranceCompany: loan.vehicle.insuranceCompany || 'HDFC ERGO',
      insurancePolicyNo: loan.vehicle.insurancePolicyNo || '',
      insuranceExpiry: loan.vehicle.insuranceExpiry || '',
      fcExpiry: loan.vehicle.fcExpiry || '',
      permitExpiry: loan.vehicle.permitExpiry || '',
      duplicateKeySubmitted: Boolean(loan.vehicle.duplicateKeySubmitted),
      rcStatus: loan.vehicle.rcStatus || 'received',
    } : {}),
    ...(loan.loanType === 'mortgage' && loan.mortgage ? {
      propertyType: loan.mortgage.propertyType || 'Residential House & Land',
      pattaNo: loan.mortgage.pattaNo || '',
      chittaNo: loan.mortgage.chittaNo || '',
      docNo: loan.mortgage.docNo || '',
      surveyNo: loan.mortgage.surveyNo || '',
      areaSqft: loan.mortgage.areaSqft || '',
      marketValue: loan.mortgage.marketValue || 0,
      guidelineValue: loan.mortgage.guidelineValue || 0,
      docHandoverStatus: loan.mortgage.docHandoverStatus || 'received',
    } : {}),
  };

  logAudit(req.user, {
    moduleKey: 'loans',
    action: 'UPDATE',
    entity: loan.loanNo,
    details: `Closed for Re-Loan (${receiptNo}) · Settled ₹${totalSettled}`,
  });
  persistState();
  res.json({ loan, receipt, prefill });
});

// ---------------------------------------------------------------------------
// FIXED DEPOSIT (FD) ENTRY CRUD & MATURITY
// ---------------------------------------------------------------------------
app.post('/api/fds', authenticate, authorize('loans', 'create'), (req, res) => {
  const db = getState();
  if (!Array.isArray(db.fixedDeposits)) db.fixedDeposits = [];
  const b = req.body || {};
  const depositAmount = roundMoney(Number(b.depositAmount) || 0);
  if (depositAmount <= 0) return res.status(400).json({ error: 'Positive deposit amount is required.' });

  let linkedCustomerId = b.customerId;
  let createdCustomer = null;
  if (b.customerMode === 'new' && b.newCustomer?.fullName && b.newCustomer?.phone) {
    const nc = b.newCustomer;
    createdCustomer = {
      id: nextId('CUST'), branchId: b.branchId || 'BR-1', code: `C-${1001 + db.customers.length}`,
      locationId: b.locationId || 'LOC-1', fullName: nc.fullName, phone: nc.phone,
      city: nc.city || 'Chennai', address: nc.address || '', occupation: nc.occupation || 'Depositor',
      monthlyIncome: Number(nc.monthlyIncome) || 40000, aadhaar: nc.aadhaar || '', pan: nc.pan || '', dl: '',
      kycStatus: 'pending', docs: { aadhaar: Boolean(nc.aadhaar), pan: Boolean(nc.pan), dl: false, rc: false, idProof: Boolean(nc.aadhaar || nc.pan) },
      coApplicant: { name: '', phone: '', relation: 'Spouse', aadhaarPan: '', address: '' },
      guarantor: { name: '', phone: '' }, photoUrl: null,
    };
    db.customers.unshift(createdCustomer);
    linkedCustomerId = createdCustomer.id;
  }
  if (!linkedCustomerId) return res.status(400).json({ error: 'Customer selection or new customer name & mobile required.' });

  const calc = calculateFdMaturity({
    depositAmount,
    annualRate: Number(b.annualRate) || 8.5,
    tenureMonths: Number(b.tenureMonths) || 12,
    payoutFrequency: b.payoutFrequency || 'maturity',
    startDate: b.startDate,
  });
  const fdNo = generateDocNumber('fixed_deposit');
  const fd = {
    id: nextId('FD'), fdNo, branchId: b.branchId || 'BR-1', customerId: linkedCustomerId,
    depositAmount: calc.depositAmount, annualRate: calc.annualRate, tenureMonths: calc.tenureMonths,
    payoutFrequency: calc.payoutFrequency, periodicPayout: calc.periodicPayout,
    totalInterest: calc.totalInterest, maturityAmount: calc.maturityAmount,
    nomineeName: b.nomineeName || '', nomineeRelation: b.nomineeRelation || 'Spouse',
    startDate: calc.startDate, maturityDate: calc.maturityDate, status: 'active',
    paymentMode: b.paymentMode || 'bank_transfer', remarks: b.remarks || '',
    createdAt: new Date().toISOString().slice(0, 10),
  };
  db.fixedDeposits.unshift(fd);
  postJournalEntry({
    type: 'receipt', branchId: fd.branchId,
    debitLedgerName: fd.paymentMode === 'cash' ? 'Cash-in-Hand (HO)' : 'HDFC Bank Current A/c',
    creditLedgerName: 'Fixed Deposit Liability',
    amount: fd.depositAmount,
    narration: `FD Deposit ${fdNo} · ${fd.tenureMonths}m @ ${fd.annualRate}%`,
    createdBy: req.user.fullName,
  });
  logAudit(req.user, { moduleKey: 'loans', action: 'CREATE', entity: fdNo, details: `Created FD ₹${depositAmount}` });
  persistState();
  res.status(201).json({ fd, customer: createdCustomer });
});

app.put('/api/fds/:id', authenticate, authorize('loans', 'edit'), (req, res) => {
  const db = getState();
  const fd = (db.fixedDeposits || []).find((x) => x.id === req.params.id);
  if (!fd) return res.status(404).json({ error: 'FD not found.' });
  if (fd.status === 'closed') {
    return res.status(409).json({ error: 'A closed FD cannot be edited.' });
  }
  const b = req.body || {};
  if (b.status === 'closed') {
    return res.status(400).json({ error: 'Use the Maturity Close workflow to close an FD.' });
  }
  const calc = calculateFdMaturity({
    depositAmount: b.depositAmount ?? fd.depositAmount,
    annualRate: b.annualRate ?? fd.annualRate,
    tenureMonths: b.tenureMonths ?? fd.tenureMonths,
    payoutFrequency: b.payoutFrequency ?? fd.payoutFrequency,
    startDate: b.startDate ?? fd.startDate,
  });
  if (b.status === 'matured' && calc.maturityDate > new Date().toISOString().slice(0, 10)) {
    return res.status(409).json({ error: `FD maturity date ${calc.maturityDate} has not been reached.` });
  }
  Object.assign(fd, calc, {
    branchId: b.branchId ?? fd.branchId,
    nomineeName: b.nomineeName ?? fd.nomineeName,
    nomineeRelation: b.nomineeRelation ?? fd.nomineeRelation,
    paymentMode: b.paymentMode ?? fd.paymentMode,
    status: b.status ?? fd.status,
    remarks: b.remarks ?? fd.remarks,
  });
  persistState();
  res.json({ fd });
});

app.patch('/api/fds/:id/close', authenticate, authorize('loans', 'edit'), async (req, res) => {
  const db = getState();
  const fd = (db.fixedDeposits || []).find((x) => x.id === req.params.id);
  if (!fd) return res.status(404).json({ error: 'FD not found.' });
  const today = new Date().toISOString().slice(0, 10);
  const maturity = resolveFdMaturityClose(fd, { payoutAmount: req.body?.payoutAmount, today });
  if (!maturity.ok) {
    return res.status(maturity.status).json({
      error: maturity.error,
      code: maturity.code,
      ...(maturity.expectedPayout !== undefined ? { expectedPayout: maturity.expectedPayout } : {}),
    });
  }
  const { expectedPayout, principalPart, interestPart } = maturity;
  fd.status = 'closed';
  fd.closedAt = new Date().toISOString();
  fd.closedBy = req.user.fullName;
  fd.closurePayoutAmount = expectedPayout;
  fd.closureBalanceChecked = true;
  if (principalPart > 0) {
    postJournalEntry({
      type: 'expense', branchId: fd.branchId,
      debitLedgerName: 'Fixed Deposit Liability',
      creditLedgerName: 'HDFC Bank Current A/c',
      amount: principalPart,
      narration: `FD Maturity principal payout ${fd.fdNo}`,
      createdBy: req.user.fullName,
    });
  }
  if (interestPart > 0) {
    postJournalEntry({
      type: 'expense', branchId: fd.branchId,
      debitLedgerName: 'Investor & FD Interest Expense',
      creditLedgerName: 'HDFC Bank Current A/c',
      amount: interestPart,
      narration: `FD Maturity interest payout ${fd.fdNo}`,
      createdBy: req.user.fullName,
    });
  }
  logAudit(req.user, {
    moduleKey: 'loans',
    action: 'CLOSE',
    entity: fd.fdNo,
    details: `Maturity closed with verified payout ₹${expectedPayout}`,
  });
  await persistState();
  res.json({ fd });
});

app.delete('/api/fds/:id', authenticate, authorize('loans', 'delete'), (req, res) => {
  const db = getState();
  db.fixedDeposits = (db.fixedDeposits || []).filter((x) => x.id !== req.params.id);
  persistState();
  res.json({ ok: true });
});

// ---------------------------------------------------------------------------
// SEIZING ENTRY, STAFF BATA DUAL COSTING, RELEASE & AUCTION SETTLEMENT
// ---------------------------------------------------------------------------
app.post('/api/seizures', authenticate, authorize('loans', 'create'), (req, res) => {
  const db = getState();
  const {
    loanId, seizedAt, reason, yardLocation, assignedStaffId, seizingAgent,
    customerRecoveryCharge, staffBata, towingCharges, legalCharges, yardRentPerDay,
    conditionNotes, conditionPhotos,
  } = req.body || {};
  const loan = db.loans.find((l) => l.id === loanId);
  if (!loan) return res.status(404).json({ error: 'Loan not found.' });
  const staffUser = assignedStaffId ? db.users.find((u) => u.id === assignedStaffId) : null;
  if (assignedStaffId && !staffUser) {
    return res.status(400).json({ error: 'Select a valid employee from the Staff directory.' });
  }
  const recoveryCharge = roundMoney(Number(customerRecoveryCharge) || 0);
  const bata = roundMoney(Number(staffBata) || 0);
  const netMargin = roundMoney(recoveryCharge - bata);

  loan.status = 'seized';
  if (recoveryCharge > 0) {
    loan.bounceChargesDue = roundMoney((loan.bounceChargesDue || 0) + recoveryCharge);
  }

  const memoNo = generateDocNumber('seizure');
  const photos = Array.isArray(conditionPhotos) ? conditionPhotos.filter(Boolean) : [];
  const seizure = {
    id: nextId('SZ'), memoNo, branchId: loan.branchId || 'BR-1', loanId,
    seizedAt: seizedAt || new Date().toISOString().slice(0, 16),
    reason: reason || 'Payment default',
    yardLocation: yardLocation || 'Main Yard',
    yardSlot: req.body?.yardSlot || 'A-01',
    assignedStaffId: assignedStaffId || null,
    seizingAgent: staffUser?.fullName || seizingAgent || req.user.fullName,
    assignmentStatus: assignedStaffId ? 'assigned' : 'unassigned',
    assignedAt: assignedStaffId ? new Date().toISOString() : null,
    handedOverAt: null,
    assignmentHistory: assignedStaffId ? [{
      status: 'assigned',
      staffId: assignedStaffId,
      staffName: staffUser?.fullName || seizingAgent || req.user.fullName,
      at: new Date().toISOString(),
      by: req.user.fullName,
    }] : [],
    customerRecoveryCharge: recoveryCharge,
    staffBata: bata,
    netRecoveryMargin: netMargin,
    towingCharges: roundMoney(Number(towingCharges) || 0),
    legalCharges: roundMoney(Number(legalCharges) || 0),
    yardRentPerDay: Number(yardRentPerDay) || 150,
    conditionNotes: conditionNotes || '',
    conditionPhotos: photos,
    beforePhotos: Array.isArray(req.body?.beforePhotos) ? req.body.beforePhotos.filter(Boolean) : [],
    afterPhotos: Array.isArray(req.body?.afterPhotos) ? req.body.afterPhotos.filter(Boolean) : [],
    photoCount: photos.length,
    status: 'in_yard', settlementType: 'none', settlementAmount: null, profitLoss: null,
  };
  db.seizures.unshift(seizure);

  if (recoveryCharge > 0) {
    postJournalEntry({
      type: 'income', branchId: seizure.branchId,
      debitLedgerName: 'Vehicle Loan Portfolio', creditLedgerName: 'Customer Recovery Charges',
      amount: recoveryCharge, narration: `Seizure recovery charge billed · ${memoNo} (${loan.loanNo})`,
      createdBy: req.user.fullName,
    });
  }
  if (bata > 0) {
    postJournalEntry({
      type: 'expense', branchId: seizure.branchId,
      debitLedgerName: 'Staff Seizing Bata Expense', creditLedgerName: 'Cash-in-Hand (HO)',
      amount: bata, narration: `Seizing bata paid to ${seizure.seizingAgent} · ${memoNo}`,
      createdBy: req.user.fullName,
    });
  }

  logAudit(req.user, { moduleKey: 'loans', action: 'CREATE', entity: memoNo, details: `Seized vehicle for ${loan.loanNo} (Charge ₹${recoveryCharge} / Bata ₹${bata})` });
  if (assignedStaffId) {
    logAudit(req.user, {
      moduleKey: 'loans',
      action: 'ASSIGN',
      entity: memoNo,
      details: `Assigned to ${staffUser?.fullName || assignedStaffId} at ${seizure.assignedAt}`,
    });
  }
  persistState();
  res.status(201).json({ seizure });
});

app.put('/api/seizures/:id', authenticate, authorize('loans', 'edit'), async (req, res) => {
  const db = getState();
  const sz = getSeizure(db, req.params.id);
  if (!sz) return res.status(404).json({ error: 'Seizure record not found.' });
  const b = req.body || {};
  const staffUser = b.assignedStaffId ? db.users.find((u) => u.id === b.assignedStaffId) : null;
  const previousStaffId = sz.assignedStaffId || null;
  const nextStaffId = b.assignedStaffId !== undefined ? (b.assignedStaffId || null) : previousStaffId;
  if (b.assignedStaffId && !staffUser) {
    return res.status(400).json({ error: 'Select a valid employee from the Staff directory.' });
  }
  const assignmentChanged = previousStaffId !== nextStaffId;
  const now = new Date().toISOString();
  const assignmentHistory = Array.isArray(sz.assignmentHistory) ? [...sz.assignmentHistory] : [];
  let assignmentStatus = sz.assignmentStatus || (previousStaffId ? 'assigned' : 'unassigned');
  let assignedAt = sz.assignedAt || null;
  let handedOverAt = sz.handedOverAt || null;
  let assignmentEvent = '';
  if (assignmentChanged) {
    assignmentStatus = nextStaffId ? 'assigned' : 'unassigned';
    assignedAt = nextStaffId ? now : null;
    handedOverAt = null;
    assignmentEvent = assignmentStatus;
  }
  const requestedAssignmentStatus = b.assignmentStatus;
  if (!assignmentChanged && requestedAssignmentStatus && requestedAssignmentStatus !== assignmentStatus) {
    if (requestedAssignmentStatus === 'handed_over' && nextStaffId && assignmentStatus === 'assigned') {
      assignmentStatus = 'handed_over';
      handedOverAt = now;
      assignmentEvent = 'handed_over';
    } else if (requestedAssignmentStatus === 'assigned' && nextStaffId && assignmentStatus === 'handed_over') {
      assignmentStatus = 'assigned';
      handedOverAt = null;
      assignmentEvent = 'assigned';
    } else if (requestedAssignmentStatus === 'unassigned' && !nextStaffId) {
      assignmentStatus = 'unassigned';
      assignmentEvent = 'unassigned';
    } else {
      return res.status(400).json({ error: 'Invalid staff assignment status transition.' });
    }
  }
  Object.assign(sz, {
    seizedAt: b.seizedAt ?? sz.seizedAt,
    reason: b.reason ?? sz.reason,
    yardLocation: b.yardLocation ?? sz.yardLocation,
    assignedStaffId: nextStaffId,
    seizingAgent: staffUser?.fullName || b.seizingAgent || sz.seizingAgent,
    assignmentStatus,
    assignedAt,
    handedOverAt,
    assignmentHistory,
    customerRecoveryCharge: b.customerRecoveryCharge !== undefined ? roundMoney(Number(b.customerRecoveryCharge) || 0) : sz.customerRecoveryCharge,
    staffBata: b.staffBata !== undefined ? roundMoney(Number(b.staffBata) || 0) : sz.staffBata,
    towingCharges: b.towingCharges !== undefined ? roundMoney(Number(b.towingCharges) || 0) : sz.towingCharges,
    legalCharges: b.legalCharges !== undefined ? roundMoney(Number(b.legalCharges) || 0) : sz.legalCharges,
    yardRentPerDay: b.yardRentPerDay !== undefined ? Number(b.yardRentPerDay) || 150 : sz.yardRentPerDay,
    conditionNotes: b.conditionNotes ?? sz.conditionNotes,
    conditionPhotos: Array.isArray(b.conditionPhotos) ? b.conditionPhotos : sz.conditionPhotos,
  });
  sz.netRecoveryMargin = roundMoney((sz.customerRecoveryCharge || 0) - (sz.staffBata || 0));
  sz.photoCount = (sz.conditionPhotos || []).length;
  if (assignmentEvent) {
    const assignedName = staffUser?.fullName || sz.seizingAgent || nextStaffId || 'Staff';
    const event = {
      status: assignmentEvent,
      staffId: nextStaffId,
      staffName: assignedName,
      at: now,
      by: req.user.fullName,
    };
    sz.assignmentHistory.push(event);
    logAudit(req.user, {
      moduleKey: 'loans',
      action: 'ASSIGN',
      entity: sz.memoNo,
      details: `${assignmentEvent === 'handed_over' ? 'Handed over to' : assignmentEvent === 'unassigned' ? 'Unassigned from' : 'Assigned to'} ${assignedName} at ${now}`,
    });
  }
  await persistState();
  res.json({ seizure: sz });
});

app.post('/api/seizures/:id/payment-corrections', authenticate, authorize('loans', 'edit'), async (req, res) => {
  const db = getState();
  const seizure = getSeizure(db, req.params.id);
  if (!seizure) return res.status(404).json({ error: 'Seizure record not found.' });
  if (seizure.status !== 'in_yard') {
    return res.status(409).json({ error: 'Payment entries can only be corrected while the vehicle is in the yard.' });
  }
  const loan = db.loans.find((item) => item.id === seizure.loanId);
  if (!loan) return res.status(404).json({ error: 'Linked loan was not found.' });
  const resolvedCorrection = resolveSeizurePaymentCorrection({
    seizure,
    loan,
    type: req.body?.type,
    amount: req.body?.amount,
    reason: req.body?.reason,
  });
  if (!resolvedCorrection.ok) {
    return res.status(resolvedCorrection.status).json({
      error: resolvedCorrection.error,
      ...(resolvedCorrection.code ? { code: resolvedCorrection.code } : {}),
    });
  }
  const {
    type,
    reason,
    previousAmount,
    correctedAmount: amount,
    adjustmentAmount: delta,
  } = resolvedCorrection;
  const fieldLabel = type === 'customerRecoveryCharge' ? 'customer recovery charge' : 'staff bata';

  if (type === 'customerRecoveryCharge') {
    loan.bounceChargesDue = roundMoney(Math.max(0, (Number(loan.bounceChargesDue) || 0) + delta));
    postJournalEntry({
      type: delta > 0 ? 'income' : 'expense',
      branchId: seizure.branchId || loan.branchId || 'BR-1',
      debitLedgerName: delta > 0 ? 'Vehicle Loan Portfolio' : 'Customer Recovery Charges',
      creditLedgerName: delta > 0 ? 'Customer Recovery Charges' : 'Vehicle Loan Portfolio',
      amount: Math.abs(delta),
      narration: `Seizure recovery charge correction · ${seizure.memoNo}`,
      createdBy: req.user.fullName,
    });
  } else {
    postJournalEntry({
      type: delta > 0 ? 'expense' : 'receipt',
      branchId: seizure.branchId || loan.branchId || 'BR-1',
      debitLedgerName: delta > 0 ? 'Staff Seizing Bata Expense' : 'Cash-in-Hand (HO)',
      creditLedgerName: delta > 0 ? 'Cash-in-Hand (HO)' : 'Staff Seizing Bata Expense',
      amount: Math.abs(delta),
      narration: `Seizure staff bata correction · ${seizure.memoNo}`,
      createdBy: req.user.fullName,
    });
  }
  seizure[type] = amount;
  seizure.netRecoveryMargin = roundMoney((Number(seizure.customerRecoveryCharge) || 0) - (Number(seizure.staffBata) || 0));
  if (!Array.isArray(seizure.paymentCorrections)) seizure.paymentCorrections = [];
  const correction = {
    id: nextId('SZC'),
    type,
    previousAmount,
    correctedAmount: amount,
    adjustmentAmount: delta,
    reason: reason.trim(),
    correctedAt: new Date().toISOString(),
    correctedBy: req.user.fullName,
  };
  seizure.paymentCorrections.push(correction);
  logAudit(req.user, {
    moduleKey: 'loans',
    action: 'CORRECT',
    entity: seizure.memoNo,
    details: `Corrected ${fieldLabel} from ₹${previousAmount} to ₹${amount}. Reason: ${correction.reason}`,
  });
  await persistState();
  res.json({ seizure, correction });
});

app.delete('/api/seizures/:id', authenticate, authorize('loans', 'delete'), (req, res) => {
  const db = getState();
  db.seizures = db.seizures.filter((s) => s.id !== req.params.id);
  persistState();
  res.json({ ok: true });
});

app.post('/api/seizures/:id/settle', authenticate, authorize('loans', 'edit'), (req, res) => {
  const db = getState();
  const sz = getSeizure(db, req.params.id);
  if (!sz) return res.status(404).json({ error: 'Seizure record not found.' });
  const loan = db.loans.find((l) => l.id === sz.loanId);
  const mode = req.body.mode === 'released' ? 'released' : 'auctioned';
  const amt = roundMoney(Number(req.body.settlementAmount) || 0);
  const calc = calculateSeizureSettlement({
    totalLoanDue: (loan?.outstandingPrincipal || 0) + (loan?.odPenaltyDue || 0) + (loan?.bounceChargesDue || 0),
    daysInYard: Math.max(1, Math.ceil((Date.now() - new Date(sz.seizedAt).getTime()) / 86400000)),
    dailyYardRent: sz.yardRentPerDay,
    towingCharges: sz.towingCharges,
    legalCharges: sz.legalCharges,
    auctionSaleAmount: amt,
  });
  sz.status = mode;
  sz.settlementType = mode;
  sz.settlementAmount = amt;
  sz.profitLoss = mode === 'auctioned' ? calc.netLossGain : 0;
  if (loan) {
    loan.status = mode === 'released' ? 'active' : 'closed';
    if (mode === 'auctioned') loan.outstandingPrincipal = 0;
  }
  postJournalEntry({
    type: 'receipt',
    branchId: sz.branchId || 'BR-1',
    debitLedgerName: 'HDFC Bank Current A/c',
    creditLedgerName: 'Vehicle Loan Portfolio',
    amount: amt,
    narration: `${sz.memoNo} ${mode} settlement`,
    createdBy: req.user.fullName,
  });
  persistState();
  res.json({ seizure: sz, settlement: calc });
});

// ---------------------------------------------------------------------------
// BILLING, FORECLOSURE & FOLLOW-UPS
// ---------------------------------------------------------------------------
app.post('/api/receipts', authenticate, authorize('billing', 'create'), (req, res) => {
  const db = getState();
  const {
    loanId, paymentMode = 'upi', amountReceived, cashAmount, bankAmount,
    waiverAmount = 0, remarks = '', receiptType = 'emi',
    receiptDate, syncSource = 'web', settlementPct,
  } = req.body || {};
  const clientUuid = req.body?.clientUuid || req.body?.client_uuid;
  const isVoiceAssistantMutation = req.body?.source === 'voice_assistant';

  if (isVoiceAssistantMutation && !clientUuid) {
    return res.status(400).json({ error: 'A client UUID is required for assistant finance actions.', code: 'CLIENT_UUID_REQUIRED' });
  }

  // Idempotency check for offline sync replay
  if (clientUuid) {
    const replay = resolveCollectionReplay(db, clientUuid);
    if (replay?.kind === 'receipt') {
      return res.json({ receipt: replay.receipt, loan: replay.loan, duplicate: true });
    }
    if (replay?.kind === 'conflict') {
      return res.status(202).json({ conflict: true, item: replay.item, duplicate: true });
    }
    if (replay?.kind === 'approval') {
      return res.json({ pendingApproval: true, approval: replay.item, duplicate: true });
    }
  }

  const loan = getLoan(db, loanId);
  const amt = roundMoney(Number(amountReceived));
  if (!loan || !Number.isFinite(amt) || amt <= 0) {
    return res.status(400).json({ error: 'Valid loan and positive amount required.' });
  }

  const todayStr = new Date().toISOString().slice(0, 10);
  const targetDate = receiptDate ? String(receiptDate).slice(0, 10) : todayStr;
  const isSuper = req.user.roleSlug === 'superadmin' || req.user.roleSlug === 'admin';

  // Backdated entry lock: route non-Superadmin backdated receipts into approval queue
  if (targetDate < todayStr && !isSuper) {
    if (!Array.isArray(db.backdatedApprovals)) db.backdatedApprovals = [];
    const reqItem = {
      id: nextId('APR'),
      entityType: 'receipt',
      clientUuid: clientUuid || null,
      loanId: loan.id,
      loanNo: loan.loanNo,
      requestedBy: req.user.fullName,
      requestedById: req.user.id,
      requestedDate: targetDate,
      submittedAt: new Date().toISOString(),
      amount: amt,
      paymentMode,
      cashAmount: paymentMode === 'cash' ? amt : (paymentMode === 'split' ? roundMoney(Number(cashAmount) || 0) : 0),
      bankAmount: paymentMode === 'cash' ? 0 : (paymentMode === 'split' ? roundMoney(Number(bankAmount) || 0) : amt),
      waiverAmount: roundMoney(Number(waiverAmount) || 0),
      receiptType,
      remarks: remarks || 'Backdated receipt pending Superadmin review',
      ip: req.ip || '',
      userAgent: String(req.headers['user-agent'] || '').slice(0, 200),
      status: 'pending',
    };
    db.backdatedApprovals.unshift(reqItem);
    logAudit(req.user, {
      moduleKey: 'billing', action: 'APPROVAL_REQUEST', entity: loan.loanNo,
      details: `Backdated receipt (${targetDate}) ₹${amt} queued for approval`,
      ip: req.ip || '', userAgent: String(req.headers['user-agent'] || '').slice(0, 160),
    });
    persistState();
    return res.status(202).json({ pendingApproval: true, approval: reqItem, message: 'Backdated receipt sent for Superadmin approval.' });
  }

  // Flag conflict if offline receipt targets an already-closed loan
  if (syncSource === 'offline_sync' && ['closed', 'foreclosed'].includes(loan.status)) {
    if (!Array.isArray(db.syncConflicts)) db.syncConflicts = [];
    const conflict = {
      id: nextId('CNF'),
      clientUuid: clientUuid || nextId('UUID'),
      entityType: 'receipt',
      loanId: loan.id,
      loanNo: loan.loanNo,
      payload: req.body,
      reason: `Offline payment ₹${amt} synced for already-${loan.status} loan ${loan.loanNo}`,
      status: 'open',
      createdAt: new Date().toISOString(),
    };
    db.syncConflicts.unshift(conflict);
    persistState();
    return res.status(202).json({ conflict: true, item: conflict });
  }

  const paymentAmounts = resolvePaymentAmounts(paymentMode, amt, cashAmount, bankAmount);
  if (!paymentAmounts.valid) {
    return res.status(400).json({ error: 'For Split payment, Cash + Bank amounts must equal Amount Received.' });
  }
  const resolvedCash = paymentAmounts.cashAmount;
  const resolvedBank = paymentAmounts.bankAmount;

  let alloc;
  if (receiptType === 'settlement') {
    const quote = calculateSettlementQuote({
      totalLoanAmount: loan.totalPayable || loan.principalAmount,
      alreadyPaid: roundMoney((loan.principalAmount || 0) - (loan.outstandingPrincipal || 0)),
      outstandingPrincipal: loan.outstandingPrincipal,
      settlementPct: Number(settlementPct ?? db.settings?.defaultSettlementPct ?? 2.5),
      penaltyDue: (loan.odPenaltyDue || 0) + (loan.bounceChargesDue || 0),
      waiver: Number(waiverAmount) || 0,
    });
    if (isVoiceAssistantMutation && !settlementAmountMatchesQuote(amt, quote)) {
      return res.status(400).json({
        error: 'Settlement amount must match the calculated payoff.',
        code: 'SETTLEMENT_AMOUNT_MISMATCH',
        settlementQuote: quote,
      });
    }
    alloc = {
      bounceSplit: roundMoney(loan.bounceChargesDue || 0),
      penaltySplit: roundMoney(loan.odPenaltyDue || 0),
      interestSplit: quote.settlementInterest,
      principalSplit: quote.balancePrincipal,
      rebateWaiver: quote.waiver,
      advanceCredit: 0,
    };
    loan.bounceChargesDue = 0;
    loan.odPenaltyDue = 0;
    loan.outstandingInterest = 0;
    loan.outstandingPrincipal = 0;
    loan.dpdDays = 0;
    loan.status = 'closed';
    loan.nocNo = generateDocNumber('noc');
    if (loan.vehicle) loan.vehicle.hpStatus = 'noc_issued';
    loan.schedule.forEach((row) => {
      if (row.status !== 'paid') {
        row.status = 'paid';
        row.paidPrincipal = row.principalComponent;
        row.paidInterest = row.interestComponent;
        row.paidAt = targetDate;
      }
    });
  } else {
    const nextInst = loan.schedule.find((r) => r.status !== 'paid');
    alloc = allocateCollection({
      amountReceived: amt,
      bounceDue: loan.bounceChargesDue,
      penaltyDue: loan.odPenaltyDue,
      interestDue: nextInst ? roundMoney(Math.max(0, nextInst.interestComponent - nextInst.paidInterest)) : loan.outstandingInterest,
      principalDue: nextInst ? roundMoney(Math.max(0, nextInst.principalComponent - nextInst.paidPrincipal)) : loan.outstandingPrincipal,
      rebateWaiver: Number(waiverAmount) || 0,
    });

    loan.bounceChargesDue = roundMoney(Math.max(0, loan.bounceChargesDue - alloc.bounceSplit));
    loan.odPenaltyDue = roundMoney(Math.max(0, loan.odPenaltyDue - alloc.penaltySplit - alloc.rebateWaiver));
    loan.outstandingInterest = roundMoney(Math.max(0, loan.outstandingInterest - alloc.interestSplit));
    loan.outstandingPrincipal = roundMoney(Math.max(0, loan.outstandingPrincipal - alloc.principalSplit));
    loan.advanceBalance = roundMoney(loan.advanceBalance + alloc.advanceCredit);

    if (nextInst && (alloc.principalSplit > 0 || alloc.interestSplit > 0)) {
      nextInst.paidPrincipal = roundMoney((nextInst.paidPrincipal || 0) + alloc.principalSplit);
      nextInst.paidInterest = roundMoney((nextInst.paidInterest || 0) + alloc.interestSplit);
      if (nextInst.paidPrincipal >= nextInst.principalComponent - 0.5 && nextInst.paidInterest >= nextInst.interestComponent - 0.5) {
        nextInst.status = 'paid';
        nextInst.paidAt = targetDate;
      }
    }

    if (loan.outstandingPrincipal <= 0.5) {
      loan.status = 'closed';
      loan.dpdDays = 0;
      loan.nocNo = generateDocNumber('noc');
    } else if (loan.odPenaltyDue === 0 && loan.bounceChargesDue === 0) {
      loan.status = 'active';
      loan.dpdDays = 0;
    }
  }

  const receiptNo = generateDocNumber('receipt');
  const receipt = {
    id: nextId('RCP'), receiptNo, branchId: loan.branchId || 'BR-1', loanId: loan.id, customerId: loan.customerId,
    receiptType: receiptType === 'settlement' ? 'settlement' : (alloc.advanceCredit > 0 ? 'advance' : receiptType),
    paymentMode, cashAmount: resolvedCash, bankAmount: resolvedBank, amountReceived: amt,
    principalSplit: alloc.principalSplit, interestSplit: alloc.interestSplit,
    penaltySplit: alloc.penaltySplit, bounceSplit: alloc.bounceSplit,
    waiverAmount: alloc.rebateWaiver, advanceCredit: alloc.advanceCredit,
    balanceAfter: loan.outstandingPrincipal,
    collectedBy: req.user.id, receiptDate: targetDate,
    syncSource, clientUuid: clientUuid || null, remarks,
  };
  db.receipts.unshift(receipt);

  // Strict double-entry posting per component (Principal, Interest, Penalty/Bounce)
  const portfolioLedger = resolvePortfolioLedger(db, loan.loanType);
  const legs = [
    { credit: portfolioLedger, amount: roundMoney((alloc.principalSplit || 0) + (alloc.advanceCredit || 0)), label: 'Principal' },
    { credit: 'Interest Income', amount: roundMoney(alloc.interestSplit || 0), label: 'Interest' },
    { credit: 'Penalty & Bounce Income', amount: roundMoney((alloc.penaltySplit || 0) + (alloc.bounceSplit || 0)), label: 'Penalty/Bounce' },
  ].filter((leg) => leg.amount > 0);

  let cashRemaining = resolvedCash;
  let bankRemaining = resolvedBank;
  for (const leg of legs) {
    let rem = leg.amount;
    if (cashRemaining > 0 && rem > 0) {
      const takeCash = roundMoney(Math.min(cashRemaining, rem));
      cashRemaining = roundMoney(cashRemaining - takeCash);
      rem = roundMoney(rem - takeCash);
      postJournalEntry({
        type: 'receipt',
        branchId: loan.branchId || 'BR-1',
        debitLedgerName: 'Cash-in-Hand (HO)',
        creditLedgerName: leg.credit,
        amount: takeCash,
        narration: `${receiptNo} · ${loan.loanNo} ${leg.label} (CASH)`,
        createdBy: req.user.fullName,
      });
    }
    if (bankRemaining > 0 && rem > 0) {
      const takeBank = roundMoney(Math.min(bankRemaining, rem));
      bankRemaining = roundMoney(bankRemaining - takeBank);
      rem = roundMoney(rem - takeBank);
      postJournalEntry({
        type: 'receipt',
        branchId: loan.branchId || 'BR-1',
        debitLedgerName: 'ICICI Collection UPI A/c',
        creditLedgerName: leg.credit,
        amount: takeBank,
        narration: `${receiptNo} · ${loan.loanNo} ${leg.label} (${paymentMode === 'split' ? 'SPLIT BANK' : paymentMode.toUpperCase()})`,
        createdBy: req.user.fullName,
      });
    }
  }
  logAudit(req.user, {
    moduleKey: 'billing', action: 'CREATE', entity: receiptNo,
    details: `Collected ₹${amt} (${paymentMode} · ${receipt.receiptType}) for ${loan.loanNo}`,
    ip: req.ip || '', userAgent: String(req.headers['user-agent'] || '').slice(0, 160),
  });
  persistState();
  res.status(201).json({ receipt, loan });
});

app.post('/api/loans/:id/foreclose', authenticate, authorize('billing', 'create'), (req, res) => {
  const db = getState();
  const loan = getLoan(db, req.params.id);
  if (!loan) return res.status(404).json({ error: 'Loan not found.' });
  const quote = calculateForeclosureQuote({
    outstandingPrincipal: loan.outstandingPrincipal,
    accruedInterest: Math.min(loan.outstandingInterest, roundMoney(loan.emiAmount * 0.2)),
    foreclosureChargePct: Number(req.body.foreclosureChargePct ?? 4),
    odPenaltyDue: loan.odPenaltyDue,
    bounceDue: loan.bounceChargesDue,
    rebateWaiver: Number(req.body.waiverAmount ?? 0),
  });
  loan.status = 'foreclosed';
  loan.outstandingPrincipal = 0;
  loan.outstandingInterest = 0;
  loan.odPenaltyDue = 0;
  loan.bounceChargesDue = 0;
  loan.dpdDays = 0;
  loan.nocNo = generateDocNumber('noc');
  if (loan.vehicle) loan.vehicle.hpStatus = 'noc_issued';

  const receiptNo = generateDocNumber('receipt');
  const receipt = {
    id: nextId('RCP'), receiptNo, branchId: loan.branchId || 'BR-1', loanId: loan.id, customerId: loan.customerId,
    receiptType: 'foreclosure', paymentMode: req.body.paymentMode || 'bank_transfer',
    amountReceived: quote.netSettlement, principalSplit: quote.remainingPrincipal,
    interestSplit: quote.accruedInterest, penaltySplit: quote.odPenaltyDue,
    bounceSplit: quote.bounceDue, waiverAmount: quote.rebateWaiver, advanceCredit: 0,
    collectedBy: req.user.id, receiptDate: new Date().toISOString().slice(0, 10),
    syncSource: 'web', remarks: `Foreclosure settled · NOC ${loan.nocNo}`,
  };
  db.receipts.unshift(receipt);
  const fcPortfolio = loan.loanType === 'mortgage' ? 'Mortgage Loan Portfolio' : 'Vehicle Loan Portfolio';
  const fcDebit = (req.body.paymentMode || 'bank_transfer') === 'cash' ? 'Cash-in-Hand (HO)' : 'HDFC Bank Current A/c';
  const fcPrincipal = roundMoney(Math.max(0, Math.min(quote.remainingPrincipal, quote.netSettlement)));
  const fcInterest = roundMoney(Math.max(0, Math.min(quote.accruedInterest, quote.netSettlement - fcPrincipal)));
  const fcFees = roundMoney(Math.max(0, quote.netSettlement - fcPrincipal - fcInterest));
  if (fcPrincipal > 0) {
    postJournalEntry({
      type: 'receipt', branchId: loan.branchId || 'BR-1',
      debitLedgerName: fcDebit, creditLedgerName: fcPortfolio,
      amount: fcPrincipal, narration: `Foreclosure principal ${loan.loanNo} · ${loan.nocNo}`, createdBy: req.user.fullName,
    });
  }
  if (fcInterest > 0) {
    postJournalEntry({
      type: 'receipt', branchId: loan.branchId || 'BR-1',
      debitLedgerName: fcDebit, creditLedgerName: 'Interest Income',
      amount: fcInterest, narration: `Foreclosure interest ${loan.loanNo} · ${loan.nocNo}`, createdBy: req.user.fullName,
    });
  }
  if (fcFees > 0) {
    postJournalEntry({
      type: 'receipt', branchId: loan.branchId || 'BR-1',
      debitLedgerName: fcDebit, creditLedgerName: 'Penalty & Bounce Income',
      amount: fcFees, narration: `Foreclosure charges/penalty ${loan.loanNo} · ${loan.nocNo}`, createdBy: req.user.fullName,
    });
  }
  persistState();
  res.json({ receipt, loan, quote });
});

app.post('/api/followups', authenticate, authorize('pending', 'create'), (req, res) => {
  const db = getState();
  const { loanId, channel = 'call', ptpDate = null, ptpAmount = 0, status = 'promised', notes = '' } = req.body || {};
  const clientUuid = req.body?.clientUuid || req.body?.client_uuid;
  if (clientUuid) {
    const existing = (db.followups || []).find((f) => (
      f.clientUuid === clientUuid
      && String(f.branchId || '') === req.scope.branchId
      && (f.bookType || 'accounted') === req.scope.bookType
    ));
    if (existing) return res.json({ followup: existing, duplicate: true });
  }
  const fu = {
    id: nextId('FU'), loanId, channel, ptpDate, ptpAmount: Number(ptpAmount) || 0, status,
    notes, clientUuid: clientUuid || null, createdAt: new Date().toISOString().slice(0, 10), createdBy: req.user.fullName,
  };
  db.followups.unshift(fu);
  persistState();
  res.status(201).json({ followup: fu });
});

// ---------------------------------------------------------------------------
// ACCOUNTS (Ledgers, Vouchers & Day-End Closing)
// ---------------------------------------------------------------------------
app.post('/api/accounts/ledgers', authenticate, authorize('accounts', 'create'), (req, res) => {
  const db = getState();
  const { code, name, group = 'Expense', subGroup = 'Operating', ledgerCategory = '', balance = 0 } = req.body || {};
  if (!name) return res.status(400).json({ error: 'Ledger name required.' });
  const allowedGroups = ['Asset', 'Liability', 'Capital', 'Income', 'Expense'];
  const safeGroup = allowedGroups.includes(group) ? group : 'Expense';
  const defaultCat = safeGroup === 'Capital' ? 'Capital Account'
    : safeGroup === 'Liability' ? 'Fixed Deposits / Investor Capital'
    : safeGroup === 'Income' ? 'Interest, Penalty & Fee Income'
    : safeGroup === 'Expense' ? 'Seizing Bata, Insurance & Office Expenses'
    : (subGroup === 'Cash' ? 'Cash-in-Hand' : subGroup === 'Bank' ? 'Bank Accounts' : 'Loans & Advances');
  const ledger = {
    id: nextId('LD'),
    code: code || String(5000 + db.ledgers.length + 1),
    name, group: safeGroup, subGroup,
    ledgerCategory: ledgerCategory || defaultCat,
    balance: roundMoney(Number(balance) || 0),
  };
  db.ledgers.push(ledger);
  persistState();
  res.status(201).json({ ledger });
});

app.delete('/api/accounts/ledgers/:id', authenticate, authorize('accounts', 'delete'), (req, res) => {
  const db = getState();
  db.ledgers = db.ledgers.filter((l) => l.id !== req.params.id);
  persistState();
  res.json({ ok: true });
});

app.post('/api/vouchers', authenticate, authorize('accounts', 'create'), (req, res) => {
  const { type = 'expense', ledgerName, paymentMode = 'cash', amount, narration, branchId = 'BR-1', debitLedgerName, creditLedgerName } = req.body || {};
  const amt = roundMoney(Number(amount));
  if (amt <= 0) return res.status(400).json({ error: 'Positive amount required.' });
  const cashBank = paymentMode === 'cash' ? 'Cash-in-Hand (HO)' : 'HDFC Bank Current A/c';
  const voucher = postJournalEntry({
    type,
    branchId,
    debitLedgerName: debitLedgerName || (type === 'income' ? cashBank : ledgerName),
    creditLedgerName: creditLedgerName || (type === 'income' ? ledgerName : cashBank),
    amount: amt, narration, createdBy: req.user.fullName,
  });
  persistState();
  res.status(201).json({ voucher });
});

app.delete('/api/vouchers/:id', authenticate, authorize('accounts', 'delete'), (req, res) => {
  const db = getState();
  const target = db.vouchers.find((v) => v.id === req.params.id);
  if (target) {
    reverseJournalEntry(target);
    db.vouchers = db.vouchers.filter((v) => v.id !== req.params.id);
    logAudit(req.user, { moduleKey: 'accounts', action: 'DELETE', entity: target.voucherNo, details: `Reversed & deleted voucher ₹${target.amount}` });
  }
  persistState();
  res.json({ ok: true });
});

app.post('/api/day-end', authenticate, authorize('accounts', 'create'), (req, res) => {
  const db = getState();
  const expected = buildSummary(filterStateForScope(db, req.scope)).cashInHand;
  const physical = roundMoney(Number(req.body.physicalCash) || 0);
  const closing = {
    id: nextId('DEC'), closingDate: new Date().toISOString().slice(0, 10),
    expectedCash: expected, physicalCash: physical, variance: roundMoney(physical - expected),
    status: 'pending_approval', closedBy: req.user.fullName, approvedBy: null,
  };
  db.dayEndClosings.unshift(closing);
  persistState();
  res.status(201).json({ closing });
});

app.post('/api/day-end/:id/approve', authenticate, requireRoles('superadmin', 'admin', 'manager'), (req, res) => {
  const db = getState();
  const c = db.dayEndClosings.find((x) => x.id === req.params.id);
  if (!c) return res.status(404).json({ error: 'Closing not found.' });
  c.status = 'approved';
  c.approvedBy = req.user.fullName;
  persistState();
  res.json({ closing: c });
});

// ---------------------------------------------------------------------------
// STAFF (Details CRUD, Lock, RBAC, Attendance, Salary Slip)
// ---------------------------------------------------------------------------
app.post('/api/staff', authenticate, requireRoles('superadmin', 'admin', 'manager'), (req, res) => {
  const db = getState();
  const b = req.body || {};
  if (!b.fullName || (!b.email && !b.username)) return res.status(400).json({ error: 'Staff name and email or username required.' });
  const emailVal = b.email || `${b.username}@360auto.in`;
  const staff = {
    id: nextId('USR'),
    branchId: b.branchId || 'BR-1',
    employeeCode: `EMP-${String(db.users.length + 1).padStart(3, '0')}`,
    username: b.username ? String(b.username).trim().toLowerCase() : emailVal.split('@')[0],
    fullName: b.fullName,
    email: emailVal,
    phone: b.phone || '',
    roleSlug: b.roleSlug || 'office_staff',
    customPermissions: b.customPermissions && typeof b.customPermissions === 'object' ? b.customPermissions : null,
    passwordHash: b.password && String(b.password).length >= 6 ? hashPassword(String(b.password)) : undefined,
    basicSalary: Number(b.basicSalary) || 25000,
    allowance: Number(b.allowance) || 4000,
    loginWindowStart: b.loginWindowStart || '09:00',
    loginWindowEnd: b.loginWindowEnd || '19:30',
    isLocked: false,
    lastLocation: b.lastLocation || 'Chennai HO',
    avatarUrl: null,
  };
  db.users.push(staff);
  logAudit(req.user, { moduleKey: 'staff', action: 'CREATE', entity: staff.employeeCode, details: `Added staff ${staff.fullName} (${staff.roleSlug}) with inline permissions` });
  persistState();
  res.status(201).json({ user: sanitizeUser(staff) });
});

app.put('/api/staff/:id', authenticate, requireRoles('superadmin', 'admin', 'manager'), (req, res) => {
  const db = getState();
  const u = db.users.find((x) => x.id === req.params.id);
  if (!u) return res.status(404).json({ error: 'Staff not found.' });
  Object.assign(u, {
    branchId: req.body.branchId ?? u.branchId,
    username: req.body.username ? String(req.body.username).trim().toLowerCase() : u.username,
    fullName: req.body.fullName ?? u.fullName,
    email: req.body.email ?? u.email,
    phone: req.body.phone ?? u.phone,
    roleSlug: req.body.roleSlug ?? u.roleSlug,
    basicSalary: req.body.basicSalary !== undefined ? Number(req.body.basicSalary) : u.basicSalary,
    allowance: req.body.allowance !== undefined ? Number(req.body.allowance) : u.allowance,
    loginWindowStart: req.body.loginWindowStart ?? u.loginWindowStart,
    loginWindowEnd: req.body.loginWindowEnd ?? u.loginWindowEnd,
    lastLocation: req.body.lastLocation ?? u.lastLocation,
  });
  if (req.body.customPermissions && typeof req.body.customPermissions === 'object') {
    u.customPermissions = req.body.customPermissions;
  }
  if (req.body.password && String(req.body.password).length >= 6) {
    u.passwordHash = hashPassword(String(req.body.password));
  }
  logAudit(req.user, { moduleKey: 'staff', action: 'UPDATE', entity: u.employeeCode, details: `Updated staff ${u.fullName} profile & inline permissions` });
  persistState();
  res.json({ user: sanitizeUser(u) });
});

app.delete('/api/staff/:id', authenticate, requireRoles('superadmin', 'admin'), (req, res) => {
  const db = getState();
  const u = db.users.find((x) => x.id === req.params.id);
  if (!u) return res.status(404).json({ error: 'Staff not found.' });
  if (u.roleSlug === 'superadmin') return res.status(400).json({ error: 'Cannot delete primary Superadmin.' });
  db.users = db.users.filter((x) => x.id !== req.params.id);
  persistState();
  res.json({ ok: true });
});

app.patch('/api/staff/:id/lock', authenticate, requireRoles('superadmin', 'admin', 'manager'), (req, res) => {
  const db = getState();
  const u = db.users.find((x) => x.id === req.params.id);
  if (!u) return res.status(404).json({ error: 'User not found.' });
  if ((u.roleSlug === 'superadmin' || u.roleSlug === 'admin') && req.body.isLocked) {
    return res.status(400).json({ error: 'Cannot lock primary Superadmin.' });
  }
  u.isLocked = Boolean(req.body.isLocked);
  persistState();
  res.json({ user: sanitizeUser(u) });
});

app.put('/api/staff/roles/:slug', authenticate, requireRoles('superadmin', 'admin'), (req, res) => {
  const db = getState();
  const r = db.roles.find((x) => x.slug === req.params.slug);
  if (!r) return res.status(404).json({ error: 'Role not found.' });
  if (req.body.permissions) r.permissions = req.body.permissions;
  if (req.body.loginWindowStart) r.loginWindowStart = req.body.loginWindowStart;
  if (req.body.loginWindowEnd) r.loginWindowEnd = req.body.loginWindowEnd;
  logAudit(req.user, { moduleKey: 'staff', action: 'UPDATE', entity: r.name, details: 'Updated RBAC permissions & hours' });
  persistState();
  res.json({ role: r });
});

app.post('/api/staff/attendance', authenticate, authorize('staff', 'create'), (req, res) => {
  const db = getState();
  if (!Array.isArray(db.attendance)) db.attendance = [];
  const { date, staffId, status = 'present', checkIn = '09:00', checkOut = '', notes = '' } = req.body || {};
  if (!staffId || !date) return res.status(400).json({ error: 'Staff and date required.' });
  const staff = db.users.find((u) => u.id === staffId);
  const existing = db.attendance.find((a) => a.staffId === staffId && a.date === date);
  if (existing) {
    Object.assign(existing, { status, checkIn, checkOut, notes });
    persistState();
    return res.json({ attendance: existing });
  }
  const att = { id: nextId('ATT'), date, staffId, branchId: staff?.branchId || 'BR-1', status, checkIn, checkOut, notes };
  db.attendance.unshift(att);
  persistState();
  res.status(201).json({ attendance: att });
});

app.post('/api/staff/salary-slips', authenticate, requireRoles('superadmin', 'admin', 'manager'), (req, res) => {
  const db = getState();
  if (!Array.isArray(db.salarySlips)) db.salarySlips = [];
  const { staffId, month, basicPay, allowance = 0, commission = 0, deductions = 0 } = req.body || {};
  if (!staffId || !month) return res.status(400).json({ error: 'Staff and month required.' });
  const staff = db.users.find((u) => u.id === staffId);
  const basic = roundMoney(Number(basicPay) || staff?.basicSalary || 0);
  const allw = roundMoney(Number(allowance) || 0);
  const comm = roundMoney(Number(commission) || 0);
  const ded = roundMoney(Number(deductions) || 0);
  const slip = {
    id: nextId('SAL'),
    slipNo: generateDocNumber('salary'),
    staffId,
    branchId: staff?.branchId || 'BR-1',
    month,
    basicPay: basic,
    allowance: allw,
    commission: comm,
    deductions: ded,
    netPay: roundMoney(basic + allw + comm - ded),
    status: 'pending',
    paidAt: null,
  };
  db.salarySlips.unshift(slip);
  persistState();
  res.status(201).json({ slip });
});

app.patch('/api/staff/salary-slips/:id/pay', authenticate, requireRoles('superadmin', 'admin', 'manager'), (req, res) => {
  const db = getState();
  const slip = (db.salarySlips || []).find((s) => s.id === req.params.id);
  if (!slip) return res.status(404).json({ error: 'Salary slip not found.' });
  slip.status = 'paid';
  slip.paidAt = new Date().toISOString().slice(0, 10);
  postJournalEntry({
    type: 'expense',
    branchId: slip.branchId || 'BR-1',
    debitLedgerName: 'Staff Salaries & Incentives',
    creditLedgerName: 'HDFC Bank Current A/c',
    amount: slip.netPay,
    narration: `Salary slip ${slip.slipNo} (${slip.month})`,
    createdBy: req.user.fullName,
  });
  persistState();
  res.json({ slip });
});

// ---------------------------------------------------------------------------
// SETTINGS (Company, Prefixes, Receipt Design, Templates)
// ---------------------------------------------------------------------------
app.put('/api/settings/company', authenticate, authorize('settings', 'edit'), (req, res) => {
  const db = getState();
  const allowed = ['name', 'legalName', 'gstin', 'rbiLicenseNo', 'phone', 'altPhone', 'email', 'website', 'address', 'upiId', 'paymentQrImage', 'logoUrl', 'defaultLanguage'];
  for (const k of allowed) {
    if (req.body[k] === undefined) continue;
    const value = String(req.body[k]);
    if (k === 'logoUrl' && value && !/^\/uploads\/company\/[A-Za-z0-9-]+\.(?:png|jpg|webp)$/.test(value)) {
      return res.status(400).json({ error: 'Company logo URL must reference an uploaded company logo.' });
    }
    db.company[k] = value;
  }
  if (req.body.defaultSettlementPct !== undefined) {
    const pct = Math.max(0, Math.min(100, Number(req.body.defaultSettlementPct) || 0));
    db.company.defaultSettlementPct = pct;
    db.settings.defaultSettlementPct = pct;
  }
  if (req.body.whatsappTemplates && typeof req.body.whatsappTemplates === 'object') {
    db.settings.whatsappTemplates = { ...(db.settings.whatsappTemplates || {}), ...req.body.whatsappTemplates };
  }
  logAudit(req.user, { moduleKey: 'settings', action: 'UPDATE', entity: 'Company Profile', details: 'Updated company profile, UPI QR & settlement %' });
  persistState();
  res.json({ company: db.company, settings: db.settings });
});

app.post('/api/settings/company/logo', authenticate, authorize('settings', 'edit'), (req, res) => {
  let logo;
  try {
    logo = decodeCompanyLogoDataUrl(req.body?.dataUrl);
  } catch (error) {
    return res.status(400).json({ error: error.message });
  }

  const companyUploadDir = path.join(UPLOADS_DIR, 'company');
  fs.mkdirSync(companyUploadDir, { recursive: true });
  const filename = `${crypto.randomUUID()}.${logo.extension}`;
  fs.writeFileSync(path.join(companyUploadDir, filename), logo.buffer, { flag: 'wx' });

  const db = getState();
  db.company.logoUrl = `/uploads/company/${filename}`;
  logAudit(req.user, {
    moduleKey: 'settings',
    action: 'UPDATE',
    entity: 'Company Logo',
    details: 'Uploaded a company logo.',
  });
  persistState();
  return res.status(201).json({ company: db.company });
});

app.put('/api/settings/prefixes', authenticate, authorize('settings', 'edit'), (req, res) => {
  const db = getState();
  if (Array.isArray(req.body.prefixes)) {
    db.settings.prefixes = req.body.prefixes.map((p) => ({
      ...p,
      nextNumber: Math.max(1, Number(p.nextNumber) || 1),
      padding: Math.max(2, Math.min(8, Number(p.padding) || 4)),
    }));
  }
  persistState();
  res.json({ prefixes: db.settings.prefixes });
});

app.put('/api/settings/vehicle-registration', authenticate, authorize('settings', 'edit'), (req, res) => {
  const db = getState();
  const requested = req.body?.formats;
  if (!requested || typeof requested !== 'object' || Array.isArray(requested)) {
    return res.status(400).json({ error: 'Vehicle registration formats must be an object keyed by state code.' });
  }
  const stateCodes = new Set(INDIAN_STATES.map((state) => state.code));
  const formats = { ...STATE_REGISTRATION_FORMATS };
  for (const [code, rule] of Object.entries(requested)) {
    if (!stateCodes.has(code) || !rule || typeof rule.pattern !== 'string') continue;
    const pattern = rule.pattern.trim().toUpperCase();
    if (!new RegExp(`^${code}-#+-(?:A+)-#+$`).test(pattern)) {
      return res.status(400).json({ error: `Invalid registration format for ${code}. Use ${code}-##-AAA-####.` });
    }
    formats[code] = {
      name: INDIAN_STATES.find((state) => state.code === code).name,
      pattern,
    };
  }
  db.settings.vehicleRegistrationFormats = formats;
  logAudit(req.user, { moduleKey: 'settings', action: 'UPDATE', entity: 'Vehicle Registration Formats', details: 'Updated state-wise vehicle registration formats.' });
  persistState();
  return res.json({ vehicleRegistrationFormats: formats });
});

app.put('/api/settings/receipt-design', authenticate, authorize('settings', 'edit'), (req, res) => {
  const db = getState();
  db.settings.receiptDesign = { ...db.settings.receiptDesign, ...req.body };
  persistState();
  res.json({ receiptDesign: db.settings.receiptDesign });
});

app.put('/api/settings/templates/:id', authenticate, authorize('settings', 'edit'), (req, res) => {
  const db = getState();
  const tpl = db.templates.find((t) => t.id === req.params.id);
  if (!tpl) return res.status(404).json({ error: 'Template not found.' });
  if (req.body.body !== undefined) tpl.body = String(req.body.body);
  persistState();
  res.json({ template: tpl });
});

app.post('/api/mobile/sync', authenticate, (req, res) => {
  res.status(410).json({
    error: 'Batch metadata sync is no longer supported. Replay each queued receipt or follow-up through its API endpoint.',
  });
});

// ---------------------------------------------------------------------------
// MOBILE APP (APK) RELEASE & DOWNLOAD CENTER
// ---------------------------------------------------------------------------
function resolveApkFilePath() {
  const envPath = process.env.APP_APK_FILE_PATH;
  const target = envPath
    ? path.resolve(process.cwd(), envPath)
    : path.resolve(process.cwd(), process.env.APK_STORAGE_DIR || path.join('server', 'releases'), '360Auto-Admin.apk');
  return target;
}

function resolveApkStorageDirectory() {
  return path.resolve(process.cwd(), process.env.APK_STORAGE_DIR || path.join('server', 'releases'));
}

async function inspectConfiguredApk() {
  return inspectApkDirectory(
    resolveApkStorageDirectory(),
    process.env.APP_APK_FILE_PATH ? resolveApkFilePath() : '',
  );
}

function resolveApkExternalUrl(latest, config) {
  const envUrl = String(process.env.APP_APK_DOWNLOAD_URL || '').trim();
  if (isSafeHttpsUrl(envUrl)) return envUrl;
  return [latest?.downloadUrl, config?.downloadUrl]
    .map((url) => String(url || '').trim())
    .find(isSafeHttpsUrl) || '';
}

function buildLatestApkMetadata(binary, externalUrl) {
  const sourceType = binary.valid ? 'local' : externalUrl ? 'https' : 'none';
  let externalFileName = '';
  if (externalUrl) {
    try {
      externalFileName = path.basename(new URL(externalUrl).pathname);
    } catch {
      externalFileName = '';
    }
  }
  const available = sourceType !== 'none';
  return {
    available,
    fileName: binary.valid ? binary.fileName : externalFileName || (available ? '360Auto-Admin.apk' : ''),
    sizeBytes: binary.valid ? binary.sizeBytes : null,
    sizeFormatted: binary.valid ? formatApkSize(binary.sizeBytes) : null,
    sha256: binary.valid ? binary.sha256 : null,
    downloadUrl: available ? '/api/apk-releases/latest/download' : '',
    sourceType,
    localFilePresent: binary.filePresent,
    localFileStatus: binary.status,
    localFileReason: binary.reason,
  };
}

function setApkNoStoreHeaders(res) {
  res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, proxy-revalidate');
  res.setHeader('Pragma', 'no-cache');
  res.setHeader('Expires', '0');
}

function sendApkNotReady(res, binary) {
  setApkNoStoreHeaders(res);
  const invalidFile = binary.filePresent;
  return res.status(invalidFile ? 422 : 404).json({
    ok: false,
    code: 'APK_NOT_READY',
    message: invalidFile
      ? 'The local APK failed size or ZIP signature checks. Upload a valid Admin APK, use PWA install, or configure a valid HTTPS release URL.'
      : 'Signed Admin APK not uploaded yet. Use PWA install or configure a valid release URL.',
    reason: binary.reason,
    sizeBytes: binary.sizeBytes,
  });
}

function sendVerifiedApk(res, next, binary, versionName = 'latest') {
  setApkNoStoreHeaders(res);
  res.setHeader('Content-Type', 'application/vnd.android.package-archive');
  const fileName = path.basename(binary.fileName || `360Auto-v${versionName}.apk`).replace(/["\r\n]/g, '_');
  res.setHeader('Content-Disposition', `attachment; filename="${fileName}"`);
  res.setHeader('Content-Length', String(binary.sizeBytes));
  res.setHeader('X-APK-SHA256', binary.sha256);
  const stream = fs.createReadStream(binary.filePath);
  stream.once('error', (error) => {
    if (res.headersSent) res.destroy(error);
    else next(error);
  });
  return stream.pipe(res);
}

app.get('/api/app-releases', async (req, res, next) => {
  try {
    setApkNoStoreHeaders(res);
    const db = getState();
    const config = db.mobileAppConfig || {};
    const releases = Array.isArray(db.appReleases) ? db.appReleases : [];
    const latest = releases.find((r) => r.status === 'latest') || releases[0] || null;
    const binary = await inspectConfiguredApk();
    const envDownloadUrl = String(process.env.APP_APK_DOWNLOAD_URL || '').trim();
    const externalDownloadUrl = resolveApkExternalUrl(latest, config);
    const apkRelease = buildLatestApkMetadata(binary, externalDownloadUrl);
    const downloadReady = apkRelease.available;
    const effectiveDownloadUrl = apkRelease.downloadUrl;
    const releaseRecords = releases.map((release) => {
      const verifiedLocalRelease = release.status === 'latest' && binary.valid;
      return {
        ...release,
        fileSize: verifiedLocalRelease ? `${(binary.sizeBytes / (1024 * 1024)).toFixed(1)} MB` : null,
        sha256: verifiedLocalRelease ? binary.sha256 : null,
        fileName: verifiedLocalRelease ? binary.fileName : null,
        downloadReady: isSafeHttpsUrl(release.downloadUrl) || (release.status === 'latest' && downloadReady),
      };
    });
    const latestRecord = releaseRecords.find((release) => release.status === 'latest') || releaseRecords[0] || null;

    res.json({
      config: {
        ...config,
        envDownloadConfigured: isSafeHttpsUrl(envDownloadUrl),
        localApkPresent: binary.valid,
        localApkFilePresent: binary.filePresent,
        localApkStatus: binary.status,
        localApkReason: binary.reason,
        localApkSizeBytes: binary.sizeBytes,
        localApkSizeFormatted: binary.valid ? formatApkSize(binary.sizeBytes) : null,
        localApkFileName: binary.valid ? binary.fileName : null,
        localApkSha256: binary.sha256,
        apkDownloadSource: apkRelease.sourceType,
        downloadReady,
        effectiveDownloadUrl,
      },
      apkRelease,
      latest: latestRecord
        ? {
            ...latestRecord,
            fileSize: binary.valid ? `${(binary.sizeBytes / (1024 * 1024)).toFixed(1)} MB` : null,
            sha256: binary.valid ? binary.sha256 : null,
            fileName: binary.valid ? binary.fileName : null,
            downloadReady,
          }
        : null,
      releases: releaseRecords,
    });
  } catch (error) {
    next(error);
  }
});

app.get('/api/apk-releases/latest', async (req, res, next) => {
  try {
    setApkNoStoreHeaders(res);
    const db = getState();
    const releases = Array.isArray(db.appReleases) ? db.appReleases : [];
    const latest = releases.find((release) => release.status === 'latest') || releases[0] || null;
    const binary = await inspectConfiguredApk();
    const externalUrl = resolveApkExternalUrl(latest, db.mobileAppConfig || {});
    return res.json(buildLatestApkMetadata(binary, externalUrl));
  } catch (error) {
    return next(error);
  }
});

app.get(['/api/app-releases/latest/download', '/api/apk-releases/latest/download'], async (req, res, next) => {
  try {
    setApkNoStoreHeaders(res);
    const db = getState();
    const config = db.mobileAppConfig || {};
    const releases = Array.isArray(db.appReleases) ? db.appReleases : [];
    const latest = releases.find((r) => r.status === 'latest') || releases[0] || null;
    const binary = await inspectConfiguredApk();
    if (binary.valid) return sendVerifiedApk(res, next, binary, latest?.versionName || 'latest');
    const releaseUrl = resolveApkExternalUrl(latest, config);
    if (releaseUrl) return res.redirect(302, releaseUrl);

    if (!binary.valid) return sendApkNotReady(res, binary);
  } catch (error) {
    next(error);
  }
});

app.get('/api/app-releases/:id/download', async (req, res, next) => {
  try {
    setApkNoStoreHeaders(res);
    const db = getState();
    const rel = (db.appReleases || []).find((r) => r.id === req.params.id);
    if (!rel) {
      return res.status(404).json({ ok: false, code: 'APK_RELEASE_NOT_FOUND', message: 'Release not found.' });
    }

    const isLatest = rel.status === 'latest';
    if (isLatest) {
      const binary = await inspectConfiguredApk();
      if (binary.valid) return sendVerifiedApk(res, next, binary, rel.versionName);
      const externalUrl = resolveApkExternalUrl(rel, db.mobileAppConfig || {});
      if (externalUrl) return res.redirect(302, externalUrl);
      return sendApkNotReady(res, binary);
    }
    if (isSafeHttpsUrl(rel.downloadUrl)) return res.redirect(302, rel.downloadUrl.trim());
    return res.status(404).json({
      ok: false,
      code: 'APK_NOT_READY',
      message: `Signed APK for v${rel.versionName} is not hosted yet.`,
    });
  } catch (error) {
    next(error);
  }
});

app.put('/api/app-releases/config', authenticate, authorize('settings', 'edit'), (req, res) => {
  const db = getState();
  const current = db.mobileAppConfig || {};
  const nextUrl = req.body.downloadUrl !== undefined ? String(req.body.downloadUrl || '').trim() : current.downloadUrl;
  if (nextUrl && !isSafeHttpsUrl(nextUrl)) {
    return res.status(400).json({ error: 'Download URL must be a valid https:// URL.' });
  }
  db.mobileAppConfig = {
    ...current,
    packageId: req.body.packageId !== undefined ? String(req.body.packageId).trim() : (current.packageId || 'com.auto360.erp'),
    appName: req.body.appName !== undefined ? String(req.body.appName).trim() : (current.appName || '360Auto ERP Mobile'),
    downloadUrl: nextUrl,
    forceUpdate: req.body.forceUpdate !== undefined ? Boolean(req.body.forceUpdate) : Boolean(current.forceUpdate),
    minSupportedVersion: req.body.minSupportedVersion !== undefined ? String(req.body.minSupportedVersion).trim() : (current.minSupportedVersion || '2.0.0'),
    buildPlatform: ['expo', 'capacitor'].includes(req.body.buildPlatform) ? req.body.buildPlatform : (current.buildPlatform || 'expo'),
    updatedAt: new Date().toISOString(),
  };
  logAudit(req.user, {
    moduleKey: 'settings',
    action: 'UPDATE',
    entity: 'Mobile App (APK) Config',
    details: `Force Update: ${db.mobileAppConfig.forceUpdate ? 'ON' : 'OFF'} · Min v${db.mobileAppConfig.minSupportedVersion} · Platform: ${db.mobileAppConfig.buildPlatform}`,
  });
  persistState();
  res.json({ config: db.mobileAppConfig });
});

app.post('/api/app-releases', authenticate, authorize('settings', 'edit'), (req, res) => {
  const db = getState();
  const versionName = String(req.body.versionName || '').trim();
  const buildNumber = Number(req.body.buildNumber) || 1;
  const downloadUrl = String(req.body.downloadUrl || '').trim();
  if (!versionName) return res.status(400).json({ error: 'Version name (e.g. 2.2.0) is required.' });
  if (downloadUrl && !isSafeHttpsUrl(downloadUrl)) {
    return res.status(400).json({ error: 'Download URL must be a valid https:// URL.' });
  }
  const status = ['latest', 'beta', 'archived', 'deprecated'].includes(req.body.status) ? req.body.status : 'latest';
  if (!Array.isArray(db.appReleases)) db.appReleases = [];
  if (status === 'latest') {
    db.appReleases = db.appReleases.map((r) => (r.status === 'latest' ? { ...r, status: 'archived' } : r));
  }
  const release = {
    id: `APK-${buildNumber}-${Date.now().toString().slice(-3)}`,
    versionName,
    buildNumber,
    releaseDate: String(req.body.releaseDate || new Date().toISOString().slice(0, 10)),
    fileSize: String(req.body.fileSize || '').trim(),
    sha256: String(req.body.sha256 || '').trim(),
    downloadUrl,
    channel: String(req.body.channel || 'production'),
    status,
    platform: String(req.body.platform || 'Expo (React Native JS)'),
    uploadedBy: req.user.fullName || 'Admin',
    notes: String(req.body.notes || 'Maintenance release with sync and stability updates.').trim(),
  };
  db.appReleases.unshift(release);
  if (status === 'latest' && downloadUrl) {
    db.mobileAppConfig = { ...(db.mobileAppConfig || {}), downloadUrl, updatedAt: new Date().toISOString() };
  }
  logAudit(req.user, {
    moduleKey: 'settings',
    action: 'CREATE',
    entity: 'APK Release',
    details: `Published v${versionName} (Build ${buildNumber}) [${status}]`,
  });
  persistState();
  res.status(201).json({ release, appReleases: db.appReleases, config: db.mobileAppConfig });
});

app.patch('/api/app-releases/:id', authenticate, authorize('settings', 'edit'), (req, res) => {
  const db = getState();
  const rel = (db.appReleases || []).find((r) => r.id === req.params.id);
  if (!rel) return res.status(404).json({ error: 'Release not found.' });
  if (req.body.downloadUrl !== undefined) {
    const url = String(req.body.downloadUrl || '').trim();
    if (url && !isSafeHttpsUrl(url)) {
      return res.status(400).json({ error: 'Download URL must be a valid https:// URL.' });
    }
    rel.downloadUrl = url;
  }
  if (req.body.notes !== undefined) rel.notes = String(req.body.notes).trim();
  if (req.body.status && ['latest', 'beta', 'archived', 'deprecated'].includes(req.body.status)) {
    if (req.body.status === 'latest') {
      db.appReleases = db.appReleases.map((r) => (r.id !== rel.id && r.status === 'latest' ? { ...r, status: 'archived' } : r));
    }
    rel.status = req.body.status;
  }
  logAudit(req.user, { moduleKey: 'settings', action: 'UPDATE', entity: 'APK Release', details: `Updated v${rel.versionName} (${rel.status})` });
  persistState();
  res.json({ release: rel, appReleases: db.appReleases });
});

app.delete('/api/app-releases/:id', authenticate, authorize('settings', 'delete'), (req, res) => {
  const db = getState();
  const idx = (db.appReleases || []).findIndex((r) => r.id === req.params.id);
  if (idx === -1) return res.status(404).json({ error: 'Release not found.' });
  const target = db.appReleases[idx];
  if (target.status === 'latest') {
    return res.status(400).json({ error: 'Promote another release to Latest before deleting this version.' });
  }
  db.appReleases.splice(idx, 1);
  logAudit(req.user, { moduleKey: 'settings', action: 'DELETE', entity: 'APK Release', details: `Deleted v${target.versionName} (Build ${target.buildNumber})` });
  persistState();
  res.json({ ok: true, appReleases: db.appReleases });
});

// ---------------------------------------------------------------------------
// v6 RISK CONTROL, CASH TALLY, INVESTORS, APPROVALS, ROUTE STOPS & BACKUP
// ---------------------------------------------------------------------------
app.post('/api/blacklist', authenticate, authorize('pending', 'create'), (req, res) => {
  const db = getState();
  if (!Array.isArray(db.blacklist)) db.blacklist = [];
  const { type = 'borrower', name, phone = '', aadhaarPan = '', vehicleRegNo = '', reason = '' } = req.body || {};
  if (!name || !reason) return res.status(400).json({ error: 'Name and reason are required.' });
  const entry = {
    id: nextId('BLK'), type, name: String(name), phone: String(phone), aadhaarPan: String(aadhaarPan),
    vehicleRegNo: String(vehicleRegNo).toUpperCase(), reason: String(reason),
    addedBy: req.user.fullName, addedAt: new Date().toISOString().slice(0, 10),
  };
  db.blacklist.unshift(entry);
  logAudit(req.user, { moduleKey: 'pending', action: 'CREATE', entity: entry.id, details: `Added blacklist entry: ${entry.name}` });
  persistState();
  res.status(201).json({ entry });
});

app.delete('/api/blacklist/:id', authenticate, requireRoles('superadmin', 'admin', 'manager'), (req, res) => {
  const db = getState();
  db.blacklist = (db.blacklist || []).filter((b) => b.id !== req.params.id);
  logAudit(req.user, { moduleKey: 'pending', action: 'DELETE', entity: req.params.id, details: 'Removed blacklist entry' });
  persistState();
  res.json({ ok: true });
});

app.post('/api/bounces', authenticate, authorize('pending', 'create'), (req, res) => {
  const db = getState();
  if (!Array.isArray(db.bounces)) db.bounces = [];
  const { loanId, instrumentType = 'cheque', instrumentNo, bankName = '', amount, bounceCharge = 500, reason = 'Insufficient Funds', bounceDate, representDate = '' } = req.body || {};
  const loan = db.loans.find((l) => l.id === loanId);
  if (!loan || !instrumentNo) return res.status(400).json({ error: 'Valid loan and instrument number required.' });
  const charge = roundMoney(Math.max(0, Number(bounceCharge) || 0));
  const item = {
    id: nextId('BNC'), loanId: loan.id, customerId: loan.customerId, branchId: loan.branchId || 'BR-1',
    instrumentType, instrumentNo: String(instrumentNo), bankName: String(bankName),
    amount: roundMoney(Number(amount) || loan.emiAmount || 0), bounceCharge: charge,
    reason: String(reason), bounceDate: bounceDate || new Date().toISOString().slice(0, 10),
    representDate, status: 'pending',
  };
  db.bounces.unshift(item);
  // Auto-debit bounce charge to loan ledger
  if (charge > 0) {
    loan.bounceChargesDue = roundMoney((loan.bounceChargesDue || 0) + charge);
    postJournalEntry({
      type: 'income', branchId: loan.branchId || 'BR-1',
      debitLedgerName: loan.loanType === 'mortgage' ? 'Mortgage Loan Portfolio' : 'Vehicle Loan Portfolio',
      creditLedgerName: 'Penalty & Bounce Income',
      amount: charge, narration: `Bounce fee · ${instrumentNo} (${loan.loanNo})`, createdBy: req.user.fullName,
    });
  }
  logAudit(req.user, { moduleKey: 'pending', action: 'CREATE', entity: instrumentNo, details: `Logged bounce for ${loan.loanNo} (+₹${charge} fee)` });
  persistState();
  res.status(201).json({ bounce: item, loan });
});

app.patch('/api/bounces/:id', authenticate, authorize('pending', 'edit'), (req, res) => {
  const db = getState();
  const item = (db.bounces || []).find((b) => b.id === req.params.id);
  if (!item) return res.status(404).json({ error: 'Bounce record not found.' });
  if (req.body.status) item.status = req.body.status;
  if (req.body.representDate !== undefined) item.representDate = req.body.representDate;
  persistState();
  res.json({ bounce: item });
});

app.post('/api/cash-handovers', authenticate, authorize('accounts', 'create'), (req, res) => {
  const db = getState();
  if (!Array.isArray(db.cashHandovers)) db.cashHandovers = [];
  const { branchId = 'BR-1', counts = {}, expectedCash, notes = '' } = req.body || {};
  const countedCash = calculateDenominationTotal(counts);
  const expected = roundMoney(Number(expectedCash ?? buildSummary(filterStateForScope(db, req.scope)).cashInHand) || 0);
  const variance = roundMoney(countedCash - expected);
  const handover = {
    id: nextId('CH'), date: new Date().toISOString().slice(0, 10), branchId,
    handedOverBy: req.user.fullName, receivedBy: null,
    counts, expectedCash: expected, countedCash, variance,
    status: 'pending_approval', notes: String(notes),
  };
  db.cashHandovers.unshift(handover);
  logAudit(req.user, { moduleKey: 'accounts', action: 'CREATE', entity: handover.id, details: `Cash handover tally ₹${countedCash} (variance ₹${variance})` });
  persistState();
  res.status(201).json({ handover });
});

app.patch('/api/cash-handovers/:id/approve', authenticate, requireRoles('superadmin', 'admin', 'manager', 'cashier'), (req, res) => {
  const db = getState();
  const h = (db.cashHandovers || []).find((x) => x.id === req.params.id);
  if (!h) return res.status(404).json({ error: 'Handover not found.' });
  h.status = req.body?.action === 'reject' ? 'rejected' : 'approved';
  h.receivedBy = req.user.fullName;
  logAudit(req.user, { moduleKey: 'accounts', action: 'APPROVE', entity: h.id, details: `Cash handover ${h.status} by ${req.user.fullName}` });
  persistState();
  res.json({ handover: h });
});

app.post('/api/investors', authenticate, requireRoles('superadmin', 'admin', 'manager'), (req, res) => {
  const db = getState();
  if (!Array.isArray(db.investors)) db.investors = [];
  const { name, phone = '', branchId = 'BR-1', capitalInvested, sharePct = 0, interestRateAnnual = 12 } = req.body || {};
  const cap = roundMoney(Number(capitalInvested) || 0);
  if (!name || cap <= 0) return res.status(400).json({ error: 'Investor name and positive capital required.' });
  const investor = {
    id: nextId('INV'), name: String(name), phone: String(phone), branchId,
    capitalInvested: cap, sharePct: Number(sharePct) || 0,
    interestRateAnnual: Number(interestRateAnnual) || 12,
    totalPayout: 0, startDate: new Date().toISOString().slice(0, 10), status: 'active',
  };
  db.investors.unshift(investor);
  postJournalEntry({
    type: 'receipt', branchId,
    debitLedgerName: 'HDFC Bank Current A/c', creditLedgerName: 'Investor Capital Pool',
    amount: cap, narration: `Investor capital received · ${investor.name}`, createdBy: req.user.fullName,
  });
  persistState();
  res.status(201).json({ investor });
});

app.post('/api/investors/:id/payout', authenticate, requireRoles('superadmin', 'admin', 'manager'), (req, res) => {
  const db = getState();
  const inv = (db.investors || []).find((i) => i.id === req.params.id);
  if (!inv) return res.status(404).json({ error: 'Investor not found.' });
  const amt = roundMoney(Number(req.body?.amount) || 0);
  if (amt <= 0) return res.status(400).json({ error: 'Positive payout amount required.' });
  inv.totalPayout = roundMoney((inv.totalPayout || 0) + amt);
  postJournalEntry({
    type: 'expense', branchId: inv.branchId || 'BR-1',
    debitLedgerName: 'Investor & FD Interest Expense', creditLedgerName: 'HDFC Bank Current A/c',
    amount: amt, narration: `Investor interest payout · ${inv.name}`, createdBy: req.user.fullName,
  });
  persistState();
  res.json({ investor: inv });
});

app.delete('/api/investors/:id', authenticate, requireRoles('superadmin', 'admin'), (req, res) => {
  const db = getState();
  db.investors = (db.investors || []).filter((i) => i.id !== req.params.id);
  persistState();
  res.json({ ok: true });
});

app.post('/api/approvals/:id/resolve', authenticate, requireRoles('superadmin', 'admin'), (req, res) => {
  const db = getState();
  const apr = (db.backdatedApprovals || []).find((a) => a.id === req.params.id);
  if (!apr) return res.status(404).json({ error: 'Approval request not found.' });
  const decision = req.body?.decision === 'reject' ? 'rejected' : 'approved';
  apr.status = decision;
  apr.reviewedBy = req.user.fullName;
  apr.reviewedAt = new Date().toISOString();

  if (decision === 'approved' && apr.entityType === 'receipt') {
    const loan = db.loans.find((l) => l.id === apr.loanId);
    if (loan && apr.amount > 0) {
      const receiptNo = generateDocNumber('receipt');
      const alloc = allocateCollection({
        amountReceived: apr.amount, bounceDue: loan.bounceChargesDue, penaltyDue: loan.odPenaltyDue,
        interestDue: loan.outstandingInterest, principalDue: loan.outstandingPrincipal, rebateWaiver: apr.waiverAmount || 0,
      });
      loan.bounceChargesDue = roundMoney(Math.max(0, loan.bounceChargesDue - alloc.bounceSplit));
      loan.odPenaltyDue = roundMoney(Math.max(0, loan.odPenaltyDue - alloc.penaltySplit - alloc.rebateWaiver));
      loan.outstandingInterest = roundMoney(Math.max(0, loan.outstandingInterest - alloc.interestSplit));
      loan.outstandingPrincipal = roundMoney(Math.max(0, loan.outstandingPrincipal - alloc.principalSplit));
      db.receipts.unshift({
        id: nextId('RCP'), receiptNo, branchId: loan.branchId || 'BR-1', loanId: loan.id, customerId: loan.customerId,
        receiptType: apr.receiptType || 'emi', paymentMode: apr.paymentMode || 'cash',
        cashAmount: apr.cashAmount || (apr.paymentMode === 'cash' ? apr.amount : 0),
        bankAmount: apr.bankAmount || (apr.paymentMode !== 'cash' ? apr.amount : 0),
        amountReceived: apr.amount, principalSplit: alloc.principalSplit, interestSplit: alloc.interestSplit,
        penaltySplit: alloc.penaltySplit, bounceSplit: alloc.bounceSplit, waiverAmount: alloc.rebateWaiver,
        advanceCredit: alloc.advanceCredit, balanceAfter: loan.outstandingPrincipal,
        collectedBy: apr.requestedById, receiptDate: apr.requestedDate, syncSource: 'backdated_approved', remarks: `Approved by ${req.user.fullName}: ${apr.remarks}`,
      });
    }
  }
  logAudit(req.user, {
    moduleKey: 'staff', action: decision.toUpperCase(), entity: apr.id,
    details: `Backdated ${apr.entityType} (${apr.requestedDate}) ${decision}`,
    ip: req.ip || '', userAgent: String(req.headers['user-agent'] || '').slice(0, 160),
  });
  persistState();
  res.json({ approval: apr });
});

app.post('/api/sync-conflicts/:id/resolve', authenticate, requireRoles('superadmin', 'admin'), (req, res) => {
  const db = getState();
  const item = (db.syncConflicts || []).find((c) => c.id === req.params.id);
  if (!item) return res.status(404).json({ error: 'Conflict not found.' });
  item.status = req.body?.action === 'discard' ? 'discarded' : 'resolved';
  item.resolvedBy = req.user.fullName;
  persistState();
  res.json({ conflict: item });
});

app.post('/api/route-stops/:id/checkin', authenticate, (req, res) => {
  const db = getState();
  const stop = (db.routeStops || []).find((s) => s.id === req.params.id);
  if (!stop) return res.status(404).json({ error: 'Route stop not found.' });
  stop.status = req.body?.status === 'collected' ? 'collected' : 'visited';
  stop.checkedInAt = new Date().toISOString().replace('T', ' ').slice(0, 16);
  if (req.body?.lat && req.body?.lng) {
    stop.lastCheckInCoords = { lat: Number(req.body.lat), lng: Number(req.body.lng) };
  }
  persistState();
  res.json({ stop });
});

app.get('/api/backup', authenticate, requireRoles('superadmin', 'admin'), (req, res) => {
  const db = getState();
  const scopedState = filterStateForScope(db, req.scope);
  const safeUsers = (scopedState.users || []).map(sanitizeUser);
  const payload = { ...scopedState, users: safeUsers, exportedAt: new Date().toISOString() };
  logAudit(req.user, { moduleKey: 'settings', action: 'EXPORT', entity: 'Scoped Backup', details: `Downloaded ${req.scope.bookType} backup for branch ${req.scope.branchId}` });
  persistState();
  res.setHeader('Content-Disposition', 'attachment; filename="360auto_backup.json"');
  res.json(payload);
});

app.post('/api/restore', authenticate, requireRoles('superadmin', 'admin'), (req, res) => {
  const db = getState();
  const snap = req.body?.snapshot;
  if (!snap || typeof snap !== 'object' || !Array.isArray(snap.loans) || !Array.isArray(snap.customers)) {
    return res.status(400).json({ error: 'Invalid backup JSON: missing loans or customers array.' });
  }
  const restored = JSON.parse(JSON.stringify(snap));
  normalizeBusinessState(restored, req.scope);
  const scopedSnapshot = filterStateForScope(restored, req.scope);
  const restoreCollections = [
    ...BUSINESS_COLLECTIONS,
  ];
  for (const key of restoreCollections) {
    if (!Array.isArray(scopedSnapshot[key])) continue;
    const remaining = (db[key] || []).filter((record) => (
      String(record.branchId || '') !== req.scope.branchId
      || (record.bookType || 'accounted') !== req.scope.bookType
    ));
    db[key] = [...remaining, ...scopedSnapshot[key]];
  }
  if (snap.company && typeof snap.company === 'object') db.company = { ...db.company, ...snap.company };
  if (snap.settings && typeof snap.settings === 'object') db.settings = { ...db.settings, ...snap.settings };
  if (snap.mobileAppConfig && typeof snap.mobileAppConfig === 'object') db.mobileAppConfig = { ...db.mobileAppConfig, ...snap.mobileAppConfig };
  if (Array.isArray(snap.appReleases)) db.appReleases = snap.appReleases;
  logAudit(req.user, { moduleKey: 'settings', action: 'RESTORE', entity: 'Scoped Backup', details: `Restored ${req.scope.bookType} branch backup (${scopedSnapshot.loans.length} loans, ${scopedSnapshot.customers.length} customers)` });
  persistState();
  res.json({ ok: true, loans: db.loans.length, customers: db.customers.length });
});

app.post('/api/import/customers', authenticate, authorize('customer', 'create'), (req, res) => {
  const db = getState();
  const rows = Array.isArray(req.body?.rows) ? req.body.rows : [];
  if (!rows.length) return res.status(400).json({ error: 'No CSV rows provided.' });
  let imported = 0;
  const invalidRows = [];
  for (const [index, r] of rows.slice(0, 200).entries()) {
    const fieldErrors = {
      phone: validateIndianMobile(String(r.phone || '').trim(), { required: true }),
      aadhaar: validateAadhaar(r.aadhaar),
      pan: validatePan(r.pan),
    };
    if (!r.fullName) fieldErrors.fullName = 'Customer name is required.';
    Object.keys(fieldErrors).forEach((key) => { if (!fieldErrors[key]) delete fieldErrors[key]; });
    if (Object.keys(fieldErrors).length) {
      invalidRows.push({ row: index + 2, fieldErrors });
      continue;
    }
    db.customers.unshift({
      id: nextId('CUST'), branchId: r.branchId || 'BR-1', code: `C-${1001 + db.customers.length}`,
      locationId: r.locationId || 'LOC-1', fullName: String(r.fullName).trim(), phone: String(r.phone).trim(),
      createdAt: new Date().toISOString(), state: String(r.state || ''), district: String(r.district || ''),
      city: String(r.city || 'Chennai'), place: String(r.place || ''), area: String(r.area || ''),
      address: String(r.address || ''), occupation: String(r.occupation || 'Self-Employed'),
      monthlyIncome: Number(r.monthlyIncome) || 30000, aadhaar: normalizeAadhaar(r.aadhaar), pan: normalizePan(r.pan), dl: '',
      kycStatus: 'pending', docs: { aadhaar: Boolean(r.aadhaar), pan: Boolean(r.pan), dl: false, rc: false, idProof: Boolean(r.aadhaar || r.pan) },
      coApplicant: { name: '', phone: '', relation: 'Spouse', aadhaarPan: '', address: '' }, guarantor: { name: '', phone: '' }, photoUrl: null,
    });
    imported += 1;
  }
  logAudit(req.user, { moduleKey: 'customer', action: 'IMPORT', entity: 'CSV', details: `Bulk imported ${imported} customer records` });
  persistState();
  res.status(201).json({ imported, invalidRows });
});

app.get('/api/schema-sql', (req, res) => {
  const p = path.resolve(process.cwd(), 'server', 'db', 'schema.sql');
  res.type('text/plain; charset=utf-8').send(fs.existsSync(p) ? fs.readFileSync(p, 'utf8') : '-- Missing');
});

app.get('/api/health', async (req, res) => {
  try {
    await checkDatabaseHealth();
    res.json({ ok: true, database: 'mysql' });
  } catch (error) {
    res.status(503).json({ ok: false, error: 'Database health check failed.' });
  }
});

export async function start() {
  try {
    validateConfig();
    await initializeMySqlStore();
  } catch (error) {
    const host = process.env.DB_HOST || '127.0.0.1';
    const port = process.env.DB_PORT || '3306';
    const database = process.env.DB_NAME || '(not set)';
    console.error('MySQL startup check failed.');
    console.error(`DB_HOST=${host} DB_PORT=${port} DB_NAME=${database}`);
    console.error('Windows service (elevated Command Prompt): net start MySQL80');
    console.error('XAMPP: run C:\\xampp\\xampp-control.exe and click Start beside MySQL.');
    console.error('From the project root, import schema and seed in Command Prompt:');
    console.error('  mysql -u root -p < server\\db\\schema.sql');
    console.error('  mysql -u root -p < server\\db\\seed.sql');
    console.error('If using XAMPP: C:\\xampp\\mysql\\bin\\mysql.exe -u root -p < server\\db\\schema.sql (then repeat for seed.sql).');
    console.error('Confirm DB_HOST, DB_PORT, DB_USER, DB_PASSWORD, and DB_NAME in .env.');
    throw error;
  }
  if (process.env.NODE_ENV === 'production') {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (req, res) => (req.path.startsWith('/api/') ? res.status(404).json({ error: 'Not found' }) : res.sendFile(path.join(distDir, 'index.html'))));
  } else {
    const vite = await createViteServer({ server: { middlewareMode: true }, appType: 'spa' });
    app.use(vite.middlewares);
  }
  const server = app.listen(PORT, '0.0.0.0', () => console.log(`360Auto ERP server running at http://localhost:${PORT}`));
  return server;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  start().catch(async (error) => {
    console.error(`Failed to start 360Auto ERP: ${error.message}`);
    await closeMySqlPool();
    process.exitCode = 1;
  });
}

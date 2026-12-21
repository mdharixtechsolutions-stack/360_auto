import { verifyJwt } from '../lib/cryptoAuth.js';
import { getState } from '../repositories/stateRepository.js';
import { findBranchById, findRoleBySlug, findUserById } from '../repositories/authRepository.js';
import {
  allowedBranchesForUser,
  applyMutationScope,
  hasUnaccountedPermission,
  requestTargetsInScope,
} from '../lib/bookScope.js';
import { runWithRequestScope } from '../lib/requestScope.js';

function isWithinLoginWindow(startStr, endStr) {
  if (!startStr || !endStr) return true;
  if (startStr === '00:00' && endStr === '23:59') return true;
  const now = new Date();
  const hhmm = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
  return hhmm >= startStr.slice(0, 5) && hhmm <= endStr.slice(0, 5);
}

export function authenticate(req, res, next) {
  const header = req.headers.authorization || '';
  if (!header.startsWith('Bearer ')) {
    return res.status(401).json({ error: 'Authentication token required.' });
  }
  const token = header.slice(7).trim();
  const decoded = verifyJwt(token);
  if (!decoded || !decoded.sub || decoded.tokenType === 'refresh') {
    return res.status(401).json({ error: 'Invalid or expired authentication token.' });
  }

  const db = getState();
  const user = findUserById(db, decoded.sub);
  if (!user) {
    return res.status(401).json({ error: 'User account not found.' });
  }
  if (user.isLocked) {
    return res.status(403).json({ error: 'Account is locked by Administrator.' });
  }

  const role = findRoleBySlug(db, user.roleSlug);
  const windowStart = user.loginWindowStart || role?.loginWindowStart || '00:00';
  const windowEnd = user.loginWindowEnd || role?.loginWindowEnd || '23:59';

  // Enforce login time window only for real non-admin accounts outside preview override
  if (!decoded.demo && user.roleSlug !== 'superadmin' && user.roleSlug !== 'admin' && !isWithinLoginWindow(windowStart, windowEnd)) {
    return res.status(403).json({
      error: `Login outside permitted hours (${windowStart} – ${windowEnd}).`,
    });
  }

  const effectivePermissions = user.customPermissions && typeof user.customPermissions === 'object'
    ? { ...(role?.permissions || {}), ...user.customPermissions }
    : (role?.permissions || {});

  const activeBranchId = decoded.branchId || user.branchId;
  const activeBranch = findBranchById(db, activeBranchId);
  const allowedBranches = allowedBranchesForUser(db, user);
  if (!activeBranch || !allowedBranches.some((branch) => String(branch.id) === String(activeBranch.id))) {
    return res.status(403).json({ error: 'The selected branch is not assigned to this user.' });
  }
  const bookType = decoded.bookType === 'unaccounted' ? 'unaccounted' : 'accounted';
  const permissionUser = {
    ...user,
    permissions: effectivePermissions,
  };
  const canAccessUnaccounted = hasUnaccountedPermission(permissionUser);
  if (bookType === 'unaccounted' && !canAccessUnaccounted) {
    return res.status(403).json({ error: 'Unaccounted books are not authorized for this user.' });
  }

  req.user = {
    id: user.id,
    fullName: user.fullName,
    email: user.email,
    username: user.username || user.email.split('@')[0],
    roleSlug: user.roleSlug,
    branchId: activeBranch?.id || user.branchId,
    activeBranchId: activeBranch?.id || user.branchId,
    activeBranchCode: activeBranch?.code || '',
    activeBranchName: activeBranch?.name || '',
    allowedBranchIds: allowedBranches.map((branch) => String(branch.id)),
    bookType,
    canAccessUnaccounted,
    assignedRouteId: user.assignedRouteId,
    demo: Boolean(decoded.demo),
    permissions: effectivePermissions,
    customPermissions: user.customPermissions || null,
  };
  const scope = {
    branchId: String(activeBranch.id),
    bookType,
    allowedBranchIds: req.user.allowedBranchIds,
  };
  if (!requestTargetsInScope(req, db, scope)) {
    return res.status(404).json({ error: 'Record not found in the active branch and book.' });
  }
  applyMutationScope(req, scope);
  req.scope = scope;
  return runWithRequestScope(scope, next);
}

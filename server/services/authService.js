import { signJwt, verifyJwt } from '../lib/cryptoAuth.js';
import { allowedBranchesForUser, hasUnaccountedPermission } from '../lib/bookScope.js';
import {
  findUserById,
} from '../repositories/authRepository.js';

const REFRESH_TOKEN_TTL_SECONDS = 7 * 24 * 60 * 60;

export function sanitizeUser(user) {
  if (!user) return null;
  const { passwordHash, ...safe } = user;
  return safe;
}

export function resolveLoginBranch(state, branchId, fallbackBranchId, user = null) {
  const activeBranches = user
    ? allowedBranchesForUser(state, user)
    : (state.branches || []).filter((item) => String(item.status || 'active').toLowerCase() === 'active');
  if (branchId) {
    const branch = activeBranches.find((item) => String(item.id) === String(branchId));
    if (!branch) return { error: 'Selected branch is invalid or inactive.' };
    return { branch };
  }
  const branch = activeBranches.find((item) => String(item.id) === String(fallbackBranchId))
    || activeBranches[0]
    || null;
  return branch ? { branch } : { error: 'No active branch is assigned to this user.' };
}

export function issueAuthTokens(user, branch, demo = false, bookType = 'accounted') {
  const branchId = branch?.id || user.branchId;
  const tokenClaims = {
    sub: user.id,
    role: user.roleSlug,
    branchId,
    bookType: bookType === 'unaccounted' ? 'unaccounted' : 'accounted',
    demo,
  };
  return {
    token: signJwt({ ...tokenClaims, tokenType: 'access' }),
    refreshToken: signJwt({ ...tokenClaims, tokenType: 'refresh' }, REFRESH_TOKEN_TTL_SECONDS),
  };
}

export function refreshAuthSession(refreshToken, state) {
  const claims = verifyJwt(refreshToken);
  if (!claims || claims.tokenType !== 'refresh' || !claims.sub) return null;
  const user = findUserById(state, claims.sub);
  if (!user || user.isLocked) return null;
  const { branch, error } = resolveLoginBranch(state, claims.branchId || user.branchId, user.branchId, user);
  if (error || !branch || String(branch.status || 'active').toLowerCase() !== 'active') return null;
  const role = (state.roles || []).find((item) => item.slug === user.roleSlug);
  const scopedUser = {
    ...user,
    permissions: { ...(role?.permissions || {}), ...(user.customPermissions || {}) },
  };
  const bookType = claims.bookType === 'unaccounted' ? 'unaccounted' : 'accounted';
  if (bookType === 'unaccounted' && !hasUnaccountedPermission(scopedUser)) return null;
  return {
    ...issueAuthTokens(user, branch, Boolean(claims.demo), bookType),
    user: sanitizeUser(user),
    branch,
  };
}

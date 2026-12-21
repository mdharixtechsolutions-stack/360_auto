export function listActiveBranches(state) {
  return (state.branches || []).filter((branch) => String(branch.status || 'active').toLowerCase() === 'active');
}

export function findBranchById(state, branchId) {
  return (state.branches || []).find((branch) => String(branch.id) === String(branchId)) || null;
}

export function findUserByIdentifier(state, identifier) {
  return (state.users || []).find((user) => (
    String(user.email || '').toLowerCase() === identifier
    || (user.username && String(user.username).toLowerCase() === identifier)
  )) || null;
}

export function findUserById(state, userId) {
  return (state.users || []).find((user) => String(user.id) === String(userId)) || null;
}

export function findRoleBySlug(state, roleSlug) {
  return (state.roles || []).find((role) => role.slug === roleSlug) || null;
}

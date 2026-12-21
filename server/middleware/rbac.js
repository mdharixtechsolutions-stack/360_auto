export function authorize(moduleKey, action = 'view') {
  return (req, res, next) => {
    if (!req.user) {
      return res.status(401).json({ error: 'Not authenticated.' });
    }
    if (req.user.roleSlug === 'superadmin' || req.user.roleSlug === 'admin') {
      return next();
    }
    const modulePerms = req.user.permissions?.[moduleKey];
    if (!modulePerms || !modulePerms[action]) {
      return res.status(403).json({
        error: `Access denied: role "${req.user.roleSlug}" lacks "${action}" permission on "${moduleKey}".`,
      });
    }
    return next();
  };
}

export function requireRoles(...allowedSlugs) {
  return (req, res, next) => {
    if (!req.user) {
      return res.status(401).json({ error: 'Not authenticated.' });
    }
    if (!allowedSlugs.includes(req.user.roleSlug)) {
      return res.status(403).json({
        error: `Action restricted to roles: ${allowedSlugs.join(', ')}.`,
      });
    }
    return next();
  };
}

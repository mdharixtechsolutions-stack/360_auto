import React, { useState } from 'react';
import { X, ShieldCheck, KeyRound, UserCheck, LogOut } from 'lucide-react';
import { apiRequest } from '../services/api.js';
import { Field, inputCls, primaryBtnCls, secondaryBtnCls } from './ui/Primitives.jsx';

export default function AuthModal({ open, onClose, authStatus, currentUser, onAuthenticated, onSignOut }) {
  const [mode, setMode] = useState(authStatus?.adminConfigured ? 'login' : 'setup');
  const [email, setEmail] = useState('arvind@360auto.in');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  if (!open) return null;

  const handleSetup = async (e) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      const res = await apiRequest('/api/auth/setup', {
        method: 'POST',
        body: JSON.stringify({ passcode: password }),
      });
      onAuthenticated(res.token, res.user, null, res.refreshToken);
      onClose();
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  const handleLogin = async (e) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      const res = await apiRequest('/api/auth/login', {
        method: 'POST',
        body: JSON.stringify({ email, password }),
      });
      onAuthenticated(res.token, res.user, null, res.refreshToken);
      onClose();
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  const handleSwitchPreviewRole = async (roleSlug) => {
    setError('');
    setLoading(true);
    try {
      const res = await apiRequest('/api/auth/demo-session', {
        method: 'POST',
        body: JSON.stringify({ roleSlug }),
      });
      onAuthenticated(res.token, res.user, null, res.refreshToken);
      onClose();
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/25 backdrop-blur-[2px]">
      <div className="bg-white border border-slate-200 rounded-2xl shadow-xl w-full max-w-md overflow-hidden">
        <div className="flex items-center justify-between px-5 py-4 border-b border-slate-100 bg-gradient-to-r from-blue-50 to-cyan-50">
          <div className="flex items-center gap-2 text-blue-800 font-bold text-sm">
            <ShieldCheck className="w-5 h-5 text-blue-600" />
            <span>360Auto Access & Role Control</span>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close access modal"
            className="p-1.5 rounded-lg text-slate-500 hover:bg-white cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 space-y-4">
          {error && (
            <div className="text-xs font-medium text-rose-700 bg-rose-50 border border-rose-200 rounded-xl px-3 py-2">
              {error}
            </div>
          )}

          {['superadmin', 'admin'].includes(currentUser?.roleSlug) && (
            <div className="space-y-2">
              <div className="text-xs font-semibold text-slate-600 flex items-center gap-1.5">
                <UserCheck className="w-4 h-4 text-emerald-600" />
                Switch Interactive RBAC Role
              </div>
              <div className="grid grid-cols-2 gap-2">
                {[
                  { slug: 'superadmin', label: 'Superadmin' },
                  { slug: 'manager', label: 'Manager' },
                  { slug: 'office_staff', label: 'Office Staff' },
                  { slug: 'collection_staff', label: 'Collection Staff' },
                  { slug: 'cashier', label: 'Cashier' },
                ].map((role) => (
                  <button
                    key={role.slug}
                    type="button"
                    disabled={loading}
                    onClick={() => handleSwitchPreviewRole(role.slug)}
                    className={`px-3 py-2 rounded-xl text-xs font-semibold border transition-colors cursor-pointer ${
                      currentUser?.roleSlug === role.slug
                        ? 'bg-blue-600 text-white border-blue-600'
                        : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-blue-50 hover:border-blue-200'
                    }`}
                  >
                    {role.label}
                  </button>
                ))}
              </div>
            </div>
          )}

          <div className="border-t border-slate-100 pt-4">
            <div className="flex items-center gap-2 mb-3">
              <button
                type="button"
                onClick={() => setMode('login')}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer ${
                  mode === 'login' ? 'bg-blue-50 text-blue-700' : 'text-slate-500 hover:bg-slate-50'
                }`}
              >
                Credential Sign In
              </button>
              {!authStatus?.adminConfigured && (
                <button
                  type="button"
                  onClick={() => setMode('setup')}
                  className={`px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer ${
                    mode === 'setup' ? 'bg-emerald-50 text-emerald-700' : 'text-slate-500 hover:bg-slate-50'
                  }`}
                >
                  First-Run Admin Claim
                </button>
              )}
            </div>

            {mode === 'setup' && !authStatus?.adminConfigured ? (
              <form onSubmit={handleSetup} className="space-y-3">
                <p className="text-xs text-slate-600">
                  Set an administrator password to secure this ERP instance. Stored securely using scrypt hashing on the server.
                </p>
                <Field label="Choose Admin Password" required>
                  <input
                    type="password"
                    required
                    minLength={6}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Minimum 6 characters"
                    className={inputCls}
                  />
                </Field>
                <div className="flex justify-end gap-2">
                  <button type="button" onClick={onClose} className={secondaryBtnCls}>Cancel</button>
                  <button type="submit" disabled={loading} className={primaryBtnCls}>
                    <KeyRound className="w-4 h-4" />
                    Claim Admin Password
                  </button>
                </div>
              </form>
            ) : (
              <form onSubmit={handleLogin} className="space-y-3">
                <Field label="Staff Email" required>
                  <input
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    className={inputCls}
                  />
                </Field>
                <Field label="Password" required>
                  <input
                    type="password"
                    required
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Enter password"
                    className={inputCls}
                  />
                </Field>
                <div className="flex justify-end gap-2">
                  <button type="button" onClick={onClose} className={secondaryBtnCls}>Cancel</button>
                  <button type="submit" disabled={loading} className={primaryBtnCls}>
                    Sign In
                  </button>
                </div>
              </form>
            )}
          </div>

          {onSignOut && (
            <div className="border-t border-slate-100 pt-3 flex items-center justify-between gap-2">
              <span className="text-[11px] text-slate-500 truncate">
                {currentUser?.fullName ? `Signed in as ${currentUser.fullName}` : 'Current session'}
                {currentUser?.activeBranchCode ? ` · ${currentUser.activeBranchCode}` : ''}
              </span>
              <button
                type="button"
                disabled={loading}
                onClick={onSignOut}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold text-rose-700 bg-rose-50 hover:bg-rose-100 border border-rose-200 transition-colors shrink-0 cursor-pointer"
              >
                <LogOut className="w-3.5 h-3.5" />
                Sign Out
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

import React, { useMemo, useState } from 'react';
import {
  ShieldAlert,
  AlertTriangle,
  Plus,
  Trash2,
  CheckCircle2,
  XCircle,
  FileWarning,
  RefreshCw,
  MessageCircle,
  X,
} from 'lucide-react';
import { api } from '../services/api.js';
import { buildWhatsAppLink, formatINR, getExpiryAlertLevel } from '../utils/financeEngine.js';

export default function RiskAndOpsViews({ activeView, data, onRefresh, onToast, onOpenCollectPayment }) {
  const [search, setSearch] = useState('');
  const [showBlacklistModal, setShowBlacklistModal] = useState(false);
  const [showBounceModal, setShowBounceModal] = useState(false);
  const [blkForm, setBlkForm] = useState({ type: 'borrower', name: '', phone: '', aadhaarPan: '', vehicleRegNo: '', reason: '' });
  const [bncForm, setBncForm] = useState({ loanId: data.loans[0]?.id || '', instrumentType: 'cheque', instrumentNo: '', bankName: '', amount: '', bounceCharge: 500, reason: 'Insufficient Funds', representDate: '' });

  // Expiry Alerts: Insurance, FC, Permit (30 / 15 / 7 days + expired)
  const expiryRows = useMemo(() => {
    const out = [];
    for (const loan of data.loans || []) {
      if (loan.loanType !== 'vehicle' || !loan.vehicle) continue;
      const cust = data.customers.find((c) => c.id === loan.customerId);
      const checks = [
        ['Insurance', loan.vehicle.insuranceExpiry],
        ['FC (Fitness)', loan.vehicle.fcExpiry],
        ['Permit', loan.vehicle.permitExpiry],
      ];
      for (const [docType, dt] of checks) {
        if (!dt) continue;
        const { daysRemaining, level } = getExpiryAlertLevel(dt);
        if (['expired', '7d', '15d', '30d'].includes(level)) {
          out.push({
            id: `${loan.id}-${docType}`,
            loan,
            customer: cust,
            docType,
            expiryDate: dt,
            daysRemaining,
            level,
          });
        }
      }
    }
    return out.sort((a, b) => a.daysRemaining - b.daysRemaining);
  }, [data.loans, data.customers]);

  const handleAddBlacklist = async (e) => {
    e.preventDefault();
    try {
      await api.post('/blacklist', blkForm);
      await onRefresh();
      setShowBlacklistModal(false);
      setBlkForm({ type: 'borrower', name: '', phone: '', aadhaarPan: '', vehicleRegNo: '', reason: '' });
      onToast('Blacklist entry added.');
    } catch (err) {
      onToast(err.message, 'error');
    }
  };

  const handleDeleteBlacklist = async (id) => {
    try {
      await api.del(`/blacklist/${id}`);
      await onRefresh();
      onToast('Blacklist entry removed.');
    } catch (err) {
      onToast(err.message, 'error');
    }
  };

  const handleAddBounce = async (e) => {
    e.preventDefault();
    try {
      await api.post('/bounces', bncForm);
      await onRefresh();
      setShowBounceModal(false);
      setBncForm({ loanId: data.loans[0]?.id || '', instrumentType: 'cheque', instrumentNo: '', bankName: '', amount: '', bounceCharge: 500, reason: 'Insufficient Funds', representDate: '' });
      onToast('Bounce logged & fee debited to loan ledger.');
    } catch (err) {
      onToast(err.message, 'error');
    }
  };

  const handleBounceStatus = async (id, status) => {
    try {
      await api.patch(`/bounces/${id}`, { status });
      await onRefresh();
      onToast(`Bounce marked ${status}.`);
    } catch (err) {
      onToast(err.message, 'error');
    }
  };

  const handleResolveApproval = async (id, decision) => {
    try {
      await api.post(`/approvals/${id}/resolve`, { decision });
      await onRefresh();
      onToast(`Backdated request ${decision}.`);
    } catch (err) {
      onToast(err.message, 'error');
    }
  };

  const handleResolveConflict = async (id, action) => {
    try {
      await api.post(`/sync-conflicts/${id}/resolve`, { action });
      await onRefresh();
      onToast(`Sync conflict ${action}.`);
    } catch (err) {
      onToast(err.message, 'error');
    }
  };

  // --- EXPIRY ALERTS VIEW ---
  if (activeView === 'pending-expiry') {
    const filtered = expiryRows.filter((r) => {
      const q = search.trim().toLowerCase();
      if (!q) return true;
      return r.loan.loanNo.toLowerCase().includes(q)
        || (r.loan.vehicle?.regNo || '').toLowerCase().includes(q)
        || (r.customer?.fullName || '').toLowerCase().includes(q)
        || r.docType.toLowerCase().includes(q);
    });

    return (
      <div className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-lg font-extrabold text-slate-900">RC, Insurance, FC & Permit Expiry Alerts</h1>
            <p className="text-xs text-slate-500">Automated 30 / 15 / 7-day expiry tracking and expired vehicle documents.</p>
          </div>
          <div className="w-56">
            <input
              type="text"
              placeholder="Search loan, reg no, customer..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="w-full px-3 py-2 text-xs bg-white border border-slate-200 rounded-xl focus:outline-none focus:border-blue-500"
            />
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden shadow-xs">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 border-b border-slate-200 text-slate-600 font-bold">
                <tr>
                  <th className="px-4 py-3">Loan No</th>
                  <th className="px-4 py-3">Customer</th>
                  <th className="px-4 py-3">Vehicle No</th>
                  <th className="px-4 py-3">Document</th>
                  <th className="px-4 py-3">Expiry Date</th>
                  <th className="px-4 py-3">Alert Level</th>
                  <th className="px-4 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filtered.map((r) => (
                  <tr key={r.id} className="hover:bg-slate-50">
                    <td className="px-4 py-3 font-mono font-bold text-blue-700">{r.loan.loanNo}</td>
                    <td className="px-4 py-3 font-semibold text-slate-900">{r.customer?.fullName}</td>
                    <td className="px-4 py-3 font-mono">{r.loan.vehicle?.regNo}</td>
                    <td className="px-4 py-3 font-semibold">{r.docType}</td>
                    <td className="px-4 py-3 font-mono">{r.expiryDate}</td>
                    <td className="px-4 py-3">
                      <span className={`px-2 py-0.5 rounded-lg text-[11px] font-bold ${
                        r.level === 'expired' ? 'bg-rose-100 text-rose-700'
                          : r.level === '7d' ? 'bg-orange-100 text-orange-700'
                            : r.level === '15d' ? 'bg-amber-100 text-amber-700'
                              : 'bg-blue-100 text-blue-700'
                      }`}>
                        {r.daysRemaining < 0 ? `Expired (${Math.abs(r.daysRemaining)}d ago)` : `${r.daysRemaining}d left (${r.level})`}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-right">
                      <a
                        href={buildWhatsAppLink(r.customer?.phone, `Reminder: Your ${r.docType} for vehicle ${r.loan.vehicle?.regNo} (${r.loan.loanNo}) expires on ${r.expiryDate}. Please renew and share a copy with 360Auto Finance.`)}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-semibold text-emerald-700 bg-emerald-50 hover:bg-emerald-100 rounded-lg"
                      >
                        <MessageCircle className="w-3 h-3" /> Remind
                      </a>
                    </td>
                  </tr>
                ))}
                {!filtered.length && (
                  <tr><td colSpan={7} className="px-4 py-8 text-center text-slate-500">All vehicle documents are current.</td></tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    );
  }

  // --- BLACKLIST & DEFAULTERS VIEW ---
  if (activeView === 'pending-blacklist') {
    const list = (data.blacklist || []).filter((b) => {
      const q = search.trim().toLowerCase();
      if (!q) return true;
      return b.name.toLowerCase().includes(q)
        || (b.phone || '').includes(q)
        || (b.aadhaarPan || '').toLowerCase().includes(q)
        || (b.vehicleRegNo || '').toLowerCase().includes(q);
    });

    return (
      <div className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-lg font-extrabold text-slate-900">Blacklist & Defaulter Registry</h1>
            <p className="text-xs text-slate-500">Fraud warnings automatically alert staff in Loan Entry for matching Aadhaar/PAN, mobile, or vehicle no.</p>
          </div>
          <div className="flex items-center gap-2">
            <div className="w-52">
              <input
                type="text"
                placeholder="Search name, mobile, reg no..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className="w-full px-3 py-2 text-xs bg-white border border-slate-200 rounded-xl focus:outline-none focus:border-blue-500"
              />
            </div>
            <button
              type="button"
              onClick={() => setShowBlacklistModal(true)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-rose-600 hover:bg-rose-700 rounded-xl cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" /> Add Entry
            </button>
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden shadow-xs">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 border-b border-slate-200 text-slate-600 font-bold">
                <tr>
                  <th className="px-4 py-3">Type</th>
                  <th className="px-4 py-3">Name</th>
                  <th className="px-4 py-3">Mobile</th>
                  <th className="px-4 py-3">Aadhaar / PAN</th>
                  <th className="px-4 py-3">Vehicle Reg No</th>
                  <th className="px-4 py-3">Reason</th>
                  <th className="px-4 py-3">Added</th>
                  <th className="px-4 py-3 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {list.map((b) => (
                  <tr key={b.id} className="hover:bg-slate-50">
                    <td className="px-4 py-3 uppercase text-[10.5px] font-bold text-rose-700">{b.type}</td>
                    <td className="px-4 py-3 font-bold text-slate-900">{b.name}</td>
                    <td className="px-4 py-3 font-mono">{b.phone}</td>
                    <td className="px-4 py-3 font-mono">{b.aadhaarPan}</td>
                    <td className="px-4 py-3 font-mono">{b.vehicleRegNo || '—'}</td>
                    <td className="px-4 py-3 text-slate-600 max-w-xs">{b.reason}</td>
                    <td className="px-4 py-3 font-mono text-slate-500">{b.addedAt}</td>
                    <td className="px-4 py-3 text-right">
                      <button type="button" onClick={() => handleDeleteBlacklist(b.id)} className="p-1.5 text-rose-600 hover:bg-rose-50 rounded-lg cursor-pointer" title="Remove">
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        {showBlacklistModal && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/25">
            <form onSubmit={handleAddBlacklist} className="bg-white border border-slate-200 rounded-2xl shadow-xl w-full max-w-md p-5 space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-bold text-slate-900 flex items-center gap-1.5"><ShieldAlert className="w-4 h-4 text-rose-600" /> Add Blacklist Entry</h3>
                <button type="button" onClick={() => setShowBlacklistModal(false)} className="p-1 rounded-lg hover:bg-slate-100 cursor-pointer"><X className="w-4 h-4" /></button>
              </div>
              <select value={blkForm.type} onChange={(e) => setBlkForm({ ...blkForm, type: e.target.value })} className="w-full px-3 py-2 text-xs border border-slate-200 rounded-xl">
                <option value="borrower">Borrower</option>
                <option value="co_applicant">Co-Applicant</option>
                <option value="guarantor">Guarantor</option>
                <option value="vehicle">Vehicle</option>
              </select>
              <input required placeholder="Full Name" value={blkForm.name} onChange={(e) => setBlkForm({ ...blkForm, name: e.target.value })} className="w-full px-3 py-2 text-xs border border-slate-200 rounded-xl" />
              <input placeholder="Mobile Number" value={blkForm.phone} onChange={(e) => setBlkForm({ ...blkForm, phone: e.target.value })} className="w-full px-3 py-2 text-xs border border-slate-200 rounded-xl" />
              <input placeholder="Aadhaar / PAN" value={blkForm.aadhaarPan} onChange={(e) => setBlkForm({ ...blkForm, aadhaarPan: e.target.value })} className="w-full px-3 py-2 text-xs border border-slate-200 rounded-xl" />
              <input placeholder="Vehicle Reg No (optional)" value={blkForm.vehicleRegNo} onChange={(e) => setBlkForm({ ...blkForm, vehicleRegNo: e.target.value })} className="w-full px-3 py-2 text-xs border border-slate-200 rounded-xl" />
              <textarea required placeholder="Reason for blacklisting / risk note" rows={3} value={blkForm.reason} onChange={(e) => setBlkForm({ ...blkForm, reason: e.target.value })} className="w-full px-3 py-2 text-xs border border-slate-200 rounded-xl" />
              <div className="flex justify-end gap-2 pt-2">
                <button type="button" onClick={() => setShowBlacklistModal(false)} className="px-3.5 py-2 text-xs font-semibold text-slate-600 bg-slate-100 rounded-xl cursor-pointer">Cancel</button>
                <button type="submit" className="px-3.5 py-2 text-xs font-semibold text-white bg-rose-600 rounded-xl cursor-pointer">Save Entry</button>
              </div>
            </form>
          </div>
        )}
      </div>
    );
  }

  // --- CHEQUE / NACH BOUNCE TRACKER ---
  if (activeView === 'pending-bounces') {
    const bounces = data.bounces || [];
    return (
      <div className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-lg font-extrabold text-slate-900">Cheque & NACH Bounce Tracker</h1>
            <p className="text-xs text-slate-500">Logging a bounce automatically debits the bounce charge to the borrower ledger.</p>
          </div>
          <button
            type="button"
            onClick={() => setShowBounceModal(true)}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-blue-600 hover:bg-blue-700 rounded-xl cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" /> Log Bounce
          </button>
        </div>

        <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden shadow-xs">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 border-b border-slate-200 text-slate-600 font-bold">
                <tr>
                  <th className="px-4 py-3">Loan No</th>
                  <th className="px-4 py-3">Instrument</th>
                  <th className="px-4 py-3">Bank</th>
                  <th className="px-4 py-3 text-right">Amount</th>
                  <th className="px-4 py-3 text-right">Bounce Fee</th>
                  <th className="px-4 py-3">Reason</th>
                  <th className="px-4 py-3">Re-Present</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {bounces.map((b) => {
                  const loan = data.loans.find((l) => l.id === b.loanId);
                  return (
                    <tr key={b.id} className="hover:bg-slate-50">
                      <td className="px-4 py-3 font-mono font-bold text-blue-700">{loan?.loanNo || b.loanId}</td>
                      <td className="px-4 py-3 font-mono uppercase">{b.instrumentType} · {b.instrumentNo}</td>
                      <td className="px-4 py-3">{b.bankName || '—'}</td>
                      <td className="px-4 py-3 text-right font-mono font-bold">{formatINR(b.amount)}</td>
                      <td className="px-4 py-3 text-right font-mono text-rose-700 font-bold">{formatINR(b.bounceCharge)}</td>
                      <td className="px-4 py-3 text-slate-600">{b.reason}</td>
                      <td className="px-4 py-3 font-mono">{b.representDate || '—'}</td>
                      <td className="px-4 py-3 uppercase text-[10.5px] font-bold">{b.status}</td>
                      <td className="px-4 py-3 text-right space-x-1">
                        {b.status === 'pending' && (
                          <button type="button" onClick={() => handleBounceStatus(b.id, 'represented')} className="px-2 py-1 text-[11px] font-semibold bg-amber-50 text-amber-700 rounded-lg cursor-pointer">Re-Present</button>
                        )}
                        {b.status !== 'cleared' && (
                          <button type="button" onClick={() => handleBounceStatus(b.id, 'cleared')} className="px-2 py-1 text-[11px] font-semibold bg-emerald-50 text-emerald-700 rounded-lg cursor-pointer">Cleared</button>
                        )}
                        {loan && (
                          <button type="button" onClick={() => onOpenCollectPayment(loan)} className="px-2 py-1 text-[11px] font-semibold bg-blue-50 text-blue-700 rounded-lg cursor-pointer">Collect</button>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>

        {showBounceModal && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/25">
            <form onSubmit={handleAddBounce} className="bg-white border border-slate-200 rounded-2xl shadow-xl w-full max-w-md p-5 space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-bold text-slate-900 flex items-center gap-1.5"><FileWarning className="w-4 h-4 text-amber-600" /> Log Cheque / NACH Bounce</h3>
                <button type="button" onClick={() => setShowBounceModal(false)} className="p-1 rounded-lg hover:bg-slate-100 cursor-pointer"><X className="w-4 h-4" /></button>
              </div>
              <select value={bncForm.loanId} onChange={(e) => setBncForm({ ...bncForm, loanId: e.target.value })} className="w-full px-3 py-2 text-xs border border-slate-200 rounded-xl">
                {data.loans.map((l) => <option key={l.id} value={l.id}>{l.loanNo} · {data.customers.find((c) => c.id === l.customerId)?.fullName}</option>)}
              </select>
              <div className="grid grid-cols-2 gap-2">
                <select value={bncForm.instrumentType} onChange={(e) => setBncForm({ ...bncForm, instrumentType: e.target.value })} className="px-3 py-2 text-xs border border-slate-200 rounded-xl">
                  <option value="cheque">Cheque</option>
                  <option value="nach">NACH</option>
                </select>
                <input required placeholder="Cheque / NACH No" value={bncForm.instrumentNo} onChange={(e) => setBncForm({ ...bncForm, instrumentNo: e.target.value })} className="px-3 py-2 text-xs border border-slate-200 rounded-xl" />
              </div>
              <input placeholder="Bank Name" value={bncForm.bankName} onChange={(e) => setBncForm({ ...bncForm, bankName: e.target.value })} className="w-full px-3 py-2 text-xs border border-slate-200 rounded-xl" />
              <div className="grid grid-cols-2 gap-2">
                <input type="number" placeholder="Instrument Amount" value={bncForm.amount} onChange={(e) => setBncForm({ ...bncForm, amount: e.target.value })} className="px-3 py-2 text-xs border border-slate-200 rounded-xl" />
                <input type="number" placeholder="Bounce Charge ₹" value={bncForm.bounceCharge} onChange={(e) => setBncForm({ ...bncForm, bounceCharge: e.target.value })} className="px-3 py-2 text-xs border border-slate-200 rounded-xl" />
              </div>
              <input placeholder="Bounce Reason" value={bncForm.reason} onChange={(e) => setBncForm({ ...bncForm, reason: e.target.value })} className="w-full px-3 py-2 text-xs border border-slate-200 rounded-xl" />
              <input type="date" value={bncForm.representDate} onChange={(e) => setBncForm({ ...bncForm, representDate: e.target.value })} className="w-full px-3 py-2 text-xs border border-slate-200 rounded-xl" />
              <div className="flex justify-end gap-2 pt-2">
                <button type="button" onClick={() => setShowBounceModal(false)} className="px-3.5 py-2 text-xs font-semibold text-slate-600 bg-slate-100 rounded-xl cursor-pointer">Cancel</button>
                <button type="submit" className="px-3.5 py-2 text-xs font-semibold text-white bg-blue-600 rounded-xl cursor-pointer">Save Bounce</button>
              </div>
            </form>
          </div>
        )}
      </div>
    );
  }

  // --- BACKDATED APPROVALS & SYNC CONFLICTS QUEUE ---
  const approvals = data.backdatedApprovals || [];
  const conflicts = data.syncConflicts || [];
  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-lg font-extrabold text-slate-900">Backdated Entry Approvals & Sync Conflicts</h1>
        <p className="text-xs text-slate-500">Superadmin governance queue for backdated receipts/edits and offline sync duplicates.</p>
      </div>

      <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden shadow-xs">
        <div className="px-4 py-3 border-b border-slate-100 text-xs font-bold text-slate-800 flex items-center gap-2">
          <AlertTriangle className="w-4 h-4 text-amber-600" /> Backdated Entry Requests ({approvals.length})
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50 border-b border-slate-200 text-slate-600 font-bold">
              <tr>
                <th className="px-4 py-3">Loan No</th>
                <th className="px-4 py-3">Requested By</th>
                <th className="px-4 py-3">Backdate</th>
                <th className="px-4 py-3 text-right">Amount</th>
                <th className="px-4 py-3">Remarks / Audit</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3 text-right">Decision</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {approvals.map((a) => (
                <tr key={a.id} className="hover:bg-slate-50">
                  <td className="px-4 py-3 font-mono font-bold text-blue-700">{a.loanNo}</td>
                  <td className="px-4 py-3 font-semibold">{a.requestedBy}</td>
                  <td className="px-4 py-3 font-mono">{a.requestedDate}</td>
                  <td className="px-4 py-3 text-right font-mono font-bold">{formatINR(a.amount)}</td>
                  <td className="px-4 py-3 text-slate-600">
                    <div>{a.remarks}</div>
                    <div className="text-[10px] text-slate-400 font-mono">IP: {a.ip || '—'} · {a.userAgent || 'web'}</div>
                  </td>
                  <td className="px-4 py-3 uppercase text-[10.5px] font-bold">{a.status}</td>
                  <td className="px-4 py-3 text-right space-x-1">
                    {a.status === 'pending' && (
                      <>
                        <button type="button" onClick={() => handleResolveApproval(a.id, 'approved')} className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-semibold bg-emerald-600 text-white rounded-lg cursor-pointer">
                          <CheckCircle2 className="w-3 h-3" /> Approve
                        </button>
                        <button type="button" onClick={() => handleResolveApproval(a.id, 'reject')} className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-semibold bg-rose-50 text-rose-700 rounded-lg cursor-pointer">
                          <XCircle className="w-3 h-3" /> Reject
                        </button>
                      </>
                    )}
                  </td>
                </tr>
              ))}
              {!approvals.length && <tr><td colSpan={7} className="px-4 py-6 text-center text-slate-500">No backdated requests queued.</td></tr>}
            </tbody>
          </table>
        </div>
      </div>

      <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden shadow-xs">
        <div className="px-4 py-3 border-b border-slate-100 text-xs font-bold text-slate-800 flex items-center gap-2">
          <RefreshCw className="w-4 h-4 text-blue-600" /> Offline Sync Conflicts ({conflicts.length})
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50 border-b border-slate-200 text-slate-600 font-bold">
              <tr>
                <th className="px-4 py-3">Conflict ID</th>
                <th className="px-4 py-3">Loan No</th>
                <th className="px-4 py-3">Reason</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {conflicts.map((c) => (
                <tr key={c.id}>
                  <td className="px-4 py-3 font-mono">{c.id}</td>
                  <td className="px-4 py-3 font-mono font-bold">{c.loanNo}</td>
                  <td className="px-4 py-3">{c.reason}</td>
                  <td className="px-4 py-3 uppercase text-[10.5px] font-bold">{c.status}</td>
                  <td className="px-4 py-3 text-right space-x-1">
                    {c.status === 'open' && (
                      <>
                        <button type="button" onClick={() => handleResolveConflict(c.id, 'resolve')} className="px-2.5 py-1 text-[11px] font-semibold bg-emerald-50 text-emerald-700 rounded-lg cursor-pointer">Resolve</button>
                        <button type="button" onClick={() => handleResolveConflict(c.id, 'discard')} className="px-2.5 py-1 text-[11px] font-semibold bg-rose-50 text-rose-700 rounded-lg cursor-pointer">Discard</button>
                      </>
                    )}
                  </td>
                </tr>
              ))}
              {!conflicts.length && <tr><td colSpan={5} className="px-4 py-6 text-center text-slate-500">No offline sync conflicts detected.</td></tr>}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

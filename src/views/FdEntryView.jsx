import React, { useMemo, useState } from 'react';
import CompanyPrintBranding from '../components/CompanyPrintBranding.jsx';
import {
  Plus,
  Eye,
  Pencil,
  Award,
  CheckCircle2,
  Trash2,
  Printer,
  Search,
  Landmark,
  Wallet,
  Percent,
  CalendarCheck2,
} from 'lucide-react';
import {
  PageHeader,
  SectionCard,
  KpiCard,
  Field,
  inputCls,
  primaryBtnCls,
  secondaryBtnCls,
  successBtnCls,
  statusTextClass,
  formatLabel,
} from '../components/ui/Primitives.jsx';
import { Modal, ConfirmModal, ActionMenu } from '../components/ui/DataWidgets.jsx';
import { api } from '../services/api.js';
import { calculateFdMaturity, formatINR, formatINRExact } from '../utils/financeEngine.js';

function emptyFdForm(data) {
  return {
    customerMode: 'existing',
    customerId: data.customers?.[0]?.id || '',
    newCustomer: {
      fullName: '',
      phone: '',
      city: 'Chennai',
      address: '',
      aadhaar: '',
      pan: '',
      occupation: 'Depositor',
    },
    branchId: data.branches?.[0]?.id || 'BR-1',
    depositAmount: 100000,
    annualRate: 8.5,
    tenureMonths: 12,
    payoutFrequency: 'maturity',
    startDate: new Date().toISOString().slice(0, 10),
    paymentMode: 'bank_transfer',
    nomineeName: '',
    nomineeRelation: 'Spouse',
    status: 'active',
    remarks: '',
  };
}

export default function FdEntryView({ data, onRefresh, onToast, onRequireAuth }) {
  const fds = data.fixedDeposits || [];
  const [listSearch, setListSearch] = useState('');
  const [modalOpen, setModalOpen] = useState(false);
  const [editingFd, setEditingFd] = useState(null);
  const [form, setForm] = useState(() => emptyFdForm(data));
  const [custLookup, setCustLookup] = useState('');
  const [viewFd, setViewFd] = useState(null);
  const [certFd, setCertFd] = useState(null);
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [closeTarget, setCloseTarget] = useState(null);

  const branchCode = (id) => data.branches?.find((b) => b.id === id)?.code || id || '—';
  const branchName = (id) => data.branches?.find((b) => b.id === id)?.name || branchCode(id);
  const custObj = (id) => data.customers.find((c) => c.id === id);

  const kpis = useMemo(() => {
    const activeFds = fds.filter((f) => f.status === 'active');
    return {
      activeCount: activeFds.length,
      totalDeposited: activeFds.reduce((s, f) => s + (Number(f.depositAmount) || 0), 0),
      totalInterest: activeFds.reduce((s, f) => s + (Number(f.totalInterest) || 0), 0),
      totalMaturity: activeFds.reduce((s, f) => s + (Number(f.maturityAmount) || 0), 0),
    };
  }, [fds]);

  const previewCalc = useMemo(() => {
    return calculateFdMaturity({
      depositAmount: Number(form.depositAmount) || 0,
      annualRate: Number(form.annualRate) || 0,
      tenureMonths: Number(form.tenureMonths) || 12,
      payoutFrequency: form.payoutFrequency,
      startDate: form.startDate,
    });
  }, [form.depositAmount, form.annualRate, form.tenureMonths, form.payoutFrequency, form.startDate]);

  const matchingCustomers = data.customers.filter((c) => {
    const q = custLookup.trim().toLowerCase();
    if (!q) return true;
    return (
      c.id.toLowerCase().includes(q)
      || (c.code || '').toLowerCase().includes(q)
      || c.fullName.toLowerCase().includes(q)
      || c.phone.toLowerCase().includes(q)
    );
  });

  const filteredFds = fds.filter((fd) => {
    const q = listSearch.trim().toLowerCase();
    if (!q) return true;
    const c = custObj(fd.customerId);
    return (
      fd.id.toLowerCase().includes(q)
      || (fd.fdNo || '').toLowerCase().includes(q)
      || (fd.customerId || '').toLowerCase().includes(q)
      || (c?.fullName || '').toLowerCase().includes(q)
      || (c?.phone || '').toLowerCase().includes(q)
      || (fd.nomineeName || '').toLowerCase().includes(q)
    );
  });

  const openCreate = () => {
    setEditingFd(null);
    setCustLookup('');
    setForm(emptyFdForm(data));
    setModalOpen(true);
  };

  const openEdit = (fd) => {
    setEditingFd(fd);
    setForm({
      ...emptyFdForm(data),
      ...fd,
      customerMode: 'existing',
    });
    setModalOpen(true);
  };

  const handleSave = async (e) => {
    e.preventDefault();
    try {
      if (editingFd) {
        await api.put(`/fds/${editingFd.id}`, form);
        onToast(`FD ${editingFd.fdNo} updated.`);
      } else {
        const res = await api.post('/fds', form);
        onToast(
          res.customer
            ? `New customer ${res.customer.id} & FD ${res.fd.fdNo} created.`
            : `FD ${res.fd.fdNo} created & deposit voucher posted.`
        );
      }
      setModalOpen(false);
      onRefresh();
    } catch (err) {
      if (err.status === 401) onRequireAuth();
      else onToast(err.message, 'error');
    }
  };

  const handleCloseFd = async () => {
    if (!closeTarget) return;
    try {
      const result = await api.patch(`/fds/${closeTarget.id}/close`, {
        payoutAmount: Number(closeTarget.maturityAmount) || 0,
      });
      onToast(`FD ${result.fd.fdNo} maturity closed and verified payout voucher posted.`);
      setCloseTarget(null);
      onRefresh();
    } catch (err) {
      if (err.status === 401) onRequireAuth();
      else onToast(err.message, 'error');
    }
  };

  const handleDeleteFd = async () => {
    if (!deleteTarget) return;
    try {
      await api.del(`/fds/${deleteTarget.id}`);
      onToast(`FD ${deleteTarget.fdNo} deleted.`);
      setDeleteTarget(null);
      onRefresh();
    } catch (err) {
      if (err.status === 401) onRequireAuth();
      else onToast(err.message, 'error');
    }
  };

  return (
    <div className="space-y-5">
      <CompanyPrintBranding company={data.company} />
      <PageHeader
        title="Fixed Deposit (FD) Entry"
        subtitle="Manage customer fixed deposits with Existing/New Customer toggle, auto-maturity calculation & printable FD certificates"
        actions={
          <button type="button" onClick={openCreate} className={primaryBtnCls}>
            <Plus className="w-4 h-4" />
            Create New
          </button>
        }
      />

      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <KpiCard
          label="Active Deposits"
          value={kpis.activeCount}
          subtitle={`${fds.length} total FD certificate(s)`}
          icon={Landmark}
          theme="blue"
        />
        <KpiCard
          label="Total Deposited"
          value={formatINR(kpis.totalDeposited)}
          subtitle="Active principal liability"
          icon={Wallet}
          theme="emerald"
        />
        <KpiCard
          label="Total Interest Payable"
          value={formatINR(kpis.totalInterest)}
          subtitle="Cumulative / periodic interest"
          icon={Percent}
          theme="amber"
        />
        <KpiCard
          label="Maturity Value"
          value={formatINR(kpis.totalMaturity)}
          subtitle="Principal payable on maturity"
          icon={CalendarCheck2}
          theme="violet"
        />
      </div>

      <SectionCard
        title="Fixed Deposit Register"
        subtitle={`${filteredFds.length} deposit record(s)`}
        right={
          <div className="relative w-56 sm:w-64">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              className={`${inputCls} pl-8 py-1.5 text-xs`}
              placeholder="FD ID, Cust ID, Name, Nominee..."
              value={listSearch}
              onChange={(e) => setListSearch(e.target.value)}
            />
          </div>
        }
      >
        <div className="overflow-x-auto">
          <table className="w-full text-xs">
            <thead>
              <tr className="border-b border-slate-200 text-slate-500 text-left">
                <th className="py-2 pr-3 font-semibold">FD ID · No</th>
                <th className="py-2 pr-3 font-semibold">Branch</th>
                <th className="py-2 pr-3 font-semibold">Customer (ID)</th>
                <th className="py-2 pr-3 font-semibold text-right">Deposit</th>
                <th className="py-2 pr-3 font-semibold">Rate / Tenure</th>
                <th className="py-2 pr-3 font-semibold">Payout Mode</th>
                <th className="py-2 pr-3 font-semibold text-right">Maturity Amt</th>
                <th className="py-2 pr-3 font-semibold">Maturity Date</th>
                <th className="py-2 pr-3 font-semibold">Status</th>
                <th className="py-2 font-semibold text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filteredFds.length === 0 ? (
                <tr>
                  <td colSpan={10} className="py-8 text-center text-slate-500">
                    No fixed deposits found. Click Create New to add one.
                  </td>
                </tr>
              ) : (
                filteredFds.map((fd) => {
                  const c = custObj(fd.customerId);
                  return (
                    <tr key={fd.id} className="hover:bg-slate-50/70">
                      <td className="py-2.5 pr-3 font-mono font-semibold text-slate-900 whitespace-nowrap">
                        <div>{fd.fdNo}</div>
                        <div className="text-[10.5px] text-slate-500">{fd.id}</div>
                      </td>
                      <td className="py-2.5 pr-3 font-mono text-slate-600 whitespace-nowrap">{branchCode(fd.branchId)}</td>
                      <td className="py-2.5 pr-3">
                        <div className="font-semibold text-slate-900">{c?.fullName || '—'}</div>
                        <div className="text-[11px] font-mono text-slate-500">{fd.customerId} · {c?.phone || ''}</div>
                      </td>
                      <td className="py-2.5 pr-3 text-right font-mono tabular-nums font-bold text-slate-900 whitespace-nowrap">
                        {formatINR(fd.depositAmount)}
                      </td>
                      <td className="py-2.5 pr-3 font-mono text-slate-700 whitespace-nowrap">
                        {fd.annualRate}% · {fd.tenureMonths}m
                      </td>
                      <td className="py-2.5 pr-3 whitespace-nowrap">
                        <div className="font-semibold text-blue-700">{formatLabel(fd.payoutFrequency)}</div>
                        {fd.periodicPayout > 0 && (
                          <div className="text-[10.5px] font-mono text-slate-500">{formatINR(fd.periodicPayout)}/payout</div>
                        )}
                      </td>
                      <td className="py-2.5 pr-3 text-right font-mono tabular-nums font-bold text-emerald-700 whitespace-nowrap">
                        {formatINR(fd.maturityAmount)}
                      </td>
                      <td className="py-2.5 pr-3 font-mono text-slate-600 whitespace-nowrap">{fd.maturityDate}</td>
                      <td className={`py-2.5 pr-3 whitespace-nowrap ${statusTextClass(fd.status)}`}>
                        {formatLabel(fd.status)}
                      </td>
                      <td className="py-2.5 text-right">
                        <ActionMenu
                          items={[
                            { label: 'Full View', icon: Eye, onClick: () => setViewFd(fd) },
                            fd.status !== 'closed' ? { label: 'Edit', icon: Pencil, onClick: () => openEdit(fd) } : null,
                            { label: 'Print FD Certificate', icon: Award, onClick: () => setCertFd(fd) },
                            ['active', 'matured'].includes(fd.status)
                              && fd.maturityDate <= new Date().toISOString().slice(0, 10)
                              ? { label: 'Maturity Close', icon: CheckCircle2, onClick: () => setCloseTarget(fd) }
                              : null,
                            { label: 'Delete', icon: Trash2, danger: true, onClick: () => setDeleteTarget(fd) },
                          ]}
                        />
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </SectionCard>

      {/* Create / Edit FD Modal */}
      <Modal
        open={modalOpen}
        title={editingFd ? `Edit Fixed Deposit · ${editingFd.fdNo}` : 'Create New Fixed Deposit (FD)'}
        subtitle="Strict relational ID linkage (Branch & Customer) with auto-calculated maturity & periodic payout"
        maxWidth="max-w-4xl"
        onClose={() => setModalOpen(false)}
        footer={
          <>
            <div className="mr-auto text-xs text-slate-600 font-mono">
              Maturity: <strong className="text-emerald-700">{formatINRExact(previewCalc.maturityAmount)}</strong>
              {' · '}Interest: <strong>{formatINR(previewCalc.totalInterest)}</strong>
            </div>
            <button type="button" onClick={() => setModalOpen(false)} className={secondaryBtnCls}>Cancel</button>
            <button type="submit" form="fd-entry-form" className={primaryBtnCls}>
              {editingFd ? 'Update FD' : 'Save & Issue FD Certificate'}
            </button>
          </>
        }
      >
        <form id="fd-entry-form" onSubmit={handleSave} className="space-y-5">
          {!editingFd && (
            <div className="p-4 rounded-2xl bg-blue-50/70 border border-blue-200/80 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="text-xs font-bold text-blue-900">1. Depositor / Customer Linkage</div>
                <div className="inline-flex bg-white p-1 rounded-xl border border-blue-200">
                  {[['existing', 'Existing Customer'], ['new', 'New Customer (Auto-Create ID)']].map(([val, label]) => (
                    <button
                      key={val}
                      type="button"
                      onClick={() => setForm({ ...form, customerMode: val })}
                      className={`px-3 py-1.5 text-xs font-semibold rounded-lg cursor-pointer ${
                        form.customerMode === val ? 'bg-blue-600 text-white' : 'text-slate-600'
                      }`}
                    >
                      {label}
                    </button>
                  ))}
                </div>
              </div>

              {form.customerMode === 'existing' ? (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  <Field label="Search Customer (ID / Name / Mobile)">
                    <input
                      className={inputCls}
                      placeholder="e.g. CUST-101, Rajeshwari, 98412..."
                      value={custLookup}
                      onChange={(e) => setCustLookup(e.target.value)}
                    />
                  </Field>
                  <Field label="Select Linked Customer" required>
                    <select
                      className={inputCls}
                      value={form.customerId}
                      onChange={(e) => setForm({ ...form, customerId: e.target.value })}
                      required
                    >
                      {matchingCustomers.map((c) => (
                        <option key={c.id} value={c.id}>{c.id} · {c.fullName} ({c.phone})</option>
                      ))}
                    </select>
                  </Field>
                </div>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <Field label="Full Name" required>
                    <input className={inputCls} value={form.newCustomer.fullName} onChange={(e) => setForm({ ...form, newCustomer: { ...form.newCustomer, fullName: e.target.value } })} required />
                  </Field>
                  <Field label="Mobile Number" required>
                    <input className={inputCls} value={form.newCustomer.phone} onChange={(e) => setForm({ ...form, newCustomer: { ...form.newCustomer, phone: e.target.value } })} required />
                  </Field>
                  <Field label="City">
                    <input className={inputCls} value={form.newCustomer.city} onChange={(e) => setForm({ ...form, newCustomer: { ...form.newCustomer, city: e.target.value } })} />
                  </Field>
                  <Field label="Aadhaar No">
                    <input className={inputCls} value={form.newCustomer.aadhaar} onChange={(e) => setForm({ ...form, newCustomer: { ...form.newCustomer, aadhaar: e.target.value } })} />
                  </Field>
                  <Field label="PAN No">
                    <input className={inputCls} value={form.newCustomer.pan} onChange={(e) => setForm({ ...form, newCustomer: { ...form.newCustomer, pan: e.target.value } })} />
                  </Field>
                  <Field label="Address">
                    <input className={inputCls} value={form.newCustomer.address} onChange={(e) => setForm({ ...form, newCustomer: { ...form.newCustomer, address: e.target.value } })} />
                  </Field>
                </div>
              )}
            </div>
          )}

          <div className="space-y-3">
            <div className="text-xs font-bold text-slate-800 border-b border-slate-100 pb-1">2. Deposit Terms & Payout Mode</div>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
              <Field label="Branch ID">
                <select className={inputCls} value={form.branchId} onChange={(e) => setForm({ ...form, branchId: e.target.value })}>
                  {(data.branches || []).map((b) => <option key={b.id} value={b.id}>{b.id} · {b.code}</option>)}
                </select>
              </Field>
              <Field label="Deposit Amount (₹)" required>
                <input
                  type="number"
                  min="1000"
                  className={inputCls}
                  value={form.depositAmount}
                  onChange={(e) => setForm({ ...form, depositAmount: e.target.value })}
                  required
                />
              </Field>
              <Field label="Interest Rate (% p.a.)" required>
                <input
                  type="number"
                  step="0.1"
                  className={inputCls}
                  value={form.annualRate}
                  onChange={(e) => setForm({ ...form, annualRate: e.target.value })}
                  required
                />
              </Field>
              <Field label="Tenure (Months)" required>
                <input
                  type="number"
                  min="1"
                  className={inputCls}
                  value={form.tenureMonths}
                  onChange={(e) => setForm({ ...form, tenureMonths: e.target.value })}
                  required
                />
              </Field>
              <Field label="Payout Frequency">
                <select className={inputCls} value={form.payoutFrequency} onChange={(e) => setForm({ ...form, payoutFrequency: e.target.value })}>
                  <option value="maturity">On Maturity (Cumulative)</option>
                  <option value="monthly">Monthly Interest Payout</option>
                  <option value="quarterly">Quarterly Interest Payout</option>
                </select>
              </Field>
              <Field label="Start Date">
                <input type="date" className={inputCls} value={form.startDate} onChange={(e) => setForm({ ...form, startDate: e.target.value })} required />
              </Field>
              <Field label="Payment Mode">
                <select className={inputCls} value={form.paymentMode} onChange={(e) => setForm({ ...form, paymentMode: e.target.value })}>
                  <option value="bank_transfer">Bank Transfer / NEFT</option>
                  <option value="upi">UPI</option>
                  <option value="cash">Cash</option>
                  <option value="cheque">Cheque</option>
                </select>
              </Field>
              <Field label="Status">
                <select className={inputCls} value={form.status} onChange={(e) => setForm({ ...form, status: e.target.value })}>
                  <option value="active">Active</option>
                  {form.status === 'matured' && <option value="matured">Matured</option>}
                </select>
              </Field>
            </div>

            <div className="p-4 rounded-xl bg-emerald-50/70 border border-emerald-200 grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
              <div>
                <div className="text-[10.5px] font-semibold text-emerald-700">Maturity Date</div>
                <div className="text-sm font-extrabold font-mono text-emerald-950">{previewCalc.maturityDate}</div>
              </div>
              <div>
                <div className="text-[10.5px] font-semibold text-emerald-700">
                  {form.payoutFrequency === 'monthly' ? 'Monthly Payout' : form.payoutFrequency === 'quarterly' ? 'Quarterly Payout' : 'Payout Type'}
                </div>
                <div className="text-sm font-extrabold font-mono text-emerald-950">
                  {previewCalc.periodicPayout > 0 ? formatINRExact(previewCalc.periodicPayout) : 'Cumulative'}
                </div>
              </div>
              <div>
                <div className="text-[10.5px] font-semibold text-emerald-700">Total Interest</div>
                <div className="text-sm font-extrabold font-mono text-emerald-950">{formatINRExact(previewCalc.totalInterest)}</div>
              </div>
              <div>
                <div className="text-[10.5px] font-semibold text-emerald-700">Maturity Amount</div>
                <div className="text-sm font-extrabold font-mono text-emerald-950">{formatINRExact(previewCalc.maturityAmount)}</div>
              </div>
            </div>
          </div>

          <div className="space-y-3">
            <div className="text-xs font-bold text-slate-800 border-b border-slate-100 pb-1">3. Nominee & Remarks</div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <Field label="Nominee Name">
                <input className={inputCls} value={form.nomineeName} onChange={(e) => setForm({ ...form, nomineeName: e.target.value })} placeholder="Full name" />
              </Field>
              <Field label="Nominee Relation">
                <select className={inputCls} value={form.nomineeRelation} onChange={(e) => setForm({ ...form, nomineeRelation: e.target.value })}>
                  <option value="Spouse">Spouse</option>
                  <option value="Son">Son</option>
                  <option value="Daughter">Daughter</option>
                  <option value="Father">Father</option>
                  <option value="Mother">Mother</option>
                  <option value="Brother">Brother</option>
                  <option value="Sister">Sister</option>
                </select>
              </Field>
              <Field label="Remarks">
                <input className={inputCls} value={form.remarks} onChange={(e) => setForm({ ...form, remarks: e.target.value })} placeholder="Optional receipt note" />
              </Field>
            </div>
          </div>
        </form>
      </Modal>

      {/* Full View Modal */}
      <Modal
        open={Boolean(viewFd)}
        title={viewFd ? `FD Full View · ${viewFd.fdNo} (${viewFd.id})` : ''}
        subtitle={viewFd ? `Branch: ${branchCode(viewFd.branchId)} · Customer ID: ${viewFd.customerId}` : ''}
        maxWidth="max-w-2xl"
        onClose={() => setViewFd(null)}
        footer={
          viewFd && (
            <>
              <button type="button" onClick={() => { setCertFd(viewFd); setViewFd(null); }} className={secondaryBtnCls}>
                <Printer className="w-4 h-4" /> Print Certificate
              </button>
              <button type="button" onClick={() => setViewFd(null)} className={primaryBtnCls}>Close</button>
            </>
          )
        }
      >
        {viewFd && (
          <div className="space-y-4 text-xs">
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              <div className="p-3 rounded-xl bg-blue-50 border border-blue-100">
                <div className="text-[10.5px] text-blue-700 font-semibold">Deposit</div>
                <div className="text-base font-extrabold font-mono">{formatINR(viewFd.depositAmount)}</div>
              </div>
              <div className="p-3 rounded-xl bg-amber-50 border border-amber-100">
                <div className="text-[10.5px] text-amber-700 font-semibold">Rate / Tenure</div>
                <div className="text-base font-extrabold font-mono">{viewFd.annualRate}% / {viewFd.tenureMonths}m</div>
              </div>
              <div className="p-3 rounded-xl bg-violet-50 border border-violet-100">
                <div className="text-[10.5px] text-violet-700 font-semibold">Total Interest</div>
                <div className="text-base font-extrabold font-mono">{formatINR(viewFd.totalInterest)}</div>
              </div>
              <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-100">
                <div className="text-[10.5px] text-emerald-700 font-semibold">Maturity Value</div>
                <div className="text-base font-extrabold font-mono">{formatINR(viewFd.maturityAmount)}</div>
              </div>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 p-4 rounded-xl bg-slate-50 border border-slate-200">
              <div><strong>Depositor:</strong> {custObj(viewFd.customerId)?.fullName} ({viewFd.customerId})</div>
              <div><strong>Mobile:</strong> {custObj(viewFd.customerId)?.phone || '—'}</div>
              <div><strong>Payout Frequency:</strong> {formatLabel(viewFd.payoutFrequency)}</div>
              <div><strong>Periodic Payout:</strong> {viewFd.periodicPayout > 0 ? formatINRExact(viewFd.periodicPayout) : 'Cumulative on maturity'}</div>
              <div><strong>Start Date:</strong> {viewFd.startDate}</div>
              <div><strong>Maturity Date:</strong> {viewFd.maturityDate}</div>
              {viewFd.status === 'closed' && (
                <>
                  <div><strong>Closed At:</strong> {viewFd.closedAt || '—'}</div>
                  <div><strong>Closure Payout:</strong> {formatINR(viewFd.closurePayoutAmount || 0)} · Balance checked</div>
                </>
              )}
              <div><strong>Nominee:</strong> {viewFd.nomineeName || '—'} ({viewFd.nomineeRelation || '—'})</div>
              <div><strong>Payment Mode:</strong> {formatLabel(viewFd.paymentMode)}</div>
              {viewFd.remarks && <div className="sm:col-span-2"><strong>Remarks:</strong> {viewFd.remarks}</div>}
            </div>
          </div>
        )}
      </Modal>

      {/* Printable FD Certificate / Receipt Modal */}
      <Modal
        open={Boolean(certFd)}
        title="Fixed Deposit Certificate / Receipt (Print View)"
        maxWidth="max-w-2xl"
        onClose={() => setCertFd(null)}
        footer={
          <>
            <button type="button" onClick={() => setCertFd(null)} className={secondaryBtnCls}>Close</button>
            <button type="button" onClick={() => window.print()} className={successBtnCls}>
              <Printer className="w-4 h-4" /> Print Certificate
            </button>
          </>
        }
      >
        {certFd && (
          <div className="border-2 border-blue-200 rounded-2xl p-5 bg-white space-y-3.5 text-xs">
            <div className="flex flex-col sm:flex-row sm:justify-between sm:items-start gap-2 border-b-2 border-blue-100 pb-3">
              <div className="min-w-0">
                {data.company?.logoUrl && (
                  <img src={data.company.logoUrl} alt="" className="mb-2 h-11 w-11 object-contain" />
                )}
                <div className="text-lg font-extrabold text-blue-700 tracking-tight">{data.company?.name || '360Auto Finance'}</div>
                <div className="text-[11px] text-slate-600 mt-0.5">{data.company?.address}</div>
                <div className="text-[11px] text-slate-500">Branch: {branchName(certFd.branchId)} ({branchCode(certFd.branchId)})</div>
              </div>
              <div className="sm:text-right font-mono shrink-0">
                <div className="text-[10.5px] uppercase font-bold text-blue-700">Fixed Deposit Certificate</div>
                <div className="text-base font-extrabold text-slate-900 mt-0.5">{certFd.fdNo}</div>
                <div className="text-[11px] text-slate-500">ID: {certFd.id} · Issued: {certFd.startDate}</div>
              </div>
            </div>

            <div className="p-3 rounded-xl bg-blue-50/70 border border-blue-100 flex flex-wrap justify-between items-center gap-2">
              <div>
                <div className="text-[10.5px] font-semibold text-blue-700">Depositor Name & ID</div>
                <div className="text-sm font-bold text-slate-900">{custObj(certFd.customerId)?.fullName} ({certFd.customerId})</div>
                <div className="text-[11px] text-slate-600">{custObj(certFd.customerId)?.phone} · {custObj(certFd.customerId)?.address || custObj(certFd.customerId)?.city}</div>
              </div>
              <div className="text-right">
                <div className="text-[10.5px] font-semibold text-blue-700">Deposit Amount</div>
                <div className="text-xl font-extrabold font-mono text-blue-950">{formatINRExact(certFd.depositAmount)}</div>
              </div>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5 border border-slate-200 rounded-xl p-3.5">
              <div><div className="text-[10.5px] text-slate-500">Interest Rate</div><div className="font-mono font-bold text-slate-900">{certFd.annualRate}% p.a.</div></div>
              <div><div className="text-[10.5px] text-slate-500">Tenure</div><div className="font-mono font-bold text-slate-900">{certFd.tenureMonths} Months</div></div>
              <div><div className="text-[10.5px] text-slate-500">Payout Frequency</div><div className="font-bold text-slate-900">{formatLabel(certFd.payoutFrequency)}</div></div>
              <div><div className="text-[10.5px] text-slate-500">Start Date</div><div className="font-mono font-semibold text-slate-900">{certFd.startDate}</div></div>
              <div><div className="text-[10.5px] text-slate-500">Maturity Date</div><div className="font-mono font-bold text-slate-900">{certFd.maturityDate}</div></div>
              <div><div className="text-[10.5px] text-slate-500">Status</div><div className={statusTextClass(certFd.status)}>{formatLabel(certFd.status)}</div></div>
              <div><div className="text-[10.5px] text-slate-500">Total Interest</div><div className="font-mono font-bold text-amber-700">{formatINRExact(certFd.totalInterest)}</div></div>
              <div><div className="text-[10.5px] text-slate-500">Periodic Payout</div><div className="font-mono font-semibold text-slate-900">{certFd.periodicPayout > 0 ? formatINRExact(certFd.periodicPayout) : 'On Maturity'}</div></div>
              <div><div className="text-[10.5px] text-slate-500">Maturity Amount</div><div className="font-mono font-extrabold text-emerald-700">{formatINRExact(certFd.maturityAmount)}</div></div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-[11px] text-slate-700 bg-slate-50 rounded-xl p-2.5 border border-slate-200">
              <div><strong>Nominee:</strong> {certFd.nomineeName || 'Not Registered'} ({certFd.nomineeRelation || '—'})</div>
              <div><strong>Payment Mode:</strong> {formatLabel(certFd.paymentMode)}</div>
              {certFd.remarks && <div className="sm:col-span-2"><strong>Remarks:</strong> {certFd.remarks}</div>}
            </div>

            <div className="text-[10.5px] text-slate-500 leading-relaxed">
              This certificate confirms receipt of the Fixed Deposit stated above under the terms of {data.company?.name || '360Auto Finance'}. Subject to branch verification upon maturity or premature withdrawal request.
            </div>

            <div className="grid grid-cols-2 gap-8 pt-4 border-t border-dashed border-slate-300">
              <div className="text-center">
                <div className="h-8" />
                <div className="border-t border-slate-400 pt-1 text-[11px] text-slate-600">Depositor Signature</div>
              </div>
              <div className="text-center">
                <div className="h-8" />
                <div className="border-t border-slate-400 pt-1 text-[11px] text-slate-600">Authorized Signatory ({branchCode(certFd.branchId)})</div>
              </div>
            </div>
          </div>
        )}
      </Modal>

      <ConfirmModal
        open={Boolean(closeTarget)}
        title="Maturity Close"
        confirmLabel="Close FD"
        message={`Verify the maturity balance of ${formatINR(closeTarget?.maturityAmount || 0)} and close Fixed Deposit ${closeTarget?.fdNo} (${closeTarget?.id})? The payout vouchers will be posted once.`}
        onCancel={() => setCloseTarget(null)}
        onConfirm={handleCloseFd}
      />

      <ConfirmModal
        open={Boolean(deleteTarget)}
        title="Delete Fixed Deposit"
        message={`Are you sure you want to permanently delete FD ${deleteTarget?.fdNo} (${deleteTarget?.id})?`}
        onCancel={() => setDeleteTarget(null)}
        onConfirm={handleDeleteFd}
      />
    </div>
  );
}

import React, { useState } from 'react';
import { Plus, Eye, Pencil, Trash2, CheckCircle2, Circle, Search, ReceiptIndianRupee, Download, FileSpreadsheet } from 'lucide-react';
import { PageHeader, SectionCard, Field, inputCls, primaryBtnCls, secondaryBtnCls, statusTextClass, formatLabel } from '../components/ui/Primitives.jsx';
import { Modal, ConfirmModal, ActionMenu } from '../components/ui/DataWidgets.jsx';
import { api, downloadCsv } from '../services/api.js';
import { downloadXlsx } from '../services/loanImport.js';
import useDateRangeRecords from '../hooks/useDateRangeRecords.js';
import DateRangeFilter from '../components/DateRangeFilter.jsx';
import { formatINR } from '../utils/financeEngine.js';
import LanguageTextField from '../components/ui/LanguageTextField.jsx';
import { normalizeSearchText } from '../utils/vehicleCondition.js';
import LocationFields from '../components/LocationFields.jsx';
import { formatAadhaar, normalizeIndianMobile, normalizePan, validateAadhaar, validateIndianMobile, validatePan } from '../../shared/indianValidation.js';

export default function CustomerViews({ data, onRefresh, onToast, onRequireAuth, onOpenCollectPayment }) {
  const [search, setSearch] = useState('');
  const [modalOpen, setModalOpen] = useState(false);
  const [editingId, setEditingId] = useState(null);
  const [viewCustomer, setViewCustomer] = useState(null);
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [form, setForm] = useState({});
  const [fieldErrors, setFieldErrors] = useState({});
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');

  const branches = data.branches || [];
  const customerQuery = useDateRangeRecords('/customers', fromDate, toDate, data);
  const customerRows = customerQuery.active ? (customerQuery.records || []) : data.customers;
  const filtered = customerRows.filter((c) => {
    const q = normalizeSearchText(search.trim());
    if (!q) return true;
    const cLoans = data.loans.filter((l) => l.customerId === c.id);
    return (
      [c.id, c.code, c.fullName, c.phone].some((value) => normalizeSearchText(value).includes(q))
      || cLoans.some((l) => [l.loanNo, l.vehicle?.regNo, l.vehicle?.previousOwner, l.vehicle?.rcNo].some((value) => normalizeSearchText(value).includes(q)))
    );
  });

  const openCreate = () => {
    setEditingId(null);
    const defaultLocation = data.locations[0] || {};
    setForm({
      branchId: branches[0]?.id || 'BR-1',
      locationId: defaultLocation.id || 'LOC-1',
      fullName: '', phone: '', city: defaultLocation.city || 'Chennai', state: defaultLocation.state || 'Tamil Nadu',
      district: defaultLocation.district || 'Chennai', place: defaultLocation.place || '', area: defaultLocation.area || '',
      address: '', occupation: '', monthlyIncome: 40000,
      aadhaar: '', pan: '', dl: '', coApplicantName: '', coApplicantPhone: '', guarantorName: '', guarantorPhone: '',
    });
    setFieldErrors({});
    setModalOpen(true);
  };

  const openEdit = (c) => {
    setEditingId(c.id);
    setForm({
      branchId: c.branchId || 'BR-1',
      locationId: c.locationId || 'LOC-1',
      fullName: c.fullName,
      phone: c.phone,
      city: c.city,
      state: c.state || '',
      district: c.district || '',
      place: c.place || '',
      area: c.area || '',
      address: c.address,
      occupation: c.occupation,
      monthlyIncome: c.monthlyIncome,
      aadhaar: c.aadhaar,
      pan: c.pan,
      dl: c.dl,
    });
    setModalOpen(true);
  };

  const handleSave = async (e) => {
    e.preventDefault();
    const errors = {
      phone: validateIndianMobile(form.phone, { required: true }),
      aadhaar: validateAadhaar(form.aadhaar),
      pan: validatePan(form.pan),
    };
    Object.keys(errors).forEach((key) => { if (!errors[key]) delete errors[key]; });
    setFieldErrors(errors);
    if (Object.keys(errors).length) return;
    try {
      if (editingId) {
        await api.put(`/customers/${editingId}`, form);
        onToast('Customer updated.');
      } else {
        const res = await api.post('/customers', form);
        onToast(`Customer ${res.customer.id} (${res.customer.code}) created.`);
      }
      setModalOpen(false);
      onRefresh();
    } catch (err) {
      if (err.status === 401) onRequireAuth();
      else onToast(err.message, 'error');
    }
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    try {
      await api.del(`/customers/${deleteTarget.id}`);
      onToast('Customer removed.');
      setDeleteTarget(null);
      onRefresh();
    } catch (err) {
      if (err.status === 401) onRequireAuth();
      else onToast(err.message, 'error');
    }
  };

  const toggleDoc = async (customer, docKey) => {
    const nextDocs = { ...(customer.docs || {}), [docKey]: !customer.docs?.[docKey] };
    const verified = nextDocs.aadhaar && nextDocs.pan && nextDocs.idProof;
    try {
      const res = await api.patch(`/customers/${customer.id}/kyc`, { docs: nextDocs, kycStatus: verified ? 'verified' : 'pending' });
      setViewCustomer(res.customer);
      onToast('KYC checklist updated.');
      onRefresh();
    } catch (err) {
      if (err.status === 401) onRequireAuth();
      else onToast(err.message, 'error');
    }
  };

  const customerLoans = (id) => data.loans.filter((l) => l.customerId === id);
  const exportRows = filtered.map((customer) => [
    customer.id,
    customer.code,
    customer.fullName,
    customer.phone,
    customer.createdAt ? String(customer.createdAt).slice(0, 10) : '',
    branches.find((branch) => branch.id === customer.branchId)?.code || customer.branchId || '',
    customerLoans(customer.id).length,
    formatLabel(customer.kycStatus),
  ]);
  const exportHeaders = ['Customer ID', 'Customer Code', 'Name', 'Mobile', 'Created Date', 'Branch', 'Loans', 'KYC Status'];
  const exportExcel = () => {
    downloadXlsx('360auto-customers.xlsx', 'Customers', exportHeaders, exportRows)
      .catch((error) => onToast(error.message || 'Unable to create Excel export.', 'error'));
  };

  return (
    <div className="space-y-5">
      <PageHeader
        title="Customer Directory"
        subtitle="Unique ID-linked borrower, co-applicant & guarantor records with KYC docs and loan history"
        actions={
          <button type="button" onClick={openCreate} className={primaryBtnCls}>
            <Plus className="w-4 h-4" />
            Create New
          </button>
        }
      />

      <SectionCard
        title="Customers List"
        subtitle={`${filtered.length} borrower(s)`}
        right={
          <div className="relative w-56 sm:w-64">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input className={`${inputCls} pl-8 py-1.5 text-xs`} placeholder="ID, Name, Mobile, Loan/Reg..." value={search} onChange={(e) => setSearch(e.target.value)} />
          </div>
        }
      >
        <div className="mb-4 flex flex-wrap items-end justify-between gap-3">
          <DateRangeFilter
            fromDate={fromDate}
            toDate={toDate}
            onChange={(from, to) => {
              setFromDate(from);
              setToDate(to);
            }}
          />
          <div className="flex flex-wrap gap-2">
            <button type="button" className={secondaryBtnCls} disabled={customerQuery.loading || Boolean(customerQuery.error)} onClick={() => downloadCsv('360auto-customers.csv', exportHeaders, exportRows)}>
              <Download className="h-4 w-4" /> Export CSV
            </button>
            <button type="button" className={secondaryBtnCls} disabled={customerQuery.loading || Boolean(customerQuery.error)} onClick={exportExcel}>
              <FileSpreadsheet className="h-4 w-4" /> Export Excel
            </button>
          </div>
        </div>
        {customerQuery.loading && <div className="mb-3 text-sm text-blue-700" role="status">Loading customers for this date range…</div>}
        {customerQuery.error && (
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-sm text-rose-800" role="alert">
            <span>{customerQuery.error}</span>
            <button type="button" className={secondaryBtnCls} onClick={customerQuery.retry}>Retry</button>
          </div>
        )}
        <div className="overflow-x-auto">
          <table className="w-full text-xs">
            <thead>
              <tr className="border-b border-slate-200 text-slate-500 text-left">
                <th className="py-2 pr-3 font-semibold">Customer ID</th>
                <th className="py-2 pr-3 font-semibold">Borrower · Mobile</th>
                <th className="py-2 pr-3 font-semibold">Branch</th>
                <th className="py-2 pr-3 font-semibold">Created</th>
                <th className="py-2 pr-3 font-semibold">Aadhaar / PAN</th>
                <th className="py-2 pr-3 font-semibold text-right">Loans</th>
                <th className="py-2 pr-3 font-semibold">KYC</th>
                <th className="py-2 font-semibold text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filtered.map((c) => {
                const linkedCount = customerLoans(c.id).length;
                const brCode = branches.find((b) => b.id === c.branchId)?.code || c.branchId || '—';
                return (
                  <tr key={c.id} className="hover:bg-slate-50/70">
                    <td className="py-2.5 pr-3 font-mono font-semibold text-blue-700 whitespace-nowrap">{c.id} · {c.code}</td>
                    <td className="py-2.5 pr-3">
                      <div className="font-semibold text-slate-900">{c.fullName}</div>
                      <div className="text-[11px] text-slate-500">{c.phone} · {[c.state, c.district, c.city, c.place, c.area].filter(Boolean).join(', ')}</div>
                    </td>
                    <td className="py-2.5 pr-3 font-mono text-slate-600 whitespace-nowrap">{brCode}</td>
                    <td className="py-2.5 pr-3 text-slate-600 whitespace-nowrap">{c.createdAt ? String(c.createdAt).slice(0, 10) : '—'}</td>
                    <td className="py-2.5 pr-3 font-mono text-[11px] text-slate-600 whitespace-nowrap">{c.aadhaar || '—'} · {c.pan || '—'}</td>
                    <td className="py-2.5 pr-3 text-right font-mono font-semibold text-slate-900">{linkedCount}</td>
                    <td className={`py-2.5 pr-3 whitespace-nowrap ${statusTextClass(c.kycStatus)}`}>{formatLabel(c.kycStatus)}</td>
                    <td className="py-2.5 text-right whitespace-nowrap">
                      <div className="inline-flex items-center justify-end gap-1">
                        {customerLoans(c.id).find((l) => ['active', 'overdue', 'seized'].includes(l.status)) && (
                          <button
                            type="button"
                            title="Collect Payment / Receipt"
                            aria-label={`Collect payment for ${c.fullName}`}
                            onClick={() => onOpenCollectPayment?.(customerLoans(c.id).find((l) => ['active', 'overdue', 'seized'].includes(l.status)))}
                            className="p-1.5 rounded-lg text-emerald-700 hover:bg-emerald-50 border border-emerald-200 cursor-pointer transition-colors"
                          >
                            <ReceiptIndianRupee className="w-3.5 h-3.5" />
                          </button>
                        )}
                        <ActionMenu
                          items={[
                            { label: 'Full View', icon: Eye, onClick: () => setViewCustomer(c) },
                            { label: 'Edit', icon: Pencil, onClick: () => openEdit(c) },
                            customerLoans(c.id).find((l) => ['active', 'overdue', 'seized'].includes(l.status))
                              ? { label: 'Collect Payment', icon: ReceiptIndianRupee, onClick: () => onOpenCollectPayment?.(customerLoans(c.id).find((l) => ['active', 'overdue', 'seized'].includes(l.status))) }
                              : null,
                            { label: 'Delete', icon: Trash2, danger: true, onClick: () => setDeleteTarget(c) },
                          ]}
                        />
                      </div>
                    </td>
                  </tr>
                );
              })}
              {!customerQuery.loading && !customerQuery.error && filtered.length === 0 && (
                <tr><td colSpan={8} className="py-8 text-center text-sm text-slate-500">No customers match the active search and date filters.</td></tr>
              )}
            </tbody>
          </table>
        </div>
      </SectionCard>

      <Modal
        open={modalOpen}
        title={editingId ? 'Edit Customer' : 'Create New Customer'}
        maxWidth="max-w-2xl"
        onClose={() => setModalOpen(false)}
        footer={
          <>
            <button type="button" onClick={() => setModalOpen(false)} className={secondaryBtnCls}>Cancel</button>
            <button type="submit" form="cust-form" className={primaryBtnCls}>Save Customer</button>
          </>
        }
      >
        <form id="cust-form" onSubmit={handleSave} className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <Field label="Branch">
            <select className={inputCls} value={form.branchId || ''} onChange={(e) => setForm({ ...form, branchId: e.target.value })}>
              {branches.map((b) => <option key={b.id} value={b.id}>{b.code} — {b.name}</option>)}
            </select>
          </Field>
          <Field label="Location / Beat">
            <select className={inputCls} value={form.locationId || ''} onChange={(e) => {
              const location = data.locations.find((item) => item.id === e.target.value);
              setForm({
                ...form,
                locationId: e.target.value,
                ...(location ? {
                  state: location.state || '',
                  district: location.district || '',
                  city: location.city || '',
                  place: location.place || '',
                  area: location.area || '',
                } : {}),
              });
            }}>
              {data.locations.map((l) => <option key={l.id} value={l.id}>{[l.district, l.city, l.place].filter(Boolean).join(' — ')}</option>)}
            </select>
          </Field>
          <LanguageTextField label="Full Name" value={form.fullName} onChange={(e) => setForm({ ...form, fullName: e.target.value })} required />
          <Field label="Mobile" required error={fieldErrors.phone}><input className={inputCls} inputMode="numeric" maxLength={10} value={form.phone || ''} onChange={(e) => setForm({ ...form, phone: normalizeIndianMobile(e.target.value) })} required /></Field>
          <LocationFields
            value={form}
            locations={data.locations || []}
            onChange={(location) => {
              const match = data.locations.find((item) => item.state === location.state
                && item.district === location.district && item.city === location.city
                && (!location.place || item.place === location.place));
              setForm({ ...form, ...location, ...(match ? { locationId: match.id } : {}) });
            }}
          />
          <Field label="Monthly Income (₹)"><input type="number" className={inputCls} value={form.monthlyIncome || 0} onChange={(e) => setForm({ ...form, monthlyIncome: e.target.value })} /></Field>
          <Field label="Aadhaar (12 digits)" error={fieldErrors.aadhaar}><input className={inputCls} inputMode="numeric" maxLength={14} value={formatAadhaar(form.aadhaar || '')} onChange={(e) => setForm({ ...form, aadhaar: e.target.value.replace(/\D/g, '').slice(0, 12) })} /></Field>
          <Field label="PAN" error={fieldErrors.pan}><input className={inputCls} maxLength={10} value={form.pan || ''} onChange={(e) => setForm({ ...form, pan: normalizePan(e.target.value) })} /></Field>
          <Field label="Driving License"><input className={inputCls} value={form.dl || ''} onChange={(e) => setForm({ ...form, dl: e.target.value })} /></Field>
          <Field label="Occupation"><input className={inputCls} value={form.occupation || ''} onChange={(e) => setForm({ ...form, occupation: e.target.value })} /></Field>
          <div className="sm:col-span-2"><LanguageTextField label="Address" multiline rows={2} value={form.address} onChange={(e) => setForm({ ...form, address: e.target.value })} /></div>
        </form>
      </Modal>

      <Modal
        open={Boolean(viewCustomer)}
        title={viewCustomer ? `${viewCustomer.fullName} (${viewCustomer.id})` : ''}
        subtitle={viewCustomer ? `${viewCustomer.code} · ${viewCustomer.phone} · ${viewCustomer.address}` : ''}
        maxWidth="max-w-3xl"
        onClose={() => setViewCustomer(null)}
      >
        {viewCustomer && (
          <div className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
              <div className="p-3 rounded-xl bg-slate-50 border border-slate-200">
                <div className="font-bold text-slate-600 uppercase text-[10.5px]">Co-Applicant</div>
                <div className="font-semibold text-slate-900 mt-1">{viewCustomer.coApplicant?.name || '—'}</div>
                <div className="text-slate-500">{viewCustomer.coApplicant?.relation} · {viewCustomer.coApplicant?.phone || '—'}</div>
              </div>
              <div className="p-3 rounded-xl bg-slate-50 border border-slate-200">
                <div className="font-bold text-slate-600 uppercase text-[10.5px]">Guarantor</div>
                <div className="font-semibold text-slate-900 mt-1">{viewCustomer.guarantor?.name || '—'}</div>
                <div className="text-slate-500">{viewCustomer.guarantor?.phone || '—'}</div>
              </div>
            </div>
            <div>
              <div className="text-xs font-bold text-slate-700 mb-2">KYC Document Checklist (Click to toggle)</div>
              <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
                {[['aadhaar', 'Aadhaar'], ['pan', 'PAN'], ['dl', 'DL'], ['rc', 'RC Book'], ['idProof', 'ID Proof']].map(([key, label]) => {
                  const ok = Boolean(viewCustomer.docs?.[key]);
                  return (
                    <button key={key} type="button" onClick={() => toggleDoc(viewCustomer, key)} className={`p-2.5 rounded-xl border text-left cursor-pointer ${ok ? 'bg-emerald-50 border-emerald-200 text-emerald-800' : 'bg-white border-slate-200 text-slate-600'}`}>
                      {ok ? <CheckCircle2 className="w-4 h-4 mb-1 text-emerald-600" /> : <Circle className="w-4 h-4 mb-1 text-slate-400" />}
                      <div className="text-[11px] font-semibold">{label}</div>
                    </button>
                  );
                })}
              </div>
            </div>
            <div>
              <div className="text-xs font-bold text-slate-700 mb-2">Linked Loan History</div>
              <div className="overflow-x-auto">
                <table className="w-full text-xs">
                  <thead><tr className="border-b border-slate-200 text-slate-500 text-left"><th className="py-1.5 pr-3">Loan ID / No</th><th className="py-1.5 pr-3">Type</th><th className="py-1.5 pr-3 text-right">Principal</th><th className="py-1.5 text-right">Status</th></tr></thead>
                  <tbody className="divide-y divide-slate-100">
                    {customerLoans(viewCustomer.id).map((l) => (
                      <tr key={l.id}><td className="py-2 pr-3 font-mono font-semibold">{l.id} · {l.loanNo}</td><td className="py-2 pr-3">{formatLabel(l.loanType)}</td><td className="py-2 pr-3 text-right font-mono">{formatINR(l.principalAmount)}</td><td className={`py-2 text-right ${statusTextClass(l.status)}`}>{formatLabel(l.status)}</td></tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )}
      </Modal>

      <ConfirmModal
        open={Boolean(deleteTarget)}
        title="Delete Customer"
        message={`Delete customer ${deleteTarget?.fullName} (${deleteTarget?.id})?`}
        onCancel={() => setDeleteTarget(null)}
        onConfirm={handleDelete}
      />
    </div>
  );
}

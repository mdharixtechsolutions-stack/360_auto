import React, { useMemo, useState } from 'react';
import { Plus, Eye, Pencil, Trash2, Search } from 'lucide-react';
import { PageHeader, SectionCard, Field, inputCls, primaryBtnCls, secondaryBtnCls, statusTextClass, formatLabel } from '../components/ui/Primitives.jsx';
import { Modal, ConfirmModal, ActionMenu } from '../components/ui/DataWidgets.jsx';
import { api } from '../services/api.js';
import { formatINR } from '../utils/financeEngine.js';
import { VEHICLE_TYPES, getPresetBrands, getPresetModels, getPresetVariants } from '../utils/vehiclePresets.js';
import LocationFields from '../components/LocationFields.jsx';
import { normalizeIndianMobile, validateIndianMobile } from '../../shared/indianValidation.js';
import { generateBranchCode } from '../../shared/branchCode.js';

const META = {
  'master-branches': { title: 'Branch Master', subtitle: 'Branches, codes, addresses, contact numbers & operational status', entity: 'Branch' },
  'master-locations': { title: 'Locations Master', subtitle: 'Hierarchy: State -> District -> City -> Taluk -> Place linked to Branch ID', entity: 'Location' },
  'master-vehicles': { title: 'Vehicle Master', subtitle: 'Preset Brand, Model & Variant lists by Type (2W, 3W, 4W, Commercial) plus custom entries', entity: 'Vehicle Model' },
  'master-agents': { title: 'Agent Master', subtitle: 'Field collection agent profiles, contacts, assigned beats, commission rules & status', entity: 'Agent' },
  'master-dealers': { title: 'Dealer Master', subtitle: 'Showroom/broker partners, contacts, commission structure & payout status', entity: 'Dealer' },
};

export default function MasterViews({ activeView, data, onRefresh, onToast, onRequireAuth }) {
  const [search, setSearch] = useState('');
  const [modalOpen, setModalOpen] = useState(false);
  const [viewItem, setViewItem] = useState(null);
  const [editingId, setEditingId] = useState(null);
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [form, setForm] = useState({});
  const [fieldErrors, setFieldErrors] = useState({});
  const [customVehicleMode, setCustomVehicleMode] = useState(false);

  const meta = META[activeView] || META['master-branches'];
  const branches = data.branches || [];
  const branchName = (id) => branches.find((b) => b.id === id)?.code || id || '—';

  const openCreate = () => {
    setEditingId(null);
    setCustomVehicleMode(false);
    setFieldErrors({});
    if (activeView === 'master-branches') {
      setForm({ name: '', code: generateBranchCode('', branches), address: '', phone: '', status: 'active' });
    } else if (activeView === 'master-locations') {
      setForm({ branchId: branches[0]?.id || 'BR-1', state: 'Tamil Nadu', district: '', city: '', taluk: '', place: '', area: '', status: 'active' });
    } else if (activeView === 'master-vehicles') {
      const defType = '2W';
      const brands = getPresetBrands(defType);
      const brand = brands[0] || '';
      const models = getPresetModels(defType, brand);
      const model = models[0] || '';
      const variants = getPresetVariants(defType, brand, model);
      setForm({ type: defType, brand, model, variant: variants[0] || '' });
    } else if (activeView === 'master-agents') {
      setForm({ branchId: branches[0]?.id || 'BR-1', fullName: '', phone: '', assignedLocations: [data.locations[0]?.id || 'LOC-1'], commissionPct: 1.5, status: 'active' });
    } else {
      setForm({ branchId: branches[0]?.id || 'BR-1', showroomName: '', contactPerson: '', phone: '', city: 'Chennai', commissionType: 'percentage', commissionValue: 2, payoutPaid: 0, payoutPending: 0, status: 'active' });
    }
    setModalOpen(true);
  };

  const openEdit = (item) => {
    setEditingId(item.id);
    setFieldErrors({});
    if (activeView === 'master-vehicles') {
      const brands = getPresetBrands(item.type || '2W');
      setCustomVehicleMode(!brands.includes(item.brand));
    }
    setForm({ ...item });
    setModalOpen(true);
  };

  const endpointBase = () => {
    if (activeView === 'master-branches') return '/master/branches';
    if (activeView === 'master-locations') return '/master/locations';
    if (activeView === 'master-vehicles') return '/master/vehicles';
    if (activeView === 'master-agents') return '/master/agents';
    return '/master/dealers';
  };

  const handleSave = async (e) => {
    e.preventDefault();
    if (activeView === 'master-agents' || activeView === 'master-dealers') {
      const error = validateIndianMobile(form.phone, { required: true });
      setFieldErrors(error ? { phone: error } : {});
      if (error) return;
    }
    try {
      const base = endpointBase();
      if (editingId) await api.put(`${base}/${editingId}`, form);
      else await api.post(base, form);
      onToast(`${meta.entity} ${editingId ? 'updated' : 'created'} successfully.`);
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
      await api.del(`${endpointBase()}/${deleteTarget.id}`);
      onToast(`${meta.entity} deleted.`);
      setDeleteTarget(null);
      onRefresh();
    } catch (err) {
      if (err.status === 401) onRequireAuth();
      else onToast(err.message, 'error');
    }
  };

  const rawList = activeView === 'master-branches' ? branches
    : activeView === 'master-locations' ? data.locations
      : activeView === 'master-vehicles' ? data.vehicleCatalog
        : activeView === 'master-agents' ? data.agents
          : data.dealers;

  const list = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return rawList;
    return rawList.filter((item) => Object.values(item).some((v) => String(v ?? '').toLowerCase().includes(q)));
  }, [rawList, search]);

  const makeActions = (item) => [
    { label: 'Full View', icon: Eye, onClick: () => setViewItem(item) },
    { label: 'Edit', icon: Pencil, onClick: () => openEdit(item) },
    { label: 'Delete', icon: Trash2, danger: true, onClick: () => setDeleteTarget(item) },
  ];

  // Vehicle Master preset cascade
  const vType = form.type || '2W';
  const presetBrands = getPresetBrands(vType);
  const presetModels = getPresetModels(vType, form.brand);
  const presetVariants = getPresetVariants(vType, form.brand, form.model);

  return (
    <div className="space-y-5">
      <PageHeader
        title={meta.title}
        subtitle={meta.subtitle}
        actions={
          <button type="button" onClick={openCreate} className={primaryBtnCls}>
            <Plus className="w-4 h-4" />
            Create New
          </button>
        }
      />

      <SectionCard
        title={`${meta.entity} List`}
        subtitle={`${list.length} record(s)`}
        right={
          <div className="relative w-56 sm:w-64">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              className={`${inputCls} pl-8 py-1.5 text-xs`}
              placeholder={`Search ${meta.entity.toLowerCase()}s...`}
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>
        }
      >
        <div className="overflow-x-auto">
          {activeView === 'master-branches' && (
            <table className="w-full text-xs">
              <thead>
                <tr className="border-b border-slate-200 text-slate-500 text-left">
                  <th className="py-2 pr-3 font-semibold">ID · Code</th>
                  <th className="py-2 pr-3 font-semibold">Branch Name</th>
                  <th className="py-2 pr-3 font-semibold">Address</th>
                  <th className="py-2 pr-3 font-semibold">Phone</th>
                  <th className="py-2 pr-3 font-semibold">Status</th>
                  <th className="py-2 font-semibold text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {list.map((b) => (
                  <tr key={b.id} className="hover:bg-slate-50/70">
                    <td className="py-2.5 pr-3 font-mono font-semibold text-slate-900 whitespace-nowrap">{b.id} · {b.code}</td>
                    <td className="py-2.5 pr-3 font-semibold text-slate-900">{b.name}</td>
                    <td className="py-2.5 pr-3 text-slate-600 max-w-xs truncate">{b.address}</td>
                    <td className="py-2.5 pr-3 font-mono text-slate-700 whitespace-nowrap">{b.phone}</td>
                    <td className={`py-2.5 pr-3 whitespace-nowrap ${statusTextClass(b.status)}`}>{formatLabel(b.status)}</td>
                    <td className="py-2.5 text-right"><ActionMenu items={makeActions(b)} /></td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}

          {activeView === 'master-locations' && (
            <table className="w-full text-xs">
              <thead>
                <tr className="border-b border-slate-200 text-slate-500 text-left">
                  <th className="py-2 pr-3 font-semibold">ID · Branch</th>
                  <th className="py-2 pr-3 font-semibold">State</th>
                  <th className="py-2 pr-3 font-semibold">District</th>
                  <th className="py-2 pr-3 font-semibold">City</th>
                  <th className="py-2 pr-3 font-semibold">Taluk</th>
                  <th className="py-2 pr-3 font-semibold">Place · Area</th>
                  <th className="py-2 pr-3 font-semibold">Status</th>
                  <th className="py-2 font-semibold text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {list.map((loc) => (
                  <tr key={loc.id} className="hover:bg-slate-50/70">
                    <td className="py-2.5 pr-3 font-mono text-slate-700 whitespace-nowrap">{loc.id} · {branchName(loc.branchId)}</td>
                    <td className="py-2.5 pr-3 text-slate-800 whitespace-nowrap">{loc.state || '—'}</td>
                    <td className="py-2.5 pr-3 font-semibold text-slate-900 whitespace-nowrap">{loc.district || '—'}</td>
                    <td className="py-2.5 pr-3 text-slate-800 whitespace-nowrap">{loc.city || '—'}</td>
                    <td className="py-2.5 pr-3 text-slate-700 whitespace-nowrap">{loc.taluk || '—'}</td>
                    <td className="py-2.5 pr-3 font-medium text-blue-700 whitespace-nowrap">{loc.place || '—'}{loc.area ? ` · ${loc.area}` : ''}</td>
                    <td className={`py-2.5 pr-3 whitespace-nowrap ${statusTextClass(loc.status || 'active')}`}>{formatLabel(loc.status || 'active')}</td>
                    <td className="py-2.5 text-right"><ActionMenu items={makeActions(loc)} /></td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}

          {activeView === 'master-vehicles' && (
            <table className="w-full text-xs">
              <thead>
                <tr className="border-b border-slate-200 text-slate-500 text-left">
                  <th className="py-2 pr-3 font-semibold">ID</th>
                  <th className="py-2 pr-3 font-semibold">Type</th>
                  <th className="py-2 pr-3 font-semibold">Brand</th>
                  <th className="py-2 pr-3 font-semibold">Model</th>
                  <th className="py-2 pr-3 font-semibold">Variant</th>
                  <th className="py-2 font-semibold text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {list.map((v) => (
                  <tr key={v.id} className="hover:bg-slate-50/70">
                    <td className="py-2.5 pr-3 font-mono text-slate-600 whitespace-nowrap">{v.id}</td>
                    <td className="py-2.5 pr-3 font-mono text-blue-700 font-semibold whitespace-nowrap">{v.type}</td>
                    <td className="py-2.5 pr-3 font-semibold text-slate-900">{v.brand}</td>
                    <td className="py-2.5 pr-3 font-medium text-slate-800">{v.model}</td>
                    <td className="py-2.5 pr-3 text-slate-600">{v.variant || '—'}</td>
                    <td className="py-2.5 text-right"><ActionMenu items={makeActions(v)} /></td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}

          {activeView === 'master-agents' && (
            <table className="w-full text-xs">
              <thead>
                <tr className="border-b border-slate-200 text-slate-500 text-left">
                  <th className="py-2 pr-3 font-semibold">ID · Code</th>
                  <th className="py-2 pr-3 font-semibold">Agent · Mobile</th>
                  <th className="py-2 pr-3 font-semibold">Branch</th>
                  <th className="py-2 pr-3 font-semibold text-right">Commission</th>
                  <th className="py-2 pr-3 font-semibold">Status</th>
                  <th className="py-2 font-semibold text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {list.map((a) => (
                  <tr key={a.id} className="hover:bg-slate-50/70">
                    <td className="py-2.5 pr-3 font-mono font-semibold text-slate-900 whitespace-nowrap">{a.id} · {a.code}</td>
                    <td className="py-2.5 pr-3"><div className="font-semibold text-slate-900">{a.fullName}</div><div className="text-[11px] text-slate-500">{a.phone}</div></td>
                    <td className="py-2.5 pr-3 font-mono text-slate-600">{branchName(a.branchId)}</td>
                    <td className="py-2.5 pr-3 text-right font-mono tabular-nums text-emerald-700 font-semibold">{a.commissionPct}%</td>
                    <td className={`py-2.5 pr-3 whitespace-nowrap ${statusTextClass(a.status || 'active')}`}>{formatLabel(a.status || 'active')}</td>
                    <td className="py-2.5 text-right"><ActionMenu items={makeActions(a)} /></td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}

          {activeView === 'master-dealers' && (
            <table className="w-full text-xs">
              <thead>
                <tr className="border-b border-slate-200 text-slate-500 text-left">
                  <th className="py-2 pr-3 font-semibold">ID · Showroom</th>
                  <th className="py-2 pr-3 font-semibold">Contact · City</th>
                  <th className="py-2 pr-3 font-semibold">Commission</th>
                  <th className="py-2 pr-3 font-semibold text-right">Paid</th>
                  <th className="py-2 pr-3 font-semibold text-right">Pending</th>
                  <th className="py-2 pr-3 font-semibold">Status</th>
                  <th className="py-2 font-semibold text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {list.map((d) => (
                  <tr key={d.id} className="hover:bg-slate-50/70">
                    <td className="py-2.5 pr-3"><div className="font-mono text-[11px] text-slate-500">{d.id} · {d.code}</div><div className="font-semibold text-slate-900">{d.showroomName}</div></td>
                    <td className="py-2.5 pr-3"><div className="text-slate-800">{d.contactPerson || '—'} · {d.phone}</div><div className="text-[11px] text-slate-500">{d.city}</div></td>
                    <td className="py-2.5 pr-3 font-mono text-blue-700 font-semibold">{d.commissionType === 'percentage' ? `${d.commissionValue}%` : `${formatINR(d.commissionValue)}/case`}</td>
                    <td className="py-2.5 pr-3 text-right font-mono tabular-nums text-emerald-700 font-semibold">{formatINR(d.payoutPaid)}</td>
                    <td className="py-2.5 pr-3 text-right font-mono tabular-nums text-amber-700 font-semibold">{formatINR(d.payoutPending)}</td>
                    <td className={`py-2.5 pr-3 whitespace-nowrap ${statusTextClass(d.status || 'active')}`}>{formatLabel(d.status || 'active')}</td>
                    <td className="py-2.5 text-right"><ActionMenu items={makeActions(d)} /></td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      </SectionCard>

      {/* Create / Edit Modal */}
      <Modal
        open={modalOpen}
        title={`${editingId ? 'Edit' : 'Create New'} ${meta.entity}`}
        maxWidth="max-w-xl"
        onClose={() => setModalOpen(false)}
        footer={
          <>
            <button type="button" onClick={() => setModalOpen(false)} className={secondaryBtnCls}>Cancel</button>
            <button type="submit" form="master-form" className={primaryBtnCls}>Save {meta.entity}</button>
          </>
        }
      >
        <form id="master-form" onSubmit={handleSave} className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          {activeView === 'master-branches' && (
            <>
              <Field label="Branch Code" required><input className={`${inputCls} bg-slate-50 text-slate-600`} value={form.code || ''} placeholder="Generated from branch name" readOnly required aria-describedby="branch-code-help" /><span id="branch-code-help" className="mt-1 block text-xs text-slate-500">Automatically generated from the branch name.</span></Field>
              <Field label="Branch Name" required><input className={inputCls} value={form.name || ''} onChange={(e) => { const name = e.target.value; setForm((current) => ({ ...current, name, code: generateBranchCode(name, branches, editingId) })); }} required /></Field>
              <Field label="Phone"><input className={inputCls} value={form.phone || ''} onChange={(e) => setForm({ ...form, phone: e.target.value })} /></Field>
              <Field label="Status">
                <select className={inputCls} value={form.status || 'active'} onChange={(e) => setForm({ ...form, status: e.target.value })}>
                  <option value="active">Active</option>
                  <option value="inactive">Inactive</option>
                </select>
              </Field>
              <div className="sm:col-span-2">
                <Field label="Address"><textarea rows={2} className={inputCls} value={form.address || ''} onChange={(e) => setForm({ ...form, address: e.target.value })} /></Field>
              </div>
            </>
          )}

          {activeView === 'master-locations' && (
            <>
              <Field label="Linked Branch">
                <select className={inputCls} value={form.branchId || ''} onChange={(e) => setForm({ ...form, branchId: e.target.value })}>
                  {branches.map((b) => <option key={b.id} value={b.id}>{b.code} — {b.name}</option>)}
                </select>
              </Field>
              <LocationFields value={form} locations={data.locations || []} onChange={(location) => setForm({ ...form, ...location })} includePlace={false} />
              <Field label="4. Taluk" required><input className={inputCls} value={form.taluk || ''} onChange={(e) => setForm({ ...form, taluk: e.target.value })} required /></Field>
              <Field label="5. Place" required><input list="location-place-options" className={inputCls} value={form.place || ''} onChange={(e) => setForm({ ...form, place: e.target.value })} required /><datalist id="location-place-options">{[...new Set((data.locations || []).map((location) => location.place).filter(Boolean))].map((place) => <option key={place} value={place} />)}</datalist></Field>
              <Field label="Area"><input list="location-area-options" className={inputCls} value={form.area || ''} onChange={(e) => setForm({ ...form, area: e.target.value })} /><datalist id="location-area-options">{[...new Set((data.locations || []).map((location) => location.area).filter(Boolean))].map((area) => <option key={area} value={area} />)}</datalist></Field>
              <Field label="Status">
                <select className={inputCls} value={form.status || 'active'} onChange={(e) => setForm({ ...form, status: e.target.value })}>
                  <option value="active">Active</option>
                  <option value="inactive">Inactive</option>
                </select>
              </Field>
            </>
          )}

          {activeView === 'master-vehicles' && (
            <>
              <Field label="Vehicle Type">
                <select
                  className={inputCls}
                  value={vType}
                  onChange={(e) => {
                    const t = e.target.value;
                    if (customVehicleMode) {
                      setForm({ ...form, type: t });
                    } else {
                      const bList = getPresetBrands(t);
                      const b = bList[0] || '';
                      const mList = getPresetModels(t, b);
                      const m = mList[0] || '';
                      const vList = getPresetVariants(t, b, m);
                      setForm({ ...form, type: t, brand: b, model: m, variant: vList[0] || '' });
                    }
                  }}
                >
                  {VEHICLE_TYPES.map((t) => <option key={t} value={t}>{t}</option>)}
                </select>
              </Field>
              <div className="flex items-end">
                <button
                  type="button"
                  onClick={() => setCustomVehicleMode((prev) => !prev)}
                  className={`${secondaryBtnCls} w-full justify-center`}
                >
                  {customVehicleMode ? 'Use Preset Catalog' : '+ Add Custom Entry'}
                </button>
              </div>
              {customVehicleMode ? (
                <>
                  <Field label="Brand (Custom)" required><input className={inputCls} value={form.brand || ''} onChange={(e) => setForm({ ...form, brand: e.target.value })} placeholder="Enter custom brand" required /></Field>
                  <Field label="Model (Custom)" required><input className={inputCls} value={form.model || ''} onChange={(e) => setForm({ ...form, model: e.target.value })} placeholder="Enter custom model" required /></Field>
                  <div className="sm:col-span-2">
                    <Field label="Variant (Custom)"><input className={inputCls} value={form.variant || ''} onChange={(e) => setForm({ ...form, variant: e.target.value })} placeholder="Enter variant (e.g. ZX+ AT)" /></Field>
                  </div>
                </>
              ) : (
                <>
                  <Field label="Preset Brand" required>
                    <select
                      className={inputCls}
                      value={form.brand || ''}
                      onChange={(e) => {
                        const b = e.target.value;
                        const mList = getPresetModels(vType, b);
                        const m = mList[0] || '';
                        const vList = getPresetVariants(vType, b, m);
                        setForm({ ...form, brand: b, model: m, variant: vList[0] || '' });
                      }}
                    >
                      {presetBrands.map((b) => <option key={b} value={b}>{b}</option>)}
                    </select>
                  </Field>
                  <Field label="Preset Model" required>
                    <select
                      className={inputCls}
                      value={form.model || ''}
                      onChange={(e) => {
                        const m = e.target.value;
                        const vList = getPresetVariants(vType, form.brand, m);
                        setForm({ ...form, model: m, variant: vList[0] || '' });
                      }}
                    >
                      {presetModels.map((m) => <option key={m} value={m}>{m}</option>)}
                    </select>
                  </Field>
                  <div className="sm:col-span-2">
                    <Field label="Preset Variant">
                      <select className={inputCls} value={form.variant || ''} onChange={(e) => setForm({ ...form, variant: e.target.value })}>
                        {presetVariants.map((v) => <option key={v} value={v}>{v}</option>)}
                      </select>
                    </Field>
                  </div>
                </>
              )}
            </>
          )}

          {activeView === 'master-agents' && (
            <>
              <Field label="Branch">
                <select className={inputCls} value={form.branchId || ''} onChange={(e) => setForm({ ...form, branchId: e.target.value })}>
                  {branches.map((b) => <option key={b.id} value={b.id}>{b.code} — {b.name}</option>)}
                </select>
              </Field>
              <Field label="Agent Name" required><input className={inputCls} value={form.fullName || ''} onChange={(e) => setForm({ ...form, fullName: e.target.value })} required /></Field>
              <Field label="Mobile" required error={fieldErrors.phone}><input className={inputCls} inputMode="numeric" maxLength={10} value={form.phone || ''} onChange={(e) => setForm({ ...form, phone: normalizeIndianMobile(e.target.value) })} required /></Field>
              <Field label="Commission %"><input type="number" step="0.1" className={inputCls} value={form.commissionPct || 0} onChange={(e) => setForm({ ...form, commissionPct: e.target.value })} /></Field>
              <div className="sm:col-span-2">
                <Field label="Status">
                  <select className={inputCls} value={form.status || 'active'} onChange={(e) => setForm({ ...form, status: e.target.value })}>
                    <option value="active">Active</option>
                    <option value="inactive">Inactive</option>
                  </select>
                </Field>
              </div>
            </>
          )}

          {activeView === 'master-dealers' && (
            <>
              <Field label="Branch">
                <select className={inputCls} value={form.branchId || ''} onChange={(e) => setForm({ ...form, branchId: e.target.value })}>
                  {branches.map((b) => <option key={b.id} value={b.id}>{b.code} — {b.name}</option>)}
                </select>
              </Field>
              <Field label="Showroom Name" required><input className={inputCls} value={form.showroomName || ''} onChange={(e) => setForm({ ...form, showroomName: e.target.value })} required /></Field>
              <Field label="Contact Person"><input className={inputCls} value={form.contactPerson || ''} onChange={(e) => setForm({ ...form, contactPerson: e.target.value })} /></Field>
              <Field label="Mobile" required error={fieldErrors.phone}><input className={inputCls} inputMode="numeric" maxLength={10} value={form.phone || ''} onChange={(e) => setForm({ ...form, phone: normalizeIndianMobile(e.target.value) })} required /></Field>
              <Field label="City"><input className={inputCls} value={form.city || ''} onChange={(e) => setForm({ ...form, city: e.target.value })} /></Field>
              <Field label="Commission Type">
                <select className={inputCls} value={form.commissionType || 'percentage'} onChange={(e) => setForm({ ...form, commissionType: e.target.value })}>
                  <option value="percentage">% of Loan</option>
                  <option value="flat_per_case">Flat / Case</option>
                </select>
              </Field>
              <Field label="Commission Value"><input type="number" step="0.1" className={inputCls} value={form.commissionValue || 0} onChange={(e) => setForm({ ...form, commissionValue: e.target.value })} /></Field>
              <Field label="Status">
                <select className={inputCls} value={form.status || 'active'} onChange={(e) => setForm({ ...form, status: e.target.value })}>
                  <option value="active">Active</option>
                  <option value="inactive">Inactive</option>
                </select>
              </Field>
            </>
          )}
        </form>
      </Modal>

      <Modal open={Boolean(viewItem)} title={`${meta.entity} Details`} maxWidth="max-w-lg" onClose={() => setViewItem(null)}>
        {viewItem && (
          <div className="grid grid-cols-2 gap-y-2 gap-x-4 text-xs">
            {Object.entries(viewItem).map(([k, v]) => (
              <React.Fragment key={k}>
                <div className="text-slate-500 font-semibold">{formatLabel(k)}</div>
                <div className="font-mono text-slate-900 break-words">{Array.isArray(v) ? v.join(', ') : String(v ?? '—')}</div>
              </React.Fragment>
            ))}
          </div>
        )}
      </Modal>

      <ConfirmModal
        open={Boolean(deleteTarget)}
        title={`Delete ${meta.entity}`}
        message={`Are you sure you want to remove ${deleteTarget?.name || deleteTarget?.showroomName || deleteTarget?.fullName || deleteTarget?.place || deleteTarget?.model || deleteTarget?.id}?`}
        onCancel={() => setDeleteTarget(null)}
        onConfirm={handleDelete}
      />
    </div>
  );
}

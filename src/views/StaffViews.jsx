import React, { useMemo, useState } from 'react';
import CompanyPrintBranding from '../components/CompanyPrintBranding.jsx';
import {
  Plus,
  Eye,
  Pencil,
  Trash2,
  Lock,
  Unlock,
  Printer,
  CheckCircle2,
  Users,
  CalendarCheck,
  ReceiptIndianRupee,
  ShieldCheck,
} from 'lucide-react';
import {
  PageHeader,
  SectionCard,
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
import { formatINR, formatINRExact } from '../utils/financeEngine.js';

const MODULES = ['dashboard', 'master', 'billing', 'customer', 'loans', 'pending', 'reports', 'accounts', 'staff', 'settings'];
const ACTIONS = ['view', 'create', 'edit', 'delete', 'approve'];

const ROLE_OPTIONS = [
  { slug: 'superadmin', label: 'Superadmin' },
  { slug: 'manager', label: 'Manager' },
  { slug: 'office_staff', label: 'Office Staff' },
  { slug: 'collection_staff', label: 'Collection Staff' },
  { slug: 'cashier', label: 'Cashier' },
];

const VIEW_META = {
  'staff-details': { title: 'Staff Details', subtitle: 'Manage employees, Branch ID links, login credentials, hours, and inline module permissions' },
  'staff-attendance': { title: 'Staff Attendance', subtitle: 'Daily check-in/out log, present/absent/leave tracking across branches' },
  'staff-salary': { title: 'Salary Slip', subtitle: 'Generate monthly payroll slips, mark payouts (auto-posts expense voucher), and print payslips' },
};

function buildDefaultPerms(roles, roleSlug) {
  const role = (roles || []).find((r) => r.slug === roleSlug);
  const src = role?.permissions || {};
  const out = {};
  MODULES.forEach((m) => {
    out[m] = {};
    ACTIONS.forEach((a) => {
      out[m][a] = Boolean(src[m]?.[a] ?? (roleSlug === 'superadmin'));
    });
  });
  return out;
}

export default function StaffViews({ activeView = 'staff-details', data, onRefresh, onToast, onRequireAuth }) {
  const [search, setSearch] = useState('');
  const [roleFilter, setRoleFilter] = useState('all');
  const [attDateFilter, setAttDateFilter] = useState('');

  // Staff modal
  const [staffModalOpen, setStaffModalOpen] = useState(false);
  const [editingStaff, setEditingStaff] = useState(null);
  const [staffForm, setStaffForm] = useState({
    fullName: '', username: '', password: '', email: '', phone: '', branchId: data.branches?.[0]?.id || 'BR-1',
    roleSlug: 'office_staff', basicSalary: 25000, allowance: 4000,
    loginWindowStart: '09:00', loginWindowEnd: '19:30', lastLocation: 'Chennai HO',
    customPermissions: buildDefaultPerms(data.roles, 'office_staff'),
  });
  const [viewStaff, setViewStaff] = useState(null);
  const [deleteTarget, setDeleteTarget] = useState(null);

  // Attendance modal
  const [attModalOpen, setAttModalOpen] = useState(false);
  const [attForm, setAttForm] = useState({
    date: new Date().toISOString().slice(0, 10),
    staffId: data.users?.[0]?.id || '',
    status: 'present',
    checkIn: '09:00',
    checkOut: '18:30',
    notes: '',
  });

  // Salary slip modal
  const [salaryModalOpen, setSalaryModalOpen] = useState(false);
  const [salaryForm, setSalaryForm] = useState({
    staffId: data.users?.[0]?.id || '',
    month: new Date().toISOString().slice(0, 7),
    basicPay: data.users?.[0]?.basicSalary || 25000,
    allowance: data.users?.[0]?.allowance || 4000,
    commission: 0,
    deductions: 0,
  });
  const [printSlip, setPrintSlip] = useState(null);

  const meta = VIEW_META[activeView] || VIEW_META['staff-details'];
  const users = data.users || [];
  const branches = data.branches || [];
  const attendance = data.attendance || [];
  const salarySlips = data.salarySlips || [];

  const branchName = (id) => branches.find((b) => b.id === id)?.name || id || '—';
  const userById = (id) => users.find((u) => u.id === id);

  const filteredUsers = useMemo(() => {
    const q = search.trim().toLowerCase();
    return users.filter((u) => {
      if (roleFilter !== 'all' && u.roleSlug !== roleFilter) return false;
      if (!q) return true;
      return `${u.id} ${u.employeeCode} ${u.fullName} ${u.email} ${u.phone} ${u.roleSlug}`.toLowerCase().includes(q);
    });
  }, [users, roleFilter, search]);

  const filteredAttendance = useMemo(() => {
    const q = search.trim().toLowerCase();
    return attendance.filter((a) => {
      if (attDateFilter && a.date !== attDateFilter) return false;
      if (!q) return true;
      const u = userById(a.staffId);
      return `${a.date} ${a.status} ${a.notes} ${u?.fullName || ''} ${u?.employeeCode || ''}`.toLowerCase().includes(q);
    });
  }, [attendance, attDateFilter, search, users]);

  const filteredSlips = useMemo(() => {
    const q = search.trim().toLowerCase();
    return salarySlips.filter((s) => {
      if (!q) return true;
      const u = userById(s.staffId);
      return `${s.slipNo} ${s.month} ${s.status} ${u?.fullName || ''} ${u?.employeeCode || ''}`.toLowerCase().includes(q);
    });
  }, [salarySlips, search, users]);

  // Handlers - Staff CRUD
  const openCreateStaff = () => {
    setEditingStaff(null);
    setStaffForm({
      fullName: '', username: '', password: '', email: '', phone: '', branchId: branches[0]?.id || 'BR-1',
      roleSlug: 'office_staff', basicSalary: 25000, allowance: 4000,
      loginWindowStart: '09:00', loginWindowEnd: '19:30', lastLocation: branches[0]?.name || 'Chennai HO',
      customPermissions: buildDefaultPerms(data.roles, 'office_staff'),
    });
    setStaffModalOpen(true);
  };

  const openEditStaff = (u) => {
    setEditingStaff(u);
    const merged = buildDefaultPerms(data.roles, u.roleSlug || 'office_staff');
    if (u.customPermissions && typeof u.customPermissions === 'object') {
      MODULES.forEach((m) => {
        if (u.customPermissions[m]) {
          merged[m] = { ...merged[m], ...u.customPermissions[m] };
        }
      });
    }
    merged.accountingBooks = {
      unaccounted: u.customPermissions?.accountingBooks?.unaccounted === true,
    };
    setStaffForm({
      fullName: u.fullName || '',
      username: u.username || (u.email || '').split('@')[0] || '',
      password: '',
      email: u.email || '',
      phone: u.phone || '',
      branchId: u.branchId || 'BR-1',
      roleSlug: u.roleSlug || 'office_staff',
      basicSalary: u.basicSalary || 0,
      allowance: u.allowance || 0,
      loginWindowStart: u.loginWindowStart || '09:00',
      loginWindowEnd: u.loginWindowEnd || '19:30',
      lastLocation: u.lastLocation || '',
      customPermissions: merged,
    });
    setStaffModalOpen(true);
  };

  const toggleStaffPerm = (mod, act) => {
    setStaffForm((prev) => ({
      ...prev,
      customPermissions: {
        ...prev.customPermissions,
        [mod]: { ...(prev.customPermissions?.[mod] || {}), [act]: !prev.customPermissions?.[mod]?.[act] },
      },
    }));
  };

  const toggleUnaccountedBook = () => {
    setStaffForm((prev) => ({
      ...prev,
      customPermissions: {
        ...prev.customPermissions,
        accountingBooks: {
          ...(prev.customPermissions?.accountingBooks || {}),
          unaccounted: !prev.customPermissions?.accountingBooks?.unaccounted,
        },
      },
    }));
  };

  const handleSaveStaff = async (e) => {
    e.preventDefault();
    if (staffForm.password && staffForm.password.length < 6) {
      return onToast('Password must be at least 6 characters.', 'error');
    }
    try {
      const payload = { ...staffForm };
      if (!payload.password) delete payload.password;
      if (editingStaff) {
        await api.put(`/staff/${editingStaff.id}`, payload);
        onToast(`Updated staff ${staffForm.fullName} & permissions.`);
      } else {
        await api.post('/staff', payload);
        onToast(`Added staff ${staffForm.fullName} with inline permissions.`);
      }
      setStaffModalOpen(false);
      onRefresh();
    } catch (err) {
      if (err.status === 401) onRequireAuth();
      else onToast(err.message, 'error');
    }
  };

  const handleDeleteStaff = async () => {
    if (!deleteTarget) return;
    try {
      await api.del(`/staff/${deleteTarget.id}`);
      onToast(`Removed staff ${deleteTarget.fullName}.`);
      setDeleteTarget(null);
      onRefresh();
    } catch (err) {
      if (err.status === 401) onRequireAuth();
      else onToast(err.message, 'error');
    }
  };

  const toggleLock = async (user) => {
    try {
      await api.patch(`/staff/${user.id}/lock`, { isLocked: !user.isLocked });
      onToast(`${user.fullName} ${user.isLocked ? 'unlocked' : 'locked'}.`);
      onRefresh();
    } catch (err) {
      if (err.status === 401) onRequireAuth();
      else onToast(err.message, 'error');
    }
  };

  // Handlers - Attendance
  const handleSaveAttendance = async (e) => {
    e.preventDefault();
    try {
      await api.post('/staff/attendance', attForm);
      onToast('Attendance recorded.');
      setAttModalOpen(false);
      onRefresh();
    } catch (err) {
      if (err.status === 401) onRequireAuth();
      else onToast(err.message, 'error');
    }
  };

  // Handlers - Salary
  const handleSelectSalaryStaff = (staffId) => {
    const u = userById(staffId);
    setSalaryForm((prev) => ({
      ...prev,
      staffId,
      basicPay: u?.basicSalary || 0,
      allowance: u?.allowance || 0,
    }));
  };

  const handleSaveSalary = async (e) => {
    e.preventDefault();
    try {
      await api.post('/staff/salary-slips', {
        ...salaryForm,
        basicPay: Number(salaryForm.basicPay) || 0,
        allowance: Number(salaryForm.allowance) || 0,
        commission: Number(salaryForm.commission) || 0,
        deductions: Number(salaryForm.deductions) || 0,
      });
      onToast('Salary slip generated.');
      setSalaryModalOpen(false);
      onRefresh();
    } catch (err) {
      if (err.status === 401) onRequireAuth();
      else onToast(err.message, 'error');
    }
  };

  const handlePaySlip = async (slip) => {
    try {
      await api.patch(`/staff/salary-slips/${slip.id}/pay`, {});
      onToast(`Salary slip ${slip.slipNo} marked Paid & posted to Accounts.`);
      onRefresh();
    } catch (err) {
      if (err.status === 401) onRequireAuth();
      else onToast(err.message, 'error');
    }
  };

  const renderTopAction = () => {
    if (activeView === 'staff-details') {
      return (
        <button type="button" onClick={openCreateStaff} className={primaryBtnCls}>
          <Plus className="w-4 h-4" /> Create New
        </button>
      );
    }
    if (activeView === 'staff-attendance') {
      return (
        <button type="button" onClick={() => setAttModalOpen(true)} className={primaryBtnCls}>
          <Plus className="w-4 h-4" /> Create New
        </button>
      );
    }
    if (activeView === 'staff-salary') {
      return (
        <button type="button" onClick={() => setSalaryModalOpen(true)} className={primaryBtnCls}>
          <Plus className="w-4 h-4" /> Create New
        </button>
      );
    }
    return null;
  };

  const attPresent = attendance.filter((a) => a.status === 'present').length;
  const attLate = attendance.filter((a) => a.status === 'late' || a.status === 'half_day').length;
  const attAbsent = attendance.filter((a) => a.status === 'absent' || a.status === 'leave').length;

  return (
    <div className="space-y-5">
      <CompanyPrintBranding company={data.company} />
      <PageHeader title={meta.title} subtitle={meta.subtitle} actions={renderTopAction()} />

      {/* 1. STAFF DETAILS */}
      {activeView === 'staff-details' && (
        <SectionCard
          title="Staff Directory"
          subtitle={`${filteredUsers.length} employees across ${branches.length} branches`}
          right={
            <div className="flex flex-wrap items-center gap-2">
              <div className="w-44">
                <input
                  type="text"
                  className={`${inputCls} py-1.5`}
                  placeholder="Search staff..."
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                />
              </div>
              <div className="w-40">
                <select className={`${inputCls} py-1.5`} value={roleFilter} onChange={(e) => setRoleFilter(e.target.value)}>
                  <option value="all">All Roles</option>
                  {ROLE_OPTIONS.map((r) => <option key={r.slug} value={r.slug}>{r.label}</option>)}
                </select>
              </div>
            </div>
          }
        >
          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead>
                <tr className="border-b border-slate-200 text-slate-500 text-left">
                  <th className="py-2.5 pr-3 font-semibold whitespace-nowrap">Code / ID</th>
                  <th className="py-2.5 pr-3 font-semibold">Employee</th>
                  <th className="py-2.5 pr-3 font-semibold whitespace-nowrap">Branch</th>
                  <th className="py-2.5 pr-3 font-semibold whitespace-nowrap">Role</th>
                  <th className="py-2.5 pr-3 font-semibold whitespace-nowrap">Login Hours</th>
                  <th className="py-2.5 pr-3 font-semibold text-right whitespace-nowrap">Base Pay</th>
                  <th className="py-2.5 pr-3 font-semibold whitespace-nowrap">Status</th>
                  <th className="py-2.5 font-semibold text-right whitespace-nowrap">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredUsers.map((u) => (
                  <tr key={u.id} className="hover:bg-slate-50/70">
                    <td className="py-2.5 pr-3 font-mono whitespace-nowrap">
                      <div className="font-bold text-slate-900">{u.employeeCode}</div>
                      <div className="text-[10.5px] text-slate-400">{u.id}</div>
                    </td>
                    <td className="py-2.5 pr-3">
                      <div className="font-semibold text-slate-900">{u.fullName}</div>
                      <div className="text-[11px] text-slate-500">{u.email} · {u.phone}</div>
                    </td>
                    <td className="py-2.5 pr-3 text-slate-600 whitespace-nowrap">{branchName(u.branchId)}</td>
                    <td className="py-2.5 pr-3 font-semibold text-blue-700 whitespace-nowrap">{formatLabel(u.roleSlug)}</td>
                    <td className="py-2.5 pr-3 font-mono text-slate-600 whitespace-nowrap">{u.loginWindowStart} – {u.loginWindowEnd}</td>
                    <td className="py-2.5 pr-3 text-right font-mono tabular-nums font-semibold text-slate-900 whitespace-nowrap">{formatINR((u.basicSalary || 0) + (u.allowance || 0))}</td>
                    <td className={`py-2.5 pr-3 whitespace-nowrap ${statusTextClass(u.isLocked ? 'locked' : 'active')}`}>{u.isLocked ? 'Locked' : 'Active'}</td>
                    <td className="py-2.5 text-right whitespace-nowrap">
                      <ActionMenu
                        items={[
                          { label: 'Full View', icon: Eye, onClick: () => setViewStaff(u) },
                          { label: 'Edit', icon: Pencil, onClick: () => openEditStaff(u) },
                          u.roleSlug !== 'superadmin' && {
                            label: u.isLocked ? 'Unlock Account' : 'Lock Account',
                            icon: u.isLocked ? Unlock : Lock,
                            onClick: () => toggleLock(u),
                          },
                          u.roleSlug !== 'superadmin' && { label: 'Delete', icon: Trash2, danger: true, onClick: () => setDeleteTarget(u) },
                        ]}
                      />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </SectionCard>
      )}

      {/* 3. ATTENDANCE */}
      {activeView === 'staff-attendance' && (
        <>
          <div className="grid grid-cols-3 gap-3">
            <div className="p-4 rounded-2xl bg-emerald-50 border border-emerald-200">
              <div className="text-[11px] font-semibold text-emerald-700">Present Entries</div>
              <div className="text-xl font-extrabold font-mono text-emerald-950 mt-0.5">{attPresent}</div>
            </div>
            <div className="p-4 rounded-2xl bg-amber-50 border border-amber-200">
              <div className="text-[11px] font-semibold text-amber-700">Late / Half-Day</div>
              <div className="text-xl font-extrabold font-mono text-amber-950 mt-0.5">{attLate}</div>
            </div>
            <div className="p-4 rounded-2xl bg-rose-50 border border-rose-200">
              <div className="text-[11px] font-semibold text-rose-700">Absent / Leave</div>
              <div className="text-xl font-extrabold font-mono text-rose-950 mt-0.5">{attAbsent}</div>
            </div>
          </div>

          <SectionCard
            title="Attendance Register"
            subtitle={`${filteredAttendance.length} log entries`}
            right={
              <div className="flex flex-wrap items-center gap-2">
                <div className="w-44">
                  <input
                    type="text"
                    className={`${inputCls} py-1.5`}
                    placeholder="Search staff..."
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                  />
                </div>
                <div className="w-40">
                  <input
                    type="date"
                    className={`${inputCls} py-1.5`}
                    value={attDateFilter}
                    onChange={(e) => setAttDateFilter(e.target.value)}
                  />
                </div>
              </div>
            }
          >
            <div className="overflow-x-auto">
              <table className="w-full text-xs">
                <thead>
                  <tr className="border-b border-slate-200 text-slate-500 text-left">
                    <th className="py-2.5 pr-3 font-semibold whitespace-nowrap">Date</th>
                    <th className="py-2.5 pr-3 font-semibold">Employee</th>
                    <th className="py-2.5 pr-3 font-semibold whitespace-nowrap">Branch</th>
                    <th className="py-2.5 pr-3 font-semibold whitespace-nowrap">Check In</th>
                    <th className="py-2.5 pr-3 font-semibold whitespace-nowrap">Check Out</th>
                    <th className="py-2.5 pr-3 font-semibold whitespace-nowrap">Status</th>
                    <th className="py-2.5 font-semibold">Notes</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filteredAttendance.map((a) => {
                    const u = userById(a.staffId);
                    return (
                      <tr key={a.id} className="hover:bg-slate-50/70">
                        <td className="py-2.5 pr-3 font-mono font-semibold text-slate-900 whitespace-nowrap">{a.date}</td>
                        <td className="py-2.5 pr-3">
                          <div className="font-semibold text-slate-900">{u?.fullName || a.staffId}</div>
                          <div className="text-[11px] text-slate-500">{u?.employeeCode || ''} · {formatLabel(u?.roleSlug || '')}</div>
                        </td>
                        <td className="py-2.5 pr-3 text-slate-600 whitespace-nowrap">{branchName(a.branchId)}</td>
                        <td className="py-2.5 pr-3 font-mono text-slate-700 whitespace-nowrap">{a.checkIn || '—'}</td>
                        <td className="py-2.5 pr-3 font-mono text-slate-700 whitespace-nowrap">{a.checkOut || '—'}</td>
                        <td className={`py-2.5 pr-3 whitespace-nowrap font-semibold ${a.status === 'present' ? 'text-emerald-700' : a.status === 'absent' ? 'text-rose-700' : 'text-amber-700'}`}>
                          {formatLabel(a.status)}
                        </td>
                        <td className="py-2.5 text-slate-500">{a.notes || '—'}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </SectionCard>
        </>
      )}

      {/* 4. SALARY SLIPS */}
      {activeView === 'staff-salary' && (
        <SectionCard
          title="Payroll & Salary Slips"
          subtitle={`${filteredSlips.length} slip(s)`}
          right={
            <div className="w-52">
              <input
                type="text"
                className={`${inputCls} py-1.5`}
                placeholder="Search slip or staff..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
              />
            </div>
          }
        >
          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead>
                <tr className="border-b border-slate-200 text-slate-500 text-left">
                  <th className="py-2.5 pr-3 font-semibold whitespace-nowrap">Slip No</th>
                  <th className="py-2.5 pr-3 font-semibold">Employee</th>
                  <th className="py-2.5 pr-3 font-semibold whitespace-nowrap">Month</th>
                  <th className="py-2.5 pr-3 font-semibold text-right whitespace-nowrap">Basic</th>
                  <th className="py-2.5 pr-3 font-semibold text-right whitespace-nowrap">Allowance + Comm</th>
                  <th className="py-2.5 pr-3 font-semibold text-right whitespace-nowrap">Deductions</th>
                  <th className="py-2.5 pr-3 font-semibold text-right whitespace-nowrap">Net Pay</th>
                  <th className="py-2.5 pr-3 font-semibold whitespace-nowrap">Status</th>
                  <th className="py-2.5 font-semibold text-right whitespace-nowrap">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredSlips.map((s) => {
                  const u = userById(s.staffId);
                  return (
                    <tr key={s.id} className="hover:bg-slate-50/70">
                      <td className="py-2.5 pr-3 font-mono font-semibold text-slate-900 whitespace-nowrap">{s.slipNo}</td>
                      <td className="py-2.5 pr-3">
                        <div className="font-semibold text-slate-900">{u?.fullName || s.staffId}</div>
                        <div className="text-[11px] text-slate-500">{u?.employeeCode || ''} · {branchName(s.branchId)}</div>
                      </td>
                      <td className="py-2.5 pr-3 font-mono text-slate-700 whitespace-nowrap">{s.month}</td>
                      <td className="py-2.5 pr-3 text-right font-mono tabular-nums">{formatINR(s.basicPay)}</td>
                      <td className="py-2.5 pr-3 text-right font-mono tabular-nums text-emerald-700">{formatINR((s.allowance || 0) + (s.commission || 0))}</td>
                      <td className="py-2.5 pr-3 text-right font-mono tabular-nums text-rose-700">{formatINR(s.deductions)}</td>
                      <td className="py-2.5 pr-3 text-right font-mono tabular-nums font-bold text-slate-900">{formatINRExact(s.netPay)}</td>
                      <td className={`py-2.5 pr-3 whitespace-nowrap ${statusTextClass(s.status)}`}>{formatLabel(s.status)}</td>
                      <td className="py-2.5 text-right whitespace-nowrap">
                        <ActionMenu
                          items={[
                            { label: 'View / Print Slip', icon: Printer, onClick: () => setPrintSlip(s) },
                            s.status !== 'paid' && { label: 'Mark Paid (Post Voucher)', icon: CheckCircle2, onClick: () => handlePaySlip(s) },
                          ]}
                        />
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </SectionCard>
      )}

      {/* CREATE / EDIT STAFF MODAL (with Username, Password & Inline Permissions Grid) */}
      <Modal
        open={staffModalOpen}
        title={editingStaff ? `Edit Staff · ${editingStaff.employeeCode}` : 'Create New Staff Member'}
        subtitle="Set login credentials, active time window, and per-user module permissions"
        maxWidth="max-w-3xl"
        onClose={() => setStaffModalOpen(false)}
      >
        <form onSubmit={handleSaveStaff} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            <Field label="Full Name" required>
              <input className={inputCls} required value={staffForm.fullName} onChange={(e) => setStaffForm({ ...staffForm, fullName: e.target.value })} />
            </Field>
            <Field label="Username" required>
              <input className={inputCls} required placeholder="e.g. karthik.col" value={staffForm.username} onChange={(e) => setStaffForm({ ...staffForm, username: e.target.value })} />
            </Field>
            <Field label={editingStaff ? 'New Password (optional)' : 'Password (min 6 chars)'} required={!editingStaff}>
              <input type="password" className={inputCls} placeholder={editingStaff ? 'Leave blank to keep' : '••••••'} required={!editingStaff} value={staffForm.password} onChange={(e) => setStaffForm({ ...staffForm, password: e.target.value })} />
            </Field>
            <Field label="Email" required>
              <input type="email" className={inputCls} required value={staffForm.email} onChange={(e) => setStaffForm({ ...staffForm, email: e.target.value })} />
            </Field>
            <Field label="Mobile">
              <input className={inputCls} value={staffForm.phone} onChange={(e) => setStaffForm({ ...staffForm, phone: e.target.value })} />
            </Field>
            <Field label="Role (Loads Defaults)" required>
              <select
                className={inputCls}
                value={staffForm.roleSlug}
                onChange={(e) => {
                  const nextRole = e.target.value;
                  setStaffForm({
                    ...staffForm,
                    roleSlug: nextRole,
                    customPermissions: buildDefaultPerms(data.roles, nextRole),
                  });
                }}
              >
                {ROLE_OPTIONS.map((r) => <option key={r.slug} value={r.slug}>{r.label}</option>)}
              </select>
            </Field>
            <Field label="Branch ID" required>
              <select className={inputCls} value={staffForm.branchId} onChange={(e) => setStaffForm({ ...staffForm, branchId: e.target.value })}>
                {branches.map((b) => <option key={b.id} value={b.id}>{b.code} — {b.name}</option>)}
              </select>
            </Field>
            <Field label="Login Window Start">
              <input type="time" className={inputCls} value={staffForm.loginWindowStart} onChange={(e) => setStaffForm({ ...staffForm, loginWindowStart: e.target.value })} />
            </Field>
            <Field label="Login Window End">
              <input type="time" className={inputCls} value={staffForm.loginWindowEnd} onChange={(e) => setStaffForm({ ...staffForm, loginWindowEnd: e.target.value })} />
            </Field>
            <Field label="Basic Salary (₹)">
              <input type="number" className={inputCls} value={staffForm.basicSalary} onChange={(e) => setStaffForm({ ...staffForm, basicSalary: Number(e.target.value) })} />
            </Field>
            <Field label="Allowance (₹)">
              <input type="number" className={inputCls} value={staffForm.allowance} onChange={(e) => setStaffForm({ ...staffForm, allowance: Number(e.target.value) })} />
            </Field>
            <Field label="Work Location">
              <input className={inputCls} value={staffForm.lastLocation} onChange={(e) => setStaffForm({ ...staffForm, lastLocation: e.target.value })} />
            </Field>
          </div>

          {/* Inline Module Permissions Grid */}
          <div className="border border-slate-200 rounded-2xl p-3 bg-slate-50/70 space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-1.5 text-xs font-bold text-slate-800">
                <ShieldCheck className="w-4 h-4 text-blue-600" />
                Inline Module Permissions (Custom Override)
              </div>
              <button
                type="button"
                onClick={() => setStaffForm((p) => ({ ...p, customPermissions: buildDefaultPerms(data.roles, p.roleSlug) }))}
                className="text-[11px] font-semibold text-blue-700 hover:underline cursor-pointer"
              >
                Reset to {formatLabel(staffForm.roleSlug)} defaults
              </button>
            </div>
            <label className="flex items-start gap-2 rounded-xl border border-amber-200 bg-amber-50/70 px-3 py-2 text-xs text-amber-950 cursor-pointer">
              <input
                type="checkbox"
                className="mt-0.5 h-3.5 w-3.5 accent-amber-600"
                checked={Boolean(staffForm.customPermissions?.accountingBooks?.unaccounted)}
                onChange={toggleUnaccountedBook}
              />
              <span>
                <span className="block font-bold">Allow unaccounted book access</span>
                <span className="block mt-0.5 text-[11px] text-amber-800">
                  Explicitly grants this user access to unaccounted records and summaries.
                </span>
              </span>
            </label>
            <div className="overflow-x-auto bg-white rounded-xl border border-slate-200">
              <table className="w-full text-[11.5px]">
                <thead>
                  <tr className="border-b border-slate-200 text-slate-500 bg-slate-50">
                    <th className="py-2 px-3 text-left font-semibold">Module</th>
                    {ACTIONS.map((a) => (
                      <th key={a} className="py-2 px-2 text-center font-semibold uppercase">{a}</th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {MODULES.map((m) => (
                    <tr key={m} className="hover:bg-blue-50/30">
                      <td className="py-1.5 px-3 font-semibold text-slate-800">{formatLabel(m)}</td>
                      {ACTIONS.map((a) => (
                        <td key={a} className="py-1.5 px-2 text-center">
                          <input
                            type="checkbox"
                            className="w-3.5 h-3.5 accent-blue-600 cursor-pointer"
                            checked={Boolean(staffForm.customPermissions?.[m]?.[a])}
                            onChange={() => toggleStaffPerm(m, a)}
                          />
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          <div className="flex justify-end gap-2 pt-3 border-t border-slate-100">
            <button type="button" onClick={() => setStaffModalOpen(false)} className={secondaryBtnCls}>Cancel</button>
            <button type="submit" className={primaryBtnCls}><Users className="w-4 h-4" /> Save Staff & Permissions</button>
          </div>
        </form>
      </Modal>

      {/* MARK ATTENDANCE MODAL */}
      <Modal
        open={attModalOpen}
        title="Record Staff Attendance"
        maxWidth="max-w-md"
        onClose={() => setAttModalOpen(false)}
      >
        <form onSubmit={handleSaveAttendance} className="space-y-3">
          <Field label="Date" required>
            <input type="date" className={inputCls} required value={attForm.date} onChange={(e) => setAttForm({ ...attForm, date: e.target.value })} />
          </Field>
          <Field label="Staff Member" required>
            <select className={inputCls} required value={attForm.staffId} onChange={(e) => setAttForm({ ...attForm, staffId: e.target.value })}>
              {users.map((u) => <option key={u.id} value={u.id}>{u.employeeCode} — {u.fullName}</option>)}
            </select>
          </Field>
          <Field label="Attendance Status" required>
            <select className={inputCls} value={attForm.status} onChange={(e) => setAttForm({ ...attForm, status: e.target.value })}>
              <option value="present">Present</option>
              <option value="late">Late</option>
              <option value="half_day">Half Day</option>
              <option value="absent">Absent</option>
              <option value="leave">Leave</option>
            </select>
          </Field>
          <div className="grid grid-cols-2 gap-3">
            <Field label="Check In">
              <input type="time" className={inputCls} value={attForm.checkIn} onChange={(e) => setAttForm({ ...attForm, checkIn: e.target.value })} />
            </Field>
            <Field label="Check Out">
              <input type="time" className={inputCls} value={attForm.checkOut} onChange={(e) => setAttForm({ ...attForm, checkOut: e.target.value })} />
            </Field>
          </div>
          <Field label="Notes">
            <input className={inputCls} placeholder="Field beat / shift remark..." value={attForm.notes} onChange={(e) => setAttForm({ ...attForm, notes: e.target.value })} />
          </Field>
          <div className="flex justify-end gap-2 pt-3 border-t border-slate-100">
            <button type="button" onClick={() => setAttModalOpen(false)} className={secondaryBtnCls}>Cancel</button>
            <button type="submit" className={primaryBtnCls}><CalendarCheck className="w-4 h-4" /> Save Attendance</button>
          </div>
        </form>
      </Modal>

      {/* GENERATE SALARY SLIP MODAL */}
      <Modal
        open={salaryModalOpen}
        title="Generate Monthly Salary Slip"
        maxWidth="max-w-lg"
        onClose={() => setSalaryModalOpen(false)}
      >
        <form onSubmit={handleSaveSalary} className="space-y-3">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <Field label="Staff Member" required>
              <select className={inputCls} required value={salaryForm.staffId} onChange={(e) => handleSelectSalaryStaff(e.target.value)}>
                {users.map((u) => <option key={u.id} value={u.id}>{u.employeeCode} — {u.fullName}</option>)}
              </select>
            </Field>
            <Field label="Month" required>
              <input type="month" className={inputCls} required value={salaryForm.month} onChange={(e) => setSalaryForm({ ...salaryForm, month: e.target.value })} />
            </Field>
            <Field label="Basic Pay (₹)" required>
              <input type="number" className={inputCls} required value={salaryForm.basicPay} onChange={(e) => setSalaryForm({ ...salaryForm, basicPay: e.target.value })} />
            </Field>
            <Field label="Allowance (₹)">
              <input type="number" className={inputCls} value={salaryForm.allowance} onChange={(e) => setSalaryForm({ ...salaryForm, allowance: e.target.value })} />
            </Field>
            <Field label="Commission / Incentive (₹)">
              <input type="number" className={inputCls} value={salaryForm.commission} onChange={(e) => setSalaryForm({ ...salaryForm, commission: e.target.value })} />
            </Field>
            <Field label="Deductions / Advance (₹)">
              <input type="number" className={inputCls} value={salaryForm.deductions} onChange={(e) => setSalaryForm({ ...salaryForm, deductions: e.target.value })} />
            </Field>
          </div>
          <div className="p-3 rounded-xl bg-blue-50 border border-blue-200 flex items-center justify-between text-xs">
            <span className="font-semibold text-blue-800">Estimated Net Payable</span>
            <span className="text-base font-extrabold font-mono text-blue-950">
              {formatINRExact((Number(salaryForm.basicPay) || 0) + (Number(salaryForm.allowance) || 0) + (Number(salaryForm.commission) || 0) - (Number(salaryForm.deductions) || 0))}
            </span>
          </div>
          <div className="flex justify-end gap-2 pt-3 border-t border-slate-100">
            <button type="button" onClick={() => setSalaryModalOpen(false)} className={secondaryBtnCls}>Cancel</button>
            <button type="submit" className={primaryBtnCls}><ReceiptIndianRupee className="w-4 h-4" /> Generate Slip</button>
          </div>
        </form>
      </Modal>

      {/* STAFF FULL VIEW MODAL */}
      <Modal
        open={Boolean(viewStaff)}
        title={viewStaff ? `${viewStaff.fullName} (${viewStaff.employeeCode})` : ''}
        maxWidth="max-w-md"
        onClose={() => setViewStaff(null)}
        footer={<button type="button" onClick={() => setViewStaff(null)} className={secondaryBtnCls}>Close</button>}
      >
        {viewStaff && (
          <div className="space-y-2 text-xs">
            <div className="flex justify-between py-1.5 border-b border-slate-100"><span className="text-slate-500">Staff ID</span><span className="font-mono font-semibold">{viewStaff.id}</span></div>
            <div className="flex justify-between py-1.5 border-b border-slate-100"><span className="text-slate-500">Branch</span><span>{branchName(viewStaff.branchId)}</span></div>
            <div className="flex justify-between py-1.5 border-b border-slate-100"><span className="text-slate-500">Role</span><span className="font-semibold text-blue-700">{formatLabel(viewStaff.roleSlug)}</span></div>
            <div className="flex justify-between py-1.5 border-b border-slate-100"><span className="text-slate-500">Email</span><span>{viewStaff.email}</span></div>
            <div className="flex justify-between py-1.5 border-b border-slate-100"><span className="text-slate-500">Mobile</span><span>{viewStaff.phone || '—'}</span></div>
            <div className="flex justify-between py-1.5 border-b border-slate-100"><span className="text-slate-500">Login Hours</span><span className="font-mono">{viewStaff.loginWindowStart} – {viewStaff.loginWindowEnd}</span></div>
            <div className="flex justify-between py-1.5 border-b border-slate-100"><span className="text-slate-500">Basic / Allowance</span><span className="font-mono">{formatINR(viewStaff.basicSalary)} / {formatINR(viewStaff.allowance)}</span></div>
            <div className="flex justify-between py-1.5"><span className="text-slate-500">Account Status</span><span className={statusTextClass(viewStaff.isLocked ? 'locked' : 'active')}>{viewStaff.isLocked ? 'Locked' : 'Active'}</span></div>
          </div>
        )}
      </Modal>

      {/* PRINTABLE SALARY SLIP MODAL */}
      <Modal
        open={Boolean(printSlip)}
        title={`Salary Slip · ${printSlip?.slipNo || ''}`}
        subtitle={`${data.company?.name || '360Auto'} · Payroll Statement`}
        maxWidth="max-w-lg"
        onClose={() => setPrintSlip(null)}
        footer={
          <>
            {printSlip?.status !== 'paid' && (
              <button type="button" onClick={() => { handlePaySlip(printSlip); setPrintSlip(null); }} className={successBtnCls}>
                <CheckCircle2 className="w-4 h-4" /> Mark Paid
              </button>
            )}
            <button type="button" onClick={() => window.print()} className={primaryBtnCls}>
              <Printer className="w-4 h-4" /> Print Payslip
            </button>
          </>
        }
      >
        {printSlip && (() => {
          const u = userById(printSlip.staffId);
          return (
            <div className="space-y-4 text-xs">
              <div className="text-center border-b border-slate-200 pb-3">
                <div className="text-base font-extrabold text-blue-800">{data.company?.name || '360Auto Finance'}</div>
                <div className="text-[11px] text-slate-500">{data.company?.address}</div>
                <div className="text-xs font-bold text-slate-900 mt-1">PAYSLIP — {printSlip.month}</div>
              </div>
              <div className="grid grid-cols-2 gap-2 text-xs">
                <div><span className="text-slate-500">Employee:</span> <strong>{u?.fullName || printSlip.staffId}</strong></div>
                <div><span className="text-slate-500">Code:</span> <strong className="font-mono">{u?.employeeCode}</strong></div>
                <div><span className="text-slate-500">Role:</span> <strong>{formatLabel(u?.roleSlug || '')}</strong></div>
                <div><span className="text-slate-500">Branch:</span> <strong>{branchName(printSlip.branchId)}</strong></div>
              </div>
              <div className="border border-slate-200 rounded-xl divide-y divide-slate-100 overflow-hidden">
                <div className="flex justify-between px-3 py-2 bg-slate-50 font-bold"><span>Component</span><span>Amount</span></div>
                <div className="flex justify-between px-3 py-2"><span>Basic Pay</span><span className="font-mono">{formatINRExact(printSlip.basicPay)}</span></div>
                <div className="flex justify-between px-3 py-2"><span>Allowances</span><span className="font-mono">{formatINRExact(printSlip.allowance)}</span></div>
                <div className="flex justify-between px-3 py-2"><span>Commission / Incentive</span><span className="font-mono">{formatINRExact(printSlip.commission)}</span></div>
                <div className="flex justify-between px-3 py-2 text-rose-700"><span>Deductions / Advance</span><span className="font-mono">-{formatINRExact(printSlip.deductions)}</span></div>
                <div className="flex justify-between px-3 py-2.5 bg-blue-50 font-extrabold text-blue-950 text-sm">
                  <span>Net Payable</span>
                  <span className="font-mono">{formatINRExact(printSlip.netPay)}</span>
                </div>
              </div>
              <div className="flex justify-between text-[11px] text-slate-500 pt-2">
                <span>Status: <strong className={statusTextClass(printSlip.status)}>{formatLabel(printSlip.status)}</strong></span>
                <span>{printSlip.paidAt ? `Paid on ${printSlip.paidAt}` : 'Pending payout'}</span>
              </div>
            </div>
          );
        })()}
      </Modal>

      <ConfirmModal
        open={Boolean(deleteTarget)}
        title="Delete Staff Member"
        message={`Remove "${deleteTarget?.fullName}" (${deleteTarget?.employeeCode}) from the staff directory?`}
        onCancel={() => setDeleteTarget(null)}
        onConfirm={handleDeleteStaff}
      />
    </div>
  );
}

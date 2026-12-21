import React, { useMemo, useState } from 'react';
import CompanyPrintBranding from '../components/CompanyPrintBranding.jsx';
import {
  Phone,
  MessageCircle,
  KeyRound,
  FileCheck2,
  CalendarPlus,
  Download,
  Printer,
  Search,
  MessageSquareText,
} from 'lucide-react';
import {
  PageHeader,
  SectionCard,
  Field,
  inputCls,
  successBtnCls,
  primaryBtnCls,
  secondaryBtnCls,
  statusTextClass,
  formatLabel,
} from '../components/ui/Primitives.jsx';
import { Modal } from '../components/ui/DataWidgets.jsx';
import { api } from '../services/api.js';
import { formatINR, buildWhatsAppLink, getAgingBucket } from '../utils/financeEngine.js';
import LanguageTextField from '../components/ui/LanguageTextField.jsx';
import { getVehicleCondition, normalizeSearchText } from '../utils/vehicleCondition.js';
import { getNextScheduledEmi } from '../../shared/emiSchedule.js';

function downloadCsv(filename, headers, rows) {
  const esc = (v) => `"${String(v ?? '').replace(/"/g, '""')}"`;
  const csv = `\uFEFF${[headers.map(esc).join(','), ...rows.map((r) => r.map(esc).join(','))].join('\n')}`;
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

function fillTemplate(tpl, vars) {
  return String(tpl || '').replace(/\{\{(\w+)\}\}/g, (_, k) => vars[k] ?? '');
}

function getNextDueDate(loan) {
  const next = (loan.schedule || []).find((s) => s.status !== 'paid');
  return next?.dueDate || loan.firstEmiDate || loan.disbursementDate || '';
}

function hasAnyPaid(loan, receipts) {
  return (receipts || []).some((r) => r.loanId === loan.id && Number(r.amountReceived) > 0);
}

function matchesAging(dpd, bucket) {
  if (bucket === 'all') return true;
  const d = Math.max(0, Number(dpd) || 0);
  if (bucket === '1-30') return d >= 1 && d <= 30;
  if (bucket === '31-60') return d >= 31 && d <= 60;
  if (bucket === '61-90') return d >= 61 && d <= 90;
  if (bucket === '90+') return d > 90;
  return true;
}

export default function PendingListViews({ activeView, data, onRefresh, onToast, onRequireAuth }) {
  const [search, setSearch] = useState('');
  const [dateMode, setDateMode] = useState('due'); // 'loan' | 'due'
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');
  const [nonPaidOnly, setNonPaidOnly] = useState(false);
  const [agingFilter, setAgingFilter] = useState('all');
  const [conditionFilter, setConditionFilter] = useState('all');

  // PTP modal
  const [ptpLoan, setPtpLoan] = useState(null);
  const [ptpDate, setPtpDate] = useState(new Date(Date.now() + 2 * 86400000).toISOString().slice(0, 10));
  const [ptpAmount, setPtpAmount] = useState('');
  const [ptpNotes, setPtpNotes] = useState('');
  const [ptpChannel, setPtpChannel] = useState('call');

  const custById = (id) => (data.customers || []).find((c) => c.id === id);

  const isKeys = activeView === 'pending-keys';
  const isDocs = activeView === 'pending-docs';
  const isMortgage = activeView === 'pending-mortgage';

  const baseLoans = useMemo(() => {
    const loans = data.loans || [];
    if (isKeys) {
      return loans.filter(
        (l) => l.loanType === 'vehicle' && ['active', 'overdue', 'seized'].includes(l.status) && l.vehicle && !l.vehicle.duplicateKeySubmitted
      );
    }
    if (isDocs) {
      return loans.filter(
        (l) =>
          (Array.isArray(l.missingDocs) && l.missingDocs.length > 0)
          || (l.loanType === 'vehicle' && l.vehicle?.rcStatus === 'pending')
          || (l.loanType === 'mortgage' && l.mortgage?.docHandoverStatus === 'pending')
      );
    }
    return loans.filter(
      (l) => l.loanType === (isMortgage ? 'mortgage' : 'vehicle') && ['active', 'overdue'].includes(l.status) && (l.dpdDays > 0 || l.status === 'overdue')
    );
  }, [data.loans, isKeys, isDocs, isMortgage]);

  const filteredLoans = useMemo(() => {
    const q = normalizeSearchText(search.trim());
    return baseLoans.filter((l) => {
      const cust = custById(l.customerId);
      if (!isMortgage && conditionFilter !== 'all' && getVehicleCondition(l) !== conditionFilter) return false;
      const refDate = dateMode === 'loan' ? String(l.disbursementDate || '').slice(0, 10) : String(getNextDueDate(l) || '').slice(0, 10);
      if (dateFrom && refDate && refDate < dateFrom) return false;
      if (dateTo && refDate && refDate > dateTo) return false;
      if (nonPaidOnly && hasAnyPaid(l, data.receipts)) return false;
      if (!matchesAging(l.dpdDays, agingFilter)) return false;
      if (!q) return true;
      return normalizeSearchText([
        l.id, l.loanNo, l.customerId, cust?.fullName, cust?.phone,
        l.vehicle?.regNo, l.vehicle?.previousOwner, l.vehicle?.rcNo,
        l.vehicle?.proformaInvoiceNo, getVehicleCondition(l), l.mortgage?.pattaNo,
      ].join(' ')).includes(q);
    });
  }, [baseLoans, search, dateMode, dateFrom, dateTo, nonPaidOnly, agingFilter, conditionFilter, isMortgage, data.customers, data.receipts]);

  const logPtp = async (e) => {
    e.preventDefault();
    if (!ptpLoan) return;
    try {
      await api.post('/followups', {
        loanId: ptpLoan.id,
        channel: ptpChannel,
        ptpDate,
        ptpAmount: Number(ptpAmount) || 0,
        notes: ptpNotes,
      });
      onToast('Promise-to-Pay follow-up logged.');
      setPtpLoan(null);
      setPtpNotes('');
      setPtpAmount('');
      onRefresh();
    } catch (err) {
      if (err.status === 401) onRequireAuth();
      else onToast(err.message, 'error');
    }
  };

  const markKeyReceived = async (loan) => {
    try {
      await api.patch(`/loans/${loan.id}/key-status`, { submitted: true });
      onToast(`Duplicate key marked received for ${loan.loanNo}.`);
      onRefresh();
    } catch (err) {
      if (err.status === 401) onRequireAuth();
      else onToast(err.message, 'error');
    }
  };

  const markDocsReceived = async (loan) => {
    try {
      await api.patch(`/loans/${loan.id}/doc-status`, { markAllReceived: true });
      onToast(`All pending documents cleared for ${loan.loanNo}.`);
      onRefresh();
    } catch (err) {
      if (err.status === 401) onRequireAuth();
      else onToast(err.message, 'error');
    }
  };

  const getReminderText = (loan, cust, dueTotal) => {
    const tpls = data.settings?.whatsappTemplates || {};
    const raw =
      loan.dpdDays > 15
        ? tpls.overdueReminder || tpls.dueReminder
        : tpls.dueReminder;
    const fallback = `Dear {{customerName}}, reminder from {{companyName}}: Loan {{loanNo}} has overdue amount {{amount}} ({{dpd}} days past due). Please pay at the earliest.`;
    return fillTemplate(raw || fallback, {
      customerName: cust?.fullName || 'Customer',
      companyName: data.company?.name || '360Auto Finance',
      loanNo: loan.loanNo,
      amount: formatINR(dueTotal),
      dpd: loan.dpdDays || 0,
      dueDate: getNextDueDate(loan),
      upiId: data.company?.upiId || '360auto@upi',
    });
  };

  const exportRows = () => {
    if (isKeys) {
      downloadCsv(
        'key-pending-list.csv',
        ['Loan ID', 'Loan No', 'Vehicle Condition', 'Customer', 'Mobile', 'Vehicle', 'Reg No', 'Loan Date', 'Next Due Date', 'DPD', 'Aging'],
        filteredLoans.map((l) => {
          const c = custById(l.customerId);
          return [l.id, l.loanNo, getVehicleCondition(l), c?.fullName, c?.phone, `${l.vehicle?.brand || ''} ${l.vehicle?.model || ''}`, l.vehicle?.regNo, l.disbursementDate, getNextDueDate(l), l.dpdDays || 0, getAgingBucket(l.dpdDays)];
        })
      );
      return;
    }
    if (isDocs) {
      downloadCsv(
        'document-pending-list.csv',
        ['Loan ID', 'Loan No', 'Type', 'Vehicle Condition', 'Customer', 'Mobile', 'Missing Docs', 'Loan Date', 'Next Due Date', 'DPD'],
        filteredLoans.map((l) => {
          const c = custById(l.customerId);
          const docs = [...(l.missingDocs || [])];
          if (l.loanType === 'vehicle' && l.vehicle?.rcStatus === 'pending' && !docs.includes('RC Book')) docs.push('RC Book');
          if (l.loanType === 'mortgage' && l.mortgage?.docHandoverStatus === 'pending' && !docs.includes('Original Title Deed')) docs.push('Original Title Deed');
          return [l.id, l.loanNo, formatLabel(l.loanType), getVehicleCondition(l) || '—', c?.fullName, c?.phone, docs.join('; '), l.disbursementDate, getNextDueDate(l), l.dpdDays || 0];
        })
      );
      return;
    }
    downloadCsv(
      `${isMortgage ? 'mortgage' : 'vehicle'}-pending-list.csv`,
      ['Loan ID', 'Loan No', 'Vehicle Condition', 'Customer', 'Mobile', 'Collateral', 'Loan Date', 'Next Due Date', 'DPD', 'Aging', 'Overdue Amount', 'Status'],
      filteredLoans.map((l) => {
        const c = custById(l.customerId);
        const dueTotal = getNextScheduledEmi(l) + (l.odPenaltyDue || 0) + (l.bounceChargesDue || 0);
        const col = isMortgage ? l.mortgage?.pattaNo : l.vehicle?.regNo;
        return [l.id, l.loanNo, getVehicleCondition(l) || '—', c?.fullName, c?.phone, col, l.disbursementDate, getNextDueDate(l), l.dpdDays || 0, getAgingBucket(l.dpdDays), dueTotal, formatLabel(l.status)];
      })
    );
  };

  const title = isKeys
    ? 'Key Pending List'
    : isDocs
      ? 'Document Pending List'
      : isMortgage
        ? 'Mortgage Loan Pending'
        : 'Vehicle Loan Pending';

  const subtitle = isKeys
    ? 'Active & disbursed vehicle loans awaiting duplicate key submission'
    : isDocs
      ? 'Missing RC book, HP endorsement, insurance policy, signed agreements, or mortgage title deeds'
      : isMortgage
        ? 'Overdue mortgage accounts with date-range, non-paid & aging filters, WhatsApp/SMS reminders & PTP logs'
        : 'Overdue vehicle EMIs with date-range, non-paid & aging filters, WhatsApp/SMS reminders & PTP logs';

  const totalPendingAmt = filteredLoans.reduce(
    (s, l) => s + getNextScheduledEmi(l) + (l.odPenaltyDue || 0) + (l.bounceChargesDue || 0),
    0
  );

  const agingCounts = useMemo(() => {
    const counts = { '1-30': 0, '31-60': 0, '61-90': 0, '90+': 0 };
    baseLoans.forEach((l) => {
      const d = Number(l.dpdDays) || 0;
      if (d >= 1 && d <= 30) counts['1-30'] += 1;
      else if (d <= 60 && d > 30) counts['31-60'] += 1;
      else if (d <= 90 && d > 60) counts['61-90'] += 1;
      else if (d > 90) counts['90+'] += 1;
    });
    return counts;
  }, [baseLoans]);
  const conditionBreakdown = ['NEW', 'USED'].map((condition) => {
    const loans = baseLoans.filter((loan) => loan.loanType === 'vehicle' && getVehicleCondition(loan) === condition);
    return {
      condition,
      count: loans.length,
      pendingAmount: loans.reduce(
        (total, loan) => total + getNextScheduledEmi(loan) + (Number(loan.odPenaltyDue) || 0) + (Number(loan.bounceChargesDue) || 0),
        0,
      ),
    };
  });

  return (
    <div className="space-y-5">
      <CompanyPrintBranding company={data.company} />
      <PageHeader
        title={title}
        subtitle={subtitle}
        actions={
          <>
            <button type="button" onClick={exportRows} className={secondaryBtnCls}>
              <Download className="w-4 h-4" /> Export CSV
            </button>
            <button type="button" onClick={() => window.print()} className={primaryBtnCls}>
              <Printer className="w-4 h-4" /> Print / PDF
            </button>
          </>
        }
      />

      {/* Aging Summary Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-5 gap-3 no-print">
        <div className="p-3.5 rounded-2xl bg-blue-50 border border-blue-200">
          <div className="text-[11px] font-semibold text-blue-700">Filtered Accounts</div>
          <div className="text-xl font-extrabold font-mono text-blue-950">{filteredLoans.length}</div>
          {!isKeys && !isDocs && <div className="text-[11px] font-mono text-blue-800 mt-0.5">{formatINR(totalPendingAmt)}</div>}
        </div>
        {[
          ['1-30', '1–30 Days', 'bg-emerald-50 border-emerald-200 text-emerald-900'],
          ['31-60', '31–60 Days', 'bg-amber-50 border-amber-200 text-amber-900'],
          ['61-90', '61–90 Days', 'bg-orange-50 border-orange-200 text-orange-900'],
          ['90+', '90+ Days (NPA)', 'bg-rose-50 border-rose-200 text-rose-900'],
        ].map(([key, label, cls]) => (
          <button
            key={key}
            type="button"
            onClick={() => setAgingFilter(agingFilter === key ? 'all' : key)}
            className={`p-3.5 rounded-2xl border text-left cursor-pointer transition-all ${cls} ${
              agingFilter === key ? 'ring-2 ring-blue-500' : 'hover:opacity-90'
            }`}
          >
            <div className="text-[11px] font-semibold opacity-80">{label}</div>
            <div className="text-xl font-extrabold font-mono">{agingCounts[key]}</div>
          </button>
        ))}
      </div>
      {!isMortgage && (
        <div className="grid grid-cols-2 gap-3 no-print">
          {conditionBreakdown.map(({ condition, count, pendingAmount }) => (
            <div key={condition} className={`rounded-xl border px-3 py-2 ${condition === 'NEW' ? 'bg-blue-50 border-blue-200' : 'bg-amber-50 border-amber-200'}`}>
              <div className="text-xs font-semibold text-slate-600">{condition === 'NEW' ? 'New Vehicle Pending' : 'Used Vehicle Pending'}</div>
              <div className="text-lg font-extrabold font-mono tabular-nums text-slate-900">{count} <span className="text-xs font-semibold">loans</span></div>
              <div className="text-xs font-mono tabular-nums text-slate-700">{formatINR(pendingAmount)}</div>
            </div>
          ))}
        </div>
      )}

      <SectionCard
        title={`${title} — List View`}
        subtitle={`${filteredLoans.length} record(s) matching current filters`}
      >
        {/* Top Filter Controls Bar */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-12 gap-3 pb-4 mb-4 border-b border-slate-100 items-end no-print">
          <div className="lg:col-span-3 relative">
            <label className="text-[11px] font-semibold text-slate-600 block mb-1">Search</label>
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 bottom-2.5" />
            <input
              className={`${inputCls} pl-8 py-1.5`}
              placeholder="Loan No, Cust ID, Name, Mobile..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>

          <div className="lg:col-span-2">
            <Field label="Date Filter Mode">
              <select className={`${inputCls} py-1.5`} value={dateMode} onChange={(e) => setDateMode(e.target.value)}>
                <option value="loan">Loan Date Wise</option>
                <option value="due">Due Date Wise</option>
              </select>
            </Field>
          </div>

          {!isMortgage && (
            <div className="lg:col-span-2">
              <Field label="Vehicle Condition">
                <select className={`${inputCls} py-1.5`} value={conditionFilter} onChange={(e) => setConditionFilter(e.target.value)}>
                  <option value="all">New / Used / All</option>
                  <option value="NEW">New Vehicle</option>
                  <option value="USED">Used Vehicle</option>
                </select>
              </Field>
            </div>
          )}

          <div className="lg:col-span-2">
            <Field label="From Date">
              <input type="date" className={`${inputCls} py-1.5`} value={dateFrom} onChange={(e) => setDateFrom(e.target.value)} />
            </Field>
          </div>

          <div className="lg:col-span-2">
            <Field label="To Date">
              <input type="date" className={`${inputCls} py-1.5`} value={dateTo} onChange={(e) => setDateTo(e.target.value)} />
            </Field>
          </div>

          <div className="lg:col-span-1">
            <Field label="Aging Wise">
              <select className={`${inputCls} py-1.5`} value={agingFilter} onChange={(e) => setAgingFilter(e.target.value)}>
                <option value="all">All</option>
                <option value="1-30">1-30</option>
                <option value="31-60">31-60</option>
                <option value="61-90">61-90</option>
                <option value="90+">90+</option>
              </select>
            </Field>
          </div>

          <div className="lg:col-span-2 flex items-center gap-2 pb-1">
            <label className="inline-flex items-center gap-2 text-xs font-semibold text-slate-700 cursor-pointer select-none bg-slate-50 border border-slate-200 px-3 py-1.5 rounded-xl w-full justify-center">
              <input
                type="checkbox"
                className="w-3.5 h-3.5 accent-blue-600"
                checked={nonPaidOnly}
                onChange={(e) => setNonPaidOnly(e.target.checked)}
              />
              Non-Paid Only
            </label>
          </div>
        </div>

        {/* Standardized List View Table */}
        <div className="overflow-x-auto">
          <table className="w-full text-xs">
            <thead>
              <tr className="border-b border-slate-200 text-slate-500 text-left">
                <th className="py-2.5 pr-3 font-semibold whitespace-nowrap">Loan No · ID</th>
                <th className="py-2.5 pr-3 font-semibold">Customer · Mobile</th>
                <th className="py-2.5 pr-3 font-semibold whitespace-nowrap">{isDocs ? 'Missing Documents' : isMortgage ? 'Patta · Property' : 'Vehicle · Reg No'}</th>
                <th className="py-2.5 pr-3 font-semibold whitespace-nowrap">Loan Date</th>
                <th className="py-2.5 pr-3 font-semibold whitespace-nowrap">Due Date</th>
                <th className="py-2.5 pr-3 font-semibold whitespace-nowrap">DPD / Aging</th>
                {!isKeys && !isDocs && <th className="py-2.5 pr-3 font-semibold text-right whitespace-nowrap">Overdue Due</th>}
                <th className="py-2.5 pr-3 font-semibold whitespace-nowrap">Last PTP</th>
                <th className="py-2.5 font-semibold text-right whitespace-nowrap no-print">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filteredLoans.length === 0 ? (
                <tr>
                  <td colSpan={isKeys || isDocs ? 8 : 9} className="py-10 text-center text-slate-500">
                    No pending accounts match your current filters.
                  </td>
                </tr>
              ) : (
                filteredLoans.map((l) => {
                  const cust = custById(l.customerId);
                  const dueDate = getNextDueDate(l);
                  const dueTotal = getNextScheduledEmi(l) + (l.odPenaltyDue || 0) + (l.bounceChargesDue || 0);
                  const lastFu = (data.followups || []).find((f) => f.loanId === l.id);
                  const reminderMsg = getReminderText(l, cust, dueTotal);
                  const waUrl = buildWhatsAppLink(cust?.phone, reminderMsg);
                  const smsUrl = `sms:${cust?.phone || ''}?body=${encodeURIComponent(reminderMsg)}`;
                  const docs = [...(l.missingDocs || [])];
                  if (l.loanType === 'vehicle' && l.vehicle?.rcStatus === 'pending' && !docs.includes('RC Book')) docs.push('RC Book');
                  if (l.loanType === 'mortgage' && l.mortgage?.docHandoverStatus === 'pending' && !docs.includes('Original Title Deed')) docs.push('Original Title Deed');

                  return (
                    <tr key={l.id} className="hover:bg-slate-50/70">
                      <td className="py-3 pr-3 font-mono whitespace-nowrap">
                        <div className="font-bold text-slate-900">{l.loanNo}</div>
                        <div className="text-[10.5px] text-slate-400">{l.id}</div>
                      </td>
                      <td className="py-3 pr-3">
                        <div className="font-semibold text-slate-900">{cust?.fullName || '—'}</div>
                        <div className="text-[11px] font-mono text-slate-500">{l.customerId} · {cust?.phone}</div>
                      </td>
                      <td className="py-3 pr-3">
                        {isDocs ? (
                          <span className="text-amber-800 font-semibold">{docs.join(' · ') || '—'}</span>
                        ) : isMortgage ? (
                          <>
                            <div className="font-semibold text-slate-800">{l.mortgage?.pattaNo || '—'}</div>
                            <div className="text-[11px] text-slate-500">{l.mortgage?.propertyType}</div>
                          </>
                        ) : (
                          <>
                            <div className="font-semibold text-slate-800">{l.vehicle?.brand} {l.vehicle?.model}</div>
                            <div className="text-[11px] font-mono text-slate-500">
                              {l.vehicle?.regNo} · <span className={getVehicleCondition(l) === 'USED' ? 'text-amber-700 font-semibold' : 'text-blue-700 font-semibold'}>{getVehicleCondition(l)}</span>
                            </div>
                          </>
                        )}
                      </td>
                      <td className="py-3 pr-3 font-mono text-slate-600 whitespace-nowrap">{l.disbursementDate}</td>
                      <td className="py-3 pr-3 font-mono text-slate-700 whitespace-nowrap">{dueDate || '—'}</td>
                      <td className="py-3 pr-3 whitespace-nowrap">
                        <div className={`font-mono font-bold ${l.dpdDays > 60 ? 'text-rose-700' : l.dpdDays > 30 ? 'text-orange-700' : l.dpdDays > 0 ? 'text-amber-700' : 'text-emerald-700'}`}>
                          {l.dpdDays || 0}d
                        </div>
                        <div className="text-[10.5px] text-slate-500">{getAgingBucket(l.dpdDays)}</div>
                      </td>
                      {!isKeys && !isDocs && (
                        <td className="py-3 pr-3 text-right font-mono tabular-nums font-extrabold text-rose-700 whitespace-nowrap">
                          {formatINR(dueTotal)}
                        </td>
                      )}
                      <td className="py-3 pr-3 text-[11px] text-slate-600 whitespace-nowrap">
                        {lastFu ? (
                          <div>
                            <div className="font-mono font-semibold">{lastFu.ptpDate}</div>
                            <div className="text-[10.5px] text-slate-500">{formatINR(lastFu.ptpAmount)} · {lastFu.channel}</div>
                          </div>
                        ) : (
                          <span className="text-slate-400">No PTP</span>
                        )}
                      </td>
                      <td className="py-3 text-right whitespace-nowrap no-print">
                        <div className="inline-flex items-center gap-1">
                          {isKeys ? (
                            <button type="button" onClick={() => markKeyReceived(l)} className={`${successBtnCls} py-1 px-2.5 text-[11px]`}>
                              <KeyRound className="w-3.5 h-3.5" /> Received
                            </button>
                          ) : isDocs ? (
                            <button type="button" onClick={() => markDocsReceived(l)} className={`${successBtnCls} py-1 px-2.5 text-[11px]`}>
                              <FileCheck2 className="w-3.5 h-3.5" /> Clear Docs
                            </button>
                          ) : (
                            <>
                              <a href={`tel:${cust?.phone}`} title="Call" className="p-1.5 rounded-lg text-blue-700 bg-blue-50 hover:bg-blue-100">
                                <Phone className="w-3.5 h-3.5" />
                              </a>
                              <a href={waUrl} target="_blank" rel="noopener noreferrer" title="WhatsApp Reminder" className="p-1.5 rounded-lg text-emerald-700 bg-emerald-50 hover:bg-emerald-100">
                                <MessageCircle className="w-3.5 h-3.5" />
                              </a>
                              <a href={smsUrl} title="SMS Reminder" className="p-1.5 rounded-lg text-violet-700 bg-violet-50 hover:bg-violet-100">
                                <MessageSquareText className="w-3.5 h-3.5" />
                              </a>
                              <button
                                type="button"
                                onClick={() => {
                                  setPtpLoan(l);
                                  setPtpAmount(String(dueTotal));
                                }}
                                className="inline-flex items-center gap-1 px-2 py-1.5 rounded-lg text-[11px] font-semibold text-amber-800 bg-amber-50 hover:bg-amber-100 cursor-pointer"
                              >
                                <CalendarPlus className="w-3.5 h-3.5" /> PTP
                              </button>
                            </>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </SectionCard>

      {/* Log PTP Modal */}
      <Modal
        open={Boolean(ptpLoan)}
        title={ptpLoan ? `Log Promise-to-Pay · ${ptpLoan.loanNo}` : ''}
        subtitle={ptpLoan ? `${custById(ptpLoan.customerId)?.fullName || ''} (${ptpLoan.dpdDays || 0}d DPD)` : ''}
        maxWidth="max-w-md"
        onClose={() => setPtpLoan(null)}
      >
        <form onSubmit={logPtp} className="space-y-3">
          <Field label="Channel">
            <select className={inputCls} value={ptpChannel} onChange={(e) => setPtpChannel(e.target.value)}>
              <option value="call">Phone Call</option>
              <option value="whatsapp">WhatsApp</option>
              <option value="sms">SMS</option>
              <option value="visit">Field Visit</option>
            </select>
          </Field>
          <div className="grid grid-cols-2 gap-3">
            <Field label="PTP Date" required>
              <input type="date" className={inputCls} value={ptpDate} onChange={(e) => setPtpDate(e.target.value)} required />
            </Field>
            <Field label="Promised ₹">
              <input type="number" className={inputCls} value={ptpAmount} onChange={(e) => setPtpAmount(e.target.value)} />
            </Field>
          </div>
          <LanguageTextField label="Conversation Remarks" multiline rows={2} placeholder="Customer promised payment date & mode..." value={ptpNotes} onChange={(e) => setPtpNotes(e.target.value)} />
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setPtpLoan(null)} className={secondaryBtnCls}>Cancel</button>
            <button type="submit" className={primaryBtnCls}>Save PTP</button>
          </div>
        </form>
      </Modal>
    </div>
  );
}

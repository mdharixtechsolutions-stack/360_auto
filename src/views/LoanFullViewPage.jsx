import React, { useMemo, useState } from 'react';
import {
  ArrowLeft,
  UserCheck,
  CarFront,
  Home,
  CalendarClock,
  ReceiptIndianRupee,
  PhoneCall,
  Plus,
  RefreshCw,
  TrendingUp,
  Printer,
  CheckCircle2,
  Circle,
  ShieldAlert,
  KeyRound,
  FileText,
} from 'lucide-react';
import { Modal } from '../components/ui/DataWidgets.jsx';
import LoanLettersModal, { LETTER_TEMPLATES } from '../components/LoanLettersModal.jsx';
import {
  Field,
  inputCls,
  primaryBtnCls,
  secondaryBtnCls,
  successBtnCls,
  statusTextClass,
  formatLabel,
} from '../components/ui/Primitives.jsx';
import { api } from '../services/api.js';
import {
  annualToMonthlyRate,
  calculateNextDayPenalty,
  calculateTopUpSchedule,
  getExpiryAlertLevel,
  formatINR,
  formatINRExact,
  roundMoney,
} from '../utils/financeEngine.js';

const TABS = [
  { id: 'kyc', label: 'Customer & Co-Applicant KYC', icon: UserCheck },
  { id: 'asset', label: 'Asset & Insurance Margin', icon: CarFront },
  { id: 'schedule', label: 'EMI / Due Schedule', icon: CalendarClock },
  { id: 'payments', label: 'Payment History', icon: ReceiptIndianRupee },
  { id: 'followups', label: 'Call & Follow-Up Log', icon: PhoneCall },
];

export default function LoanFullViewPage({
  loanId,
  data,
  onBack,
  onRefresh,
  onToast,
  onRequireAuth,
  onOpenApplication,
  onOpenCollectPayment,
  onOpenReceipt,
  onTriggerReLoan,
}) {
  const [tab, setTab] = useState('kyc');
  const [letterModal, setLetterModal] = useState(null);

  // Follow-up state
  const [fuChannel, setFuChannel] = useState('call');
  const [fuStatus, setFuStatus] = useState('promised');
  const [fuPtpDate, setFuPtpDate] = useState('');
  const [fuPtpAmount, setFuPtpAmount] = useState('');
  const [fuNotes, setFuNotes] = useState('');
  const [savingFu, setSavingFu] = useState(false);

  // Top-Up modal state
  const [topUpOpen, setTopUpOpen] = useState(false);
  const [topUpForm, setTopUpForm] = useState({
    topUpAmount: '25000',
    newAnnualRate: '',
    newTenure: '12',
    interestType: 'flat',
    interestTiming: 'post',
    paymentMode: 'bank',
    remarks: '',
  });
  const [savingTopUp, setSavingTopUp] = useState(false);

  // Re-Loan modal state
  const [reLoanOpen, setReLoanOpen] = useState(false);
  const [reLoanMode, setReLoanMode] = useState('bank_transfer');
  const [reLoanRemarks, setReLoanRemarks] = useState('');
  const [savingReLoan, setSavingReLoan] = useState(false);

  const liveLoan = useMemo(
    () => (data?.loans || []).find((l) => l.id === loanId || l.loanNo === loanId) || null,
    [data?.loans, loanId]
  );

  const topUpPreview = useMemo(() => {
    if (!liveLoan || !topUpOpen) return null;
    try {
      const amt = Number(topUpForm.topUpAmount) || 0;
      if (amt <= 0) return null;
      return calculateTopUpSchedule({
        currentLoan: liveLoan,
        topUpAmount: amt,
        newAnnualRate: topUpForm.newAnnualRate || liveLoan.annualInterestRate,
        newTenure: Number(topUpForm.newTenure) || 12,
        interestType: topUpForm.interestType || liveLoan.interestType,
        interestTiming: topUpForm.interestTiming || liveLoan.interestTiming,
      });
    } catch {
      return null;
    }
  }, [liveLoan, topUpOpen, topUpForm]);

  if (!liveLoan) {
    return (
      <div className="bg-white border border-slate-200 rounded-2xl p-10 text-center space-y-3">
        <div className="text-base font-extrabold text-slate-900">Loan Record Not Found</div>
        <div className="text-xs text-slate-500">ID / Loan No: <span className="font-mono">{loanId}</span></div>
        <button type="button" onClick={onBack} className={primaryBtnCls}>
          <ArrowLeft className="w-4 h-4" /> Back to List
        </button>
      </div>
    );
  }

  const cust = data?.customers?.find((c) => c.id === liveLoan.customerId);
  const branch = data?.branches?.find((b) => b.id === liveLoan.branchId);
  const agent = data?.agents?.find((a) => a.id === liveLoan.agentId);
  const dealer = data?.dealers?.find((d) => d.id === liveLoan.dealerId);
  const location = data?.locations?.find((x) => x.id === liveLoan.locationId);
  const loanReceipts = (data?.receipts || []).filter((r) => r.loanId === liveLoan.id);
  const loanFollowups = (data?.followups || []).filter((f) => f.loanId === liveLoan.id);
  const loanSeizures = (data?.seizures || []).filter((s) => s.loanId === liveLoan.id);
  const monthlyRate = liveLoan.monthlyInterestRate ?? annualToMonthlyRate(liveLoan.annualInterestRate);
  const totalCollected = roundMoney(loanReceipts.reduce((s, r) => s + (Number(r.amountReceived) || 0), 0));
  const isClosed = ['closed', 'foreclosed'].includes(liveLoan.status);
  const isMortgage = liveLoan.loanType === 'mortgage';

  const handleAddFollowup = async (e) => {
    e.preventDefault();
    if (!fuNotes.trim()) return onToast('Enter call/follow-up notes.', 'error');
    setSavingFu(true);
    try {
      await api.post('/followups', {
        loanId: liveLoan.id,
        channel: fuChannel,
        status: fuStatus,
        ptpDate: fuPtpDate || null,
        ptpAmount: Number(fuPtpAmount) || 0,
        notes: fuNotes.trim(),
      });
      setFuNotes('');
      setFuPtpDate('');
      setFuPtpAmount('');
      onToast('Follow-up note added.');
      await onRefresh();
    } catch (err) {
      if (err.status === 401) onRequireAuth?.();
      else onToast(err.message, 'error');
    } finally {
      setSavingFu(false);
    }
  };

  const openTopUpModal = () => {
    const remaining = Math.max(1, (liveLoan.schedule || []).filter((r) => r.status !== 'paid').length);
    setTopUpForm({
      topUpAmount: '25000',
      newAnnualRate: String(liveLoan.annualInterestRate || 14),
      newTenure: String(remaining),
      interestType: liveLoan.interestType || 'flat',
      interestTiming: liveLoan.interestTiming || 'post',
      paymentMode: 'bank',
      remarks: '',
    });
    setTopUpOpen(true);
  };

  const handleSubmitTopUp = async (e) => {
    e.preventDefault();
    setSavingTopUp(true);
    try {
      const res = await api.post(`/loans/${liveLoan.id}/top-up`, {
        topUpAmount: Number(topUpForm.topUpAmount) || 0,
        newAnnualRate: Number(topUpForm.newAnnualRate) || liveLoan.annualInterestRate,
        newTenure: Number(topUpForm.newTenure) || 12,
        interestType: topUpForm.interestType,
        interestTiming: topUpForm.interestTiming,
        paymentMode: topUpForm.paymentMode,
        remarks: topUpForm.remarks,
      });
      setTopUpOpen(false);
      onToast(`Top-Up added! New EMI: ${formatINR(res.topUp.newEmiAmount)} · Double-entry voucher posted.`);
      await onRefresh();
    } catch (err) {
      if (err.status === 401) onRequireAuth?.();
      else onToast(err.message, 'error');
    } finally {
      setSavingTopUp(false);
    }
  };

  const handleConfirmReLoan = async (e) => {
    e.preventDefault();
    setSavingReLoan(true);
    try {
      const res = await api.post(`/loans/${liveLoan.id}/re-loan`, {
        paymentMode: reLoanMode,
        remarks: reLoanRemarks || `Closed for Re-Loan from ${liveLoan.loanNo}`,
      });
      setReLoanOpen(false);
      await onRefresh();
      onToast(`Loan ${liveLoan.loanNo} closed & settled. Opening pre-filled Re-Loan entry...`);
      onTriggerReLoan?.(res.prefill);
    } catch (err) {
      if (err.status === 401) onRequireAuth?.();
      else onToast(err.message, 'error');
    } finally {
      setSavingReLoan(false);
    }
  };

  const expiryBadge = (label, dt) => {
    if (!dt) return null;
    const info = getExpiryAlertLevel(dt);
    const cls = info.level === 'expired' || info.level === '7d'
      ? 'bg-rose-50 text-rose-700 border-rose-200'
      : info.level === '15d' || info.level === '30d'
        ? 'bg-amber-50 text-amber-800 border-amber-200'
        : 'bg-emerald-50 text-emerald-700 border-emerald-200';
    return (
      <div className={`px-2.5 py-1.5 rounded-xl border text-[11px] font-mono flex items-center justify-between gap-2 ${cls}`}>
        <span className="font-sans font-semibold">{label}</span>
        <span>{dt} ({info.daysRemaining < 0 ? `${Math.abs(info.daysRemaining)}d ago` : `${info.daysRemaining}d left`})</span>
      </div>
    );
  };

  return (
    <div className="space-y-4">
      {/* Top Full-Page Hero Header */}
      <div className="bg-white border border-slate-200 rounded-2xl p-4 sm:p-5 shadow-[0_1px_2px_rgba(15,23,42,0.03)] space-y-4">
        <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-3">
          <div className="flex flex-col sm:flex-row sm:items-center gap-2.5 sm:gap-3 min-w-0">
            <button
              type="button"
              onClick={onBack}
              className="inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-xl cursor-pointer shrink-0 self-start sm:self-auto"
            >
              <ArrowLeft className="w-4 h-4" />
              Back to List
            </button>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h1 className="text-lg sm:text-xl font-black text-slate-900 tracking-tight">{liveLoan.loanNo}</h1>
                <span className="text-xs font-mono text-blue-700 bg-blue-50 border border-blue-200 px-2 py-0.5 rounded-lg">{liveLoan.id}</span>
                <span className={`text-xs font-bold px-2.5 py-0.5 rounded-lg border ${
                  isClosed
                    ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                    : liveLoan.status === 'seized'
                      ? 'bg-rose-50 text-rose-700 border-rose-200'
                      : liveLoan.status === 'overdue'
                        ? 'bg-amber-50 text-amber-800 border-amber-200'
                        : 'bg-blue-50 text-blue-700 border-blue-200'
                }`}>
                  {formatLabel(liveLoan.status)}
                </span>
              </div>
              <div className="text-xs text-slate-600 mt-1 truncate">
                <strong className="text-slate-900">{cust?.fullName || liveLoan.customerId}</strong> ({liveLoan.customerId})
                {cust?.phone ? ` · ${cust.phone}` : ''}
                {' · '}Branch: <strong>{branch?.code || liveLoan.branchId}</strong>
                {' · '}{isMortgage ? 'Mortgage Loan' : 'Vehicle / HP Loan'}
                {' · '}{isMortgage ? (liveLoan.mortgage?.pattaNo || 'Property') : (liveLoan.vehicle?.regNo || 'Vehicle')}
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            {!isClosed && (
              <>
                <button
                  type="button"
                  onClick={openTopUpModal}
                  className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-indigo-700 bg-indigo-50 hover:bg-indigo-100 border border-indigo-200 rounded-xl cursor-pointer"
                >
                  <TrendingUp className="w-3.5 h-3.5" />
                  Top-Up Loan
                </button>
                <button
                  type="button"
                  onClick={() => setReLoanOpen(true)}
                  className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-violet-700 bg-violet-50 hover:bg-violet-100 border border-violet-200 rounded-xl cursor-pointer"
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                  Re-Loan
                </button>
              </>
            )}
            <button
              type="button"
              onClick={() => onOpenApplication?.(liveLoan)}
              className={secondaryBtnCls}
            >
              <Printer className="w-3.5 h-3.5" />
              A4 Application
            </button>
            {!isClosed && (
              <button
                type="button"
                onClick={() => onOpenCollectPayment?.(liveLoan)}
                className={successBtnCls}
              >
                <ReceiptIndianRupee className="w-3.5 h-3.5" />
                Collect Payment
              </button>
            )}
          </div>
        </div>

        {/* Vibrant Summary Metric Strip */}
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5 text-xs">
          <div className="p-3 rounded-xl bg-blue-50 border border-blue-200">
            <div className="text-[10.5px] font-semibold text-blue-700">Principal</div>
            <div className="text-sm font-extrabold font-mono text-blue-950 mt-0.5">{formatINR(liveLoan.principalAmount)}</div>
          </div>
          <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200">
            <div className="text-[10.5px] font-semibold text-emerald-700">{liveLoan.repaymentType === 'interest_only' ? 'Monthly Interest' : 'EMI Amount'}</div>
            <div className="text-sm font-extrabold font-mono text-emerald-950 mt-0.5">{formatINR(liveLoan.emiAmount)}</div>
          </div>
          <div className="p-3 rounded-xl bg-indigo-50 border border-indigo-200">
            <div className="text-[10.5px] font-semibold text-indigo-700">Rate (Yr / Mo)</div>
            <div className="text-sm font-extrabold font-mono text-indigo-950 mt-0.5">{liveLoan.annualInterestRate}% / {monthlyRate}%</div>
          </div>
          <div className="p-3 rounded-xl bg-teal-50 border border-teal-200">
            <div className="text-[10.5px] font-semibold text-teal-700">Total Paid</div>
            <div className="text-sm font-extrabold font-mono text-teal-950 mt-0.5">{formatINR(totalCollected)}</div>
          </div>
          <div className="p-3 rounded-xl bg-amber-50 border border-amber-200">
            <div className="text-[10.5px] font-semibold text-amber-700">Principal Balance</div>
            <div className="text-sm font-extrabold font-mono text-amber-950 mt-0.5">{formatINR(liveLoan.outstandingPrincipal)}</div>
          </div>
          <div className="p-3 rounded-xl bg-rose-50 border border-rose-200">
            <div className="text-[10.5px] font-semibold text-rose-700">Interest + OD Due</div>
            <div className="text-sm font-extrabold font-mono text-rose-950 mt-0.5">{formatINR((liveLoan.outstandingInterest || 0) + (liveLoan.odPenaltyDue || 0) + (liveLoan.bounceChargesDue || 0))}</div>
          </div>
        </div>

        {/* Letters & Documents Action Bar */}
        <div className="pt-3 border-t border-slate-100">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-[11px] font-extrabold uppercase tracking-wider text-slate-500 mr-1 inline-flex items-center gap-1">
              <FileText className="w-3.5 h-3.5" /> Letters & Documents:
            </span>
            {LETTER_TEMPLATES.map(({ id, shortLabel, icon: Icon }) => (
              <button
                key={id}
                type="button"
                onClick={() => setLetterModal(id)}
                className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-[11.5px] font-semibold text-slate-700 bg-slate-50 hover:bg-blue-50 hover:text-blue-700 border border-slate-200 hover:border-blue-300 rounded-xl transition-colors cursor-pointer"
              >
                <Icon className="w-3.5 h-3.5 shrink-0" />
                {shortLabel}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Main Content Card with Clean Tabs */}
      <div className="bg-white border border-slate-200 rounded-2xl p-4 sm:p-5 shadow-[0_1px_2px_rgba(15,23,42,0.03)] space-y-4">
        <div className="flex flex-wrap gap-1.5 p-1 bg-slate-100 rounded-xl">
          {TABS.map(({ id, label, icon: Icon }) => {
            const DisplayIcon = id === 'asset' && isMortgage ? Home : Icon;
            return (
              <button
                key={id}
                type="button"
                onClick={() => setTab(id)}
                className={`inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-lg transition-colors cursor-pointer ${
                  tab === id ? 'bg-white text-blue-700 shadow-xs' : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <DisplayIcon className="w-3.5 h-3.5" />
                <span>{label}</span>
                {id === 'payments' && <span className="font-mono text-[10.5px] opacity-80">({loanReceipts.length})</span>}
                {id === 'followups' && <span className="font-mono text-[10.5px] opacity-80">({loanFollowups.length})</span>}
              </button>
            );
          })}
        </div>

        {/* TAB 1: Customer & Co-Applicant KYC Profile */}
        {tab === 'kyc' && (
          <div className="space-y-4 text-xs">
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
              <div className="lg:col-span-2 p-4 rounded-xl bg-slate-50 border border-slate-200 grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div><div className="text-[10.5px] text-slate-500">Customer Name & ID</div><div className="font-bold text-slate-900 text-sm">{cust?.fullName || '—'} · <span className="font-mono text-blue-700">{liveLoan.customerId}</span></div></div>
                <div><div className="text-[10.5px] text-slate-500">Mobile</div><div className="font-mono font-bold text-slate-900">{cust?.phone || '—'}</div></div>
                <div><div className="text-[10.5px] text-slate-500">Aadhaar / PAN / DL</div><div className="font-mono text-slate-800">{cust?.aadhaar || '—'} · {cust?.pan || '—'} · {cust?.dl || '—'}</div></div>
                <div><div className="text-[10.5px] text-slate-500">Occupation & Monthly Income</div><div className="text-slate-800">{cust?.occupation || '—'} · {formatINR(cust?.monthlyIncome || 0)}/mo</div></div>
                <div className="sm:col-span-2"><div className="text-[10.5px] text-slate-500">Address & Location Beat</div><div className="text-slate-800">{cust?.address || '—'}{location ? ` · ${[location.place, location.taluk, location.city, location.district, location.state].filter(Boolean).join(', ')}` : ''}</div></div>
              </div>
              <div className="p-4 rounded-xl bg-white border border-slate-200 space-y-2.5">
                <div className="font-bold text-slate-800">KYC Verification Checklist</div>
                <div className="grid grid-cols-2 gap-1.5">
                  {[['aadhaar', 'Aadhaar'], ['pan', 'PAN'], ['dl', 'DL'], ['rc', 'RC Book'], ['idProof', 'ID Proof']].map(([k, lbl]) => {
                    const ok = Boolean(cust?.docs?.[k]);
                    return (
                      <div key={k} className={`flex items-center gap-1.5 px-2.5 py-2 rounded-lg border text-[11px] font-semibold ${ok ? 'bg-emerald-50 border-emerald-200 text-emerald-800' : 'bg-slate-50 border-slate-200 text-slate-500'}`}>
                        {ok ? <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0" /> : <Circle className="w-3.5 h-3.5 text-slate-400 shrink-0" />}
                        {lbl}
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="p-4 rounded-xl bg-slate-50 border border-slate-200">
                <div className="text-[10.5px] uppercase font-bold text-slate-500 mb-1">Co-Applicant KYC</div>
                <div className="font-bold text-slate-900">{liveLoan.coApplicant?.name || cust?.coApplicant?.name || '—'}</div>
                <div className="text-slate-600 mt-0.5">{liveLoan.coApplicant?.relation || cust?.coApplicant?.relation || '—'} · {liveLoan.coApplicant?.phone || cust?.coApplicant?.phone || '—'}</div>
                <div className="text-slate-500 font-mono text-[11px] mt-0.5">{liveLoan.coApplicant?.aadhaarPan || ''} {liveLoan.coApplicant?.address ? `· ${liveLoan.coApplicant.address}` : ''}</div>
              </div>
              <div className="p-4 rounded-xl bg-slate-50 border border-slate-200">
                <div className="text-[10.5px] uppercase font-bold text-slate-500 mb-1">Guarantor & Referral Links</div>
                <div className="font-bold text-slate-900">{cust?.guarantor?.name || '—'}</div>
                <div className="text-slate-600 mt-0.5">{cust?.guarantor?.phone || '—'}</div>
                <div className="text-slate-500 text-[11px] mt-1">
                  Agent: <strong>{agent?.fullName || liveLoan.agentId}</strong>
                  {dealer ? ` · Dealer: ${dealer.showroomName}` : ''}
                  {` · Commission: ${formatINR(liveLoan.commissionPaid || 0)} / ${formatINR(liveLoan.commissionAmount || 0)}`}
                </div>
              </div>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
              {[
                ['Customer Photo', liveLoan.media?.customerPhoto || cust?.photoUrl],
                ['Vehicle / Asset Photo', liveLoan.media?.vehiclePhoto],
                ['RC Book / Deed Copy', liveLoan.media?.rcBookPhoto],
                ['Thumb Scan', liveLoan.media?.thumbScan],
                ['Digital Signature', liveLoan.media?.signature],
              ].map(([lbl, src]) => (
                <div key={lbl} className="border border-slate-200 rounded-xl p-2.5 bg-white text-center">
                  <div className="text-[10.5px] font-bold text-slate-600 mb-1.5">{lbl}</div>
                  {src ? (
                    <img src={src} alt={lbl} className="h-28 w-full object-contain rounded-lg bg-slate-50" />
                  ) : (
                    <div className="h-28 flex items-center justify-center rounded-lg bg-slate-50 text-[11px] text-slate-400">Not uploaded</div>
                  )}
                </div>
              ))}
            </div>
          </div>
        )}

        {/* TAB 2: Vehicle / Mortgage Details & Insurance Margin */}
        {tab === 'asset' && (
          <div className="space-y-4 text-xs">
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
              <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-2">
                <div className="font-bold text-slate-800 border-b border-slate-200 pb-1.5">Loan Terms & Disbursement</div>
                <div className="flex justify-between"><span>Disbursement Date</span><span className="font-mono font-semibold">{liveLoan.disbursementDate}</span></div>
                <div className="flex justify-between"><span>Disbursement Mode</span><span className="font-mono font-bold uppercase text-blue-700">{liveLoan.disbursementMode || 'bank'}</span></div>
                {liveLoan.disbursementMode === 'split' && (
                  <div className="flex justify-between text-[11px] text-violet-700"><span>Split Breakup</span><span className="font-mono">Cash {formatINR(liveLoan.disbursedCashAmount)} + Bank {formatINR(liveLoan.disbursedBankAmount)}</span></div>
                )}
                <div className="flex justify-between"><span>Interest Method</span><span className="font-semibold capitalize">{liveLoan.interestType} · {liveLoan.interestTiming === 'pre' ? 'Pre-Interest' : 'Post-Interest'} · {liveLoan.repaymentType === 'interest_only' ? 'Interest-Only' : 'EMI'}</span></div>
                {Number(liveLoan.netDisbursedAmount ?? liveLoan.principalAmount) < Number(liveLoan.principalAmount) && (
                  <div className="flex justify-between text-amber-800"><span>Net Disbursed (after Pre-Int / Fees)</span><span className="font-mono font-bold">{formatINR(liveLoan.netDisbursedAmount)}</span></div>
                )}
                <div className="flex justify-between"><span>Annual / Monthly Rate</span><span className="font-mono font-semibold">{liveLoan.annualInterestRate}% p.a. ({monthlyRate}% / mo)</span></div>
                <div className="flex justify-between"><span>Tenure & Frequency</span><span className="font-mono font-semibold">{liveLoan.tenure} {liveLoan.frequency}</span></div>
                <div className="flex justify-between"><span>Processing / Doc Fee</span><span className="font-mono">{formatINR(liveLoan.processingFee)} / {formatINR(liveLoan.docFee)}</span></div>
                <div className="flex justify-between"><span>Penalty / OD Rule</span><span className="font-mono text-amber-700 font-semibold">{liveLoan.penaltyType === 'fixed' ? `₹${liveLoan.penaltyRate} fixed` : `${liveLoan.penaltyRate}% / 30d`}</span></div>
              </div>

              <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-2">
                <div className="font-bold text-slate-800 border-b border-slate-200 pb-1.5">
                  {isMortgage ? 'Property Collateral & Title Deed Status' : 'Vehicle Specs, Custody & Insurance Margin'}
                </div>
                {isMortgage ? (
                  <>
                    <div className="flex justify-between"><span>Property Type</span><span className="font-semibold">{liveLoan.mortgage?.propertyType}</span></div>
                    <div className="flex justify-between"><span>Patta / Chitta No</span><span className="font-mono">{liveLoan.mortgage?.pattaNo || '—'} / {liveLoan.mortgage?.chittaNo || '—'}</span></div>
                    <div className="flex justify-between"><span>Doc / Survey No</span><span className="font-mono">{liveLoan.mortgage?.docNo || '—'} / {liveLoan.mortgage?.surveyNo || '—'}</span></div>
                    <div className="flex justify-between"><span>Area (sq.ft)</span><span className="font-mono">{liveLoan.mortgage?.areaSqft || '—'}</span></div>
                    <div className="flex justify-between"><span>Market / Guideline Value</span><span className="font-mono">{formatINR(liveLoan.mortgage?.marketValue)} / {formatINR(liveLoan.mortgage?.guidelineValue)}</span></div>
                    <div className="flex justify-between"><span>Title Deed Handover</span><span className={statusTextClass(liveLoan.mortgage?.docHandoverStatus)}>{formatLabel(liveLoan.mortgage?.docHandoverStatus)}</span></div>
                  </>
                ) : (
                  <>
                    <div className="flex justify-between"><span>Vehicle</span><span className="font-semibold">{liveLoan.vehicle?.type} · {liveLoan.vehicle?.brand} {liveLoan.vehicle?.model} {liveLoan.vehicle?.variant}</span></div>
                    <div className="flex justify-between"><span>Reg No / Year</span><span className="font-mono font-bold text-slate-900">{liveLoan.vehicle?.regNo} ({liveLoan.vehicle?.year})</span></div>
                    <div className="flex justify-between"><span>Chassis / Engine</span><span className="font-mono text-[11px]">{liveLoan.vehicle?.chassisNo} · {liveLoan.vehicle?.engineNo}</span></div>
                    <div className="flex justify-between"><span>Valuation</span><span className="font-mono font-semibold">{formatINR(liveLoan.vehicle?.valuation)}</span></div>
                    <div className="flex justify-between items-center"><span className="inline-flex items-center gap-1"><KeyRound className="w-3.5 h-3.5 text-slate-500" /> Duplicate Key</span><span className={liveLoan.vehicle?.duplicateKeySubmitted ? 'text-emerald-700 font-bold' : 'text-amber-700 font-bold'}>{liveLoan.vehicle?.duplicateKeySubmitted ? 'Received' : 'Pending'}</span></div>
                    <div className="flex justify-between"><span>RC / HP Status</span><span className="font-mono capitalize">{liveLoan.vehicle?.rcStatus} / {liveLoan.vehicle?.hpStatus}</span></div>
                    <div className="grid grid-cols-3 gap-2 pt-2 border-t border-slate-200">
                      <div className="p-2 rounded-lg bg-white border border-slate-200"><div className="text-[10px] text-slate-500">Ins. Collected</div><div className="font-mono font-bold text-blue-800">{formatINR(liveLoan.vehicle?.insuranceCollected || 0)}</div></div>
                      <div className="p-2 rounded-lg bg-white border border-slate-200"><div className="text-[10px] text-slate-500">Ins. Paid</div><div className="font-mono font-bold text-rose-700">{formatINR(liveLoan.vehicle?.insurancePaid || 0)}</div></div>
                      <div className="p-2 rounded-lg bg-emerald-50 border border-emerald-200"><div className="text-[10px] text-emerald-700">Ins. Margin</div><div className="font-mono font-bold text-emerald-800">{formatINR(liveLoan.vehicle?.insuranceMargin || 0)}</div></div>
                    </div>
                    <div className="space-y-1.5 pt-2">
                      {expiryBadge('Insurance Expiry', liveLoan.vehicle?.insuranceExpiry)}
                      {expiryBadge('FC Expiry', liveLoan.vehicle?.fcExpiry)}
                      {expiryBadge('Permit Expiry', liveLoan.vehicle?.permitExpiry)}
                    </div>
                  </>
                )}
              </div>
            </div>

            {loanSeizures.length > 0 && (
              <div className="p-3.5 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <ShieldAlert className="w-4 h-4 shrink-0" />
                  <span>Seized Memo <strong>{loanSeizures[0].memoNo}</strong> · Yard: {loanSeizures[0].yardLocation} (Slot {loanSeizures[0].yardSlot || '—'}) · {formatLabel(loanSeizureStatus(loanSeizures[0]))}</span>
                </div>
                <button type="button" onClick={() => setLetterModal('seizure_memo')} className="text-xs font-bold underline cursor-pointer">Open Seizing Memo</button>
              </div>
            )}

            {Array.isArray(liveLoan.topUpHistory) && liveLoan.topUpHistory.length > 0 && (
              <div className="p-4 rounded-xl bg-indigo-50/50 border border-indigo-200 space-y-2">
                <div className="font-bold text-indigo-900">Top-Up Loan History</div>
                <div className="space-y-1.5">
                  {liveLoan.topUpHistory.map((tp) => (
                    <div key={tp.id} className="flex flex-wrap justify-between text-[11.5px] bg-white px-3 py-2 rounded-lg border border-indigo-100">
                      <span><strong>{tp.date}</strong> · {tp.remarks} ({tp.paymentMode.toUpperCase()})</span>
                      <span className="font-mono font-bold text-indigo-700">+{formatINR(tp.amount)} → New EMI {formatINR(tp.newEmiAmount)}</span>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}

        {/* TAB 3: EMI / Due Schedule with Next-Day Auto Penalty */}
        {tab === 'schedule' && (
          <div className="border border-slate-200 rounded-xl overflow-hidden">
            <div className="px-4 py-2.5 bg-slate-50 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2 text-xs">
              <span className="font-bold text-slate-800">Amortization & Due Schedule ({liveLoan.schedule?.length || 0} installments)</span>
              <span className="text-[11px] font-semibold text-amber-700">Next-Day Auto Penalty active starting DPD ≥ 1</span>
            </div>
            <div className="overflow-x-auto max-h-[460px] overflow-y-auto">
              <table className="w-full text-xs">
                <thead className="bg-white sticky top-0 border-b border-slate-200 text-slate-500 text-left">
                  <tr>
                    <th className="py-2.5 px-3">#</th>
                    <th className="py-2.5 px-3">Due Date</th>
                    <th className="py-2.5 px-3 text-right">Opening</th>
                    <th className="py-2.5 px-3 text-right">Principal</th>
                    <th className="py-2.5 px-3 text-right">Interest</th>
                    <th className="py-2.5 px-3 text-right">Auto Penalty</th>
                    <th className="py-2.5 px-3 text-right">Paid</th>
                    <th className="py-2.5 px-3 text-right">Balance Due</th>
                    <th className="py-2.5 px-3 text-right">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {(liveLoan.schedule || []).map((row) => {
                    const penInfo = calculateNextDayPenalty(row, liveLoan.penaltyType, liveLoan.penaltyRate);
                    const paidAmt = roundMoney((row.paidPrincipal || 0) + (row.paidInterest || 0) + (row.paidPenalty || 0));
                    const balAmt = roundMoney(Math.max(0, (row.emiAmount || 0) + penInfo.penaltyAmount - paidAmt));
                    return (
                      <tr key={row.installmentNo} className={row.status === 'paid' ? 'bg-emerald-50/40' : (penInfo.dpd >= 1 ? 'bg-rose-50/40' : 'hover:bg-slate-50/70')}>
                        <td className="py-2 px-3 font-mono">{row.installmentNo}{row.isTopUpSegment ? '*' : ''}</td>
                        <td className="py-2 px-3 font-mono text-slate-600 whitespace-nowrap">
                          {row.dueDate}
                          {penInfo.dpd >= 1 && <span className="ml-1.5 text-[10.5px] font-bold text-rose-700">({penInfo.dpd}d OD)</span>}
                        </td>
                        <td className="py-2 px-3 text-right font-mono tabular-nums">{formatINRExact(row.openingBalance)}</td>
                        <td className="py-2 px-3 text-right font-mono tabular-nums">{formatINRExact(row.principalComponent)}</td>
                        <td className="py-2 px-3 text-right font-mono tabular-nums text-blue-700">{formatINRExact(row.interestComponent)}</td>
                        <td className="py-2 px-3 text-right font-mono tabular-nums text-amber-700 font-semibold">{formatINRExact(penInfo.penaltyAmount)}</td>
                        <td className="py-2 px-3 text-right font-mono tabular-nums text-emerald-700">{formatINRExact(paidAmt)}</td>
                        <td className="py-2 px-3 text-right font-mono tabular-nums font-bold">{formatINRExact(balAmt)}</td>
                        <td className={`py-2 px-3 text-right whitespace-nowrap ${statusTextClass(penInfo.dpd >= 1 && row.status !== 'paid' ? 'overdue' : row.status)}`}>
                          {formatLabel(penInfo.dpd >= 1 && row.status !== 'paid' ? 'overdue' : row.status)}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* TAB 4: Payment History */}
        {tab === 'payments' && (
          <div className="border border-slate-200 rounded-xl overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-xs">
                <thead className="bg-slate-50 border-b border-slate-200 text-slate-500 text-left">
                  <tr>
                    <th className="py-2.5 px-3">Receipt No</th>
                    <th className="py-2.5 px-3">Date</th>
                    <th className="py-2.5 px-3">Type · Mode</th>
                    <th className="py-2.5 px-3 text-right">Principal</th>
                    <th className="py-2.5 px-3 text-right">Interest</th>
                    <th className="py-2.5 px-3 text-right">Penalty/OD</th>
                    <th className="py-2.5 px-3 text-right">Paid</th>
                    <th className="py-2.5 px-3 text-right">Bal. After</th>
                    <th className="py-2.5 px-3 text-right">Print</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {loanReceipts.length === 0 ? (
                    <tr><td colSpan={9} className="py-8 text-center text-slate-500">No payments recorded for this loan yet.</td></tr>
                  ) : (
                    loanReceipts.map((r) => (
                      <tr key={r.id} className="hover:bg-slate-50/70">
                        <td className="py-2.5 px-3 font-mono font-semibold text-slate-900">{r.receiptNo}</td>
                        <td className="py-2.5 px-3 font-mono text-slate-600">{r.receiptDate}</td>
                        <td className="py-2.5 px-3">
                          <div className="font-semibold uppercase text-blue-700">{formatLabel(r.receiptType)} · {r.paymentMode}</div>
                          {r.paymentMode === 'split' && (
                            <div className="text-[10.5px] font-mono text-violet-700">Cash {formatINR(r.cashAmount || 0)} + Bank {formatINR(r.bankAmount || 0)}</div>
                          )}
                        </td>
                        <td className="py-2.5 px-3 text-right font-mono tabular-nums">{formatINRExact(r.principalSplit)}</td>
                        <td className="py-2.5 px-3 text-right font-mono tabular-nums">{formatINRExact(r.interestSplit)}</td>
                        <td className="py-2.5 px-3 text-right font-mono tabular-nums text-amber-700">{formatINRExact((r.penaltySplit || 0) + (r.bounceSplit || 0))}</td>
                        <td className="py-2.5 px-3 text-right font-mono tabular-nums font-bold text-emerald-700">{formatINRExact(r.amountReceived)}</td>
                        <td className="py-2.5 px-3 text-right font-mono tabular-nums">{formatINRExact(r.balanceAfter ?? liveLoan.outstandingPrincipal)}</td>
                        <td className="py-2.5 px-3 text-right">
                          <button type="button" onClick={() => onOpenReceipt?.(r)} className="text-blue-600 hover:text-blue-800 font-semibold cursor-pointer">Print</button>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* TAB 5: Call & Follow-Up History */}
        {tab === 'followups' && (
          <div className="space-y-4 text-xs">
            <form onSubmit={handleAddFollowup} className="p-4 rounded-xl bg-blue-50/60 border border-blue-200 space-y-3">
              <div className="font-bold text-blue-900">Quick Add Call / Follow-Up Note</div>
              <div className="grid grid-cols-1 sm:grid-cols-4 gap-2.5">
                <Field label="Channel">
                  <select className={inputCls} value={fuChannel} onChange={(e) => setFuChannel(e.target.value)}>
                    <option value="call">Phone Call</option>
                    <option value="whatsapp">WhatsApp</option>
                    <option value="visit">Field Visit</option>
                    <option value="sms">SMS</option>
                  </select>
                </Field>
                <Field label="Status">
                  <select className={inputCls} value={fuStatus} onChange={(e) => setFuStatus(e.target.value)}>
                    <option value="promised">Promised (PTP)</option>
                    <option value="contacted">Contacted</option>
                    <option value="no_answer">No Answer</option>
                    <option value="escalated">Escalated</option>
                  </select>
                </Field>
                <Field label="PTP Date">
                  <input type="date" className={inputCls} value={fuPtpDate} onChange={(e) => setFuPtpDate(e.target.value)} />
                </Field>
                <Field label="PTP Amount (₹)">
                  <input type="number" className={inputCls} placeholder="e.g. 5000" value={fuPtpAmount} onChange={(e) => setFuPtpAmount(e.target.value)} />
                </Field>
              </div>
              <div className="flex flex-col sm:flex-row gap-2">
                <input
                  className={`${inputCls} flex-1`}
                  placeholder="Enter call summary, customer promise, or visit remarks..."
                  value={fuNotes}
                  onChange={(e) => setFuNotes(e.target.value)}
                />
                <button type="submit" disabled={savingFu} className={primaryBtnCls}>
                  <Plus className="w-4 h-4" />
                  Add Note
                </button>
              </div>
            </form>

            <div className="space-y-2">
              {loanFollowups.length === 0 ? (
                <div className="py-8 text-center text-slate-500 border border-dashed border-slate-200 rounded-xl">No follow-up logs yet for this loan.</div>
              ) : (
                loanFollowups.map((f) => (
                  <div key={f.id} className="p-3 rounded-xl bg-white border border-slate-200 flex flex-wrap items-start justify-between gap-2">
                    <div className="space-y-0.5">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-bold text-slate-900 uppercase text-[11px]">{f.channel}</span>
                        <span className={statusTextClass(f.status || 'promised')}>{formatLabel(f.status || 'promised')}</span>
                        <span className="text-[11px] text-slate-500 font-mono">{f.createdAt} · by {f.createdBy}</span>
                      </div>
                      <div className="text-slate-700">{f.notes}</div>
                    </div>
                    {f.ptpDate && (
                      <div className="text-right font-mono text-[11px] bg-amber-50 border border-amber-200 px-2.5 py-1 rounded-lg text-amber-800">
                        PTP: {f.ptpDate}{f.ptpAmount ? ` · ${formatINR(f.ptpAmount)}` : ''}
                      </div>
                    )}
                  </div>
                ))
              )}
            </div>
          </div>
        )}
      </div>

      {/* Letters & PDF Modal */}
      {letterModal && (
        <LoanLettersModal
          initialDoc={letterModal}
          loan={liveLoan}
          customer={cust}
          company={data?.company}
          branch={branch}
          seizures={loanSeizures}
          onClose={() => setLetterModal(null)}
        />
      )}

      {/* Top-Up Loan Modal */}
      <Modal
        open={topUpOpen}
        title={`Top-Up Loan · ${liveLoan.loanNo}`}
        subtitle="Adds extra principal, recalculates remaining EMI schedule, and posts a double-entry disbursement voucher"
        maxWidth="max-w-xl"
        onClose={() => setTopUpOpen(false)}
      >
        <form onSubmit={handleSubmitTopUp} className="space-y-3 text-xs">
          <div className="grid grid-cols-2 gap-3 p-3 rounded-xl bg-blue-50 border border-blue-200">
            <div><span className="text-blue-700 block text-[10.5px]">Current Principal Balance</span><strong className="font-mono text-sm text-blue-950">{formatINRExact(liveLoan.outstandingPrincipal)}</strong></div>
            <div><span className="text-blue-700 block text-[10.5px]">Current EMI</span><strong className="font-mono text-sm text-blue-950">{formatINRExact(liveLoan.emiAmount)}</strong></div>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <Field label="Top-Up Amount (₹)" required>
              <input type="number" min="100" step="100" required className={inputCls} value={topUpForm.topUpAmount} onChange={(e) => setTopUpForm({ ...topUpForm, topUpAmount: e.target.value })} />
            </Field>
            <Field label="Disbursement Mode">
              <select className={inputCls} value={topUpForm.paymentMode} onChange={(e) => setTopUpForm({ ...topUpForm, paymentMode: e.target.value })}>
                <option value="bank">Bank / UPI (HDFC A/c)</option>
                <option value="cash">Cash-in-Hand</option>
              </select>
            </Field>
            <Field label="New Annual Rate (%)">
              <input type="number" min="0" step="0.25" className={inputCls} value={topUpForm.newAnnualRate} onChange={(e) => setTopUpForm({ ...topUpForm, newAnnualRate: e.target.value })} />
            </Field>
            <Field label="Remaining Tenure (Installments)">
              <input type="number" min="1" max="240" className={inputCls} value={topUpForm.newTenure} onChange={(e) => setTopUpForm({ ...topUpForm, newTenure: e.target.value })} />
            </Field>
            <Field label="Interest Method">
              <select className={inputCls} value={topUpForm.interestType} onChange={(e) => setTopUpForm({ ...topUpForm, interestType: e.target.value })}>
                <option value="flat">Flat</option>
                <option value="reducing">Reducing</option>
              </select>
            </Field>
            <Field label="Interest Timing">
              <select className={inputCls} value={topUpForm.interestTiming} onChange={(e) => setTopUpForm({ ...topUpForm, interestTiming: e.target.value })}>
                <option value="post">Post-Interest</option>
                <option value="pre">Pre-Interest</option>
              </select>
            </Field>
          </div>
          <Field label="Remarks">
            <input className={inputCls} placeholder="e.g. Festival / vehicle repair top-up" value={topUpForm.remarks} onChange={(e) => setTopUpForm({ ...topUpForm, remarks: e.target.value })} />
          </Field>

          {topUpPreview && (
            <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 grid grid-cols-3 gap-2 text-center">
              <div><div className="text-[10px] text-emerald-700">New Balance</div><div className="font-mono font-extrabold text-emerald-950">{formatINR(topUpPreview.newOutstandingPrincipal)}</div></div>
              <div><div className="text-[10px] text-emerald-700">New EMI</div><div className="font-mono font-extrabold text-emerald-950">{formatINR(topUpPreview.newEmiAmount)}</div></div>
              <div><div className="text-[10px] text-emerald-700">Maturity</div><div className="font-mono font-bold text-emerald-900">{topUpPreview.maturityDate}</div></div>
            </div>
          )}

          <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
            <button type="button" onClick={() => setTopUpOpen(false)} className={secondaryBtnCls}>Cancel</button>
            <button type="submit" disabled={savingTopUp} className={primaryBtnCls}>
              <TrendingUp className="w-4 h-4" /> Confirm Top-Up
            </button>
          </div>
        </form>
      </Modal>

      {/* Re-Loan Confirmation Modal */}
      <Modal
        open={reLoanOpen}
        title={`Re-Loan / Refinance · ${liveLoan.loanNo}`}
        subtitle="Closes this loan cleanly and opens Loan Entry pre-filled with the same Customer ID and asset details"
        maxWidth="max-w-md"
        onClose={() => setReLoanOpen(false)}
      >
        <form onSubmit={handleConfirmReLoan} className="space-y-3 text-xs">
          <div className="p-3.5 rounded-xl bg-violet-50 border border-violet-200 space-y-1.5">
            <div className="flex justify-between"><span>Principal to Settle</span><span className="font-mono font-bold">{formatINRExact(liveLoan.outstandingPrincipal)}</span></div>
            <div className="flex justify-between"><span>Est. Accrued Interest</span><span className="font-mono font-semibold">{formatINRExact(Math.min(liveLoan.outstandingInterest || 0, roundMoney((liveLoan.emiAmount || 0) * 0.2)))}</span></div>
            <div className="flex justify-between"><span>Penalty / Bounce</span><span className="font-mono font-semibold">{formatINRExact((liveLoan.odPenaltyDue || 0) + (liveLoan.bounceChargesDue || 0))}</span></div>
          </div>
          <Field label="Settlement Mode">
            <select className={inputCls} value={reLoanMode} onChange={(e) => setReLoanMode(e.target.value)}>
              <option value="bank_transfer">Bank / UPI Transfer</option>
              <option value="cash">Cash-in-Hand</option>
            </select>
          </Field>
          <Field label="Remarks">
            <input className={inputCls} placeholder="Reason for refinance / renewal..." value={reLoanRemarks} onChange={(e) => setReLoanRemarks(e.target.value)} />
          </Field>
          <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
            <button type="button" onClick={() => setReLoanOpen(false)} className={secondaryBtnCls}>Cancel</button>
            <button type="submit" disabled={savingReLoan} className={primaryBtnCls}>
              <RefreshCw className="w-4 h-4" /> Close & Start Re-Loan
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}

function loanSeizureStatus(sz) {
  return sz?.status || 'in_yard';
}

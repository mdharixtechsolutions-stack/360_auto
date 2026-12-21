import React, { useEffect, useMemo, useState } from 'react';
import { ReceiptIndianRupee, Banknote, Smartphone, SplitSquareHorizontal, QrCode, CheckCircle2 } from 'lucide-react';
import { QRCodeSVG } from 'qrcode.react';
import { Modal } from './ui/DataWidgets.jsx';
import { Field, inputCls, secondaryBtnCls, successBtnCls } from './ui/Primitives.jsx';
import { api } from '../services/api.js';
import {
  allocateReceiptPayment,
  buildUpiUri,
  calculateNextDayPenalty,
  calculateSettlementQuote,
  formatINR,
  formatINRExact,
  roundMoney,
  validateSplitAmounts,
} from '../utils/financeEngine.js';
import { generateClientUuid, queueOfflineAction } from '../utils/offlineSync.js';

export default function CollectPaymentModal({
  open,
  initialLoan,
  data,
  onClose,
  onRefresh,
  onToast,
  onRequireAuth,
  onReceiptCreated,
}) {
  const activeLoans = useMemo(
    () => (data?.loans || []).filter((l) => ['active', 'overdue', 'seized'].includes(l.status)),
    [data?.loans]
  );

  const [selectedLoanId, setSelectedLoanId] = useState(initialLoan?.id || '');
  const [loanSearch, setLoanSearch] = useState('');
  const [receiptType, setReceiptType] = useState('emi'); // 'emi' (Due Payment) | 'settlement'
  const [settlementPct, setSettlementPct] = useState(String(data?.settings?.defaultSettlementPct ?? data?.company?.defaultSettlementPct ?? 2.5));
  const [receiptDate, setReceiptDate] = useState(new Date().toISOString().slice(0, 10));
  const [amountReceived, setAmountReceived] = useState('');
  const [paymentMode, setPaymentMode] = useState('upi');
  const [cashAmount, setCashAmount] = useState('');
  const [bankAmount, setBankAmount] = useState('');
  const [waiverAmount, setWaiverAmount] = useState('0');
  const [remarks, setRemarks] = useState('');
  const [busy, setBusy] = useState(false);

  const loan = useMemo(() => {
    if (initialLoan) {
      return (data?.loans || []).find((l) => l.id === initialLoan.id) || initialLoan;
    }
    return (data?.loans || []).find((l) => l.id === selectedLoanId) || activeLoans[0] || null;
  }, [initialLoan, selectedLoanId, data?.loans, activeLoans]);

  const customer = loan ? data?.customers?.find((c) => c.id === loan.customerId) : null;
  const nextInst = loan?.schedule?.find((r) => r.status !== 'paid');

  const autoPenalty = useMemo(() => {
    if (!loan || !nextInst) return 0;
    return calculateNextDayPenalty(nextInst, loan.penaltyType, loan.penaltyRate).penaltyAmount;
  }, [loan, nextInst]);

  const totalPenaltyDue = roundMoney((loan?.odPenaltyDue || 0) + autoPenalty);

  const dueAmount = useMemo(() => {
    if (!loan) return 0;
    return roundMoney(
      (nextInst
        ? Math.max(0, nextInst.principalComponent - (nextInst.paidPrincipal || 0) + nextInst.interestComponent - (nextInst.paidInterest || 0))
        : loan.emiAmount || 0)
        + totalPenaltyDue
        + (loan.bounceChargesDue || 0)
        - (Number(waiverAmount) || 0)
    );
  }, [loan, nextInst, totalPenaltyDue, waiverAmount]);

  const alreadyPaidAmount = useMemo(() => {
    if (!loan) return 0;
    return roundMoney(
      (data?.receipts || [])
        .filter((r) => r.loanId === loan.id)
        .reduce((s, r) => s + (Number(r.amountReceived) || 0), 0)
    );
  }, [loan, data?.receipts]);

  const settlementQuote = useMemo(() => {
    if (!loan) return null;
    return calculateSettlementQuote({
      totalLoanAmount: loan.totalPayable || loan.principalAmount,
      alreadyPaid: alreadyPaidAmount,
      outstandingPrincipal: loan.outstandingPrincipal,
      settlementPct: Number(settlementPct) || 0,
      penaltyDue: totalPenaltyDue + (loan.bounceChargesDue || 0),
      waiver: Number(waiverAmount) || 0,
    });
  }, [loan, alreadyPaidAmount, settlementPct, totalPenaltyDue, waiverAmount]);

  useEffect(() => {
    if (open) {
      setSelectedLoanId(initialLoan?.id || activeLoans[0]?.id || '');
      setLoanSearch('');
      setReceiptType('emi');
      setSettlementPct(String(data?.settings?.defaultSettlementPct ?? data?.company?.defaultSettlementPct ?? 2.5));
      setReceiptDate(new Date().toISOString().slice(0, 10));
      setAmountReceived('');
      setPaymentMode('upi');
      setCashAmount('');
      setBankAmount('');
      setWaiverAmount('0');
      setRemarks('');
    }
  }, [open, initialLoan?.id, data?.settings?.defaultSettlementPct, data?.company?.defaultSettlementPct]);

  const defaultDueForMode = receiptType === 'settlement' ? (settlementQuote?.finalSettlementAmount || 0) : Math.max(0, dueAmount);
  const effectiveAmount = amountReceived === '' ? defaultDueForMode : Number(amountReceived) || 0;

  // Keep split helper synced nicely when switching to split mode
  const handleModeChange = (mode) => {
    setPaymentMode(mode);
    if (mode === 'split' && effectiveAmount > 0 && cashAmount === '' && bankAmount === '') {
      const halfCash = Math.floor(effectiveAmount / 2);
      setCashAmount(String(halfCash));
      setBankAmount(String(roundMoney(effectiveAmount - halfCash)));
    }
  };

  const splitCheck = useMemo(
    () => validateSplitAmounts(paymentMode, effectiveAmount, cashAmount, bankAmount),
    [paymentMode, effectiveAmount, cashAmount, bankAmount]
  );

  const allocPreview = useMemo(() => {
    if (!loan) return null;
    return allocateReceiptPayment({
      amountReceived: effectiveAmount,
      bounceDue: loan.bounceChargesDue || 0,
      penaltyDue: loan.odPenaltyDue || 0,
      interestDue: nextInst ? roundMoney(Math.max(0, nextInst.interestComponent - (nextInst.paidInterest || 0))) : loan.outstandingInterest || 0,
      principalDue: nextInst ? roundMoney(Math.max(0, nextInst.principalComponent - (nextInst.paidPrincipal || 0))) : loan.outstandingPrincipal || 0,
      rebateWaiver: Number(waiverAmount) || 0,
    });
  }, [loan, nextInst, effectiveAmount, waiverAmount]);

  const matchingLoans = useMemo(() => {
    const q = loanSearch.trim().toLowerCase();
    if (!q) return activeLoans;
    return activeLoans.filter((l) => {
      const c = data?.customers?.find((x) => x.id === l.customerId);
      return (
        l.id.toLowerCase().includes(q)
        || l.loanNo.toLowerCase().includes(q)
        || (l.customerId || '').toLowerCase().includes(q)
        || (c?.fullName || '').toLowerCase().includes(q)
        || (c?.phone || '').toLowerCase().includes(q)
        || (l.vehicle?.regNo || '').toLowerCase().includes(q)
      );
    });
  }, [activeLoans, loanSearch, data?.customers]);

  const qrAmount = paymentMode === 'split' ? splitCheck.bank : effectiveAmount;
  const upiUri = buildUpiUri({
    upiId: data?.company?.upiId,
    payeeName: data?.company?.name,
    amount: qrAmount > 0 ? qrAmount : effectiveAmount,
    note: `${loan?.loanNo || 'EMI'} Payment`,
  });

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!loan) return onToast('Select a loan account first.', 'error');
    if (effectiveAmount <= 0) return onToast('Enter a positive payment amount.', 'error');
    if (!splitCheck.valid) return onToast(splitCheck.error, 'error');

    const payload = {
      loanId: loan.id,
      receiptType,
      settlementPct: receiptType === 'settlement' ? Number(settlementPct) || 0 : undefined,
      receiptDate,
      paymentMode,
      amountReceived: effectiveAmount,
      cashAmount: paymentMode === 'split' ? splitCheck.cash : undefined,
      bankAmount: paymentMode === 'split' ? splitCheck.bank : undefined,
      waiverAmount: Number(waiverAmount) || 0,
      remarks,
      clientUuid: generateClientUuid(),
    };
    payload.client_uuid = payload.clientUuid;

    if (typeof navigator !== 'undefined' && !navigator.onLine) {
      await queueOfflineAction({
        actionType: 'receipt', payload, summaryLabel: `${loan.loanNo} · ${formatINR(effectiveAmount)}`,
        branchId: data?.activeBranchId, bookType: data?.bookType, userId: data?.user?.id,
      });
      onToast(`Saved offline for ${loan.loanNo} — will auto-sync when online.`);
      await onRefresh?.();
      onClose();
      return;
    }

    setBusy(true);
    try {
      const res = await api.post('/receipts', payload);
      if (res.pendingApproval) {
        onToast(res.message || 'Backdated receipt queued for Superadmin approval.');
        await onRefresh();
        onClose();
        return;
      }
      onToast(`Receipt ${res.receipt.receiptNo} saved & posted to On-Day Collections.`);
      await onRefresh();
      onClose();
      onReceiptCreated?.(res.receipt);
    } catch (err) {
      if (err.status === 401) {
        onRequireAuth?.();
      } else if (!err.status) {
        await queueOfflineAction({
          actionType: 'receipt', payload, summaryLabel: `${loan.loanNo} · ${formatINR(effectiveAmount)}`,
          branchId: data?.activeBranchId, bookType: data?.bookType, userId: data?.user?.id,
        });
        onToast('Network unreachable — queued locally for sync.');
        onClose();
      } else {
        onToast(err.message, 'error');
      }
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal
      open={open}
      title={loan ? `Collect Payment · ${loan.loanNo}` : 'Collect Payment / Generate Receipt'}
      subtitle={customer ? `${customer.fullName} (${customer.id}) · ${customer.phone}` : 'Select loan account, choose Cash / Bank / Split mode & generate receipt'}
      maxWidth="max-w-3xl"
      onClose={onClose}
      footer={
        <>
          <div className="mr-auto text-xs font-mono text-slate-600">
            Net Pay: <strong className="text-emerald-700">{formatINRExact(effectiveAmount)}</strong>
            {paymentMode === 'split' && (
              <span className={`ml-2 ${splitCheck.valid ? 'text-emerald-700' : 'text-rose-700 font-bold'}`}>
                ({splitCheck.valid ? 'Split matched' : `Diff: ${formatINRExact(splitCheck.cash + splitCheck.bank - effectiveAmount)}`})
              </span>
            )}
          </div>
          <button type="button" onClick={onClose} className={secondaryBtnCls}>Cancel</button>
          <button type="submit" form="collect-payment-form" disabled={busy || !loan || !splitCheck.valid} className={successBtnCls}>
            <ReceiptIndianRupee className="w-4 h-4" />
            {busy ? 'Generating...' : 'Confirm & Issue Receipt'}
          </button>
        </>
      }
    >
      <form id="collect-payment-form" onSubmit={handleSubmit} className="space-y-4">
        {!initialLoan && (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 p-3.5 rounded-xl bg-slate-50 border border-slate-200">
            <Field label="Filter Loan / Customer">
              <input className={inputCls} placeholder="Name, Mobile, Loan No, Reg..." value={loanSearch} onChange={(e) => setLoanSearch(e.target.value)} />
            </Field>
            <Field label="Select Loan Account" required>
              <select className={inputCls} value={loan?.id || ''} onChange={(e) => { setSelectedLoanId(e.target.value); setAmountReceived(''); }} required>
                {matchingLoans.map((l) => {
                  const c = data?.customers?.find((x) => x.id === l.customerId);
                  return (
                    <option key={l.id} value={l.id}>{l.loanNo} · {c?.fullName} ({formatINR(l.emiAmount)})</option>
                  );
                })}
              </select>
            </Field>
          </div>
        )}

        {loan && (
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 text-xs">
            <div className="p-2.5 rounded-xl bg-blue-50 border border-blue-100">
              <div className="text-[10.5px] font-semibold text-blue-700">Bal. Principal</div>
              <div className="font-mono font-extrabold text-sm text-blue-950">{formatINR(loan.outstandingPrincipal)}</div>
            </div>
            <div className="p-2.5 rounded-xl bg-emerald-50 border border-emerald-100">
              <div className="text-[10.5px] font-semibold text-emerald-700">{loan.repaymentType === 'interest_only' ? 'Monthly Int.' : 'Current EMI'}</div>
              <div className="font-mono font-extrabold text-sm text-emerald-950">{formatINR(loan.emiAmount)}</div>
            </div>
            <div className="p-2.5 rounded-xl bg-amber-50 border border-amber-100">
              <div className="text-[10.5px] font-semibold text-amber-700">Penalty / OD</div>
              <div className="font-mono font-extrabold text-sm text-amber-950">{formatINR(loan.odPenaltyDue || 0)}</div>
            </div>
            <div className="p-2.5 rounded-xl bg-rose-50 border border-rose-100">
              <div className="text-[10.5px] font-semibold text-rose-700">Total Due Now</div>
              <div className="font-mono font-extrabold text-sm text-rose-950">{formatINR(dueAmount)}</div>
            </div>
          </div>
        )}

        {/* Due Payment vs Settlement toggle */}
        <div className="flex flex-wrap items-center justify-between gap-2 bg-slate-100 p-1 rounded-xl">
          <div className="flex items-center gap-1">
            {[
              ['emi', 'Due Payment'],
              ['settlement', 'Settlement / Closure'],
            ].map(([val, lbl]) => (
              <button
                key={val}
                type="button"
                onClick={() => { setReceiptType(val); setAmountReceived(''); }}
                className={`px-3.5 py-1.5 text-xs font-bold rounded-lg cursor-pointer ${
                  receiptType === val ? 'bg-white text-blue-700 shadow-xs' : 'text-slate-600'
                }`}
              >
                {lbl}
              </button>
            ))}
          </div>
          {receiptType === 'settlement' && (
            <div className="flex items-center gap-1.5 px-2 text-xs">
              <span className="font-semibold text-slate-600">Settlement %</span>
              <input
                type="number"
                step="0.1"
                className="w-16 px-2 py-1 text-xs font-mono font-bold bg-white border border-slate-200 rounded-lg"
                value={settlementPct}
                onChange={(e) => { setSettlementPct(e.target.value); setAmountReceived(''); }}
              />
            </div>
          )}
        </div>

        {receiptType === 'settlement' && settlementQuote && (
          <div className="grid grid-cols-2 sm:grid-cols-6 gap-2 text-xs bg-indigo-50/70 border border-indigo-200 rounded-xl p-3">
            <div><div className="text-[10px] text-indigo-700">Total Loan</div><div className="font-mono font-bold">{formatINR(settlementQuote.totalLoanAmount)}</div></div>
            <div><div className="text-[10px] text-indigo-700">Already Paid</div><div className="font-mono font-bold text-emerald-700">{formatINR(settlementQuote.alreadyPaid)}</div></div>
            <div><div className="text-[10px] text-indigo-700">Bal. Principal</div><div className="font-mono font-bold">{formatINR(settlementQuote.balancePrincipal)}</div></div>
            <div><div className="text-[10px] text-indigo-700">Int ({settlementQuote.settlementPct}%)</div><div className="font-mono font-bold text-blue-700">{formatINR(settlementQuote.settlementInterest)}</div></div>
            <div><div className="text-[10px] text-indigo-700">Penalty/Bounce</div><div className="font-mono font-bold text-amber-700">{formatINR(settlementQuote.penaltyDue)}</div></div>
            <div><div className="text-[10px] text-indigo-700">Final Settle</div><div className="font-mono font-extrabold text-rose-700">{formatINR(settlementQuote.finalSettlementAmount)}</div></div>
          </div>
        )}

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
          <div className="lg:col-span-8 space-y-3.5">
            <div className="space-y-1.5">
              <div className="text-xs font-bold text-slate-700">Payment Mode</div>
              <div className="grid grid-cols-3 gap-2">
                {[
                  ['cash', 'Cash', Banknote, 'bg-teal-600 text-white border-teal-600'],
                  ['upi', 'Bank / UPI', Smartphone, 'bg-sky-600 text-white border-sky-600'],
                  ['split', 'Split (Cash+Bank)', SplitSquareHorizontal, 'bg-violet-600 text-white border-violet-600'],
                ].map(([val, label, Icon, activeCls]) => (
                  <button
                    key={val}
                    type="button"
                    onClick={() => handleModeChange(val)}
                    className={`flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-xl border transition-colors cursor-pointer ${
                      paymentMode === val ? activeCls : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50'
                    }`}
                  >
                    <Icon className="w-3.5 h-3.5 shrink-0" />
                    <span className="truncate">{label}</span>
                  </button>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
              <Field label="Amount Received (₹)" required hint={`Calc: ${formatINR(defaultDueForMode)}`}>
                <input
                  type="number"
                  step="0.01"
                  className={inputCls}
                  placeholder={String(dueAmount)}
                  value={amountReceived}
                  onChange={(e) => setAmountReceived(e.target.value)}
                />
              </Field>
              <Field label="Penalty Waiver (₹)">
                <input type="number" step="0.01" className={inputCls} value={waiverAmount} onChange={(e) => setWaiverAmount(e.target.value)} />
              </Field>
              <Field label="Receipt Date">
                <input type="date" className={inputCls} value={receiptDate} onChange={(e) => setReceiptDate(e.target.value)} />
              </Field>
              <div className="flex items-end">
                <button
                  type="button"
                  onClick={() => {
                    setAmountReceived(String(defaultDueForMode));
                    if (paymentMode === 'split') {
                      const half = Math.floor(defaultDueForMode / 2);
                      setCashAmount(String(half));
                      setBankAmount(String(roundMoney(defaultDueForMode - half)));
                    }
                  }}
                  className={`${secondaryBtnCls} w-full justify-center`}
                >
                  <CheckCircle2 className="w-3.5 h-3.5" /> Fill
                </button>
              </div>
            </div>
            {receiptDate < new Date().toISOString().slice(0, 10) && data?.user?.roleSlug !== 'superadmin' && (
              <div className="text-[11px] font-semibold text-amber-800 bg-amber-50 border border-amber-200 rounded-xl px-3 py-1.5">
                Backdated entry lock: receipts dated before today are routed to Superadmin Approvals with audit tracking.
              </div>
            )}

            {paymentMode === 'split' && (
              <div className="p-3.5 rounded-xl bg-violet-50/70 border border-violet-200 space-y-2.5">
                <div className="flex items-center justify-between text-xs font-bold text-violet-900">
                  <span>Split Payment Breakdown (Must equal {formatINRExact(effectiveAmount)})</span>
                  {!splitCheck.valid && <span className="text-rose-700 font-semibold">{splitCheck.error}</span>}
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <Field label="Cash Portion (₹)" required>
                    <input
                      type="number"
                      step="0.01"
                      className={inputCls}
                      value={cashAmount}
                      onChange={(e) => {
                        const v = e.target.value;
                        setCashAmount(v);
                        if (effectiveAmount > 0 && v !== '') {
                          setBankAmount(String(Math.max(0, roundMoney(effectiveAmount - Number(v)))));
                        }
                      }}
                    />
                  </Field>
                  <Field label="Bank / UPI Portion (₹)" required>
                    <input
                      type="number"
                      step="0.01"
                      className={inputCls}
                      value={bankAmount}
                      onChange={(e) => setBankAmount(e.target.value)}
                    />
                  </Field>
                </div>
              </div>
            )}

            <Field label="Remarks / Reference No">
              <input className={inputCls} placeholder="UTR ref, partial note, or collector remark..." value={remarks} onChange={(e) => setRemarks(e.target.value)} />
            </Field>

            {allocPreview && (
              <div className="bg-slate-50 border border-slate-200 rounded-xl p-3 grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs">
                <div><div className="text-[10.5px] text-slate-500">Principal</div><div className="font-mono font-bold text-slate-900">{formatINRExact(allocPreview.principalSplit)}</div></div>
                <div><div className="text-[10.5px] text-slate-500">Interest</div><div className="font-mono font-bold text-blue-700">{formatINRExact(allocPreview.interestSplit)}</div></div>
                <div><div className="text-[10.5px] text-slate-500">Penalty / OD</div><div className="font-mono font-bold text-amber-700">{formatINRExact(allocPreview.penaltySplit)}</div></div>
                <div><div className="text-[10.5px] text-slate-500">Bounce / Adv.</div><div className="font-mono font-bold text-rose-700">{formatINRExact(allocPreview.bounceSplit + allocPreview.advanceCredit)}</div></div>
              </div>
            )}
          </div>

          <div className="lg:col-span-4 bg-sky-50 border border-sky-200 rounded-2xl p-4 flex flex-col items-center justify-center text-center">
            <div className="flex items-center gap-1.5 text-xs font-bold text-sky-900 mb-2">
              <QrCode className="w-4 h-4" />
              {paymentMode === 'split' ? 'QR for Bank Portion' : (paymentMode === 'cash' ? 'Cash Mode (UPI Ref)' : 'Company UPI QR')}
            </div>
            <div className="bg-white p-2.5 rounded-xl border border-sky-200">
              {data?.company?.paymentQrImage ? (
                <img src={data.company.paymentQrImage} alt="UPI QR Code" className="w-[122px] h-[122px] object-contain rounded-lg" />
              ) : (
                <QRCodeSVG value={upiUri} size={118} fgColor="#0F172A" bgColor="#FFFFFF" />
              )}
            </div>
            <div className="text-sm font-extrabold font-mono text-sky-950 mt-2">{formatINRExact(qrAmount > 0 ? qrAmount : 0)}</div>
            <div className="text-[10.5px] font-mono text-sky-700 mt-0.5 truncate max-w-full">{data?.company?.upiId || '360auto@upi'}</div>
            <div className="text-[10px] text-slate-500 mt-1">
              {data?.company?.paymentQrImage ? 'Uploaded Company QR Code' : 'Dynamic UPI QR Code'}
            </div>
          </div>
        </div>
      </form>
    </Modal>
  );
}

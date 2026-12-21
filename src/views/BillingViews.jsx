import React, { useMemo, useState } from 'react';
import {
  Search,
  ReceiptIndianRupee,
  FileCheck2,
  Printer,
  QrCode,
  Banknote,
  Smartphone,
  SplitSquareHorizontal,
  Plus,
} from 'lucide-react';
import { QRCodeSVG } from 'qrcode.react';
import {
  PageHeader,
  SectionCard,
  Field,
  inputCls,
  primaryBtnCls,
  successBtnCls,
  secondaryBtnCls,
} from '../components/ui/Primitives.jsx';
import { api } from '../services/api.js';
import { getVehicleCondition, normalizeSearchText } from '../utils/vehicleCondition.js';
import {
  allocateReceiptPayment,
  calculateForeclosureQuote,
  formatINR,
  formatINRExact,
  buildUpiUri,
  roundMoney,
  validateSplitAmounts,
} from '../utils/financeEngine.js';

export default function BillingViews({ data, onRefresh, onToast, onRequireAuth, onOpenReceipt, onOpenCollectPayment }) {
  const [collectionSearch, setCollectionSearch] = useState('');
  const [searchText, setSearchText] = useState('');
  const [selectedLoanId, setSelectedLoanId] = useState(data.loans.find((l) => ['active', 'overdue'].includes(l.status))?.id || '');
  const [amountReceived, setAmountReceived] = useState('');
  const [paymentMode, setPaymentMode] = useState('upi');
  const [cashAmount, setCashAmount] = useState('');
  const [bankAmount, setBankAmount] = useState('');
  const [waiverAmount, setWaiverAmount] = useState('0');
  const [remarks, setRemarks] = useState('');
  const [fcChargePct, setFcChargePct] = useState('4');
  const [fcWaiver, setFcWaiver] = useState('0');
  const [busy, setBusy] = useState(false);

  const today = new Date().toISOString().slice(0, 10);
  const todayReceipts = useMemo(
    () => data.receipts.filter((r) => r.receiptDate === today),
    [data.receipts, today]
  );

  // Accurate split leg totals matching server summary
  const todayCash = useMemo(
    () => roundMoney(todayReceipts.reduce((s, r) => s + (r.paymentMode === 'cash' ? r.amountReceived : r.paymentMode === 'split' ? (r.cashAmount || 0) : 0), 0)),
    [todayReceipts]
  );
  const todayUpiBank = useMemo(
    () => roundMoney(todayReceipts.reduce((s, r) => s + (r.paymentMode === 'cash' ? 0 : r.paymentMode === 'split' ? (r.bankAmount || 0) : r.amountReceived), 0)),
    [todayReceipts]
  );
  const todaySplitTotal = useMemo(
    () => roundMoney(todayReceipts.filter((r) => r.paymentMode === 'split').reduce((s, r) => s + (r.amountReceived || 0), 0)),
    [todayReceipts]
  );
  const todayTotal = roundMoney(todayReceipts.reduce((s, r) => s + (r.amountReceived || 0), 0));

  const filteredCollections = useMemo(() => {
    const q = normalizeSearchText(collectionSearch.trim());
    if (!q) return todayReceipts;
    return todayReceipts.filter((r) => {
      const cust = data.customers.find((c) => c.id === r.customerId);
      const ln = data.loans.find((l) => l.id === r.loanId);
      return [r.receiptNo, r.customerId, cust?.fullName, cust?.phone, ln?.loanNo, r.paymentMode]
        .some((value) => normalizeSearchText(value).includes(q));
    });
  }, [todayReceipts, collectionSearch, data.customers, data.loans]);

  const searchableLoans = useMemo(() => {
    const q = normalizeSearchText(searchText.trim());
    return data.loans
      .filter((l) => ['active', 'overdue', 'seized'].includes(l.status))
      .filter((l) => {
        if (!q) return true;
        const cust = data.customers.find((c) => c.id === l.customerId);
        return [
          l.id, l.loanNo, l.customerId, l.vehicle?.regNo, l.vehicle?.previousOwner,
          l.vehicle?.rcNo, l.vehicle?.proformaInvoiceNo, getVehicleCondition(l),
          l.mortgage?.pattaNo, cust?.code, cust?.fullName, cust?.phone,
        ].some((value) => normalizeSearchText(value).includes(q));
      });
  }, [data.loans, data.customers, searchText]);

  const loan = data.loans.find((l) => l.id === selectedLoanId) || searchableLoans[0] || null;
  const customer = data.customers.find((c) => c.id === loan?.customerId);
  const nextInst = loan?.schedule?.find((r) => r.status !== 'paid');

  const dueAmount = loan
    ? roundMoney(
        (nextInst ? Math.max(0, nextInst.principalComponent - nextInst.paidPrincipal + nextInst.interestComponent - nextInst.paidInterest) : loan.emiAmount)
        + (loan.odPenaltyDue || 0)
        + (loan.bounceChargesDue || 0)
      )
    : 0;

  const effectiveAmount = amountReceived === '' ? dueAmount : Number(amountReceived) || 0;
  const splitCheck = useMemo(
    () => validateSplitAmounts(paymentMode, effectiveAmount, cashAmount, bankAmount),
    [paymentMode, effectiveAmount, cashAmount, bankAmount]
  );

  const splitPreview = useMemo(() => {
    if (!loan) return null;
    return allocateReceiptPayment({
      amountReceived: effectiveAmount,
      bounceDue: loan.bounceChargesDue || 0,
      penaltyDue: loan.odPenaltyDue || 0,
      interestDue: nextInst ? roundMoney(Math.max(0, nextInst.interestComponent - nextInst.paidInterest)) : loan.outstandingInterest,
      principalDue: nextInst ? roundMoney(Math.max(0, nextInst.principalComponent - nextInst.paidPrincipal)) : loan.outstandingPrincipal,
      rebateWaiver: Number(waiverAmount) || 0,
    });
  }, [loan, nextInst, effectiveAmount, waiverAmount]);

  const fcQuote = useMemo(() => {
    if (!loan) return null;
    return calculateForeclosureQuote({
      outstandingPrincipal: loan.outstandingPrincipal,
      accruedInterest: Math.min(loan.outstandingInterest, roundMoney(loan.emiAmount * 0.2)),
      foreclosureChargePct: Number(fcChargePct) || 0,
      odPenaltyDue: loan.odPenaltyDue || 0,
      bounceDue: loan.bounceChargesDue || 0,
      rebateWaiver: Number(fcWaiver) || 0,
    });
  }, [loan, fcChargePct, fcWaiver]);

  const upiUri = buildUpiUri({
    upiId: data.company?.upiId,
    payeeName: data.company?.name,
    amount: paymentMode === 'split' ? splitCheck.bank : effectiveAmount,
    note: `${loan?.loanNo || 'EMI'} Payment`,
  });

  const handleModeChange = (mode) => {
    setPaymentMode(mode);
    if (mode === 'split' && effectiveAmount > 0 && cashAmount === '' && bankAmount === '') {
      const half = Math.floor(effectiveAmount / 2);
      setCashAmount(String(half));
      setBankAmount(String(roundMoney(effectiveAmount - half)));
    }
  };

  const handleCollect = async (e) => {
    e.preventDefault();
    if (!loan || effectiveAmount <= 0) return;
    if (!splitCheck.valid) return onToast(splitCheck.error, 'error');
    setBusy(true);
    try {
      const res = await api.post('/receipts', {
        loanId: loan.id,
        paymentMode,
        amountReceived: effectiveAmount,
        cashAmount: paymentMode === 'split' ? splitCheck.cash : undefined,
        bankAmount: paymentMode === 'split' ? splitCheck.bank : undefined,
        waiverAmount: Number(waiverAmount) || 0,
        remarks,
      });
      onToast(`Receipt ${res.receipt.receiptNo} issued.`);
      setAmountReceived('');
      setCashAmount('');
      setBankAmount('');
      setWaiverAmount('0');
      setRemarks('');
      await onRefresh();
      onOpenReceipt(res.receipt);
    } catch (err) {
      if (err.status === 401) onRequireAuth();
      else onToast(err.message, 'error');
    } finally {
      setBusy(false);
    }
  };

  const handleForeclose = async () => {
    if (!loan) return;
    setBusy(true);
    try {
      const res = await api.post(`/loans/${loan.id}/foreclose`, {
        foreclosureChargePct: Number(fcChargePct) || 0,
        waiverAmount: Number(fcWaiver) || 0,
        paymentMode: paymentMode === 'split' ? 'bank_transfer' : paymentMode,
      });
      onToast(`Loan foreclosed · NOC ${res.loan.nocNo} generated.`);
      await onRefresh();
      onOpenReceipt(res.receipt);
    } catch (err) {
      if (err.status === 401) onRequireAuth();
      else onToast(err.message, 'error');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-5">
      <PageHeader
        title="Billing & On-Day Collections"
        subtitle="On-day collection list view with Cash, Bank/UPI & Split totals, plus instant EMI receipting & Foreclosure NOC"
        actions={
          <button
            type="button"
            onClick={() => onOpenCollectPayment?.(null)}
            className={successBtnCls}
          >
            <Plus className="w-4 h-4" />
            Create New Receipt
          </button>
        }
      />

      {/* 4 Summary Totals: Cash, Bank/UPI, Split, Total */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-3.5">
        <div className="bg-teal-50 border border-teal-200 rounded-2xl p-4 flex items-center justify-between">
          <div>
            <div className="text-xs font-semibold text-teal-700">Cash (incl. Split Cash)</div>
            <div className="text-2xl font-extrabold font-mono tabular-nums text-teal-950 mt-0.5">{formatINR(todayCash)}</div>
          </div>
          <Banknote className="w-7 h-7 text-teal-600" />
        </div>
        <div className="bg-sky-50 border border-sky-200 rounded-2xl p-4 flex items-center justify-between">
          <div>
            <div className="text-xs font-semibold text-sky-700">Bank / UPI (incl. Split Bank)</div>
            <div className="text-2xl font-extrabold font-mono tabular-nums text-sky-950 mt-0.5">{formatINR(todayUpiBank)}</div>
          </div>
          <Smartphone className="w-7 h-7 text-sky-600" />
        </div>
        <div className="bg-violet-50 border border-violet-200 rounded-2xl p-4 flex items-center justify-between">
          <div>
            <div className="text-xs font-semibold text-violet-700">Split Receipts ({todayReceipts.filter((r) => r.paymentMode === 'split').length})</div>
            <div className="text-2xl font-extrabold font-mono tabular-nums text-violet-950 mt-0.5">{formatINR(todaySplitTotal)}</div>
          </div>
          <SplitSquareHorizontal className="w-7 h-7 text-violet-600" />
        </div>
        <div className="bg-emerald-50 border border-emerald-200 rounded-2xl p-4 flex items-center justify-between">
          <div>
            <div className="text-xs font-semibold text-emerald-700">Total Collected ({todayReceipts.length})</div>
            <div className="text-2xl font-extrabold font-mono tabular-nums text-emerald-950 mt-0.5">{formatINR(todayTotal)}</div>
          </div>
          <ReceiptIndianRupee className="w-7 h-7 text-emerald-600" />
        </div>
      </div>

      {/* Prominent On-Day Collections List View */}
      <SectionCard
        title="On-Day Collections List View"
        subtitle={`${filteredCollections.length} receipt(s) recorded today (${today})`}
        right={
          <div className="relative w-56 sm:w-72">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              className={`${inputCls} pl-8 py-1.5 text-xs`}
              placeholder="Cust ID, Name, Mobile, Loan No..."
              value={collectionSearch}
              onChange={(e) => setCollectionSearch(e.target.value)}
            />
          </div>
        }
      >
        <div className="overflow-x-auto">
          <table className="w-full text-xs">
            <thead>
              <tr className="border-b border-slate-200 text-slate-500 text-left">
                <th className="py-2 pr-3 font-semibold">Receipt No</th>
                <th className="py-2 pr-3 font-semibold">Loan No</th>
                <th className="py-2 pr-3 font-semibold">Customer (ID · Mobile)</th>
                <th className="py-2 pr-3 font-semibold">Payment Mode / Split</th>
                <th className="py-2 pr-3 font-semibold text-right">Principal</th>
                <th className="py-2 pr-3 font-semibold text-right">Interest</th>
                <th className="py-2 pr-3 font-semibold text-right">Penalty/OD</th>
                <th className="py-2 pr-3 font-semibold text-right">Total Paid</th>
                <th className="py-2 font-semibold text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filteredCollections.length === 0 ? (
                <tr><td colSpan={9} className="py-8 text-center text-slate-500">No matching receipts found for today.</td></tr>
              ) : (
                filteredCollections.map((r) => {
                  const cust = data.customers.find((c) => c.id === r.customerId);
                  const ln = data.loans.find((l) => l.id === r.loanId);
                  return (
                    <tr key={r.id} className="hover:bg-slate-50/70">
                      <td className="py-2.5 pr-3 font-mono font-bold text-slate-900 whitespace-nowrap">{r.receiptNo}</td>
                      <td className="py-2.5 pr-3 font-mono text-slate-700 whitespace-nowrap">{ln?.loanNo || r.loanId}</td>
                      <td className="py-2.5 pr-3">
                        <div className="font-semibold text-slate-900">{cust?.fullName || '—'}</div>
                        <div className="text-[11px] font-mono text-slate-500">{r.customerId} · {cust?.phone || '—'}</div>
                      </td>
                      <td className="py-2.5 pr-3 whitespace-nowrap">
                        <div className={`font-bold uppercase ${r.paymentMode === 'cash' ? 'text-teal-700' : r.paymentMode === 'split' ? 'text-violet-700' : 'text-sky-700'}`}>
                          {r.paymentMode}
                        </div>
                        {r.paymentMode === 'split' && (
                          <div className="text-[10.5px] font-mono text-violet-600">
                            Cash {formatINR(r.cashAmount || 0)} + Bank {formatINR(r.bankAmount || 0)}
                          </div>
                        )}
                      </td>
                      <td className="py-2.5 pr-3 text-right font-mono tabular-nums whitespace-nowrap">{formatINR(r.principalSplit)}</td>
                      <td className="py-2.5 pr-3 text-right font-mono tabular-nums whitespace-nowrap">{formatINR(r.interestSplit)}</td>
                      <td className="py-2.5 pr-3 text-right font-mono tabular-nums text-amber-700 whitespace-nowrap">{formatINR((r.penaltySplit || 0) + (r.bounceSplit || 0))}</td>
                      <td className="py-2.5 pr-3 text-right font-mono tabular-nums font-bold text-emerald-700 whitespace-nowrap">{formatINR(r.amountReceived)}</td>
                      <td className="py-2.5 text-right whitespace-nowrap">
                        <button type="button" onClick={() => onOpenReceipt(r)} className="inline-flex items-center gap-1 text-blue-600 hover:text-blue-800 font-semibold cursor-pointer">
                          <Printer className="w-3.5 h-3.5" /> Print
                        </button>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </SectionCard>

      {/* Quick Collection Desk + Foreclosure */}
      <SectionCard
        title={loan ? `Quick Collection Desk · ${loan.loanNo}` : 'Quick Collection Desk'}
        subtitle={loan ? `${customer?.fullName || ''} (${customer?.id || '—'}) · ${loan.loanType === 'mortgage' ? loan.mortgage?.pattaNo : loan.vehicle?.regNo}` : 'Search any loan below to collect EMI or foreclose'}
        right={
          <div className="relative w-56 sm:w-72">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              className={`${inputCls} pl-8 py-1.5 text-xs`}
              placeholder="Find loan: Name, Mobile, Loan No..."
              value={searchText}
              onChange={(e) => setSearchText(e.target.value)}
            />
          </div>
        }
      >
        {searchText.trim() && (
          <div className="mb-4 flex flex-wrap gap-2">
            {searchableLoans.slice(0, 6).map((item) => {
              const c = data.customers.find((x) => x.id === item.customerId);
              const active = loan?.id === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => { setSelectedLoanId(item.id); setAmountReceived(''); }}
                  className={`px-3 py-1.5 rounded-xl border text-left text-xs cursor-pointer ${
                    active ? 'bg-blue-600 text-white border-blue-600' : 'bg-white border-slate-200 text-slate-800 hover:bg-blue-50'
                  }`}
                >
                  <span className="font-mono font-bold">{item.loanNo}</span> · {c?.fullName}
                </button>
              );
            })}
          </div>
        )}

        {loan ? (
          <form onSubmit={handleCollect} className="grid grid-cols-1 lg:grid-cols-12 gap-5">
            <div className="lg:col-span-8 space-y-3">
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 text-xs">
                <div className="p-2.5 rounded-xl bg-blue-50 border border-blue-100"><div className="text-[10.5px] text-blue-700 font-semibold">Bal. Principal</div><div className="font-mono font-extrabold text-sm">{formatINR(loan.outstandingPrincipal)}</div></div>
                <div className="p-2.5 rounded-xl bg-emerald-50 border border-emerald-100"><div className="text-[10.5px] text-emerald-700 font-semibold">EMI</div><div className="font-mono font-extrabold text-sm">{formatINR(loan.emiAmount)}</div></div>
                <div className="p-2.5 rounded-xl bg-amber-50 border border-amber-100"><div className="text-[10.5px] text-amber-700 font-semibold">Penalty / OD</div><div className="font-mono font-extrabold text-sm">{formatINR(loan.odPenaltyDue)}</div></div>
                <div className="p-2.5 rounded-xl bg-rose-50 border border-rose-100"><div className="text-[10.5px] text-rose-700 font-semibold">Bounce</div><div className="font-mono font-extrabold text-sm">{formatINR(loan.bounceChargesDue)}</div></div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
                <Field label="Amount Received (₹)" hint={`Due: ${formatINRExact(dueAmount)}`}>
                  <input type="number" className={inputCls} placeholder={String(dueAmount)} value={amountReceived} onChange={(e) => setAmountReceived(e.target.value)} />
                </Field>
                <Field label="Payment Mode">
                  <select className={inputCls} value={paymentMode} onChange={(e) => handleModeChange(e.target.value)}>
                    <option value="upi">UPI / QR</option>
                    <option value="cash">Cash</option>
                    <option value="bank_transfer">Bank Transfer</option>
                    <option value="split">Split (Cash + Bank)</option>
                  </select>
                </Field>
                <Field label="Penalty Waiver (₹)">
                  <input type="number" className={inputCls} value={waiverAmount} onChange={(e) => setWaiverAmount(e.target.value)} />
                </Field>
                <Field label="Remarks">
                  <input className={inputCls} placeholder="Note / UTR" value={remarks} onChange={(e) => setRemarks(e.target.value)} />
                </Field>
              </div>

              {paymentMode === 'split' && (
                <div className="p-3 rounded-xl bg-violet-50 border border-violet-200 grid grid-cols-1 sm:grid-cols-3 gap-3 items-end">
                  <Field label="Cash Amount (₹)">
                    <input
                      type="number"
                      className={inputCls}
                      value={cashAmount}
                      onChange={(e) => {
                        const v = e.target.value;
                        setCashAmount(v);
                        if (effectiveAmount > 0 && v !== '') setBankAmount(String(Math.max(0, roundMoney(effectiveAmount - Number(v)))));
                      }}
                    />
                  </Field>
                  <Field label="Bank / UPI Amount (₹)">
                    <input type="number" className={inputCls} value={bankAmount} onChange={(e) => setBankAmount(e.target.value)} />
                  </Field>
                  <div className={`text-xs font-mono font-semibold pb-2 ${splitCheck.valid ? 'text-emerald-700' : 'text-rose-700'}`}>
                    {splitCheck.valid ? 'Split balanced ✓' : splitCheck.error}
                  </div>
                </div>
              )}

              {splitPreview && (
                <div className="bg-slate-50 border border-slate-200 rounded-xl p-3 grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs">
                  <div><span className="text-slate-500">Principal: </span><strong className="font-mono">{formatINRExact(splitPreview.principalSplit)}</strong></div>
                  <div><span className="text-slate-500">Interest: </span><strong className="font-mono">{formatINRExact(splitPreview.interestSplit)}</strong></div>
                  <div><span className="text-slate-500">Penalty: </span><strong className="font-mono text-amber-700">{formatINRExact(splitPreview.penaltySplit)}</strong></div>
                  <div><span className="text-slate-500">Bounce: </span><strong className="font-mono text-rose-700">{formatINRExact(splitPreview.bounceSplit)}</strong></div>
                </div>
              )}

              <div className="flex flex-wrap gap-2">
                <button type="submit" disabled={busy || !splitCheck.valid} className={successBtnCls}>
                  <ReceiptIndianRupee className="w-4 h-4" />
                  Collect & Print {data.settings?.receiptDesign?.paperSize || '80mm'}
                </button>
                <button type="button" onClick={() => setAmountReceived(String(dueAmount))} className={secondaryBtnCls}>Fill Full Due</button>
              </div>
            </div>

            <div className="lg:col-span-4 bg-sky-50 border border-sky-200/80 rounded-2xl p-4 flex flex-col items-center justify-center text-center">
              <div className="flex items-center gap-1.5 text-xs font-bold text-sky-900 mb-2">
                <QrCode className="w-4 h-4" />
                {paymentMode === 'cash' ? 'Instant UPI QR (Digital Option)' : 'Scan to Pay UPI QR'}
              </div>
              <div className="bg-white p-2.5 rounded-xl border border-sky-200">
                {data.company?.paymentQrImage ? (
                  <img src={data.company.paymentQrImage} alt="Payment QR" className="w-[116px] h-[116px] object-contain" />
                ) : (
                  <QRCodeSVG value={upiUri} size={116} fgColor="#0F172A" bgColor="#FFFFFF" />
                )}
              </div>
              <div className="text-sm font-extrabold font-mono text-sky-950 mt-2">{formatINRExact(paymentMode === 'split' ? splitCheck.bank : effectiveAmount)}</div>
              <div className="text-[11px] font-mono text-sky-700 mt-0.5">{data.company?.upiId || '360auto@upi'}</div>
            </div>
          </form>
        ) : (
          <div className="text-xs text-slate-500 py-8 text-center">Search a valid Customer ID, Name, Mobile, or Loan No above.</div>
        )}
      </SectionCard>

      {loan && (
        <SectionCard title="Pre-Closure / Foreclosure & NOC">
          <div className="grid grid-cols-1 sm:grid-cols-4 gap-3 items-end">
            <Field label="Foreclosure Fee %"><input type="number" step="0.5" className={inputCls} value={fcChargePct} onChange={(e) => setFcChargePct(e.target.value)} /></Field>
            <Field label="Rebate / Waiver (₹)"><input type="number" className={inputCls} value={fcWaiver} onChange={(e) => setFcWaiver(e.target.value)} /></Field>
            <div className="p-2.5 rounded-xl bg-slate-50 border border-slate-200">
              <div className="text-[11px] text-slate-500">Net Settlement</div>
              <div className="text-base font-extrabold font-mono tabular-nums text-slate-900">{formatINR(fcQuote?.netSettlement || 0)}</div>
            </div>
            <button type="button" disabled={busy} onClick={handleForeclose} className={primaryBtnCls}>
              <FileCheck2 className="w-4 h-4" /> Settle & NOC
            </button>
          </div>
        </SectionCard>
      )}
    </div>
  );
}

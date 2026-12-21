import React, { useEffect } from 'react';
import { X, Printer, MessageCircle, CheckCircle2, CarFront } from 'lucide-react';
import { QRCodeSVG } from 'qrcode.react';
import { formatINRExact, buildUpiUri, buildWhatsAppLink } from '../utils/financeEngine.js';

export default function ReceiptModal({ receipt, loan, customer, company, receiptDesign, autoPrint = false, onClose }) {
  useEffect(() => {
    if (!receipt || !autoPrint || typeof window === 'undefined') return undefined;
    const timer = window.setTimeout(() => window.print(), 550);
    return () => window.clearTimeout(timer);
  }, [autoPrint, receipt?.id]);

  if (!receipt) return null;

  const design = receiptDesign || {
    paperSize: '80mm',
    headerText: `${company?.legalName || company?.name || '360Auto Finance'}`,
    footerText: 'Subject to branch jurisdiction. Retain receipt for HP/NOC closure.',
    showUpiQr: true,
    showSplitBreakdown: true,
    showBalanceDue: true,
    showLogo: true,
  };

  const widthCls =
    design.paperSize === '58mm'
      ? 'max-w-[300px]'
      : design.paperSize === 'A4'
      ? 'max-w-2xl'
      : 'max-w-md';

  const collateralLabel =
    loan?.loanType === 'mortgage' ? 'Property / Patta' : 'Vehicle Reg';
  const collateralValue =
    loan?.loanType === 'mortgage'
      ? `${loan?.mortgage?.pattaNo || '—'} · ${loan?.mortgage?.propertyType || ''}`
      : `${loan?.vehicle?.regNo || '—'}${loan?.vehicle?.model ? ` · ${loan.vehicle.brand} ${loan.vehicle.model}` : ''}`;

  const upiUri = buildUpiUri({
    upiId: company?.upiId,
    payeeName: company?.name,
    amount: receipt.amountReceived,
    note: `${receipt.receiptNo} ${loan?.loanNo || ''}`,
  });

  const waMessage = [
    `*${company?.name || '360Auto Finance'}* — Payment Receipt`,
    `Receipt: ${receipt.receiptNo}`,
    `Loan: ${loan?.loanNo || receipt.loanId}`,
    `${collateralLabel}: ${collateralValue}`,
    `Amount Paid: ${formatINRExact(receipt.amountReceived)} via ${String(receipt.paymentMode).toUpperCase()}`,
    `Principal: ${formatINRExact(receipt.principalSplit)} | Interest: ${formatINRExact(receipt.interestSplit)}`,
    receipt.penaltySplit > 0 ? `Penalty/OD: ${formatINRExact(receipt.penaltySplit)}` : null,
    receipt.bounceSplit > 0 ? `Bounce Charge: ${formatINRExact(receipt.bounceSplit)}` : null,
    loan?.nocNo ? `NOC Issued: ${loan.nocNo}` : `Remaining Principal: ${formatINRExact(loan?.outstandingPrincipal || 0)}`,
    'Thank you for your payment!',
  ]
    .filter(Boolean)
    .join('\n');

  const waUrl = buildWhatsAppLink(customer?.phone, waMessage);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/25 backdrop-blur-[2px]">
      <div className={`unicode-print bg-white border border-slate-200 rounded-2xl shadow-xl w-full ${widthCls} max-h-[92vh] overflow-y-auto print-sheet`}>
        <div className="flex items-center justify-between px-4 py-3 border-b border-slate-100 no-print">
          <div className="flex items-center gap-2 text-emerald-700 font-bold text-xs sm:text-sm">
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            <span>{design.paperSize} Receipt Preview</span>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close receipt modal"
            className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 space-y-4">
          <div className="text-center border-b border-dashed border-slate-300 pb-4">
            {design.showLogo && (
              company?.logoUrl ? (
                <img src={company.logoUrl} alt="" className="mx-auto mb-2 h-10 w-10 rounded-xl object-contain" />
              ) : (
                <div className="w-9 h-9 mx-auto mb-2 rounded-xl bg-gradient-to-br from-blue-600 to-cyan-500 text-white flex items-center justify-center">
                  <CarFront className="w-5 h-5" />
                </div>
              )
            )}
            <div className="text-base font-extrabold text-blue-700">{company?.name || '360Auto Finance'}</div>
            <div className="text-[11px] text-slate-600 mt-0.5">{design.headerText}</div>
            <div className="text-[10.5px] text-slate-500 mt-0.5">{company?.address}</div>
            <div className="text-[10.5px] text-slate-500">GSTIN: {company?.gstin} · Ph: {company?.phone}</div>
          </div>

          <div className="grid grid-cols-2 gap-y-1.5 text-xs">
            <div className="text-slate-500">Receipt No</div>
            <div className="text-right font-mono font-semibold text-slate-900">{receipt.receiptNo}</div>
            <div className="text-slate-500">Date</div>
            <div className="text-right font-mono text-slate-800">{receipt.receiptDate}</div>
            <div className="text-slate-500">Loan Account</div>
            <div className="text-right font-mono font-semibold text-slate-900">{loan?.loanNo || receipt.loanId}</div>
            <div className="text-slate-500">Borrower</div>
            <div className="text-right font-semibold text-slate-900">{customer?.fullName || '—'}</div>
            <div className="text-slate-500">{collateralLabel}</div>
            <div className="text-right font-mono text-[11px] text-slate-800 truncate">{collateralValue}</div>
            <div className="text-slate-500">Mode</div>
            <div className="text-right uppercase font-semibold text-blue-700">{receipt.paymentMode}</div>
            {receipt.paymentMode === 'split' && (
              <>
                <div className="text-slate-500">Split Breakdown</div>
                <div className="text-right font-mono text-[11px] font-semibold text-violet-700">
                  Cash {formatINRExact(receipt.cashAmount || 0)} + Bank {formatINRExact(receipt.bankAmount || 0)}
                </div>
              </>
            )}
          </div>

          {design.showSplitBreakdown && (
            <div className="border-t border-b border-dashed border-slate-300 py-3 space-y-1.5 text-xs">
              <div className="flex justify-between">
                <span className="text-slate-600">Principal Split</span>
                <span className="font-mono tabular-nums text-slate-900">{formatINRExact(receipt.principalSplit)}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-600">Interest Split</span>
                <span className="font-mono tabular-nums text-slate-900">{formatINRExact(receipt.interestSplit)}</span>
              </div>
              {receipt.penaltySplit > 0 && (
                <div className="flex justify-between">
                  <span className="text-slate-600">OD / Penalty</span>
                  <span className="font-mono tabular-nums text-amber-700">{formatINRExact(receipt.penaltySplit)}</span>
                </div>
              )}
              {receipt.bounceSplit > 0 && (
                <div className="flex justify-between">
                  <span className="text-slate-600">Bounce / Other</span>
                  <span className="font-mono tabular-nums text-rose-700">{formatINRExact(receipt.bounceSplit)}</span>
                </div>
              )}
              {receipt.waiverAmount > 0 && (
                <div className="flex justify-between">
                  <span className="text-slate-600">Rebate / Waiver</span>
                  <span className="font-mono tabular-nums text-emerald-700">- {formatINRExact(receipt.waiverAmount)}</span>
                </div>
              )}
              {receipt.advanceCredit > 0 && (
                <div className="flex justify-between">
                  <span className="text-slate-600">Advance Credit</span>
                  <span className="font-mono tabular-nums text-cyan-700">{formatINRExact(receipt.advanceCredit)}</span>
                </div>
              )}
              <div className="flex justify-between pt-2 border-t border-slate-200 text-sm font-bold text-slate-900">
                <span>Total Received</span>
                <span className="font-mono tabular-nums text-emerald-700">{formatINRExact(receipt.amountReceived)}</span>
              </div>
            </div>
          )}

          {design.showBalanceDue && loan && (
            <div className="flex justify-between text-xs bg-slate-50 border border-slate-200 rounded-xl px-3 py-2">
              <span className="text-slate-600 font-medium">
                {loan.nocNo ? 'NOC Issued' : 'Balance Principal'}
              </span>
              <span className={`font-mono font-bold tabular-nums ${loan.nocNo ? 'text-emerald-700' : 'text-slate-900'}`}>
                {loan.nocNo || formatINRExact(loan.outstandingPrincipal)}
              </span>
            </div>
          )}

          {design.showUpiQr && (
            <div className="flex items-center justify-between gap-3 bg-sky-50 border border-sky-100 rounded-xl p-3">
              <div className="text-xs text-slate-700 space-y-0.5 min-w-0">
                <div className="font-bold text-sky-900">UPI Payment QR</div>
                <div className="font-mono text-[10.5px] text-sky-700 truncate">{company?.upiId || '360auto@upi'}</div>
                <div className="text-[10.5px] text-slate-500">GPay · PhonePe · Paytm</div>
              </div>
              <div className="bg-white p-1.5 rounded-lg border border-sky-200 shrink-0">
                <QRCodeSVG value={upiUri} size={64} fgColor="#1E293B" bgColor="#FFFFFF" />
              </div>
            </div>
          )}

          <div className="text-center text-[10.5px] text-slate-500 leading-relaxed">
            {design.footerText}
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-end gap-2 px-4 py-3 border-t border-slate-100 bg-slate-50/70 no-print">
          <a
            href={waUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-emerald-600 hover:bg-emerald-700 rounded-xl"
          >
            <MessageCircle className="w-3.5 h-3.5" />
            WhatsApp
          </a>
          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-blue-600 hover:bg-blue-700 rounded-xl cursor-pointer"
          >
            <Printer className="w-3.5 h-3.5" />
            Print {design.paperSize}
          </button>
        </div>
      </div>
    </div>
  );
}

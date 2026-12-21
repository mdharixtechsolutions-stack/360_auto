import React, { useState } from 'react';
import { FileCheck2, Printer, X, CheckSquare, Square } from 'lucide-react';
import { formatINR } from '../utils/financeEngine.js';

const DEFAULT_CHECKLIST = [
  { key: 'duesZero', label: 'All EMIs, OD penalties, and bounce fees settled to ₹0' },
  { key: 'form35Signed', label: 'Form 35 (2 copies) stamped & signed by Authorised Signatory' },
  { key: 'rcReturned', label: 'Original RC Book / Title Deed returned to customer' },
  { key: 'keyReturned', label: 'Duplicate Vehicle Key handed over & acknowledged' },
  { key: 'hpLetterIssued', label: 'Hypothecation Termination / NOC letter dispatched' },
];

export default function NocForm35Modal({ loan, customer, company, onClose }) {
  const [checks, setChecks] = useState({
    duesZero: (loan?.outstandingPrincipal || 0) <= 0.5,
    form35Signed: true,
    rcReturned: true,
    keyReturned: true,
    hpLetterIssued: Boolean(loan?.nocNo),
  });

  if (!loan) return null;

  const nocNumber = loan.nocNo || `NOC/2026/DRAFT-${loan.id}`;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/25 backdrop-blur-[2px]">
      <div className="bg-white border border-slate-200 rounded-2xl shadow-xl w-full max-w-2xl max-h-[90vh] flex flex-col overflow-hidden">
        <div className="flex items-center justify-between px-5 py-3.5 border-b border-slate-100 no-print">
          <div className="flex items-center gap-2 text-sm font-bold text-slate-900">
            <FileCheck2 className="w-4 h-4 text-emerald-600" />
            NOC & Form 35 HP Termination Certificate
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-blue-600 hover:bg-blue-700 rounded-xl cursor-pointer"
            >
              <Printer className="w-3.5 h-3.5" /> Print / PDF
            </button>
            <button type="button" onClick={onClose} className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100 cursor-pointer">
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        <div className="flex-1 overflow-y-auto p-6 space-y-5 bg-white">
          <div className="text-center border-b border-slate-200 pb-4">
            {company?.logoUrl && (
              <img src={company.logoUrl} alt="" className="mx-auto mb-2 h-12 w-12 object-contain" />
            )}
            <div className="text-lg font-extrabold text-blue-700">{company?.legalName || '360Auto Motor & Asset Finance Pvt. Ltd.'}</div>
            <div className="text-xs text-slate-500 mt-0.5">{company?.address} · Phone: {company?.phone}</div>
            <div className="mt-2 inline-block px-3 py-1 bg-emerald-50 text-emerald-700 text-xs font-bold rounded-lg">
              NO OBJECTION CERTIFICATE & FORM 35 · {nocNumber}
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3 text-xs bg-slate-50 border border-slate-200 rounded-xl p-4">
            <div><span className="text-slate-500">Borrower:</span> <strong className="text-slate-900">{customer?.fullName || 'Customer'}</strong></div>
            <div><span className="text-slate-500">Loan No:</span> <strong className="font-mono text-slate-900">{loan.loanNo}</strong></div>
            <div><span className="text-slate-500">Sanctioned:</span> <strong className="tabular-nums">{formatINR(loan.principalAmount)}</strong></div>
            <div><span className="text-slate-500">Status:</span> <strong className="uppercase text-emerald-700">{loan.status}</strong></div>
            {loan.vehicle && (
              <>
                <div><span className="text-slate-500">Reg No:</span> <strong className="font-mono">{loan.vehicle.regNo}</strong></div>
                <div><span className="text-slate-500">Vehicle:</span> <strong>{loan.vehicle.brand} {loan.vehicle.model}</strong></div>
                <div className="col-span-2"><span className="text-slate-500">Chassis / Engine:</span> <strong className="font-mono">{loan.vehicle.chassisNo} / {loan.vehicle.engineNo}</strong></div>
              </>
            )}
          </div>

          <p className="text-xs leading-relaxed text-slate-700">
            This is to certify that the hire-purchase / hypothecation agreement under Loan Account <strong>{loan.loanNo}</strong> has been fully settled and closed.
            We have no objection to the concerned Regional Transport Office (RTO) / Sub-Registrar cancelling the hypothecation endorsement in favor of{' '}
            <strong>{company?.name || '360Auto Finance'}</strong>.
          </p>

          <div className="space-y-2 no-print">
            <div className="text-xs font-bold text-slate-800">Handover & Form 35 Checklist</div>
            {DEFAULT_CHECKLIST.map((item) => (
              <button
                key={item.key}
                type="button"
                onClick={() => setChecks((p) => ({ ...p, [item.key]: !p[item.key] }))}
                className="w-full flex items-center gap-2.5 text-left px-3 py-2 rounded-xl border border-slate-200 hover:bg-slate-50 text-xs cursor-pointer"
              >
                {checks[item.key]
                  ? <CheckSquare className="w-4 h-4 text-emerald-600 shrink-0" />
                  : <Square className="w-4 h-4 text-slate-400 shrink-0" />}
                <span className={checks[item.key] ? 'text-slate-900 font-medium' : 'text-slate-500'}>{item.label}</span>
              </button>
            ))}
          </div>

          <div className="pt-8 grid grid-cols-2 gap-8 text-xs text-slate-600">
            <div className="border-t border-slate-300 pt-2 text-center">Borrower Acknowledgement</div>
            <div className="border-t border-slate-300 pt-2 text-center">Authorised Signatory · {company?.name || '360Auto'}</div>
          </div>
        </div>
      </div>
    </div>
  );
}

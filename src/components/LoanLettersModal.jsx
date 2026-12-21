import React, { useState } from 'react';
import { Printer, X, FileCheck2, FileText, ShieldAlert, AlertTriangle, Mail, ScrollText } from 'lucide-react';
import { formatINR, formatINRExact, roundMoney } from '../utils/financeEngine.js';
import { getNextScheduledEmi } from '../../shared/emiSchedule.js';

export const LETTER_TEMPLATES = [
  { id: 'noc', label: 'NOC Letter', shortLabel: 'NOC', icon: FileCheck2, accent: 'emerald' },
  { id: 'form35', label: 'Form 35 (HP Termination)', shortLabel: 'Form 35', icon: ScrollText, accent: 'blue' },
  { id: 'seizure_memo', label: 'Seizing Letter & Inventory Memo', shortLabel: 'Seizing Memo', icon: ShieldAlert, accent: 'rose' },
  { id: 'pre_seizure', label: 'Pre-Seizure Intimation', shortLabel: 'Pre-Seizure', icon: AlertTriangle, accent: 'amber' },
  { id: 'demand_notice', label: 'Demand / Final Overdue Notice', shortLabel: 'Demand Notice', icon: Mail, accent: 'orange' },
  { id: 'welcome_agreement', label: 'Welcome Letter & Agreement', shortLabel: 'Welcome / Agreement', icon: FileText, accent: 'indigo' },
];

export default function LoanLettersModal({ initialDoc = 'noc', loan, customer, company, branch, seizures = [], onClose }) {
  const [docType, setDocType] = useState(initialDoc || 'noc');
  if (!loan) return null;

  const isMortgage = loan.loanType === 'mortgage';
  const today = new Date().toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' });
  const latestSeizure = seizures[0] || null;
  const assetDesc = isMortgage
    ? `${loan.mortgage?.propertyType || 'Property'} (Patta: ${loan.mortgage?.pattaNo || '—'}, Doc: ${loan.mortgage?.docNo || '—'}, Survey: ${loan.mortgage?.surveyNo || '—'})`
    : `${loan.vehicle?.brand || ''} ${loan.vehicle?.model || ''} ${loan.vehicle?.variant || ''} (Reg: ${loan.vehicle?.regNo || '—'}, Chassis: ${loan.vehicle?.chassisNo || '—'}, Engine: ${loan.vehicle?.engineNo || '—'})`;

  const currentInstallment = getNextScheduledEmi(loan);
  const overdueTotal = roundMoney((Number(loan.odPenaltyDue) || 0) + (Number(loan.bounceChargesDue) || 0) + currentInstallment);
  const totalCollected = roundMoney(Math.max(0, (Number(loan.principalAmount) || 0) - (Number(loan.outstandingPrincipal) || 0)));

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/45 backdrop-blur-[2px] flex items-center justify-center p-3 sm:p-5 overflow-y-auto">
      <div className="bg-white rounded-2xl border border-slate-200 shadow-2xl w-full max-w-4xl max-h-[94vh] flex flex-col overflow-hidden">
        {/* Top Bar (no-print) */}
        <div className="px-5 py-3.5 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2 bg-slate-50 no-print">
          <div>
            <div className="text-sm font-extrabold text-slate-900">Letters & Legal Documents (A4 PDF)</div>
            <div className="text-[11px] text-slate-500 font-mono">{loan.loanNo} · {customer?.fullName || loan.customerId} · {isMortgage ? 'Mortgage' : 'Vehicle / HP'}</div>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-blue-600 hover:bg-blue-700 rounded-xl cursor-pointer"
            >
              <Printer className="w-3.5 h-3.5" /> Print / Save PDF
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close document preview"
              className="p-2 rounded-xl text-slate-500 hover:bg-slate-200 cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Template Selector Bar (no-print) */}
        <div className="px-5 py-2.5 border-b border-slate-200 bg-white flex flex-wrap gap-1.5 no-print">
          {LETTER_TEMPLATES.map(({ id, shortLabel, icon: Icon }) => (
            <button
              key={id}
              type="button"
              onClick={() => setDocType(id)}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-xl border transition-colors cursor-pointer ${
                docType === id
                  ? 'bg-blue-50 text-blue-700 border-blue-300 shadow-2xs'
                  : 'bg-slate-50 text-slate-600 border-slate-200 hover:bg-slate-100'
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
              {shortLabel}
            </button>
          ))}
        </div>

        {/* Printable A4 Sheet */}
        <div className="flex-1 overflow-y-auto bg-slate-100 p-4 sm:p-6">
          <div className="bg-white mx-auto max-w-[794px] border border-slate-300 shadow-sm p-8 sm:p-10 text-slate-900 text-[12.5px] leading-relaxed print-sheet">
            {/* Official Letterhead */}
            <div className="border-b-2 border-blue-700 pb-4 flex flex-wrap items-start justify-between gap-4">
              <div>
                {company?.logoUrl && (
                  <img src={company.logoUrl} alt="" className="mb-2 h-12 w-12 object-contain" />
                )}
                <div className="text-xl font-black tracking-tight text-blue-800">{company?.legalName || company?.name || '360Auto Finance Pvt Ltd'}</div>
                <div className="text-[11px] text-slate-600 max-w-md mt-0.5">{company?.address || 'Anna Salai, Guindy, Chennai - 600032'}</div>
                <div className="text-[11px] font-mono text-slate-500 mt-1">
                  {company?.rbiLicenseNo ? `${company.rbiLicenseNo} · ` : ''}
                  {company?.gstin ? `GSTIN: ${company.gstin} · ` : ''}
                  Ph: {company?.phone || '—'}
                </div>
              </div>
              <div className="text-right text-[11px] font-mono text-slate-600">
                <div className="font-bold text-slate-900">Date: {today}</div>
                <div>Loan No: <strong>{loan.loanNo}</strong></div>
                <div>Loan ID: {loan.id}</div>
                <div>Branch: {branch?.name || loan.branchId}</div>
              </div>
            </div>

            {/* Borrower & Asset Reference Block */}
            <div className="my-5 p-3.5 rounded-lg bg-slate-50 border border-slate-200 grid grid-cols-1 sm:grid-cols-2 gap-3 text-[11.5px]">
              <div>
                <div className="text-[10px] uppercase font-bold text-slate-500">Borrower / Hirer Details</div>
                <div className="font-bold text-slate-900 text-xs mt-0.5">{customer?.fullName || '—'} ({loan.customerId})</div>
                <div>{customer?.address || '—'}{customer?.city ? `, ${customer.city}` : ''}</div>
                <div className="font-mono">Mobile: {customer?.phone || '—'} · Aadhaar: {customer?.aadhaar || '—'}</div>
              </div>
              <div>
                <div className="text-[10px] uppercase font-bold text-slate-500">{isMortgage ? 'Mortgaged Property Collateral' : 'Hypothecated Vehicle Details'}</div>
                <div className="font-semibold text-slate-900 mt-0.5">{assetDesc}</div>
                <div className="font-mono text-slate-600 mt-0.5">
                  Sanctioned: {formatINR(loan.principalAmount)} · Bal. Principal: {formatINR(loan.outstandingPrincipal)}
                </div>
              </div>
            </div>

            {/* TEMPLATE 1: NOC LETTER */}
            {docType === 'noc' && (
              <div className="space-y-4">
                <div className="text-center">
                  <div className="text-base font-black underline uppercase tracking-wide">
                    No Objection Certificate ({isMortgage ? 'Title Deed Release' : 'Hypothecation Cancellation'})
                  </div>
                  <div className="text-[11px] font-mono text-slate-500 mt-1">Ref: {loan.nocNo || `NOC/${new Date().getFullYear()}/${loan.id}`}</div>
                </div>
                <p>To,<br /><strong>{isMortgage ? 'The Sub-Registrar / Concerned Authority' : `The Registering Authority (RTO ${loan.vehicle?.rtoCode || ''})`}</strong></p>
                <p>
                  This is to certify that Hire-Purchase / Loan Agreement No. <strong>{loan.loanNo}</strong> (ID: {loan.id}) executed by{' '}
                  <strong>{customer?.fullName}</strong> for the {isMortgage ? 'property' : 'vehicle'} described above has been{' '}
                  <strong>{['closed', 'foreclosed'].includes(loan.status) ? 'fully settled and closed' : 'subject to final balance clearance before dispatch'}</strong>{' '}
                  with our company.
                </p>
                <p>
                  We hereby declare that <strong>{company?.name || '360Auto Finance'}</strong> has <strong>NO OBJECTION</strong> to the{' '}
                  {isMortgage ? 'release and cancellation of the registered memorandum of deposit of title deeds' : 'cancellation/termination of the hypothecation endorsement'} recorded in our favour.
                </p>
                <div className="border border-slate-200 rounded-lg p-3 grid grid-cols-3 gap-2 text-[11px] font-mono bg-emerald-50/40">
                  <div>Principal Settled: <strong>{formatINR(loan.principalAmount)}</strong></div>
                  <div>Balance Due: <strong>{formatINR(loan.outstandingPrincipal)}</strong></div>
                  <div>Status: <strong className="uppercase">{loan.status}</strong></div>
                </div>
              </div>
            )}

            {/* TEMPLATE 2: FORM 35 */}
            {docType === 'form35' && (
              <div className="space-y-4">
                <div className="text-center">
                  <div className="text-base font-black uppercase tracking-wide">FORM 35</div>
                  <div className="text-xs font-semibold text-slate-600">[See Rule 61(1) of Central Motor Vehicles Rules, 1989]</div>
                  <div className="text-sm font-bold underline mt-1">Notice of Termination of Agreement of Hire-Purchase / Lease / Hypothecation</div>
                </div>
                <p>To,<br /><strong>The Registering Authority, RTO {loan.vehicle?.rtoCode || 'Concerned'}</strong></p>
                <p>
                  We hereby declare that the agreement of hire-purchase / lease / hypothecation entered into between us (Financier: <strong>{company?.legalName || company?.name}</strong>)
                  and the Registered Owner <strong>{customer?.fullName}</strong> in respect of Motor Vehicle Registration No.{' '}
                  <strong>{loan.vehicle?.regNo || '—'}</strong> (Chassis No: <strong>{loan.vehicle?.chassisNo || '—'}</strong>, Engine No: <strong>{loan.vehicle?.engineNo || '—'}</strong>)
                  has been terminated.
                </p>
                <p>
                  We therefore request that the note endorsed in the Certificate of Registration of the above-said vehicle in respect of the said agreement may please be cancelled.
                </p>
                <div className="p-3 border border-slate-200 rounded-lg text-[11px] bg-blue-50/40">
                  <strong>Financier Endorsement Reference:</strong> Loan {loan.loanNo} · NOC No: {loan.nocNo || 'PENDING CLOSURE'} · Duplicate Key Returned: {loan.vehicle?.duplicateKeySubmitted ? 'Yes' : 'To Be Handed Over'}
                </div>
              </div>
            )}

            {/* TEMPLATE 3: SEIZING LETTER & INVENTORY MEMO */}
            {docType === 'seizure_memo' && (
              <div className="space-y-4">
                <div className="text-center">
                  <div className="text-base font-black underline uppercase tracking-wide text-rose-800">
                    Repossession / Seizing Letter & Inventory Memo
                  </div>
                  <div className="text-[11px] font-mono text-slate-500 mt-1">Memo No: {latestSeizure?.memoNo || `SZ-DRAFT/${loan.loanNo}`}</div>
                </div>
                <p>
                  Under the terms and conditions of Loan / Hypothecation Agreement <strong>{loan.loanNo}</strong>, due to continued payment default (<strong>{loan.dpdDays || 0} DPD</strong>),
                  the secured asset <strong>{assetDesc}</strong> has been lawfully taken into custody by our authorized recovery team on{' '}
                  <strong>{latestSeizure?.seizedAt || today}</strong>.
                </p>
                <table className="w-full text-[11px] border border-slate-300 border-collapse">
                  <tbody>
                    <tr className="border-b border-slate-300">
                      <td className="p-2 font-bold bg-slate-50 w-1/3">Yard Location & Slot</td>
                      <td className="p-2">{latestSeizure?.yardLocation || 'Company Authorized Yard'} {latestSeizure?.yardSlot ? `(Slot ${latestSeizure.yardSlot})` : ''}</td>
                    </tr>
                    <tr className="border-b border-slate-300">
                      <td className="p-2 font-bold bg-slate-50">Recovery Officer / Agent</td>
                      <td className="p-2">{latestSeizure?.seizingAgent || 'Authorized Recovery Team'}</td>
                    </tr>
                    <tr className="border-b border-slate-300">
                      <td className="p-2 font-bold bg-slate-50">Overdue / Charges Summary</td>
                      <td className="p-2 font-mono">
                        Recovery: {formatINR(latestSeizure?.customerRecoveryCharge || 0)} · Towing: {formatINR(latestSeizure?.towingCharges || 0)} · Legal: {formatINR(latestSeizure?.legalCharges || 0)} · Yard Rent: {formatINR(latestSeizure?.yardRentPerDay || 150)}/day
                      </td>
                    </tr>
                    <tr className="border-b border-slate-300">
                      <td className="p-2 font-bold bg-slate-50">Inventory Checklist</td>
                      <td className="p-2">[ ] RC Book Copy &nbsp; [ ] Ignition Key &nbsp; [ ] Spare Wheel / Jack &nbsp; [ ] Battery &nbsp; [ ] Tool Kit &nbsp; [ ] Insurance Copy</td>
                    </tr>
                    <tr>
                      <td className="p-2 font-bold bg-slate-50">Condition Notes</td>
                      <td className="p-2">{latestSeizure?.conditionNotes || 'Visual inspection completed and logged with photographs at custody handover.'}</td>
                    </tr>
                  </tbody>
                </table>
                <p className="text-[11px] text-slate-600">
                  The borrower may settle all outstanding dues plus actual recovery/yard charges within <strong>15 days</strong> to obtain release of the asset; failing which the company reserves the right to proceed with public auction/sale.
                </p>
              </div>
            )}

            {/* TEMPLATE 4: PRE-SEIZURE INTIMATION */}
            {docType === 'pre_seizure' && (
              <div className="space-y-4">
                <div className="text-center">
                  <div className="text-base font-black underline uppercase tracking-wide text-amber-800">
                    Pre-Seizure Intimation Letter (Final Opportunity)
                  </div>
                </div>
                <p>Dear <strong>{customer?.fullName}</strong>,</p>
                <p>
                  This serves as formal pre-seizure intimation with respect to your overdue account <strong>{loan.loanNo}</strong> secured by <strong>{assetDesc}</strong>.
                  Despite repeated reminders, your account remains overdue by <strong>{loan.dpdDays || 0} days</strong> with current payable dues of <strong>{formatINRExact(overdueTotal)}</strong>.
                </p>
                <p>
                  You are requested to clear the overdue amount at our nearest branch or via UPI/Bank Transfer within <strong>7 days</strong> from the date of this letter.
                  If payment is not received within the stipulated period, we will be constrained to initiate peaceful repossession / legal enforcement procedures under the terms of your executed loan agreement without further notice.
                </p>
                <div className="p-3 border border-amber-300 bg-amber-50 rounded-lg text-[11px] font-mono">
                  UPI ID: <strong>{company?.upiId || '360auto@upi'}</strong> · Branch Phone: <strong>{branch?.phone || company?.phone || '—'}</strong> · Overdue Payable: <strong>{formatINRExact(overdueTotal)}</strong>
                </div>
              </div>
            )}

            {/* TEMPLATE 5: DEMAND NOTICE */}
            {docType === 'demand_notice' && (
              <div className="space-y-4">
                <div className="text-center">
                  <div className="text-base font-black underline uppercase tracking-wide text-orange-800">
                    Demand Notice / Final Overdue Notice
                  </div>
                  <div className="text-[11px] font-mono text-slate-500 mt-1">Issued via Registered Post / WhatsApp / Hand Delivery</div>
                </div>
                <p>Dear <strong>{customer?.fullName}</strong>{loan.coApplicant?.name ? ` & Co-Applicant ${loan.coApplicant.name}` : ''},</p>
                <p>
                  Under Loan Agreement <strong>{loan.loanNo}</strong> dated <strong>{loan.disbursementDate}</strong>, you are in default of installment obligations for <strong>{loan.dpdDays || 0} days</strong>.
                  We hereby demand immediate payment of the itemized overdue balance below within <strong>7 working days</strong>:
                </p>
                <table className="w-full text-xs border border-slate-300 border-collapse font-mono">
                  <thead className="bg-slate-100 border-b border-slate-300">
                    <tr>
                      <th className="p-2 text-left">Particulars</th>
                      <th className="p-2 text-right">Amount (₹)</th>
                    </tr>
                  </thead>
                  <tbody>
                    <tr className="border-b border-slate-200"><td className="p-2 font-sans">Overdue Installment / EMI Due</td><td className="p-2 text-right">{formatINRExact(currentInstallment)}</td></tr>
                    <tr className="border-b border-slate-200"><td className="p-2 font-sans">OD / Late Payment Penalty</td><td className="p-2 text-right">{formatINRExact(loan.odPenaltyDue || 0)}</td></tr>
                    <tr className="border-b border-slate-200"><td className="p-2 font-sans">Cheque / NACH Bounce & Recovery Charges</td><td className="p-2 text-right">{formatINRExact(loan.bounceChargesDue || 0)}</td></tr>
                    <tr className="bg-orange-50 font-extrabold text-orange-950"><td className="p-2 font-sans">Total Immediate Demand Payable</td><td className="p-2 text-right">{formatINRExact(overdueTotal)}</td></tr>
                  </tbody>
                </table>
                <p className="text-[11px] text-slate-600">
                  Outstanding Principal Balance (for reference): <strong>{formatINRExact(loan.outstandingPrincipal)}</strong>. Non-compliance will attract legal action under Section 138 NI Act / Arbitration / Asset Recovery proceedings at your sole cost and risk.
                </p>
              </div>
            )}

            {/* TEMPLATE 6: WELCOME LETTER & LOAN AGREEMENT */}
            {docType === 'welcome_agreement' && (
              <div className="space-y-4">
                <div className="text-center">
                  <div className="text-base font-black underline uppercase tracking-wide text-indigo-800">
                    Welcome Letter & Key Loan Agreement Terms
                  </div>
                </div>
                <p>Dear <strong>{customer?.fullName}</strong>,</p>
                <p>
                  Welcome to <strong>{company?.name || '360Auto Finance'}</strong>! We are pleased to confirm the sanction and disbursement of your{' '}
                  <strong>{isMortgage ? 'Mortgage' : 'Vehicle'} Loan ({loan.loanNo})</strong>. Please retain this agreement summary for your records.
                </p>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-[11px] font-mono">
                  <div className="p-2.5 bg-indigo-50 border border-indigo-200 rounded-lg"><span className="block text-[10px] text-indigo-700 font-sans">Sanctioned Principal</span><strong>{formatINR(loan.principalAmount)}</strong></div>
                  <div className="p-2.5 bg-slate-50 border border-slate-200 rounded-lg"><span className="block text-[10px] text-slate-500 font-sans">Interest Rate</span><strong>{loan.annualInterestRate}% p.a.</strong></div>
                  <div className="p-2.5 bg-slate-50 border border-slate-200 rounded-lg"><span className="block text-[10px] text-slate-500 font-sans">EMI / Installment</span><strong>{formatINR(currentInstallment)}</strong></div>
                  <div className="p-2.5 bg-slate-50 border border-slate-200 rounded-lg"><span className="block text-[10px] text-slate-500 font-sans">Tenure & Method</span><strong>{loan.tenure} {loan.frequency} ({loan.interestTiming})</strong></div>
                </div>
                <div className="text-[11px] space-y-1 text-slate-700 border-t border-slate-200 pt-3">
                  <div><strong>1. Repayment:</strong> First due date <strong>{loan.firstEmiDate}</strong>, maturing on <strong>{loan.maturityDate}</strong>.</div>
                  <div><strong>2. Late Penalty:</strong> Auto penalty applies starting next day after due date ({loan.penaltyType === 'fixed' ? `₹${loan.penaltyRate} fixed` : `${loan.penaltyRate}% per 30 days`}).</div>
                  <div><strong>3. Principal Paid / Balance:</strong> Collected so far: {formatINR(totalCollected)} · Principal Balance: {formatINR(loan.outstandingPrincipal)}.</div>
                  <div><strong>4. Custody & Security:</strong> {isMortgage ? 'Original title deeds remain pledged with financier until NOC issuance.' : 'RC endorsement & duplicate key remain in financier custody until Form 35 & NOC issuance.'}</div>
                </div>
              </div>
            )}

            {/* Signature Blocks */}
            <div className="mt-14 pt-6 grid grid-cols-3 gap-6 text-center text-[11px]">
              <div className="border-t border-slate-400 pt-2">
                <div className="font-bold text-slate-800">Borrower / Hirer</div>
                <div className="text-slate-500">{customer?.fullName || 'Signature'}</div>
              </div>
              <div className="border-t border-slate-400 pt-2">
                <div className="font-bold text-slate-800">{docType === 'seizure_memo' ? 'Recovery Officer' : 'Co-Applicant / Witness'}</div>
                <div className="text-slate-500">{docType === 'seizure_memo' ? (latestSeizure?.seizingAgent || 'Signature') : (loan.coApplicant?.name || 'Signature')}</div>
              </div>
              <div className="border-t border-slate-400 pt-2">
                <div className="font-bold text-slate-800">Authorized Signatory</div>
                <div className="text-slate-500">For {company?.name || '360Auto Finance'}</div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

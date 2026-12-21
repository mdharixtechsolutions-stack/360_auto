import React from 'react';
import { Printer, ReceiptIndianRupee, CarFront } from 'lucide-react';
import { Modal } from './ui/DataWidgets.jsx';
import { primaryBtnCls, secondaryBtnCls, successBtnCls, formatLabel } from './ui/Primitives.jsx';
import { annualToMonthlyRate, formatINR, formatINRExact } from '../utils/financeEngine.js';

export default function LoanApplicationModal({ loan, data, onClose, onOpenCollectPayment }) {
  if (!loan) return null;

  const cust = data?.customers?.find((c) => c.id === loan.customerId);
  const branch = data?.branches?.find((b) => b.id === loan.branchId);
  const agent = data?.agents?.find((a) => a.id === loan.agentId);
  const company = data?.company || {};
  const monthlyRate = loan.monthlyInterestRate ?? annualToMonthlyRate(loan.annualInterestRate);
  const isMortgage = loan.loanType === 'mortgage';

  return (
    <Modal
      open={Boolean(loan)}
      title={`Loan Application Document (A4) · ${loan.loanNo}`}
      subtitle="Formal printable loan sanction & application sheet"
      maxWidth="max-w-4xl"
      onClose={onClose}
      footer={
        <>
          <button type="button" onClick={() => onOpenCollectPayment?.(loan)} className={successBtnCls}>
            <ReceiptIndianRupee className="w-4 h-4" />
            Collect Payment / Receipt
          </button>
          <button type="button" onClick={onClose} className={secondaryBtnCls}>Close</button>
          <button type="button" onClick={() => window.print()} className={primaryBtnCls}>
            <Printer className="w-4 h-4" />
            Print / Save PDF (A4)
          </button>
        </>
      }
    >
      <div className="print-sheet bg-white border border-slate-300 rounded-xl p-6 sm:p-8 space-y-5 text-xs text-slate-800 shadow-xs">
        {/* Formal Letterhead */}
        <div className="flex flex-wrap justify-between items-start gap-4 border-b-2 border-blue-700 pb-4">
          <div className="flex items-start gap-3">
            {company.logoUrl ? (
              <img src={company.logoUrl} alt="" className="h-11 w-11 shrink-0 rounded-xl object-contain" />
            ) : (
              <div className="w-11 h-11 rounded-xl bg-gradient-to-br from-blue-600 to-cyan-500 text-white flex items-center justify-center shrink-0">
                <CarFront className="w-6 h-6" />
              </div>
            )}
            <div>
              <div className="text-xl font-extrabold text-blue-800 tracking-tight">{company.name || '360Auto Finance'}</div>
              <div className="text-[11px] font-semibold text-slate-600">{company.legalName || '360Auto Asset & Vehicle Finance Pvt. Ltd.'}</div>
              <div className="text-[10.5px] text-slate-500 mt-0.5">{company.address} · Ph: {company.phone}</div>
              <div className="text-[10.5px] text-slate-500 font-mono">GSTIN: {company.gstin} · License: {company.rbiLicenseNo}</div>
            </div>
          </div>
          <div className="text-right font-mono space-y-0.5">
            <div className="text-[10.5px] uppercase font-bold tracking-wider text-blue-700">
              {isMortgage ? 'Mortgage Loan Application' : 'Vehicle Loan Application'}
            </div>
            <div className="text-base font-extrabold text-slate-900">{loan.loanNo}</div>
            <div className="text-[11px] text-slate-600">Loan ID: {loan.id}</div>
            <div className="text-[11px] text-slate-600">Branch: {branch?.code || loan.branchId} · Date: {loan.disbursementDate}</div>
          </div>
        </div>

        {/* 1. Applicant Details + Photo */}
        <section className="space-y-2">
          <h3 className="text-xs font-extrabold uppercase tracking-wide text-blue-800 border-b border-slate-200 pb-1">
            1. Applicant & KYC Profile
          </h3>
          <div className="grid grid-cols-1 sm:grid-cols-12 gap-3">
            <table className="sm:col-span-9 w-full border border-slate-200 text-xs">
              <tbody className="divide-y divide-slate-200">
                <tr>
                  <td className="p-2 bg-slate-50 font-semibold w-1/4">Full Name</td>
                  <td className="p-2 font-bold text-slate-900">{cust?.fullName || '—'}</td>
                  <td className="p-2 bg-slate-50 font-semibold w-1/5">Customer ID</td>
                  <td className="p-2 font-mono">{loan.customerId}</td>
                </tr>
                <tr>
                  <td className="p-2 bg-slate-50 font-semibold">Mobile</td>
                  <td className="p-2 font-mono">{cust?.phone || '—'}</td>
                  <td className="p-2 bg-slate-50 font-semibold">Occupation</td>
                  <td className="p-2">{cust?.occupation || '—'}</td>
                </tr>
                <tr>
                  <td className="p-2 bg-slate-50 font-semibold">Aadhaar / PAN</td>
                  <td className="p-2 font-mono">{cust?.aadhaar || '—'} / {cust?.pan || '—'}</td>
                  <td className="p-2 bg-slate-50 font-semibold">Monthly Income</td>
                  <td className="p-2 font-mono">{formatINR(cust?.monthlyIncome || 0)}</td>
                </tr>
                <tr>
                  <td className="p-2 bg-slate-50 font-semibold">Address</td>
                  <td className="p-2" colSpan={3}>{cust?.address || '—'}{[cust?.state, cust?.district, cust?.city, cust?.place, cust?.area].filter(Boolean).length ? `, ${[cust.state, cust.district, cust.city, cust.place, cust.area].filter(Boolean).join(', ')}` : ''}</td>
                </tr>
              </tbody>
            </table>
            <div className="sm:col-span-3 border border-slate-300 rounded-lg p-2 flex flex-col items-center justify-center bg-slate-50 min-h-[110px]">
              {loan.media?.customerPhoto || cust?.photoUrl ? (
                <img src={loan.media?.customerPhoto || cust?.photoUrl} alt="Applicant" className="h-24 w-20 object-cover rounded border border-slate-200" />
              ) : (
                <div className="h-24 w-20 border border-dashed border-slate-400 flex items-center justify-center text-[10px] text-slate-400 text-center px-1">
                  Passport Size Photo
                </div>
              )}
              <div className="text-[10px] text-slate-500 mt-1">Applicant Photo</div>
            </div>
          </div>
        </section>

        {/* 2. Co-Applicant & Guarantor */}
        <section className="space-y-2">
          <h3 className="text-xs font-extrabold uppercase tracking-wide text-blue-800 border-b border-slate-200 pb-1">
            2. Co-Applicant & Guarantor Details
          </h3>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="border border-slate-200 rounded-lg p-3 space-y-1">
              <div className="font-bold text-slate-700">Co-Applicant</div>
              <div><strong>Name:</strong> {loan.coApplicant?.name || cust?.coApplicant?.name || '—'}</div>
              <div><strong>Relation / Mobile:</strong> {loan.coApplicant?.relation || cust?.coApplicant?.relation || '—'} · {loan.coApplicant?.phone || cust?.coApplicant?.phone || '—'}</div>
              <div><strong>Aadhaar / PAN:</strong> <span className="font-mono">{loan.coApplicant?.aadhaarPan || '—'}</span></div>
            </div>
            <div className="border border-slate-200 rounded-lg p-3 space-y-1">
              <div className="font-bold text-slate-700">Guarantor & Referral</div>
              <div><strong>Guarantor:</strong> {cust?.guarantor?.name || '—'} ({cust?.guarantor?.phone || '—'})</div>
              <div><strong>Collections Staff:</strong> {agent?.fullName || loan.agentId || 'Direct'}</div>
              <div><strong>Branch:</strong> {branch?.name || loan.branchId}</div>
            </div>
          </div>
        </section>

        {/* 3. Asset & Sanctioned Loan Summary */}
        <section className="space-y-2">
          <h3 className="text-xs font-extrabold uppercase tracking-wide text-blue-800 border-b border-slate-200 pb-1">
            3. {isMortgage ? 'Property Collateral' : 'Vehicle'} & Loan Terms Summary
          </h3>
          <table className="w-full border border-slate-200 text-xs">
            <tbody className="divide-y divide-slate-200">
              {isMortgage ? (
                <>
                  <tr>
                    <td className="p-2 bg-slate-50 font-semibold w-1/4">Property Type</td>
                    <td className="p-2 font-semibold">{loan.mortgage?.propertyType || '—'}</td>
                    <td className="p-2 bg-slate-50 font-semibold w-1/4">Patta / Doc No</td>
                    <td className="p-2 font-mono">{loan.mortgage?.pattaNo || '—'} / {loan.mortgage?.docNo || '—'}</td>
                  </tr>
                  <tr>
                    <td className="p-2 bg-slate-50 font-semibold">Market / Guideline Value</td>
                    <td className="p-2 font-mono">{formatINR(loan.mortgage?.marketValue || 0)} / {formatINR(loan.mortgage?.guidelineValue || 0)}</td>
                    <td className="p-2 bg-slate-50 font-semibold">Repayment Mode</td>
                    <td className="p-2 font-semibold">{loan.repaymentType === 'interest_only' ? 'Interest-Only (Principal at Maturity)' : 'Standard EMI'}</td>
                  </tr>
                </>
              ) : (
                <>
                  <tr>
                    <td className="p-2 bg-slate-50 font-semibold w-1/4">Vehicle Make / Model</td>
                    <td className="p-2 font-semibold">{loan.vehicle?.type} · {loan.vehicle?.brand} {loan.vehicle?.model} {loan.vehicle?.variant}</td>
                    <td className="p-2 bg-slate-50 font-semibold w-1/4">Reg Number</td>
                    <td className="p-2 font-mono font-bold">{loan.vehicle?.regNo || '—'}</td>
                  </tr>
                  <tr>
                    <td className="p-2 bg-slate-50 font-semibold">Chassis / Engine No</td>
                    <td className="p-2 font-mono text-[11px]">{loan.vehicle?.chassisNo || '—'} / {loan.vehicle?.engineNo || '—'}</td>
                    <td className="p-2 bg-slate-50 font-semibold">Valuation / Insurer</td>
                    <td className="p-2">{formatINR(loan.vehicle?.valuation || 0)} · {loan.vehicle?.insuranceCompany || '—'}</td>
                  </tr>
                </>
              )}
              <tr>
                <td className="p-2 bg-slate-50 font-semibold">Loan Principal</td>
                <td className="p-2 font-mono font-extrabold text-blue-900">{formatINRExact(loan.principalAmount)}</td>
                <td className="p-2 bg-slate-50 font-semibold">Disbursement Mode</td>
                <td className="p-2 uppercase font-mono font-semibold">
                  {loan.disbursementMode || 'bank'}
                  {loan.disbursementMode === 'split' && ` (Cash ${formatINR(loan.disbursedCashAmount)} + Bank ${formatINR(loan.disbursedBankAmount)})`}
                </td>
              </tr>
              <tr>
                <td className="p-2 bg-slate-50 font-semibold">Interest Rate</td>
                <td className="p-2 font-mono">{loan.annualInterestRate}% p.a. ({monthlyRate}% / mo) · {formatLabel(loan.interestType)}</td>
                <td className="p-2 bg-slate-50 font-semibold">Tenure</td>
                <td className="p-2 font-mono">{loan.tenure} months</td>
              </tr>
              <tr>
                <td className="p-2 bg-slate-50 font-semibold">Total Interest / Payable</td>
                <td className="p-2 font-mono">{formatINRExact(loan.totalInterest)} / <strong>{formatINRExact(loan.totalPayable)}</strong></td>
                <td className="p-2 bg-slate-50 font-semibold">{loan.repaymentType === 'interest_only' ? 'Monthly Interest' : 'EMI Amount'}</td>
                <td className="p-2 font-mono font-extrabold text-emerald-800">{formatINRExact(loan.emiAmount)}</td>
              </tr>
              <tr>
                <td className="p-2 bg-slate-50 font-semibold">Processing / Doc Fee</td>
                <td className="p-2 font-mono">{formatINR(loan.processingFee)} / {formatINR(loan.docFee)}</td>
                <td className="p-2 bg-slate-50 font-semibold">Overdue Penalty Rule</td>
                <td className="p-2 font-mono">{loan.penaltyType === 'fixed' ? `₹${loan.penaltyRate} fixed` : `${loan.penaltyRate}%`}</td>
              </tr>
            </tbody>
          </table>
        </section>

        {/* 4. Declarations */}
        <section className="p-3.5 rounded-lg bg-slate-50 border border-slate-200 space-y-1 text-[11px] text-slate-600 leading-relaxed">
          <div className="font-bold text-slate-800 uppercase text-[10.5px]">4. Applicant & Co-Applicant Declaration</div>
          <p>
            I/We hereby declare that all particulars, KYC documents, asset details, and income disclosures submitted above are true and complete.
            I/We agree to abide by the repayment schedule, overdue penalty charges, repossession/hypothecation terms, and branch jurisdiction of{' '}
            <strong>{company.name || '360Auto Finance'}</strong> until full settlement and issuance of the official NOC.
          </p>
        </section>

        {/* 5. Signature & Thumb Impression Blocks */}
        <section className="grid grid-cols-2 sm:grid-cols-4 gap-4 pt-6 border-t border-dashed border-slate-300">
          <div className="text-center">
            {loan.media?.signature ? (
              <img src={loan.media.signature} alt="Applicant Signature" className="h-14 mx-auto object-contain mb-1" />
            ) : (
              <div className="h-14 mb-1" />
            )}
            <div className="border-t border-slate-400 pt-1 text-[10.5px] font-semibold text-slate-700">Applicant Signature</div>
          </div>
          <div className="text-center">
            {loan.media?.thumbScan ? (
              <img src={loan.media.thumbScan} alt="Thumb Impression" className="h-14 mx-auto object-contain mb-1" />
            ) : (
              <div className="h-14 w-16 mx-auto mb-1 border border-dashed border-slate-400 rounded flex items-center justify-center text-[9.5px] text-slate-400">
                Thumb Box
              </div>
            )}
            <div className="border-t border-slate-400 pt-1 text-[10.5px] font-semibold text-slate-700">Thumb Impression</div>
          </div>
          <div className="text-center">
            <div className="h-14 mb-1" />
            <div className="border-t border-slate-400 pt-1 text-[10.5px] font-semibold text-slate-700">Co-Applicant / Guarantor</div>
          </div>
          <div className="text-center">
            <div className="h-14 mb-1" />
            <div className="border-t border-slate-400 pt-1 text-[10.5px] font-semibold text-slate-700">Authorized Signatory ({branch?.code || loan.branchId})</div>
          </div>
        </section>
      </div>
    </Modal>
  );
}

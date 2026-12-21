import React, { useMemo, useState } from 'react';
import {
  CarFront,
  Wallet,
  IndianRupee,
  AlertTriangle,
  ShieldAlert,
  Banknote,
  Landmark,
  FilePlus2,
  Home,
  ReceiptIndianRupee,
  ArrowRight,
  FileWarning,
  CalendarClock,
  Calculator,
  CheckCircle2,
  Scale,
  PiggyBank,
} from 'lucide-react';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
  Cell,
} from 'recharts';
import { PageHeader, SectionCard, KpiCard, Field, inputCls, statusTextClass, formatLabel } from '../components/ui/Primitives.jsx';
import { annualToMonthlyRate, calculateLoanSchedule, formatINR, formatINRExact } from '../utils/financeEngine.js';
import activeLoansImage from '../assets/dash/Active_loans.webp';
import totalLoanAmountImage from '../assets/dash/Total_loan_amount.webp';
import todayCollectionImage from '../assets/dash/Today_collection.webp';
import pendingDuesImage from '../assets/dash/pending_dues.webp';
import closedLoansImage from '../assets/dash/closed_loans.webp';
import principalBalanceImage from '../assets/dash/principles.webp';
import seizedVehiclesImage from '../assets/dash/seized_vechiles.webp';
import cashInHandImage from '../assets/dash/Cash_in_hand.webp';
import bankBalanceImage from '../assets/dash/Bank_balance.webp';
import todayLoansImage from '../assets/dash/Today_loans.webp';
import activeClosedFdsImage from '../assets/dash/Active_closed_fds.webp';
import todayFollowupImage from '../assets/dash/today followup.webp';

function EmiCalculatorWidget() {
  const [principal, setPrincipal] = useState('150000');
  const [annualRate, setAnnualRate] = useState('14');
  const [tenure, setTenure] = useState('24');
  const [interestType, setInterestType] = useState('reducing');
  const [repaymentType, setRepaymentType] = useState('emi');

  const monthlyRate = annualToMonthlyRate(annualRate);

  const calc = useMemo(() => {
    try {
      const p = Number(principal) || 0;
      const t = Math.max(1, Math.min(240, Number(tenure) || 12));
      if (p <= 0) return null;
      return calculateLoanSchedule({
        principal: p,
        annualRate: Math.max(0, Number(annualRate) || 0),
        tenure: t,
        frequency: 'monthly',
        interestType,
        repaymentType,
      });
    } catch {
      return null;
    }
  }, [principal, annualRate, tenure, interestType, repaymentType]);

  return (
    <SectionCard
      title="Interactive EMI Amortization Calculator"
      subtitle="Quick vehicle & mortgage loan estimates with live annual-to-monthly interest conversion"
      right={
        <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-blue-700 bg-blue-50 border border-blue-200 px-2.5 py-1 rounded-xl">
          <Calculator className="w-3.5 h-3.5" />
          <span className="font-mono">{monthlyRate}% / mo</span>
        </div>
      }
    >
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5">
        <div className="xl:col-span-5 space-y-3.5">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <Field label="Loan Amount (₹)">
              <input type="number" min="1000" step="1000" className={inputCls} value={principal} onChange={(e) => setPrincipal(e.target.value)} />
            </Field>
            <Field label="Tenure (Months)">
              <input type="number" min="1" max="240" className={inputCls} value={tenure} onChange={(e) => setTenure(e.target.value)} />
            </Field>
            <Field label="Annual Interest % (p.a.)" hint={`Equivalent: ${monthlyRate}% per month`}>
              <input type="number" min="0" max="60" step="0.25" className={inputCls} value={annualRate} onChange={(e) => setAnnualRate(e.target.value)} />
            </Field>
            <Field label="Interest Method">
              <select className={inputCls} value={interestType} onChange={(e) => setInterestType(e.target.value)}>
                <option value="reducing">Reducing Balance</option>
                <option value="flat">Flat Rate</option>
              </select>
            </Field>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
            <span className="text-xs font-semibold text-slate-600">Repayment Mode</span>
            <div className="inline-flex bg-slate-100 p-1 rounded-xl">
              {[['emi', 'Standard EMI'], ['interest_only', 'Interest-Only']].map(([val, lbl]) => (
                <button
                  key={val}
                  type="button"
                  onClick={() => setRepaymentType(val)}
                  className={`px-3 py-1 text-xs font-semibold rounded-lg cursor-pointer ${
                    repaymentType === val ? 'bg-white text-blue-700 shadow-xs' : 'text-slate-600'
                  }`}
                >
                  {lbl}
                </button>
              ))}
            </div>
          </div>

          {calc && (
            <div className="grid grid-cols-3 gap-2.5 pt-1">
              <div className="p-3 rounded-xl bg-blue-50 border border-blue-200">
                <div className="text-[10.5px] font-semibold text-blue-700">{repaymentType === 'interest_only' ? 'Monthly Interest' : 'Monthly EMI'}</div>
                <div className="text-sm sm:text-base font-extrabold font-mono text-blue-950 mt-0.5 tabular-nums">{formatINRExact(calc.emiAmount)}</div>
              </div>
              <div className="p-3 rounded-xl bg-amber-50 border border-amber-200">
                <div className="text-[10.5px] font-semibold text-amber-700">Total Interest</div>
                <div className="text-sm sm:text-base font-extrabold font-mono text-amber-950 mt-0.5 tabular-nums">{formatINR(calc.totalInterest)}</div>
              </div>
              <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200">
                <div className="text-[10.5px] font-semibold text-emerald-700">Total Payable</div>
                <div className="text-sm sm:text-base font-extrabold font-mono text-emerald-950 mt-0.5 tabular-nums">{formatINR(calc.totalPayable)}</div>
              </div>
            </div>
          )}
        </div>

        <div className="xl:col-span-7 border border-slate-200 rounded-xl overflow-hidden bg-white">
          <div className="px-3.5 py-2 bg-slate-50 border-b border-slate-200 flex items-center justify-between text-xs">
            <span className="font-bold text-slate-800">Amortization Schedule Preview</span>
            <span className="font-mono text-slate-500">{calc?.schedule?.length || 0} installments</span>
          </div>
          <div className="max-h-[225px] overflow-y-auto overflow-x-auto">
            <table className="w-full text-xs">
              <thead className="bg-white sticky top-0 border-b border-slate-200 text-slate-500 text-left">
                <tr>
                  <th className="py-2 px-3 font-semibold">#</th>
                  <th className="py-2 px-3 font-semibold">Due Date</th>
                  <th className="py-2 px-3 font-semibold text-right">Opening</th>
                  <th className="py-2 px-3 font-semibold text-right">Principal</th>
                  <th className="py-2 px-3 font-semibold text-right">Interest</th>
                  <th className="py-2 px-3 font-semibold text-right">EMI / Due</th>
                  <th className="py-2 px-3 font-semibold text-right">Closing</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {(calc?.schedule || []).map((row) => (
                  <tr key={row.installmentNo} className="hover:bg-slate-50/70">
                    <td className="py-1.5 px-3 font-mono text-slate-600">{row.installmentNo}</td>
                    <td className="py-1.5 px-3 font-mono text-slate-500 whitespace-nowrap">{row.dueDate}</td>
                    <td className="py-1.5 px-3 text-right font-mono tabular-nums whitespace-nowrap">{formatINRExact(row.openingBalance)}</td>
                    <td className="py-1.5 px-3 text-right font-mono tabular-nums whitespace-nowrap">{formatINRExact(row.principalComponent)}</td>
                    <td className="py-1.5 px-3 text-right font-mono tabular-nums text-blue-700 whitespace-nowrap">{formatINRExact(row.interestComponent)}</td>
                    <td className="py-1.5 px-3 text-right font-mono tabular-nums font-bold text-slate-900 whitespace-nowrap">{formatINRExact(row.emiAmount)}</td>
                    <td className="py-1.5 px-3 text-right font-mono tabular-nums whitespace-nowrap">{formatINRExact(row.closingBalance)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </SectionCard>
  );
}

export default function DashboardView({ data, roleView, t, onNavigate, onOpenReceipt, onOpenFullView }) {
  const s = data.summary || {};
  const isStaff = roleView === 'staff';

  const collectionSplit = [
    { name: 'Principal', value: s.todayPrincipal || 0, color: '#2563EB' },
    { name: 'Interest', value: s.todayInterest || 0, color: '#0D9488' },
    { name: 'Penalty/OD', value: s.todayPenalty || 0, color: '#F59E0B' },
  ];

  const agingBuckets = [
    { shortLabel: '1–30d', count: data.loans.filter((l) => l.dpdDays >= 1 && l.dpdDays <= 30).length, color: '#3B82F6' },
    { shortLabel: '31–60d', count: data.loans.filter((l) => l.dpdDays >= 31 && l.dpdDays <= 60).length, color: '#F59E0B' },
    { shortLabel: '61–90d', count: data.loans.filter((l) => l.dpdDays >= 61 && l.dpdDays <= 90).length, color: '#EA580C' },
    { shortLabel: '90+d', count: data.loans.filter((l) => l.dpdDays > 90).length, color: '#E11D48' },
  ];

  const alerts = s.alerts || [];
  const todayStr = new Date().toISOString().slice(0, 10);
  const todayLoansList = data.loans.filter((l) => l.disbursementDate === todayStr && l.status !== 'rejected');
  const todayReceiptsList = data.receipts.filter((r) => r.receiptDate === todayStr);

  return (
    <div className="space-y-4">
      <PageHeader
        title={isStaff ? `${t('dashboard')} · ${t('roleStaff')}` : t('dashboard')}
        subtitle={`${data.company?.name || '360Auto'} · ${data.company?.rbiLicenseNo || ''} · Vehicle & Mortgage Loan Overview`}
        className="!mb-0"
      />

      {/* Quick Actions */}
      <div className="bg-white border border-slate-200 rounded-2xl p-3.5 flex flex-wrap items-center gap-2.5 shadow-[0_1px_2px_rgba(15,23,42,0.03)]">
        <div className="flex flex-wrap items-center gap-2.5">
          <span className="text-xs font-bold text-slate-500 uppercase tracking-wider px-2">
            {t('quickActions')}
          </span>
          <button
            type="button"
            onClick={() => onNavigate('loan-vehicle')}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-blue-600 hover:bg-blue-700 rounded-xl cursor-pointer transition-colors"
          >
            <CarFront className="w-3.5 h-3.5" />
            {t('newVehicleLoan')}
          </button>
          <button
            type="button"
            onClick={() => onNavigate('loan-mortgage')}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-blue-600 hover:bg-blue-700 rounded-xl cursor-pointer transition-colors"
          >
            <Home className="w-3.5 h-3.5" />
            {t('newMortgageLoan')}
          </button>
        </div>
        <div className="ml-auto flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={() => onNavigate('billing')}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-blue-600 hover:bg-blue-700 rounded-xl cursor-pointer transition-colors"
          >
            <ReceiptIndianRupee className="w-3.5 h-3.5" />
            {t('billing')}
          </button>
          <button
            type="button"
            onClick={() => onNavigate('loan-seizing')}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-blue-600 hover:bg-blue-700 rounded-xl cursor-pointer transition-colors"
          >
            <ShieldAlert className="w-3.5 h-3.5" />
            {t('seizingEntry')}
          </button>
        </div>
      </div>

      {/* Vibrant color-coded KPI cards */}
      {!isStaff ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
          <KpiCard
            label={t('activeLoans')}
            value={s.activeTotalCount ?? 0}
            subtitle={`Vehicle ${s.activeVehicleCount ?? 0} · Mortgage ${s.activeMortgageCount ?? 0}`}
            icon={CarFront}
            illustrationSrc={activeLoansImage}
            theme="blue"
            onClick={() => onNavigate('reports-active')}
          />
          <KpiCard
            label={t('totalLoanAmount')}
            value={formatINR(s.totalLoanAmount || 0)}
            subtitle={`${data.loans.length} total accounts sanctioned`}
            icon={Wallet}
            illustrationSrc={totalLoanAmountImage}
            theme="indigo"
            onClick={() => onNavigate('reports-total')}
          />
          <KpiCard
            label={t('todayCollection')}
            value={formatINR(s.todayCollectionTotal || 0)}
            subtitle={`P ${formatINR(s.todayPrincipal)} · I ${formatINR(s.todayInterest)} · OD ${formatINR(s.todayPenalty)}`}
            icon={IndianRupee}
            illustrationSrc={todayCollectionImage}
            theme="emerald"
            onClick={() => onNavigate('billing')}
          />
          <KpiCard
            label={t('pendingDues')}
            value={formatINR(s.pendingDuesAmount || 0)}
            subtitle={`${s.pendingDuesCount ?? 0} overdue · Keys ${s.keyPendingCount ?? 0} · Docs ${s.docPendingCount ?? 0}`}
            icon={AlertTriangle}
            illustrationSrc={pendingDuesImage}
            theme="amber"
            onClick={() => onNavigate('pending-vehicle')}
          />
          <KpiCard
            label="Closed Loans"
            value={s.closedLoansCount ?? 0}
            subtitle={`Settled principal ${formatINR(s.closedLoansAmount || 0)}`}
            icon={CheckCircle2}
            illustrationSrc={closedLoansImage}
            theme="teal"
            onClick={() => onNavigate('reports-closed')}
          />
          <KpiCard
            label="Principal / Interest Bal."
            value={formatINR(s.principalBalance || 0)}
            subtitle={`Int. Receivable ${formatINR(s.interestReceivable || 0)}`}
            icon={Scale}
            illustrationSrc={principalBalanceImage}
            theme="indigo"
            onClick={() => onNavigate('reports-principal')}
          />
          <KpiCard
            label="Active / Closed FDs"
            value={`${s.activeFdCount ?? 0} / ${s.closedFdCount ?? 0}`}
            subtitle={`Active ${formatINR(s.activeFdAmount || 0)} · Closed ${formatINR(s.closedFdAmount || 0)}`}
            icon={PiggyBank}
            illustrationSrc={activeClosedFdsImage}
            theme="violet"
            onClick={() => onNavigate('loan-fd')}
          />
          <KpiCard
            label={t('seizedVehicles')}
            value={s.seizedCount ?? 0}
            subtitle="In recovery yards awaiting release/auction"
            icon={ShieldAlert}
            illustrationSrc={seizedVehiclesImage}
            theme="rose"
            onClick={() => onNavigate('loan-seizing')}
          />
          <KpiCard
            label={t('cashInHand')}
            value={formatINR(s.cashInHand || 0)}
            subtitle={`Today Cash ${formatINR(s.todayCash || 0)}`}
            icon={Banknote}
            illustrationSrc={cashInHandImage}
            theme="teal"
            onClick={() => onNavigate('accounts-cashbook')}
          />
          <KpiCard
            label={t('bankBalance')}
            value={formatINR(s.bankBalance || 0)}
            subtitle={`Today UPI/Bank ${formatINR(s.todayUpiBank || 0)}`}
            icon={Landmark}
            illustrationSrc={bankBalanceImage}
            theme="cyan"
            onClick={() => onNavigate('accounts-bankbook')}
          />
          <KpiCard
            label="Today's Loans"
            value={`${s.todayLoansCount ?? todayLoansList.length}`}
            subtitle={`Disbursed ${formatINR(s.todayLoansAmount || 0)} today`}
            icon={FilePlus2}
            illustrationSrc={todayLoansImage}
            theme="blue"
            onClick={() => onNavigate('reports-active')}
          />
          <KpiCard
            label="Today's Follow-Ups"
            value={s.todayFollowupsCount ?? 0}
            subtitle={`Pending list: ${s.pendingListCount ?? (s.pendingDuesCount || 0)} items`}
            icon={CalendarClock}
            illustrationSrc={todayFollowupImage}
            theme="amber"
            onClick={() => onNavigate('pending-map')}
          />
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <KpiCard
            label="Today's Dues"
            value={formatINR(s.todayDuesAmount || s.pendingDuesAmount || 0)}
            subtitle={`${s.pendingDuesCount ?? 0} overdue accounts`}
            icon={AlertTriangle}
            illustration={CalendarClock}
            theme="amber"
            onClick={() => onNavigate('pending-vehicle')}
          />
          <KpiCard
            label="Pending List Count"
            value={s.pendingListCount ?? (s.pendingDuesCount || 0)}
            subtitle={`Keys ${s.keyPendingCount ?? 0} · Docs ${s.docPendingCount ?? 0}`}
            icon={FileWarning}
            illustration={FileWarning}
            theme="rose"
            onClick={() => onNavigate('pending-keys')}
          />
          <KpiCard
            label="Today's Follow-Up Clients"
            value={s.todayFollowupsCount ?? 0}
            subtitle="Scheduled PTP calls & field visits"
            icon={CalendarClock}
            illustration={CalendarClock}
            theme="blue"
            onClick={() => onNavigate('pending-map')}
          />
          <KpiCard
            label="Today's Collected"
            value={formatINR(s.todayCollectionTotal || 0)}
            subtitle={`Cash ${formatINR(s.todayCash || 0)} · Bank ${formatINR(s.todayUpiBank || 0)}`}
            icon={IndianRupee}
            illustration={IndianRupee}
            theme="emerald"
            onClick={() => onNavigate('billing')}
          />
        </div>
      )}

      {/* Today's Loans (Admin only) & On-Day Collections Summary List */}
      <div className={`grid grid-cols-1 ${!isStaff ? 'xl:grid-cols-2' : ''} gap-4`}>
        {!isStaff && (
          <SectionCard
            title={`Today's Loans Disbursed (${todayLoansList.length})`}
            subtitle={`Total sanctioned today: ${formatINR(s.todayLoansAmount || 0)}`}
          >
            <div className="overflow-x-auto">
              <table className="w-full text-xs">
                <thead>
                  <tr className="border-b border-slate-200 text-slate-500 text-left">
                    <th className="py-2 pr-3 font-semibold">Loan No</th>
                    <th className="py-2 pr-3 font-semibold">Customer · Timing</th>
                    <th className="py-2 pr-3 font-semibold text-right">Principal</th>
                    <th className="py-2 font-semibold text-right">Net Disb.</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {todayLoansList.length === 0 ? (
                    <tr><td colSpan={4} className="py-6 text-center text-slate-500">No loans disbursed today yet.</td></tr>
                  ) : todayLoansList.map((l) => {
                    const cust = data.customers.find((c) => c.id === l.customerId);
                    return (
                      <tr key={l.id} className="hover:bg-slate-50">
                        <td className="py-2 pr-3 font-mono font-bold text-blue-700">{l.loanNo}</td>
                        <td className="py-2 pr-3">
                          <div className="font-semibold text-slate-900">{cust?.fullName}</div>
                          <div className="text-[10.5px] text-slate-500 uppercase">{l.loanType} · {l.interestTiming === 'pre' ? 'Pre-Interest' : 'Post-Interest'}</div>
                        </td>
                        <td className="py-2 pr-3 text-right font-mono font-bold">{formatINR(l.principalAmount)}</td>
                        <td className="py-2 text-right font-mono font-bold text-emerald-700">{formatINR(l.netDisbursedAmount ?? l.principalAmount)}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </SectionCard>
        )}

        <SectionCard
          title={`On-Day Collections Summary (${todayReceiptsList.length})`}
          subtitle={`Cash ${formatINR(s.todayCash || 0)} · Bank/UPI ${formatINR(s.todayUpiBank || 0)} · Total ${formatINR(s.todayCollectionTotal || 0)}`}
        >
          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead>
                <tr className="border-b border-slate-200 text-slate-500 text-left">
                  <th className="py-2 pr-3 font-semibold">Receipt</th>
                  <th className="py-2 pr-3 font-semibold">Customer</th>
                  <th className="py-2 pr-3 font-semibold">Mode</th>
                  <th className="py-2 text-right font-semibold">Amount</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {todayReceiptsList.length === 0 ? (
                  <tr><td colSpan={4} className="py-6 text-center text-slate-500">No collections recorded today.</td></tr>
                ) : todayReceiptsList.map((r) => {
                  const cust = data.customers.find((c) => c.id === r.customerId);
                  return (
                    <tr key={r.id} className="hover:bg-slate-50">
                      <td className="py-2 pr-3 font-mono font-semibold text-slate-900">{r.receiptNo}</td>
                      <td className="py-2 pr-3 font-semibold text-slate-800">{cust?.fullName || '—'}</td>
                      <td className="py-2 pr-3 uppercase text-[10.5px] font-bold text-blue-700">{r.paymentMode}</td>
                      <td className="py-2 text-right font-mono font-bold text-emerald-700">{formatINR(r.amountReceived)}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </SectionCard>
      </div>

      {/* Charts & Priority Alerts */}
      <div className="grid grid-cols-1 xl:grid-cols-3 gap-4">
        <SectionCard
          title="Today's Collection Split"
          subtitle="Principal · Interest · Penalty/OD breakup"
        >
          <div className="h-[220px]">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={collectionSplit} margin={{ top: 10, right: 10, left: 0, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                <XAxis dataKey="name" tick={{ fontSize: 11, fill: '#475569' }} axisLine={false} tickLine={false} />
                <YAxis tick={{ fontSize: 11, fill: '#64748B' }} axisLine={false} tickLine={false} width={56} tickFormatter={(v) => `₹${Math.round(v / 1000)}k`} />
                <Tooltip formatter={(v) => formatINR(v)} contentStyle={{ borderRadius: 12, borderColor: '#E2E8F0', fontSize: 12 }} />
                <Bar dataKey="value" radius={[8, 8, 0, 0]} maxBarSize={48}>
                  {collectionSplit.map((item) => (
                    <Cell key={item.name} fill={item.color} />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </SectionCard>

        <SectionCard
          title="Overdue Aging Buckets"
          subtitle="Active loan count by Days Past Due (DPD)"
        >
          <div className="h-[220px]">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={agingBuckets} margin={{ top: 10, right: 10, left: 0, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                <XAxis dataKey="shortLabel" interval={0} tick={{ fontSize: 11, fill: '#475569' }} axisLine={false} tickLine={false} />
                <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: '#64748B' }} axisLine={false} tickLine={false} width={32} />
                <Tooltip formatter={(v) => [`${v} loan(s)`, 'Accounts']} contentStyle={{ borderRadius: 12, borderColor: '#E2E8F0', fontSize: 12 }} />
                <Bar dataKey="count" radius={[8, 8, 0, 0]} maxBarSize={44}>
                  {agingBuckets.map((item) => (
                    <Cell key={item.shortLabel} fill={item.color} />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </SectionCard>

        <SectionCard
          title={t('alertsTitle')}
          subtitle={`${alerts.length} actionable reminders`}
        >
          <div className="space-y-2.5 max-h-[220px] overflow-y-auto pr-1">
            {alerts.length === 0 ? (
              <div className="text-xs text-slate-500 py-8 text-center">All dues, keys, and renewals are clear.</div>
            ) : (
              alerts.map((al) => (
                <button
                  key={al.id}
                  type="button"
                  onClick={() => onNavigate(al.targetView)}
                  className="w-full text-left flex items-start justify-between gap-3 p-3 rounded-xl bg-slate-50 hover:bg-blue-50/60 border border-slate-200/80 transition-colors cursor-pointer"
                >
                  <div className="min-w-0">
                    <div className={`text-xs font-bold flex items-center gap-1.5 ${al.severity === 'critical' ? 'text-rose-700' : 'text-amber-700'}`}>
                      <CalendarClock className="w-3.5 h-3.5 shrink-0" />
                      <span className="truncate">{al.title}</span>
                    </div>
                    <div className="text-[11px] text-slate-600 mt-0.5 truncate">{al.detail}</div>
                  </div>
                  <ArrowRight className="w-3.5 h-3.5 text-slate-400 shrink-0 mt-0.5" />
                </button>
              ))
            )}
          </div>
        </SectionCard>
      </div>

      {/* Standalone Interactive EMI Amortization Calculator */}
      <EmiCalculatorWidget />

      {/* Recent Loans & Recent Receipts */}
      <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
        <SectionCard
          title="Recent Vehicle & Mortgage Loans"
          right={
            <button type="button" onClick={() => onNavigate('reports-active')} className="text-xs font-semibold text-blue-600 hover:text-blue-800 cursor-pointer">
              {t('viewAll')}
            </button>
          }
        >
          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead>
                <tr className="border-b border-slate-200 text-slate-500 text-left">
                  <th className="py-2 pr-3 font-semibold">Loan No</th>
                  <th className="py-2 pr-3 font-semibold">Borrower · Asset</th>
                  <th className="py-2 pr-3 font-semibold text-right">Principal</th>
                  <th className="py-2 font-semibold text-right">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {data.loans.slice(0, 6).map((l) => {
                  const cust = data.customers.find((c) => c.id === l.customerId);
                  const asset = l.loanType === 'mortgage'
                    ? l.mortgage?.pattaNo || 'Property'
                    : l.vehicle?.regNo || 'Vehicle';
                  return (
                    <tr
                      key={l.id}
                      onClick={() => onOpenFullView?.(l)}
                      className="hover:bg-blue-50/60 cursor-pointer transition-colors"
                    >
                      <td className="py-2.5 pr-3 font-mono font-semibold text-blue-700 whitespace-nowrap underline-offset-2 hover:underline">{l.loanNo}</td>
                      <td className="py-2.5 pr-3 text-slate-700">
                        <div className="font-semibold text-slate-900 truncate max-w-[180px]">{cust?.fullName || '—'}</div>
                        <div className="text-[11px] text-slate-500">{l.loanType === 'mortgage' ? 'Mortgage' : 'Vehicle'} · {asset}</div>
                      </td>
                      <td className="py-2.5 pr-3 text-right font-mono tabular-nums font-semibold text-slate-900 whitespace-nowrap">{formatINR(l.principalAmount)}</td>
                      <td className={`py-2.5 text-right whitespace-nowrap ${statusTextClass(l.status)}`}>{formatLabel(l.status)}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </SectionCard>

        <SectionCard
          title="Recent Billing Receipts"
          right={
            <button type="button" onClick={() => onNavigate('billing')} className="text-xs font-semibold text-blue-600 hover:text-blue-800 cursor-pointer">
              {t('viewAll')}
            </button>
          }
        >
          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead>
                <tr className="border-b border-slate-200 text-slate-500 text-left">
                  <th className="py-2 pr-3 font-semibold">Receipt</th>
                  <th className="py-2 pr-3 font-semibold">Borrower · Mode</th>
                  <th className="py-2 pr-3 font-semibold text-right">Amount</th>
                  <th className="py-2 font-semibold text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {data.receipts.slice(0, 6).map((r) => {
                  const cust = data.customers.find((c) => c.id === r.customerId);
                  return (
                    <tr key={r.id} className="hover:bg-slate-50/70">
                      <td className="py-2.5 pr-3 font-mono font-semibold text-slate-900 whitespace-nowrap">{r.receiptNo}</td>
                      <td className="py-2.5 pr-3">
                        <div className="font-semibold text-slate-900 truncate max-w-[160px]">{cust?.fullName || '—'}</div>
                        <div className="text-[11px] text-slate-500 uppercase">{r.paymentMode} · {r.receiptDate}</div>
                      </td>
                      <td className="py-2.5 pr-3 text-right font-mono tabular-nums font-bold text-emerald-700 whitespace-nowrap">{formatINR(r.amountReceived)}</td>
                      <td className="py-2.5 text-right whitespace-nowrap">
                        <button
                          type="button"
                          onClick={() => onOpenReceipt(r)}
                          className="text-blue-600 hover:text-blue-800 font-semibold cursor-pointer"
                        >
                          Print
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </SectionCard>
      </div>
    </div>
  );
}

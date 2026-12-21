import React, { useMemo, useState } from 'react';
import CompanyPrintBranding from '../components/CompanyPrintBranding.jsx';
import {
  Plus,
  Eye,
  Trash2,
  Download,
  Printer,
  CheckCircle2,
  BookOpen,
  Banknote,
  Landmark,
  FileSpreadsheet,
  TrendingUp,
  Scale,
  Building2,
  Coins,
  Handshake,
  XCircle,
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
import {
  formatINR,
  formatINRExact,
  calculateDenominationTotal,
  LEDGER_CATEGORIES,
  computeLedgerStatement,
  verifyTrialBalance,
  roundMoney,
} from '../utils/financeEngine.js';

function downloadCsv(filename, headers, rows) {
  const esc = (v) => `"${String(v ?? '').replace(/"/g, '""')}"`;
  const csv = [headers.map(esc).join(','), ...rows.map((r) => r.map(esc).join(','))].join('\n');
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

const VIEW_META = {
  'accounts-ledger': { title: 'Ledger (Chart of Accounts)', subtitle: 'Asset, Liability, Income, and Expense account heads with live running balances' },
  'accounts-voucher': { title: 'Voucher Entries', subtitle: 'Post Income, Expense, Receipt, and double-entry Journal vouchers' },
  'accounts-daybook': { title: 'Day Book', subtitle: 'Complete chronological register of daily debit and credit transactions' },
  'accounts-cashbook': { title: 'Cash Book & Closing', subtitle: 'Cash inflows/outflows, Cash-in-Hand balance, and manager-approved day-end closing' },
  'accounts-bankbook': { title: 'Bank & UPI Book', subtitle: 'Bank current accounts, UPI collections, and disbursements' },
  'accounts-trial-balance': { title: 'Trial Balance', subtitle: 'Balanced verification of all Debit (Dr) and Credit (Cr) ledger heads' },
  'accounts-pnl': { title: 'Profit and Loss', subtitle: 'Operating income vs expenses statement with live Net Profit' },
  'accounts-balance-sheet': { title: 'Balance Sheet', subtitle: 'Statement of Assets vs Liabilities, Capital, and Retained Profit' },
  'accounts-cash-tally': { title: 'Cash Handover & Denomination Tally', subtitle: 'Count physical currency notes & coins, lock variance, and approve cashier handovers' },
  'accounts-branch-pnl': { title: 'Branch-Wise P&L Comparison', subtitle: 'Compare Income, Expenses, Disbursements, Collections & Net Profit per Branch ID' },
  'accounts-investors': { title: 'Investor / Partner Capital Pool', subtitle: 'Track partner capital, profit share %, annual rate, interest payouts, and ROI' },
};

export default function AccountsViews({ activeView = 'accounts-ledger', data, onRefresh, onToast, onRequireAuth }) {
  const [search, setSearch] = useState('');
  const [groupFilter, setGroupFilter] = useState('all');
  const [categoryFilter, setCategoryFilter] = useState('all');
  const [voucherTypeFilter, setVoucherTypeFilter] = useState('all');
  const [statementLedger, setStatementLedger] = useState(null);

  // Modals
  const [ledgerModalOpen, setLedgerModalOpen] = useState(false);
  const [ledgerForm, setLedgerForm] = useState({
    code: '',
    name: '',
    ledgerCategory: 'Seizing Bata, Insurance & Office Expenses',
    group: 'Expense',
    subGroup: 'Operating',
    balance: 0,
  });

  const [voucherModalOpen, setVoucherModalOpen] = useState(false);
  const [voucherForm, setVoucherForm] = useState({
    type: 'expense',
    branchId: data.branches?.[0]?.id || 'BR-1',
    ledgerName: 'Branch Rent & Utilities',
    paymentMode: 'cash',
    debitLedgerName: '',
    creditLedgerName: '',
    amount: '',
    narration: '',
  });

  const [closingModalOpen, setClosingModalOpen] = useState(false);
  const [physicalCash, setPhysicalCash] = useState('');

  const [viewItem, setViewItem] = useState(null);
  const [deleteTarget, setDeleteTarget] = useState(null);

  // Cash Handover Denomination Tally state
  const [handoverModalOpen, setHandoverModalOpen] = useState(false);
  const [handoverBranchId, setHandoverBranchId] = useState(data.branches?.[0]?.id || 'BR-1');
  const [handoverNotes, setHandoverNotes] = useState('');
  const [denomCounts, setDenomCounts] = useState({ 500: 0, 200: 0, 100: 0, 50: 0, 20: 0, 10: 0, coins: 0 });
  const countedCashTotal = useMemo(() => calculateDenominationTotal(denomCounts), [denomCounts]);

  // Investor Capital Pool state
  const [investorModalOpen, setInvestorModalOpen] = useState(false);
  const [investorForm, setInvestorForm] = useState({
    name: '', phone: '', branchId: data.branches?.[0]?.id || 'BR-1',
    capitalInvested: '', sharePct: 10, interestRateAnnual: 12,
  });
  const [payoutTarget, setPayoutTarget] = useState(null);
  const [payoutAmount, setPayoutAmount] = useState('');

  const meta = VIEW_META[activeView] || VIEW_META['accounts-ledger'];
  const ledgers = data.ledgers || [];
  const vouchers = data.vouchers || [];
  const branches = data.branches || [];
  const closings = data.dayEndClosings || [];
  const cashHandovers = data.cashHandovers || [];
  const investors = data.investors || [];

  const branchName = (id) => branches.find((b) => b.id === id)?.name || id || '—';

  const assets = useMemo(() => ledgers.filter((l) => l.group === 'Asset'), [ledgers]);
  const liabilities = useMemo(() => ledgers.filter((l) => l.group === 'Liability'), [ledgers]);
  const capitals = useMemo(() => ledgers.filter((l) => l.group === 'Capital'), [ledgers]);
  const incomes = useMemo(() => ledgers.filter((l) => l.group === 'Income'), [ledgers]);
  const expenses = useMemo(() => ledgers.filter((l) => l.group === 'Expense'), [ledgers]);

  const tb = useMemo(() => verifyTrialBalance(ledgers), [ledgers]);
  const totalAssets = tb.totalAssets;
  const totalLiabilities = tb.totalLiabilities;
  const totalCapital = tb.totalCapital;
  const totalIncome = tb.totalIncome;
  const totalExpense = tb.totalExpenses;
  const netProfit = tb.netProfit;

  const totalDrTrial = tb.totalDr;
  const totalCrTrial = tb.totalCr;

  const categoryTotals = useMemo(() => {
    return LEDGER_CATEGORIES.map((cat) => {
      const items = ledgers.filter((l) => (l.ledgerCategory || '') === cat.id || (!l.ledgerCategory && l.group === cat.group && l.subGroup === cat.subGroup));
      const total = roundMoney(items.reduce((s, l) => s + (Number(l.balance) || 0), 0));
      return { ...cat, count: items.length, total };
    });
  }, [ledgers]);

  const activeStatement = useMemo(
    () => (statementLedger ? computeLedgerStatement(statementLedger, vouchers) : null),
    [statementLedger, vouchers]
  );

  const cashVouchers = useMemo(
    () => vouchers.filter((v) => v.debitLedger?.toLowerCase().includes('cash') || v.creditLedger?.toLowerCase().includes('cash')),
    [vouchers]
  );
  const bankVouchers = useMemo(
    () => vouchers.filter((v) => {
      const dr = (v.debitLedger || '').toLowerCase();
      const cr = (v.creditLedger || '').toLowerCase();
      return dr.includes('bank') || dr.includes('upi') || cr.includes('bank') || cr.includes('upi');
    }),
    [vouchers]
  );

  const filteredLedgers = useMemo(() => {
    const q = search.trim().toLowerCase();
    return ledgers.filter((l) => {
      if (groupFilter !== 'all' && l.group !== groupFilter) return false;
      if (categoryFilter !== 'all' && (l.ledgerCategory || '') !== categoryFilter) return false;
      if (!q) return true;
      return `${l.id} ${l.code} ${l.name} ${l.group} ${l.subGroup} ${l.ledgerCategory || ''}`.toLowerCase().includes(q);
    });
  }, [ledgers, groupFilter, categoryFilter, search]);

  const filteredVouchers = useMemo(() => {
    const q = search.trim().toLowerCase();
    const base = activeView === 'accounts-cashbook'
      ? cashVouchers
      : activeView === 'accounts-bankbook'
        ? bankVouchers
        : vouchers;
    return base.filter((v) => {
      if (voucherTypeFilter !== 'all' && v.type !== voucherTypeFilter) return false;
      if (!q) return true;
      return `${v.voucherNo} ${v.debitLedger} ${v.creditLedger} ${v.narration} ${v.createdBy} ${v.date}`.toLowerCase().includes(q);
    });
  }, [activeView, cashVouchers, bankVouchers, vouchers, voucherTypeFilter, search]);

  const handleCreateLedger = async (e) => {
    e.preventDefault();
    try {
      await api.post('/accounts/ledgers', { ...ledgerForm, balance: Number(ledgerForm.balance) || 0 });
      onToast(`Ledger "${ledgerForm.name}" created.`);
      setLedgerModalOpen(false);
      setLedgerForm({ code: '', name: '', group: 'Expense', subGroup: 'Operating', balance: 0 });
      onRefresh();
    } catch (err) {
      if (err.status === 401) onRequireAuth();
      else onToast(err.message, 'error');
    }
  };

  const handleCreateVoucher = async (e) => {
    e.preventDefault();
    try {
      const payload = voucherForm.type === 'journal'
        ? {
            type: 'journal',
            branchId: voucherForm.branchId,
            debitLedgerName: voucherForm.debitLedgerName,
            creditLedgerName: voucherForm.creditLedgerName,
            amount: Number(voucherForm.amount),
            narration: voucherForm.narration,
          }
        : {
            type: voucherForm.type,
            branchId: voucherForm.branchId,
            ledgerName: voucherForm.ledgerName,
            paymentMode: voucherForm.paymentMode,
            amount: Number(voucherForm.amount),
            narration: voucherForm.narration,
          };
      await api.post('/vouchers', payload);
      onToast('Voucher posted to double-entry books.');
      setVoucherModalOpen(false);
      setVoucherForm({ ...voucherForm, amount: '', narration: '' });
      onRefresh();
    } catch (err) {
      if (err.status === 401) onRequireAuth();
      else onToast(err.message, 'error');
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    try {
      if (deleteTarget.kind === 'ledger') {
        await api.del(`/accounts/ledgers/${deleteTarget.id}`);
        onToast(`Ledger "${deleteTarget.label}" deleted.`);
      } else if (deleteTarget.kind === 'voucher') {
        await api.del(`/vouchers/${deleteTarget.id}`);
        onToast(`Voucher ${deleteTarget.label} deleted.`);
      }
      setDeleteTarget(null);
      onRefresh();
    } catch (err) {
      if (err.status === 401) onRequireAuth();
      else onToast(err.message, 'error');
    }
  };

  const handleDayEndSubmit = async (e) => {
    e.preventDefault();
    try {
      await api.post('/day-end', { physicalCash: Number(physicalCash) || 0 });
      onToast('Day-end closing submitted for manager approval.');
      setPhysicalCash('');
      setClosingModalOpen(false);
      onRefresh();
    } catch (err) {
      if (err.status === 401) onRequireAuth();
      else onToast(err.message, 'error');
    }
  };

  const handleApproveClosing = async (id) => {
    try {
      await api.post(`/day-end/${id}/approve`, {});
      onToast('Day-end closing approved.');
      onRefresh();
    } catch (err) {
      if (err.status === 401) onRequireAuth();
      else onToast(err.message, 'error');
    }
  };

  const handleCreateHandover = async (e) => {
    e.preventDefault();
    try {
      await api.post('/cash-handovers', {
        branchId: handoverBranchId,
        counts: denomCounts,
        expectedCash: data.summary?.cashInHand || 0,
        notes: handoverNotes,
      });
      onToast(`Cash handover tally (${formatINR(countedCashTotal)}) submitted for approval.`);
      setHandoverModalOpen(false);
      setHandoverNotes('');
      setDenomCounts({ 500: 0, 200: 0, 100: 0, 50: 0, 20: 0, 10: 0, coins: 0 });
      onRefresh();
    } catch (err) {
      if (err.status === 401) onRequireAuth();
      else onToast(err.message, 'error');
    }
  };

  const handleApproveHandover = async (id, action = 'approve') => {
    try {
      await api.patch(`/cash-handovers/${id}/approve`, { action });
      onToast(`Cash handover ${action === 'reject' ? 'rejected' : 'approved'}.`);
      onRefresh();
    } catch (err) {
      if (err.status === 401) onRequireAuth();
      else onToast(err.message, 'error');
    }
  };

  const handleCreateInvestor = async (e) => {
    e.preventDefault();
    try {
      await api.post('/investors', {
        ...investorForm,
        capitalInvested: Number(investorForm.capitalInvested) || 0,
        sharePct: Number(investorForm.sharePct) || 0,
        interestRateAnnual: Number(investorForm.interestRateAnnual) || 12,
      });
      onToast(`Investor "${investorForm.name}" added & bank voucher posted.`);
      setInvestorModalOpen(false);
      setInvestorForm({ name: '', phone: '', branchId: branches[0]?.id || 'BR-1', capitalInvested: '', sharePct: 10, interestRateAnnual: 12 });
      onRefresh();
    } catch (err) {
      if (err.status === 401) onRequireAuth();
      else onToast(err.message, 'error');
    }
  };

  const handleInvestorPayout = async (e) => {
    e.preventDefault();
    if (!payoutTarget) return;
    try {
      await api.post(`/investors/${payoutTarget.id}/payout`, { amount: Number(payoutAmount) || 0 });
      onToast(`Payout ${formatINR(payoutAmount)} recorded for ${payoutTarget.name}.`);
      setPayoutTarget(null);
      setPayoutAmount('');
      onRefresh();
    } catch (err) {
      if (err.status === 401) onRequireAuth();
      else onToast(err.message, 'error');
    }
  };

  const handleDeleteInvestor = async (inv) => {
    try {
      await api.del(`/investors/${inv.id}`);
      onToast(`Removed investor "${inv.name}".`);
      onRefresh();
    } catch (err) {
      if (err.status === 401) onRequireAuth();
      else onToast(err.message, 'error');
    }
  };

  const branchPnlRows = useMemo(() => {
    return branches.map((b) => {
      const bLoans = (data.loans || []).filter((l) => l.branchId === b.id);
      const bReceipts = (data.receipts || []).filter((r) => r.branchId === b.id);
      const bVouchers = vouchers.filter((v) => v.branchId === b.id);
      const disbursements = roundMoney(bLoans.reduce((s, l) => s + (Number(l.principalAmount) || 0), 0));
      const collections = roundMoney(bReceipts.reduce((s, r) => s + (Number(r.amountReceived) || 0), 0));
      const interestIncome = roundMoney(bReceipts.reduce((s, r) => s + (Number(r.interestSplit) || 0) + (Number(r.penaltySplit) || 0) + (Number(r.bounceSplit) || 0), 0));
      const feeIncome = roundMoney(bLoans.reduce((s, l) => s + (Number(l.processingFee) || 0) + (Number(l.docFee) || 0), 0));
      const otherIncome = roundMoney(bVouchers.filter((v) => v.type === 'income').reduce((s, v) => s + (Number(v.amount) || 0), 0));
      const expensesTotal = roundMoney(bVouchers.filter((v) => v.type === 'expense').reduce((s, v) => s + (Number(v.amount) || 0), 0));
      const incomeTotal = roundMoney(interestIncome + feeIncome + otherIncome);
      const netProfitBranch = roundMoney(incomeTotal - expensesTotal);
      return {
        branch: b,
        loanCount: bLoans.length,
        disbursements,
        collections,
        incomeTotal,
        expensesTotal,
        netProfit: netProfitBranch,
      };
    });
  }, [branches, data.loans, data.receipts, vouchers]);

  const renderTopActions = () => {
    if (activeView === 'accounts-ledger') {
      return (
        <button type="button" onClick={() => setLedgerModalOpen(true)} className={primaryBtnCls}>
          <Plus className="w-4 h-4" /> Create New
        </button>
      );
    }
    if (activeView === 'accounts-voucher') {
      return (
        <button type="button" onClick={() => setVoucherModalOpen(true)} className={primaryBtnCls}>
          <Plus className="w-4 h-4" /> Create New
        </button>
      );
    }
    if (activeView === 'accounts-cashbook') {
      return (
        <>
          <button type="button" onClick={() => setClosingModalOpen(true)} className={successBtnCls}>
            <Plus className="w-4 h-4" /> Day-End Closing
          </button>
          <button type="button" onClick={() => setVoucherModalOpen(true)} className={primaryBtnCls}>
            <Plus className="w-4 h-4" /> Create New
          </button>
        </>
      );
    }
    if (activeView === 'accounts-cash-tally') {
      return (
        <button type="button" onClick={() => setHandoverModalOpen(true)} className={primaryBtnCls}>
          <Plus className="w-4 h-4" /> New Cash Handover
        </button>
      );
    }
    if (activeView === 'accounts-investors') {
      return (
        <button type="button" onClick={() => setInvestorModalOpen(true)} className={primaryBtnCls}>
          <Plus className="w-4 h-4" /> Add Investor
        </button>
      );
    }
    if (activeView === 'accounts-daybook' || activeView === 'accounts-bankbook') {
      return (
        <>
          <button
            type="button"
            onClick={() => downloadCsv(
              `${activeView}.csv`,
              ['Voucher No', 'Date', 'Branch', 'Type', 'Debit Ledger', 'Credit Ledger', 'Amount', 'Narration', 'By'],
              filteredVouchers.map((v) => [v.voucherNo, v.date, branchName(v.branchId), v.type, v.debitLedger, v.creditLedger, v.amount, v.narration, v.createdBy])
            )}
            className={secondaryBtnCls}
          >
            <Download className="w-4 h-4" /> Export CSV
          </button>
          <button type="button" onClick={() => window.print()} className={primaryBtnCls}>
            <Printer className="w-4 h-4" /> Print
          </button>
        </>
      );
    }
    return (
      <>
        <button type="button" onClick={() => setVoucherModalOpen(true)} className={secondaryBtnCls}>
          <Plus className="w-4 h-4" /> Create New
        </button>
        <button type="button" onClick={() => window.print()} className={primaryBtnCls}>
          <Printer className="w-4 h-4" /> Print Statement
        </button>
      </>
    );
  };

  const renderVoucherTable = (list, showActions = true) => {
    const focusKeyword = activeView === 'accounts-cashbook' ? 'cash' : (activeView === 'accounts-bankbook' ? 'bank' : null);
    const chrono = list.slice().reverse();
    let runningBookBal = 0;
    const rowsWithRunning = chrono.map((v) => {
      const amt = roundMoney(Number(v.amount) || 0);
      let drAmt = amt;
      let crAmt = amt;
      if (focusKeyword) {
        const isDrBook = (v.debitLedger || '').toLowerCase().includes(focusKeyword) || (focusKeyword === 'bank' && (v.debitLedger || '').toLowerCase().includes('upi'));
        const isCrBook = (v.creditLedger || '').toLowerCase().includes(focusKeyword) || (focusKeyword === 'bank' && (v.creditLedger || '').toLowerCase().includes('upi'));
        drAmt = isDrBook ? amt : 0;
        crAmt = isCrBook ? amt : 0;
        runningBookBal = roundMoney(runningBookBal + drAmt - crAmt);
      } else {
        runningBookBal = roundMoney(runningBookBal + amt);
      }
      return { ...v, _dr: drAmt, _cr: crAmt, _running: runningBookBal };
    }).reverse();

    return (
      <div className="overflow-x-auto">
        <table className="w-full text-xs">
          <thead>
            <tr className="border-b border-slate-200 text-slate-500 text-left">
              <th className="py-2.5 pr-3 font-semibold whitespace-nowrap">Voucher No</th>
              <th className="py-2.5 pr-3 font-semibold whitespace-nowrap">Date · Branch</th>
              <th className="py-2.5 pr-3 font-semibold whitespace-nowrap">Type</th>
              <th className="py-2.5 pr-3 font-semibold">Debit (Dr) → Credit (Cr)</th>
              <th className="py-2.5 pr-3 font-semibold">Narration</th>
              <th className="py-2.5 pr-3 font-semibold text-right whitespace-nowrap">Dr (₹)</th>
              <th className="py-2.5 pr-3 font-semibold text-right whitespace-nowrap">Cr (₹)</th>
              <th className="py-2.5 pr-3 font-semibold text-right whitespace-nowrap">Running Bal.</th>
              {showActions && <th className="py-2.5 font-semibold text-right whitespace-nowrap">Action</th>}
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {rowsWithRunning.length === 0 ? (
              <tr>
                <td colSpan={showActions ? 9 : 8} className="py-8 text-center text-slate-500">
                  No vouchers match the current filters.
                </td>
              </tr>
            ) : (
              rowsWithRunning.map((v) => (
                <tr key={v.id} className="hover:bg-slate-50/70">
                  <td className="py-2.5 pr-3 font-mono font-semibold text-slate-900 whitespace-nowrap">{v.voucherNo}</td>
                  <td className="py-2.5 pr-3 whitespace-nowrap">
                    <div className="text-slate-800 font-medium">{v.date}</div>
                    <div className="text-[11px] text-slate-500">{branchName(v.branchId)}</div>
                  </td>
                  <td className={`py-2.5 pr-3 whitespace-nowrap font-semibold ${v.type === 'expense' ? 'text-rose-700' : v.type === 'income' || v.type === 'receipt' ? 'text-emerald-700' : 'text-blue-700'}`}>
                    {formatLabel(v.type)}
                  </td>
                  <td className="py-2.5 pr-3 text-slate-700">
                    <span className="font-semibold text-blue-800">{v.debitLedger}</span>
                    <span className="text-slate-400 mx-1.5">→</span>
                    <span className="font-semibold text-emerald-800">{v.creditLedger}</span>
                  </td>
                  <td className="py-2.5 pr-3 text-slate-500 max-w-[200px] truncate">{v.narration}</td>
                  <td className="py-2.5 pr-3 text-right font-mono tabular-nums font-semibold text-blue-800 whitespace-nowrap">{v._dr > 0 ? formatINRExact(v._dr) : '—'}</td>
                  <td className="py-2.5 pr-3 text-right font-mono tabular-nums font-semibold text-emerald-800 whitespace-nowrap">{v._cr > 0 ? formatINRExact(v._cr) : '—'}</td>
                  <td className="py-2.5 pr-3 text-right font-mono tabular-nums font-bold text-slate-900 whitespace-nowrap">{formatINRExact(v._running)}</td>
                  {showActions && (
                    <td className="py-2.5 text-right whitespace-nowrap">
                      <ActionMenu
                        items={[
                          { label: 'Full View', icon: Eye, onClick: () => setViewItem({ kind: 'voucher', data: v }) },
                          { label: 'Delete', icon: Trash2, danger: true, onClick: () => setDeleteTarget({ kind: 'voucher', id: v.id, label: v.voucherNo }) },
                        ]}
                      />
                    </td>
                  )}
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    );
  };

  return (
    <div className="space-y-5">
      <CompanyPrintBranding company={data.company} />
      <PageHeader title={meta.title} subtitle={meta.subtitle} actions={renderTopActions()} />

      {/* Quick Light KPI Summary Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="p-4 rounded-2xl bg-emerald-50 border border-emerald-200 flex items-center justify-between gap-2">
          <div>
            <div className="text-[11px] font-semibold text-emerald-700">Cash-in-Hand</div>
            <div className="text-lg font-extrabold font-mono tabular-nums text-emerald-950 mt-0.5">{formatINR(data.summary?.cashInHand)}</div>
          </div>
          <Banknote className="w-6 h-6 text-emerald-600/80 shrink-0" />
        </div>
        <div className="p-4 rounded-2xl bg-cyan-50 border border-cyan-200 flex items-center justify-between gap-2">
          <div>
            <div className="text-[11px] font-semibold text-cyan-700">Bank Balance</div>
            <div className="text-lg font-extrabold font-mono tabular-nums text-cyan-950 mt-0.5">{formatINR(data.summary?.bankBalance)}</div>
          </div>
          <Landmark className="w-6 h-6 text-cyan-600/80 shrink-0" />
        </div>
        <div className="p-4 rounded-2xl bg-blue-50 border border-blue-200 flex items-center justify-between gap-2">
          <div>
            <div className="text-[11px] font-semibold text-blue-700">Total Income</div>
            <div className="text-lg font-extrabold font-mono tabular-nums text-blue-950 mt-0.5">{formatINR(totalIncome)}</div>
          </div>
          <TrendingUp className="w-6 h-6 text-blue-600/80 shrink-0" />
        </div>
        <div className="p-4 rounded-2xl bg-violet-50 border border-violet-200 flex items-center justify-between gap-2">
          <div>
            <div className="text-[11px] font-semibold text-violet-700">Net Profit</div>
            <div className={`text-lg font-extrabold font-mono tabular-nums mt-0.5 ${netProfit >= 0 ? 'text-violet-950' : 'text-rose-700'}`}>{formatINR(netProfit)}</div>
          </div>
          <Scale className="w-6 h-6 text-violet-600/80 shrink-0" />
        </div>
      </div>

      {/* LEDGER VIEW */}
      {activeView === 'accounts-ledger' && (
        <div className="space-y-4">
          {/* 7 Explicit Ledger Group Categorization Cards */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
            <button
              type="button"
              onClick={() => setCategoryFilter('all')}
              className={`text-left p-3 rounded-xl border transition-colors cursor-pointer ${
                categoryFilter === 'all' ? 'bg-blue-600 text-white border-blue-600 shadow-xs' : 'bg-blue-50 text-blue-900 border-blue-200 hover:bg-blue-100/70'
              }`}
            >
              <div className={`text-[10.5px] font-semibold ${categoryFilter === 'all' ? 'text-blue-100' : 'text-blue-700'}`}>All Ledger Groups</div>
              <div className="text-sm font-extrabold font-mono mt-0.5">{ledgers.length} accounts · {tb.balanced ? 'Balanced ✓' : 'Check Diff'}</div>
            </button>
            {categoryTotals.map((cat) => {
              const active = categoryFilter === cat.id;
              return (
                <button
                  key={cat.id}
                  type="button"
                  onClick={() => setCategoryFilter(active ? 'all' : cat.id)}
                  className={`text-left p-3 rounded-xl border transition-colors cursor-pointer ${
                    active ? 'bg-blue-50 border-blue-400 ring-1 ring-blue-300' : 'bg-white border-slate-200 hover:bg-slate-50'
                  }`}
                >
                  <div className="text-[10.5px] font-bold text-slate-600 truncate">{cat.label}</div>
                  <div className="flex items-baseline justify-between gap-2 mt-0.5">
                    <span className="text-sm font-extrabold font-mono text-slate-900">{formatINR(cat.total)}</span>
                    <span className="text-[10px] font-semibold text-slate-500">{cat.group} ({cat.count})</span>
                  </div>
                </button>
              );
            })}
          </div>

          <SectionCard
            title="Chart of Accounts (Dr / Cr & Running Balance)"
            subtitle={`${filteredLedgers.length} ledger head(s)${categoryFilter !== 'all' ? ` · ${categoryFilter}` : ''} · Click Statement to inspect entries`}
            right={
              <div className="flex flex-wrap items-center gap-2">
                <div className="w-44">
                  <input
                    type="text"
                    className={`${inputCls} py-1.5`}
                    placeholder="Search ledger..."
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                  />
                </div>
                <div className="w-36">
                  <select className={`${inputCls} py-1.5`} value={groupFilter} onChange={(e) => setGroupFilter(e.target.value)}>
                    <option value="all">All Groups</option>
                    <option value="Capital">Capital</option>
                    <option value="Asset">Asset</option>
                    <option value="Liability">Liability</option>
                    <option value="Income">Income</option>
                    <option value="Expense">Expense</option>
                  </select>
                </div>
              </div>
            }
          >
            <div className="overflow-x-auto">
              <table className="w-full text-xs">
                <thead>
                  <tr className="border-b border-slate-200 text-slate-500 text-left">
                    <th className="py-2.5 pr-3 font-semibold">Code · ID</th>
                    <th className="py-2.5 pr-3 font-semibold">Account Name</th>
                    <th className="py-2.5 pr-3 font-semibold">Ledger Group</th>
                    <th className="py-2.5 pr-3 font-semibold text-right">Debit (Dr)</th>
                    <th className="py-2.5 pr-3 font-semibold text-right">Credit (Cr)</th>
                    <th className="py-2.5 pr-3 font-semibold text-right">Running Bal.</th>
                    <th className="py-2.5 font-semibold text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filteredLedgers.map((l) => {
                    const isDr = l.group === 'Asset' || l.group === 'Expense';
                    return (
                      <tr key={l.id} className="hover:bg-blue-50/40">
                        <td className="py-2.5 pr-3 font-mono whitespace-nowrap">
                          <span className="font-semibold text-slate-900">{l.code}</span>
                          <span className="text-slate-400 text-[10.5px] ml-1.5">{l.id}</span>
                        </td>
                        <td className="py-2.5 pr-3">
                          <button type="button" onClick={() => setStatementLedger(l)} className="font-semibold text-blue-700 hover:underline cursor-pointer text-left">
                            {l.name}
                          </button>
                        </td>
                        <td className="py-2.5 pr-3">
                          <div className={`font-semibold ${l.group === 'Asset' ? 'text-blue-700' : l.group === 'Capital' ? 'text-violet-700' : l.group === 'Income' ? 'text-emerald-700' : l.group === 'Expense' ? 'text-rose-700' : 'text-amber-700'}`}>
                            {l.ledgerCategory || l.group}
                          </div>
                          <div className="text-[10.5px] text-slate-500">{l.group} · {l.subGroup}</div>
                        </td>
                        <td className="py-2.5 pr-3 text-right font-mono tabular-nums font-semibold text-blue-800 whitespace-nowrap">{isDr ? formatINRExact(l.balance) : '—'}</td>
                        <td className="py-2.5 pr-3 text-right font-mono tabular-nums font-semibold text-emerald-800 whitespace-nowrap">{!isDr ? formatINRExact(l.balance) : '—'}</td>
                        <td className="py-2.5 pr-3 text-right font-mono tabular-nums font-bold text-slate-900 whitespace-nowrap">
                          {formatINRExact(l.balance)} <span className="text-[10px] font-semibold text-slate-500">{isDr ? 'Dr' : 'Cr'}</span>
                        </td>
                        <td className="py-2.5 text-right whitespace-nowrap">
                          <ActionMenu
                            items={[
                              { label: 'Dr/Cr Statement', icon: BookOpen, onClick: () => setStatementLedger(l) },
                              { label: 'Full View', icon: Eye, onClick: () => setViewItem({ kind: 'ledger', data: l }) },
                              { label: 'Delete', icon: Trash2, danger: true, onClick: () => setDeleteTarget({ kind: 'ledger', id: l.id, label: l.name }) },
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
        </div>
      )}

      {/* VOUCHER / DAY BOOK / BANK BOOK */}
      {['accounts-voucher', 'accounts-daybook', 'accounts-bankbook'].includes(activeView) && (
        <SectionCard
          title={activeView === 'accounts-bankbook' ? 'Bank & UPI Entries' : activeView === 'accounts-daybook' ? 'Daily Journal Register' : 'All Posted Vouchers'}
          subtitle={`${filteredVouchers.length} record(s)`}
          right={
            <div className="flex flex-wrap items-center gap-2 no-print">
              <div className="w-44">
                <input
                  type="text"
                  className={`${inputCls} py-1.5`}
                  placeholder="Search voucher..."
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                />
              </div>
              <div className="w-36">
                <select className={`${inputCls} py-1.5`} value={voucherTypeFilter} onChange={(e) => setVoucherTypeFilter(e.target.value)}>
                  <option value="all">All Types</option>
                  <option value="receipt">Receipt</option>
                  <option value="income">Income</option>
                  <option value="expense">Expense</option>
                  <option value="disbursement">Disbursement</option>
                  <option value="journal">Journal</option>
                </select>
              </div>
            </div>
          }
        >
          {renderVoucherTable(filteredVouchers)}
        </SectionCard>
      )}

      {/* CASH BOOK + DAY-END CLOSINGS */}
      {activeView === 'accounts-cashbook' && (
        <div className="grid grid-cols-1 xl:grid-cols-3 gap-4">
          <SectionCard
            title="Cash Book Register"
            subtitle={`${filteredVouchers.length} cash transactions`}
            className="xl:col-span-2"
            right={
              <div className="w-44">
                <input
                  type="text"
                  className={`${inputCls} py-1.5`}
                  placeholder="Search cash entry..."
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                />
              </div>
            }
          >
            {renderVoucherTable(filteredVouchers)}
          </SectionCard>

          <SectionCard title="Day-End Cash Closings" subtitle="Manager approval history">
            <div className="space-y-2.5">
              {closings.length === 0 ? (
                <div className="text-xs text-slate-500 py-6 text-center">No cash closings recorded yet.</div>
              ) : (
                closings.map((c) => (
                  <div key={c.id} className="p-3 rounded-xl border border-slate-200 bg-slate-50/80 text-xs flex items-center justify-between gap-2">
                    <div className="min-w-0">
                      <div className="font-mono font-bold text-slate-900">{c.closingDate}</div>
                      <div className="text-[11px] text-slate-600">Exp {formatINR(c.expectedCash)} · Phy {formatINR(c.physicalCash)}</div>
                      <div className="text-[11px] text-slate-500">Var {formatINR(c.variance)} · {c.closedBy}</div>
                    </div>
                    {c.status === 'pending_approval' ? (
                      <button
                        type="button"
                        onClick={() => handleApproveClosing(c.id)}
                        className="px-2.5 py-1 rounded-lg bg-blue-50 text-blue-700 font-semibold hover:bg-blue-100 cursor-pointer shrink-0"
                      >
                        Approve
                      </button>
                    ) : (
                      <span className={`inline-flex items-center gap-1 shrink-0 ${statusTextClass(c.status)}`}>
                        <CheckCircle2 className="w-3.5 h-3.5" />{formatLabel(c.status)}
                      </span>
                    )}
                  </div>
                ))
              )}
            </div>
          </SectionCard>
        </div>
      )}

      {/* TRIAL BALANCE */}
      {activeView === 'accounts-trial-balance' && (
        <SectionCard title="Trial Balance" subtitle="Debit (Dr) vs Credit (Cr) summary across all ledgers">
          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead>
                <tr className="border-b border-slate-200 text-slate-500 text-left">
                  <th className="py-2.5 pr-3 font-semibold">Code</th>
                  <th className="py-2.5 pr-3 font-semibold">Ledger Account</th>
                  <th className="py-2.5 pr-3 font-semibold">Group</th>
                  <th className="py-2.5 pr-3 font-semibold text-right">Debit (Dr)</th>
                  <th className="py-2.5 font-semibold text-right">Credit (Cr)</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {ledgers.map((l) => {
                  const isDr = l.group === 'Asset' || l.group === 'Expense';
                  return (
                    <tr key={l.id} className="hover:bg-slate-50/70">
                      <td className="py-2.5 pr-3 font-mono text-slate-500">{l.code}</td>
                      <td className="py-2.5 pr-3 font-semibold text-slate-900">{l.name}</td>
                      <td className="py-2.5 pr-3 text-slate-600">{l.group}</td>
                      <td className="py-2.5 pr-3 text-right font-mono tabular-nums font-semibold text-blue-800">{isDr ? formatINRExact(l.balance) : '—'}</td>
                      <td className="py-2.5 text-right font-mono tabular-nums font-semibold text-emerald-800">{!isDr ? formatINRExact(l.balance) : '—'}</td>
                    </tr>
                  );
                })}
                <tr className="bg-slate-50 font-extrabold text-slate-900 border-t-2 border-slate-300">
                  <td colSpan={3} className="py-3 pr-4 text-right">Trial Balance Totals</td>
                  <td className="py-3 pr-3 text-right font-mono tabular-nums text-blue-900">{formatINRExact(totalDrTrial)}</td>
                  <td className="py-3 text-right font-mono tabular-nums text-emerald-900">{formatINRExact(totalCrTrial)}</td>
                </tr>
              </tbody>
            </table>
          </div>
          <div className={`mt-3 p-3 rounded-xl border text-xs flex flex-wrap items-center justify-between gap-2 ${tb.balanced ? 'bg-emerald-50 border-emerald-200 text-emerald-900' : 'bg-rose-50 border-rose-200 text-rose-900'}`}>
            <span className="font-bold flex items-center gap-1.5">
              <CheckCircle2 className="w-4 h-4" />
              {tb.balanced ? 'Double-Entry Trial Balance Verified — Total Debits strictly equal Total Credits' : 'Trial Balance Difference Detected'}
            </span>
            <span className="font-mono font-extrabold">Variance: {formatINRExact(Math.abs(tb.diff))}</span>
          </div>
        </SectionCard>
      )}

      {/* PROFIT AND LOSS */}
      {activeView === 'accounts-pnl' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <SectionCard title="Income (Credits)" subtitle="Interest, fees, penalties & other operating income">
            <div className="space-y-2 text-xs">
              {incomes.map((l) => (
                <div key={l.id} className="flex justify-between items-center py-2 border-b border-slate-100">
                  <div>
                    <div className="font-semibold text-slate-900">{l.name}</div>
                    <div className="text-[11px] text-slate-500">{l.code} · {l.subGroup}</div>
                  </div>
                  <span className="font-mono tabular-nums font-bold text-emerald-700">{formatINRExact(l.balance)}</span>
                </div>
              ))}
              <div className="flex justify-between pt-3 font-extrabold text-sm text-emerald-900">
                <span>Total Income</span>
                <span className="font-mono tabular-nums">{formatINRExact(totalIncome)}</span>
              </div>
            </div>
          </SectionCard>

          <SectionCard title="Expenses (Debits)" subtitle="Rent, salaries, recovery & operating overheads">
            <div className="space-y-2 text-xs">
              {expenses.map((l) => (
                <div key={l.id} className="flex justify-between items-center py-2 border-b border-slate-100">
                  <div>
                    <div className="font-semibold text-slate-900">{l.name}</div>
                    <div className="text-[11px] text-slate-500">{l.code} · {l.subGroup}</div>
                  </div>
                  <span className="font-mono tabular-nums font-bold text-rose-700">{formatINRExact(l.balance)}</span>
                </div>
              ))}
              <div className="flex justify-between pt-3 font-extrabold text-sm text-rose-900">
                <span>Total Expenses</span>
                <span className="font-mono tabular-nums">{formatINRExact(totalExpense)}</span>
              </div>
            </div>
          </SectionCard>

          <div className={`lg:col-span-2 p-5 rounded-2xl border flex flex-wrap items-center justify-between gap-3 ${netProfit >= 0 ? 'bg-emerald-50 border-emerald-200' : 'bg-rose-50 border-rose-200'}`}>
            <div>
              <div className={`text-xs font-bold uppercase tracking-wider ${netProfit >= 0 ? 'text-emerald-700' : 'text-rose-700'}`}>
                {netProfit >= 0 ? 'Net Operating Profit' : 'Net Operating Loss'}
              </div>
              <div className="text-xs text-slate-600 mt-0.5">Total Income ({formatINR(totalIncome)}) − Total Expenses ({formatINR(totalExpense)})</div>
            </div>
            <div className={`text-2xl font-extrabold font-mono tabular-nums ${netProfit >= 0 ? 'text-emerald-950' : 'text-rose-900'}`}>
              {formatINRExact(netProfit)}
            </div>
          </div>
        </div>
      )}

      {/* BALANCE SHEET */}
      {activeView === 'accounts-balance-sheet' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <SectionCard title="Assets" subtitle="Cash, Bank balances & Loan Receivables">
            <div className="space-y-2 text-xs">
              {assets.map((l) => (
                <div key={l.id} className="flex justify-between items-center py-2 border-b border-slate-100">
                  <div>
                    <div className="font-semibold text-slate-900">{l.name}</div>
                    <div className="text-[11px] text-slate-500">{l.code} · {l.subGroup}</div>
                  </div>
                  <span className="font-mono tabular-nums font-bold text-blue-800">{formatINRExact(l.balance)}</span>
                </div>
              ))}
              <div className="flex justify-between pt-3 font-extrabold text-sm text-blue-950 border-t border-slate-200">
                <span>Total Assets</span>
                <span className="font-mono tabular-nums">{formatINRExact(totalAssets)}</span>
              </div>
            </div>
          </SectionCard>

          <SectionCard title="Liabilities, Capital & Equity" subtitle="Deposits, Investor Capital, Owner Capital & Retained Profit">
            <div className="space-y-2 text-xs">
              {liabilities.map((l) => (
                <div key={l.id} className="flex justify-between items-center py-2 border-b border-slate-100">
                  <div>
                    <div className="font-semibold text-slate-900">{l.name}</div>
                    <div className="text-[11px] text-slate-500">{l.code} · {l.ledgerCategory || l.subGroup}</div>
                  </div>
                  <span className="font-mono tabular-nums font-bold text-amber-800">{formatINRExact(l.balance)}</span>
                </div>
              ))}
              {capitals.map((l) => (
                <div key={l.id} className="flex justify-between items-center py-2 border-b border-slate-100 bg-violet-50/60 px-2 rounded-lg">
                  <div>
                    <div className="font-semibold text-violet-900">{l.name}</div>
                    <div className="text-[11px] text-violet-700">{l.code} · Capital Account</div>
                  </div>
                  <span className="font-mono tabular-nums font-bold text-violet-800">{formatINRExact(l.balance)}</span>
                </div>
              ))}
              <div className="flex justify-between items-center py-2 border-b border-slate-100 bg-emerald-50/70 px-2 rounded-lg">
                <div>
                  <div className="font-semibold text-emerald-900">Current Period Net Profit (P&L)</div>
                  <div className="text-[11px] text-emerald-700">Retained Earnings</div>
                </div>
                <span className="font-mono tabular-nums font-bold text-emerald-800">{formatINRExact(netProfit)}</span>
              </div>
              <div className="flex justify-between pt-3 font-extrabold text-sm text-slate-950 border-t border-slate-200">
                <span>Total Liabilities + Capital + Profit</span>
                <span className="font-mono tabular-nums">{formatINRExact(totalLiabilities + totalCapital + netProfit)}</span>
              </div>
            </div>
          </SectionCard>
          <div className={`lg:col-span-2 p-3.5 rounded-xl border text-xs flex flex-wrap items-center justify-between gap-2 ${tb.balanced ? 'bg-emerald-50 border-emerald-200 text-emerald-900' : 'bg-rose-50 border-rose-200 text-rose-900'}`}>
            <span className="font-bold flex items-center gap-1.5">
              <CheckCircle2 className="w-4 h-4" />
              {tb.balanced ? 'Balance Sheet Tallies Exactly — Total Assets === Liabilities + Capital + Net Profit' : 'Balance Sheet Variance Detected'}
            </span>
            <span className="font-mono font-extrabold">Diff: {formatINRExact(Math.abs(tb.balanceSheetDiff))}</span>
          </div>
        </div>
      )}

      {/* CASH HANDOVER & DENOMINATION TALLY */}
      {activeView === 'accounts-cash-tally' && (
        <div className="space-y-4">
          <SectionCard title="Quick Denomination Counter" subtitle="Count physical currency notes & coins and lock handover variance">
            <form onSubmit={handleCreateHandover} className="space-y-4">
              <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-3">
                {[500, 200, 100, 50, 20, 10].map((d) => (
                  <div key={d} className="p-3 rounded-xl bg-slate-50 border border-slate-200 space-y-1.5">
                    <div className="text-xs font-extrabold text-slate-800">₹{d} Note</div>
                    <input
                      type="number"
                      min="0"
                      className={`${inputCls} py-1 font-mono`}
                      value={denomCounts[d]}
                      onChange={(e) => setDenomCounts((p) => ({ ...p, [d]: Math.max(0, Number(e.target.value) || 0) }))}
                    />
                    <div className="text-[11px] font-mono text-blue-700 font-semibold">= {formatINR(d * (Number(denomCounts[d]) || 0))}</div>
                  </div>
                ))}
                <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 space-y-1.5">
                  <div className="text-xs font-extrabold text-slate-800">Coins (₹)</div>
                  <input
                    type="number"
                    min="0"
                    className={`${inputCls} py-1 font-mono`}
                    value={denomCounts.coins}
                    onChange={(e) => setDenomCounts((p) => ({ ...p, coins: Math.max(0, Number(e.target.value) || 0) }))}
                  />
                  <div className="text-[11px] font-mono text-blue-700 font-semibold">= {formatINR(denomCounts.coins || 0)}</div>
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-4 gap-3 items-end">
                <Field label="Branch ID">
                  <select className={inputCls} value={handoverBranchId} onChange={(e) => setHandoverBranchId(e.target.value)}>
                    {branches.map((b) => <option key={b.id} value={b.id}>{b.code} — {b.name}</option>)}
                  </select>
                </Field>
                <Field label="Handover Notes">
                  <input className={inputCls} placeholder="Shift handover remark..." value={handoverNotes} onChange={(e) => setHandoverNotes(e.target.value)} />
                </Field>
                <div className="p-2.5 rounded-xl bg-blue-50 border border-blue-200 text-xs flex flex-col">
                  <span className="text-blue-700 font-semibold">Counted vs Expected</span>
                  <span className="font-mono font-extrabold text-sm text-blue-950">
                    {formatINR(countedCashTotal)} / {formatINR(data.summary?.cashInHand || 0)}
                  </span>
                  <span className={`text-[11px] font-mono font-bold ${countedCashTotal - (data.summary?.cashInHand || 0) === 0 ? 'text-emerald-700' : 'text-rose-700'}`}>
                    Variance: {formatINR(countedCashTotal - (data.summary?.cashInHand || 0))}
                  </span>
                </div>
                <button type="submit" className={successBtnCls}>
                  <Coins className="w-4 h-4" /> Submit Handover
                </button>
              </div>
            </form>
          </SectionCard>

          <SectionCard title="Cash Handover History" subtitle={`${cashHandovers.length} handover record(s)`}>
            <div className="overflow-x-auto">
              <table className="w-full text-xs">
                <thead>
                  <tr className="border-b border-slate-200 text-slate-500 text-left">
                    <th className="py-2 pr-3 font-semibold">ID · Date</th>
                    <th className="py-2 pr-3 font-semibold">Branch</th>
                    <th className="py-2 pr-3 font-semibold">Handed Over By</th>
                    <th className="py-2 pr-3 font-semibold text-right">Expected</th>
                    <th className="py-2 pr-3 font-semibold text-right">Counted</th>
                    <th className="py-2 pr-3 font-semibold text-right">Variance</th>
                    <th className="py-2 pr-3 font-semibold">Status</th>
                    <th className="py-2 font-semibold text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {cashHandovers.length === 0 ? (
                    <tr><td colSpan={8} className="py-8 text-center text-slate-500">No cash handovers recorded yet.</td></tr>
                  ) : (
                    cashHandovers.map((h) => (
                      <tr key={h.id} className="hover:bg-slate-50/70">
                        <td className="py-2.5 pr-3 font-mono font-semibold text-slate-900">{h.id} · {h.date}</td>
                        <td className="py-2.5 pr-3 text-slate-600">{branchName(h.branchId)}</td>
                        <td className="py-2.5 pr-3">
                          <div className="font-semibold text-slate-800">{h.handedOverBy}</div>
                          <div className="text-[11px] text-slate-500">{h.notes || (h.receivedBy ? `Reviewed by ${h.receivedBy}` : '—')}</div>
                        </td>
                        <td className="py-2.5 pr-3 text-right font-mono">{formatINRExact(h.expectedCash)}</td>
                        <td className="py-2.5 pr-3 text-right font-mono font-bold text-slate-900">{formatINRExact(h.countedCash)}</td>
                        <td className={`py-2.5 pr-3 text-right font-mono font-bold ${Number(h.variance) === 0 ? 'text-emerald-700' : 'text-rose-700'}`}>{formatINRExact(h.variance)}</td>
                        <td className={`py-2.5 pr-3 ${statusTextClass(h.status)}`}>{formatLabel(h.status)}</td>
                        <td className="py-2.5 text-right whitespace-nowrap">
                          {h.status === 'pending_approval' ? (
                            <div className="inline-flex gap-1">
                              <button type="button" onClick={() => handleApproveHandover(h.id, 'approve')} className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-emerald-50 text-emerald-700 font-semibold hover:bg-emerald-100 cursor-pointer">
                                <CheckCircle2 className="w-3.5 h-3.5" /> Approve
                              </button>
                              <button type="button" onClick={() => handleApproveHandover(h.id, 'reject')} className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-rose-50 text-rose-700 font-semibold hover:bg-rose-100 cursor-pointer">
                                <XCircle className="w-3.5 h-3.5" /> Reject
                              </button>
                            </div>
                          ) : (
                            <span className="text-[11px] text-slate-400">{h.receivedBy || '—'}</span>
                          )}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </SectionCard>
        </div>
      )}

      {/* BRANCH-WISE P&L COMPARISON */}
      {activeView === 'accounts-branch-pnl' && (
        <div className="space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {branchPnlRows.map((row) => (
              <div key={row.branch.id} className="p-4 rounded-2xl bg-white border border-slate-200 shadow-xs space-y-2">
                <div className="flex items-center justify-between">
                  <div>
                    <div className="text-xs font-extrabold text-slate-900">{row.branch.name}</div>
                    <div className="text-[11px] font-mono text-slate-500">{row.branch.code} · {row.branch.id}</div>
                  </div>
                  <Building2 className="w-5 h-5 text-blue-600" />
                </div>
                <div className="grid grid-cols-2 gap-2 text-xs pt-2 border-t border-slate-100">
                  <div><span className="text-slate-500 block text-[10.5px]">Disbursed</span><strong className="font-mono">{formatINR(row.disbursements)}</strong></div>
                  <div><span className="text-slate-500 block text-[10.5px]">Collected</span><strong className="font-mono text-emerald-700">{formatINR(row.collections)}</strong></div>
                  <div><span className="text-slate-500 block text-[10.5px]">Income</span><strong className="font-mono text-blue-700">{formatINR(row.incomeTotal)}</strong></div>
                  <div><span className="text-slate-500 block text-[10.5px]">Expenses</span><strong className="font-mono text-rose-700">{formatINR(row.expensesTotal)}</strong></div>
                </div>
                <div className={`px-3 py-2 rounded-xl flex justify-between items-center text-xs font-extrabold ${row.netProfit >= 0 ? 'bg-emerald-50 text-emerald-900' : 'bg-rose-50 text-rose-900'}`}>
                  <span>Net Profit</span>
                  <span className="font-mono">{formatINRExact(row.netProfit)}</span>
                </div>
              </div>
            ))}
          </div>

          <SectionCard title="Branch Comparison Matrix" subtitle="Consolidated comparison across all active branches">
            <div className="overflow-x-auto">
              <table className="w-full text-xs">
                <thead>
                  <tr className="border-b border-slate-200 text-slate-500 text-left">
                    <th className="py-2 pr-3 font-semibold">Branch ID · Code</th>
                    <th className="py-2 pr-3 font-semibold">Branch Name</th>
                    <th className="py-2 pr-3 font-semibold text-right">Loans</th>
                    <th className="py-2 pr-3 font-semibold text-right">Disbursements</th>
                    <th className="py-2 pr-3 font-semibold text-right">Collections</th>
                    <th className="py-2 pr-3 font-semibold text-right">Income</th>
                    <th className="py-2 pr-3 font-semibold text-right">Expenses</th>
                    <th className="py-2 font-semibold text-right">Net Profit</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {branchPnlRows.map((row) => (
                    <tr key={row.branch.id} className="hover:bg-slate-50/70">
                      <td className="py-2.5 pr-3 font-mono font-semibold text-slate-900">{row.branch.id} · {row.branch.code}</td>
                      <td className="py-2.5 pr-3 font-semibold text-slate-800">{row.branch.name}</td>
                      <td className="py-2.5 pr-3 text-right font-mono">{row.loanCount}</td>
                      <td className="py-2.5 pr-3 text-right font-mono">{formatINR(row.disbursements)}</td>
                      <td className="py-2.5 pr-3 text-right font-mono text-emerald-700 font-semibold">{formatINR(row.collections)}</td>
                      <td className="py-2.5 pr-3 text-right font-mono text-blue-700 font-semibold">{formatINR(row.incomeTotal)}</td>
                      <td className="py-2.5 pr-3 text-right font-mono text-rose-700">{formatINR(row.expensesTotal)}</td>
                      <td className={`py-2.5 text-right font-mono font-extrabold ${row.netProfit >= 0 ? 'text-emerald-800' : 'text-rose-700'}`}>{formatINRExact(row.netProfit)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </SectionCard>
        </div>
      )}

      {/* INVESTOR / PARTNER CAPITAL POOL */}
      {activeView === 'accounts-investors' && (
        <div className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="p-4 rounded-2xl bg-blue-50 border border-blue-200">
              <div className="text-[11px] font-semibold text-blue-700">Total Capital Pool</div>
              <div className="text-xl font-extrabold font-mono text-blue-950">{formatINR(investors.reduce((s, i) => s + (Number(i.capitalInvested) || 0), 0))}</div>
            </div>
            <div className="p-4 rounded-2xl bg-emerald-50 border border-emerald-200">
              <div className="text-[11px] font-semibold text-emerald-700">Total Interest Payouts</div>
              <div className="text-xl font-extrabold font-mono text-emerald-950">{formatINR(investors.reduce((s, i) => s + (Number(i.totalPayout) || 0), 0))}</div>
            </div>
            <div className="p-4 rounded-2xl bg-violet-50 border border-violet-200">
              <div className="text-[11px] font-semibold text-violet-700">Active Partners</div>
              <div className="text-xl font-extrabold font-mono text-violet-950">{investors.filter((i) => i.status === 'active').length}</div>
            </div>
          </div>

          <SectionCard title="Investor / Partner Register" subtitle={`${investors.length} investor account(s)`}>
            <div className="overflow-x-auto">
              <table className="w-full text-xs">
                <thead>
                  <tr className="border-b border-slate-200 text-slate-500 text-left">
                    <th className="py-2 pr-3 font-semibold">ID · Partner</th>
                    <th className="py-2 pr-3 font-semibold">Branch</th>
                    <th className="py-2 pr-3 font-semibold text-right">Capital Invested</th>
                    <th className="py-2 pr-3 font-semibold text-right">Share %</th>
                    <th className="py-2 pr-3 font-semibold text-right">Annual Rate</th>
                    <th className="py-2 pr-3 font-semibold text-right">Total Payout</th>
                    <th className="py-2 pr-3 font-semibold text-right">ROI %</th>
                    <th className="py-2 font-semibold text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {investors.length === 0 ? (
                    <tr><td colSpan={8} className="py-8 text-center text-slate-500">No investors added yet.</td></tr>
                  ) : (
                    investors.map((inv) => {
                      const roi = inv.capitalInvested > 0 ? (((inv.totalPayout || 0) / inv.capitalInvested) * 100).toFixed(2) : '0.00';
                      return (
                        <tr key={inv.id} className="hover:bg-slate-50/70">
                          <td className="py-2.5 pr-3">
                            <div className="font-semibold text-slate-900">{inv.name}</div>
                            <div className="text-[11px] font-mono text-slate-500">{inv.id} · {inv.phone}</div>
                          </td>
                          <td className="py-2.5 pr-3 text-slate-600">{branchName(inv.branchId)}</td>
                          <td className="py-2.5 pr-3 text-right font-mono font-bold text-blue-900">{formatINR(inv.capitalInvested)}</td>
                          <td className="py-2.5 pr-3 text-right font-mono">{inv.sharePct}%</td>
                          <td className="py-2.5 pr-3 text-right font-mono">{inv.interestRateAnnual}% p.a.</td>
                          <td className="py-2.5 pr-3 text-right font-mono font-semibold text-emerald-700">{formatINR(inv.totalPayout || 0)}</td>
                          <td className="py-2.5 pr-3 text-right font-mono font-bold text-violet-700">{roi}%</td>
                          <td className="py-2.5 text-right whitespace-nowrap">
                            <div className="inline-flex gap-1.5">
                              <button
                                type="button"
                                onClick={() => { setPayoutTarget(inv); setPayoutAmount(String(Math.round((inv.capitalInvested * (inv.interestRateAnnual / 100)) / 12))); }}
                                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-emerald-50 text-emerald-700 font-semibold hover:bg-emerald-100 cursor-pointer"
                              >
                                <Handshake className="w-3.5 h-3.5" /> Payout
                              </button>
                              <button
                                type="button"
                                onClick={() => handleDeleteInvestor(inv)}
                                className="p-1.5 rounded-lg bg-rose-50 text-rose-700 hover:bg-rose-100 cursor-pointer"
                                title="Delete Investor"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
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
        </div>
      )}

      {/* CREATE LEDGER MODAL */}
      <Modal
        open={ledgerModalOpen}
        title="Create New Ledger Head"
        subtitle="Add a Chart of Accounts head for double-entry accounting"
        maxWidth="max-w-lg"
        onClose={() => setLedgerModalOpen(false)}
      >
        <form onSubmit={handleCreateLedger} className="space-y-3">
          <Field label="Ledger Category (7 Standard Groups)" required>
            <select
              className={inputCls}
              value={ledgerForm.ledgerCategory}
              onChange={(e) => {
                const picked = LEDGER_CATEGORIES.find((c) => c.id === e.target.value);
                setLedgerForm({
                  ...ledgerForm,
                  ledgerCategory: e.target.value,
                  group: picked?.group || 'Expense',
                  subGroup: picked?.subGroup || 'Operating',
                });
              }}
            >
              {LEDGER_CATEGORIES.map((c) => (
                <option key={c.id} value={c.id}>{c.label} ({c.group})</option>
              ))}
            </select>
          </Field>
          <div className="grid grid-cols-2 gap-3">
            <Field label="Ledger Code">
              <input className={inputCls} placeholder="Auto if empty" value={ledgerForm.code} onChange={(e) => setLedgerForm({ ...ledgerForm, code: e.target.value })} />
            </Field>
            <Field label="Account Group" required>
              <select className={inputCls} value={ledgerForm.group} onChange={(e) => setLedgerForm({ ...ledgerForm, group: e.target.value })}>
                <option value="Capital">Capital</option>
                <option value="Asset">Asset</option>
                <option value="Liability">Liability</option>
                <option value="Income">Income</option>
                <option value="Expense">Expense</option>
              </select>
            </Field>
          </div>
          <Field label="Account Name" required>
            <input className={inputCls} required placeholder="e.g. Fuel & Travel Expense" value={ledgerForm.name} onChange={(e) => setLedgerForm({ ...ledgerForm, name: e.target.value })} />
          </Field>
          <div className="grid grid-cols-2 gap-3">
            <Field label="Sub-Group">
              <input className={inputCls} value={ledgerForm.subGroup} onChange={(e) => setLedgerForm({ ...ledgerForm, subGroup: e.target.value })} />
            </Field>
            <Field label="Opening Balance (₹)">
              <input type="number" className={inputCls} value={ledgerForm.balance} onChange={(e) => setLedgerForm({ ...ledgerForm, balance: e.target.value })} />
            </Field>
          </div>
          <div className="flex justify-end gap-2 pt-3 border-t border-slate-100">
            <button type="button" onClick={() => setLedgerModalOpen(false)} className={secondaryBtnCls}>Cancel</button>
            <button type="submit" className={primaryBtnCls}><BookOpen className="w-4 h-4" /> Save Ledger</button>
          </div>
        </form>
      </Modal>

      {/* LEDGER DR/CR RUNNING-BALANCE STATEMENT MODAL */}
      <Modal
        open={Boolean(statementLedger && activeStatement)}
        title={`Ledger Statement · ${statementLedger?.name || ''}`}
        subtitle={`${statementLedger?.code || ''} · ${statementLedger?.ledgerCategory || statementLedger?.group || ''} (${statementLedger?.group || ''})`}
        maxWidth="max-w-4xl"
        onClose={() => setStatementLedger(null)}
        footer={<button type="button" onClick={() => setStatementLedger(null)} className={primaryBtnCls}>Close Statement</button>}
      >
        {activeStatement && (
          <div className="space-y-3 text-xs">
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
              <div className="p-3 rounded-xl bg-slate-50 border border-slate-200"><div className="text-[10.5px] text-slate-500">Opening Balance</div><div className="font-mono font-bold text-slate-900">{formatINRExact(activeStatement.openingBalance)}</div></div>
              <div className="p-3 rounded-xl bg-blue-50 border border-blue-200"><div className="text-[10.5px] text-blue-700">Total Debit (Dr)</div><div className="font-mono font-bold text-blue-900">{formatINRExact(activeStatement.totalDr)}</div></div>
              <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200"><div className="text-[10.5px] text-emerald-700">Total Credit (Cr)</div><div className="font-mono font-bold text-emerald-900">{formatINRExact(activeStatement.totalCr)}</div></div>
              <div className="p-3 rounded-xl bg-violet-50 border border-violet-200"><div className="text-[10.5px] text-violet-700">Closing Balance</div><div className="font-mono font-extrabold text-violet-950">{formatINRExact(activeStatement.closingBalance)} {activeStatement.isDrNormal ? 'Dr' : 'Cr'}</div></div>
            </div>
            <div className="overflow-x-auto border border-slate-200 rounded-xl max-h-96 overflow-y-auto">
              <table className="w-full text-xs">
                <thead className="bg-slate-50 sticky top-0 border-b border-slate-200 text-slate-500 text-left">
                  <tr>
                    <th className="py-2 px-3">Date</th>
                    <th className="py-2 px-3">Voucher</th>
                    <th className="py-2 px-3">Contra Account & Narration</th>
                    <th className="py-2 px-3 text-right">Debit (Dr)</th>
                    <th className="py-2 px-3 text-right">Credit (Cr)</th>
                    <th className="py-2 px-3 text-right">Running Bal.</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {activeStatement.entries.length === 0 ? (
                    <tr><td colSpan={6} className="py-8 text-center text-slate-500">No posted vouchers for this ledger yet (balance is opening balance).</td></tr>
                  ) : (
                    activeStatement.entries.map((e) => (
                      <tr key={e.id} className="hover:bg-slate-50/70">
                        <td className="py-2 px-3 font-mono whitespace-nowrap">{e.date}</td>
                        <td className="py-2 px-3 font-mono font-semibold text-slate-800 whitespace-nowrap">{e.voucherNo}</td>
                        <td className="py-2 px-3">
                          <div className="font-semibold text-slate-900">{e.contraLedger}</div>
                          <div className="text-[11px] text-slate-500">{e.narration}</div>
                        </td>
                        <td className="py-2 px-3 text-right font-mono font-semibold text-blue-800 whitespace-nowrap">{e.debit > 0 ? formatINRExact(e.debit) : '—'}</td>
                        <td className="py-2 px-3 text-right font-mono font-semibold text-emerald-800 whitespace-nowrap">{e.credit > 0 ? formatINRExact(e.credit) : '—'}</td>
                        <td className="py-2 px-3 text-right font-mono font-bold text-slate-900 whitespace-nowrap">{formatINRExact(e.runningBalance)} <span className="text-[10px] text-slate-500">{e.balanceSide}</span></td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </Modal>

      {/* CREATE VOUCHER MODAL */}
      <Modal
        open={voucherModalOpen}
        title="Post New Voucher"
        subtitle="Creates a balanced debit/credit voucher entry in the Day Book"
        maxWidth="max-w-lg"
        onClose={() => setVoucherModalOpen(false)}
      >
        <form onSubmit={handleCreateVoucher} className="space-y-3">
          <div className="grid grid-cols-2 gap-3">
            <Field label="Voucher Type" required>
              <select className={inputCls} value={voucherForm.type} onChange={(e) => setVoucherForm({ ...voucherForm, type: e.target.value })}>
                <option value="expense">Expense</option>
                <option value="income">Income</option>
                <option value="journal">Journal (Custom Dr/Cr)</option>
              </select>
            </Field>
            <Field label="Branch ID" required>
              <select className={inputCls} value={voucherForm.branchId} onChange={(e) => setVoucherForm({ ...voucherForm, branchId: e.target.value })}>
                {branches.map((b) => (
                  <option key={b.id} value={b.id}>{b.code} — {b.name}</option>
                ))}
              </select>
            </Field>
          </div>

          {voucherForm.type === 'journal' ? (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <Field label="Debit Ledger (Dr)" required>
                <select className={inputCls} required value={voucherForm.debitLedgerName} onChange={(e) => setVoucherForm({ ...voucherForm, debitLedgerName: e.target.value })}>
                  <option value="">Select Debit...</option>
                  {ledgers.map((l) => <option key={l.id} value={l.name}>{l.name}</option>)}
                </select>
              </Field>
              <Field label="Credit Ledger (Cr)" required>
                <select className={inputCls} required value={voucherForm.creditLedgerName} onChange={(e) => setVoucherForm({ ...voucherForm, creditLedgerName: e.target.value })}>
                  <option value="">Select Credit...</option>
                  {ledgers.map((l) => <option key={l.id} value={l.name}>{l.name}</option>)}
                </select>
              </Field>
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <Field label="Ledger Head" required>
                <select className={inputCls} value={voucherForm.ledgerName} onChange={(e) => setVoucherForm({ ...voucherForm, ledgerName: e.target.value })}>
                  {ledgers.filter((l) => l.group === 'Expense' || l.group === 'Income').map((l) => (
                    <option key={l.id} value={l.name}>{l.name} ({l.group})</option>
                  ))}
                </select>
              </Field>
              <Field label="Payment Mode">
                <select className={inputCls} value={voucherForm.paymentMode} onChange={(e) => setVoucherForm({ ...voucherForm, paymentMode: e.target.value })}>
                  <option value="cash">Cash</option>
                  <option value="bank">Bank / UPI</option>
                </select>
              </Field>
            </div>
          )}

          <Field label="Amount (₹)" required>
            <input type="number" min="1" step="0.01" required className={inputCls} value={voucherForm.amount} onChange={(e) => setVoucherForm({ ...voucherForm, amount: e.target.value })} />
          </Field>
          <Field label="Narration">
            <input className={inputCls} placeholder="Rent / Travel / Adjustment details..." value={voucherForm.narration} onChange={(e) => setVoucherForm({ ...voucherForm, narration: e.target.value })} />
          </Field>
          <div className="flex justify-end gap-2 pt-3 border-t border-slate-100">
            <button type="button" onClick={() => setVoucherModalOpen(false)} className={secondaryBtnCls}>Cancel</button>
            <button type="submit" className={primaryBtnCls}><FileSpreadsheet className="w-4 h-4" /> Post Voucher</button>
          </div>
        </form>
      </Modal>

      {/* DAY-END CLOSING MODAL */}
      <Modal
        open={closingModalOpen}
        title="Submit Day-End Cash Closing"
        subtitle="Compare counted physical cash against system cash balance"
        maxWidth="max-w-md"
        onClose={() => setClosingModalOpen(false)}
      >
        <form onSubmit={handleDayEndSubmit} className="space-y-3">
          <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-xs flex justify-between">
            <span className="text-emerald-800 font-semibold">System Expected Cash</span>
            <span className="font-mono font-bold text-emerald-950">{formatINRExact(data.summary?.cashInHand)}</span>
          </div>
          <Field label="Physical Cash Counted (₹)" required>
            <input type="number" min="0" step="0.01" required className={inputCls} value={physicalCash} onChange={(e) => setPhysicalCash(e.target.value)} />
          </Field>
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setClosingModalOpen(false)} className={secondaryBtnCls}>Cancel</button>
            <button type="submit" className={successBtnCls}>Submit Closing</button>
          </div>
        </form>
      </Modal>

      {/* DETAIL VIEW MODAL */}
      <Modal
        open={Boolean(viewItem)}
        title={viewItem?.kind === 'ledger' ? `Ledger: ${viewItem.data.name}` : `Voucher: ${viewItem?.data?.voucherNo}`}
        maxWidth="max-w-md"
        onClose={() => setViewItem(null)}
        footer={<button type="button" onClick={() => setViewItem(null)} className={secondaryBtnCls}>Close</button>}
      >
        {viewItem?.kind === 'ledger' && (
          <div className="space-y-2 text-xs">
            <div className="flex justify-between py-1.5 border-b border-slate-100"><span className="text-slate-500">Ledger ID</span><span className="font-mono font-semibold">{viewItem.data.id}</span></div>
            <div className="flex justify-between py-1.5 border-b border-slate-100"><span className="text-slate-500">Code</span><span className="font-mono font-semibold">{viewItem.data.code}</span></div>
            <div className="flex justify-between py-1.5 border-b border-slate-100"><span className="text-slate-500">Group</span><span className="font-semibold">{viewItem.data.group}</span></div>
            <div className="flex justify-between py-1.5 border-b border-slate-100"><span className="text-slate-500">Sub-Group</span><span>{viewItem.data.subGroup}</span></div>
            <div className="flex justify-between py-1.5"><span className="text-slate-500">Live Balance</span><span className="font-mono font-bold text-slate-900">{formatINRExact(viewItem.data.balance)}</span></div>
          </div>
        )}
        {viewItem?.kind === 'voucher' && (
          <div className="space-y-2 text-xs">
            <div className="flex justify-between py-1.5 border-b border-slate-100"><span className="text-slate-500">Voucher ID</span><span className="font-mono font-semibold">{viewItem.data.id}</span></div>
            <div className="flex justify-between py-1.5 border-b border-slate-100"><span className="text-slate-500">Branch</span><span>{branchName(viewItem.data.branchId)}</span></div>
            <div className="flex justify-between py-1.5 border-b border-slate-100"><span className="text-slate-500">Date & Type</span><span>{viewItem.data.date} · {formatLabel(viewItem.data.type)}</span></div>
            <div className="flex justify-between py-1.5 border-b border-slate-100"><span className="text-slate-500">Debit (Dr)</span><span className="font-semibold text-blue-700">{viewItem.data.debitLedger}</span></div>
            <div className="flex justify-between py-1.5 border-b border-slate-100"><span className="text-slate-500">Credit (Cr)</span><span className="font-semibold text-emerald-700">{viewItem.data.creditLedger}</span></div>
            <div className="flex justify-between py-1.5 border-b border-slate-100"><span className="text-slate-500">Amount</span><span className="font-mono font-bold">{formatINRExact(viewItem.data.amount)}</span></div>
            <div className="flex justify-between py-1.5 border-b border-slate-100"><span className="text-slate-500">Posted By</span><span>{viewItem.data.createdBy}</span></div>
            <div className="pt-1 text-slate-600"><span className="text-slate-500 block mb-0.5">Narration</span>{viewItem.data.narration || '—'}</div>
          </div>
        )}
      </Modal>

      {/* ADD INVESTOR MODAL */}
      <Modal
        open={investorModalOpen}
        title="Add Investor / Partner Capital"
        subtitle="Posts bank receipt voucher to Investor Capital Pool ledger"
        maxWidth="max-w-md"
        onClose={() => setInvestorModalOpen(false)}
      >
        <form onSubmit={handleCreateInvestor} className="space-y-3">
          <Field label="Investor / Partner Name" required>
            <input className={inputCls} required value={investorForm.name} onChange={(e) => setInvestorForm({ ...investorForm, name: e.target.value })} />
          </Field>
          <div className="grid grid-cols-2 gap-3">
            <Field label="Phone">
              <input className={inputCls} value={investorForm.phone} onChange={(e) => setInvestorForm({ ...investorForm, phone: e.target.value })} />
            </Field>
            <Field label="Branch ID">
              <select className={inputCls} value={investorForm.branchId} onChange={(e) => setInvestorForm({ ...investorForm, branchId: e.target.value })}>
                {branches.map((b) => <option key={b.id} value={b.id}>{b.code} — {b.name}</option>)}
              </select>
            </Field>
          </div>
          <Field label="Capital Invested (₹)" required>
            <input type="number" min="1" required className={inputCls} value={investorForm.capitalInvested} onChange={(e) => setInvestorForm({ ...investorForm, capitalInvested: e.target.value })} />
          </Field>
          <div className="grid grid-cols-2 gap-3">
            <Field label="Share %">
              <input type="number" step="0.5" className={inputCls} value={investorForm.sharePct} onChange={(e) => setInvestorForm({ ...investorForm, sharePct: e.target.value })} />
            </Field>
            <Field label="Annual Rate %">
              <input type="number" step="0.5" className={inputCls} value={investorForm.interestRateAnnual} onChange={(e) => setInvestorForm({ ...investorForm, interestRateAnnual: e.target.value })} />
            </Field>
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setInvestorModalOpen(false)} className={secondaryBtnCls}>Cancel</button>
            <button type="submit" className={primaryBtnCls}>Add Investor</button>
          </div>
        </form>
      </Modal>

      {/* INVESTOR PAYOUT MODAL */}
      <Modal
        open={Boolean(payoutTarget)}
        title={`Interest Payout · ${payoutTarget?.name || ''}`}
        maxWidth="max-w-sm"
        onClose={() => setPayoutTarget(null)}
      >
        <form onSubmit={handleInvestorPayout} className="space-y-3">
          <Field label="Payout Amount (₹)" required>
            <input type="number" min="1" required className={inputCls} value={payoutAmount} onChange={(e) => setPayoutAmount(e.target.value)} />
          </Field>
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setPayoutTarget(null)} className={secondaryBtnCls}>Cancel</button>
            <button type="submit" className={successBtnCls}>Post Payout</button>
          </div>
        </form>
      </Modal>

      {/* CASH HANDOVER MODAL */}
      <Modal
        open={handoverModalOpen}
        title="New Cash Handover & Denomination Tally"
        maxWidth="max-w-2xl"
        onClose={() => setHandoverModalOpen(false)}
      >
        <form onSubmit={handleCreateHandover} className="space-y-4">
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            {[500, 200, 100, 50, 20, 10].map((d) => (
              <Field key={d} label={`₹${d} Notes`} hint={`= ${formatINR(d * (Number(denomCounts[d]) || 0))}`}>
                <input
                  type="number"
                  min="0"
                  className={inputCls}
                  value={denomCounts[d]}
                  onChange={(e) => setDenomCounts((p) => ({ ...p, [d]: Math.max(0, Number(e.target.value) || 0) }))}
                />
              </Field>
            ))}
            <Field label="Coins (₹)">
              <input
                type="number"
                min="0"
                className={inputCls}
                value={denomCounts.coins}
                onChange={(e) => setDenomCounts((p) => ({ ...p, coins: Math.max(0, Number(e.target.value) || 0) }))}
              />
            </Field>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <Field label="Branch ID">
              <select className={inputCls} value={handoverBranchId} onChange={(e) => setHandoverBranchId(e.target.value)}>
                {branches.map((b) => <option key={b.id} value={b.id}>{b.code} — {b.name}</option>)}
              </select>
            </Field>
            <Field label="Notes">
              <input className={inputCls} value={handoverNotes} onChange={(e) => setHandoverNotes(e.target.value)} />
            </Field>
          </div>
          <div className="p-3 rounded-xl bg-blue-50 border border-blue-200 flex justify-between text-xs font-mono font-bold">
            <span>Counted: {formatINRExact(countedCashTotal)}</span>
            <span className={countedCashTotal - (data.summary?.cashInHand || 0) === 0 ? 'text-emerald-700' : 'text-rose-700'}>
              Variance: {formatINRExact(countedCashTotal - (data.summary?.cashInHand || 0))}
            </span>
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setHandoverModalOpen(false)} className={secondaryBtnCls}>Cancel</button>
            <button type="submit" className={successBtnCls}>Submit Handover</button>
          </div>
        </form>
      </Modal>

      <ConfirmModal
        open={Boolean(deleteTarget)}
        title={`Delete ${deleteTarget?.kind === 'ledger' ? 'Ledger' : 'Voucher'}`}
        message={`Are you sure you want to permanently remove "${deleteTarget?.label}"? This action cannot be undone.`}
        onCancel={() => setDeleteTarget(null)}
        onConfirm={handleConfirmDelete}
      />
    </div>
  );
}

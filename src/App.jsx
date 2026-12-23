import React, { useCallback, useEffect, useRef, useState } from 'react';
import { getNextScheduledEmi } from '../shared/emiSchedule.js';
import {
  Menu,
  Search,
  Globe,
  LogIn,
  PanelLeftClose,
  PanelLeftOpen,
  Smartphone,
  X,
  CheckCircle2,
  AlertCircle,
  Printer,
  Wifi,
  WifiOff,
  RefreshCw,
  CarFront,
  Mic,
} from 'lucide-react';
import Sidebar from './components/Sidebar.jsx';
import ReceiptModal from './components/ReceiptModal.jsx';
import CollectPaymentModal from './components/CollectPaymentModal.jsx';
import LoanFullViewPage from './views/LoanFullViewPage.jsx';
import LoanApplicationModal from './components/LoanApplicationModal.jsx';
import ThermalPrinterModal from './components/ThermalPrinterModal.jsx';
import AuthModal from './components/AuthModal.jsx';
import LoginPage from './components/LoginPage.jsx';
import InstallWebAppPrompt from './components/InstallWebAppPrompt.jsx';
import VoiceFinanceAssistant from './components/VoiceFinanceAssistant.jsx';
import DashboardView from './views/DashboardView.jsx';
import MasterViews from './views/MasterViews.jsx';
import BillingViews from './views/BillingViews.jsx';
import CustomerViews from './views/CustomerViews.jsx';
import LoanEntryViews from './views/LoanEntryViews.jsx';
import FdEntryView from './views/FdEntryView.jsx';
import PendingListViews from './views/PendingListViews.jsx';
import FieldRouteMapView from './views/FieldRouteMapView.jsx';
import RiskAndOpsViews from './views/RiskAndOpsViews.jsx';
import ReportsViews from './views/ReportsViews.jsx';
import AccountsViews from './views/AccountsViews.jsx';
import StaffViews from './views/StaffViews.jsx';
import SettingsViews from './views/SettingsViews.jsx';
import { LANGUAGES, useT } from './i18n/translations.js';
import { api, setAuthToken } from './services/api.js';
import { filterRecords } from './services/query.js';
import { getVehicleCondition, normalizeSearchText } from './utils/vehicleCondition.js';
import { formatINR } from './utils/financeEngine.js';
import { installTamilInputSupport } from './utils/tamilTransliteration.js';
import { cacheAppState, getCachedAppState, getPendingQueue, syncQueueNow } from './utils/offlineSync.js';

function MobilePreviewModal({ data, onClose }) {
  const [role, setRole] = useState('admin');
  if (!data) return null;
  const s = data.summary || {};

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/25 backdrop-blur-[2px]">
      <div className="bg-white border border-slate-200 rounded-2xl shadow-xl w-full max-w-md overflow-hidden">
        <div className="flex items-center justify-between px-5 py-3.5 border-b border-slate-100">
          <div className="flex items-center gap-2 text-sm font-bold text-slate-900">
            <Smartphone className="w-4 h-4 text-blue-600" />
            360Auto Android Companion Preview
          </div>
          <button type="button" onClick={onClose} className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100 cursor-pointer">
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 bg-[#F4F7FB]">
          <div className="flex justify-center gap-2 mb-4">
            <button
              type="button"
              onClick={() => setRole('admin')}
              className={`px-3.5 py-1.5 text-xs font-semibold rounded-xl cursor-pointer ${
                role === 'admin' ? 'bg-blue-600 text-white' : 'bg-white text-slate-700 border border-slate-200'
              }`}
            >
              Admin APK View
            </button>
            <button
              type="button"
              onClick={() => setRole('staff')}
              className={`px-3.5 py-1.5 text-xs font-semibold rounded-xl cursor-pointer ${
                role === 'staff' ? 'bg-emerald-600 text-white' : 'bg-white text-slate-700 border border-slate-200'
              }`}
            >
              Staff / Agent APK View
            </button>
          </div>

          <div className="mx-auto w-[300px] bg-white border-[6px] border-slate-200 rounded-[28px] p-4 space-y-3 shadow-sm">
            <div className="flex items-center justify-between">
              <div className="text-sm font-extrabold text-blue-700">360Auto</div>
              <div className="text-[10.5px] font-semibold text-emerald-700 uppercase">
                {role === 'admin' ? 'Admin' : 'Agent'}
              </div>
            </div>

            {role === 'admin' ? (
              <>
                <div className="grid grid-cols-2 gap-2">
                  <div className="p-2.5 rounded-xl bg-blue-600 text-white">
                    <div className="text-[10px] opacity-90">Active Loans</div>
                    <div className="text-lg font-extrabold tabular-nums">{s.activeTotalCount ?? 0}</div>
                  </div>
                  <div className="p-2.5 rounded-xl bg-emerald-600 text-white">
                    <div className="text-[10px] opacity-90">Today Coll.</div>
                    <div className="text-sm font-extrabold tabular-nums">{formatINR(s.todayCollectionTotal)}</div>
                  </div>
                  <div className="p-2.5 rounded-xl bg-amber-500 text-white">
                    <div className="text-[10px] opacity-90">Pending Dues</div>
                    <div className="text-sm font-extrabold tabular-nums">{formatINR(s.pendingDuesAmount)}</div>
                  </div>
                  <div className="p-2.5 rounded-xl bg-rose-600 text-white">
                    <div className="text-[10px] opacity-90">Seized / Keys</div>
                    <div className="text-sm font-extrabold tabular-nums">{s.seizedCount ?? 0} / {s.keyPendingCount ?? 0}</div>
                  </div>
                </div>
                <div className="p-2.5 rounded-xl bg-slate-50 border border-slate-200 text-[11px] space-y-1">
                  <div className="font-bold text-slate-800">Staff Control</div>
                  {data.users.slice(1, 4).map((u) => (
                    <div key={u.id} className="flex justify-between text-slate-600">
                      <span>{u.fullName}</span>
                      <span className={u.isLocked ? 'text-rose-700 font-semibold' : 'text-emerald-700 font-semibold'}>
                        {u.isLocked ? 'Locked' : 'Active'}
                      </span>
                    </div>
                  ))}
                </div>
              </>
            ) : (
              <>
                <div className="p-3 rounded-xl bg-emerald-600 text-white">
                  <div className="text-[10px] opacity-90">Today Field Collection</div>
                  <div className="text-xl font-extrabold tabular-nums">{formatINR(s.todayCollectionTotal)}</div>
                  <div className="text-[10px] opacity-90 mt-0.5">Vehicle + Mortgage Beat Due List</div>
                </div>
                <div className="space-y-1.5">
                  {data.loans.filter((l) => l.status === 'overdue').slice(0, 3).map((l) => {
                    const c = data.customers.find((x) => x.id === l.customerId);
                    return (
                      <div key={l.id} className="p-2.5 rounded-xl bg-slate-50 border border-slate-200 text-[11px]">
                        <div className="flex justify-between font-bold text-slate-900">
                          <span>{l.loanNo}</span>
                          <span className="text-rose-700">{l.dpdDays}d OD</span>
                        </div>
                        <div className="text-slate-600">{c?.fullName} · {l.loanType === 'mortgage' ? l.mortgage?.pattaNo : l.vehicle?.regNo}</div>
                        <div className="text-[10px] text-blue-700 font-semibold mt-1">Collect · UPI QR · Bluetooth Print · PTP</div>
                      </div>
                    );
                  })}
                </div>
              </>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

export default function App() {
  const [data, setData] = useState(null);
  const stateRequestIdRef = useRef(0);
  const stateAbortControllerRef = useRef(null);
  const [loading, setLoading] = useState(true);
  const [activeView, setActiveView] = useState('dashboard');
  // Exact rule: collapsed dropdowns by default
  const [openGroups, setOpenGroups] = useState({});
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [lang, setLang] = useState('en');
  const [roleView, setRoleView] = useState('admin');
  const [globalSearch, setGlobalSearch] = useState('');
  const [receiptModal, setReceiptModal] = useState(null);
  const [receiptAutoPrint, setReceiptAutoPrint] = useState(false);
  const [assistantOpen, setAssistantOpen] = useState(false);
  const [collectModal, setCollectModal] = useState({ open: false, loan: null });
  const [fullViewLoanId, setFullViewLoanId] = useState(() => {
    if (typeof window !== 'undefined') {
      const m = window.location.pathname.match(/^\/loans\/([^/]+)/);
      return m ? decodeURIComponent(m[1]) : null;
    }
    return null;
  });
  const [previousView, setPreviousView] = useState('loan-vehicle');
  const [reLoanPrefill, setReLoanPrefill] = useState(null);
  const [appPrintLoan, setAppPrintLoan] = useState(null);
  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [isAuthenticated, setIsAuthenticated] = useState(false);
  const [authStatus, setAuthStatus] = useState({ demoModeEnabled: true, adminConfigured: false });
  const [mobilePreviewOpen, setMobilePreviewOpen] = useState(false);
  const [printerModalOpen, setPrinterModalOpen] = useState(false);
  const [isOnline, setIsOnline] = useState(typeof navigator !== 'undefined' ? navigator.onLine : true);
  const [pendingSyncCount, setPendingSyncCount] = useState(0);
  const [syncingNow, setSyncingNow] = useState(false);
  const [contextSwitching, setContextSwitching] = useState(false);
  const [toast, setToast] = useState(null);

  const t = useT(lang);

  useEffect(() => installTamilInputSupport(lang === 'ta'), [lang]);

  const showToast = useCallback((message, type = 'success') => {
    setToast({ message, type });
    setTimeout(() => setToast(null), 3200);
  }, []);

  const refreshSyncCount = useCallback(async () => {
    const q = await getPendingQueue();
    setPendingSyncCount(q.length);
  }, []);

  const showReceipt = useCallback((receipt, autoPrint = false) => {
    setReceiptAutoPrint(Boolean(autoPrint));
    setReceiptModal(receipt);
  }, []);

  const fetchState = useCallback(async ({ allowCache = true } = {}) => {
    const requestId = ++stateRequestIdRef.current;
    stateAbortControllerRef.current?.abort();
    const controller = new AbortController();
    stateAbortControllerRef.current = controller;
    try {
      const res = await api.get('/state', undefined, { signal: controller.signal });
      if (requestId !== stateRequestIdRef.current) return res;
      setData(res);
      cacheAppState(res);
      await refreshSyncCount();
      return res;
    } catch (err) {
      if (err.name === 'AbortError' || requestId !== stateRequestIdRef.current) return null;
      const cached = allowCache ? await getCachedAppState() : null;
      if (cached) {
        if (requestId === stateRequestIdRef.current) setData(cached);
        return cached;
      }
      throw err;
    }
  }, [refreshSyncCount]);

  useEffect(() => () => stateAbortControllerRef.current?.abort(), []);

  const handleSyncNow = useCallback(async () => {
    if (!data?.user?.id) return;
    setSyncingNow(true);
    try {
      const result = await syncQueueNow(api, {
        branchId: data.activeBranchId,
        bookType: data.bookType,
        userId: data.user.id,
      });
      await refreshSyncCount();
      await fetchState();
      if (result.synced > 0 || result.conflicts > 0) {
        showToast(`Synced ${result.synced} item(s)${result.conflicts ? ` · ${result.conflicts} conflict(s) flagged` : ''}.`);
      } else {
        showToast('All records are up to date.');
      }
    } catch (err) {
      showToast(err.message || 'Sync failed.', 'error');
    } finally {
      setSyncingNow(false);
    }
  }, [data, fetchState, refreshSyncCount, showToast]);

  useEffect(() => {
    const onOnline = () => {
      setIsOnline(true);
      handleSyncNow();
    };
    const onOffline = () => setIsOnline(false);
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);
    refreshSyncCount();
    return () => {
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
    };
  }, [handleSyncNow, refreshSyncCount]);

  const bootstrap = useCallback(async () => {
    try {
      const status = await api.get('/auth/status');
      setAuthStatus(status);
    } catch (err) {
      showToast(err.message || 'Unable to connect to 360Auto API.', 'error');
    } finally {
      setLoading(false);
    }
  }, [showToast]);

  useEffect(() => {
    bootstrap();
  }, [bootstrap]);

  useEffect(() => {
    const handleUnauthorized = () => {
      setAuthModalOpen(true);
      showToast('Your session expired. Please sign in again.', 'error');
    };
    window.addEventListener('360auto:unauthorized', handleUnauthorized);
    return () => window.removeEventListener('360auto:unauthorized', handleUnauthorized);
  }, [showToast]);

  useEffect(() => {
    const onPopState = () => {
      const m = window.location.pathname.match(/^\/loans\/([^/]+)/);
      setFullViewLoanId(m ? decodeURIComponent(m[1]) : null);
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  const handleOpenFullView = useCallback((loanOrId) => {
    const id = typeof loanOrId === 'string' ? loanOrId : loanOrId?.id;
    if (!id) return;
    if (!fullViewLoanId) setPreviousView(activeView);
    setFullViewLoanId(id);
    if (typeof window !== 'undefined' && window.location.pathname !== `/loans/${encodeURIComponent(id)}`) {
      window.history.pushState({ loanId: id }, '', `/loans/${encodeURIComponent(id)}`);
    }
  }, [activeView, fullViewLoanId]);

  const handleBackFromLoan = useCallback(() => {
    setFullViewLoanId(null);
    if (typeof window !== 'undefined' && window.location.pathname.startsWith('/loans/')) {
      window.history.pushState({}, '', '/');
    }
    if (previousView) setActiveView(previousView);
  }, [previousView]);

  const handleTriggerReLoan = useCallback((prefill) => {
    setFullViewLoanId(null);
    if (typeof window !== 'undefined' && window.location.pathname.startsWith('/loans/')) {
      window.history.pushState({}, '', '/');
    }
    const targetView = prefill?.loanType === 'mortgage' ? 'loan-mortgage' : 'loan-vehicle';
    setReLoanPrefill(prefill);
    setActiveView(targetView);
    setOpenGroups((prev) => ({ ...prev, loan: true }));
  }, []);

  const handleToggleGroup = (groupId) => {
    setOpenGroups((prev) => ({ ...prev, [groupId]: !prev[groupId] }));
  };

  const handleNavigate = (viewId) => {
    setFullViewLoanId(null);
    if (typeof window !== 'undefined' && window.location.pathname.startsWith('/loans/')) {
      window.history.pushState({}, '', '/');
    }
    setActiveView(viewId);
    if (viewId.includes('-')) {
      const grp = viewId.split('-')[0];
      setOpenGroups((prev) => ({ ...prev, [grp]: true }));
    }
  };

  const handleSwitchRole = async (nextRole) => {
    setRoleView(nextRole);
    try {
      const sess = await api.post('/auth/demo-session', {
        roleSlug: nextRole === 'staff' ? 'collection_staff' : 'superadmin',
        ...(nextRole === 'admin' && data?.activeBranchId ? { branchId: data.activeBranchId } : {}),
      });
      setAuthToken(sess.token, sess.refreshToken);
      await fetchState({ allowCache: false });
      showToast(`Switched to ${nextRole === 'staff' ? 'Collection Staff' : 'Superadmin'} view.`);
    } catch (err) {
      showToast(err.message, 'error');
    }
  };

  const handleSwitchContext = async (branchId, bookType = data?.bookType || 'accounted') => {
    if (!data || contextSwitching) return;
    setContextSwitching(true);
    try {
      const session = await api.post('/auth/context', { branchId, bookType });
      setAuthToken(session.token, session.refreshToken);
      if (typeof window !== 'undefined') {
        try {
          window.localStorage.setItem('360auto.activeBranchId', String(session.branch.id));
          window.localStorage.setItem('360auto.bookType', session.bookType);
        } catch {
          showToast('Branch changed, but this browser could not save the selection.', 'error');
        }
      }
      const freshState = await fetchState({ allowCache: false });
      if (!freshState) throw new Error('The active branch data could not be refreshed.');
      showToast(`Switched to ${session.branch.name} · ${session.bookType} book.`);
    } catch (error) {
      setData(null);
      setAuthToken(null);
      setIsAuthenticated(false);
      setAuthModalOpen(true);
      showToast(error.message || 'Unable to switch branch or accounting book.', 'error');
    } finally {
      setContextSwitching(false);
    }
  };

  const handleAuthSuccess = async ({ token, user, branch, refreshToken }) => {
    setAuthToken(token, refreshToken);
    if (typeof window !== 'undefined') {
      let preferredBranch = null;
      let preferredBook = 'accounted';
      try {
        preferredBranch = window.localStorage.getItem('360auto.activeBranchId');
        preferredBook = window.localStorage.getItem('360auto.bookType') || 'accounted';
      } catch {
        preferredBranch = null;
      }
      if (preferredBranch && (preferredBranch !== String(branch?.id) || preferredBook !== 'accounted')) {
        try {
          const session = await api.post('/auth/context', { branchId: preferredBranch, bookType: preferredBook });
          setAuthToken(session.token, session.refreshToken);
          branch = session.branch;
        } catch {
          try {
            window.localStorage.removeItem('360auto.bookType');
            if (preferredBranch !== String(branch?.id)) window.localStorage.removeItem('360auto.activeBranchId');
          } catch {
            showToast('Saved branch preference is no longer available.');
          }
        }
      }
    }
    setAuthModalOpen(false);
    setIsAuthenticated(true);
    if (typeof window !== 'undefined' && window.location.pathname === '/login') {
      window.history.pushState({}, '', '/');
    }
    setRoleView(['collection_staff', 'agent'].includes(user?.roleSlug) ? 'staff' : 'admin');
    await fetchState({ allowCache: false });
    const branchLabel = branch?.name || user?.activeBranchName;
    showToast(`Signed in as ${user?.fullName}${branchLabel ? ` (${branchLabel})` : ''}.`);
  };

  const handleSignOut = () => {
    stateRequestIdRef.current += 1;
    stateAbortControllerRef.current?.abort();
    stateAbortControllerRef.current = null;
    setAuthToken(null);
    setData(null);
    setAssistantOpen(false);
    setIsAuthenticated(false);
    setAuthModalOpen(false);
    setFullViewLoanId(null);
    if (typeof window !== 'undefined' && window.location.pathname !== '/login') {
      window.history.pushState({}, '', '/login');
    }
  };

  const searchResults = globalSearch.trim() && data
    ? filterRecords(data.loans, {
        search: globalSearch,
        predicate: (l, q) => {
        const cust = data.customers.find((c) => c.id === l.customerId);
        return (
          [
            l.loanNo, l.vehicle?.regNo, l.vehicle?.previousOwner, l.vehicle?.rcNo,
            l.vehicle?.proformaInvoiceNo, getVehicleCondition(l), l.mortgage?.pattaNo,
            cust?.fullName, cust?.phone,
          ].some((value) => normalizeSearchText(value).includes(q))
        );
        },
      }).slice(0, 6)
    : [];

  if (loading) {
    return (
      <div className="min-h-screen bg-[#EAF4FF] flex items-center justify-center p-6">
        <div className="bg-white border border-blue-100 rounded-2xl px-8 py-6 text-center shadow-sm">
          <div className="text-lg font-extrabold text-[#062B65]">360Auto Finance</div>
          <div className="text-xs text-slate-500 mt-1">Preparing secure branch sign-in...</div>
        </div>
      </div>
    );
  }

  if (!isAuthenticated) {
    return (
      <>
        <LoginPage
          lang={lang}
          onChangeLang={setLang}
          authStatus={authStatus}
          onAuthenticated={(token, user, branch, refreshToken) => handleAuthSuccess({ token, user, branch, refreshToken })}
        />
        <InstallWebAppPrompt />
      </>
    );
  }

  const activeReceiptLoan = receiptModal ? data?.loans.find((l) => l.id === receiptModal.loanId) : null;
  const activeReceiptCust = receiptModal ? data?.customers.find((c) => c.id === receiptModal.customerId) : null;

  const renderView = () => {
    if (!data) {
      return (
        <div className="bg-white border border-slate-200 rounded-2xl p-8 text-center">
          <div className="text-base font-bold text-slate-900">Sign in to access 360Auto ERP</div>
          <button type="button" onClick={() => setAuthModalOpen(true)} className="mt-4 px-5 py-2.5 text-sm font-semibold text-white bg-blue-600 rounded-xl cursor-pointer">
            Open Sign In
          </button>
        </div>
      );
    }

    const commonProps = {
      data,
      t,
      onRefresh: fetchState,
      onToast: showToast,
      onRequireAuth: () => setAuthModalOpen(true),
      onNavigate: handleNavigate,
      onOpenReceipt: showReceipt,
      onOpenCollectPayment: (loanObj) => setCollectModal({ open: true, loan: loanObj || null }),
      onOpenFullView: handleOpenFullView,
      onOpenApplication: (loanObj) => setAppPrintLoan(loanObj),
    };

    if (fullViewLoanId) {
      return (
        <LoanFullViewPage
          loanId={fullViewLoanId}
          data={data}
          onBack={handleBackFromLoan}
          onRefresh={fetchState}
          onToast={showToast}
          onRequireAuth={() => setAuthModalOpen(true)}
          onOpenApplication={(ln) => setAppPrintLoan(ln)}
          onOpenCollectPayment={(ln) => setCollectModal({ open: true, loan: ln })}
          onOpenReceipt={showReceipt}
          onTriggerReLoan={handleTriggerReLoan}
        />
      );
    }

    if (activeView === 'dashboard') {
      return <DashboardView {...commonProps} roleView={roleView} />;
    }
    if (activeView.startsWith('master-')) {
      return <MasterViews {...commonProps} activeView={activeView} />;
    }
    if (activeView === 'billing') {
      return <BillingViews {...commonProps} />;
    }
    if (activeView === 'customer') {
      return <CustomerViews {...commonProps} />;
    }
    if (activeView === 'loan-fd') {
      return <FdEntryView {...commonProps} />;
    }
    if (activeView.startsWith('loan-')) {
      return (
        <LoanEntryViews
          {...commonProps}
          activeView={activeView}
          prefillLoan={reLoanPrefill}
          onClearPrefill={() => setReLoanPrefill(null)}
        />
      );
    }
    if (activeView === 'pending-map') {
      return <FieldRouteMapView {...commonProps} />;
    }
    if (['pending-expiry', 'pending-blacklist', 'pending-bounces', 'staff-approvals'].includes(activeView)) {
      return <RiskAndOpsViews {...commonProps} activeView={activeView} />;
    }
    if (activeView.startsWith('pending-')) {
      return <PendingListViews {...commonProps} activeView={activeView} />;
    }
    if (activeView.startsWith('reports-')) {
      return <ReportsViews {...commonProps} activeView={activeView} />;
    }
    if (activeView.startsWith('accounts-')) {
      return <AccountsViews {...commonProps} activeView={activeView} />;
    }
    if (activeView.startsWith('staff-')) {
      return <StaffViews {...commonProps} activeView={activeView} />;
    }
    if (activeView.startsWith('settings-')) {
      return (
        <SettingsViews
          {...commonProps}
          activeView={activeView}
          lang={lang}
          onChangeLang={setLang}
          onOpenMobilePreview={() => setMobilePreviewOpen(true)}
          onOpenPrinterSettings={() => setPrinterModalOpen(true)}
        />
      );
    }
    return <DashboardView {...commonProps} roleView={roleView} />;
  };

  return (
    <div className="app-shell w-full overflow-hidden bg-[#F4F7FB] text-slate-900 flex">
      <Sidebar
        activeView={activeView}
        onSelectView={handleNavigate}
        openGroups={openGroups}
        onToggleGroup={handleToggleGroup}
        t={t}
        collapsed={sidebarCollapsed}
        mobileOpen={mobileMenuOpen}
        onCloseMobile={() => setMobileMenuOpen(false)}
        companyName={data?.company?.name}
        companyLogoUrl={data?.company?.logoUrl}
        onExpandSidebar={() => setSidebarCollapsed(false)}
      />

      <div className="flex-1 min-w-0 h-full flex flex-col overflow-hidden">
        {/* Light full-width fixed header */}
        <header className="min-h-16 h-auto bg-white border-b border-slate-200 px-3 sm:px-6 py-2 2xl:py-0 flex flex-wrap 2xl:flex-nowrap items-center justify-between gap-x-3 gap-y-2 shrink-0 z-20 no-print">
          <div className="flex items-center gap-2 min-w-0 flex-1 max-2xl:basis-full">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              aria-label="Open menu"
              className="lg:hidden p-2 rounded-xl text-slate-600 hover:bg-slate-100 cursor-pointer"
            >
              <Menu className="w-5 h-5" />
            </button>
            <button
              type="button"
              onClick={() => setSidebarCollapsed((c) => !c)}
              aria-label="Toggle sidebar width"
              className="hidden lg:inline-flex p-2 rounded-xl text-slate-500 hover:bg-slate-100 cursor-pointer"
            >
              {sidebarCollapsed ? <PanelLeftOpen className="w-4 h-4" /> : <PanelLeftClose className="w-4 h-4" />}
            </button>

            <div className="hidden sm:flex items-center gap-2 min-w-0 max-w-[190px] shrink-0">
              {data?.company?.logoUrl ? (
                <img src={data.company.logoUrl} alt="" className="w-8 h-8 rounded-lg border border-slate-200 bg-white object-contain shrink-0" />
              ) : (
                <CarFront className="w-5 h-5 text-blue-600 shrink-0" />
              )}
              <span className="truncate text-xs font-bold text-slate-800">{data?.company?.name || '360Auto Finance'}</span>
            </div>

            <div className="relative max-w-md w-full min-w-0 max-2xl:flex-1">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                className="w-full pl-9 pr-3 py-2 text-xs sm:text-sm bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:bg-white focus:border-blue-500"
                placeholder={t('searchPlaceholder')}
                value={globalSearch}
                onChange={(e) => setGlobalSearch(e.target.value)}
              />
              {searchResults.length > 0 && (
                <div className="absolute top-full left-0 right-0 mt-1 bg-white border border-slate-200 rounded-xl shadow-lg py-1.5 z-40">
                  {searchResults.map((l) => {
                    const c = data.customers.find((x) => x.id === l.customerId);
                    return (
                      <button
                        key={l.id}
                        type="button"
                        onClick={() => {
                          setGlobalSearch('');
                          handleOpenFullView(l);
                        }}
                        className="w-full text-left px-3 py-2 hover:bg-blue-50 text-xs flex items-center justify-between gap-2 cursor-pointer"
                      >
                        <div className="min-w-0">
                          <div className="font-mono font-bold text-slate-900">{l.loanNo} · {c?.fullName}</div>
                          <div className="text-[11px] text-slate-500 truncate">{l.loanType === 'mortgage' ? l.mortgage?.pattaNo : l.vehicle?.regNo} · {c?.phone}</div>
                        </div>
                        <span className="font-mono font-semibold text-blue-700 shrink-0">{formatINR(getNextScheduledEmi(l))}</span>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          </div>

          <div className="flex items-center justify-end gap-2 min-w-0 shrink-0 max-2xl:w-full max-2xl:flex-wrap">
          {data?.allowedBranches?.length > 0 && (
            <label className="flex min-w-0 items-center gap-1 rounded-xl border border-blue-100 bg-blue-50/70 px-1.5 sm:px-2.5 py-1.5 text-xs font-semibold text-slate-700">
              <span className="hidden md:inline text-blue-700">Branch</span>
              <select
                aria-label="Active branch"
                className="max-w-[5.5rem] sm:max-w-36 bg-transparent text-[10px] sm:text-xs font-semibold focus:outline-none cursor-pointer disabled:opacity-60"
                value={data.activeBranchId || ''}
                disabled={contextSwitching || data.allowedBranches.length < 2}
                onChange={(event) => handleSwitchContext(event.target.value)}
              >
                {data.allowedBranches.map((branch) => (
                  <option key={branch.id} value={branch.id}>{branch.code} · {branch.name}</option>
                ))}
              </select>
            </label>
          )}
          {data?.allowedBookTypes?.length > 1 && (
            <label className="flex items-center gap-1 rounded-xl border border-emerald-100 bg-emerald-50/70 px-1.5 sm:px-2.5 py-1.5 text-xs font-semibold text-slate-700">
              <span className="hidden md:inline text-emerald-700">Book</span>
              <select
                aria-label="Accounting book"
                className="max-w-[5.5rem] sm:max-w-none bg-transparent text-[10px] sm:text-xs font-semibold focus:outline-none cursor-pointer disabled:opacity-60"
                value={data.bookType || 'accounted'}
                disabled={contextSwitching}
                onChange={(event) => handleSwitchContext(data.activeBranchId, event.target.value)}
              >
                <option value="accounted">Accounted</option>
                <option value="unaccounted">Unaccounted</option>
              </select>
            </label>
          )}
            <div className="hidden md:flex items-center bg-slate-100 p-1 rounded-xl">
              <button
                type="button"
                onClick={() => handleSwitchRole('admin')}
                className={`px-2.5 py-1 text-xs font-semibold rounded-lg cursor-pointer ${
                  roleView === 'admin' ? 'bg-white text-blue-700 shadow-xs' : 'text-slate-600'
                }`}
              >
                {t('roleAdmin')}
              </button>
              <button
                type="button"
                onClick={() => handleSwitchRole('staff')}
                className={`px-2.5 py-1 text-xs font-semibold rounded-lg cursor-pointer ${
                  roleView === 'staff' ? 'bg-white text-emerald-700 shadow-xs' : 'text-slate-600'
                }`}
              >
                {t('roleStaff')}
              </button>
            </div>

            {/* Online/Offline Sync Status & Sync Now */}
            <div className="hidden sm:flex items-center gap-1.5">
              <span
                className={`inline-flex items-center gap-1 px-2 py-1 text-[11px] font-bold rounded-lg border ${
                  isOnline
                    ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                    : 'bg-amber-50 text-amber-800 border-amber-200'
                }`}
                title={isOnline ? 'Connected to server' : 'Offline mode — queueing locally'}
              >
                {isOnline ? <Wifi className="w-3 h-3" /> : <WifiOff className="w-3 h-3" />}
                <span>{isOnline ? 'Online' : 'Offline'}</span>
                {pendingSyncCount > 0 && (
                  <span className="ml-0.5 px-1.5 py-0.2 rounded bg-amber-500 text-white text-[10px]">
                    {pendingSyncCount}
                  </span>
                )}
              </span>
              {pendingSyncCount > 0 && isOnline && (
                <button
                  type="button"
                  onClick={handleSyncNow}
                  disabled={syncingNow}
                  className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-semibold text-blue-700 bg-blue-50 hover:bg-blue-100 rounded-lg cursor-pointer"
                >
                  <RefreshCw className={`w-3 h-3 ${syncingNow ? 'animate-spin' : ''}`} /> Sync Now
                </button>
              )}
            </div>

            {/* Thermal Printer quick settings */}
            <button
              type="button"
              onClick={() => setAssistantOpen(true)}
              title="Open voice finance assistant"
              aria-label="Open voice finance assistant"
              className="inline-flex items-center gap-1.5 rounded-xl border border-blue-200 bg-blue-50 px-2.5 py-1.5 text-xs font-semibold text-blue-700 hover:bg-blue-100 cursor-pointer"
            >
              <Mic className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Assistant</span>
            </button>

            <button
              type="button"
              onClick={() => setPrinterModalOpen(true)}
              title="Thermal Printer Settings"
              aria-label="Thermal Printer Settings"
              className="hidden sm:inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold text-slate-700 bg-slate-50 hover:bg-slate-100 border border-slate-200 rounded-xl cursor-pointer"
            >
              <Printer className="w-3.5 h-3.5 text-blue-600" />
            </button>

            <div className="inline-flex items-center gap-1.5 bg-slate-50 border border-slate-200 rounded-xl px-2 py-1">
              <Globe className="w-3.5 h-3.5 text-slate-500" />
              <select
                aria-label="Language"
                title={lang === 'ta' ? 'Tamil typing and transliteration are enabled across text fields' : undefined}
                className="bg-transparent text-xs font-semibold text-slate-700 focus:outline-none cursor-pointer"
                value={lang}
                onChange={(e) => setLang(e.target.value)}
              >
                {LANGUAGES.map((l) => (
                  <option key={l.code} value={l.code}>{l.native}</option>
                ))}
              </select>
            </div>

            <button
              type="button"
              onClick={() => setAuthModalOpen(true)}
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-100 border border-slate-200 rounded-xl cursor-pointer"
              aria-label={t('lockApp')}
            >
              {data?.user?.avatarUrl ? (
                <img src={data.user.avatarUrl} alt="" aria-hidden="true" className="w-5 h-5 rounded-full object-cover" />
              ) : (
                <LogIn className="w-3.5 h-3.5" />
              )}
              <span className="hidden xl:inline">{data?.user?.fullName?.split(' ')[0] || t('lockApp')}</span>
            </button>
          </div>
        </header>

        <main className={`flex-1 w-full overflow-y-auto overflow-x-hidden px-4 pb-4 sm:px-6 sm:pb-6 ${activeView === 'dashboard' ? 'pt-2 sm:pt-3' : 'pt-4 sm:pt-6'}`}>
          {renderView()}
        </main>
      </div>

      {assistantOpen && data && (
        <VoiceFinanceAssistant
          data={data}
          onClose={() => setAssistantOpen(false)}
          onNavigate={handleNavigate}
          onRefresh={fetchState}
          onReceiptCreated={showReceipt}
          onRequireAuth={() => setAuthModalOpen(true)}
          onToast={showToast}
        />
      )}

      {receiptModal && (
        <ReceiptModal
          receipt={receiptModal}
          loan={activeReceiptLoan}
          customer={activeReceiptCust}
          company={data?.company}
          receiptDesign={data?.settings?.receiptDesign}
          autoPrint={receiptAutoPrint}
          onClose={() => { setReceiptModal(null); setReceiptAutoPrint(false); }}
        />
      )}

      {data && (
        <CollectPaymentModal
          open={collectModal.open}
          initialLoan={collectModal.loan}
          data={data}
          onClose={() => setCollectModal({ open: false, loan: null })}
          onRefresh={fetchState}
          onToast={showToast}
          onRequireAuth={() => setAuthModalOpen(true)}
          onReceiptCreated={(rcpt) => showReceipt(rcpt)}
        />
      )}

      {appPrintLoan && data && (
        <LoanApplicationModal
          loan={appPrintLoan}
          data={data}
          onClose={() => setAppPrintLoan(null)}
          onOpenCollectPayment={(ln) => { setAppPrintLoan(null); setCollectModal({ open: true, loan: ln }); }}
        />
      )}

      {mobilePreviewOpen && (
        <MobilePreviewModal data={data} onClose={() => setMobilePreviewOpen(false)} />
      )}

      {printerModalOpen && (
        <ThermalPrinterModal
          open={printerModalOpen}
          company={data?.company}
          onClose={() => setPrinterModalOpen(false)}
          onToast={showToast}
        />
      )}

      {authModalOpen && (
        <AuthModal
          open={authModalOpen}
          authStatus={authStatus}
          currentUser={data?.user}
          onClose={() => setAuthModalOpen(false)}
          onAuthenticated={(token, user, branch, refreshToken) => handleAuthSuccess({ token, user, branch, refreshToken })}
          onSignOut={handleSignOut}
        />
      )}

      {toast && (
        <div
          className={`fixed bottom-5 right-5 z-50 flex items-center gap-2 px-4 py-3 rounded-xl shadow-lg border text-xs font-semibold ${
            toast.type === 'error'
              ? 'bg-rose-50 text-rose-800 border-rose-200'
              : 'bg-emerald-50 text-emerald-800 border-emerald-200'
          }`}
        >
          {toast.type === 'error' ? <AlertCircle className="w-4 h-4" /> : <CheckCircle2 className="w-4 h-4" />}
          {toast.message}
        </div>
      )}
      <InstallWebAppPrompt />
    </div>
  );
}

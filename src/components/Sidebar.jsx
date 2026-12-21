import React from 'react';
import {
  LayoutDashboard,
  Database,
  ReceiptIndianRupee,
  Users,
  FilePlus2,
  ClockAlert,
  BarChart3,
  BookOpenCheck,
  UserCheck,
  Settings,
  ChevronDown,
  ChevronRight,
  CarFront,
  X,
} from 'lucide-react';

export const NAV_ITEMS = [
  { id: 'dashboard', labelKey: 'dashboard', icon: LayoutDashboard },
  {
    id: 'master',
    labelKey: 'master',
    icon: Database,
    children: [
      { id: 'master-branches', labelKey: 'branchMaster' },
      { id: 'master-locations', labelKey: 'locationsMaster' },
      { id: 'master-vehicles', labelKey: 'vehicleMaster' },
      { id: 'master-agents', labelKey: 'agentMaster' },
      { id: 'master-dealers', labelKey: 'dealerMaster' },
    ],
  },
  { id: 'billing', labelKey: 'billing', icon: ReceiptIndianRupee },
  { id: 'customer', labelKey: 'customer', icon: Users },
  {
    id: 'loan',
    labelKey: 'loanEntry',
    icon: FilePlus2,
    children: [
      { id: 'loan-vehicle', labelKey: 'vehicleLoan' },
      { id: 'loan-mortgage', labelKey: 'mortgageLoan' },
      { id: 'loan-fd', labelKey: 'fdEntry' },
      { id: 'loan-seizing', labelKey: 'seizingEntry' },
    ],
  },
  {
    id: 'pending',
    labelKey: 'pendingList',
    icon: ClockAlert,
    children: [
      { id: 'pending-vehicle', labelKey: 'vehicleLoanPending' },
      { id: 'pending-mortgage', labelKey: 'mortgageLoanPending' },
      { id: 'pending-keys', labelKey: 'keyPending' },
      { id: 'pending-docs', labelKey: 'docPending' },
      { id: 'pending-map', labelKey: 'liveRouteMap' },
      { id: 'pending-expiry', labelKey: 'expiryAlerts' },
      { id: 'pending-blacklist', labelKey: 'blacklistDefaulters' },
      { id: 'pending-bounces', labelKey: 'bounceTracker' },
    ],
  },
  {
    id: 'reports',
    labelKey: 'reports',
    icon: BarChart3,
    children: [
      { id: 'reports-active', labelKey: 'activeLoanReport' },
      { id: 'reports-closed', labelKey: 'closedLoanReport' },
      { id: 'reports-agent', labelKey: 'agentReports' },
      { id: 'reports-dealer', labelKey: 'dealerReports' },
      { id: 'reports-staff-collections', labelKey: 'staffWiseCollections' },
      { id: 'reports-login-history', labelKey: 'loginHistory' },
      { id: 'reports-total', labelKey: 'totalLoanReport' },
      { id: 'reports-principal', labelKey: 'principalReport' },
      { id: 'reports-interest', labelKey: 'interestReport' },
      { id: 'reports-processing-fees', labelKey: 'processingFeesReport' },
      { id: 'reports-penalty', labelKey: 'penaltyReport' },
      { id: 'reports-insurance-margin', labelKey: 'insuranceMarginReport' },
      { id: 'reports-seizing', labelKey: 'seizingReport' },
      { id: 'reports-seizing-bata', labelKey: 'seizingBataReport' },
    ],
  },
  {
    id: 'accounts',
    labelKey: 'accounts',
    icon: BookOpenCheck,
    children: [
      { id: 'accounts-ledger', labelKey: 'ledger' },
      { id: 'accounts-voucher', labelKey: 'voucher' },
      { id: 'accounts-daybook', labelKey: 'dayBook' },
      { id: 'accounts-cashbook', labelKey: 'cashBook' },
      { id: 'accounts-cash-tally', labelKey: 'cashHandoverTally' },
      { id: 'accounts-bankbook', labelKey: 'bankBook' },
      { id: 'accounts-trial-balance', labelKey: 'trialBalance' },
      { id: 'accounts-pnl', labelKey: 'profitAndLoss' },
      { id: 'accounts-branch-pnl', labelKey: 'branchPnl' },
      { id: 'accounts-investors', labelKey: 'investorsPool' },
      { id: 'accounts-balance-sheet', labelKey: 'balanceSheet' },
    ],
  },
  {
    id: 'staff',
    labelKey: 'staff',
    icon: UserCheck,
    children: [
      { id: 'staff-details', labelKey: 'staffDetails' },
      { id: 'staff-attendance', labelKey: 'attendance' },
      { id: 'staff-salary', labelKey: 'salarySlip' },
      { id: 'staff-approvals', labelKey: 'approvalsQueue' },
    ],
  },
  {
    id: 'settings',
    labelKey: 'settings',
    icon: Settings,
    children: [
      { id: 'settings-company', labelKey: 'companyProfile' },
      { id: 'settings-prefix', labelKey: 'prefixSettings' },
      { id: 'settings-receipt', labelKey: 'receiptDesign' },
      { id: 'settings-templates', labelKey: 'loanTemplates' },
      { id: 'settings-mobile-apk', labelKey: 'mobileAppApk' },
      { id: 'settings-language', labelKey: 'multiLanguage' },
    ],
  },
];

export default function Sidebar({
  activeView,
  onSelectView,
  openGroups,
  onToggleGroup,
  t,
  collapsed,
  mobileOpen,
  onCloseMobile,
  companyName,
  companyLogoUrl,
  onExpandSidebar,
}) {
  return (
    <>
      {mobileOpen && (
        <div
          className="fixed inset-0 z-30 bg-slate-900/20 lg:hidden"
          onClick={onCloseMobile}
        />
      )}

      <aside
        className={`fixed lg:static inset-y-0 left-0 z-40 h-full flex flex-col bg-white border-r border-slate-200 transition-all duration-200 shrink-0 ${
          collapsed ? 'w-[72px]' : 'w-[256px]'
        } ${mobileOpen ? 'translate-x-0' : '-translate-x-full lg:translate-x-0'}`}
      >
        <div className="h-16 px-4 flex items-center justify-between border-b border-slate-100 shrink-0">
          <button
            type="button"
            onClick={() => onSelectView('dashboard')}
            className="flex items-center gap-2.5 min-w-0 cursor-pointer"
          >
            <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-blue-600 to-cyan-500 text-white flex items-center justify-center shadow-sm shrink-0">
              {companyLogoUrl ? (
                <img src={companyLogoUrl} alt="" className="w-full h-full rounded-xl object-contain bg-white" />
              ) : (
                <CarFront className="w-5 h-5" />
              )}
            </div>
            {!collapsed && (
              <div className="text-left min-w-0">
                <div className="text-[15px] font-extrabold tracking-tight text-slate-900 leading-none truncate">
                  {t('brand')}
                </div>
                <div className="text-[11px] font-medium text-slate-500 mt-1 truncate">
                  {companyName || 'Auto & Asset ERP'}
                </div>
              </div>
            )}
          </button>
          <button
            type="button"
            onClick={onCloseMobile}
            aria-label="Close navigation"
            className="lg:hidden p-1.5 rounded-lg text-slate-500 hover:bg-slate-100 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <nav className="flex-1 overflow-y-auto px-2.5 py-3 space-y-1">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const hasChildren = Array.isArray(item.children);
            const isChildActive = hasChildren && item.children.some((c) => c.id === activeView);
            const isDirectActive = !hasChildren && activeView === item.id;
            const isOpen = Boolean(openGroups[item.id]);

            if (!hasChildren) {
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    onSelectView(item.id);
                    onCloseMobile?.();
                  }}
                  title={collapsed ? t(item.labelKey) : undefined}
                  className={`w-full flex items-center ${
                    collapsed ? 'justify-center px-2' : 'justify-between px-3'
                  } py-3 rounded-xl text-[15px] font-semibold transition-colors cursor-pointer ${
                    isDirectActive
                      ? 'bg-blue-50 text-blue-700'
                      : 'text-slate-700 hover:bg-slate-50'
                  }`}
                >
                  <span className="flex items-center gap-2.5 min-w-0">
                    <Icon
                      className={`w-4 h-4 shrink-0 ${
                        isDirectActive ? 'text-blue-600' : 'text-slate-500'
                      }`}
                    />
                    {!collapsed && <span className="truncate">{t(item.labelKey)}</span>}
                  </span>
                </button>
              );
            }

            return (
              <div key={item.id} className="space-y-0.5">
                <button
                  type="button"
                  onClick={() => {
                    if (collapsed) {
                      onExpandSidebar?.();
                      onToggleGroup(item.id);
                    } else {
                      onToggleGroup(item.id);
                    }
                  }}
                  title={collapsed ? t(item.labelKey) : undefined}
                  aria-expanded={isOpen}
                  className={`w-full flex items-center ${
                    collapsed ? 'justify-center px-2' : 'justify-between px-3'
                  } py-3 rounded-xl text-[15px] font-semibold transition-colors cursor-pointer ${
                    isChildActive
                      ? 'bg-blue-50/80 text-blue-700'
                      : 'text-slate-700 hover:bg-slate-50'
                  }`}
                >
                  <span className="flex items-center gap-2.5 min-w-0">
                    <Icon
                      className={`w-4 h-4 shrink-0 ${
                        isChildActive ? 'text-blue-600' : 'text-slate-500'
                      }`}
                    />
                    {!collapsed && <span className="truncate">{t(item.labelKey)}</span>}
                  </span>
                  {!collapsed && (
                    isOpen ? (
                      <ChevronDown className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                    ) : (
                      <ChevronRight className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                    )
                  )}
                </button>

                {!collapsed && isOpen && (
                  <div className="pl-7 pr-1 py-0.5 space-y-0.5">
                    {item.children.map((child) => {
                      const active = activeView === child.id;
                      return (
                        <button
                          key={child.id}
                          type="button"
                          onClick={() => {
                            onSelectView(child.id);
                            onCloseMobile?.();
                          }}
                          className={`w-full text-left px-3 py-2 rounded-lg text-sm transition-colors cursor-pointer truncate ${
                            active
                              ? 'bg-blue-600 text-white font-semibold shadow-sm'
                              : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100/80 font-medium'
                          }`}
                        >
                          {t(child.labelKey)}
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>
            );
          })}
        </nav>

        {!collapsed && (
          <div className="p-3 border-t border-slate-100 text-[11px] text-slate-500 flex items-center justify-between shrink-0">
            <span>360Auto ERP v6</span>
            <span className="font-mono text-emerald-700 font-semibold">Live</span>
          </div>
        )}
      </aside>
    </>
  );
}

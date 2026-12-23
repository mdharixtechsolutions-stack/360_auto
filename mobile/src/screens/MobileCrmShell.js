import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Alert,
  BackHandler,
  Modal,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { mobileRequest, saveMobileSession } from '../services/api';
import CollectionScreen from './CollectionScreen';
import { MaterialCommunityIcons } from '@expo/vector-icons';

const ADMIN_ROLES = new Set(['superadmin', 'admin', 'manager']);
const MODULES = [
  { id: 'customers', permission: 'customer', title: 'Customers', key: 'customers', subtitle: 'Customer profiles and contact details' },
  { id: 'loans', permission: 'loans', title: 'Loans', key: 'loans', subtitle: 'Vehicle, mortgage and FD accounts', children: [
    { id: 'loan-vehicle', title: 'Vehicle loans', key: 'loans' }, { id: 'loan-mortgage', title: 'Mortgage loans', key: 'loans' }, { id: 'loan-fd', title: 'Fixed deposits', key: 'fixedDeposits' }, { id: 'loan-seizing', title: 'Seizing entry', key: 'seizures' },
  ] },
  { id: 'billing', permission: 'billing', title: 'Billing', key: 'receipts', subtitle: 'Receipts and collections' },
  { id: 'pending', permission: 'pending', title: 'Pending list', key: 'followups', subtitle: 'Follow-ups, due items, keys and documents', children: [
    { id: 'pending-vehicle', title: 'Vehicle loan pending', key: 'loans' }, { id: 'pending-mortgage', title: 'Mortgage pending', key: 'loans' }, { id: 'pending-keys', title: 'Keys pending', key: 'loans' }, { id: 'pending-docs', title: 'Documents pending', key: 'loans' }, { id: 'pending-map', title: 'Live route map', key: 'routeStops' }, { id: 'pending-expiry', title: 'Expiry alerts', key: 'loans' }, { id: 'pending-blacklist', title: 'Blacklist', key: 'blacklist' }, { id: 'pending-bounces', title: 'Bounce tracker', key: 'bounces' },
  ] },
  { id: 'accounts', permission: 'accounts', title: 'Accounts', key: 'vouchers', subtitle: 'Vouchers, ledgers and day-end', children: [
    { id: 'accounts-ledger', title: 'Ledgers', key: 'ledgers' }, { id: 'accounts-voucher', title: 'Vouchers', key: 'vouchers' }, { id: 'accounts-daybook', title: 'Day book', key: 'vouchers' }, { id: 'accounts-cashbook', title: 'Cash book', key: 'vouchers' }, { id: 'accounts-cash-tally', title: 'Cash handovers', key: 'cashHandovers' }, { id: 'accounts-bankbook', title: 'Bank book', key: 'vouchers' }, { id: 'accounts-trial-balance', title: 'Trial balance', key: 'ledgers' }, { id: 'accounts-pnl', title: 'Profit and loss', key: 'vouchers' }, { id: 'accounts-branch-pnl', title: 'Branch P&L', key: 'vouchers' }, { id: 'accounts-investors', title: 'Investors', key: 'investors' }, { id: 'accounts-balance-sheet', title: 'Balance sheet', key: 'ledgers' },
  ] },
  { id: 'reports', permission: 'reports', title: 'Reports', key: 'loans', subtitle: 'Portfolio and collection summary', children: [
    { id: 'reports-active', title: 'Active loans', key: 'loans' }, { id: 'reports-closed', title: 'Closed loans', key: 'loans' }, { id: 'reports-agent', title: 'Agent reports', key: 'agents' }, { id: 'reports-dealer', title: 'Dealer reports', key: 'dealers' }, { id: 'reports-staff-collections', title: 'Staff collections', key: 'receipts' }, { id: 'reports-login-history', title: 'Login history', key: 'loginHistory' }, { id: 'reports-total', title: 'Total loans', key: 'loans' }, { id: 'reports-principal', title: 'Principal balance', key: 'loans' }, { id: 'reports-interest', title: 'Interest balance', key: 'loans' }, { id: 'reports-processing-fees', title: 'Processing fees', key: 'loans' }, { id: 'reports-penalty', title: 'Penalties', key: 'loans' }, { id: 'reports-insurance-margin', title: 'Insurance margin', key: 'loans' }, { id: 'reports-seizing', title: 'Seizing report', key: 'seizures' }, { id: 'reports-seizing-bata', title: 'Seizing expenses', key: 'vouchers' },
  ] },
  { id: 'staff', permission: 'staff', title: 'Staff', key: 'users', subtitle: 'Staff access and attendance', children: [
    { id: 'staff-details', title: 'Staff directory', key: 'users' }, { id: 'staff-attendance', title: 'Attendance', key: 'attendance' }, { id: 'staff-salary', title: 'Salary slips', key: 'salarySlips' }, { id: 'staff-approvals', title: 'Approvals', key: 'backdatedApprovals' },
  ] },
  { id: 'masters', permission: 'master', title: 'Master data', key: 'branches', subtitle: 'Branches, locations, agents and dealers', children: [
    { id: 'master-branches', title: 'Branches', key: 'branches' }, { id: 'master-locations', title: 'Locations', key: 'locations' }, { id: 'master-vehicles', title: 'Vehicle catalog', key: 'vehicleCatalog' }, { id: 'master-agents', title: 'Agents', key: 'agents' }, { id: 'master-dealers', title: 'Dealers', key: 'dealers' },
  ] },
  { id: 'settings', permission: 'settings', title: 'Settings', key: 'company', subtitle: 'Company and app configuration', children: [
    { id: 'settings-company', title: 'Company profile', key: 'company' }, { id: 'settings-prefix', title: 'Document prefixes', key: 'settings' }, { id: 'settings-receipt', title: 'Receipt design', key: 'settings' }, { id: 'settings-templates', title: 'Loan templates', key: 'templates' }, { id: 'settings-mobile-apk', title: 'Mobile app release', key: 'appReleases' }, { id: 'settings-language', title: 'Languages', key: 'settings' },
  ] },
];

const money = (value) => `₹${Math.round(Number(value) || 0).toLocaleString('en-IN')}`;
const shortDate = (value) => value ? String(value).slice(0, 10) : '—';

export default function MobileCrmShell({ user, onLogout }) {
  const isAdmin = ADMIN_ROLES.has(user?.roleSlug);
  const [screen, setScreen] = useState('home');
  const [subScreen, setSubScreen] = useState(null);
  const [menuOpen, setMenuOpen] = useState(false);
  const [state, setState] = useState(null);
  const [loadError, setLoadError] = useState('');
  const [selectedLoan, setSelectedLoan] = useState(null);
  const [refreshing, setRefreshing] = useState(false);
  const [search, setSearch] = useState('');
  const [customerModal, setCustomerModal] = useState(false);
  const [savingCustomer, setSavingCustomer] = useState(false);
  const [customerDraft, setCustomerDraft] = useState({ fullName: '', phone: '', city: '', address: '', occupation: '', monthlyIncome: '' });
  const [loanModal, setLoanModal] = useState(false);
  const [savingLoan, setSavingLoan] = useState(false);
  const [loanDraft, setLoanDraft] = useState({ customerId: '', loanType: 'vehicle', principalAmount: '', annualInterestRate: '14', tenure: '24', processingFee: '0', docFee: '0', disbursementMode: 'bank', disbursedCashAmount: '', disbursedBankAmount: '', vehicleCondition: 'USED', brand: '', model: '', regNo: '', pattaNo: '', marketValue: '' });
  const [voucherModal, setVoucherModal] = useState(false);
  const [savingVoucher, setSavingVoucher] = useState(false);
  const [voucherDraft, setVoucherDraft] = useState({ type: 'expense', ledgerName: '', paymentMode: 'cash', amount: '', narration: '' });

  const permissions = state?.user?.permissions || user?.permissions || {};
  const canAccess = (module, action = 'view') => ADMIN_ROLES.has(user?.roleSlug) || permissions?.[module]?.[action] === true;
  const load = useCallback(async () => {
    try {
      const next = await mobileRequest('/api/state');
      setState(next);
      setLoadError('');
    } catch (error) {
      setLoadError(error.message);
      Alert.alert('Could not load CRM', error.message);
    }
  }, []);

  useEffect(() => { load(); }, [load]);

  useEffect(() => {
    if (!menuOpen) return undefined;
    const subscription = BackHandler.addEventListener('hardwareBackPress', () => {
      setMenuOpen(false);
      return true;
    });
    return () => subscription.remove();
  }, [menuOpen]);

  const refresh = useCallback(async () => {
    setRefreshing(true);
    await load();
    setRefreshing(false);
  }, [load]);

  const customersById = useMemo(() => new Map((state?.customers || []).map((item) => [item.id, item])), [state]);
  const visibleModules = MODULES.filter((item) => canAccess(item.permission, 'view'));
  const activeModule = MODULES.find((item) => item.id === screen);
  const activeChild = activeModule?.children?.find((item) => item.id === subScreen);
  const currentTitle = activeChild?.title || activeModule?.title || '360Auto CRM';
  const screenAllowed = !activeModule || canAccess(activeModule.permission, 'view');
  const pendingRecords = useMemo(() => {
    const rows = [...(state?.followups || []).map((item) => ({ ...item, pendingType: 'followup' }))];
    for (const loan of state?.loans || []) {
      if (['overdue', 'due'].includes(String(loan.status).toLowerCase())) rows.push({ ...loan, pendingType: 'due' });
      if (loan.vehicle && !loan.vehicle.duplicateKeySubmitted) rows.push({ ...loan, pendingType: 'key' });
      if ((loan.missingDocs || []).length || loan.vehicle?.rcStatus === 'pending' || loan.vehicle?.hpStatus === 'pending' || loan.mortgage?.docHandoverStatus === 'pending') rows.push({ ...loan, pendingType: 'docs' });
    }
    return rows;
  }, [state]);
  const matchingRows = useMemo(() => {
    if (screen === 'loans') {
      const query = search.trim().toLowerCase();
      let rows = state?.loans || [];
      if (subScreen === 'loan-vehicle') rows = rows.filter((loan) => loan.loanType === 'vehicle');
      else if (subScreen === 'loan-mortgage') rows = rows.filter((loan) => loan.loanType === 'mortgage');
      else if (subScreen === 'loan-fd') rows = state?.fixedDeposits || [];
      else if (subScreen === 'loan-seizing') rows = state?.seizures || [];
      if (!query) return rows;
      return rows.filter((loan) => {
        const customer = customersById.get(loan.customerId);
        return `${loan.loanNo} ${loan.status} ${customer?.fullName} ${customer?.phone}`.toLowerCase().includes(query);
      });
    }
    if (screen === 'pending') {
      const query = search.trim().toLowerCase();
      let rows = pendingRecords;
      if (subScreen === 'pending-keys') rows = rows.filter((item) => item.pendingType === 'key');
      else if (subScreen === 'pending-docs') rows = rows.filter((item) => item.pendingType === 'docs');
      else if (subScreen === 'pending-vehicle') rows = rows.filter((item) => item.pendingType === 'due' && item.loanType === 'vehicle');
      else if (subScreen === 'pending-mortgage') rows = rows.filter((item) => item.pendingType === 'due' && item.loanType === 'mortgage');
      else if (subScreen === 'pending-blacklist') rows = state?.blacklist || [];
      else if (subScreen === 'pending-bounces') rows = state?.bounces || [];
      if (!query) return rows;
      return rows.filter((item) => {
        const customer = customersById.get(item.customerId);
        return `${item.loanNo || ''} ${item.customerName || ''} ${customer?.fullName || ''} ${item.pendingType || ''} ${item.status || ''}`.toLowerCase().includes(query);
      });
    }
    const dataKey = activeChild?.key || activeModule?.key;
    const rows = Array.isArray(state?.[dataKey]) ? state[dataKey] : [];
    const query = search.trim().toLowerCase();
    if (!query) return rows;
    return rows.filter((item) => Object.values(item || {}).some((value) =>
      typeof value === 'string' || typeof value === 'number'
        ? String(value).toLowerCase().includes(query)
        : false));
  }, [activeChild, activeModule, customersById, pendingRecords, screen, search, state, subScreen]);

  useEffect(() => {
    if (state && !screenAllowed) {
      setScreen('home');
      setSubScreen(null);
    }
  }, [screenAllowed, state]);

  async function switchBranch(branchId) {
    try {
      const result = await mobileRequest('/api/auth/context', {
        method: 'POST',
        body: JSON.stringify({ branchId, bookType: state?.bookType || 'accounted' }),
      });
      await saveMobileSession({ token: result.token, refreshToken: result.refreshToken });
      await load();
    } catch (error) {
      Alert.alert('Branch change failed', error.message);
    }
  }

  async function switchBook(bookType) {
    try {
      const result = await mobileRequest('/api/auth/context', {
        method: 'POST',
        body: JSON.stringify({ branchId: state?.activeBranchId, bookType }),
      });
      await saveMobileSession({ token: result.token, refreshToken: result.refreshToken });
      await load();
    } catch (error) {
      Alert.alert('Book change failed', error.message);
    }
  }

  async function toggleStaffLock(staff) {
    try {
      await mobileRequest(`/api/staff/${staff.id}/lock`, {
        method: 'PATCH',
        body: JSON.stringify({ isLocked: !staff.isLocked }),
      });
      await load();
    } catch (error) {
      Alert.alert('Access update failed', error.message);
    }
  }

  async function resolvePending(loan, pendingType) {
    try {
      if (pendingType === 'key') {
        await mobileRequest(`/api/loans/${loan.id}/key-status`, { method: 'PATCH', body: JSON.stringify({ submitted: true }) });
      } else if (pendingType === 'docs') {
        await mobileRequest(`/api/loans/${loan.id}/doc-status`, { method: 'PATCH', body: JSON.stringify({ markAllReceived: true }) });
      }
      await load();
    } catch (error) {
      Alert.alert('Could not update pending item', error.message);
    }
  }

  async function createCustomer() {
    if (!customerDraft.fullName.trim() || !customerDraft.phone.trim()) {
      Alert.alert('Required details missing', 'Enter the customer name and mobile number.');
      return;
    }
    setSavingCustomer(true);
    try {
      await mobileRequest('/api/customers', {
        method: 'POST',
        body: JSON.stringify({
          ...customerDraft,
          branchId: state?.activeBranchId,
          monthlyIncome: Number(customerDraft.monthlyIncome) || 0,
        }),
      });
      setCustomerDraft({ fullName: '', phone: '', city: '', address: '', occupation: '', monthlyIncome: '' });
      setCustomerModal(false);
      await load();
      Alert.alert('Customer saved', 'The customer profile was added to the active branch.');
    } catch (error) {
      Alert.alert('Could not save customer', error.message);
    } finally {
      setSavingCustomer(false);
    }
  }

  async function createLoan() {
    if (!loanDraft.customerId || Number(loanDraft.principalAmount) <= 0) {
      Alert.alert('Required details missing', 'Select a customer and enter a positive principal amount.');
      return;
    }
    setSavingLoan(true);
    try {
      const payload = {
        ...loanDraft,
        branchId: state?.activeBranchId,
        principalAmount: Number(loanDraft.principalAmount),
        annualInterestRate: Number(loanDraft.annualInterestRate) || 14,
        tenure: Number(loanDraft.tenure) || 24,
        processingFee: Number(loanDraft.processingFee) || 0,
        docFee: Number(loanDraft.docFee) || 0,
        frequency: 'monthly',
        interestType: 'flat',
        interestTiming: 'post',
        ...(loanDraft.loanType === 'mortgage'
          ? { marketValue: Number(loanDraft.marketValue) || 0 }
          : { vehicleType: '2W' }),
      };
      const result = await mobileRequest('/api/loans', { method: 'POST', body: JSON.stringify(payload) });
      setLoanModal(false);
      setScreen('loans');
      setLoanDraft({ customerId: '', loanType: 'vehicle', principalAmount: '', annualInterestRate: '14', tenure: '24', processingFee: '0', docFee: '0', disbursementMode: 'bank', disbursedCashAmount: '', disbursedBankAmount: '', vehicleCondition: 'USED', brand: '', model: '', regNo: '', pattaNo: '', marketValue: '' });
      await load();
      Alert.alert('Loan created', `${result.loan?.loanNo || 'Loan'} was saved and the repayment schedule was calculated.`);
    } catch (error) {
      Alert.alert('Could not create loan', error.message);
    } finally {
      setSavingLoan(false);
    }
  }

  async function createVoucher() {
    if (!voucherDraft.ledgerName || Number(voucherDraft.amount) <= 0) {
      Alert.alert('Required details missing', 'Choose a ledger and enter a positive amount.');
      return;
    }
    setSavingVoucher(true);
    try {
      await mobileRequest('/api/vouchers', {
        method: 'POST',
        body: JSON.stringify({ ...voucherDraft, amount: Number(voucherDraft.amount), branchId: state?.activeBranchId }),
      });
      setVoucherModal(false);
      setVoucherDraft({ type: 'expense', ledgerName: '', paymentMode: 'cash', amount: '', narration: '' });
      await load();
      Alert.alert('Voucher saved', 'The voucher and its journal entry were posted.');
    } catch (error) {
      Alert.alert('Could not save voucher', error.message);
    } finally {
      setSavingVoucher(false);
    }
  }

  if (selectedLoan) {
    const customer = customersById.get(selectedLoan.customerId);
    return <CollectionScreen loan={selectedLoan} customer={customer} onBack={() => { setSelectedLoan(null); load(); }} />;
  }

  const dashboard = state?.summary || {};
  const dueLoans = (state?.loans || []).filter((loan) => ['active', 'overdue', 'due'].includes(String(loan.status).toLowerCase()));

  function renderLoanRow(loan) {
    const customer = customersById.get(loan.customerId);
    const reference = loan.loanType === 'mortgage' ? loan.mortgage?.pattaNo : loan.vehicle?.regNo;
    return (
      <View key={loan.id} style={styles.record}>
        <View style={styles.recordCopy}>
          <Text style={styles.recordTitle}>{customer?.fullName || loan.customerId || loan.loanNo}</Text>
          <Text style={styles.recordSub}>{loan.loanNo} · {reference || loan.loanType || 'Loan'}</Text>
          <Text style={styles.recordSub}>EMI {money(loan.emiAmount)} · {loan.status || 'active'}</Text>
        </View>
        {canAccess('billing', 'create') && ['active', 'overdue', 'due'].includes(String(loan.status).toLowerCase()) ? (
          <TouchableOpacity style={styles.smallPrimary} onPress={() => setSelectedLoan(loan)}>
            <Text style={styles.smallPrimaryText}>Collect</Text>
          </TouchableOpacity>
        ) : <Text style={styles.statusText}>{loan.status || 'Closed'}</Text>}
      </View>
    );
  }

  function renderGenericRow(item, index) {
    if (screen === 'customers') {
      return <RecordCard key={item.id || index} title={item.fullName || item.name || 'Customer'} subtitle={`${item.phone || 'No phone'} · ${item.id || ''}`} detail={`${item.city || item.area || ''}${item.status ? ` · ${item.status}` : ''}`} />;
    }
    if (screen === 'billing') {
      return <RecordCard key={item.id || index} title={item.receiptNo || item.id || 'Receipt'} subtitle={`${item.customerName || customersById.get(item.customerId)?.fullName || item.loanId || ''} · ${shortDate(item.date || item.createdAt)}`} detail={`${money(item.amountReceived || item.amount)} · ${item.paymentMode || ''}`} />;
    }
    if (screen === 'pending') {
      if (item.pendingType === 'due') {
        const customer = customersById.get(item.customerId);
        return <View key={`${item.id}-due`} style={styles.record}><View style={styles.recordCopy}><Text style={styles.recordTitle}>{customer?.fullName || item.loanNo}</Text><Text style={styles.recordSub}>{item.loanNo} · {item.dpdDays || 0} days overdue</Text><Text style={styles.recordDetail}>{money(item.emiAmount)}</Text></View>{canAccess('billing', 'create') ? <TouchableOpacity style={styles.smallPrimary} onPress={() => setSelectedLoan(item)}><Text style={styles.smallPrimaryText}>Collect</Text></TouchableOpacity> : null}</View>;
      }
      if (item.pendingType === 'key' || item.pendingType === 'docs') {
        const customer = customersById.get(item.customerId);
        const label = item.pendingType === 'key' ? 'Duplicate key pending' : 'Documents pending';
        return <View key={`${item.id}-${item.pendingType}`} style={styles.record}><View style={styles.recordCopy}><Text style={styles.recordTitle}>{label}</Text><Text style={styles.recordSub}>{customer?.fullName || item.customerId} · {item.loanNo}</Text><Text style={styles.recordSub}>{item.missingDocs?.join(', ') || 'Review the required loan documents'}</Text></View>{canAccess('pending', 'edit') ? <TouchableOpacity style={styles.smallPrimary} onPress={() => resolvePending(item, item.pendingType)}><Text style={styles.smallPrimaryText}>Received</Text></TouchableOpacity> : null}</View>;
      }
      const loan = (state?.loans || []).find((row) => row.id === item.loanId);
      return <RecordCard key={item.id || index} title={customersById.get(loan?.customerId)?.fullName || item.customerName || item.loanId || item.id || 'Follow-up'} subtitle={`${item.outcome || item.status || 'Pending'} · ${shortDate(item.ptpDate || item.followupDate || item.date)}`} detail={item.notes || item.channel || loan?.loanNo || ''} />;
    }
    if (screen === 'accounts') {
      return <RecordCard key={item.id || index} title={item.voucherNo || item.name || item.id || 'Account record'} subtitle={`${item.type || item.group || ''} · ${shortDate(item.date || item.createdAt)}`} detail={`${item.narration || item.ledgerName || ''}${item.amount ? ` · ${money(item.amount)}` : ''}`} />;
    }
    if (screen === 'staff') {
      return (
        <View key={item.id || index} style={styles.record}>
          <View style={styles.recordCopy}>
            <Text style={styles.recordTitle}>{item.fullName || item.username || 'Staff member'}</Text>
            <Text style={styles.recordSub}>{item.roleSlug || ''} · {item.employeeCode || item.id || ''}</Text>
          </View>
          {canAccess('staff', 'edit') ? <TouchableOpacity style={item.isLocked ? styles.smallPrimary : styles.smallDanger} onPress={() => toggleStaffLock(item)}><Text style={item.isLocked ? styles.smallPrimaryText : styles.smallDangerText}>{item.isLocked ? 'Unlock' : 'Lock'}</Text></TouchableOpacity> : null}
        </View>
      );
    }
    if (screen === 'masters') {
      return <RecordCard key={item.id || index} title={item.name || item.fullName || item.code || item.id || 'Master record'} subtitle={`${item.code || item.type || ''} · ${item.status || ''}`} detail={`${item.city || item.address || item.phone || ''}`} />;
    }
    return <RecordCard key={item.id || index} title={item.loanNo || item.name || item.id || 'Record'} subtitle={`${item.loanType || item.type || item.status || ''} · ${shortDate(item.createdAt || item.date)}`} detail={`${customersById.get(item.customerId)?.fullName || item.customerName || item.vehicle?.regNo || item.mortgage?.pattaNo || ''}${item.emiAmount ? ` · EMI ${money(item.emiAmount)}` : ''}`} />;
  }

  function renderHome() {
    const quickModules = ['customers', 'loans', 'billing', 'pending']
      .filter((id) => canAccess(MODULES.find((module) => module.id === id)?.permission, 'view'));
    const cards = isAdmin
      ? [
          ['Active loans', dashboard.activeTotalCount ?? 0, '#2563EB'],
          ["Today's collection", money(dashboard.todayCollectionTotal), '#059669'],
          ['Pending dues', money(dashboard.pendingDuesAmount), '#D97706'],
          ['Seized vehicles', dashboard.seizedCount ?? 0, '#7C3AED'],
        ]
      : [
          ["Today's collection", money(dashboard.todayCollectionTotal), '#059669'],
          ['Pending dues', money(dashboard.pendingDuesAmount), '#D97706'],
          ['Due accounts', dueLoans.length, '#2563EB'],
          ['Keys pending', dashboard.keyPendingCount ?? 0, '#7C3AED'],
        ];
    return (
      <>
        <View style={styles.welcome}>
          <Text style={styles.welcomeEyebrow}>360AUTO FINANCE</Text>
          <Text style={styles.welcomeTitle}>Good day, {user.fullName?.split(' ')[0] || 'there'}</Text>
          <Text style={styles.welcomeSubtitle}>{state?.branches?.find((branch) => branch.id === state?.activeBranchId)?.name || user.activeBranchName || 'Your CRM overview'}</Text>
        </View>
        <View style={styles.kpiGrid}>
          {cards.map(([label, value, color]) => (
            <View key={label} style={styles.kpiCard}>
              <View style={[styles.kpiMark, { backgroundColor: color }]} />
              <Text style={styles.kpiLabel}>{label}</Text>
              <Text numberOfLines={1} adjustsFontSizeToFit style={styles.kpiValue}>{value}</Text>
            </View>
          ))}
        </View>
        <View style={styles.sectionHeader}>
          <Text style={styles.sectionTitle}>{isAdmin ? 'Quick access' : 'Today’s route'}</Text>
          <TouchableOpacity onPress={refresh}><Text style={styles.link}>Refresh</Text></TouchableOpacity>
        </View>
        <View style={styles.actionGrid}>
          {quickModules.map((id) => {
            const module = MODULES.find((entry) => entry.id === id);
            return <TouchableOpacity key={id} style={styles.actionTile} onPress={() => { setScreen(id); setSearch(''); }}><Text style={styles.actionTitle}>{module.title}</Text><Text style={styles.actionSub}>{module.subtitle}</Text></TouchableOpacity>;
          })}
        </View>
        <View style={styles.sectionHeader}><Text style={styles.sectionTitle}>{isAdmin ? 'Recent accounts' : 'Accounts to visit'}</Text><TouchableOpacity onPress={() => setScreen('loans')}><Text style={styles.link}>View all</Text></TouchableOpacity></View>
        {dueLoans.slice(0, 6).map(renderLoanRow)}
        {!dueLoans.length ? <Text style={styles.empty}>No due accounts to show.</Text> : null}
      </>
    );
  }

  function renderMore() {
    return (
      <View style={styles.moreGrid}>
        {visibleModules.map((module) => (
          <TouchableOpacity key={module.id} style={styles.moreTile} onPress={() => { setScreen(module.id); setSubScreen(null); setSearch(''); }}>
            <Text style={styles.moreTitle}>{module.title}</Text>
            <Text style={styles.moreSubtitle}>{module.subtitle}</Text>
          </TouchableOpacity>
        ))}
        <TouchableOpacity style={styles.moreTile} onPress={onLogout}><Text style={styles.signOutTitle}>Sign out</Text><Text style={styles.moreSubtitle}>End this session securely</Text></TouchableOpacity>
      </View>
    );
  }

  const title = screen === 'home' ? 'Overview' : screen === 'more' ? 'More' : currentTitle;
  const onBack = () => {
    if (subScreen) setSubScreen(null);
    else if (screen !== 'home') setScreen('home');
  };
  const tabItems = [
    ['home', 'Home', 'view-dashboard-outline'],
    ...(canAccess('customer', 'view') ? [['customers', 'Customers', 'account-group-outline']] : []),
    ...(canAccess('loans', 'view') ? [['loans', isAdmin ? 'Loans' : 'Route', 'car-outline']] : []),
    ['more', 'More', 'dots-grid'],
  ];

  return (
    <View style={styles.root}>
      <View style={styles.topBar}>
        {screen !== 'home' ? <TouchableOpacity accessibilityRole="button" accessibilityLabel="Go back" style={styles.backButton} onPress={onBack}><MaterialCommunityIcons name="arrow-left" size={22} color="#1E293B" /></TouchableOpacity> : <View style={styles.brandMark}><Text style={styles.brandGlyph}>360</Text></View>}
        <View style={styles.topCopy}><Text numberOfLines={1} style={styles.brandTitle}>360Auto CRM</Text><Text numberOfLines={1} style={styles.brandSubtitle}>{title}</Text></View>
        {state?.allowedBranches?.length > 1 ? (
          <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.branchStrip}>
            {state.allowedBranches.map((branch) => (
              <TouchableOpacity key={branch.id} onPress={() => switchBranch(branch.id)} style={[styles.branchChip, state.activeBranchId === branch.id && styles.branchChipActive]}>
                <Text style={[styles.branchText, state.activeBranchId === branch.id && styles.branchTextActive]}>{branch.code}</Text>
              </TouchableOpacity>
            ))}
          </ScrollView>
        ) : null}
        {state?.allowedBookTypes?.length > 1 ? (
          <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.bookStrip}>
            {state.allowedBookTypes.map((bookType) => (
              <TouchableOpacity key={bookType} onPress={() => switchBook(bookType)} style={[styles.branchChip, styles.bookChip, state.bookType === bookType && styles.branchChipActive]}>
                <Text style={[styles.branchText, state.bookType === bookType && styles.branchTextActive]}>{bookType === 'accounted' ? 'ACC' : 'UNACC'}</Text>
              </TouchableOpacity>
            ))}
          </ScrollView>
        ) : null}
        <TouchableOpacity accessibilityRole="button" accessibilityLabel="Open CRM navigation menu" style={styles.menuButton} onPress={() => setMenuOpen(true)}>
          <MaterialCommunityIcons name="menu" size={23} color="#1E293B" />
        </TouchableOpacity>
      </View>

      <ScrollView
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={styles.content}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={refresh} tintColor="#2563EB" />}
      >
        {!state ? (
          <View style={styles.emptyState}>
            <Text style={styles.emptyTitle}>{loadError ? 'CRM connection failed' : 'Loading your CRM'}</Text>
            <Text style={styles.empty}>{loadError || 'Getting your branch data and permissions…'}</Text>
            <TouchableOpacity style={styles.smallPrimary} onPress={refresh}><Text style={styles.smallPrimaryText}>Try again</Text></TouchableOpacity>
          </View>
        ) : screen === 'home' ? renderHome() : screen === 'more' ? renderMore() : activeModule?.children && !subScreen ? (
          <View style={styles.moreGrid}>{activeModule.children.map((child) => <TouchableOpacity key={child.id} style={styles.moreTile} onPress={() => { setSubScreen(child.id); setSearch(''); }}><Text style={styles.moreTitle}>{child.title}</Text><Text style={styles.moreSubtitle}>{activeModule.title} · CRM records and actions</Text></TouchableOpacity>)}</View>
        ) : screen === 'reports' ? (
          <View style={styles.reportStack}>
            {[['Total loan amount', money(dashboard.totalLoanAmount)], ['Principal balance', money(dashboard.principalBalance)], ['Interest receivable', money(dashboard.interestReceivable)], ['Today’s collections', money(dashboard.todayCollectionTotal)], ['Cash in hand', money(dashboard.cashInHand)], ['Bank balance', money(dashboard.bankBalance)]].map(([label, value]) => <RecordCard key={label} title={label} detail={value} />)}
            {activeChild ? matchingRows.slice(0, 30).map(renderGenericRow) : null}
          </View>
        ) : screen === 'settings' ? (
          <View style={styles.reportStack}>
            <RecordCard title={state?.company?.name || 'Company'} subtitle={state?.company?.phone || ''} detail={state?.company?.address || ''} />
            <RecordCard title="Active branch" subtitle={state?.activeBranchName || '—'} detail={state?.activeBranchId || ''} />
            <RecordCard title="Account" subtitle={user.email || user.username || ''} detail={user.roleSlug || ''} />
          </View>
        ) : (
          <>
            <View style={styles.moduleIntro}><TouchableOpacity onPress={() => setSubScreen(null)}><Text style={styles.link}>{activeChild ? `‹ ${activeModule?.title}` : ''}</Text></TouchableOpacity><Text style={styles.moduleTitle}>{currentTitle}</Text><Text style={styles.moduleSubtitle}>{activeModule?.subtitle}</Text></View>
            {['customers', 'loans', 'billing', 'pending', 'accounts', 'staff', 'masters'].includes(screen) ? (
              <TextInput style={styles.search} value={search} onChangeText={setSearch} placeholder={`Search ${activeModule?.title?.toLowerCase() || 'records'}`} placeholderTextColor="#94A3B8" />
            ) : null}
            {screen === 'customers' && canAccess('customer', 'create') ? (
              <TouchableOpacity style={styles.createButton} onPress={() => setCustomerModal(true)}><Text style={styles.createButtonText}>+ Add customer</Text></TouchableOpacity>
            ) : null}
            {screen === 'loans' && ['loan-vehicle', 'loan-mortgage'].includes(subScreen) && canAccess('loans', 'create') ? (
              <TouchableOpacity style={styles.createButton} onPress={() => { setLoanDraft({ ...loanDraft, customerId: '', loanType: subScreen === 'loan-mortgage' ? 'mortgage' : 'vehicle' }); setLoanModal(true); }}><Text style={styles.createButtonText}>+ New {subScreen === 'loan-mortgage' ? 'mortgage' : 'vehicle'} loan</Text></TouchableOpacity>
            ) : null}
            {screen === 'accounts' && canAccess('accounts', 'create') ? (
              <TouchableOpacity style={styles.createButton} onPress={() => setVoucherModal(true)}><Text style={styles.createButtonText}>+ New voucher</Text></TouchableOpacity>
            ) : null}
            {screen === 'loans' && ['loan-vehicle', 'loan-mortgage', null].includes(subScreen) ? matchingRows.map(renderLoanRow) : matchingRows.map(renderGenericRow)}
            {!matchingRows.length ? <Text style={styles.empty}>No records found in this section.</Text> : null}
          </>
        )}
      </ScrollView>

      <View style={styles.bottomBar}>
        {tabItems.map(([id, label, icon]) => (
          <TouchableOpacity key={id} accessibilityRole="button" accessibilityState={{ selected: screen === id }} onPress={() => { setScreen(id); setSubScreen(null); setSelectedLoan(null); setSearch(''); }} style={styles.tab}>
            <MaterialCommunityIcons name={icon} size={21} color={screen === id ? '#1D4ED8' : '#64748B'} />
            <Text style={[styles.tabText, screen === id && styles.tabTextActive]}>{label}</Text>
          </TouchableOpacity>
        ))}
      </View>

      <Modal visible={customerModal} transparent animationType="slide" onRequestClose={() => setCustomerModal(false)}>
        <View style={styles.modalShade}>
          <View style={styles.modalCard}>
            <View style={styles.modalHeading}>
              <View><Text style={styles.modalTitle}>New customer</Text><Text style={styles.modalSubtitle}>Saved to the active branch</Text></View>
              <TouchableOpacity onPress={() => setCustomerModal(false)}><Text style={styles.modalClose}>Close</Text></TouchableOpacity>
            </View>
            <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={styles.formFields}>
              <FormField label="Full name *" value={customerDraft.fullName} onChangeText={(value) => setCustomerDraft({ ...customerDraft, fullName: value })} placeholder="Customer name" />
              <FormField label="Mobile number *" value={customerDraft.phone} onChangeText={(value) => setCustomerDraft({ ...customerDraft, phone: value })} keyboardType="phone-pad" placeholder="10 digit mobile" />
              <FormField label="City" value={customerDraft.city} onChangeText={(value) => setCustomerDraft({ ...customerDraft, city: value })} placeholder="City" />
              <FormField label="Address" value={customerDraft.address} onChangeText={(value) => setCustomerDraft({ ...customerDraft, address: value })} placeholder="Street and area" multiline />
              <FormField label="Occupation" value={customerDraft.occupation} onChangeText={(value) => setCustomerDraft({ ...customerDraft, occupation: value })} placeholder="Occupation" />
              <FormField label="Monthly income" value={customerDraft.monthlyIncome} onChangeText={(value) => setCustomerDraft({ ...customerDraft, monthlyIncome: value })} keyboardType="numeric" placeholder="₹" />
            </ScrollView>
            <TouchableOpacity disabled={savingCustomer} style={[styles.saveButton, savingCustomer && styles.disabledButton]} onPress={createCustomer}>
              <Text style={styles.saveButtonText}>{savingCustomer ? 'Saving…' : 'Save customer'}</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>
      <Modal visible={loanModal} transparent animationType="slide" onRequestClose={() => setLoanModal(false)}>
        <View style={styles.modalShade}>
          <View style={styles.modalCard}>
            <View style={styles.modalHeading}>
              <View><Text style={styles.modalTitle}>New loan</Text><Text style={styles.modalSubtitle}>The backend calculates the repayment schedule</Text></View>
              <TouchableOpacity onPress={() => setLoanModal(false)}><Text style={styles.modalClose}>Close</Text></TouchableOpacity>
            </View>
            <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={styles.formFields}>
              <Text style={styles.formLabel}>Loan type</Text>
              <View style={styles.choiceRow}>
                {['vehicle', 'mortgage'].map((type) => <TouchableOpacity key={type} onPress={() => setLoanDraft({ ...loanDraft, loanType: type })} style={[styles.choiceButton, loanDraft.loanType === type && styles.choiceButtonActive]}><Text style={[styles.choiceText, loanDraft.loanType === type && styles.choiceTextActive]}>{type === 'vehicle' ? 'Vehicle' : 'Mortgage'}</Text></TouchableOpacity>)}
              </View>
              <Text style={styles.formLabel}>Customer *</Text>
              <View style={styles.customerChoices}>
                {(state?.customers || []).map((customer) => <TouchableOpacity key={customer.id} onPress={() => setLoanDraft({ ...loanDraft, customerId: customer.id })} style={[styles.customerChoice, loanDraft.customerId === customer.id && styles.customerChoiceActive]}><Text style={[styles.customerChoiceText, loanDraft.customerId === customer.id && styles.customerChoiceTextActive]}>{customer.fullName} · {customer.phone}</Text></TouchableOpacity>)}
              </View>
              <FormField label="Principal amount *" value={loanDraft.principalAmount} onChangeText={(value) => setLoanDraft({ ...loanDraft, principalAmount: value })} keyboardType="numeric" placeholder="₹" />
              <View style={styles.formPair}>
                <FormField label="Annual interest %" value={loanDraft.annualInterestRate} onChangeText={(value) => setLoanDraft({ ...loanDraft, annualInterestRate: value })} keyboardType="decimal-pad" />
                <FormField label="Tenure (months)" value={loanDraft.tenure} onChangeText={(value) => setLoanDraft({ ...loanDraft, tenure: value })} keyboardType="numeric" />
              </View>
              <View style={styles.formPair}>
                <FormField label="Processing fee" value={loanDraft.processingFee} onChangeText={(value) => setLoanDraft({ ...loanDraft, processingFee: value })} keyboardType="numeric" />
                <FormField label="Document fee" value={loanDraft.docFee} onChangeText={(value) => setLoanDraft({ ...loanDraft, docFee: value })} keyboardType="numeric" />
              </View>
              {loanDraft.loanType === 'vehicle' ? <><Text style={styles.formLabel}>Vehicle condition</Text><View style={styles.choiceRow}>{['NEW', 'USED'].map((condition) => <TouchableOpacity key={condition} onPress={() => setLoanDraft({ ...loanDraft, vehicleCondition: condition })} style={[styles.choiceButton, loanDraft.vehicleCondition === condition && styles.choiceButtonActive]}><Text style={[styles.choiceText, loanDraft.vehicleCondition === condition && styles.choiceTextActive]}>{condition}</Text></TouchableOpacity>)}</View><FormField label="Vehicle brand" value={loanDraft.brand} onChangeText={(value) => setLoanDraft({ ...loanDraft, brand: value })} placeholder="e.g. Honda" /><FormField label="Vehicle model" value={loanDraft.model} onChangeText={(value) => setLoanDraft({ ...loanDraft, model: value })} placeholder="e.g. Activa" /><FormField label="Registration number" value={loanDraft.regNo} onChangeText={(value) => setLoanDraft({ ...loanDraft, regNo: value.toUpperCase() })} placeholder="TN-00-AA-0000" autoCapitalize="characters" /></> : <><FormField label="Patta number" value={loanDraft.pattaNo} onChangeText={(value) => setLoanDraft({ ...loanDraft, pattaNo: value })} /><FormField label="Property market value" value={loanDraft.marketValue} onChangeText={(value) => setLoanDraft({ ...loanDraft, marketValue: value })} keyboardType="numeric" /></>}
              <Text style={styles.formLabel}>Disbursement mode</Text>
              <View style={styles.choiceRow}>{['bank', 'cash', 'split'].map((mode) => <TouchableOpacity key={mode} onPress={() => setLoanDraft({ ...loanDraft, disbursementMode: mode })} style={[styles.choiceButton, loanDraft.disbursementMode === mode && styles.choiceButtonActive]}><Text style={[styles.choiceText, loanDraft.disbursementMode === mode && styles.choiceTextActive]}>{mode.toUpperCase()}</Text></TouchableOpacity>)}</View>
              {loanDraft.disbursementMode === 'split' ? <View style={styles.formPair}><FormField label="Cash amount" value={loanDraft.disbursedCashAmount} onChangeText={(value) => setLoanDraft({ ...loanDraft, disbursedCashAmount: value })} keyboardType="numeric" /><FormField label="Bank amount" value={loanDraft.disbursedBankAmount} onChangeText={(value) => setLoanDraft({ ...loanDraft, disbursedBankAmount: value })} keyboardType="numeric" /></View> : null}
            </ScrollView>
            <TouchableOpacity disabled={savingLoan} style={[styles.saveButton, savingLoan && styles.disabledButton]} onPress={createLoan}><Text style={styles.saveButtonText}>{savingLoan ? 'Saving…' : 'Create loan'}</Text></TouchableOpacity>
          </View>
        </View>
      </Modal>
      <Modal visible={voucherModal} transparent animationType="slide" onRequestClose={() => setVoucherModal(false)}>
        <View style={styles.modalShade}>
          <View style={styles.modalCard}>
            <View style={styles.modalHeading}><View><Text style={styles.modalTitle}>New voucher</Text><Text style={styles.modalSubtitle}>Post an income or expense entry</Text></View><TouchableOpacity onPress={() => setVoucherModal(false)}><Text style={styles.modalClose}>Close</Text></TouchableOpacity></View>
            <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={styles.formFields}>
              <Text style={styles.formLabel}>Voucher type</Text>
              <View style={styles.choiceRow}>{['expense', 'income'].map((type) => <TouchableOpacity key={type} onPress={() => setVoucherDraft({ ...voucherDraft, type, ledgerName: '' })} style={[styles.choiceButton, voucherDraft.type === type && styles.choiceButtonActive]}><Text style={[styles.choiceText, voucherDraft.type === type && styles.choiceTextActive]}>{type}</Text></TouchableOpacity>)}</View>
              <Text style={styles.formLabel}>Ledger *</Text>
              <View style={styles.customerChoices}>{(state?.ledgers || []).filter((ledger) => ledger.group === (voucherDraft.type === 'income' ? 'Income' : 'Expense')).map((ledger) => <TouchableOpacity key={ledger.id} onPress={() => setVoucherDraft({ ...voucherDraft, ledgerName: ledger.name })} style={[styles.customerChoice, voucherDraft.ledgerName === ledger.name && styles.customerChoiceActive]}><Text style={[styles.customerChoiceText, voucherDraft.ledgerName === ledger.name && styles.customerChoiceTextActive]}>{ledger.name}</Text></TouchableOpacity>)}</View>
              <FormField label="Amount *" value={voucherDraft.amount} onChangeText={(value) => setVoucherDraft({ ...voucherDraft, amount: value })} keyboardType="numeric" placeholder="₹" />
              <Text style={styles.formLabel}>Payment mode</Text>
              <View style={styles.choiceRow}>{['cash', 'bank'].map((mode) => <TouchableOpacity key={mode} onPress={() => setVoucherDraft({ ...voucherDraft, paymentMode: mode })} style={[styles.choiceButton, voucherDraft.paymentMode === mode && styles.choiceButtonActive]}><Text style={[styles.choiceText, voucherDraft.paymentMode === mode && styles.choiceTextActive]}>{mode}</Text></TouchableOpacity>)}</View>
              <FormField label="Narration" value={voucherDraft.narration} onChangeText={(value) => setVoucherDraft({ ...voucherDraft, narration: value })} placeholder="Reason for this entry" multiline />
            </ScrollView>
            <TouchableOpacity disabled={savingVoucher} style={[styles.saveButton, savingVoucher && styles.disabledButton]} onPress={createVoucher}><Text style={styles.saveButtonText}>{savingVoucher ? 'Posting…' : 'Post voucher'}</Text></TouchableOpacity>
          </View>
        </View>
      </Modal>
      <Modal visible={menuOpen} transparent animationType="fade" onRequestClose={() => setMenuOpen(false)}>
        <View style={styles.drawerRoot}>
          <TouchableOpacity accessibilityLabel="Close navigation menu" style={styles.drawerScrim} activeOpacity={1} onPress={() => setMenuOpen(false)} />
          <View style={styles.drawer}>
            <View style={styles.drawerHeader}>
              <View style={styles.brandMark}><Text style={styles.brandGlyph}>360</Text></View>
              <View style={styles.drawerIdentity}><Text style={styles.drawerName}>{user.fullName || '360Auto user'}</Text><Text style={styles.drawerRole}>{String(user.roleSlug || '').replaceAll('_', ' ')}</Text></View>
              <TouchableOpacity onPress={() => setMenuOpen(false)} style={styles.drawerClose}><Text style={styles.drawerCloseText}>×</Text></TouchableOpacity>
            </View>
            <ScrollView contentContainerStyle={styles.drawerItems}>
              <TouchableOpacity style={[styles.drawerItem, screen === 'home' && styles.drawerItemActive]} onPress={() => { setScreen('home'); setSubScreen(null); setMenuOpen(false); }}><Text style={[styles.drawerItemText, screen === 'home' && styles.drawerItemTextActive]}>Dashboard</Text></TouchableOpacity>
              {visibleModules.map((module) => (
                <View key={module.id} style={styles.drawerGroup}>
                  <TouchableOpacity style={[styles.drawerItem, screen === module.id && styles.drawerItemActive]} onPress={() => { setScreen(module.id); setSubScreen(null); setSearch(''); setMenuOpen(false); }}>
                    <Text style={[styles.drawerItemText, screen === module.id && styles.drawerItemTextActive]}>{module.title}</Text>
                    {module.children?.length ? <Text style={styles.drawerChevron}>›</Text> : null}
                  </TouchableOpacity>
                  {module.children?.map((child) => (
                    <TouchableOpacity key={child.id} style={styles.drawerSubItem} onPress={() => { setScreen(module.id); setSubScreen(child.id); setSearch(''); setMenuOpen(false); }}>
                      <Text style={[styles.drawerSubText, subScreen === child.id && styles.drawerItemTextActive]}>{child.title}</Text>
                    </TouchableOpacity>
                  ))}
                </View>
              ))}
            </ScrollView>
            <TouchableOpacity style={styles.drawerSignOut} onPress={() => { setMenuOpen(false); onLogout(); }}><Text style={styles.drawerSignOutText}>Sign out</Text></TouchableOpacity>
          </View>
        </View>
      </Modal>
    </View>
  );
}

function RecordCard({ title, subtitle, detail }) {
  return (
    <View style={styles.recordCard}>
      <Text style={styles.recordTitle}>{title}</Text>
      {subtitle ? <Text style={styles.recordSub}>{subtitle}</Text> : null}
      {detail ? <Text style={styles.recordDetail}>{detail}</Text> : null}
    </View>
  );
}

function FormField({ label, value, onChangeText, ...inputProps }) {
  return (
    <View style={styles.formField}>
      <Text style={styles.formLabel}>{label}</Text>
      <TextInput value={value} onChangeText={onChangeText} placeholderTextColor="#94A3B8" style={[styles.formInput, inputProps.multiline && styles.multilineInput]} {...inputProps} />
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: '#F4F7FB' },
  topBar: { minHeight: 68, backgroundColor: '#FFFFFF', paddingHorizontal: 13, paddingVertical: 10, flexDirection: 'row', alignItems: 'center', borderBottomWidth: 1, borderBottomColor: '#E2E8F0', gap: 8 },
  brandMark: { width: 42, height: 42, borderRadius: 14, backgroundColor: '#0878E8', alignItems: 'center', justifyContent: 'center' },
  brandGlyph: { color: '#FFFFFF', fontSize: 12, fontWeight: '900' },
  topCopy: { flex: 1, minWidth: 90 },
  backButton: { width: 38, height: 38, alignItems: 'center', justifyContent: 'center', borderRadius: 11, backgroundColor: '#F1F5F9' },
  brandTitle: { color: '#0F172A', fontWeight: '800', fontSize: 15 },
  brandSubtitle: { color: '#64748B', fontSize: 11, marginTop: 2 },
  branchStrip: { flexGrow: 0, maxWidth: 80 },
  bookStrip: { flexGrow: 0, maxWidth: 58 },
  bookChip: { marginLeft: 0 },
  menuButton: { width: 40, height: 40, borderWidth: 1, borderColor: '#E2E8F0', backgroundColor: '#FFFFFF', borderRadius: 11, alignItems: 'center', justifyContent: 'center', flexShrink: 0 },
  branchChip: { borderWidth: 1, borderColor: '#DBEAFE', borderRadius: 9, paddingHorizontal: 9, paddingVertical: 7, marginLeft: 4, backgroundColor: '#EFF6FF' },
  branchChipActive: { backgroundColor: '#2563EB', borderColor: '#2563EB' },
  branchText: { color: '#1D4ED8', fontSize: 10, fontWeight: '700' },
  branchTextActive: { color: '#FFFFFF' },
  content: { padding: 16, paddingBottom: 26, gap: 12 },
  welcome: { backgroundColor: '#0B3B83', borderRadius: 20, padding: 18, marginBottom: 2 },
  welcomeEyebrow: { color: '#BFDBFE', fontSize: 10, fontWeight: '800', letterSpacing: 1.1 },
  welcomeTitle: { color: '#FFFFFF', fontSize: 21, fontWeight: '800', marginTop: 7 },
  welcomeSubtitle: { color: '#DBEAFE', fontSize: 12, marginTop: 4 },
  kpiGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  kpiCard: { width: '48%', minHeight: 108, flexGrow: 1, backgroundColor: '#FFFFFF', borderRadius: 16, borderWidth: 1, borderColor: '#E2E8F0', padding: 13, justifyContent: 'center' },
  kpiMark: { width: 24, height: 4, borderRadius: 99, marginBottom: 10 },
  kpiLabel: { color: '#64748B', fontSize: 11, fontWeight: '600' },
  kpiValue: { color: '#0F172A', fontSize: 21, fontWeight: '800', marginTop: 4 },
  sectionHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 7 },
  sectionTitle: { color: '#0F172A', fontWeight: '800', fontSize: 15 },
  link: { color: '#2563EB', fontSize: 12, fontWeight: '700' },
  actionGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 9 },
  actionTile: { width: '48%', flexGrow: 1, backgroundColor: '#FFFFFF', borderColor: '#DBEAFE', borderWidth: 1, borderRadius: 14, padding: 12 },
  actionTitle: { color: '#1D4ED8', fontSize: 13, fontWeight: '800' },
  actionSub: { color: '#64748B', fontSize: 10, lineHeight: 15, marginTop: 4 },
  record: { flexDirection: 'row', alignItems: 'center', gap: 10, backgroundColor: '#FFFFFF', borderWidth: 1, borderColor: '#E2E8F0', borderRadius: 14, padding: 12 },
  recordCopy: { flex: 1, minWidth: 0 },
  recordTitle: { color: '#0F172A', fontSize: 13, fontWeight: '800' },
  recordSub: { color: '#64748B', fontSize: 11, marginTop: 3 },
  recordDetail: { color: '#334155', fontSize: 12, fontWeight: '600', marginTop: 5 },
  recordCard: { backgroundColor: '#FFFFFF', borderWidth: 1, borderColor: '#E2E8F0', borderRadius: 14, padding: 14 },
  smallPrimary: { paddingHorizontal: 12, paddingVertical: 8, borderRadius: 9, backgroundColor: '#2563EB' },
  smallPrimaryText: { color: '#FFFFFF', fontSize: 11, fontWeight: '800' },
  smallDanger: { paddingHorizontal: 12, paddingVertical: 8, borderRadius: 9, backgroundColor: '#FEF2F2', borderWidth: 1, borderColor: '#FECACA' },
  smallDangerText: { color: '#B91C1C', fontSize: 11, fontWeight: '800' },
  statusText: { color: '#64748B', fontSize: 10, fontWeight: '700', textTransform: 'capitalize' },
  moduleIntro: { marginBottom: 3 },
  moduleTitle: { color: '#0F172A', fontSize: 20, fontWeight: '800' },
  moduleSubtitle: { color: '#64748B', fontSize: 12, marginTop: 4 },
  search: { height: 44, borderWidth: 1, borderColor: '#CBD5E1', backgroundColor: '#FFFFFF', borderRadius: 12, paddingHorizontal: 13, color: '#0F172A', fontSize: 13, marginBottom: 2 },
  empty: { color: '#64748B', textAlign: 'center', paddingVertical: 28, fontSize: 13 },
  emptyState: { minHeight: 260, justifyContent: 'center', alignItems: 'center', paddingHorizontal: 12 },
  emptyTitle: { color: '#0F172A', fontSize: 17, fontWeight: '800' },
  reportStack: { gap: 9 },
  moreGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  moreTile: { width: '48%', flexGrow: 1, minHeight: 92, backgroundColor: '#FFFFFF', borderRadius: 14, borderWidth: 1, borderColor: '#E2E8F0', padding: 13, justifyContent: 'center' },
  moreTitle: { color: '#0F172A', fontSize: 13, fontWeight: '800' },
  moreSubtitle: { color: '#64748B', fontSize: 10, lineHeight: 15, marginTop: 4 },
  signOutTitle: { color: '#B91C1C', fontSize: 13, fontWeight: '800' },
  createButton: { backgroundColor: '#2563EB', borderRadius: 12, alignItems: 'center', paddingVertical: 12, marginBottom: 2 },
  createButtonText: { color: '#FFFFFF', fontWeight: '800', fontSize: 13 },
  modalShade: { flex: 1, backgroundColor: 'rgba(15,23,42,0.42)', justifyContent: 'flex-end' },
  modalCard: { maxHeight: '92%', backgroundColor: '#F4F7FB', borderTopLeftRadius: 22, borderTopRightRadius: 22, padding: 16 },
  modalHeading: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 10 },
  modalTitle: { color: '#0F172A', fontSize: 18, fontWeight: '800' },
  modalSubtitle: { color: '#64748B', fontSize: 11, marginTop: 3 },
  modalClose: { color: '#2563EB', fontWeight: '700', padding: 8 },
  formFields: { gap: 10, paddingBottom: 10 },
  formPair: { flexDirection: 'row', gap: 9 },
  choiceRow: { flexDirection: 'row', gap: 8 },
  choiceButton: { flex: 1, borderWidth: 1, borderColor: '#CBD5E1', backgroundColor: '#FFFFFF', borderRadius: 10, alignItems: 'center', paddingVertical: 10 },
  choiceButtonActive: { backgroundColor: '#EFF6FF', borderColor: '#2563EB' },
  choiceText: { color: '#475569', fontSize: 11, fontWeight: '700', textTransform: 'capitalize' },
  choiceTextActive: { color: '#1D4ED8' },
  customerChoices: { maxHeight: 150, gap: 6 },
  customerChoice: { borderWidth: 1, borderColor: '#E2E8F0', borderRadius: 9, backgroundColor: '#FFFFFF', paddingHorizontal: 10, paddingVertical: 9 },
  customerChoiceActive: { borderColor: '#2563EB', backgroundColor: '#EFF6FF' },
  customerChoiceText: { color: '#475569', fontSize: 11, fontWeight: '600' },
  customerChoiceTextActive: { color: '#1D4ED8' },
  formField: { gap: 5 },
  formLabel: { color: '#334155', fontSize: 11, fontWeight: '700' },
  formInput: { minHeight: 44, backgroundColor: '#FFFFFF', borderWidth: 1, borderColor: '#CBD5E1', borderRadius: 11, paddingHorizontal: 12, paddingVertical: 10, color: '#0F172A', fontSize: 13 },
  multilineInput: { minHeight: 72, textAlignVertical: 'top' },
  saveButton: { backgroundColor: '#2563EB', borderRadius: 12, paddingVertical: 14, alignItems: 'center', marginTop: 8 },
  disabledButton: { opacity: 0.6 },
  saveButtonText: { color: '#FFFFFF', fontWeight: '800', fontSize: 14 },
  drawerRoot: { flex: 1, flexDirection: 'row', justifyContent: 'flex-end', backgroundColor: 'rgba(15,23,42,0.28)' },
  drawerScrim: { ...StyleSheet.absoluteFillObject },
  drawer: { width: '82%', maxWidth: 360, height: '100%', backgroundColor: '#FFFFFF', paddingTop: 12, paddingHorizontal: 13, paddingBottom: 14, borderLeftWidth: 1, borderLeftColor: '#E2E8F0', elevation: 12 },
  drawerHeader: { flexDirection: 'row', alignItems: 'center', gap: 9, paddingBottom: 13, borderBottomWidth: 1, borderBottomColor: '#E2E8F0' },
  drawerIdentity: { flex: 1, minWidth: 0 },
  drawerName: { color: '#0F172A', fontSize: 13, fontWeight: '800' },
  drawerRole: { color: '#64748B', fontSize: 10, textTransform: 'capitalize', marginTop: 3 },
  drawerClose: { width: 34, height: 34, alignItems: 'center', justifyContent: 'center', borderRadius: 9, backgroundColor: '#F1F5F9' },
  drawerCloseText: { color: '#475569', fontSize: 22, lineHeight: 24 },
  drawerItems: { paddingVertical: 9, paddingBottom: 18 },
  drawerGroup: { marginBottom: 3 },
  drawerItem: { minHeight: 42, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', borderRadius: 10, paddingHorizontal: 11 },
  drawerItemActive: { backgroundColor: '#EFF6FF' },
  drawerItemText: { color: '#334155', fontSize: 13, fontWeight: '700' },
  drawerItemTextActive: { color: '#1D4ED8' },
  drawerChevron: { color: '#94A3B8', fontSize: 22 },
  drawerSubItem: { minHeight: 34, justifyContent: 'center', paddingLeft: 22, paddingRight: 8 },
  drawerSubText: { color: '#64748B', fontSize: 11, fontWeight: '600' },
  drawerSignOut: { borderTopWidth: 1, borderTopColor: '#E2E8F0', paddingHorizontal: 12, paddingTop: 13 },
  drawerSignOutText: { color: '#B91C1C', fontSize: 13, fontWeight: '800' },
  bottomBar: { flexDirection: 'row', minHeight: 62, paddingBottom: 3, backgroundColor: '#FFFFFF', borderTopWidth: 1, borderTopColor: '#E2E8F0' },
  tab: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 4, paddingVertical: 7 },
  tabText: { color: '#64748B', fontSize: 10, fontWeight: '600' },
  tabTextActive: { color: '#1D4ED8', fontWeight: '800' },
});

import React, { useEffect, useMemo, useState } from 'react';
import CompanyPrintBranding from '../components/CompanyPrintBranding.jsx';
import {
  Plus,
  Eye,
  Pencil,
  FileText,
  ReceiptIndianRupee,
  ShieldAlert,
  Trash2,
  Printer,
  CheckCircle2,
  Search,
  Download,
  FileSpreadsheet,
  Upload,
  CarFront,
  Wallet,
  UserCheck,
  TrendingUp,
} from 'lucide-react';
import {
  KpiCard,
  PageHeader,
  SectionCard,
  Field,
  inputCls,
  primaryBtnCls,
  secondaryBtnCls,
  successBtnCls,
  dangerBtnCls,
  statusTextClass,
  formatLabel,
} from '../components/ui/Primitives.jsx';
import {
  Modal,
  ConfirmModal,
  ActionMenu,
  ImageUploadBox,
  SignaturePad,
} from '../components/ui/DataWidgets.jsx';
import { api, downloadCsv } from '../services/api.js';
import { downloadXlsx } from '../services/loanImport.js';
import useDateRangeRecords from '../hooks/useDateRangeRecords.js';
import DateRangeFilter from '../components/DateRangeFilter.jsx';
import LoanImportModal from '../components/LoanImportModal.jsx';
import { applyEmiOverrides } from '../../shared/emiSchedule.js';
import LanguageTextField from '../components/ui/LanguageTextField.jsx';
import { getVehicleCondition, normalizeSearchText } from '../utils/vehicleCondition.js';
import LocationFields from '../components/LocationFields.jsx';
import {
  formatAadhaar,
  formatVehicleRegistration,
  normalizeIndianMobile,
  normalizePan,
  validateAadhaar,
  validateIndianMobile,
  validatePan,
  validateVehicleRegistration,
} from '../../shared/indianValidation.js';
import {
  calculateLoanSchedule,
  calculateInsuranceMargin,
  calculateSeizureMargin,
  calculateAuctionSettlement,
  annualToMonthlyRate,
  validateSplitAmounts,
  formatINR,
  formatINRExact,
  roundMoney,
} from '../utils/financeEngine.js';
import {
  VEHICLE_TYPES,
  getPresetBrands,
  getPresetModels,
  getPresetVariants,
} from '../utils/vehiclePresets.js';

function emptyForm(loanType, data) {
  return {
    loanType,
    customerMode: 'existing',
    customerId: data.customers[0]?.id || '',
    newCustomer: { fullName: '', phone: '', city: 'Chennai', state: 'Tamil Nadu', district: 'Chennai', place: '', area: '', address: '', aadhaar: '', pan: '', dl: '', occupation: '' },
    branchId: data.branches?.[0]?.id || 'BR-1',
    locationId: data.locations?.[0]?.id || 'LOC-1',
    agentId: '',
    dealerId: '',
    assignedEmployeeId: '',
    // Vehicle fields
    vehicleCondition: 'NEW',
    vehicleType: '2W', brand: 'Honda', model: 'Activa 6G', variant: 'DLX', year: 2026,
    regNo: '', chassisNo: '', engineNo: '', rtoCode: 'TN-09', valuation: 105000,
    proformaInvoiceNo: '', exShowroomPrice: '', onRoadPrice: '', roadTaxRegAmount: '',
    downPayment: '', expectedDeliveryDate: '', previousOwner: '', rcNo: '', rcDate: '',
    mfgYear: '', odometerKm: '', marketValuation: '', ltvPct: '',
    hypothecationStatus: 'pending', nocStatus: 'pending', brokerPayout: '', sellerPayout: '',
    duplicateKeySubmitted: false, rcStatus: 'pending', hpStatus: 'pending',
    insuranceCompany: 'HDFC ERGO',
    insurancePolicyNo: '',
    insuranceStartDate: new Date().toISOString().slice(0, 10),
    insuranceExpiry: new Date(Date.now() + 365 * 86400000).toISOString().slice(0, 10),
    insuranceCollected: 0,
    insurancePaid: 0,
    fcExpiry: '',
    permitExpiry: '',
    // Mortgage fields
    propertyType: 'Residential House & Land', pattaNo: '', chittaNo: '', docNo: '', surveyNo: '', areaSqft: '1,800 sq.ft',
    marketValue: 3000000, guidelineValue: 2100000, docHandoverStatus: 'pending',
    repaymentType: 'emi',
    // Loan terms; vehicle down payment is recorded with its collateral details.
    principalAmount: loanType === 'mortgage' ? 1000000 : 85000,
    interestType: loanType === 'mortgage' ? 'reducing' : 'flat',
    interestTiming: 'post',
    preInterestAmount: '',
    emiOverrides: {},
    annualInterestRate: loanType === 'mortgage' ? 14.5 : 14,
    tenure: loanType === 'mortgage' ? 48 : 24,
    frequency: 'monthly',
    disbursementMode: 'bank',
    disbursedCashAmount: '',
    disbursedBankAmount: '',
    processingFee: loanType === 'mortgage' ? 15000 : 1500,
    docFee: loanType === 'mortgage' ? 5000 : 1200,
    penaltyType: 'percentage',
    penaltyRate: 2.0,
    commissionType: 'percentage',
    commissionRate: 1.5,
    commissionAmount: 0,
    commissionPaid: 0,
    coApplicant: { name: '', phone: '', relation: 'Spouse', aadhaarPan: '', address: '' },
    media: { customerPhoto: '', vehiclePhoto: '', rcBookPhoto: '', thumbScan: '', signature: '', insurancePolicyCopy: '' },
  };
}

function vehicleFormFields(vehicle = {}, condition) {
  return {
    vehicleCondition: condition || vehicle.vehicleCondition || vehicle.condition || 'NEW',
    year: vehicle.year ?? vehicle.mfgYear ?? '',
    proformaInvoiceNo: vehicle.proformaInvoiceNo || '',
    exShowroomPrice: vehicle.exShowroomPrice ?? '',
    onRoadPrice: vehicle.onRoadPrice ?? '',
    roadTaxRegAmount: vehicle.roadTaxRegAmount ?? '',
    downPayment: vehicle.downPayment ?? '',
    expectedDeliveryDate: vehicle.expectedDeliveryDate || '',
    previousOwner: vehicle.previousOwner || '',
    rcNo: vehicle.rcNo || '',
    rcDate: vehicle.rcDate || '',
    mfgYear: vehicle.mfgYear ?? '',
    odometerKm: vehicle.odometerKm ?? '',
    marketValuation: vehicle.marketValuation ?? '',
    ltvPct: vehicle.ltvPct ?? '',
    fcExpiry: vehicle.fcExpiry || '',
    permitExpiry: vehicle.permitExpiry || '',
    insuranceExpiry: vehicle.insuranceExpiry || '',
    hypothecationStatus: vehicle.hypothecationStatus || 'pending',
    nocStatus: vehicle.nocStatus || 'pending',
    brokerPayout: vehicle.brokerPayout ?? '',
    sellerPayout: vehicle.sellerPayout ?? '',
  };
}

function getLoanFinancials(loan) {
  const schedule = Array.isArray(loan.schedule) ? loan.schedule : [];
  const scheduledTotal = schedule.reduce((sum, installment) => sum + (Number(installment.emiAmount) || 0), 0);
  const hasPaidAllocation = schedule.some((installment) => (
    Number(installment.paidPrincipal) || Number(installment.paidInterest)
      || Number(installment.paidPenalty) || Number(installment.paidBounce)
  ));
  const paidTotal = hasPaidAllocation
    ? schedule.reduce((sum, installment) => sum
      + (Number(installment.paidPrincipal) || 0)
      + (Number(installment.paidInterest) || 0)
      + (Number(installment.paidPenalty) || 0)
      + (Number(installment.paidBounce) || 0), 0)
    : schedule.reduce((sum, installment) => (
      sum + (installment.status === 'paid' ? Number(installment.emiAmount) || 0 : 0)
    ), 0);
  return {
    totalDues: roundMoney(scheduledTotal || Number(loan.totalPayable) || Number(loan.principalAmount) || 0),
    paidDues: roundMoney(paidTotal),
    principal: roundMoney(loan.outstandingPrincipal ?? loan.principalAmount),
    interest: roundMoney(loan.outstandingInterest ?? loan.totalInterest),
    penalty: roundMoney((Number(loan.odPenaltyDue) || 0) + (Number(loan.bounceChargesDue) || 0)),
  };
}

function emptySeizeForm(data, preselectLoanId = '') {
  const defaultStaff = (data.users || []).find((u) => u.roleSlug === 'collection_staff') || data.users?.[0];
  return {
    loanId: preselectLoanId || data.loans.find((l) => l.loanType === 'vehicle' && ['active', 'overdue'].includes(l.status))?.id || '',
    seizedAt: new Date().toISOString().slice(0, 16),
    reason: 'Overdue default beyond final notice',
    yardLocation: 'Guindy Recovery Yard A',
    yardSlot: 'A-01',
    assignedStaffId: defaultStaff?.id || '',
    assignmentStatus: defaultStaff ? 'assigned' : 'unassigned',
    seizingAgent: defaultStaff?.fullName || 'Recovery Team',
    customerRecoveryCharge: 1500,
    staffBata: 800,
    towingCharges: 4500,
    legalCharges: 5000,
    yardRentPerDay: 150,
    conditionNotes: '',
    conditionPhotos: [],
    beforePhotos: [],
    afterPhotos: [],
  };
}

export default function LoanEntryViews({
  activeView,
  data,
  onRefresh,
  onToast,
  onRequireAuth,
  onOpenReceipt,
  onOpenCollectPayment,
  onOpenFullView,
  onOpenApplication,
  onNavigate,
  preselectedSeizeLoanId,
  onClearSeizePreselect,
  prefillLoan,
  onClearPrefill,
}) {
  const isMortgage = activeView === 'loan-mortgage';
  const isSeizing = activeView === 'loan-seizing';
  const loanType = isMortgage ? 'mortgage' : 'vehicle';

  const [listSearch, setListSearch] = useState('');
  const [conditionFilter, setConditionFilter] = useState('all');
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');
  const [importModalOpen, setImportModalOpen] = useState(false);
  const [modalOpen, setModalOpen] = useState(false);
  const [editingLoan, setEditingLoan] = useState(null);
  const [form, setForm] = useState(() => emptyForm(loanType, data));
  const [emiDrafts, setEmiDrafts] = useState({});
  const [custLookup, setCustLookup] = useState('');
  const [fieldErrors, setFieldErrors] = useState({});
  const [customVehicle, setCustomVehicle] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState(null);

  // Seizing state
  const [seizeSearch, setSeizeSearch] = useState('');
  const [seizeModalOpen, setSeizeModalOpen] = useState(Boolean(preselectedSeizeLoanId));
  const [editingSeizure, setEditingSeizure] = useState(null);
  const [seizeForm, setSeizeForm] = useState(() => emptySeizeForm(data, preselectedSeizeLoanId));
  const [viewSeizure, setViewSeizure] = useState(null);
  const [memoSeizure, setMemoSeizure] = useState(null);
  const [deleteSeizureTarget, setDeleteSeizureTarget] = useState(null);
  const [correctionTarget, setCorrectionTarget] = useState(null);
  const [correctionForm, setCorrectionForm] = useState({
    type: 'customerRecoveryCharge',
    amount: '',
    reason: '',
  });
  const [settleModal, setSettleModal] = useState(null);
  const [settleAmount, setSettleAmount] = useState('');
  const [auctionModalSz, setAuctionModalSz] = useState(null);
  const [auctionSaleAmt, setAuctionSaleAmt] = useState('');
  const loanQuery = useDateRangeRecords('/loans', fromDate, toDate, data);

  const branchCode = (id) => data.branches?.find((b) => b.id === id)?.code || id || '—';
  const custObj = (id) => data.customers.find((c) => c.id === id);

  const openCreateLoan = () => {
    setEditingLoan(null);
    setCustLookup('');
    setFieldErrors({});
    setForm(emptyForm(loanType, data));
    setModalOpen(true);
  };

  useEffect(() => {
    if (!prefillLoan || isSeizing) return;
    if (prefillLoan.loanType && prefillLoan.loanType !== loanType) return;
    setEditingLoan(null);
    setCustLookup('');
    setForm({
      ...emptyForm(loanType, data),
      ...prefillLoan,
      ...vehicleFormFields(prefillLoan.vehicle, prefillLoan.vehicleCondition),
      customerMode: 'existing',
      coApplicant: prefillLoan.coApplicant || { name: '', phone: '', relation: 'Spouse', aadhaarPan: '', address: '' },
      media: {
        customerPhoto: prefillLoan.media?.customerPhoto || '',
        vehiclePhoto: prefillLoan.media?.vehiclePhoto || '',
        rcBookPhoto: prefillLoan.media?.rcBookPhoto || '',
        thumbScan: prefillLoan.media?.thumbScan || '',
        signature: prefillLoan.media?.signature || '',
        insurancePolicyCopy: prefillLoan.media?.insurancePolicyCopy || '',
      },
    });
    setModalOpen(true);
    onClearPrefill?.();
  }, [prefillLoan, isSeizing, loanType, data, onClearPrefill]);

  const openEditLoan = (l) => {
    setEditingLoan(l);
    setForm({
      ...emptyForm(l.loanType, data),
      ...l,
      customerMode: 'existing',
      ...vehicleFormFields(l.vehicle, l.vehicleCondition),
      vehicleType: l.vehicle?.type || '2W',
      brand: l.vehicle?.brand || '',
      model: l.vehicle?.model || '',
      variant: l.vehicle?.variant || '',
      regNo: l.vehicle?.regNo || '',
      chassisNo: l.vehicle?.chassisNo || '',
      engineNo: l.vehicle?.engineNo || '',
      rtoCode: l.vehicle?.rtoCode || '',
      valuation: l.vehicle?.valuation || 0,
      rcStatus: l.vehicle?.rcStatus || 'pending',
      hpStatus: l.vehicle?.hpStatus || 'pending',
      duplicateKeySubmitted: Boolean(l.vehicle?.duplicateKeySubmitted),
      insuranceCompany: l.vehicle?.insuranceCompany || 'HDFC ERGO',
      insurancePolicyNo: l.vehicle?.insurancePolicyNo || '',
      insuranceStartDate: l.vehicle?.insuranceStartDate || new Date().toISOString().slice(0, 10),
      insuranceExpiry: l.vehicle?.insuranceExpiry || new Date(Date.now() + 365 * 86400000).toISOString().slice(0, 10),
      insuranceCollected: l.vehicle?.insuranceCollected ?? 0,
      insurancePaid: l.vehicle?.insurancePaid ?? 0,
      fcExpiry: l.vehicle?.fcExpiry || '',
      permitExpiry: l.vehicle?.permitExpiry || '',
      interestTiming: l.interestTiming || 'post',
      preInterestAmount: l.preInterestAmount ?? '',
      emiOverrides: Object.fromEntries((l.schedule || [])
        .filter((row) => row.emiOverridden)
        .map((row) => [String(row.installmentNo), String(row.emiAmount)])),
      propertyType: l.mortgage?.propertyType || '',
      pattaNo: l.mortgage?.pattaNo || '',
      chittaNo: l.mortgage?.chittaNo || '',
      docNo: l.mortgage?.docNo || '',
      surveyNo: l.mortgage?.surveyNo || '',
      areaSqft: l.mortgage?.areaSqft || '',
      marketValue: l.mortgage?.marketValue || 0,
      guidelineValue: l.mortgage?.guidelineValue || 0,
      docHandoverStatus: l.mortgage?.docHandoverStatus || 'pending',
      repaymentType: l.repaymentType || 'emi',
      coApplicant: l.coApplicant || { name: '', phone: '', relation: 'Spouse', aadhaarPan: '', address: '' },
      media: {
        customerPhoto: l.media?.customerPhoto || '',
        vehiclePhoto: l.media?.vehiclePhoto || '',
        rcBookPhoto: l.media?.rcBookPhoto || '',
        thumbScan: l.media?.thumbScan || '',
        signature: l.media?.signature || '',
        insurancePolicyCopy: l.media?.insurancePolicyCopy || '',
      },
    });
    setModalOpen(true);
  };

  const autoCalcCommission = (principal, type, rate) => {
    if (type === 'percentage') return Math.round(((Number(principal) || 0) * (Number(rate) || 0)) / 100);
    return Number(rate) || 0;
  };

  const handleSaveLoan = async (e) => {
    e.preventDefault();
    const linkedCustomer = form.customerMode === 'new'
      ? form.newCustomer
      : data.customers.find((customer) => customer.id === form.customerId);
    const errors = {};
    if (form.customerMode === 'new') {
      errors.phone = validateIndianMobile(linkedCustomer?.phone, { required: true });
      errors.aadhaar = validateAadhaar(linkedCustomer?.aadhaar);
      errors.pan = validatePan(linkedCustomer?.pan);
    } else if (!linkedCustomer) {
      errors.customerId = 'Select a valid customer ID before saving the loan.';
    }
    if (form.coApplicant?.phone) errors.coApplicantPhone = validateIndianMobile(form.coApplicant.phone);
    for (const [installmentNo, value] of Object.entries(form.emiOverrides || {})) {
      if (value === '' || value === null || value === undefined) continue;
      const row = previewCalc?.schedule?.find((item) => String(item.installmentNo) === String(installmentNo));
      if (!row || !Number.isFinite(Number(value)) || Number(value) < row.principalComponent) {
        errors.scheduleEmi = `Installment ${installmentNo}: EMI must be at least its fixed principal (${formatINRExact(row?.principalComponent || 0)}).`;
        break;
      }
    }
    if (!isMortgage && form.regNo) {
      errors.regNo = validateVehicleRegistration(form.regNo, data.settings?.vehicleRegistrationFormats);
    }
    Object.keys(errors).forEach((key) => { if (!errors[key]) delete errors[key]; });
    setFieldErrors(errors);
    if (Object.keys(errors).length) return;
    const principalNum = Number(form.principalAmount) || 0;
    const disbursementAmount = Number(previewCalc?.netDisbursedAmount ?? principalNum);
    const splitCheck = validateSplitAmounts(
      form.disbursementMode,
      disbursementAmount,
      form.disbursedCashAmount,
      form.disbursedBankAmount
    );
    if (!editingLoan && !splitCheck.valid) {
      return onToast(splitCheck.error, 'error');
    }
    try {
      const payload = {
        ...form,
        customerId: form.customerMode === 'existing' ? linkedCustomer.id : form.customerId,
        disbursementMode: form.disbursementMode || 'bank',
        disbursedCashAmount: form.disbursementMode === 'split' ? splitCheck.cash : (form.disbursementMode === 'cash' ? disbursementAmount : 0),
        disbursedBankAmount: form.disbursementMode === 'split' ? splitCheck.bank : (form.disbursementMode === 'bank' ? disbursementAmount : 0),
        commissionAmount: form.agentId || form.dealerId
          ? (form.commissionAmount || autoCalcCommission(form.principalAmount, form.commissionType, form.commissionRate))
          : 0,
        commissionPaid: form.agentId || form.dealerId ? form.commissionPaid : 0,
      };
      if (editingLoan) {
        await api.put(`/loans/${editingLoan.id}`, payload);
        onToast(`Loan ${editingLoan.loanNo} updated.`);
      } else {
        const res = await api.post('/loans', payload);
        onToast(
          res.customer
            ? `New customer ${res.customer.id} & Loan ${res.loan.loanNo} created.`
            : `Loan ${res.loan.loanNo} sanctioned & saved.`
        );
      }
      setModalOpen(false);
      onRefresh();
    } catch (err) {
      if (err.status === 401) onRequireAuth();
      else onToast(err.message, 'error');
    }
  };

  const handleDeleteLoan = async () => {
    if (!deleteTarget) return;
    try {
      await api.del(`/loans/${deleteTarget.id}`);
      onToast(`Loan ${deleteTarget.loanNo} deleted.`);
      setDeleteTarget(null);
      onRefresh();
    } catch (err) {
      if (err.status === 401) onRequireAuth();
      else onToast(err.message, 'error');
    }
  };

  const handleOpenSeizeForLoan = (l) => {
    setSeizeForm({
      ...seizeForm,
      loanId: l.id,
      reason: `Overdue ${l.dpdDays}d default`,
    });
    setSeizeModalOpen(true);
    onNavigate?.('loan-seizing');
  };

  const handleOpenReceiptForLoan = (l) => {
    if (onOpenCollectPayment) onOpenCollectPayment(l);
    else {
      const rcpt = data.receipts.find((r) => r.loanId === l.id);
      if (rcpt) onOpenReceipt(rcpt);
      else onNavigate?.('billing');
    }
  };

  const openCreateSeizure = () => {
    setEditingSeizure(null);
    setSeizeForm(emptySeizeForm(data));
    setSeizeModalOpen(true);
  };

  const openEditSeizure = (sz) => {
    setEditingSeizure(sz);
    setSeizeForm({
      loanId: sz.loanId,
      seizedAt: sz.seizedAt || new Date().toISOString().slice(0, 16),
      reason: sz.reason || '',
      yardLocation: sz.yardLocation || '',
      yardSlot: sz.yardSlot || 'A-01',
      assignedStaffId: sz.assignedStaffId || '',
      assignmentStatus: sz.assignmentStatus || (sz.assignedStaffId ? 'assigned' : 'unassigned'),
      seizingAgent: sz.seizingAgent || '',
      customerRecoveryCharge: sz.customerRecoveryCharge ?? 0,
      staffBata: sz.staffBata ?? 0,
      towingCharges: sz.towingCharges ?? 0,
      legalCharges: sz.legalCharges ?? 0,
      yardRentPerDay: sz.yardRentPerDay ?? 150,
      conditionNotes: sz.conditionNotes || '',
      conditionPhotos: Array.isArray(sz.conditionPhotos) ? sz.conditionPhotos : [],
      beforePhotos: Array.isArray(sz.beforePhotos) ? sz.beforePhotos : [],
      afterPhotos: Array.isArray(sz.afterPhotos) ? sz.afterPhotos : [],
    });
    setSeizeModalOpen(true);
  };

  const submitSeizure = async (e) => {
    e.preventDefault();
    try {
      if (editingSeizure) {
        await api.put(`/seizures/${editingSeizure.id}`, seizeForm);
        onToast(`Seizing Memo ${editingSeizure.memoNo} updated.`);
      } else {
        const res = await api.post('/seizures', seizeForm);
        onToast(`Seizing Memo ${res.seizure.memoNo} recorded with recovery & bata vouchers.`);
      }
      setSeizeModalOpen(false);
      setEditingSeizure(null);
      onClearSeizePreselect?.();
      onRefresh();
    } catch (err) {
      if (err.status === 401) onRequireAuth();
      else onToast(err.message, 'error');
    }
  };

  const openSeizureCorrection = (seizure) => {
    setCorrectionTarget(seizure);
    setCorrectionForm({
      type: 'customerRecoveryCharge',
      amount: String(seizure.customerRecoveryCharge || 0),
      reason: '',
    });
  };

  const submitSeizureCorrection = async (e) => {
    e.preventDefault();
    if (!correctionTarget) return;
    try {
      const result = await api.post(`/seizures/${correctionTarget.id}/payment-corrections`, correctionForm);
      onToast(`Correction posted for ${result.seizure.memoNo}; audit trail updated.`);
      setCorrectionTarget(null);
      onRefresh();
    } catch (err) {
      if (err.status === 401) onRequireAuth();
      else onToast(err.message, 'error');
    }
  };

  const handleDeleteSeizure = async () => {
    if (!deleteSeizureTarget) return;
    try {
      await api.del(`/seizures/${deleteSeizureTarget.id}`);
      onToast(`Seizing Memo ${deleteSeizureTarget.memoNo} deleted.`);
      setDeleteSeizureTarget(null);
      onRefresh();
    } catch (err) {
      if (err.status === 401) onRequireAuth();
      else onToast(err.message, 'error');
    }
  };

  const handleSettle = async (sz, mode) => {
    const amt = Number(settleAmount) || 0;
    if (amt <= 0) return onToast('Enter a positive settlement amount.', 'error');
    try {
      await api.post(`/seizures/${sz.id}/settle`, { mode, settlementAmount: amt });
      onToast(`Seizure ${sz.memoNo} marked ${mode}.`);
      setSettleModal(null);
      setSettleAmount('');
      onRefresh();
    } catch (err) {
      if (err.status === 401) onRequireAuth();
      else onToast(err.message, 'error');
    }
  };

  const previewCalc = useMemo(() => {
    try {
      const calculation = calculateLoanSchedule({
        principal: Number(form.principalAmount) || 0,
        annualRate: Number(form.annualInterestRate) || 0,
        tenure: Number(form.tenure) || 12,
        frequency: form.frequency,
        interestType: form.interestType,
        interestTiming: form.interestTiming || 'post',
        repaymentType: isMortgage ? form.repaymentType : 'emi',
        processingFee: Number(form.processingFee) || 0,
        docFee: Number(form.docFee) || 0,
        preInterestAmount: form.preInterestAmount,
      });
      return applyEmiOverrides(calculation, form.emiOverrides || {});
    } catch {
      return null;
    }
  }, [form.principalAmount, form.annualInterestRate, form.tenure, form.frequency, form.interestType, form.interestTiming, form.repaymentType, form.processingFee, form.docFee, form.preInterestAmount, form.emiOverrides, isMortgage]);
  const currentDisbursementAmount = Number(previewCalc?.netDisbursedAmount ?? form.principalAmount) || 0;

  // Real-time Blacklist / Defaulter check
  const blacklistMatches = useMemo(() => {
    const list = data.blacklist || [];
    if (!list.length) return [];
    const linkedCust = form.customerMode === 'existing' ? data.customers.find((c) => c.id === form.customerId) : form.newCustomer;
    const checks = [
      linkedCust?.fullName,
      linkedCust?.phone,
      linkedCust?.aadhaar,
      linkedCust?.pan,
      form.coApplicant?.name,
      form.coApplicant?.phone,
      form.coApplicant?.aadhaarPan,
      form.regNo,
    ]
      .map((x) => String(x || '').trim().toLowerCase())
      .filter((x) => x.length >= 4);
    if (!checks.length) return [];
    return list.filter((b) => {
      const hay = `${b.name || ''} ${b.phone || ''} ${b.aadhaar || ''} ${b.pan || ''} ${b.regNo || ''}`.toLowerCase();
      return checks.some((needle) => hay.includes(needle));
    });
  }, [data.blacklist, data.customers, form.customerMode, form.customerId, form.newCustomer, form.coApplicant, form.regNo]);

  const insurancePreview = useMemo(
    () => calculateInsuranceMargin(form.insuranceCollected, form.insurancePaid),
    [form.insuranceCollected, form.insurancePaid]
  );

  const seizureMarginPreview = useMemo(
    () => calculateSeizureMargin(seizeForm.customerRecoveryCharge, seizeForm.staffBata),
    [seizeForm.customerRecoveryCharge, seizeForm.staffBata]
  );

  const matchingCustomers = data.customers.filter((c) => {
    const q = normalizeSearchText(custLookup.trim());
    if (!q || c.id === form.customerId) return true;
    return [c.id, c.code, c.fullName, c.phone].some((value) => normalizeSearchText(value).includes(q));
  });

  const applyLocation = (locationId) => {
    const location = (data.locations || []).find((item) => item.id === locationId);
    setForm((current) => ({
      ...current,
      locationId,
      ...(location ? {
        state: location.state || '',
        district: location.district || '',
        city: location.city || '',
        place: location.place || '',
        area: location.area || '',
      } : {}),
      newCustomer: {
        ...current.newCustomer,
        ...(location ? {
          state: location.state || '',
          district: location.district || '',
          city: location.city || '',
          place: location.place || '',
          area: location.area || '',
        } : {}),
      },
    }));
  };

  // Seizing View
  if (isSeizing) {
    const eligibleLoans = data.loans.filter((l) => l.loanType === 'vehicle' && ['active', 'overdue'].includes(l.status));
    const filteredSeizures = data.seizures.filter((sz) => {
      const q = normalizeSearchText(seizeSearch.trim());
      if (!q) return true;
      const l = data.loans.find((x) => x.id === sz.loanId);
      const c = custObj(l?.customerId);
      return [sz.memoNo, sz.seizingAgent, l?.loanNo, l?.vehicle?.regNo, c?.fullName]
        .some((value) => normalizeSearchText(value).includes(q));
    });
    const inYardCount = data.seizures.filter((s) => s.status === 'in_yard').length;
    const totalRecoveryCharge = data.seizures.reduce((s, x) => s + (Number(x.customerRecoveryCharge) || 0), 0);
    const totalBata = data.seizures.reduce((s, x) => s + (Number(x.staffBata) || 0), 0);
    const totalNetMargin = totalRecoveryCharge - totalBata;

    const updatePhotoSlot = (idx, dataUrl) => {
      const next = [...(seizeForm.conditionPhotos || [])];
      if (dataUrl) next[idx] = dataUrl;
      else next.splice(idx, 1);
      setSeizeForm({ ...seizeForm, conditionPhotos: next.filter(Boolean) });
    };

    return (
      <div className="space-y-5">
        <CompanyPrintBranding company={data.company} />
        <PageHeader
          title="Seizing Entry & Yard Inventory"
          subtitle="Assign recovery staff, dual-cost Customer Recovery Charge vs Staff Bata, track photos & print seizure memos"
          actions={
            <button type="button" onClick={openCreateSeizure} className={dangerBtnCls}>
              <Plus className="w-4 h-4" />
              Create New
            </button>
          }
        />

        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
          <KpiCard label="Vehicles in Yard" value={inYardCount} subtitle={`${data.seizures.length} total memo(s)`} icon={CarFront} theme="rose" />
          <KpiCard label="Recovery Charges Billed" value={formatINR(totalRecoveryCharge)} subtitle="Debited to customer ledger" icon={Wallet} theme="blue" />
          <KpiCard label="Staff Seizing Bata" value={formatINR(totalBata)} subtitle="Paid to assigned staff" icon={UserCheck} theme="amber" />
          <KpiCard label="Net Recovery Margin" value={formatINR(totalNetMargin)} subtitle="Charge minus Staff Bata" icon={TrendingUp} theme={totalNetMargin >= 0 ? 'emerald' : 'rose'} />
        </div>

        <SectionCard
          title="Seized Vehicles List"
          subtitle={`${filteredSeizures.length} record(s)`}
          right={
            <div className="relative w-56 sm:w-64">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input className={`${inputCls} pl-8 py-1.5 text-xs`} placeholder="Memo, Loan, Reg, Staff..." value={seizeSearch} onChange={(e) => setSeizeSearch(e.target.value)} />
            </div>
          }
        >
          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead>
                <tr className="border-b border-slate-200 text-slate-500 text-left">
                  <th className="py-2 pr-3 font-semibold">Memo · Branch</th>
                  <th className="py-2 pr-3 font-semibold">Loan · Vehicle</th>
                  <th className="py-2 pr-3 font-semibold">Borrower</th>
                  <th className="py-2 pr-3 font-semibold">Assigned Staff · Yard</th>
                  <th className="py-2 pr-3 font-semibold text-right">Cust Charge</th>
                  <th className="py-2 pr-3 font-semibold text-right">Staff Bata</th>
                  <th className="py-2 pr-3 font-semibold text-right">Net Margin</th>
                  <th className="py-2 pr-3 font-semibold">Status</th>
                  <th className="py-2 font-semibold text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredSeizures.map((sz) => {
                  const l = data.loans.find((x) => x.id === sz.loanId);
                  const c = custObj(l?.customerId);
                  const margin = (Number(sz.customerRecoveryCharge) || 0) - (Number(sz.staffBata) || 0);
                  const daysInYard = Math.max(1, Math.floor((Date.now() - new Date(sz.seizedAt || Date.now()).getTime()) / 86400000));
                  const yardRentAccrued = daysInYard * (Number(sz.yardRentPerDay) || 150);
                  return (
                    <tr key={sz.id} className="hover:bg-slate-50/70">
                      <td className="py-2.5 pr-3 font-mono font-semibold text-slate-900 whitespace-nowrap">
                        <div>{sz.memoNo} · {branchCode(sz.branchId)}</div>
                        <div className="text-[10.5px] text-slate-500">{String(sz.seizedAt || '').slice(0, 10)} · Slot {sz.yardSlot || 'A-01'}</div>
                      </td>
                      <td className="py-2.5 pr-3 whitespace-nowrap"><div className="font-mono font-semibold">{l?.loanNo}</div><div className="text-[11px] text-slate-500">{l?.vehicle?.regNo}</div></td>
                      <td className="py-2.5 pr-3 font-semibold text-slate-800 whitespace-nowrap">{c?.fullName || '—'}</td>
                      <td className="py-2.5 pr-3 text-slate-600">
                        <div className="font-semibold text-slate-800">{sz.seizingAgent}</div>
                        <div className="text-[11px] text-slate-500">{sz.yardLocation} · {daysInYard}d ({formatINR(yardRentAccrued)} rent)</div>
                      </td>
                      <td className="py-2.5 pr-3 text-right font-mono tabular-nums font-semibold text-blue-700 whitespace-nowrap">{formatINR(sz.customerRecoveryCharge || 0)}</td>
                      <td className="py-2.5 pr-3 text-right font-mono tabular-nums text-amber-700 whitespace-nowrap">{formatINR(sz.staffBata || 0)}</td>
                      <td className={`py-2.5 pr-3 text-right font-mono tabular-nums font-bold whitespace-nowrap ${margin >= 0 ? 'text-emerald-700' : 'text-rose-700'}`}>{formatINR(margin)}</td>
                      <td className={`py-2.5 pr-3 whitespace-nowrap ${statusTextClass(sz.status)}`}>
                        <div>{formatLabel(sz.status)}</div>
                        <div className="text-[10.5px] font-medium text-blue-700">
                          {formatLabel(sz.assignmentStatus || (sz.assignedStaffId ? 'assigned' : 'unassigned'))}
                          {sz.handedOverAt ? ` · ${String(sz.handedOverAt).slice(0, 16).replace('T', ' ')}` : ''}
                        </div>
                      </td>
                      <td className="py-2.5 text-right whitespace-nowrap">
                        {settleModal === sz.id ? (
                          <div className="inline-flex items-center gap-1.5">
                            <input type="number" className="w-24 px-2 py-1 text-xs border border-slate-200 rounded-lg" placeholder="₹" value={settleAmount} onChange={(e) => setSettleAmount(e.target.value)} />
                            <button type="button" onClick={() => handleSettle(sz, 'released')} className="px-2 py-1 bg-emerald-600 text-white rounded-lg text-[11px] font-semibold cursor-pointer">Release</button>
                            <button type="button" onClick={() => handleSettle(sz, 'auctioned')} className="px-2 py-1 bg-blue-600 text-white rounded-lg text-[11px] font-semibold cursor-pointer">Auction</button>
                            <button type="button" onClick={() => setSettleModal(null)} className="px-1.5 py-1 text-slate-500 text-[11px] cursor-pointer">×</button>
                          </div>
                        ) : (
                          <ActionMenu
                            items={[
                              { label: 'Full View', icon: Eye, onClick: () => setViewSeizure(sz) },
                              { label: 'Edit', icon: Pencil, onClick: () => openEditSeizure(sz) },
                              { label: 'Print Seizure Memo', icon: Printer, onClick: () => setMemoSeizure(sz) },
                              sz.status === 'in_yard'
                                ? { label: 'Correct Payment Entry', icon: Pencil, onClick: () => openSeizureCorrection(sz) }
                                : null,
                              {
                                label: 'Auction Settlement Calculator',
                                icon: TrendingUp,
                                onClick: () => {
                                  setAuctionModalSz(sz);
                                  setAuctionSaleAmt(String(Math.round((l?.vehicle?.valuation || l?.outstandingPrincipal || 100000) * 0.8)));
                                },
                              },
                              sz.status === 'in_yard'
                                ? {
                                    label: 'Settle / Release / Auction',
                                    icon: CheckCircle2,
                                    onClick: () => {
                                      setSettleModal(sz.id);
                                      setSettleAmount(String((l?.outstandingPrincipal || 0) + (sz.towingCharges || 0) + (sz.legalCharges || 0)));
                                    },
                                  }
                                : null,
                              { label: 'Delete', icon: Trash2, danger: true, onClick: () => setDeleteSeizureTarget(sz) },
                            ]}
                          />
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </SectionCard>

        <Modal
          open={seizeModalOpen}
          title={editingSeizure ? `Edit Seizing Entry · ${editingSeizure.memoNo}` : 'Create New Seizing Entry'}
          subtitle="Assign recovery staff and track dual costing (Customer Recovery Charge vs Staff Seizing Bata)"
          maxWidth="max-w-3xl"
          onClose={() => { setSeizeModalOpen(false); setEditingSeizure(null); onClearSeizePreselect?.(); }}
          footer={
            <>
              <div className="mr-auto text-xs font-mono text-slate-600">
                Net Recovery Margin: <strong className={seizureMarginPreview.netMargin >= 0 ? 'text-emerald-700' : 'text-rose-700'}>{formatINRExact(seizureMarginPreview.netMargin)}</strong>
              </div>
              <button type="button" onClick={() => { setSeizeModalOpen(false); setEditingSeizure(null); }} className={secondaryBtnCls}>Cancel</button>
              <button type="submit" form="seize-form" className={dangerBtnCls}><ShieldAlert className="w-4 h-4" />{editingSeizure ? 'Update Memo' : 'Save Seizing Memo'}</button>
            </>
          }
        >
          <form id="seize-form" onSubmit={submitSeizure} className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <Field label="Select Vehicle Loan" required>
                <select className={inputCls} value={seizeForm.loanId} onChange={(e) => setSeizeForm({ ...seizeForm, loanId: e.target.value })} disabled={Boolean(editingSeizure)} required>
                  <option value="">— Choose Vehicle Loan —</option>
                  {(editingSeizure ? data.loans.filter((l) => l.id === editingSeizure.loanId) : eligibleLoans).map((l) => (
                    <option key={l.id} value={l.id}>{l.loanNo} · {l.vehicle?.regNo} ({l.dpdDays}d DPD)</option>
                  ))}
                </select>
              </Field>
              <Field label="Seize Date & Time" required>
                <input type="datetime-local" className={inputCls} value={seizeForm.seizedAt} onChange={(e) => setSeizeForm({ ...seizeForm, seizedAt: e.target.value })} required />
              </Field>
              <Field label="Assigned Staff (Recovery)">
                <select
                  className={inputCls}
                  value={seizeForm.assignedStaffId}
                  onChange={(e) => {
                    const u = (data.users || []).find((x) => x.id === e.target.value);
                    setSeizeForm({
                      ...seizeForm,
                      assignedStaffId: e.target.value,
                      seizingAgent: u?.fullName || '',
                      assignmentStatus: e.target.value ? 'assigned' : 'unassigned',
                    });
                  }}
                >
                  <option value="">— Select Staff —</option>
                  {(data.users || []).map((u) => (
                    <option key={u.id} value={u.id}>{u.id} · {u.fullName} ({formatLabel(u.roleSlug)})</option>
                  ))}
                </select>
              </Field>
              <Field label="Employee Handover Status">
                <select
                  className={inputCls}
                  value={seizeForm.assignmentStatus || (seizeForm.assignedStaffId ? 'assigned' : 'unassigned')}
                  disabled={!seizeForm.assignedStaffId}
                  onChange={(e) => setSeizeForm({ ...seizeForm, assignmentStatus: e.target.value })}
                >
                  {!seizeForm.assignedStaffId && <option value="unassigned">Unassigned</option>}
                  <option value="assigned">Assigned</option>
                  {seizeForm.assignedStaffId && <option value="handed_over">Handed Over</option>}
                </select>
              </Field>
              <Field label="Parking Yard Location" required>
                <input className={inputCls} value={seizeForm.yardLocation} onChange={(e) => setSeizeForm({ ...seizeForm, yardLocation: e.target.value })} required />
              </Field>
              <Field label="Yard Slot / Bay No">
                <input className={inputCls} placeholder="e.g. A-01" value={seizeForm.yardSlot || ''} onChange={(e) => setSeizeForm({ ...seizeForm, yardSlot: e.target.value })} />
              </Field>
            </div>

            <Field label="Reason for Seizing">
              <input className={inputCls} value={seizeForm.reason} onChange={(e) => setSeizeForm({ ...seizeForm, reason: e.target.value })} />
            </Field>

            {/* Dual Costing Block */}
            <div className="p-4 rounded-xl bg-amber-50/70 border border-amber-200 space-y-3">
              <div className="text-xs font-bold text-amber-900">Dual Recovery Costing (Auto-Posted to Ledgers)</div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <Field label="Customer Recovery Charge (₹)" hint="Billed to customer loan ledger">
                  <input type="number" className={inputCls} value={seizeForm.customerRecoveryCharge} onChange={(e) => setSeizeForm({ ...seizeForm, customerRecoveryCharge: e.target.value })} />
                </Field>
                <Field label="Staff Seizing Bata / Payout (₹)" hint="Paid to assigned staff">
                  <input type="number" className={inputCls} value={seizeForm.staffBata} onChange={(e) => setSeizeForm({ ...seizeForm, staffBata: e.target.value })} />
                </Field>
                <div className="p-2.5 rounded-xl bg-white border border-amber-200 flex flex-col justify-center">
                  <div className="text-[10.5px] font-semibold text-slate-500">Net Recovery Margin</div>
                  <div className={`text-lg font-extrabold font-mono ${seizureMarginPreview.netMargin >= 0 ? 'text-emerald-700' : 'text-rose-700'}`}>
                    {formatINRExact(seizureMarginPreview.netMargin)}
                  </div>
                </div>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <Field label="Towing Charges (₹)"><input type="number" className={inputCls} value={seizeForm.towingCharges} onChange={(e) => setSeizeForm({ ...seizeForm, towingCharges: e.target.value })} /></Field>
              <Field label="Legal Charges (₹)"><input type="number" className={inputCls} value={seizeForm.legalCharges} onChange={(e) => setSeizeForm({ ...seizeForm, legalCharges: e.target.value })} /></Field>
              <Field label="Yard Rent / Day (₹)"><input type="number" className={inputCls} value={seizeForm.yardRentPerDay} onChange={(e) => setSeizeForm({ ...seizeForm, yardRentPerDay: e.target.value })} /></Field>
            </div>

            <LanguageTextField label="Vehicle Condition Notes" multiline rows={2} value={seizeForm.conditionNotes} onChange={(e) => setSeizeForm({ ...seizeForm, conditionNotes: e.target.value })} placeholder="Odometer reading, scratches, keys received, spare tyre..." />

            <div className="space-y-2">
              <div className="text-xs font-bold text-slate-700">Before / After Condition Photos</div>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                <ImageUploadBox
                  label="Before Seizure"
                  value={seizeForm.beforePhotos?.[0] || seizeForm.conditionPhotos?.[0] || ''}
                  onChange={(v) => setSeizeForm({ ...seizeForm, beforePhotos: v ? [v] : [] })}
                />
                <ImageUploadBox
                  label="After Yard Intake"
                  value={seizeForm.afterPhotos?.[0] || seizeForm.conditionPhotos?.[1] || ''}
                  onChange={(v) => setSeizeForm({ ...seizeForm, afterPhotos: v ? [v] : [] })}
                />
                {[0, 1].map((idx) => (
                  <ImageUploadBox
                    key={idx}
                    label={`Extra Photo ${idx + 1}`}
                    value={seizeForm.conditionPhotos?.[idx] || ''}
                    onChange={(v) => updatePhotoSlot(idx, v)}
                  />
                ))}
              </div>
            </div>
          </form>
        </Modal>

        <Modal
          open={Boolean(correctionTarget)}
          title={correctionTarget ? `Correct Payment Entry · ${correctionTarget.memoNo}` : ''}
          subtitle="Posts a balancing journal adjustment and records the reason in the audit trail."
          maxWidth="max-w-xl"
          onClose={() => setCorrectionTarget(null)}
          footer={
            <>
              <button type="button" onClick={() => setCorrectionTarget(null)} className={secondaryBtnCls}>Cancel</button>
              <button type="submit" form="seizure-correction-form" className={primaryBtnCls}>Post Correction</button>
            </>
          }
        >
          <form id="seizure-correction-form" onSubmit={submitSeizureCorrection} className="space-y-3">
            <Field label="Payment Entry" required>
              <select
                className={inputCls}
                value={correctionForm.type}
                onChange={(e) => {
                  const type = e.target.value;
                  setCorrectionForm({
                    ...correctionForm,
                    type,
                    amount: String(Number(correctionTarget?.[type]) || 0),
                  });
                }}
              >
                <option value="customerRecoveryCharge">Customer Recovery Charge</option>
                <option value="staffBata">Staff Bata / Payout</option>
              </select>
            </Field>
            <Field label="Corrected Amount (₹)" required>
              <input
                type="number"
                min="0"
                step="0.01"
                className={inputCls}
                value={correctionForm.amount}
                onChange={(e) => setCorrectionForm({ ...correctionForm, amount: e.target.value })}
                required
              />
            </Field>
            <LanguageTextField
              label="Correction Reason"
              value={correctionForm.reason}
              onChange={(e) => setCorrectionForm({ ...correctionForm, reason: e.target.value })}
              minLength={5}
              required
            />
          </form>
        </Modal>

        {/* Seizure Full View Modal */}
        <Modal
          open={Boolean(viewSeizure)}
          title={viewSeizure ? `Seizure Full View · ${viewSeizure.memoNo}` : ''}
          maxWidth="max-w-2xl"
          onClose={() => setViewSeizure(null)}
          footer={
            viewSeizure && (
              <>
                <button type="button" onClick={() => { setMemoSeizure(viewSeizure); setViewSeizure(null); }} className={secondaryBtnCls}><Printer className="w-4 h-4" /> Print Memo</button>
                <button type="button" onClick={() => setViewSeizure(null)} className={primaryBtnCls}>Close</button>
              </>
            )
          }
        >
          {viewSeizure && (() => {
            const l = data.loans.find((x) => x.id === viewSeizure.loanId);
            const c = custObj(l?.customerId);
            const margin = (Number(viewSeizure.customerRecoveryCharge) || 0) - (Number(viewSeizure.staffBata) || 0);
            return (
              <div className="space-y-4 text-xs">
                <div className="grid grid-cols-3 gap-3">
                  <div className="p-3 rounded-xl bg-blue-50 border border-blue-100"><div className="text-[10.5px] text-blue-700 font-semibold">Cust Recovery Fee</div><div className="text-base font-extrabold font-mono">{formatINR(viewSeizure.customerRecoveryCharge || 0)}</div></div>
                  <div className="p-3 rounded-xl bg-amber-50 border border-amber-100"><div className="text-[10.5px] text-amber-700 font-semibold">Staff Bata Paid</div><div className="text-base font-extrabold font-mono">{formatINR(viewSeizure.staffBata || 0)}</div></div>
                  <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-100"><div className="text-[10.5px] text-emerald-700 font-semibold">Net Margin</div><div className="text-base font-extrabold font-mono">{formatINR(margin)}</div></div>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 p-4 rounded-xl bg-slate-50 border border-slate-200">
                  <div><strong>Loan:</strong> {l?.loanNo} ({l?.vehicle?.regNo})</div>
                  <div><strong>Borrower:</strong> {c?.fullName} ({c?.phone})</div>
                  <div><strong>Assigned Staff:</strong> {viewSeizure.seizingAgent} ({viewSeizure.assignedStaffId || '—'})</div>
                  <div><strong>Assignment Status:</strong> {formatLabel(viewSeizure.assignmentStatus || (viewSeizure.assignedStaffId ? 'assigned' : 'unassigned'))}</div>
                  <div><strong>Assigned At:</strong> {viewSeizure.assignedAt || '—'}</div>
                  <div><strong>Handed Over At:</strong> {viewSeizure.handedOverAt || '—'}</div>
                  <div><strong>Seized At:</strong> {viewSeizure.seizedAt}</div>
                  <div><strong>Yard:</strong> {viewSeizure.yardLocation}</div>
                  <div><strong>Towing / Legal / Rent:</strong> {formatINR(viewSeizure.towingCharges)} / {formatINR(viewSeizure.legalCharges)} / ₹{viewSeizure.yardRentPerDay}/day</div>
                  <div className="sm:col-span-2"><strong>Reason:</strong> {viewSeizure.reason}</div>
                  {viewSeizure.conditionNotes && <div className="sm:col-span-2"><strong>Notes:</strong> {viewSeizure.conditionNotes}</div>}
                </div>
                {(viewSeizure.assignmentHistory?.length > 0 || viewSeizure.paymentCorrections?.length > 0) && (
                  <div className="space-y-2">
                    {viewSeizure.assignmentHistory?.map((event, index) => (
                      <div key={`assignment-${index}`} className="rounded-lg border border-blue-100 bg-blue-50/60 px-3 py-2 text-[11px]">
                        {formatLabel(event.status)} · {event.staffName || event.staffId || 'Staff'} · {event.at} · {event.by}
                      </div>
                    ))}
                    {viewSeizure.paymentCorrections?.map((event) => (
                      <div key={event.id} className="rounded-lg border border-amber-100 bg-amber-50/60 px-3 py-2 text-[11px]">
                        {formatLabel(event.type)} corrected from {formatINR(event.previousAmount)} to {formatINR(event.correctedAmount)} · {event.reason} · {event.correctedAt}
                      </div>
                    ))}
                  </div>
                )}
                {Array.isArray(viewSeizure.conditionPhotos) && viewSeizure.conditionPhotos.length > 0 && (
                  <div className="grid grid-cols-3 gap-2">
                    {viewSeizure.conditionPhotos.map((src, i) => (
                      <img key={i} src={src} alt={`Condition ${i + 1}`} className="h-24 w-full object-cover rounded-xl border border-slate-200" />
                    ))}
                  </div>
                )}
              </div>
            );
          })()}
        </Modal>

        {/* Printable Seizure Memo */}
        <Modal
          open={Boolean(memoSeizure)}
          title="Vehicle Seizure Memo (Print View)"
          maxWidth="max-w-2xl"
          onClose={() => setMemoSeizure(null)}
          footer={
            <>
              <button type="button" onClick={() => setMemoSeizure(null)} className={secondaryBtnCls}>Close</button>
              <button type="button" onClick={() => window.print()} className={primaryBtnCls}><Printer className="w-4 h-4" /> Print Seizure Memo</button>
            </>
          }
        >
          {memoSeizure && (() => {
            const l = data.loans.find((x) => x.id === memoSeizure.loanId);
            const c = custObj(l?.customerId);
            return (
              <div className="border-2 border-rose-200 rounded-2xl p-6 bg-white space-y-4 text-xs">
                <div className="flex justify-between items-start border-b border-rose-100 pb-3">
                  <div>
                    <div className="text-lg font-extrabold text-rose-700">{data.company?.name}</div>
                    <div className="text-[11px] text-slate-600">{data.company?.address}</div>
                  </div>
                  <div className="text-right font-mono">
                    <div className="text-[10.5px] uppercase font-bold text-rose-700">Repossession / Seizure Memo</div>
                    <div className="text-base font-extrabold text-slate-900">{memoSeizure.memoNo}</div>
                    <div className="text-[11px] text-slate-500">{memoSeizure.seizedAt}</div>
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-2.5 p-3 rounded-xl bg-slate-50 border border-slate-200">
                  <div><strong>Loan No:</strong> {l?.loanNo}</div>
                  <div><strong>Vehicle Reg No:</strong> {l?.vehicle?.regNo}</div>
                  <div><strong>Vehicle Model:</strong> {l?.vehicle?.brand} {l?.vehicle?.model}</div>
                  <div><strong>Borrower:</strong> {c?.fullName} ({c?.phone})</div>
                  <div><strong>Parking Yard:</strong> {memoSeizure.yardLocation}</div>
                  <div><strong>Assigned Officer:</strong> {memoSeizure.seizingAgent}</div>
                  <div><strong>Recovery Charge:</strong> {formatINRExact(memoSeizure.customerRecoveryCharge || 0)}</div>
                  <div><strong>Towing + Legal:</strong> {formatINRExact((memoSeizure.towingCharges || 0) + (memoSeizure.legalCharges || 0))}</div>
                  <div className="col-span-2"><strong>Reason:</strong> {memoSeizure.reason}</div>
                  {memoSeizure.conditionNotes && <div className="col-span-2"><strong>Condition:</strong> {memoSeizure.conditionNotes}</div>}
                </div>
                <div className="grid grid-cols-2 gap-8 pt-8 border-t border-dashed border-slate-300">
                  <div className="text-center"><div className="h-10" /><div className="border-t border-slate-400 pt-1 text-[11px] text-slate-600">Recovery Staff ({memoSeizure.seizingAgent})</div></div>
                  <div className="text-center"><div className="h-10" /><div className="border-t border-slate-400 pt-1 text-[11px] text-slate-600">Authorized Signatory ({branchCode(memoSeizure.branchId)})</div></div>
                </div>
              </div>
            );
          })()}
        </Modal>

        {/* Auction Settlement Calculator Modal */}
        <Modal
          open={Boolean(auctionModalSz)}
          title={auctionModalSz ? `Auction Settlement Calculator · ${auctionModalSz.memoNo}` : ''}
          subtitle="Calculates yard rent accrual, towing, legal, total recoverable & auction surplus/shortfall"
          maxWidth="max-w-lg"
          onClose={() => setAuctionModalSz(null)}
        >
          {auctionModalSz && (() => {
            const l = data.loans.find((x) => x.id === auctionModalSz.loanId);
            const daysInYard = Math.max(1, Math.floor((Date.now() - new Date(auctionModalSz.seizedAt || Date.now()).getTime()) / 86400000));
            const totalLoanDue = roundMoney((l?.outstandingPrincipal || 0) + (l?.outstandingInterest || 0) + (l?.odPenaltyDue || 0) + (l?.bounceChargesDue || 0));
            const calc = calculateAuctionSettlement({
              totalLoanDue,
              daysInYard,
              dailyYardRent: Number(auctionModalSz.yardRentPerDay) || 150,
              towingCharges: Number(auctionModalSz.towingCharges) || 0,
              legalCharges: Number(auctionModalSz.legalCharges) || 0,
              auctionSaleAmount: Number(auctionSaleAmt) || 0,
            });
            return (
              <div className="space-y-4 text-xs">
                <Field label="Expected / Final Auction Sale Amount (₹)">
                  <input type="number" className={inputCls} value={auctionSaleAmt} onChange={(e) => setAuctionSaleAmt(e.target.value)} />
                </Field>
                <div className="rounded-xl border border-slate-200 divide-y divide-slate-100 overflow-hidden">
                  <div className="flex justify-between px-3 py-2"><span>Loan Total Due ({l?.loanNo})</span><strong className="font-mono">{formatINRExact(calc.totalLoanDue)}</strong></div>
                  <div className="flex justify-between px-3 py-2"><span>Yard Rent ({daysInYard} days × ₹{auctionModalSz.yardRentPerDay || 150})</span><strong className="font-mono">{formatINRExact(calc.yardRentTotal)}</strong></div>
                  <div className="flex justify-between px-3 py-2"><span>Towing Charges</span><strong className="font-mono">{formatINRExact(calc.towingCharges)}</strong></div>
                  <div className="flex justify-between px-3 py-2"><span>Legal Charges</span><strong className="font-mono">{formatINRExact(calc.legalCharges)}</strong></div>
                  <div className="flex justify-between px-3 py-2 bg-slate-50 font-bold"><span>Total Recoverable</span><strong className="font-mono">{formatINRExact(calc.totalRecoverable)}</strong></div>
                  <div className={`flex justify-between px-3 py-2.5 font-extrabold text-sm ${calc.netLossGain >= 0 ? 'bg-emerald-50 text-emerald-900' : 'bg-rose-50 text-rose-900'}`}>
                    <span>{calc.outcome === 'surplus' ? 'Surplus Payable to Borrower' : 'Shortfall Recoverable'}</span>
                    <span className="font-mono">{formatINRExact(Math.abs(calc.netLossGain))}</span>
                  </div>
                </div>
                <div className="flex justify-end gap-2">
                  <button type="button" onClick={() => setAuctionModalSz(null)} className={secondaryBtnCls}>Close</button>
                  {auctionModalSz.status === 'in_yard' && (
                    <button
                      type="button"
                      onClick={() => {
                        setSettleAmount(String(calc.auctionSaleAmount));
                        handleSettle(auctionModalSz, 'auctioned');
                        setAuctionModalSz(null);
                      }}
                      className={primaryBtnCls}
                    >
                      Mark Auctioned
                    </button>
                  )}
                </div>
              </div>
            );
          })()}
        </Modal>

        <ConfirmModal
          open={Boolean(deleteSeizureTarget)}
          title="Delete Seizing Memo"
          message={`Permanently delete seizing memo ${deleteSeizureTarget?.memoNo}?`}
          onCancel={() => setDeleteSeizureTarget(null)}
          onConfirm={handleDeleteSeizure}
        />
      </div>
    );
  }

  // Vehicle or Mortgage Loan List View
  const scopedLoanRows = loanQuery.active ? (loanQuery.records || []) : data.loans;
  const vehicleConditionBreakdown = ['NEW', 'USED'].map((condition) => ({
    condition,
    count: scopedLoanRows.filter((loan) => loan.loanType === 'vehicle' && getVehicleCondition(loan) === condition).length,
  }));
  const filteredLoans = scopedLoanRows
    .filter((l) => l.loanType === loanType)
    .filter((l) => {
      if (!isMortgage && conditionFilter !== 'all' && getVehicleCondition(l) !== conditionFilter) return false;
      const q = normalizeSearchText(listSearch.trim());
      if (!q) return true;
      const c = custObj(l.customerId);
      return [
        l.id, l.loanNo, l.customerId, c?.fullName, c?.phone,
        l.vehicle?.regNo, l.vehicle?.previousOwner, l.vehicle?.rcNo,
        l.vehicle?.proformaInvoiceNo, getVehicleCondition(l), l.mortgage?.pattaNo,
      ].some((value) => normalizeSearchText(value).includes(q));
    });
  const loanExportHeaders = [
    'Loan ID', 'Loan No', 'Loan Date', 'Branch', 'Customer ID', 'Customer Name',
    'Loan Type', 'Vehicle Condition', 'Loan Amount', 'Total Dues', 'Paid Dues',
    'Principal Amount', 'Interest Amount', 'Penalty', 'Status',
  ];
  const loanExportRows = filteredLoans.map((loan) => {
    const financials = getLoanFinancials(loan);
    return [
      loan.id,
      loan.loanNo,
      String(loan.disbursementDate || loan.createdAt || '').slice(0, 10),
      branchCode(loan.branchId),
      loan.customerId,
      custObj(loan.customerId)?.fullName || '',
      loan.loanType,
      loan.loanType === 'vehicle' ? getVehicleCondition(loan) : '',
      Number(loan.principalAmount) || 0,
      financials.totalDues,
      financials.paidDues,
      financials.principal,
      financials.interest,
      financials.penalty,
      formatLabel(loan.status),
    ];
  });
  const exportLoansXlsx = () => {
    downloadXlsx('360auto-loans.xlsx', 'Loans', loanExportHeaders, loanExportRows)
      .catch((error) => onToast(error.message || 'Unable to create Excel export.', 'error'));
  };
  const canImportLoans = data.user?.roleSlug === 'superadmin'
    || data.user?.roleSlug === 'admin'
    || Boolean(data.user?.permissions?.loans?.create);

  return (
    <div className="space-y-5">
      <CompanyPrintBranding company={data.company} />
      <PageHeader
        title={isMortgage ? 'Mortgage Loans' : 'Vehicle Loans'}
        subtitle={isMortgage ? 'Property/asset loan accounts with Patta/Chitta/Doc No, KYC media & 3-dot actions' : 'Vehicle loan accounts with Reg/Chassis/Engine, KYC media, signature, penalty & commission'}
        actions={
          <>
            {canImportLoans && (
              <button type="button" onClick={() => setImportModalOpen(true)} className={secondaryBtnCls}>
                <Upload className="w-4 h-4" />
                Import Loans
              </button>
            )}
            <button type="button" onClick={openCreateLoan} className={primaryBtnCls}>
              <Plus className="w-4 h-4" />
              Create New
            </button>
          </>
        }
      />

      <SectionCard
        title={`${isMortgage ? 'Mortgage' : 'Vehicle'} Loan List`}
        subtitle={`${filteredLoans.length} account(s)`}
        right={
          <div className="flex flex-wrap items-end gap-2">
            {!isMortgage && (
              <Field label="Vehicle Condition">
                <select className={`${inputCls} py-1.5`} value={conditionFilter} onChange={(e) => setConditionFilter(e.target.value)}>
                  <option value="all">New / Used / All</option>
                  <option value="NEW">New Vehicle</option>
                  <option value="USED">Used Vehicle</option>
                </select>
              </Field>
            )}
            <div className="relative w-56 sm:w-64">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input className={`${inputCls} pl-8 py-1.5 text-xs`} placeholder="Loan ID, Cust ID, Name, Reg..." value={listSearch} onChange={(e) => setListSearch(e.target.value)} />
            </div>
          </div>
        }
      >
        <div className="mb-4 flex flex-wrap items-end justify-between gap-3">
          <DateRangeFilter
            fromDate={fromDate}
            toDate={toDate}
            onChange={(from, to) => {
              setFromDate(from);
              setToDate(to);
            }}
          />
          <div className="flex flex-wrap gap-2">
            <button type="button" className={secondaryBtnCls} disabled={loanQuery.loading || Boolean(loanQuery.error)} onClick={() => downloadCsv('360auto-loans.csv', loanExportHeaders, loanExportRows)}>
              <Download className="h-4 w-4" /> Export CSV
            </button>
            <button type="button" className={secondaryBtnCls} disabled={loanQuery.loading || Boolean(loanQuery.error)} onClick={exportLoansXlsx}>
              <FileSpreadsheet className="h-4 w-4" /> Export Excel
            </button>
          </div>
        </div>
        {loanQuery.loading && <div className="mb-3 text-sm text-blue-700" role="status">Loading loans for this date range…</div>}
        {loanQuery.error && (
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-sm text-rose-800" role="alert">
            <span>{loanQuery.error}</span>
            <button type="button" className={secondaryBtnCls} onClick={loanQuery.retry}>Retry</button>
          </div>
        )}
        {!isMortgage && (
          <div className="grid grid-cols-2 gap-3 mb-4">
            {vehicleConditionBreakdown.map(({ condition, count }) => (
              <div key={condition} className={`rounded-xl border px-3 py-2 ${condition === 'NEW' ? 'bg-blue-50 border-blue-200' : 'bg-amber-50 border-amber-200'}`}>
                <div className="text-xs font-semibold text-slate-600">{condition === 'NEW' ? 'New Vehicles' : 'Used Vehicles'}</div>
                <div className="text-lg font-extrabold font-mono tabular-nums text-slate-900">{count} <span className="text-xs font-semibold">loans</span></div>
              </div>
            ))}
          </div>
        )}
        <div className="overflow-x-auto">
          <table className="w-full min-w-[1500px] text-xs">
            <thead>
              <tr className="border-b border-slate-200 text-slate-500 text-left">
                <th className="py-2 pr-3 font-semibold">Loan ID · No</th>
                <th className="py-2 pr-3 font-semibold">Branch</th>
                <th className="py-2 pr-3 font-semibold">Customer (ID)</th>
                <th className="py-2 pr-3 font-semibold">{isMortgage ? 'Patta · Doc No' : 'Vehicle · Reg No'}</th>
                <th className="py-2 pr-3 font-semibold">Loan Date</th>
                <th className="py-2 pr-3 font-semibold text-right">Loan Amount</th>
                <th className="py-2 pr-3 font-semibold text-right">Total Dues</th>
                <th className="py-2 pr-3 font-semibold text-right">Paid Dues</th>
                <th className="py-2 pr-3 font-semibold text-right">Principal Amount</th>
                <th className="py-2 pr-3 font-semibold text-right">Interest Amount</th>
                <th className="py-2 pr-3 font-semibold text-right">Penalty</th>
                <th className="py-2 pr-3 font-semibold">Penalty Rule</th>
                <th className="py-2 pr-3 font-semibold">Status</th>
                <th className="py-2 font-semibold text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filteredLoans.map((l) => {
                const c = custObj(l.customerId);
                const financials = getLoanFinancials(l);
                return (
                  <tr key={l.id} className="hover:bg-slate-50/70">
                    <td className="py-2.5 pr-3 font-mono font-semibold text-slate-900 whitespace-nowrap">
                      <div>{l.loanNo}</div>
                      <div className="text-[10.5px] text-slate-500">{l.id}</div>
                    </td>
                    <td className="py-2.5 pr-3 font-mono text-slate-600 whitespace-nowrap">{branchCode(l.branchId)}</td>
                    <td className="py-2.5 pr-3">
                      <div className="font-semibold text-slate-900">{c?.fullName || '—'}</div>
                      <div className="text-[11px] font-mono text-slate-500">{l.customerId} · {c?.phone}</div>
                    </td>
                    <td className="py-2.5 pr-3">
                      {isMortgage ? (
                        <>
                          <div className="font-semibold text-slate-800">{l.mortgage?.pattaNo || '—'}</div>
                          <div className="text-[11px] text-slate-500 font-mono">
                            {l.mortgage?.docNo} · <span className={l.repaymentType === 'interest_only' ? 'text-violet-700 font-semibold' : 'text-blue-700 font-semibold'}>{l.repaymentType === 'interest_only' ? 'Int-Only' : 'EMI'}</span>
                          </div>
                        </>
                      ) : (
                        <>
                          <div className="font-semibold text-slate-800">{l.vehicle?.brand} {l.vehicle?.model}</div>
                          <div className="text-[11px] text-slate-500 font-mono">
                            {l.vehicle?.regNo}
                            {' · '}
                            <span className={getVehicleCondition(l) === 'USED' ? 'text-amber-700 font-semibold' : 'text-blue-700 font-semibold'}>
                              {getVehicleCondition(l)}
                            </span>
                            {Number(l.vehicle?.insuranceMargin) ? ` · Ins +${formatINR(l.vehicle.insuranceMargin)}` : ''}
                          </div>
                        </>
                      )}
                    </td>
                    <td className="py-2.5 pr-3 text-slate-600 whitespace-nowrap">{String(l.disbursementDate || l.createdAt || '').slice(0, 10) || '—'}</td>
                    <td className="py-2.5 pr-3 text-right font-mono tabular-nums font-bold text-slate-900 whitespace-nowrap">{formatINR(l.principalAmount)}</td>
                    <td className="py-2.5 pr-3 text-right font-mono tabular-nums text-slate-700 whitespace-nowrap">{formatINR(financials.totalDues)}</td>
                    <td className="py-2.5 pr-3 text-right font-mono tabular-nums text-emerald-700 whitespace-nowrap">{formatINR(financials.paidDues)}</td>
                    <td className="py-2.5 pr-3 text-right font-mono tabular-nums text-slate-800 whitespace-nowrap">{formatINR(financials.principal)}</td>
                    <td className="py-2.5 pr-3 text-right font-mono tabular-nums text-slate-700 whitespace-nowrap">{formatINR(financials.interest)}</td>
                    <td className="py-2.5 pr-3 text-right font-mono tabular-nums text-rose-700 whitespace-nowrap">{formatINR(financials.penalty)}</td>
                    <td className="py-2.5 pr-3 font-mono text-[11px] text-amber-700 whitespace-nowrap">
                      {l.penaltyType === 'fixed' ? `₹${l.penaltyRate}` : `${l.penaltyRate}%`}
                    </td>
                    <td className={`py-2.5 pr-3 whitespace-nowrap ${statusTextClass(l.status)}`}>{formatLabel(l.status)}</td>
                    <td className="py-2.5 text-right whitespace-nowrap">
                      <div className="inline-flex items-center justify-end gap-1">
                        <button
                          type="button"
                          title="Collect Payment / Receipt"
                          aria-label={`Collect payment for ${l.loanNo}`}
                          onClick={() => handleOpenReceiptForLoan(l)}
                          className="p-1.5 rounded-lg text-emerald-700 hover:bg-emerald-50 border border-emerald-200 cursor-pointer transition-colors"
                        >
                          <ReceiptIndianRupee className="w-3.5 h-3.5" />
                        </button>
                        <ActionMenu
                          items={[
                            { label: 'Full View', icon: Eye, onClick: () => onOpenFullView?.(l) },
                            { label: 'Edit', icon: Pencil, onClick: () => openEditLoan(l) },
                            { label: 'Loan Application', icon: FileText, onClick: () => onOpenApplication?.(l) },
                            { label: 'Receipt / Collect Payment', icon: ReceiptIndianRupee, onClick: () => handleOpenReceiptForLoan(l) },
                            !isMortgage ? { label: 'Seizing', icon: ShieldAlert, onClick: () => handleOpenSeizeForLoan(l) } : null,
                            { label: 'Delete', icon: Trash2, danger: true, onClick: () => setDeleteTarget(l) },
                          ]}
                        />
                      </div>
                    </td>
                  </tr>
                );
              })}
              {!loanQuery.loading && !loanQuery.error && filteredLoans.length === 0 && (
                <tr><td colSpan={14} className="py-8 text-center text-sm text-slate-500">No loans match the active search and filters.</td></tr>
              )}
            </tbody>
          </table>
        </div>
      </SectionCard>

      <LoanImportModal
        open={importModalOpen}
        data={data}
        loanType={loanType}
        onClose={() => setImportModalOpen(false)}
        onImported={async () => {
          try {
            await onRefresh();
          } catch (error) {
            onToast(`Import completed, but the latest state could not be refreshed: ${error.message}`, 'error');
          }
        }}
        onToast={onToast}
        onRequireAuth={onRequireAuth}
      />

      {/* Create / Edit Loan Modal (NO Down Payment, Existing/New Customer toggle, Media, Thumb, Signature, Penalty %/₹, Commission) */}
      <Modal
        open={modalOpen}
        title={editingLoan ? `Edit Loan · ${editingLoan.loanNo}` : `Create New ${isMortgage ? 'Mortgage' : 'Vehicle'} Loan`}
        subtitle="Strict relational ID linkage (Branch, Customer, Agent, Dealer) with KYC media, thumb scan & digital signature"
        maxWidth="max-w-5xl"
        onClose={() => setModalOpen(false)}
        footer={
          <>
            <div className="mr-auto text-xs text-slate-600 font-mono">
              {previewCalc && (
                <>
                  {isMortgage && form.repaymentType === 'interest_only' ? 'Monthly Interest: ' : 'EMI: '}
                  <strong className="text-blue-700">{formatINRExact(previewCalc.emiAmount)}</strong> · Payable: <strong>{formatINR(previewCalc.totalPayable)}</strong>
                </>
              )}
            </div>
            <button type="button" onClick={() => setModalOpen(false)} className={secondaryBtnCls}>Cancel</button>
            <button type="submit" form="loan-entry-form" className={primaryBtnCls}>
              {editingLoan ? 'Update Loan' : 'Save & Disburse Loan'}
            </button>
          </>
        }
      >
        <form id="loan-entry-form" onSubmit={handleSaveLoan} className="space-y-6">
          {/* Blacklist / Defaulter Warning Banner */}
          {blacklistMatches.length > 0 && (
            <div className="p-3.5 rounded-2xl bg-rose-50 border border-rose-300 flex items-start gap-2.5 text-xs text-rose-900">
              <ShieldAlert className="w-5 h-5 text-rose-600 shrink-0 mt-0.5" />
              <div>
                <div className="font-extrabold">Blacklist / Defaulter Match Detected ({blacklistMatches.length})</div>
                {blacklistMatches.map((m) => (
                  <div key={m.id} className="mt-0.5 text-rose-800">
                    <strong>{m.name}</strong> ({m.phone || m.aadhaar || m.pan || m.regNo}) — {m.reason || 'Flagged defaulter'}
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Existing / New Customer Toggle */}
          {!editingLoan && (
            <div className="p-4 rounded-2xl bg-blue-50/70 border border-blue-200/80 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="text-xs font-bold text-blue-900">1. Customer Linkage</div>
                <div className="inline-flex bg-white p-1 rounded-xl border border-blue-200">
                  {[['existing', 'Existing Customer'], ['new', 'New Customer (Auto-Create ID)']].map(([val, label]) => (
                    <button
                      key={val}
                      type="button"
                      onClick={() => setForm({ ...form, customerMode: val })}
                      className={`px-3 py-1.5 text-xs font-semibold rounded-lg cursor-pointer ${
                        form.customerMode === val ? 'bg-blue-600 text-white' : 'text-slate-600'
                      }`}
                    >
                      {label}
                    </button>
                  ))}
                </div>
              </div>

              {form.customerMode === 'existing' ? (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  <Field label="Search Customer (ID / Name / Mobile)">
                    <input className={inputCls} placeholder="e.g. CUST-101, Rajeshwari, 98412..." value={custLookup} onChange={(e) => setCustLookup(e.target.value)} />
                  </Field>
                  <Field label="Select Linked Customer ID" required error={fieldErrors.customerId}>
                    <select className={inputCls} value={form.customerId} onChange={(e) => setForm({ ...form, customerId: e.target.value })} required>
                      <option value="">Choose customer ID</option>
                      {matchingCustomers.map((c) => (
                        <option key={c.id} value={c.id}>{c.id} · {c.fullName} ({c.phone})</option>
                      ))}
                    </select>
                  </Field>
                  {data.customers.find((customer) => customer.id === form.customerId) && (
                    <div className="md:col-span-2 rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs text-emerald-900">
                      Selected customer: <strong>{data.customers.find((customer) => customer.id === form.customerId).fullName}</strong>
                      {' · '}{data.customers.find((customer) => customer.id === form.customerId).phone}
                      {' · '}{[
                        data.customers.find((customer) => customer.id === form.customerId).state,
                        data.customers.find((customer) => customer.id === form.customerId).district,
                        data.customers.find((customer) => customer.id === form.customerId).city,
                        data.customers.find((customer) => customer.id === form.customerId).place,
                        data.customers.find((customer) => customer.id === form.customerId).area,
                      ].filter(Boolean).join(', ')}
                    </div>
                  )}
                </div>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <LanguageTextField label="Customer Full Name" value={form.newCustomer.fullName} onChange={(e) => setForm({ ...form, newCustomer: { ...form.newCustomer, fullName: e.target.value } })} required />
                  <Field label="Mobile Number" required error={fieldErrors.phone}>
                    <input className={inputCls} inputMode="numeric" maxLength={10} value={form.newCustomer.phone} onChange={(e) => setForm({ ...form, newCustomer: { ...form.newCustomer, phone: normalizeIndianMobile(e.target.value) } })} required />
                  </Field>
                  <Field label="Aadhaar (12 digits)" error={fieldErrors.aadhaar}>
                    <input className={inputCls} inputMode="numeric" maxLength={14} value={formatAadhaar(form.newCustomer.aadhaar)} onChange={(e) => setForm({ ...form, newCustomer: { ...form.newCustomer, aadhaar: e.target.value.replace(/\D/g, '').slice(0, 12) } })} />
                  </Field>
                  <Field label="PAN" error={fieldErrors.pan}>
                    <input className={inputCls} maxLength={10} value={form.newCustomer.pan} onChange={(e) => setForm({ ...form, newCustomer: { ...form.newCustomer, pan: normalizePan(e.target.value) } })} />
                  </Field>
                  <Field label="Occupation">
                    <input className={inputCls} value={form.newCustomer.occupation} onChange={(e) => setForm({ ...form, newCustomer: { ...form.newCustomer, occupation: e.target.value } })} />
                  </Field>
                  <div className="sm:col-span-3 grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <LocationFields
                      value={form.newCustomer}
                      locations={data.locations || []}
                      onChange={(location) => {
                        const match = data.locations.find((item) => item.state === location.state
                          && item.district === location.district && item.city === location.city
                          && (!location.place || item.place === location.place));
                        setForm((current) => ({
                          ...current,
                          ...(match ? { locationId: match.id } : {}),
                          newCustomer: { ...current.newCustomer, ...location },
                        }));
                      }}
                    />
                  </div>
                  <div className="sm:col-span-3">
                    <LanguageTextField label="Address" multiline rows={2} value={form.newCustomer.address} onChange={(e) => setForm({ ...form, newCustomer: { ...form.newCustomer, address: e.target.value } })} />
                  </div>
                </div>
              )}
            </div>
          )}

          {/* Branch / Agent / Dealer Linkage & Commission */}
          <div className="space-y-3">
            <div className="text-xs font-bold text-slate-800 border-b border-slate-100 pb-1">2. Branch, Agent & Dealer Referral Linkage</div>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
              <Field label="Branch ID">
                <select className={inputCls} value={form.branchId} onChange={(e) => setForm({ ...form, branchId: e.target.value })}>
                  {(data.branches || []).map((b) => <option key={b.id} value={b.id}>{b.id} · {b.code}</option>)}
                </select>
              </Field>
              <Field label="Location / Beat">
                <select className={inputCls} value={form.locationId} onChange={(e) => applyLocation(e.target.value)}>
                  {data.locations.map((l) => <option key={l.id} value={l.id}>{l.id} · {[l.district, l.city, l.place].filter(Boolean).join(' - ')}</option>)}
                </select>
              </Field>
              <Field label="Agent">
                <select className={inputCls} value={form.agentId || ''} onChange={(e) => setForm({
                  ...form,
                  agentId: e.target.value,
                  ...(!e.target.value && !form.dealerId ? { commissionAmount: 0, commissionPaid: 0 } : {}),
                })}>
                  <option value="">Direct / No Collections Staff</option>
                  {data.agents.map((a) => <option key={a.id} value={a.id}>{a.id} · {a.fullName}</option>)}
                </select>
              </Field>
              {!isMortgage && (
                <Field label="Assigned Employee / Staff">
                  <select
                    className={inputCls}
                    value={form.assignedEmployeeId || ''}
                    onChange={(e) => setForm({ ...form, assignedEmployeeId: e.target.value })}
                  >
                    <option value="">— Select Employee —</option>
                    {(data.users || []).filter((user) => !user.isLocked).map((user) => (
                      <option key={user.id} value={user.id}>{user.id} · {user.fullName}</option>
                    ))}
                  </select>
                </Field>
              )}
              {isMortgage && (
                <Field label="Dealer / Broker">
                  <select className={inputCls} value={form.dealerId || ''} onChange={(e) => setForm({
                    ...form,
                    dealerId: e.target.value,
                    ...(!e.target.value && !form.agentId ? { commissionAmount: 0, commissionPaid: 0 } : {}),
                  })}>
                    <option value="">Direct / No Dealer</option>
                    {data.dealers.map((d) => <option key={d.id} value={d.id}>{d.id} · {d.showroomName}</option>)}
                  </select>
                </Field>
              )}
            </div>
            {(form.agentId || form.dealerId) && <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
              <Field label="Commission Type">
                <select className={inputCls} value={form.commissionType} onChange={(e) => setForm({ ...form, commissionType: e.target.value, commissionAmount: autoCalcCommission(form.principalAmount, e.target.value, form.commissionRate) })}>
                  <option value="percentage">Auto % of Principal</option>
                  <option value="fixed">Manual Fixed ₹</option>
                </select>
              </Field>
              <Field label={form.commissionType === 'percentage' ? 'Commission %' : 'Manual Comm ₹'}>
                <input
                  type="number"
                  step="0.1"
                  className={inputCls}
                  value={form.commissionRate}
                  onChange={(e) => setForm({ ...form, commissionRate: e.target.value, commissionAmount: autoCalcCommission(form.principalAmount, form.commissionType, e.target.value) })}
                />
              </Field>
              <Field label="Commission Payable (₹)">
                <input type="number" className={inputCls} value={form.commissionAmount} onChange={(e) => setForm({ ...form, commissionAmount: e.target.value })} />
              </Field>
              <Field label="Commission Paid (₹)">
                <input type="number" className={inputCls} value={form.commissionPaid} onChange={(e) => setForm({ ...form, commissionPaid: e.target.value })} />
              </Field>
            </div>}
          </div>

          {/* Collateral & Loan Terms (NO Down Payment!) */}
          <div className="space-y-3">
            <div className="text-xs font-bold text-slate-800 border-b border-slate-100 pb-1">
              3. {isMortgage ? 'Mortgage Property & Loan Terms' : 'Vehicle & Loan Terms'}
            </div>
            {!isMortgage ? (
              <div className="space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="text-[11px] font-semibold text-slate-600">Select preset Brand / Model / Variant or switch to custom entry</div>
                  <button
                    type="button"
                    onClick={() => setCustomVehicle((v) => !v)}
                    className="text-[11px] font-bold text-blue-700 hover:underline cursor-pointer"
                  >
                    {customVehicle ? 'Use Preset Dropdowns' : '+ Enter Custom Vehicle'}
                  </button>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-3 lg:grid-cols-4 gap-3">
                  <Field label="Vehicle Condition" required>
                    <select className={inputCls} value={form.vehicleCondition} onChange={(e) => setForm({ ...form, vehicleCondition: e.target.value })} required>
                      <option value="NEW">New Vehicle</option>
                      <option value="USED">Used Vehicle</option>
                    </select>
                  </Field>
                  <Field label="Vehicle Type">
                    <select
                      className={inputCls}
                      value={form.vehicleType}
                      onChange={(e) => {
                        const vt = e.target.value;
                        const brands = getPresetBrands(vt);
                        const b = brands[0] || form.brand;
                        const models = getPresetModels(vt, b);
                        const m = models[0] || form.model;
                        const variants = getPresetVariants(vt, b, m);
                        setForm({ ...form, vehicleType: vt, brand: customVehicle ? form.brand : b, model: customVehicle ? form.model : m, variant: customVehicle ? form.variant : (variants[0] || '') });
                      }}
                    >
                      {VEHICLE_TYPES.map((vt) => <option key={vt} value={vt}>{vt}</option>)}
                    </select>
                  </Field>
                  {customVehicle ? (
                    <>
                      <Field label="Brand" required><input className={inputCls} value={form.brand} onChange={(e) => setForm({ ...form, brand: e.target.value })} required /></Field>
                      <Field label="Model" required><input className={inputCls} value={form.model} onChange={(e) => setForm({ ...form, model: e.target.value })} required /></Field>
                      <Field label="Variant"><input className={inputCls} value={form.variant} onChange={(e) => setForm({ ...form, variant: e.target.value })} /></Field>
                    </>
                  ) : (
                    <>
                      <Field label="Brand" required>
                        <select
                          className={inputCls}
                          value={form.brand}
                          onChange={(e) => {
                            const b = e.target.value;
                            const models = getPresetModels(form.vehicleType, b);
                            const m = models[0] || '';
                            const variants = getPresetVariants(form.vehicleType, b, m);
                            setForm({ ...form, brand: b, model: m, variant: variants[0] || '' });
                          }}
                        >
                          {Array.from(new Set([
                            ...getPresetBrands(form.vehicleType),
                            ...(data.vehicleCatalog || []).filter((c) => c.type === form.vehicleType).map((c) => c.brand),
                            form.brand,
                          ].filter(Boolean))).map((b) => <option key={b} value={b}>{b}</option>)}
                        </select>
                      </Field>
                      <Field label="Model" required>
                        <select
                          className={inputCls}
                          value={form.model}
                          onChange={(e) => {
                            const m = e.target.value;
                            const variants = getPresetVariants(form.vehicleType, form.brand, m);
                            setForm({ ...form, model: m, variant: variants[0] || '' });
                          }}
                        >
                          {Array.from(new Set([
                            ...getPresetModels(form.vehicleType, form.brand),
                            ...(data.vehicleCatalog || []).filter((c) => c.type === form.vehicleType && c.brand === form.brand).map((c) => c.model),
                            form.model,
                          ].filter(Boolean))).map((m) => <option key={m} value={m}>{m}</option>)}
                        </select>
                      </Field>
                      <Field label="Variant">
                        <select
                          className={inputCls}
                          value={form.variant}
                          onChange={(e) => setForm({ ...form, variant: e.target.value })}
                        >
                          {Array.from(new Set([
                            ...getPresetVariants(form.vehicleType, form.brand, form.model),
                            ...(data.vehicleCatalog || []).filter((c) => c.type === form.vehicleType && c.brand === form.brand && c.model === form.model).map((c) => c.variant),
                            form.variant,
                          ].filter(Boolean))).map((v) => <option key={v} value={v}>{v}</option>)}
                        </select>
                      </Field>
                    </>
                  )}
                  <Field label="Reg Number" required error={fieldErrors.regNo}>
                    <input
                      className={inputCls}
                      value={form.regNo}
                      onChange={(e) => setForm({ ...form, regNo: formatVehicleRegistration(e.target.value) })}
                      onBlur={() => setFieldErrors((current) => ({
                        ...current,
                        regNo: validateVehicleRegistration(form.regNo, data.settings?.vehicleRegistrationFormats),
                      }))}
                      placeholder="TN-09-AB-1234"
                      required
                    />
                  </Field>
                  <Field label="Chassis No"><input className={inputCls} value={form.chassisNo} onChange={(e) => setForm({ ...form, chassisNo: e.target.value })} /></Field>
                  <Field label="Engine No"><input className={inputCls} value={form.engineNo} onChange={(e) => setForm({ ...form, engineNo: e.target.value })} /></Field>
                  <Field label="Valuation (₹)"><input type="number" className={inputCls} value={form.valuation} onChange={(e) => setForm({ ...form, valuation: e.target.value })} /></Field>
                  <Field label="Duplicate Key">
                    <select className={inputCls} value={form.duplicateKeySubmitted ? 'yes' : 'no'} onChange={(e) => setForm({ ...form, duplicateKeySubmitted: e.target.value === 'yes' })}>
                      <option value="no">Pending</option><option value="yes">Received</option>
                    </select>
                  </Field>
                </div>
                <div className={`rounded-xl border p-4 space-y-3 ${form.vehicleCondition === 'USED' ? 'bg-amber-50/70 border-amber-200' : 'bg-blue-50/70 border-blue-200'}`}>
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className={`text-xs font-bold ${form.vehicleCondition === 'USED' ? 'text-amber-900' : 'text-blue-900'}`}>
                      {form.vehicleCondition === 'USED' ? 'Used Vehicle Details' : 'New Vehicle Details'}
                    </div>
                    <Field label={form.vehicleCondition === 'USED' ? 'Broker / Showroom' : 'Dealer / Showroom'}>
                      <select className={`${inputCls} min-w-48`} value={form.dealerId || ''} onChange={(e) => setForm({ ...form, dealerId: e.target.value })}>
                        <option value="">Direct / No Dealer</option>
                        {data.dealers.map((dealer) => <option key={dealer.id} value={dealer.id}>{dealer.showroomName} · {dealer.id}</option>)}
                      </select>
                    </Field>
                  </div>
                  {form.vehicleCondition === 'NEW' ? (
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                      <Field label="Proforma Invoice No"><input className={inputCls} value={form.proformaInvoiceNo} onChange={(e) => setForm({ ...form, proformaInvoiceNo: e.target.value })} /></Field>
                      <Field label="Ex-Showroom Price (₹)"><input type="number" min="0" step="0.01" className={inputCls} value={form.exShowroomPrice} onChange={(e) => setForm({ ...form, exShowroomPrice: e.target.value })} /></Field>
                      <Field label="On-Road Price (₹)"><input type="number" min="0" step="0.01" className={inputCls} value={form.onRoadPrice} onChange={(e) => setForm({ ...form, onRoadPrice: e.target.value })} /></Field>
                      <Field label="Road Tax / Registration (₹)"><input type="number" min="0" step="0.01" className={inputCls} value={form.roadTaxRegAmount} onChange={(e) => setForm({ ...form, roadTaxRegAmount: e.target.value })} /></Field>
                      <Field label="Down Payment (₹)"><input type="number" min="0" step="0.01" className={inputCls} value={form.downPayment} onChange={(e) => setForm({ ...form, downPayment: e.target.value })} /></Field>
                      <Field label="Expected Delivery Date"><input type="date" className={inputCls} value={form.expectedDeliveryDate} onChange={(e) => setForm({ ...form, expectedDeliveryDate: e.target.value })} /></Field>
                    </div>
                  ) : (
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                      <LanguageTextField label="Previous Owner" value={form.previousOwner} onChange={(e) => setForm({ ...form, previousOwner: e.target.value })} />
                      <Field label="RC No"><input className={inputCls} value={form.rcNo} onChange={(e) => setForm({ ...form, rcNo: e.target.value })} /></Field>
                      <Field label="RC Date"><input type="date" className={inputCls} value={form.rcDate} onChange={(e) => setForm({ ...form, rcDate: e.target.value })} /></Field>
                      <Field label="Manufacturing Year"><input type="number" min="0" step="1" className={inputCls} value={form.mfgYear} onChange={(e) => setForm({ ...form, mfgYear: e.target.value, year: e.target.value })} /></Field>
                      <Field label="Odometer (KM)"><input type="number" min="0" step="1" className={inputCls} value={form.odometerKm} onChange={(e) => setForm({ ...form, odometerKm: e.target.value })} /></Field>
                      <Field label="Market Valuation (₹)"><input type="number" min="0" step="0.01" className={inputCls} value={form.marketValuation} onChange={(e) => setForm({ ...form, marketValuation: e.target.value })} /></Field>
                      <Field label="LTV (%)"><input type="number" min="0" step="0.01" className={inputCls} value={form.ltvPct} onChange={(e) => setForm({ ...form, ltvPct: e.target.value })} /></Field>
                      <Field label="FC Expiry"><input type="date" className={inputCls} value={form.fcExpiry} onChange={(e) => setForm({ ...form, fcExpiry: e.target.value })} /></Field>
                      <Field label="Permit Expiry"><input type="date" className={inputCls} value={form.permitExpiry} onChange={(e) => setForm({ ...form, permitExpiry: e.target.value })} /></Field>
                      <Field label="Hypothecation Status">
                        <select className={inputCls} value={form.hypothecationStatus} onChange={(e) => setForm({ ...form, hypothecationStatus: e.target.value })}>
                          <option value="pending">Pending</option><option value="active">Active</option><option value="cleared">Cleared</option>
                        </select>
                      </Field>
                      <Field label="NOC Status">
                        <select className={inputCls} value={form.nocStatus} onChange={(e) => setForm({ ...form, nocStatus: e.target.value })}>
                          <option value="pending">Pending</option><option value="received">Received</option><option value="not_required">Not Required</option>
                        </select>
                      </Field>
                      <Field label="Broker Payout (₹)"><input type="number" min="0" step="0.01" className={inputCls} value={form.brokerPayout} onChange={(e) => setForm({ ...form, brokerPayout: e.target.value })} /></Field>
                      <Field label="Seller Payout (₹)"><input type="number" min="0" step="0.01" className={inputCls} value={form.sellerPayout} onChange={(e) => setForm({ ...form, sellerPayout: e.target.value })} /></Field>
                    </div>
                  )}
                </div>
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-3 lg:grid-cols-4 gap-3">
                <Field label="Property Type" required><input className={inputCls} value={form.propertyType} onChange={(e) => setForm({ ...form, propertyType: e.target.value })} required /></Field>
                <Field label="Patta No" required><input className={inputCls} value={form.pattaNo} onChange={(e) => setForm({ ...form, pattaNo: e.target.value })} required /></Field>
                <Field label="Chitta No"><input className={inputCls} value={form.chittaNo} onChange={(e) => setForm({ ...form, chittaNo: e.target.value })} /></Field>
                <Field label="Doc / Deed No" required><input className={inputCls} value={form.docNo} onChange={(e) => setForm({ ...form, docNo: e.target.value })} required /></Field>
                <Field label="Survey No"><input className={inputCls} value={form.surveyNo} onChange={(e) => setForm({ ...form, surveyNo: e.target.value })} /></Field>
                <Field label="Market Value (₹)"><input type="number" className={inputCls} value={form.marketValue} onChange={(e) => setForm({ ...form, marketValue: e.target.value })} /></Field>
                <Field label="Guideline Value (₹)"><input type="number" className={inputCls} value={form.guidelineValue} onChange={(e) => setForm({ ...form, guidelineValue: e.target.value })} /></Field>
                <Field label="Doc Handover">
                  <select className={inputCls} value={form.docHandoverStatus} onChange={(e) => setForm({ ...form, docHandoverStatus: e.target.value })}>
                    <option value="pending">Pending</option><option value="received">Received</option>
                  </select>
                </Field>
              </div>
            )}

            {isMortgage && (
              <div className="p-3.5 rounded-xl bg-violet-50/70 border border-violet-200 flex flex-wrap items-center justify-between gap-3">
                <div>
                  <div className="text-xs font-bold text-violet-900">Mortgage Repayment Mode</div>
                  <div className="text-[11px] text-violet-700">Choose standard EMI or monthly Interest-Only with principal settled on maturity</div>
                </div>
                <div className="inline-flex bg-white p-1 rounded-xl border border-violet-200">
                  {[['emi', 'EMI (Principal + Interest)'], ['interest_only', 'Interest-Only']].map(([val, label]) => (
                    <button
                      key={val}
                      type="button"
                      onClick={() => setForm({ ...form, repaymentType: val })}
                      className={`px-3 py-1.5 text-xs font-semibold rounded-lg cursor-pointer ${
                        form.repaymentType === val ? 'bg-violet-600 text-white' : 'text-slate-600'
                      }`}
                    >
                      {label}
                    </button>
                  ))}
                </div>
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-3 lg:grid-cols-7 gap-3">
              <Field label="Loan Principal (₹)" required><input type="number" className={inputCls} value={form.principalAmount} onChange={(e) => setForm({ ...form, principalAmount: e.target.value, commissionAmount: autoCalcCommission(e.target.value, form.commissionType, form.commissionRate) })} required /></Field>
              <Field label="Interest Method">
                <select className={inputCls} value={form.interestType} onChange={(e) => setForm({ ...form, interestType: e.target.value })}>
                  <option value="flat">Flat</option><option value="reducing">Reducing</option>
                </select>
              </Field>
              <Field label="Interest Timing" hint="Pre deducts interest upfront">
                <select className={inputCls} value={form.interestTiming || 'post'} onChange={(e) => setForm({ ...form, interestTiming: e.target.value })}>
                  <option value="post">Post-Interest (With EMI)</option>
                  <option value="pre">Pre-Interest (Upfront)</option>
                </select>
              </Field>
              {form.interestTiming === 'pre' && (
                <Field label="One-Month Pre-Interest" hint={`Blank uses ${formatINR(previewCalc?.preInterestDeducted || 0)} from annual rate`}>
                  <input type="number" min="0" step="0.01" className={inputCls} value={form.preInterestAmount} onChange={(e) => setForm({ ...form, preInterestAmount: e.target.value })} />
                </Field>
              )}
              <Field label="Annual Interest % (p.a.)" hint={`= ${annualToMonthlyRate(form.annualInterestRate)}% / mo`}>
                <input type="number" step="0.25" className={inputCls} value={form.annualInterestRate} onChange={(e) => setForm({ ...form, annualInterestRate: e.target.value })} />
              </Field>
              <Field label="Tenure (Months)"><input type="number" className={inputCls} value={form.tenure} onChange={(e) => setForm({ ...form, tenure: e.target.value })} /></Field>
              <Field label="Processing Fee ₹"><input type="number" className={inputCls} value={form.processingFee} onChange={(e) => setForm({ ...form, processingFee: e.target.value })} /></Field>
              <Field label="Doc Fee ₹"><input type="number" className={inputCls} value={form.docFee} onChange={(e) => setForm({ ...form, docFee: e.target.value })} /></Field>
            </div>

            {/* Disbursement Mode: Cash / Bank / Split */}
            <div className="p-3.5 rounded-xl bg-indigo-50/60 border border-indigo-200 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <div className="text-xs font-bold text-indigo-900">Disbursement / Payment Mode</div>
                  <div className="text-[11px] text-indigo-700">Cash, Bank, or Split (Cash + Bank must equal the Net Disbursement)</div>
                </div>
                <div className="inline-flex bg-white p-1 rounded-xl border border-indigo-200">
                  {[['cash', 'Cash'], ['bank', 'Bank'], ['split', 'Split (Cash+Bank)']].map(([val, lbl]) => (
                    <button
                      key={val}
                      type="button"
                      onClick={() => {
                        const p = currentDisbursementAmount;
                        const half = Math.floor(p / 2);
                        setForm({
                          ...form,
                          disbursementMode: val,
                          disbursedCashAmount: val === 'split' && form.disbursedCashAmount === '' ? String(half) : form.disbursedCashAmount,
                          disbursedBankAmount: val === 'split' && form.disbursedBankAmount === '' ? String(roundMoney(p - half)) : form.disbursedBankAmount,
                        });
                      }}
                      className={`px-3 py-1 text-xs font-semibold rounded-lg cursor-pointer ${
                        form.disbursementMode === val ? 'bg-indigo-600 text-white' : 'text-slate-600'
                      }`}
                    >
                      {lbl}
                    </button>
                  ))}
                </div>
              </div>
              {form.disbursementMode === 'split' && (() => {
                const sc = validateSplitAmounts('split', currentDisbursementAmount, form.disbursedCashAmount, form.disbursedBankAmount);
                return (
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 items-end">
                    <Field label="Disbursed Cash (₹)" required>
                      <input
                        type="number"
                        className={inputCls}
                        value={form.disbursedCashAmount}
                        onChange={(e) => {
                          const v = e.target.value;
                          const p = currentDisbursementAmount;
                          setForm({
                            ...form,
                            disbursedCashAmount: v,
                            disbursedBankAmount: v !== '' ? String(Math.max(0, roundMoney(p - Number(v)))) : form.disbursedBankAmount,
                          });
                        }}
                      />
                    </Field>
                    <Field label="Disbursed Bank (₹)" required>
                      <input type="number" className={inputCls} value={form.disbursedBankAmount} onChange={(e) => setForm({ ...form, disbursedBankAmount: e.target.value })} />
                    </Field>
                    <div className={`text-xs font-mono font-semibold pb-2 ${sc.valid ? 'text-emerald-700' : 'text-rose-700'}`}>
                      {sc.valid ? `Balanced: ${formatINR(currentDisbursementAmount)}` : sc.error}
                    </div>
                  </div>
                );
              })()}
            </div>

            {/* Live Loan Summary Card */}
            {previewCalc && (
              <div className="p-4 rounded-2xl bg-gradient-to-r from-blue-50 via-white to-emerald-50 border border-blue-200 space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="text-xs font-extrabold text-slate-800 uppercase tracking-wide">
                    Live Loan Summary · {form.interestTiming === 'pre' ? 'Pre-Interest (Deducted Upfront)' : 'Post-Interest (Accrued with EMI)'}
                  </div>
                  {form.interestTiming === 'pre' && (
                    <span className="text-[11px] font-mono font-bold text-amber-800 bg-amber-100 px-2.5 py-0.5 rounded-lg">
                      Upfront Interest Deducted: {formatINR(previewCalc.preInterestDeducted)}
                    </span>
                  )}
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-2.5 text-xs">
                  <div className="p-2.5 rounded-xl bg-white border border-slate-200">
                    <div className="text-[10.5px] text-slate-500">Sanctioned Principal</div>
                    <div className="font-mono font-extrabold text-slate-900">{formatINR(form.principalAmount)}</div>
                  </div>
                  <div className="p-2.5 rounded-xl bg-white border border-slate-200">
                    <div className="text-[10.5px] text-slate-500">Net Disbursement</div>
                    <div className="font-mono font-extrabold text-indigo-700">{formatINR(previewCalc.netDisbursedAmount)}</div>
                  </div>
                  <div className="p-2.5 rounded-xl bg-white border border-slate-200">
                    <div className="text-[10.5px] text-slate-500">Processing + Doc Fees</div>
                    <div className="font-mono font-extrabold text-rose-700">{formatINR(previewCalc.processingFee + previewCalc.docFee)}</div>
                  </div>
                  <div className="p-2.5 rounded-xl bg-white border border-slate-200">
                    <div className="text-[10.5px] text-slate-500">Interest % (Yr / Mo)</div>
                    <div className="font-mono font-extrabold text-blue-700">{form.annualInterestRate}% / {annualToMonthlyRate(form.annualInterestRate)}%</div>
                  </div>
                  <div className="p-2.5 rounded-xl bg-white border border-slate-200">
                    <div className="text-[10.5px] text-slate-500">Total Interest</div>
                    <div className="font-mono font-extrabold text-amber-700">{formatINR(previewCalc.totalInterest)}</div>
                  </div>
                  <div className="p-2.5 rounded-xl bg-white border border-slate-200">
                    <div className="text-[10.5px] text-slate-500">Total Payable / Due</div>
                    <div className="font-mono font-extrabold text-emerald-700">{formatINR(previewCalc.totalPayable)}</div>
                  </div>
                  <div className="p-2.5 rounded-xl bg-blue-600 text-white">
                    <div className="text-[10.5px] text-blue-100">{isMortgage && form.repaymentType === 'interest_only' ? 'Monthly Interest' : 'Monthly EMI'}</div>
                    <div className="font-mono font-extrabold">{formatINRExact(previewCalc.emiAmount)}</div>
                  </div>
                </div>
                <div className="rounded-xl border border-blue-100 bg-white/90 px-3 py-2 text-[11px] text-slate-600">
                  Net given = Principal {formatINR(form.principalAmount)} − Pre-interest {formatINR(previewCalc.preInterestDeducted)} − Processing fee {formatINR(previewCalc.processingFee)} − Doc fee {formatINR(previewCalc.docFee)} = <strong className="text-blue-800">{formatINR(previewCalc.netDisbursedAmount)}</strong>.
                  {' '}Penalty rule: {form.penaltyType === 'fixed' ? formatINR(form.penaltyRate) : `${Number(form.penaltyRate) || 0}%`} on overdue installments; it is not deducted at disbursement.
                </div>
                <div className="overflow-hidden rounded-xl border border-blue-100 bg-white">
                  <div className="flex flex-wrap items-center justify-between gap-2 border-b border-blue-100 bg-blue-50/70 px-3 py-2">
                    <div>
                      <div className="text-xs font-bold text-slate-800">EMI Schedule Preview</div>
                      <div className="text-[10px] text-slate-500">Principal stays fixed at loan principal ÷ {previewCalc.tenure}; editing EMI adjusts interest only.</div>
                    </div>
                  </div>
                  <div className="max-h-64 overflow-auto">
                    <table className="w-full min-w-[650px] text-xs">
                      <thead className="sticky top-0 z-10 bg-white text-left text-slate-500 shadow-sm">
                        <tr>
                          <th className="px-3 py-2 font-semibold">Month</th>
                          <th className="px-3 py-2 font-semibold">Due Date</th>
                          <th className="px-3 py-2 text-right font-semibold">Principal</th>
                          <th className="px-3 py-2 text-right font-semibold">Interest</th>
                          <th className="px-3 py-2 text-right font-semibold">Penalty</th>
                          <th className="px-3 py-2 text-right font-semibold">EMI Amount</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {previewCalc.schedule.map((row) => (
                          <tr key={row.installmentNo} className="hover:bg-blue-50/40">
                            <td className="px-3 py-1.5 font-mono text-slate-600">{row.installmentNo}</td>
                            <td className="px-3 py-1.5 font-mono text-slate-500">{row.dueDate}</td>
                            <td className="px-3 py-1.5 text-right font-mono">{formatINRExact(row.principalComponent)}</td>
                            <td className="px-3 py-1.5 text-right font-mono text-amber-700">{formatINRExact(row.interestComponent)}</td>
                            <td className="px-3 py-1.5 text-right font-mono text-rose-700">{formatINRExact(row.penaltyAmount || 0)}</td>
                            <td className="px-3 py-1.5 text-right">
                              <input
                                type="text"
                                inputMode="decimal"
                                aria-label={`EMI amount for month ${row.installmentNo}`}
                                value={Object.prototype.hasOwnProperty.call(emiDrafts, String(row.installmentNo))
                                  ? emiDrafts[String(row.installmentNo)]
                                  : (Object.prototype.hasOwnProperty.call(form.emiOverrides || {}, String(row.installmentNo))
                                    ? form.emiOverrides[String(row.installmentNo)]
                                    : row.emiAmount)}
                                onChange={(event) => {
                                  const value = event.target.value;
                                  if (!/^\d*\.?\d*$/.test(value)) return;
                                  setEmiDrafts((current) => ({ ...current, [String(row.installmentNo)]: value }));
                                  if (value === '' || (Number.isFinite(Number(value)) && Number(value) >= row.principalComponent)) {
                                    setForm((current) => ({
                                      ...current,
                                      emiOverrides: { ...(current.emiOverrides || {}), [String(row.installmentNo)]: value },
                                    }));
                                  }
                                }}
                                onBlur={() => {
                                  const key = String(row.installmentNo);
                                  if (!Object.prototype.hasOwnProperty.call(emiDrafts, key)) return;
                                  const value = emiDrafts[key];
                                  if (value !== '' && (!Number.isFinite(Number(value)) || Number(value) < row.principalComponent)) {
                                    onToast(`EMI cannot be less than fixed principal ${formatINRExact(row.principalComponent)}.`, 'error');
                                    setEmiDrafts((current) => { const next = { ...current }; delete next[key]; return next; });
                                    return;
                                  }
                                  setForm((current) => {
                                    const nextOverrides = { ...(current.emiOverrides || {}) };
                                    nextOverrides[key] = value;
                                    return { ...current, emiOverrides: nextOverrides };
                                  });
                                  setEmiDrafts((current) => { const next = { ...current }; delete next[key]; return next; });
                                }}
                                className="w-28 rounded-lg border border-slate-200 px-2 py-1 text-right font-mono font-bold text-blue-800 focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-100 disabled:bg-slate-50"
                              />
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              </div>
            )}

            {!isMortgage && (
              <div className="p-4 rounded-xl bg-cyan-50/60 border border-cyan-200 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="text-xs font-bold text-cyan-900">Insurance Policy Tracking</div>
                  <div className="text-xs font-mono font-bold text-emerald-700">
                    Margin / Profit: {formatINRExact(insurancePreview.margin)}
                  </div>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                  <Field label="Insurer Name"><input className={inputCls} value={form.insuranceCompany} onChange={(e) => setForm({ ...form, insuranceCompany: e.target.value })} /></Field>
                  <Field label="Policy No"><input className={inputCls} value={form.insurancePolicyNo} onChange={(e) => setForm({ ...form, insurancePolicyNo: e.target.value })} placeholder="POL-2026-XXXX" /></Field>
                  <Field label="Policy Start Date"><input type="date" className={inputCls} value={form.insuranceStartDate} onChange={(e) => setForm({ ...form, insuranceStartDate: e.target.value })} /></Field>
                  <Field label="Policy Expiry Date"><input type="date" className={inputCls} value={form.insuranceExpiry} onChange={(e) => setForm({ ...form, insuranceExpiry: e.target.value })} /></Field>
                  {form.vehicleCondition === 'NEW' && (
                    <Field label="FC Expiry Date"><input type="date" className={inputCls} value={form.fcExpiry || ''} onChange={(e) => setForm({ ...form, fcExpiry: e.target.value })} /></Field>
                  )}
                  <Field label="Collected from Customer (₹)"><input type="number" className={inputCls} value={form.insuranceCollected} onChange={(e) => setForm({ ...form, insuranceCollected: e.target.value })} /></Field>
                  <Field label="Actual Spend Paid (₹)"><input type="number" className={inputCls} value={form.insurancePaid} onChange={(e) => setForm({ ...form, insurancePaid: e.target.value })} /></Field>
                  <div className="p-2.5 rounded-xl bg-white border border-cyan-200 flex flex-col justify-center">
                    <div className="text-[10.5px] font-semibold text-slate-500">Insurance Margin</div>
                    <div className={`text-base font-extrabold font-mono ${insurancePreview.margin >= 0 ? 'text-emerald-700' : 'text-rose-700'}`}>
                      {formatINRExact(insurancePreview.margin)}
                    </div>
                  </div>
                  <ImageUploadBox
                    label="Policy Copy"
                    hint="Upload PDF/Image"
                    value={form.media.insurancePolicyCopy}
                    onChange={(v) => setForm({ ...form, media: { ...form.media, insurancePolicyCopy: v } })}
                  />
                </div>
              </div>
            )}

            {/* Penalty / OD Interest Toggle (% or ₹) */}
            <div className="p-3.5 rounded-xl bg-amber-50/70 border border-amber-200 flex flex-wrap items-end gap-3">
              <div className="space-y-1">
                <span className="text-xs font-bold text-amber-900 block">Penalty / OD Interest Mode</span>
                <div className="inline-flex bg-white p-1 rounded-xl border border-amber-200">
                  {[['percentage', '% (Percentage)'], ['fixed', '₹ (Fixed Amount)']].map(([val, label]) => (
                    <button
                      key={val}
                      type="button"
                      onClick={() => setForm({ ...form, penaltyType: val })}
                      className={`px-3 py-1 text-xs font-semibold rounded-lg cursor-pointer ${
                        form.penaltyType === val ? 'bg-amber-500 text-white' : 'text-slate-600'
                      }`}
                    >
                      {label}
                    </button>
                  ))}
                </div>
              </div>
              <div className="w-40">
                <Field label={form.penaltyType === 'fixed' ? 'Fixed Penalty (₹)' : 'Penalty Rate (%)'}>
                  <input type="number" step="0.1" className={inputCls} value={form.penaltyRate} onChange={(e) => setForm({ ...form, penaltyRate: e.target.value })} />
                </Field>
              </div>
            </div>
          </div>

          {/* Co-Applicant KYC */}
          <div className="space-y-3">
            <div className="text-xs font-bold text-slate-800 border-b border-slate-100 pb-1">4. Co-Applicant Basic KYC Details</div>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
              <LanguageTextField label="Co-Applicant Name" value={form.coApplicant.name} onChange={(e) => setForm({ ...form, coApplicant: { ...form.coApplicant, name: e.target.value } })} />
              <Field label="Co-Applicant Mobile" error={fieldErrors.coApplicantPhone}><input className={inputCls} inputMode="numeric" maxLength={10} value={form.coApplicant.phone} onChange={(e) => setForm({ ...form, coApplicant: { ...form.coApplicant, phone: normalizeIndianMobile(e.target.value) } })} /></Field>
              <Field label="Relation"><input className={inputCls} value={form.coApplicant.relation} onChange={(e) => setForm({ ...form, coApplicant: { ...form.coApplicant, relation: e.target.value } })} /></Field>
              <Field label="Aadhaar / PAN"><input className={inputCls} value={form.coApplicant.aadhaarPan} onChange={(e) => setForm({ ...form, coApplicant: { ...form.coApplicant, aadhaarPan: e.target.value } })} /></Field>
              <div className="sm:col-span-2 lg:col-span-4">
                <LanguageTextField label="Co-Applicant Address" multiline rows={2} value={form.coApplicant.address} onChange={(e) => setForm({ ...form, coApplicant: { ...form.coApplicant, address: e.target.value } })} />
              </div>
            </div>
          </div>

          {/* Media, Thumb Scan & Digital Signature */}
          <div className="space-y-3">
            <div className="text-xs font-bold text-slate-800 border-b border-slate-100 pb-1">5. Media, KYC Images, Thumb Scan & Digital Signature</div>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
              <ImageUploadBox label="Customer Image" value={form.media.customerPhoto} onChange={(v) => setForm({ ...form, media: { ...form.media, customerPhoto: v } })} />
              {!isMortgage && (
                <>
                  <ImageUploadBox label="Vehicle Image" value={form.media.vehiclePhoto} onChange={(v) => setForm({ ...form, media: { ...form.media, vehiclePhoto: v } })} />
                  <ImageUploadBox label="RC Book Image" value={form.media.rcBookPhoto} onChange={(v) => setForm({ ...form, media: { ...form.media, rcBookPhoto: v } })} />
                </>
              )}
              <ImageUploadBox label="Thumb Scan" hint="Upload / Capture Print" value={form.media.thumbScan} onChange={(v) => setForm({ ...form, media: { ...form.media, thumbScan: v } })} />
            </div>
            <SignaturePad value={form.media.signature} onChange={(v) => setForm({ ...form, media: { ...form.media, signature: v } })} />
          </div>
        </form>
      </Modal>

      <ConfirmModal
        open={Boolean(deleteTarget)}
        title="Delete Loan Account"
        message={`Are you sure you want to permanently delete loan ${deleteTarget?.loanNo} (${deleteTarget?.id})?`}
        onCancel={() => setDeleteTarget(null)}
        onConfirm={handleDeleteLoan}
      />
    </div>
  );
}

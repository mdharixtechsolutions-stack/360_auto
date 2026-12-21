import { calculateLoanSchedule, roundMoney } from '../lib/financeEngine.js';
import { getRequestScope } from '../lib/requestScope.js';

const FULL_PERMS = { view: true, create: true, edit: true, delete: true, approve: true };
const READ_ONLY = { view: true, create: false, edit: false, delete: false, approve: false };
const NO_ACCESS = { view: false, create: false, edit: false, delete: false, approve: false };

function todayOffset(days = 0) {
  const d = new Date();
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

function buildSeededLoan({
  id,
  loanNo,
  loanType = 'vehicle',
  branchId = 'BR-1',
  customerId,
  locationId,
  agentId,
  dealerId = null,
  vehicle = null,
  mortgage = null,
  principalAmount,
  interestType = 'flat',
  interestTiming = 'post',
  repaymentType = 'emi',
  annualInterestRate,
  tenure,
  frequency = 'monthly',
  processingFee = 0,
  processingFeePct = null,
  docFee = 0,
  penaltyType = 'percentage',
  penaltyRate = 2,
  commissionType = 'percentage',
  commissionAmount = 0,
  commissionPaid = 0,
  coApplicant = null,
  disbursementDate,
  firstEmiDate,
  paidInstallments = 0,
  odPenaltyDue = 0,
  bounceChargesDue = 0,
  dpdDays = 0,
  status = 'active',
  nocNo = null,
  missingDocs = [],
}) {
  const calc = calculateLoanSchedule({
    principal: principalAmount,
    annualRate: annualInterestRate,
    tenure,
    frequency,
    interestType,
    interestTiming,
    repaymentType,
    firstEmiDate,
  });

  const schedule = calc.schedule.map((row) => {
    if (row.installmentNo <= paidInstallments) {
      return { ...row, status: 'paid', paidPrincipal: row.principalComponent, paidInterest: row.interestComponent, paidAt: row.dueDate };
    }
    if (row.installmentNo === paidInstallments + 1 && dpdDays > 0) {
      return { ...row, status: 'overdue' };
    }
    if (row.installmentNo === paidInstallments + 1 && status === 'active') {
      return { ...row, status: 'due' };
    }
    return row;
  });

  const paidPrincipal = roundMoney(schedule.reduce((s, r) => s + r.paidPrincipal, 0));
  const paidInterest = roundMoney(schedule.reduce((s, r) => s + r.paidInterest, 0));

  return {
    id,
    loanNo,
    loanType,
    branchId,
    customerId,
    locationId,
    agentId,
    dealerId,
    vehicle,
    mortgage,
    principalAmount,
    interestType,
    interestTiming: calc.interestTiming,
    preInterestDeducted: calc.preInterestDeducted,
    netDisbursedAmount: calc.netDisbursedAmount,
    repaymentType,
    annualInterestRate,
    tenure,
    frequency,
    emiAmount: calc.emiAmount,
    totalInterest: calc.totalInterest,
    totalPayable: calc.totalPayable,
    processingFee,
    processingFeePct: processingFeePct ?? (principalAmount > 0 ? roundMoney((processingFee / principalAmount) * 100) : 0),
    docFee,
    penaltyType,
    penaltyRate,
    commissionType,
    commissionAmount,
    commissionPaid,
    coApplicant: coApplicant || { name: '', phone: '', relation: 'Spouse', aadhaarPan: '', address: '' },
    media: {
      customerPhoto: null,
      vehiclePhoto: null,
      rcBookPhoto: null,
      thumbScan: null,
      signature: null,
      insurancePolicyCopy: null,
    },
    outstandingPrincipal: roundMoney(Math.max(0, principalAmount - paidPrincipal)),
    outstandingInterest: roundMoney(Math.max(0, calc.totalInterest - paidInterest)),
    odPenaltyDue,
    bounceChargesDue,
    advanceBalance: 0,
    dpdDays,
    status,
    disbursementDate,
    firstEmiDate,
    maturityDate: calc.maturityDate,
    nocNo,
    missingDocs,
    schedule,
    createdAt: `${disbursementDate}T09:30:00Z`,
  };
}

function buildInitialSeed() {
  const loans = [
    buildSeededLoan({
      id: 'LN-1001', loanNo: 'VL/2026/0001', loanType: 'vehicle', branchId: 'BR-1',
      customerId: 'CUST-101', locationId: 'LOC-1', agentId: 'AGT-1', dealerId: 'DLR-1',
      vehicle: {
        type: '4W', brand: 'Maruti Suzuki', model: 'Swift', variant: 'ZXI AMT', year: 2025,
        regNo: 'TN-09-DK-4412', chassisNo: 'MBHCZC63S00114412', engineNo: 'K12N4412881', rtoCode: 'TN-09',
        valuation: 760000, duplicateKeySubmitted: true, rcStatus: 'received', hpStatus: 'endorsed',
        insuranceCompany: 'HDFC ERGO', insurancePolicyNo: 'POL-2025-88412', insuranceStartDate: todayOffset(-347), insuranceExpiry: todayOffset(18),
        insuranceCollected: 18500, insurancePaid: 15200, insuranceMargin: 3300,
      },
      principalAmount: 550000, interestType: 'reducing', annualInterestRate: 13.5,
      tenure: 36, frequency: 'monthly', processingFee: 8250, docFee: 2500,
      penaltyType: 'percentage', penaltyRate: 2.0, commissionType: 'percentage', commissionAmount: 11000, commissionPaid: 11000,
      coApplicant: { name: 'Sundaram Pillai', phone: '9841200199', relation: 'Spouse', aadhaarPan: 'XXXX-XXXX-8812', address: '14 Gandhi Nagar, Velachery, Chennai' },
      disbursementDate: todayOffset(-180), firstEmiDate: todayOffset(-150), paidInstallments: 5,
      status: 'active', missingDocs: [],
    }),
    buildSeededLoan({
      id: 'LN-1002', loanNo: 'VL/2026/0002', loanType: 'vehicle', branchId: 'BR-1',
      customerId: 'CUST-102', locationId: 'LOC-1', agentId: 'AGT-1', dealerId: 'DLR-2',
      vehicle: {
        type: '2W', brand: 'Honda', model: 'Activa 6G', variant: 'DLX', year: 2025,
        regNo: 'TN-11-AQ-8821', chassisNo: 'ME4JF507S00888210', engineNo: 'JF50E882144', rtoCode: 'TN-11',
        valuation: 98000, duplicateKeySubmitted: false, rcStatus: 'pending', hpStatus: 'pending',
        insuranceCompany: 'ICICI Lombard', insurancePolicyNo: 'POL-2025-22891', insuranceStartDate: todayOffset(-245), insuranceExpiry: todayOffset(120),
        insuranceCollected: 4200, insurancePaid: 3450, insuranceMargin: 750,
      },
      principalAmount: 85000, interestType: 'flat', annualInterestRate: 14.0,
      tenure: 18, frequency: 'monthly', processingFee: 1275, docFee: 1200,
      penaltyType: 'fixed', penaltyRate: 300, commissionType: 'fixed', commissionAmount: 1800, commissionPaid: 0,
      coApplicant: { name: 'Kavitha D', phone: '9841200192', relation: 'Spouse', aadhaarPan: 'XXXX-XXXX-4410', address: '89 GST Road, Tambaram West' },
      disbursementDate: todayOffset(-120), firstEmiDate: todayOffset(-90), paidInstallments: 2,
      odPenaltyDue: 340, bounceChargesDue: 500, dpdDays: 18, status: 'overdue',
      missingDocs: ['RC Book', 'HP Endorsement'],
    }),
    buildSeededLoan({
      id: 'LN-1003', loanNo: 'VL/2026/0003', loanType: 'vehicle', branchId: 'BR-2',
      customerId: 'CUST-103', locationId: 'LOC-2', agentId: 'AGT-2', dealerId: 'DLR-1',
      vehicle: {
        type: '3W', brand: 'Bajaj', model: 'RE Compact', variant: 'CNG Auto', year: 2024,
        regNo: 'TN-37-CT-3094', chassisNo: 'MD2A27BZ400309412', engineNo: 'AZW3094881', rtoCode: 'TN-37',
        valuation: 255000, duplicateKeySubmitted: false, rcStatus: 'received', hpStatus: 'endorsed',
        insuranceCompany: 'New India Assurance', insurancePolicyNo: 'POL-2024-77301', insuranceStartDate: todayOffset(-369), insuranceExpiry: todayOffset(-4),
        insuranceCollected: 8900, insurancePaid: 7300, insuranceMargin: 1600,
      },
      principalAmount: 220000, interestType: 'flat', annualInterestRate: 15.5,
      tenure: 24, frequency: 'monthly', processingFee: 3300, docFee: 1800,
      penaltyType: 'percentage', penaltyRate: 2.5, commissionType: 'percentage', commissionAmount: 4400, commissionPaid: 2200,
      coApplicant: { name: 'Fathima Begum', phone: '9443200193', relation: 'Spouse', aadhaarPan: 'XXXX-XXXX-3319', address: '21 Hope College Rd, Coimbatore' },
      disbursementDate: todayOffset(-240), firstEmiDate: todayOffset(-210), paidInstallments: 5,
      odPenaltyDue: 1850, bounceChargesDue: 1000, dpdDays: 46, status: 'overdue',
      missingDocs: ['Insurance Renewal'],
    }),
    buildSeededLoan({
      id: 'LN-1004', loanNo: 'VL/2026/0004', loanType: 'vehicle', branchId: 'BR-2',
      customerId: 'CUST-106', locationId: 'LOC-2', agentId: 'AGT-2', dealerId: 'DLR-1',
      vehicle: {
        type: '4W', brand: 'Hyundai', model: 'i20', variant: 'Sportz', year: 2023,
        regNo: 'TN-37-DD-5541', chassisNo: 'MALBH512L00554102', engineNo: 'G4LA554190', rtoCode: 'TN-37',
        valuation: 620000, duplicateKeySubmitted: true, rcStatus: 'received', hpStatus: 'endorsed',
        insuranceCompany: 'Cholamandalam MS', insurancePolicyNo: 'POL-2025-55412', insuranceStartDate: todayOffset(-310), insuranceExpiry: todayOffset(55),
        insuranceCollected: 16200, insurancePaid: 13800, insuranceMargin: 2400,
      },
      principalAmount: 480000, interestType: 'reducing', annualInterestRate: 13.0,
      tenure: 36, frequency: 'monthly', processingFee: 7200, docFee: 2200,
      penaltyType: 'percentage', penaltyRate: 2.0, commissionType: 'percentage', commissionAmount: 9600, commissionPaid: 9600,
      disbursementDate: todayOffset(-360), firstEmiDate: todayOffset(-330), paidInstallments: 6,
      odPenaltyDue: 6800, bounceChargesDue: 1500, dpdDays: 118, status: 'seized',
      missingDocs: [],
    }),
    buildSeededLoan({
      id: 'LN-2001', loanNo: 'ML/2026/0001', loanType: 'mortgage', branchId: 'BR-3',
      customerId: 'CUST-104', locationId: 'LOC-3', agentId: 'AGT-2', dealerId: null,
      mortgage: {
        propertyType: 'Residential House & Land',
        pattaNo: 'PAT-8842/MDU',
        chittaNo: 'CHT-2021-449',
        docNo: 'DOC-1904/2018',
        surveyNo: 'S.No. 142/3B',
        areaSqft: '2,400 sq.ft',
        marketValue: 4200000,
        guidelineValue: 2850000,
        docHandoverStatus: 'received',
      },
      principalAmount: 1500000, interestType: 'reducing', repaymentType: 'emi', annualInterestRate: 14.5,
      tenure: 60, frequency: 'monthly', processingFee: 22500, docFee: 6500,
      penaltyType: 'percentage', penaltyRate: 1.5, commissionType: 'percentage', commissionAmount: 22500, commissionPaid: 22500,
      coApplicant: { name: 'Muthu Lakshmi G', phone: '9442200194', relation: 'Partner', aadhaarPan: 'ADJPG6672R', address: '77 Ring Road, Madurai' },
      disbursementDate: todayOffset(-210), firstEmiDate: todayOffset(-180), paidInstallments: 5,
      odPenaltyDue: 2400, bounceChargesDue: 0, dpdDays: 24, status: 'overdue',
      missingDocs: [],
    }),
    buildSeededLoan({
      id: 'LN-2002', loanNo: 'ML/2026/0002', loanType: 'mortgage', branchId: 'BR-1',
      customerId: 'CUST-105', locationId: 'LOC-1', agentId: 'AGT-1', dealerId: null,
      mortgage: {
        propertyType: 'Commercial Shop Plot',
        pattaNo: 'PAT-3310/CHN',
        chittaNo: 'CHT-2022-118',
        docNo: 'DOC-4421/2020',
        surveyNo: 'S.No. 88/1A',
        areaSqft: '1,150 sq.ft',
        marketValue: 3400000,
        guidelineValue: 2100000,
        docHandoverStatus: 'pending',
      },
      principalAmount: 800000, interestType: 'reducing', repaymentType: 'interest_only', annualInterestRate: 13.5,
      tenure: 24, frequency: 'monthly', processingFee: 12000, docFee: 4500,
      penaltyType: 'fixed', penaltyRate: 500, commissionType: 'fixed', commissionAmount: 8000, commissionPaid: 0,
      disbursementDate: todayOffset(-65), firstEmiDate: todayOffset(-35), paidInstallments: 1,
      status: 'active',
      missingDocs: ['Original Sale Deed', 'EC Certificate'],
    }),
    buildSeededLoan({
      id: 'LN-1005', loanNo: 'VL/2026/0005', loanType: 'vehicle', branchId: 'BR-1',
      customerId: 'CUST-101', locationId: 'LOC-1', agentId: 'AGT-1', dealerId: 'DLR-2',
      vehicle: {
        type: '2W', brand: 'TVS', model: 'iQube', variant: 'Electric S', year: 2025,
        regNo: 'TN-01-EV-1208', chassisNo: 'MD637CE4500120899', engineNo: 'EVHUB12081', rtoCode: 'TN-01',
        valuation: 138000, duplicateKeySubmitted: true, rcStatus: 'received', hpStatus: 'noc_issued',
        insuranceCompany: 'Digit General', insurancePolicyNo: 'POL-2025-12084', insuranceStartDate: todayOffset(-85), insuranceExpiry: todayOffset(280),
        insuranceCollected: 5100, insurancePaid: 4300, insuranceMargin: 800,
      },
      principalAmount: 90000, interestType: 'flat', annualInterestRate: 12.0,
      tenure: 12, frequency: 'monthly', processingFee: 1350, docFee: 1000,
      penaltyType: 'percentage', penaltyRate: 2.0, commissionType: 'fixed', commissionAmount: 1500, commissionPaid: 1500,
      disbursementDate: todayOffset(-390), firstEmiDate: todayOffset(-360), paidInstallments: 12,
      status: 'closed', nocNo: 'NOC/2026/0041', missingDocs: [],
    }),
    buildSeededLoan({
      id: 'LN-1006', loanNo: 'VL/2026/0006', loanType: 'vehicle', branchId: 'BR-1',
      customerId: 'CUST-102', locationId: 'LOC-1', agentId: 'AGT-1', dealerId: 'DLR-1',
      vehicle: {
        type: 'Commercial', brand: 'Tata', model: 'Ace Gold', variant: 'Diesel Plus', year: 2026,
        regNo: 'TN-09-TR-7741', chassisNo: 'MAT445098S0077412', engineNo: 'DICOR77412', rtoCode: 'TN-09',
        valuation: 650000, duplicateKeySubmitted: false, rcStatus: 'pending', hpStatus: 'pending',
        insuranceCompany: 'HDFC ERGO', insurancePolicyNo: 'POL-2026-77410', insuranceStartDate: todayOffset(0), insuranceExpiry: todayOffset(365),
        fcExpiry: todayOffset(12), permitExpiry: todayOffset(6),
        insuranceCollected: 19500, insurancePaid: 16200, insuranceMargin: 3300,
      },
      principalAmount: 420000, interestType: 'flat', interestTiming: 'pre', annualInterestRate: 13.0,
      tenure: 24, frequency: 'monthly', processingFee: 6300, processingFeePct: 1.5, docFee: 2000,
      penaltyType: 'percentage', penaltyRate: 2.0, commissionType: 'percentage', commissionAmount: 8400, commissionPaid: 4200,
      disbursementDate: todayOffset(0), firstEmiDate: todayOffset(30), paidInstallments: 0,
      status: 'active', missingDocs: ['RC Book'],
    }),
  ];

  // Add FC/Permit expiry dates for existing vehicle loans for expiry alert tracking
  if (loans[0].vehicle) { loans[0].vehicle.fcExpiry = todayOffset(180); loans[0].vehicle.permitExpiry = todayOffset(25); }
  if (loans[1].vehicle) { loans[1].vehicle.fcExpiry = todayOffset(14); loans[1].vehicle.permitExpiry = todayOffset(90); }
  if (loans[2].vehicle) { loans[2].vehicle.fcExpiry = todayOffset(-2); loans[2].vehicle.permitExpiry = todayOffset(5); }

  // Ensure customer photo propagates on seed where available
  loans[0].media.customerPhoto = '/src/assets/images/avatar_borrower_sample_1797675153832.jpg';

  if (loans[0].schedule[5]) {
    loans[0].schedule[5].dueDate = todayOffset(0);
    loans[0].schedule[5].status = 'due';
  }

  return {
    schemaVersion: 7,
    meta: {
      adminClaimed: false,
      lastUpdated: new Date().toISOString(),
      nextSeq: 4001,
    },
    company: {
      name: '360Auto Finance',
      legalName: '360Auto Motor & Asset Finance Pvt. Ltd.',
      gstin: '33AAACA3601F1Z5',
      rbiLicenseNo: 'N-07.00894',
      phone: '+91 44 4812 3600',
      altPhone: '+91 98401 12200',
      email: 'ops@360autofinance.in',
      website: 'https://360autofinance.in',
      address: '42 Mount Road, Guindy Industrial Estate, Chennai, Tamil Nadu 600032',
      upiId: '360autofinance@hdfcbank',
      paymentQrImage: '',
      logoUrl: '',
      defaultSettlementPct: 2.5,
      defaultLanguage: 'en',
    },
    settings: {
      defaultSettlementPct: 2.5,
      whatsappTemplates: {
        dueReminder: 'Dear {{customerName}}, EMI of {{emiAmount}} for loan {{loanNo}} is due on {{dueDate}}. Pay via UPI: {{upiId}}. - 360Auto Finance',
        overdueNotice: 'URGENT: Loan {{loanNo}} is overdue by {{dpdDays}} days. Total pending: {{dueAmount}}. Please pay immediately to avoid seizure charges. - 360Auto Finance',
        receiptLink: 'Thank you {{customerName}}! Receipt {{receiptNo}} of {{amount}} received for {{loanNo}}. Balance: {{balance}}.',
        nocAlert: 'Congratulations {{customerName}}! Loan {{loanNo}} is closed. NOC & Form 35 are ready for collection at your branch.',
      },
      prefixes: [
        { key: 'vehicle_loan', label: 'Vehicle Loan', prefix: 'VL', separator: '/', includeYear: true, nextNumber: 7, padding: 4 },
        { key: 'mortgage_loan', label: 'Mortgage Loan', prefix: 'ML', separator: '/', includeYear: true, nextNumber: 3, padding: 4 },
        { key: 'fixed_deposit', label: 'Fixed Deposit (FD)', prefix: 'FD', separator: '/', includeYear: true, nextNumber: 3, padding: 4 },
        { key: 'receipt', label: 'Billing Receipt', prefix: 'RCP', separator: '/', includeYear: true, nextNumber: 5006, padding: 4 },
        { key: 'seizure', label: 'Seizing Memo', prefix: 'SZ', separator: '/', includeYear: true, nextNumber: 20, padding: 4 },
        { key: 'noc', label: 'NOC Certificate', prefix: 'NOC', separator: '/', includeYear: true, nextNumber: 42, padding: 4 },
        { key: 'salary', label: 'Salary Slip', prefix: 'SAL', separator: '/', includeYear: true, nextNumber: 103, padding: 4 },
      ],
      receiptDesign: {
        paperSize: '80mm',
        headerText: '360Auto Motor & Asset Finance Pvt. Ltd. · NBFC N-07.00894',
        footerText: 'Subject to Chennai jurisdiction. Retain receipt for HP/NOC closure.',
        showUpiQr: true,
        showSplitBreakdown: true,
        showBalanceDue: true,
        showLogo: true,
      },
    },
    mobileAppConfig: {
      packageId: 'com.auto360.erp',
      appName: '360Auto ERP Mobile',
      downloadUrl: '',
      forceUpdate: false,
      minSupportedVersion: '2.0.0',
      buildPlatform: 'expo',
      signingMode: 'CI / EAS Release Keystore',
      androidMinSdk: 'Android 8.0+ (API 26)',
      updatedAt: new Date().toISOString(),
    },
    appReleases: [
      {
        id: 'APK-210',
        versionName: '2.1.0',
        buildNumber: 210,
        releaseDate: todayOffset(-2),
        fileSize: '',
        sha256: '',
        downloadUrl: '',
        channel: 'production',
        status: 'latest',
        platform: 'Expo (React Native JS)',
        uploadedBy: 'Arvind Subramanian',
        notes: 'Unified Admin + Collection Staff APK, SQLite offline queue sync, Bluetooth 58mm/80mm thermal receipt printing, GPS beat check-in, and Force Update check.',
      },
      {
        id: 'APK-204',
        versionName: '2.0.4',
        buildNumber: 204,
        releaseDate: todayOffset(-19),
        fileSize: '40.1 MB',
        sha256: '4a7b1e2c9d8f03456b7c8d9e0f1a2b3c4d5e6f7a8b9c0d1e2f3a4b5c6d7e8f90',
        downloadUrl: '',
        channel: 'production',
        status: 'archived',
        platform: 'Expo (React Native JS)',
        uploadedBy: 'Arvind Subramanian',
        notes: 'Added Pre-Interest / Post-Interest EMI display, UPI dynamic QR on receipt, and camera KYC uploads.',
      },
      {
        id: 'APK-190',
        versionName: '1.9.0',
        buildNumber: 190,
        releaseDate: todayOffset(-48),
        fileSize: '36.4 MB',
        sha256: '1c2d3e4f5a6b7c8d9e0f112233445566778899aabbccddeeff00112233445566',
        downloadUrl: '',
        channel: 'production',
        status: 'archived',
        platform: 'Capacitor JS Wrapper',
        uploadedBy: 'Arvind Subramanian',
        notes: 'Initial unified role-based Android release with Admin KPI overview and Staff collection list.',
      },
    ],
    branches: [
      { id: 'BR-1', code: 'CHN-HO', name: 'Chennai Head Office', address: '42 Mount Road, Guindy Industrial Estate, Chennai 600032', phone: '+91 44 4812 3600', status: 'active' },
      { id: 'BR-2', code: 'CBE-01', name: 'Coimbatore West Branch', address: '188 Avinashi Road, Peelamedu, Coimbatore 641004', phone: '+91 422 401 2200', status: 'active' },
      { id: 'BR-3', code: 'MDU-01', name: 'Madurai Central Branch', address: '65 KK Nagar Main Rd, Madurai 625020', phone: '+91 452 409 8800', status: 'active' },
    ],
    locations: [
      { id: 'LOC-1', branchId: 'BR-1', state: 'Tamil Nadu', district: 'Chennai', city: 'Chennai', taluk: 'Guindy', place: 'Velachery', pincode: '600042', status: 'active' },
      { id: 'LOC-2', branchId: 'BR-2', state: 'Tamil Nadu', district: 'Coimbatore', city: 'Coimbatore', taluk: 'Coimbatore South', place: 'Peelamedu', pincode: '641004', status: 'active' },
      { id: 'LOC-3', branchId: 'BR-3', state: 'Tamil Nadu', district: 'Madurai', city: 'Madurai', taluk: 'Madurai North', place: 'Anna Nagar', pincode: '625020', status: 'active' },
    ],
    vehicleCatalog: [
      { id: 'VC-1', type: '2W', brand: 'Honda', model: 'Activa 6G', variant: 'DLX' },
      { id: 'VC-2', type: '2W', brand: 'TVS', model: 'iQube', variant: 'Electric S' },
      { id: 'VC-3', type: '3W', brand: 'Bajaj', model: 'RE Compact', variant: 'CNG Auto' },
      { id: 'VC-4', type: '4W', brand: 'Maruti Suzuki', model: 'Swift', variant: 'ZXI AMT' },
      { id: 'VC-5', type: '4W', brand: 'Hyundai', model: 'i20', variant: 'Sportz' },
      { id: 'VC-6', type: 'Commercial', brand: 'Tata', model: 'Ace Gold', variant: 'Diesel Plus' },
    ],
    agents: [
      { id: 'AGT-1', branchId: 'BR-1', code: 'AG-001', fullName: 'Karthik Rajan', phone: '9840445533', userId: 'USR-COL1', assignedLocations: ['LOC-1'], commissionPct: 1.5, status: 'active' },
      { id: 'AGT-2', branchId: 'BR-2', code: 'AG-002', fullName: 'Pradeep Kumar', phone: '9840556644', userId: 'USR-COL2', assignedLocations: ['LOC-2', 'LOC-3'], commissionPct: 1.75, status: 'active' },
    ],
    dealers: [
      { id: 'DLR-1', branchId: 'BR-1', code: 'DL-101', showroomName: 'Sri Murugan Motors', contactPerson: 'Murugan S', phone: '9840667755', city: 'Chennai', commissionType: 'percentage', commissionValue: 2.0, payoutPaid: 42000, payoutPending: 12500, status: 'active' },
      { id: 'DLR-2', branchId: 'BR-1', code: 'DL-102', showroomName: 'Velocity Two-Wheelers', contactPerson: 'Ramesh K', phone: '9840778899', city: 'Tambaram', commissionType: 'flat_per_case', commissionValue: 1800, payoutPaid: 16200, payoutPending: 3600, status: 'active' },
    ],
    roles: [
      {
        slug: 'superadmin', name: 'Superadmin', description: 'Unrestricted governance across all branches, screens & approvals',
        loginWindowStart: '00:00', loginWindowEnd: '23:59',
        permissions: {
          dashboard: FULL_PERMS, master: FULL_PERMS, billing: FULL_PERMS, customer: FULL_PERMS,
          loans: FULL_PERMS, pending: FULL_PERMS, reports: FULL_PERMS, accounts: FULL_PERMS,
          staff: FULL_PERMS, settings: FULL_PERMS,
        },
      },
      {
        slug: 'manager', name: 'Manager', description: 'Branch loans, seizing, reports, attendance & day-end approval',
        loginWindowStart: '08:00', loginWindowEnd: '21:00',
        permissions: {
          dashboard: READ_ONLY, master: { ...FULL_PERMS, delete: false }, billing: { ...FULL_PERMS, delete: false }, customer: FULL_PERMS,
          loans: FULL_PERMS, pending: FULL_PERMS, reports: READ_ONLY, accounts: READ_ONLY,
          staff: { view: true, create: true, edit: true, delete: false, approve: true }, settings: READ_ONLY,
        },
      },
      {
        slug: 'office_staff', name: 'Office Staff', description: 'Loan onboarding, KYC verification, doc & key tracking',
        loginWindowStart: '09:00', loginWindowEnd: '19:30',
        permissions: {
          dashboard: READ_ONLY, master: READ_ONLY, billing: READ_ONLY, customer: { view: true, create: true, edit: true, delete: false, approve: false },
          loans: { view: true, create: true, edit: true, delete: false, approve: false },
          pending: { view: true, create: true, edit: true, delete: false, approve: false },
          reports: READ_ONLY, accounts: NO_ACCESS, staff: NO_ACCESS, settings: NO_ACCESS,
        },
      },
      {
        slug: 'collection_staff', name: 'Collection Staff', description: 'Field EMI receipts, overdue PTP logs & seizing memo uploads',
        loginWindowStart: '07:00', loginWindowEnd: '21:00',
        permissions: {
          dashboard: READ_ONLY, master: READ_ONLY, billing: { view: true, create: true, edit: false, delete: false, approve: false },
          customer: READ_ONLY, loans: { view: true, create: true, edit: false, delete: false, approve: false },
          pending: { view: true, create: true, edit: true, delete: false, approve: false },
          reports: READ_ONLY, accounts: NO_ACCESS, staff: NO_ACCESS, settings: NO_ACCESS,
        },
      },
      {
        slug: 'cashier', name: 'Cashier', description: 'Billing receipts, cashbook, bankbook & income/expense vouchers',
        loginWindowStart: '08:30', loginWindowEnd: '20:00',
        permissions: {
          dashboard: READ_ONLY, master: READ_ONLY, billing: { view: true, create: true, edit: false, delete: false, approve: false },
          customer: READ_ONLY, loans: READ_ONLY, pending: READ_ONLY, reports: READ_ONLY,
          accounts: { view: true, create: true, edit: false, delete: false, approve: false }, staff: NO_ACCESS, settings: NO_ACCESS,
        },
      },
    ],
    users: [
      { id: 'USR-ADMIN', branchId: 'BR-1', employeeCode: 'EMP-001', username: 'arvind', fullName: 'Arvind Subramanian', email: 'arvind@360auto.in', phone: '9840112200', roleSlug: 'superadmin', customPermissions: null, basicSalary: 85000, allowance: 15000, loginWindowStart: '00:00', loginWindowEnd: '23:59', isLocked: false, lastLocation: 'Chennai HO', avatarUrl: '/src/assets/images/avatar_admin_director_1797675152620.jpg' },
      { id: 'USR-MGR1', branchId: 'BR-2', employeeCode: 'EMP-002', username: 'meera', fullName: 'Meera Krishnan', email: 'meera@360auto.in', phone: '9840223311', roleSlug: 'manager', customPermissions: null, basicSalary: 52000, allowance: 8000, loginWindowStart: '08:00', loginWindowEnd: '21:00', isLocked: false, lastLocation: 'Coimbatore West', avatarUrl: null },
      { id: 'USR-OFF1', branchId: 'BR-1', employeeCode: 'EMP-003', username: 'priya', fullName: 'Priya Venkatesh', email: 'priya@360auto.in', phone: '9840299110', roleSlug: 'office_staff', customPermissions: null, basicSalary: 26000, allowance: 4000, loginWindowStart: '09:00', loginWindowEnd: '19:30', isLocked: false, lastLocation: 'Chennai HO Desk 2', avatarUrl: null },
      { id: 'USR-CSH1', branchId: 'BR-1', employeeCode: 'EMP-004', username: 'vignesh', fullName: 'Vigneshwar Rao', email: 'vignesh@360auto.in', phone: '9840334422', roleSlug: 'cashier', customPermissions: null, basicSalary: 32000, allowance: 5000, loginWindowStart: '08:30', loginWindowEnd: '20:00', isLocked: false, lastLocation: 'Chennai Counter 1', avatarUrl: null },
      { id: 'USR-COL1', branchId: 'BR-1', employeeCode: 'EMP-005', username: 'karthik', fullName: 'Karthik Rajan', email: 'karthik@360auto.in', phone: '9840445533', roleSlug: 'collection_staff', customPermissions: null, basicSalary: 22000, allowance: 4500, loginWindowStart: '07:00', loginWindowEnd: '21:00', isLocked: false, lastLocation: 'Guindy · Beat 1', avatarUrl: null },
      { id: 'USR-COL2', branchId: 'BR-2', employeeCode: 'EMP-006', username: 'pradeep', fullName: 'Pradeep Kumar', email: 'pradeep@360auto.in', phone: '9840556644', roleSlug: 'collection_staff', customPermissions: null, basicSalary: 22000, allowance: 4500, loginWindowStart: '07:00', loginWindowEnd: '21:00', isLocked: false, lastLocation: 'Peelamedu · Beat 2', avatarUrl: null },
    ],
    attendance: [
      { id: 'ATT-1', date: todayOffset(0), staffId: 'USR-ADMIN', branchId: 'BR-1', status: 'present', checkIn: '09:05', checkOut: '18:30', notes: 'HO Operations' },
      { id: 'ATT-2', date: todayOffset(0), staffId: 'USR-MGR1', branchId: 'BR-2', status: 'present', checkIn: '09:12', checkOut: '18:45', notes: 'Branch audit' },
      { id: 'ATT-3', date: todayOffset(0), staffId: 'USR-OFF1', branchId: 'BR-1', status: 'present', checkIn: '09:00', checkOut: '18:00', notes: 'KYC desk' },
      { id: 'ATT-4', date: todayOffset(0), staffId: 'USR-CSH1', branchId: 'BR-1', status: 'present', checkIn: '08:50', checkOut: '18:15', notes: 'Counter 1' },
      { id: 'ATT-5', date: todayOffset(0), staffId: 'USR-COL1', branchId: 'BR-1', status: 'present', checkIn: '08:15', checkOut: '', notes: 'Field Beat 1' },
      { id: 'ATT-6', date: todayOffset(0), staffId: 'USR-COL2', branchId: 'BR-2', status: 'half_day', checkIn: '09:30', checkOut: '13:30', notes: 'Personal leave PM' },
    ],
    salarySlips: [
      { id: 'SAL-101', slipNo: 'SAL/2026/0101', staffId: 'USR-COL1', branchId: 'BR-1', month: '2026-11', basicPay: 22000, allowance: 4500, commission: 6850, deductions: 1200, netPay: 32150, status: 'paid', paidAt: todayOffset(-12) },
      { id: 'SAL-102', slipNo: 'SAL/2026/0102', staffId: 'USR-CSH1', branchId: 'BR-1', month: '2026-11', basicPay: 32000, allowance: 5000, commission: 0, deductions: 1800, netPay: 35200, status: 'paid', paidAt: todayOffset(-12) },
      { id: 'SAL-103', slipNo: 'SAL/2026/0103', staffId: 'USR-COL2', branchId: 'BR-2', month: '2026-12', basicPay: 22000, allowance: 4500, commission: 4200, deductions: 1100, netPay: 29600, status: 'pending', paidAt: null },
    ],
    loginHistory: [
      { id: 'LGN-1', userId: 'USR-ADMIN', userName: 'Arvind Subramanian', roleSlug: 'superadmin', method: 'Password / JWT', source: 'Web Desktop', status: 'success', loggedInAt: `${todayOffset(0)} 09:05:14` },
      { id: 'LGN-2', userId: 'USR-CSH1', userName: 'Vigneshwar Rao', roleSlug: 'cashier', method: 'Password / JWT', source: 'Web Desktop', status: 'success', loggedInAt: `${todayOffset(0)} 08:52:40` },
      { id: 'LGN-3', userId: 'USR-COL1', userName: 'Karthik Rajan', roleSlug: 'collection_staff', method: 'Mobile PIN / JWT', source: 'Android APK', status: 'success', loggedInAt: `${todayOffset(0)} 08:16:02` },
      { id: 'LGN-4', userId: 'USR-MGR1', userName: 'Meera Krishnan', roleSlug: 'manager', method: 'Password / JWT', source: 'Web Tablet', status: 'success', loggedInAt: `${todayOffset(-1)} 09:10:28` },
      { id: 'LGN-5', userId: 'USR-OFF1', userName: 'Priya Venkatesh', roleSlug: 'office_staff', method: 'Password / JWT', source: 'Web Desktop', status: 'success', loggedInAt: `${todayOffset(-1)} 09:02:11` },
    ],
    customers: [
      {
        id: 'CUST-101', branchId: 'BR-1', code: 'C-1001', locationId: 'LOC-1', fullName: 'Rajeshwari Sundaram', phone: '9841200101',
        city: 'Chennai', address: '14 Gandhi Nagar, Velachery, Chennai 600042', occupation: 'Textile Boutique Owner', monthlyIncome: 82000,
        aadhaar: 'XXXX-XXXX-4521', pan: 'ABCPS4521M', dl: 'TN09-2017-004128', kycStatus: 'verified',
        docs: { aadhaar: true, pan: true, dl: true, rc: true, idProof: true },
        coApplicant: { name: 'Sundaram Pillai', phone: '9841200199', relation: 'Spouse', aadhaarPan: 'XXXX-XXXX-8812', address: '14 Gandhi Nagar, Velachery' },
        guarantor: { name: 'Balamurugan R', phone: '9841200881' },
        photoUrl: '/src/assets/images/avatar_borrower_sample_1797675153832.jpg',
      },
      {
        id: 'CUST-102', branchId: 'BR-1', code: 'C-1002', locationId: 'LOC-1', fullName: 'Dinesh Kumar M', phone: '9841200102',
        city: 'Chennai', address: '89 GST Road, Tambaram West, Chennai 600045', occupation: 'Delivery Partner', monthlyIncome: 34000,
        aadhaar: 'XXXX-XXXX-8834', pan: 'BKGPD8834K', dl: 'TN11-2019-008342', kycStatus: 'verified',
        docs: { aadhaar: true, pan: true, dl: true, rc: false, idProof: true },
        coApplicant: { name: 'Kavitha D', phone: '9841200192', relation: 'Spouse', aadhaarPan: 'XXXX-XXXX-4410', address: '89 GST Road, Tambaram' },
        guarantor: { name: 'Selvam P', phone: '9841200772' },
        photoUrl: null,
      },
      {
        id: 'CUST-103', branchId: 'BR-2', code: 'C-1003', locationId: 'LOC-2', fullName: 'Abdul Rahman S', phone: '9443200103',
        city: 'Coimbatore', address: '21 Hope College Main Rd, Peelamedu, CBE 641004', occupation: 'Auto Operator', monthlyIncome: 29000,
        aadhaar: 'XXXX-XXXX-2290', pan: 'ACZPA2290Q', dl: 'TN37-2016-002291', kycStatus: 'verified',
        docs: { aadhaar: true, pan: true, dl: true, rc: true, idProof: true },
        coApplicant: { name: 'Fathima Begum', phone: '9443200193', relation: 'Spouse', aadhaarPan: 'XXXX-XXXX-3319', address: '21 Hope College Rd' },
        guarantor: { name: 'Nizamuddin A', phone: '9443200661' },
        photoUrl: null,
      },
      {
        id: 'CUST-104', branchId: 'BR-3', code: 'C-1004', locationId: 'LOC-3', fullName: 'Ganesan Properties', phone: '9442200104',
        city: 'Madurai', address: '77 Ring Road, Mattuthavani, Madurai 625007', occupation: 'Logistics Contractor', monthlyIncome: 145000,
        aadhaar: 'XXXX-XXXX-6671', pan: 'ADJPG6671R', dl: 'TN58-2014-006612', kycStatus: 'verified',
        docs: { aadhaar: true, pan: true, dl: true, rc: true, idProof: true },
        coApplicant: { name: 'Muthu Lakshmi G', phone: '9442200194', relation: 'Partner', aadhaarPan: 'ADJPG6672R', address: '77 Ring Road, Madurai' },
        guarantor: { name: 'Pandian K', phone: '9442200551' },
        photoUrl: null,
      },
      {
        id: 'CUST-105', branchId: 'BR-1', code: 'C-1005', locationId: 'LOC-1', fullName: 'Lakshmi Narayanan', phone: '9841200105',
        city: 'Chennai', address: '5B Anna Salai, Guindy, Chennai 600032', occupation: 'Merchant', monthlyIncome: 92000,
        aadhaar: 'XXXX-XXXX-9910', pan: 'CXYPL9910N', dl: 'TN09-2020-009911', kycStatus: 'pending',
        docs: { aadhaar: true, pan: true, dl: false, rc: false, idProof: true },
        coApplicant: { name: 'Padma L', phone: '9841200195', relation: 'Mother', aadhaarPan: '', address: '5B Anna Salai, Guindy' },
        guarantor: { name: 'Sriram V', phone: '9841200441' },
        photoUrl: null,
      },
      {
        id: 'CUST-106', branchId: 'BR-2', code: 'C-1006', locationId: 'LOC-2', fullName: 'Harishankar T', phone: '9443200106',
        city: 'Coimbatore', address: '108 Trichy Road, Singanallur, CBE 641005', occupation: 'Cab Operator', monthlyIncome: 42000,
        aadhaar: 'XXXX-XXXX-3142', pan: 'DFRPH3142T', dl: 'TN37-2015-003149', kycStatus: 'verified',
        docs: { aadhaar: true, pan: true, dl: true, rc: true, idProof: true },
        coApplicant: { name: 'Revathi H', phone: '9443200196', relation: 'Spouse', aadhaarPan: '', address: '108 Trichy Road, CBE' },
        guarantor: { name: 'Vijayakanth M', phone: '9443200331' },
        photoUrl: null,
      },
    ],
    loans,
    receipts: [
      {
        id: 'RCP-5001', receiptNo: 'RCP/2026/5001', branchId: 'BR-1', loanId: 'LN-1001', customerId: 'CUST-101',
        receiptType: 'emi', paymentMode: 'upi', cashAmount: 0, bankAmount: 18665, amountReceived: 18665,
        principalSplit: 12950, interestSplit: 5715, penaltySplit: 0, bounceSplit: 0, waiverAmount: 0, advanceCredit: 0,
        balanceAfter: 486250, collectedBy: 'USR-CSH1', receiptDate: todayOffset(0), syncSource: 'web', remarks: 'Monthly EMI via UPI.',
      },
      {
        id: 'RCP-5002', receiptNo: 'RCP/2026/5002', branchId: 'BR-1', loanId: 'LN-1002', customerId: 'CUST-102',
        receiptType: 'emi', paymentMode: 'cash', cashAmount: 6554, bankAmount: 0, amountReceived: 6554,
        principalSplit: 4722, interestSplit: 992, penaltySplit: 340, bounceSplit: 500, waiverAmount: 0, advanceCredit: 0,
        balanceAfter: 75556, collectedBy: 'USR-COL1', receiptDate: todayOffset(0), syncSource: 'mobile_online', remarks: 'Spot EMI + late penalty collected.',
      },
      {
        id: 'RCP-5005', receiptNo: 'RCP/2026/5005', branchId: 'BR-1', loanId: 'LN-2002', customerId: 'CUST-105',
        receiptType: 'emi', paymentMode: 'split', cashAmount: 4000, bankAmount: 5000, amountReceived: 9000,
        principalSplit: 0, interestSplit: 9000, penaltySplit: 0, bounceSplit: 0, waiverAmount: 0, advanceCredit: 0,
        balanceAfter: 800000, collectedBy: 'USR-CSH1', receiptDate: todayOffset(0), syncSource: 'web', remarks: 'Interest-only split (Cash ₹4,000 + Bank ₹5,000).',
      },
      {
        id: 'RCP-5003', receiptNo: 'RCP/2026/5003', branchId: 'BR-3', loanId: 'LN-2001', customerId: 'CUST-104',
        receiptType: 'emi', paymentMode: 'bank_transfer', cashAmount: 0, bankAmount: 35290, amountReceived: 35290,
        principalSplit: 18290, interestSplit: 17000, penaltySplit: 0, bounceSplit: 0, waiverAmount: 0, advanceCredit: 0,
        balanceAfter: 1411450, collectedBy: 'USR-MGR1', receiptDate: todayOffset(-28), syncSource: 'web', remarks: 'Mortgage EMI via NEFT.',
      },
      {
        id: 'RCP-5004', receiptNo: 'RCP/2026/5004', branchId: 'BR-1', loanId: 'LN-1005', customerId: 'CUST-101',
        receiptType: 'foreclosure', paymentMode: 'upi', cashAmount: 0, bankAmount: 14800, amountReceived: 14800,
        principalSplit: 14200, interestSplit: 600, penaltySplit: 0, bounceSplit: 0, waiverAmount: 0, advanceCredit: 0,
        balanceAfter: 0, collectedBy: 'USR-ADMIN', receiptDate: todayOffset(-30), syncSource: 'web', remarks: 'Final closure · NOC issued.',
      },
    ],
    seizures: [
      {
        id: 'SZ-1', memoNo: 'SZ/2026/0019', branchId: 'BR-2', loanId: 'LN-1004', seizedAt: `${todayOffset(-14)}T11:20`,
        reason: '118 DPD default after Final Notice expiry', yardLocation: 'Coimbatore Yard A — Peelamedu Bypass', yardSlot: 'A-12',
        assignedStaffId: 'USR-COL2', seizingAgent: 'Pradeep Kumar',
        customerRecoveryCharge: 1500, staffBata: 800, netRecoveryMargin: 700,
        towingCharges: 4500, legalCharges: 6000, yardRentPerDay: 150,
        conditionNotes: 'Minor bumper scratch; spare wheel, jack, RC copy & key #1 secured.',
        conditionPhotos: [], beforePhotos: [], afterPhotos: [], photoCount: 0, status: 'in_yard', settlementType: 'none', settlementAmount: null, profitLoss: null,
      },
    ],
    fixedDeposits: [
      {
        id: 'FD-1001', fdNo: 'FD/2026/0001', branchId: 'BR-1', customerId: 'CUST-101',
        depositAmount: 500000, annualRate: 9.25, tenureMonths: 24, payoutFrequency: 'maturity',
        periodicPayout: 0, totalInterest: 100133.24, maturityAmount: 600133.24,
        nomineeName: 'Sundaram Pillai', nomineeRelation: 'Spouse',
        startDate: todayOffset(-60), maturityDate: todayOffset(670), status: 'active',
        paymentMode: 'bank_transfer', remarks: 'Cumulative 2-year deposit', createdAt: todayOffset(-60),
      },
      {
        id: 'FD-1002', fdNo: 'FD/2026/0002', branchId: 'BR-3', customerId: 'CUST-104',
        depositAmount: 300000, annualRate: 8.75, tenureMonths: 12, payoutFrequency: 'monthly',
        periodicPayout: 2187.5, totalInterest: 26250, maturityAmount: 300000,
        nomineeName: 'Muthu Lakshmi G', nomineeRelation: 'Spouse',
        startDate: todayOffset(-30), maturityDate: todayOffset(335), status: 'active',
        paymentMode: 'upi', remarks: 'Monthly interest payout FD', createdAt: todayOffset(-30),
      },
      {
        id: 'FD-1003', fdNo: 'FD/2025/0089', branchId: 'BR-2', customerId: 'CUST-103',
        depositAmount: 200000, annualRate: 8.5, tenureMonths: 12, payoutFrequency: 'maturity',
        periodicPayout: 0, totalInterest: 17548.81, maturityAmount: 217548.81,
        nomineeName: 'Kavitha R', nomineeRelation: 'Spouse',
        startDate: todayOffset(-395), maturityDate: todayOffset(-30), status: 'matured',
        paymentMode: 'bank_transfer', remarks: 'Matured and settled via NEFT', createdAt: todayOffset(-395),
      },
    ],
    followups: [
      { id: 'FU-1', loanId: 'LN-1002', channel: 'whatsapp', ptpDate: todayOffset(0), ptpAmount: 6554, status: 'promised', notes: 'Will pay next EMI after salary credit today.', createdAt: todayOffset(-1), createdBy: 'Karthik Rajan' },
      { id: 'FU-2', loanId: 'LN-2001', channel: 'call', ptpDate: todayOffset(0), ptpAmount: 37690, status: 'promised', notes: 'Mortgage borrower promised NEFT transfer by 4 PM.', createdAt: todayOffset(-2), createdBy: 'Pradeep Kumar' },
      { id: 'FU-3', loanId: 'LN-1003', channel: 'visit', ptpDate: todayOffset(2), ptpAmount: 12000, status: 'followup', notes: 'Shop visit scheduled for balance confirmation.', createdAt: todayOffset(0), createdBy: 'Pradeep Kumar' },
    ],
    ledgers: [
      { id: 'LD-001', code: '3001', name: 'Capital Amount (Owner Equity)', group: 'Capital', subGroup: 'Capital', ledgerCategory: 'Capital Account', balance: 293750 },
      { id: 'LD-101', code: '1001', name: 'Cash-in-Hand (HO)', group: 'Asset', subGroup: 'Cash', ledgerCategory: 'Cash-in-Hand', balance: 485200 },
      { id: 'LD-102', code: '1010', name: 'HDFC Bank Current A/c', group: 'Asset', subGroup: 'Bank', ledgerCategory: 'Bank Accounts', balance: 2845600 },
      { id: 'LD-103', code: '1011', name: 'ICICI Collection UPI A/c', group: 'Asset', subGroup: 'Bank', ledgerCategory: 'Bank Accounts', balance: 1124900 },
      { id: 'LD-104', code: '1200', name: 'Vehicle Loan Portfolio', group: 'Asset', subGroup: 'Loans', ledgerCategory: 'Loans & Advances', balance: 1335000 },
      { id: 'LD-105', code: '1210', name: 'Mortgage Loan Portfolio', group: 'Asset', subGroup: 'Loans', ledgerCategory: 'Loans & Advances', balance: 2300000 },
      { id: 'LD-201', code: '2100', name: 'Investor Capital Pool', group: 'Liability', subGroup: 'Capital', ledgerCategory: 'Fixed Deposits / Investor Capital', balance: 6200000 },
      { id: 'LD-202', code: '2200', name: 'Fixed Deposit Liability', group: 'Liability', subGroup: 'Deposits', ledgerCategory: 'Fixed Deposits / Investor Capital', balance: 800000 },
      { id: 'LD-301', code: '4001', name: 'Interest Income', group: 'Income', subGroup: 'Revenue', ledgerCategory: 'Interest, Penalty & Fee Income', balance: 942000 },
      { id: 'LD-302', code: '4002', name: 'Penalty & Bounce Income', group: 'Income', subGroup: 'Fees', ledgerCategory: 'Interest, Penalty & Fee Income', balance: 68400 },
      { id: 'LD-303', code: '4003', name: 'Processing & Doc Fees', group: 'Income', subGroup: 'Fees', ledgerCategory: 'Interest, Penalty & Fee Income', balance: 142500 },
      { id: 'LD-304', code: '4004', name: 'Insurance Collected (Customer)', group: 'Income', subGroup: 'Insurance', ledgerCategory: 'Interest, Penalty & Fee Income', balance: 52900 },
      { id: 'LD-305', code: '4005', name: 'Customer Recovery Charges', group: 'Income', subGroup: 'Recovery', ledgerCategory: 'Interest, Penalty & Fee Income', balance: 1500 },
      { id: 'LD-401', code: '5001', name: 'Staff Salaries & Incentives', group: 'Expense', subGroup: 'Operating', ledgerCategory: 'Seizing Bata, Insurance & Office Expenses', balance: 235000 },
      { id: 'LD-402', code: '5002', name: 'Branch Rent & Utilities', group: 'Expense', subGroup: 'Operating', ledgerCategory: 'Seizing Bata, Insurance & Office Expenses', balance: 88400 },
      { id: 'LD-403', code: '5003', name: 'Legal & Yard Recovery Expense', group: 'Expense', subGroup: 'Recovery', ledgerCategory: 'Seizing Bata, Insurance & Office Expenses', balance: 42100 },
      { id: 'LD-404', code: '5004', name: 'Insurance Vendor Spend', group: 'Expense', subGroup: 'Insurance', ledgerCategory: 'Seizing Bata, Insurance & Office Expenses', balance: 44050 },
      { id: 'LD-405', code: '5005', name: 'Staff Seizing Bata Expense', group: 'Expense', subGroup: 'Recovery', ledgerCategory: 'Seizing Bata, Insurance & Office Expenses', balance: 800 },
      { id: 'LD-406', code: '5006', name: 'Investor & FD Interest Expense', group: 'Expense', subGroup: 'Finance Cost', ledgerCategory: 'Seizing Bata, Insurance & Office Expenses', balance: 0 },
    ],
    vouchers: [
      { id: 'JV-101', voucherNo: 'JV/2026/101', branchId: 'BR-1', date: todayOffset(0), type: 'receipt', debitLedger: 'ICICI Collection UPI A/c', creditLedger: 'Vehicle Loan Portfolio', amount: 15740, narration: 'RCP/2026/5001 · VL/2026/0001 Principal (UPI)', createdBy: 'Vigneshwar Rao' },
      { id: 'JV-101B', voucherNo: 'JV/2026/101B', branchId: 'BR-1', date: todayOffset(0), type: 'receipt', debitLedger: 'ICICI Collection UPI A/c', creditLedger: 'Interest Income', amount: 2925, narration: 'RCP/2026/5001 · VL/2026/0001 Interest (UPI)', createdBy: 'Vigneshwar Rao' },
      { id: 'JV-102', voucherNo: 'JV/2026/102', branchId: 'BR-1', date: todayOffset(0), type: 'receipt', debitLedger: 'Cash-in-Hand (HO)', creditLedger: 'Vehicle Loan Portfolio', amount: 4722, narration: 'RCP/2026/5002 · VL/2026/0002 Principal (Cash)', createdBy: 'Karthik Rajan' },
      { id: 'JV-102B', voucherNo: 'JV/2026/102B', branchId: 'BR-1', date: todayOffset(0), type: 'receipt', debitLedger: 'Cash-in-Hand (HO)', creditLedger: 'Interest Income', amount: 992, narration: 'RCP/2026/5002 · VL/2026/0002 Interest (Cash)', createdBy: 'Karthik Rajan' },
      { id: 'JV-102C', voucherNo: 'JV/2026/102C', branchId: 'BR-1', date: todayOffset(0), type: 'receipt', debitLedger: 'Cash-in-Hand (HO)', creditLedger: 'Penalty & Bounce Income', amount: 840, narration: 'RCP/2026/5002 · VL/2026/0002 Penalty+Bounce (Cash)', createdBy: 'Karthik Rajan' },
      { id: 'JV-103', voucherNo: 'JV/2026/103', branchId: 'BR-1', date: todayOffset(-2), type: 'expense', debitLedger: 'Branch Rent & Utilities', creditLedger: 'Cash-in-Hand (HO)', amount: 8400, narration: 'Branch electricity & internet bill', createdBy: 'Vigneshwar Rao' },
      { id: 'JV-104', voucherNo: 'JV/2026/104', branchId: 'BR-1', date: todayOffset(-4), type: 'disbursement', debitLedger: 'Mortgage Loan Portfolio', creditLedger: 'HDFC Bank Current A/c', amount: 800000, narration: 'Mortgage disbursement ML/2026/0002', createdBy: 'Arvind Subramanian' },
      { id: 'JV-105', voucherNo: 'JV/2026/105', branchId: 'BR-1', date: todayOffset(-6), type: 'income', debitLedger: 'HDFC Bank Current A/c', creditLedger: 'Processing & Doc Fees', amount: 16500, narration: 'Mortgage doc & processing fee collected', createdBy: 'Vigneshwar Rao' },
      { id: 'JV-106', voucherNo: 'JV/2026/106', branchId: 'BR-2', date: todayOffset(-14), type: 'income', debitLedger: 'Vehicle Loan Portfolio', creditLedger: 'Customer Recovery Charges', amount: 1500, narration: 'SZ/2026/0019 Recovery charge billed to loan', createdBy: 'Pradeep Kumar' },
      { id: 'JV-107', voucherNo: 'JV/2026/107', branchId: 'BR-2', date: todayOffset(-14), type: 'expense', debitLedger: 'Staff Seizing Bata Expense', creditLedger: 'Cash-in-Hand (HO)', amount: 800, narration: 'SZ/2026/0019 Staff seizing bata paid', createdBy: 'Pradeep Kumar' },
      { id: 'JV-108', voucherNo: 'JV/2026/108', branchId: 'BR-1', date: todayOffset(-20), type: 'income', debitLedger: 'HDFC Bank Current A/c', creditLedger: 'Capital Amount (Owner Equity)', amount: 293750, narration: 'Owner equity capital contribution', createdBy: 'Arvind Subramanian' },
    ],
    dayEndClosings: [
      { id: 'DEC-1', closingDate: todayOffset(-1), expectedCash: 478646, physicalCash: 478646, variance: 0, status: 'approved', closedBy: 'Vigneshwar Rao', approvedBy: 'Arvind Subramanian' },
    ],
    templates: [
      { id: 'TPL-1', code: 'LOAN_FORM', name: 'Loan Application Form', docType: 'loan_form', body: 'Application for {{loanType}} loan by {{customerName}} ({{phone}}). Requested amount: {{principalAmount}}.' },
      { id: 'TPL-2', code: 'SANCTION', name: 'Sanction Letter', docType: 'sanction_letter', body: 'We sanction {{loanNo}} for {{principalAmount}} at {{annualInterestRate}}% ({{interestType}}) payable in {{tenure}} {{frequency}} installments.' },
      { id: 'TPL-3', code: 'AGREEMENT', name: 'Loan / Hypothecation Agreement', docType: 'agreement', body: 'Agreement executed between 360Auto Finance and {{customerName}} secured by {{collateralRef}}.' },
      { id: 'TPL-4', code: 'NOTICE', name: 'Overdue Demand Notice', docType: 'notice', body: 'Loan {{loanNo}} is overdue by {{dpdDays}} days. Pay dues within 7 days to avoid recovery proceedings.' },
      { id: 'TPL-5', code: 'NOC', name: 'No Objection Certificate (Form 35)', docType: 'noc', body: 'We confirm full closure of {{loanNo}} for {{customerName}} and release hypothecation / title deed.' },
    ],
    auditLogs: [
      { id: 'AUD-1', timestamp: `${todayOffset(0)}T09:15:00Z`, userName: 'Arvind Subramanian', roleSlug: 'superadmin', moduleKey: 'dashboard', action: 'VIEW', entity: 'ERP', details: 'Opened 360Auto ERP dashboard', source: 'web' },
      { id: 'AUD-2', timestamp: `${todayOffset(0)}T09:42:00Z`, userName: 'Vigneshwar Rao', roleSlug: 'cashier', moduleKey: 'billing', action: 'CREATE', entity: 'RCP/2026/5001', details: 'Issued UPI EMI receipt ₹18,665 for VL/2026/0001', source: 'web' },
      { id: 'AUD-3', timestamp: `${todayOffset(0)}T10:15:00Z`, userName: 'Karthik Rajan', roleSlug: 'collection_staff', moduleKey: 'billing', action: 'CREATE', entity: 'RCP/2026/5002', details: 'Spot cash receipt ₹6,554 synced from Android app', source: 'mobile_android' },
    ],
    syncQueue: [],
    blacklist: [
      { id: 'BLK-1', type: 'borrower', name: 'Suresh Babu K', phone: '9840998877', aadhaarPan: 'XXXX-XXXX-7741', vehicleRegNo: 'TN-07-BX-9021', reason: 'Repeated cheque bounce & absconding on 2W loan', addedBy: 'Arvind Subramanian', addedAt: todayOffset(-42) },
      { id: 'BLK-2', type: 'vehicle', name: 'Harishankar T (Watchlist)', phone: '9443200106', aadhaarPan: 'DFRPH3142T', vehicleRegNo: 'TN-37-DD-5541', reason: 'Vehicle seized in Yard A · 118 DPD default', addedBy: 'Meera Krishnan', addedAt: todayOffset(-14) },
    ],
    bounces: [
      { id: 'BNC-1', loanId: 'LN-1002', customerId: 'CUST-102', branchId: 'BR-1', instrumentType: 'cheque', instrumentNo: 'CHQ-441092', bankName: 'SBI Tambaram', amount: 6554, bounceCharge: 500, reason: 'Insufficient Funds', bounceDate: todayOffset(-6), representDate: todayOffset(3), status: 'pending' },
      { id: 'BNC-2', loanId: 'LN-1003', customerId: 'CUST-103', branchId: 'BR-2', instrumentType: 'nach', instrumentNo: 'NACH-88201', bankName: 'Canara Bank CBE', amount: 12008, bounceCharge: 500, reason: 'Account Frozen', bounceDate: todayOffset(-15), representDate: todayOffset(5), status: 'represented' },
    ],
    cashHandovers: [
      {
        id: 'CH-1', date: todayOffset(-1), branchId: 'BR-1', handedOverBy: 'Karthik Rajan', receivedBy: 'Vigneshwar Rao',
        counts: { 500: 12, 200: 8, 100: 15, 50: 6, 20: 10, 10: 5, coins: 40 },
        expectedCash: 9690, countedCash: 9690, variance: 0, status: 'approved', notes: 'Beat 1 daily cash handover verified',
      },
    ],
    investors: [
      { id: 'INV-1', name: 'Srinivasan Capital Trust', phone: '9840100991', branchId: 'BR-1', capitalInvested: 4000000, sharePct: 64.5, interestRateAnnual: 12, totalPayout: 480000, startDate: todayOffset(-365), status: 'active' },
      { id: 'INV-2', name: 'Kongu Auto Partners LLP', phone: '9443100882', branchId: 'BR-2', capitalInvested: 2200000, sharePct: 35.5, interestRateAnnual: 11.5, totalPayout: 210000, startDate: todayOffset(-280), status: 'active' },
    ],
    backdatedApprovals: [
      {
        id: 'APR-1', entityType: 'receipt', loanId: 'LN-1003', loanNo: 'VL/2026/0003', requestedBy: 'Pradeep Kumar', requestedById: 'USR-COL2',
        requestedDate: todayOffset(-3), submittedAt: new Date().toISOString(), amount: 12008, paymentMode: 'cash',
        remarks: 'Offline receipt collected during network outage 3 days ago', ip: '127.0.0.1', userAgent: '360Auto Mobile', status: 'pending',
      },
    ],
    syncConflicts: [],
    routeStops: [
      { id: 'STP-1', branchId: 'BR-1', staffId: 'USR-COL1', staffName: 'Karthik Rajan', loanId: 'LN-1001', customerId: 'CUST-101', sequence: 1, area: 'Velachery, Chennai', lat: 12.9784, lng: 80.2185, dueAmount: 18665, status: 'collected', checkedInAt: `${todayOffset(0)} 09:22` },
      { id: 'STP-2', branchId: 'BR-1', staffId: 'USR-COL1', staffName: 'Karthik Rajan', loanId: 'LN-1002', customerId: 'CUST-102', sequence: 2, area: 'Tambaram West, Chennai', lat: 12.9249, lng: 80.1000, dueAmount: 6554, status: 'pending', checkedInAt: null },
      { id: 'STP-3', branchId: 'BR-2', staffId: 'USR-COL2', staffName: 'Pradeep Kumar', loanId: 'LN-1003', customerId: 'CUST-103', sequence: 1, area: 'Peelamedu, Coimbatore', lat: 11.0283, lng: 77.0028, dueAmount: 14858, status: 'pending', checkedInAt: null },
      { id: 'STP-4', branchId: 'BR-3', staffId: 'USR-COL2', staffName: 'Pradeep Kumar', loanId: 'LN-2001', customerId: 'CUST-104', sequence: 2, area: 'Mattuthavani, Madurai', lat: 9.9467, lng: 78.1558, dueAmount: 37690, status: 'visited', checkedInAt: `${todayOffset(0)} 11:05` },
    ],
  };
}

let cachedDb = null;

export function getDb() {
  if (!cachedDb) cachedDb = buildInitialSeed();
  return cachedDb;
}

export function setDbState(state) {
  cachedDb = state;
}

export function generateDocNumber(key) {
  const db = getDb();
  const cfg = db.settings.prefixes.find((p) => p.key === key);
  if (!cfg) return `${key.toUpperCase()}-${Date.now()}`;
  const numStr = String(cfg.nextNumber).padStart(cfg.padding || 4, '0');
  cfg.nextNumber += 1;
  const year = new Date().getFullYear();
  return cfg.includeYear ? `${cfg.prefix}${cfg.separator}${year}${cfg.separator}${numStr}` : `${cfg.prefix}${cfg.separator}${numStr}`;
}

export function postVoucher({ type, debitLedgerName, creditLedgerName, amount, narration, createdBy, branchId }) {
  const db = getDb();
  const scope = getRequestScope();
  const activeBranchId = String(branchId || scope?.branchId || 'BR-1');
  const bookType = scope?.bookType === 'unaccounted' ? 'unaccounted' : 'accounted';
  const amt = roundMoney(amount);
  if (amt <= 0) return null;
  const seq = db.vouchers.length + 101;
  const voucher = {
    id: `JV-${Date.now()}-${seq}`,
    voucherNo: `JV/2026/${seq}`,
    branchId: activeBranchId,
    bookType,
    date: new Date().toISOString().slice(0, 10),
    type,
    debitLedger: debitLedgerName,
    creditLedger: creditLedgerName,
    amount: amt,
    narration: narration || `${type} voucher`,
    createdBy: createdBy || 'System',
  };
  db.vouchers.unshift(voucher);

  const findScopedLedger = (name) => db.ledgers.find(
    (ledger) => ledger.name === name
      && String(ledger.branchId || activeBranchId) === activeBranchId
      && (ledger.bookType || 'accounted') === bookType,
  );
  const dr = findScopedLedger(debitLedgerName);
  const cr = findScopedLedger(creditLedgerName);
  if (dr) {
    dr.balance = roundMoney(dr.group === 'Asset' || dr.group === 'Expense' ? dr.balance + amt : dr.balance - amt);
  }
  if (cr) {
    cr.balance = roundMoney(cr.group === 'Asset' || cr.group === 'Expense' ? cr.balance - amt : cr.balance + amt);
  }
  return voucher;
}

export function reverseVoucher(voucher) {
  if (!voucher) return;
  const db = getDb();
  const branchId = String(voucher.branchId || 'BR-1');
  const bookType = voucher.bookType === 'unaccounted' ? 'unaccounted' : 'accounted';
  const amt = roundMoney(Number(voucher.amount) || 0);
  if (amt <= 0) return;
  const findScopedLedger = (name) => db.ledgers.find(
    (ledger) => ledger.name === name
      && String(ledger.branchId || branchId) === branchId
      && (ledger.bookType || 'accounted') === bookType,
  );
  const dr = findScopedLedger(voucher.debitLedger);
  const cr = findScopedLedger(voucher.creditLedger);
  if (dr) {
    dr.balance = roundMoney(dr.group === 'Asset' || dr.group === 'Expense' ? dr.balance - amt : dr.balance + amt);
  }
  if (cr) {
    cr.balance = roundMoney(cr.group === 'Asset' || cr.group === 'Expense' ? cr.balance + amt : cr.balance - amt);
  }
}

export function logAudit(user, { moduleKey, action, entity, details, source = 'web', ip = '', userAgent = '' }) {
  const db = getDb();
  const scope = getRequestScope();
  db.auditLogs.unshift({
    id: `AUD-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
    timestamp: new Date().toISOString(),
    branchId: scope?.branchId || user?.activeBranchId || user?.branchId || 'BR-1',
    bookType: scope?.bookType || 'accounted',
    userName: user?.fullName || 'System',
    roleSlug: user?.roleSlug || 'system',
    moduleKey,
    action,
    entity,
    details,
    source,
    ip,
    userAgent,
  });
  if (db.auditLogs.length > 250) db.auditLogs.length = 250;
}

export function logLogin(user, method, source = 'Web Desktop', status = 'success') {
  const db = getDb();
  const scope = getRequestScope();
  if (!Array.isArray(db.loginHistory)) db.loginHistory = [];
  db.loginHistory.unshift({
    id: `LGN-${Date.now()}`,
    userId: user?.id || 'UNKNOWN',
    branchId: scope?.branchId || user?.activeBranchId || user?.branchId || 'BR-1',
    userName: user?.fullName || 'Unknown',
    roleSlug: user?.roleSlug || 'unknown',
    method,
    source,
    status,
    loggedInAt: new Date().toISOString().replace('T', ' ').slice(0, 19),
  });
  if (db.loginHistory.length > 250) db.loginHistory.length = 250;
}

export function nextId(prefix) {
  const db = getDb();
  db.meta.nextSeq = (db.meta.nextSeq || 4001) + 1;
  return `${prefix}-${db.meta.nextSeq}`;
}

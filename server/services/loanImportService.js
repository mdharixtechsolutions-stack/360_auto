import { randomUUID } from 'node:crypto';
import { addPeriod, roundMoney } from '../lib/financeEngine.js';
import { calculateLoanPlan } from './loansService.js';

const HEADER_ALIASES = {
  loan_no: 'loanNo',
  loannumber: 'loanNo',
  customer_id: 'customerId',
  loan_date: 'loanDate',
  disbursement_date: 'loanDate',
  principal: 'principalAmount',
  loan_amount: 'principalAmount',
  principal_amount: 'principalAmount',
  annual_rate: 'annualInterestRate',
  annual_interest_rate: 'annualInterestRate',
  tenure_months: 'tenure',
  paid_installments: 'paidInstallments',
  first_emi_date: 'firstEmiDate',
  interest_type: 'interestType',
  loan_type: 'loanType',
  penalty_type: 'penaltyType',
  penalty_rate: 'penaltyRate',
  penalty_due: 'penaltyDue',
  loan_status: 'status',
  vehicle_condition: 'vehicleCondition',
  vehicle_type: 'vehicleType',
  registration_no: 'regNo',
  reg_no: 'regNo',
  market_valuation: 'marketValuation',
  previous_owner: 'previousOwner',
  rc_no: 'rcNo',
  rc_date: 'rcDate',
  mfg_year: 'mfgYear',
  odometer_km: 'odometerKm',
};

function canonicalHeader(value) {
  const key = String(value ?? '').replace(/^\uFEFF/, '').trim();
  const normalized = key.replace(/[^a-z0-9]/gi, '').toLowerCase();
  const alias = Object.entries(HEADER_ALIASES).find(([header]) => (
    header.replace(/[^a-z0-9]/gi, '').toLowerCase() === normalized
  ));
  if (alias) return alias[1];
  return key.replace(/[^a-z0-9]/gi, '').replace(/^([A-Z])/, (match) => match.toLowerCase());
}

function normalizeRow(row) {
  return Object.fromEntries(
    Object.entries(row || {}).map(([key, value]) => [canonicalHeader(key), value]),
  );
}

function parseAmount(value) {
  if (value === undefined || value === null || String(value).trim() === '') return null;
  const parsed = Number(String(value).replace(/[₹,\s]/g, ''));
  return Number.isFinite(parsed) ? roundMoney(parsed) : Number.NaN;
}

export function normalizeImportDate(value) {
  if (value instanceof Date && Number.isFinite(value.getTime())) {
    return value.toISOString().slice(0, 10);
  }
  const text = String(value ?? '').trim();
  if (!text) return '';
  const iso = text.match(/^(\d{4})-(\d{1,2})-(\d{1,2})(?:[T\s].*)?$/);
  if (iso) {
    const date = new Date(Date.UTC(Number(iso[1]), Number(iso[2]) - 1, Number(iso[3])));
    if (date.getUTCFullYear() === Number(iso[1])
      && date.getUTCMonth() === Number(iso[2]) - 1
      && date.getUTCDate() === Number(iso[3])) {
      return date.toISOString().slice(0, 10);
    }
    return '';
  }
  const dmy = text.match(/^(\d{1,2})[/-](\d{1,2})[/-](\d{4})$/);
  if (!dmy) return '';
  const date = new Date(Date.UTC(Number(dmy[3]), Number(dmy[2]) - 1, Number(dmy[1])));
  if (date.getUTCFullYear() !== Number(dmy[3])
    || date.getUTCMonth() !== Number(dmy[2]) - 1
    || date.getUTCDate() !== Number(dmy[1])) {
    return '';
  }
  return date.toISOString().slice(0, 10);
}

function parseInteger(value, fallback = null) {
  if (value === undefined || value === null || String(value).trim() === '') return fallback;
  const parsed = Number(value);
  return Number.isInteger(parsed) ? parsed : Number.NaN;
}

function normalizeLoanRow(rawRow, index) {
  const row = normalizeRow(rawRow);
  const rowNumber = parseInteger(rawRow?._rowNumber, index + 2);
  const firstEmiInput = row.firstEmiDate;
  const firstEmiDateProvided = firstEmiInput !== undefined && firstEmiInput !== null && String(firstEmiInput).trim() !== '';
  return {
    rowNumber,
    customerId: String(row.customerId ?? '').trim(),
    loanNo: String(row.loanNo ?? '').trim(),
    loanType: String(row.loanType ?? '').trim().toLowerCase(),
    loanDate: normalizeImportDate(row.loanDate),
    principalAmount: parseAmount(row.principalAmount),
    annualInterestRate: parseAmount(row.annualInterestRate) ?? 0,
    tenure: parseInteger(row.tenure),
    frequency: String(row.frequency ?? 'monthly').trim().toLowerCase(),
    interestType: String(row.interestType ?? 'flat').trim().toLowerCase(),
    firstEmiDate: normalizeImportDate(firstEmiInput),
    firstEmiDateProvided,
    paidInstallments: parseInteger(row.paidInstallments, 0),
    status: String(row.status ?? 'active').trim().toLowerCase(),
    penaltyDue: parseAmount(row.penaltyDue) ?? 0,
    penaltyType: String(row.penaltyType ?? 'percentage').trim().toLowerCase(),
    penaltyRate: parseAmount(row.penaltyRate) ?? 0,
    vehicleCondition: String(row.vehicleCondition ?? 'NEW').trim().toUpperCase(),
    vehicleType: String(row.vehicleType ?? '2W').trim(),
    brand: String(row.brand ?? '').trim(),
    model: String(row.model ?? '').trim(),
    regNo: String(row.regNo ?? '').trim(),
    previousOwner: String(row.previousOwner ?? '').trim(),
    rcNo: String(row.rcNo ?? '').trim(),
    rcDate: normalizeImportDate(row.rcDate),
    mfgYear: parseInteger(row.mfgYear),
    odometerKm: parseInteger(row.odometerKm),
    marketValuation: parseAmount(row.marketValuation),
  };
}

export function getLoanImportReferences(rawRows) {
  const normalized = (Array.isArray(rawRows) ? rawRows : []).map(normalizeRow);
  return {
    customerIds: [...new Set(normalized.map((row) => String(row.customerId ?? '').trim()).filter(Boolean))],
    loanNumbers: [...new Set(normalized.map((row) => String(row.loanNo ?? '').trim()).filter(Boolean))],
  };
}

export function validateLoanImportRows(rawRows, {
  customerIds = new Set(),
  existingLoanNumbers = new Set(),
  maxRows = 500,
  defaultLoanType = '',
} = {}) {
  const rows = Array.isArray(rawRows) ? rawRows : [];
  const errors = [];
  const duplicateWarnings = [];
  const validRows = [];
  const seenLoanNumbers = new Set();
  const customers = new Set([...customerIds].map((id) => String(id)));
  const existing = new Set([...existingLoanNumbers].map((number) => String(number).toLowerCase()));

  if (rows.length === 0) {
    return { totalRows: 0, validCount: 0, validRows, errors: [{ rowNumber: 0, loanNo: '', errors: ['Choose a file containing at least one loan row.'] }], duplicateWarnings };
  }
  if (rows.length > maxRows) {
    return { totalRows: rows.length, validCount: 0, validRows, errors: [{ rowNumber: 0, loanNo: '', errors: [`Import is limited to ${maxRows} rows per batch.`] }], duplicateWarnings };
  }

  rows.forEach((rawRow, index) => {
    const row = normalizeLoanRow(rawRow, index);
    if (!row.loanType && ['vehicle', 'mortgage'].includes(defaultLoanType)) row.loanType = defaultLoanType;
    const rowErrors = [];
    if (!row.loanNo) rowErrors.push('Loan number is required.');
    if (row.loanNo.length > 100) rowErrors.push('Loan number must be 100 characters or fewer.');
    if (!row.customerId) rowErrors.push('Customer ID is required.');
    else if (!customers.has(row.customerId)) rowErrors.push('Customer ID is not in the active branch and book.');
    if (!['vehicle', 'mortgage'].includes(row.loanType)) rowErrors.push('Loan type must be vehicle or mortgage.');
    else if (defaultLoanType && row.loanType !== defaultLoanType) {
      rowErrors.push(`Loan type must match the selected ${defaultLoanType} loan screen.`);
    }
    if (!row.loanDate) rowErrors.push('Loan date must be a valid YYYY-MM-DD or DD/MM/YYYY date.');
    if (!Number.isFinite(row.principalAmount) || row.principalAmount <= 0) rowErrors.push('Principal amount must be greater than zero.');
    if (!Number.isFinite(row.annualInterestRate) || row.annualInterestRate < 0 || row.annualInterestRate > 1000) {
      rowErrors.push('Annual interest rate must be between 0 and 1000.');
    }
    if (!Number.isInteger(row.tenure) || row.tenure < 1 || row.tenure > 600) rowErrors.push('Tenure must be between 1 and 600 installments.');
    if (!['monthly', 'weekly', 'daily'].includes(row.frequency)) rowErrors.push('Frequency must be monthly, weekly, or daily.');
    if (!['flat', 'reducing'].includes(row.interestType)) rowErrors.push('Interest type must be flat or reducing.');
    if (!Number.isInteger(row.paidInstallments) || row.paidInstallments < 0 || row.paidInstallments > row.tenure) {
      rowErrors.push('Paid installments must be between zero and tenure.');
    }
    if (row.firstEmiDateProvided && !row.firstEmiDate) rowErrors.push('First EMI date is invalid.');
    if (!['active', 'overdue', 'closed'].includes(row.status)) rowErrors.push('Status must be active, overdue, or closed.');
    if (!Number.isFinite(row.penaltyDue) || row.penaltyDue < 0) rowErrors.push('Penalty due cannot be negative.');
    if (!['fixed', 'percentage'].includes(row.penaltyType)) rowErrors.push('Penalty type must be fixed or percentage.');
    if (!Number.isFinite(row.penaltyRate) || row.penaltyRate < 0) rowErrors.push('Penalty rate cannot be negative.');
    if (!row.firstEmiDate && row.loanDate && row.frequency) row.firstEmiDate = addPeriod(row.loanDate, 1, row.frequency);
    if (row.loanType === 'vehicle' && !['NEW', 'USED'].includes(row.vehicleCondition)) {
      rowErrors.push('Vehicle condition must be NEW or USED.');
    }
    if (row.loanType === 'vehicle' && row.mfgYear !== null
      && (!Number.isInteger(row.mfgYear) || row.mfgYear < 1900 || row.mfgYear > new Date().getUTCFullYear() + 1)) {
      rowErrors.push('Manufacturing year is invalid.');
    }
    if (row.loanType === 'vehicle' && row.odometerKm !== null
      && (!Number.isInteger(row.odometerKm) || row.odometerKm < 0)) {
      rowErrors.push('Odometer cannot be negative.');
    }

    const numberKey = row.loanNo.toLowerCase();
    if (numberKey && (existing.has(numberKey) || seenLoanNumbers.has(numberKey))) {
      duplicateWarnings.push({
        rowNumber: row.rowNumber,
        loanNo: row.loanNo,
        message: existing.has(numberKey)
          ? 'Loan number already exists in the active branch and book.'
          : 'Loan number is repeated in this file.',
      });
      rowErrors.push('Duplicate loan number; this row will not be imported.');
    }
    if (!rowErrors.length) {
      try {
        calculateLoanPlan({
          principal: row.principalAmount,
          annualRate: row.annualInterestRate,
          tenure: row.tenure,
          frequency: row.frequency,
          interestType: row.interestType,
          firstEmiDate: row.firstEmiDate,
        });
        validRows.push(row);
      } catch (error) {
        rowErrors.push(`Loan schedule could not be calculated: ${error.message}`);
      }
    }
    if (numberKey) seenLoanNumbers.add(numberKey);
    if (rowErrors.length) errors.push({ rowNumber: row.rowNumber, loanNo: row.loanNo, errors: rowErrors });
  });

  return { totalRows: rows.length, validCount: validRows.length, validRows, errors, duplicateWarnings };
}

export function createImportedLoanRecords(rows, {
  branchId,
  bookType,
  createdBy,
  now = new Date().toISOString(),
  idFactory = () => randomUUID(),
} = {}) {
  return rows.map((row) => {
    const today = String(now).slice(0, 10);
    const firstEmiDate = row.firstEmiDate || addPeriod(row.loanDate, 1, row.frequency);
    const plan = calculateLoanPlan({
      principal: row.principalAmount,
      annualRate: row.annualInterestRate,
      tenure: row.tenure,
      frequency: row.frequency,
      interestType: row.interestType,
      firstEmiDate,
    });
    const paidCount = row.paidInstallments;
    const schedule = plan.schedule.map((installment, index) => ({
      ...installment,
      status: index < paidCount ? 'paid' : (installment.dueDate <= today ? 'due' : 'upcoming'),
      ...(index < paidCount ? {
        paidPrincipal: installment.principalComponent,
        paidInterest: installment.interestComponent,
      } : {}),
    }));
    const paidPrincipal = roundMoney(schedule.reduce((sum, installment) => sum + installment.paidPrincipal, 0));
    const paidInterest = roundMoney(schedule.reduce((sum, installment) => sum + installment.paidInterest, 0));
    const vehicle = row.loanType === 'vehicle'
      ? {
        vehicleCondition: row.vehicleCondition,
        type: row.vehicleType || '2W',
        brand: row.brand,
        model: row.model,
        regNo: row.regNo,
        previousOwner: row.previousOwner,
        rcNo: row.rcNo,
        rcDate: row.rcDate,
        mfgYear: row.mfgYear,
        odometerKm: row.odometerKm,
        marketValuation: row.marketValuation,
        valuation: row.marketValuation,
      }
      : null;

    return {
      id: `LN-IMP-${idFactory()}`,
      loanNo: row.loanNo,
      loanType: row.loanType,
      branchId,
      bookType,
      customerId: row.customerId,
      principalAmount: plan.principal,
      annualInterestRate: plan.annualRate,
      interestType: plan.interestType,
      interestTiming: 'post',
      repaymentType: 'emi',
      tenure: plan.tenure,
      frequency: plan.frequency,
      emiAmount: plan.emiAmount,
      totalInterest: plan.totalInterest,
      totalPayable: plan.totalPayable,
      preInterestDeducted: 0,
      netDisbursedAmount: plan.netDisbursedAmount,
      outstandingPrincipal: roundMoney(Math.max(0, plan.principal - paidPrincipal)),
      outstandingInterest: roundMoney(Math.max(0, plan.totalInterest - paidInterest)),
      paidPrincipal,
      paidInterest,
      paidInstallments: paidCount,
      odPenaltyDue: row.penaltyDue,
      penaltyType: row.penaltyType,
      penaltyRate: row.penaltyRate,
      status: paidCount === plan.tenure ? 'closed' : row.status,
      disbursementDate: row.loanDate,
      firstEmiDate: plan.firstEmiDate,
      maturityDate: plan.maturityDate,
      createdAt: now,
      disbursementMode: 'bank',
      disbursedCashAmount: 0,
      disbursedBankAmount: 0,
      openingBalanceImported: true,
      ledgerPostingStatus: 'not_posted',
      importedBy: createdBy,
      vehicleCondition: row.loanType === 'vehicle' ? row.vehicleCondition : null,
      vehicle,
      mortgage: row.loanType === 'mortgage' ? {} : null,
      schedule,
    };
  });
}

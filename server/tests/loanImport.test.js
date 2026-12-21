import test from 'node:test';
import assert from 'node:assert/strict';
import {
  createImportedLoanRecords,
  normalizeImportDate,
  validateLoanImportRows,
} from '../services/loanImportService.js';
import { readLoanImportFile } from '../../src/services/loanImport.js';

const row = (overrides = {}) => ({
  loanNo: 'VL-IMPORT-001',
  customerId: 'CUST-1',
  loanType: 'vehicle',
  loanDate: '2025-01-15',
  principalAmount: '100,000',
  annualInterestRate: '12',
  tenure: '12',
  frequency: 'monthly',
  interestType: 'flat',
  paidInstallments: '2',
  status: 'active',
  vehicleCondition: 'USED',
  ...overrides,
});

test('loan import normalizes supported date formats and rejects impossible dates', () => {
  assert.equal(normalizeImportDate('2025-02-28'), '2025-02-28');
  assert.equal(normalizeImportDate('28/02/2025'), '2025-02-28');
  assert.equal(normalizeImportDate('31/02/2025'), '');
});

test('loan import preview validates active-scope customers and detects duplicates', () => {
  const preview = validateLoanImportRows([
    row(),
    row({ loanNo: 'VL-IMPORT-001', _rowNumber: 3 }),
    row({ loanNo: 'VL-IMPORT-002', customerId: 'OTHER-CUSTOMER', _rowNumber: 4 }),
    row({ loanNo: 'VL-EXISTING', _rowNumber: 5 }),
  ], {
    customerIds: new Set(['CUST-1']),
    existingLoanNumbers: new Set(['vl-existing']),
  });

  assert.equal(preview.totalRows, 4);
  assert.equal(preview.validCount, 1);
  assert.equal(preview.errors.length, 3);
  assert.equal(preview.duplicateWarnings.length, 2);
  assert.match(preview.errors[1].errors.join(' '), /active branch and book/);
});

test('imported opening-balance loans build paid schedule history without ledger disbursement', () => {
  const preview = validateLoanImportRows([row()], {
    customerIds: new Set(['CUST-1']),
  });
  assert.equal(preview.validCount, 1);
  const [loan] = createImportedLoanRecords(preview.validRows, {
    branchId: 'BR-1',
    bookType: 'unaccounted',
    createdBy: 'USER-1',
    now: '2025-12-01T00:00:00.000Z',
    idFactory: () => 'fixed-id',
  });

  assert.equal(loan.id, 'LN-IMP-fixed-id');
  assert.equal(loan.bookType, 'unaccounted');
  assert.equal(loan.schedule.length, 12);
  assert.equal(loan.schedule[0].status, 'paid');
  assert.equal(loan.schedule[1].status, 'paid');
  assert.equal(loan.schedule[2].status, 'due');
  assert.equal(loan.disbursedCashAmount, 0);
  assert.equal(loan.disbursedBankAmount, 0);
  assert.equal(loan.openingBalanceImported, true);
  assert.equal(loan.ledgerPostingStatus, 'not_posted');
  assert.ok(loan.outstandingPrincipal < loan.principalAmount);
});

test('loan import rejects invalid terms and dates rather than silently defaulting them', () => {
  const preview = validateLoanImportRows([
    row({ loanDate: 'not-a-date', firstEmiDate: 'not-a-date', tenure: '0' }),
  ], { customerIds: new Set(['CUST-1']) });

  assert.equal(preview.validCount, 0);
  assert.match(preview.errors[0].errors.join(' '), /Loan date|First EMI date|Tenure/);
});

test('loan import parses CSV quoting and XLSX workbook rows', async () => {
  const csvRows = await readLoanImportFile({
    name: 'loans.csv',
    text: async () => 'loanNo,customerId,loanType,loanDate,principalAmount\nVL-1,CUST-1,vehicle,2025-01-15,"10,000"\n\nVL-3,CUST-1,vehicle,2025-01-15,20000',
  });
  assert.equal(csvRows[0].loanNo, 'VL-1');
  assert.equal(csvRows[0].principalAmount, '10,000');
  assert.equal(csvRows[0]._rowNumber, 2);
  assert.equal(csvRows[1]._rowNumber, 4);

  const module = await import('exceljs');
  const ExcelJS = module.default || module;
  const workbook = new ExcelJS.Workbook();
  const sheet = workbook.addWorksheet('Loans');
  sheet.addRow(['loanNo', 'customerId', 'loanType', 'loanDate', 'principalAmount']);
  sheet.addRow(['VL-2', 'CUST-1', 'vehicle', new Date('2025-01-15T00:00:00.000Z'), 10000]);
  const content = await workbook.xlsx.writeBuffer();
  const xlsxRows = await readLoanImportFile({
    name: 'loans.xlsx',
    arrayBuffer: async () => content,
  });
  assert.equal(xlsxRows[0].loanNo, 'VL-2');
  assert.equal(xlsxRows[0].loanDate.toISOString().slice(0, 10), '2025-01-15');
  assert.equal(xlsxRows[0]._rowNumber, 2);
});

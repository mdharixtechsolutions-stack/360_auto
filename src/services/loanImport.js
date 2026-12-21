export const LOAN_IMPORT_HEADERS = [
  'loanNo',
  'customerId',
  'loanType',
  'loanDate',
  'principalAmount',
  'annualInterestRate',
  'tenure',
  'frequency',
  'interestType',
  'firstEmiDate',
  'paidInstallments',
  'status',
  'penaltyDue',
  'penaltyType',
  'penaltyRate',
  'vehicleCondition',
  'vehicleType',
  'brand',
  'model',
  'regNo',
  'previousOwner',
  'rcNo',
  'rcDate',
  'mfgYear',
  'odometerKm',
  'marketValuation',
];

function parseCsv(text) {
  const rows = [];
  const rowNumbers = [];
  let row = [];
  let cell = '';
  let quoted = false;
  let lineNumber = 1;
  let rowStartLine = 1;
  const input = String(text).replace(/^\uFEFF/, '');

  for (let index = 0; index < input.length; index += 1) {
    const character = input[index];
    if (quoted) {
      if (character === '"' && input[index + 1] === '"') {
        cell += '"';
        index += 1;
      } else if (character === '"') {
        quoted = false;
      } else {
        cell += character;
        if (character === '\n') lineNumber += 1;
        else if (character === '\r') {
          if (input[index + 1] === '\n') {
            cell += '\n';
            index += 1;
          }
          lineNumber += 1;
        }
      }
    } else if (character === '"' && cell.length === 0) {
      quoted = true;
    } else if (character === ',') {
      row.push(cell);
      cell = '';
    } else if (character === '\n' || character === '\r') {
      if (character === '\r' && input[index + 1] === '\n') index += 1;
      row.push(cell);
      if (row.some((value) => String(value).trim() !== '')) {
        rows.push(row);
        rowNumbers.push(rowStartLine);
      }
      row = [];
      cell = '';
      lineNumber += 1;
      rowStartLine = lineNumber;
    } else {
      cell += character;
    }
  }
  row.push(cell);
  if (row.some((value) => String(value).trim() !== '')) {
    rows.push(row);
    rowNumbers.push(rowStartLine);
  }
  if (quoted) throw new Error('The CSV file has an unclosed quoted field.');
  if (!rows.length) throw new Error('The selected file is empty.');

  const headers = rows[0].map((header) => String(header).trim().replace(/^\uFEFF/, ''));
  if (headers.some((header) => !header)) throw new Error('Every CSV column must have a header.');
  return rows.slice(1).map((values, index) => ({
    ...Object.fromEntries(headers.map((header, column) => [header, values[column] ?? ''])),
    _rowNumber: rowNumbers[index + 1],
  }));
}

function cellValue(value) {
  if (value instanceof Date) return value;
  if (value && typeof value === 'object') {
    if (Array.isArray(value.richText)) return value.richText.map((item) => item.text || '').join('');
    if (typeof value.text === 'string') return value.text;
    if (value.result !== undefined) return value.result;
  }
  return value ?? '';
}

export async function readLoanImportFile(file) {
  const extension = file.name.split('.').pop()?.toLowerCase();
  if (extension === 'csv') return parseCsv(await file.text());
  if (extension !== 'xlsx') throw new Error('Choose a .csv or .xlsx file.');

  const module = await import('exceljs');
  const ExcelJS = module.default || module;
  const workbook = new ExcelJS.Workbook();
  await workbook.xlsx.load(await file.arrayBuffer());
  const worksheet = workbook.worksheets[0];
  if (!worksheet || worksheet.rowCount < 2) throw new Error('The workbook must contain a header row and at least one loan row.');
  const headerRow = worksheet.getRow(1);
  const headers = headerRow.values.slice(1).map((value) => String(cellValue(value)).trim());
  if (headers.some((header) => !header)) throw new Error('Every XLSX column must have a header.');

  const parsedRows = [];
  worksheet.eachRow((excelRow, rowNumber) => {
    if (rowNumber === 1) return;
    const values = excelRow.values.slice(1);
    if (!values.some((value) => String(cellValue(value)).trim() !== '')) return;
    parsedRows.push({
      ...Object.fromEntries(headers.map((header, index) => [header, cellValue(values[index])])),
      _rowNumber: rowNumber,
    });
  });
  if (!parsedRows.length) throw new Error('The workbook contains no loan rows.');
  return parsedRows;
}

export async function downloadXlsx(filename, sheetName, headers, rows) {
  const module = await import('exceljs');
  const ExcelJS = module.default || module;
  const workbook = new ExcelJS.Workbook();
  const sheet = workbook.addWorksheet(sheetName);
  sheet.columns = headers.map((header) => ({
    header,
    width: Math.max(14, Math.min(32, String(header).length + 4)),
  }));
  rows.forEach((row) => sheet.addRow(row));
  sheet.views = [{ state: 'frozen', ySplit: 1 }];
  sheet.getRow(1).font = { bold: true, color: { argb: 'FF1E3A8A' } };

  const content = await workbook.xlsx.writeBuffer();
  const blob = new Blob([content], {
    type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  anchor.click();
  URL.revokeObjectURL(url);
}

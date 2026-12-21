import React, { useState } from 'react';
import { AlertCircle, Download, FileSpreadsheet, Upload } from 'lucide-react';
import { api } from '../services/api.js';
import { downloadCsv } from '../services/api.js';
import { downloadXlsx, LOAN_IMPORT_HEADERS, readLoanImportFile } from '../services/loanImport.js';
import { inputCls, primaryBtnCls, secondaryBtnCls } from './ui/Primitives.jsx';
import { Modal } from './ui/DataWidgets.jsx';

function createIdempotencyKey() {
  if (globalThis.crypto?.randomUUID) return globalThis.crypto.randomUUID();
  return `loan-import-${Date.now()}-${Math.random().toString(16).slice(2)}`;
}

export default function LoanImportModal({ open, data, loanType, onClose, onImported, onToast, onRequireAuth }) {
  const [rows, setRows] = useState([]);
  const [fileName, setFileName] = useState('');
  const [preview, setPreview] = useState(null);
  const [idempotencyKey, setIdempotencyKey] = useState(createIdempotencyKey);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const reset = () => {
    setRows([]);
    setFileName('');
    setPreview(null);
    setError('');
    setIdempotencyKey(createIdempotencyKey());
  };

  const handleClose = () => {
    if (busy) return;
    reset();
    onClose();
  };

  const handleFile = async (event) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    setBusy(true);
    setError('');
    setPreview(null);
    try {
      const parsedRows = await readLoanImportFile(file);
      setRows(parsedRows);
      setFileName(file.name);
      const result = await api.post('/loans/import/preview', { rows: parsedRows, loanType });
      setPreview(result);
    } catch (requestError) {
      if (requestError.status === 401) onRequireAuth?.();
      else setError(requestError.message || 'Unable to parse or validate this file.');
    } finally {
      setBusy(false);
    }
  };

  const handleImport = async () => {
    if (!preview?.validCount || preview.errors?.length || busy) return;
    setBusy(true);
    setError('');
    try {
      const result = await api.post('/loans/import', { rows, loanType, idempotencyKey });
      onToast?.(result.duplicate
        ? 'This import was already processed; no duplicate loans were created.'
        : `${result.imported} loan(s) imported. No opening-balance ledger entries were posted.`);
      await onImported?.(result);
      reset();
      onClose();
    } catch (requestError) {
      if (requestError.status === 401) onRequireAuth?.();
      else setError(requestError.message || 'Import failed. No loan rows were committed.');
    } finally {
      setBusy(false);
    }
  };

  const branchName = data.branches?.find((branch) => branch.id === data.activeBranchId)?.name
    || data.activeBranchId
    || 'Active branch';
  const bookLabel = data.bookType === 'unaccounted' ? 'Unaccounted book' : 'Accounted book';
  const canImport = preview?.validCount > 0 && !preview.errors?.length && !busy;

  return (
    <Modal
      open={open}
      title="Import Loan Accounts"
      subtitle="Preview and validate rows before an all-or-nothing database transaction."
      maxWidth="max-w-5xl"
      onClose={handleClose}
    >
      <div className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-blue-200 bg-blue-50/70 px-4 py-3">
          <div>
            <div className="text-sm font-bold text-blue-950">Import scope is fixed by your current session</div>
            <div className="text-xs text-blue-800">{branchName} · {bookLabel} · {loanType === 'mortgage' ? 'Mortgage loans' : 'Vehicle loans'}</div>
          </div>
          <div className="flex flex-wrap gap-2">
            <button type="button" className={secondaryBtnCls} onClick={() => downloadCsv('360auto-loan-import-template.csv', LOAN_IMPORT_HEADERS, [])}>
              <Download className="h-4 w-4" /> CSV Template
            </button>
            <button
              type="button"
              className={secondaryBtnCls}
              onClick={() => downloadXlsx('360auto-loan-import-template.xlsx', 'Loans', LOAN_IMPORT_HEADERS, [])
                .catch((downloadError) => setError(downloadError.message || 'Unable to create the XLSX template.'))}
            >
              <FileSpreadsheet className="h-4 w-4" /> XLSX Template
            </button>
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-4">
          <label className="block text-sm font-semibold text-slate-800" htmlFor="loan-import-file">Choose CSV or XLSX file</label>
          <div className="mt-2 flex flex-wrap items-center gap-3">
            <input
              id="loan-import-file"
              type="file"
              accept=".csv,.xlsx,text/csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
              className={`${inputCls} max-w-xl`}
              onChange={handleFile}
              disabled={busy}
            />
            {fileName && <span className="text-xs text-slate-600">{fileName} · {rows.length} data row(s)</span>}
          </div>
          <p className="mt-2 text-xs leading-5 text-slate-500">
            Required columns: loanNo, customerId, loanType, loanDate, principalAmount, annualInterestRate, tenure. Up to 500 rows. Use customer IDs already present in this branch and book.
          </p>
        </div>

        {busy && <div className="text-sm font-medium text-blue-700" role="status">Reading and validating…</div>}
        {error && (
          <div className="flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 p-3 text-sm text-rose-800" role="alert">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        {preview && (
          <div className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 bg-slate-50 px-4 py-3">
              <div className="text-sm font-semibold text-slate-800">
                Dry-run result: {preview.validCount} valid of {preview.totalRows} row(s)
              </div>
              <div className="text-xs font-medium text-emerald-800">No data saved during preview</div>
            </div>
            {preview.errors?.length > 0 && (
              <div className="max-h-56 overflow-auto rounded-xl border border-rose-200">
                <div className="sticky top-0 bg-rose-50 px-3 py-2 text-xs font-bold text-rose-800">
                  {preview.errors.length} row(s) need attention
                </div>
                <div className="divide-y divide-rose-100">
                  {preview.errors.slice(0, 100).map((item) => (
                    <div key={`${item.rowNumber}-${item.loanNo}`} className="px-3 py-2 text-xs text-rose-800">
                      <strong>Row {item.rowNumber}{item.loanNo ? ` · ${item.loanNo}` : ''}:</strong> {item.errors.join(' ')}
                    </div>
                  ))}
                </div>
              </div>
            )}
            {preview.duplicateWarnings?.length > 0 && (
              <div className="max-h-40 overflow-auto rounded-xl border border-amber-200 bg-amber-50/60">
                <div className="px-3 py-2 text-xs font-bold text-amber-900">Duplicate warnings</div>
                {preview.duplicateWarnings.slice(0, 50).map((item) => (
                  <div key={`${item.rowNumber}-${item.loanNo}`} className="px-3 py-1.5 text-xs text-amber-900">
                    Row {item.rowNumber} · {item.loanNo}: {item.message}
                  </div>
                ))}
              </div>
            )}
            <div className="rounded-xl border border-emerald-200 bg-emerald-50/70 p-3 text-xs leading-5 text-emerald-900">
              Imported loans are opening balances: this operation creates loan and schedule records only. It does not create disbursement vouchers or ledger postings. Existing loan numbers in this branch/book block the batch.
            </div>
          </div>
        )}

        <div className="flex flex-wrap justify-end gap-2 border-t border-slate-100 pt-4">
          <button type="button" className={secondaryBtnCls} onClick={handleClose} disabled={busy}>Cancel</button>
          <button type="button" className={primaryBtnCls} onClick={handleImport} disabled={!canImport}>
            <Upload className="h-4 w-4" />
            {busy ? 'Working…' : `Import ${preview?.validCount || 0} Loan(s)`}
          </button>
        </div>
      </div>
    </Modal>
  );
}

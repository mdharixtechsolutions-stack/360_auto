import React, { useState } from 'react';
import {
  Save,
  Download,
  Upload,
  Smartphone,
  CarFront,
  Printer,
  Trash2,
  DatabaseBackup,
  FileSpreadsheet,
  MessageCircle,
  Building2,
} from 'lucide-react';
import { QRCodeSVG } from 'qrcode.react';
import { PageHeader, SectionCard, Field, inputCls, primaryBtnCls, secondaryBtnCls, dangerBtnCls } from '../components/ui/Primitives.jsx';
import MobileApkCenter from '../components/MobileApkCenter.jsx';
import { api } from '../services/api.js';
import { LANGUAGES } from '../i18n/translations.js';
import { INDIAN_STATES, STATE_REGISTRATION_FORMATS } from '../../shared/indianValidation.js';

function parseCsvRows(text) {
  const lines = String(text || '').split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
  if (lines.length < 2) return [];
  const split = (line) => line.match(/(".*?"|[^",\s]+)(?=\s*,|\s*$)/g)?.map((s) => s.replace(/^"|"$/g, '').trim()) || line.split(',').map((s) => s.replace(/^"|"$/g, '').trim());
  const headers = split(lines[0]).map((h) => h.toLowerCase().replace(/[^a-z0-9]/g, ''));
  return lines.slice(1).map((line) => {
    const vals = split(line);
    const obj = {};
    headers.forEach((h, i) => {
      if (h.includes('name')) obj.fullName = vals[i];
      else if (h.includes('phone') || h.includes('mobile')) obj.phone = vals[i];
      else if (h.includes('state')) obj.state = vals[i];
      else if (h.includes('district')) obj.district = vals[i];
      else if (h.includes('city')) obj.city = vals[i];
      else if (h.includes('place')) obj.place = vals[i];
      else if (h.includes('area')) obj.area = vals[i];
      else if (h.includes('address')) obj.address = vals[i];
      else if (h.includes('aadhaar')) obj.aadhaar = vals[i];
      else if (h.includes('pan')) obj.pan = vals[i];
      else if (h.includes('income')) obj.monthlyIncome = Number(vals[i]) || 30000;
      else if (h.includes('occupation')) obj.occupation = vals[i];
      else if (h.includes('branch')) obj.branchId = vals[i];
    });
    return obj;
  }).filter((r) => r.fullName && r.phone);
}

export default function SettingsViews({
  activeView,
  data,
  lang,
  onChangeLang,
  onOpenMobilePreview,
  onOpenPrinterSettings,
  onRefresh,
  onToast,
  onRequireAuth,
}) {
  const [company, setCompany] = useState({
    ...(data.company || {}),
    defaultSettlementPct: data.company?.defaultSettlementPct ?? data.settings?.defaultSettlementPct ?? 2.5,
  });
  const [waTemplates, setWaTemplates] = useState({
    dueReminder: data.settings?.whatsappTemplates?.dueReminder || 'Dear {{customerName}}, reminder from {{companyName}}: Loan {{loanNo}} due amount {{amount}} is pending. Pay via UPI: {{upiId}}.',
    overdueReminder: data.settings?.whatsappTemplates?.overdueReminder || 'URGENT: Dear {{customerName}}, Loan {{loanNo}} is {{dpd}} days overdue ({{amount}}). Please settle today to avoid penalty.',
    settlementOffer: data.settings?.whatsappTemplates?.settlementOffer || 'Dear {{customerName}}, one-time settlement quote for Loan {{loanNo}} is {{amount}}. Contact office to collect NOC.',
    nocReady: data.settings?.whatsappTemplates?.nocReady || 'Congratulations {{customerName}}! Your Loan {{loanNo}} is closed. NOC / Form 35 is ready at our branch.',
  });
  const [prefixes, setPrefixes] = useState(data.settings?.prefixes || []);
  const [vehicleRegistrationFormats, setVehicleRegistrationFormats] = useState({
    ...STATE_REGISTRATION_FORMATS,
    ...(data.settings?.vehicleRegistrationFormats || {}),
  });
  const [receiptDesign, setReceiptDesign] = useState(data.settings?.receiptDesign || {});
  const [activeTplId, setActiveTplId] = useState(data.templates[0]?.id || '');
  const [tplDraft, setTplDraft] = useState('');
  const [busyIo, setBusyIo] = useState(false);
  const [logoUploading, setLogoUploading] = useState(false);

  const saveCompany = async (e) => {
    e.preventDefault();
    try {
      await api.put('/settings/company', {
        ...company,
        defaultSettlementPct: Number(company.defaultSettlementPct) || 0,
        whatsappTemplates: waTemplates,
      });
      onToast('Company profile, Settlement %, UPI QR & WhatsApp templates updated.');
      onRefresh();
    } catch (err) {
      if (err.status === 401) onRequireAuth();
      else onToast(err.message, 'error');
    }
  };

  const handleQrUpload = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 1.5 * 1024 * 1024) {
      return onToast('QR image must be under 1.5 MB.', 'error');
    }
    const reader = new FileReader();
    reader.onload = () => {
      setCompany((prev) => ({ ...prev, paymentQrImage: String(reader.result || '') }));
    };
    reader.readAsDataURL(file);
  };

  const handleCompanyLogoUpload = async (e) => {
    const input = e.currentTarget;
    const file = input.files?.[0];
    if (!file) return;
    if (!['image/png', 'image/jpeg', 'image/webp'].includes(file.type)) {
      input.value = '';
      return onToast('Company logo must be a PNG, JPEG, or WebP image.', 'error');
    }
    if (file.size > 2 * 1024 * 1024) {
      input.value = '';
      return onToast('Company logo must be no larger than 2 MB.', 'error');
    }

    setLogoUploading(true);
    try {
      const dataUrl = await new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result || ''));
        reader.onerror = () => reject(new Error('Could not read the selected logo image.'));
        reader.readAsDataURL(file);
      });
      const result = await api.post('/settings/company/logo', { dataUrl });
      setCompany((current) => ({ ...current, ...result.company }));
      await onRefresh?.();
      onToast('Company logo uploaded and saved.');
    } catch (err) {
      if (err.status === 401) onRequireAuth();
      else onToast(err.message || 'Company logo upload failed.', 'error');
    } finally {
      input.value = '';
      setLogoUploading(false);
    }
  };

  const handleDownloadBackup = async () => {
    setBusyIo(true);
    try {
      const payload = await api.get('/backup');
      const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `360auto_backup_${new Date().toISOString().slice(0, 10)}.json`;
      a.click();
      URL.revokeObjectURL(url);
      onToast('Full ERP JSON backup downloaded.');
    } catch (err) {
      if (err.status === 401) onRequireAuth();
      else onToast(err.message, 'error');
    } finally {
      setBusyIo(false);
    }
  };

  const handleRestoreBackup = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setBusyIo(true);
    try {
      const text = await file.text();
      const snapshot = JSON.parse(text);
      const res = await api.post('/restore', { snapshot });
      onToast(`Restored backup: ${res.loans} loans, ${res.customers} customers.`);
      onRefresh();
    } catch (err) {
      if (err.status === 401) onRequireAuth();
      else onToast(err.message || 'Invalid backup JSON file.', 'error');
    } finally {
      e.target.value = '';
      setBusyIo(false);
    }
  };

  const handleImportCustomersCsv = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setBusyIo(true);
    try {
      const text = await file.text();
      const rows = parseCsvRows(text);
      if (!rows.length) {
        return onToast('No valid rows found. Include fullName and phone columns.', 'error');
      }
      const res = await api.post('/import/customers', { rows });
      onToast(`Imported ${res.imported} customers from CSV.${res.invalidRows?.length ? ` ${res.invalidRows.length} row(s) need validation fixes.` : ''}`);
      onRefresh();
    } catch (err) {
      if (err.status === 401) onRequireAuth();
      else onToast(err.message || 'CSV import failed.', 'error');
    } finally {
      e.target.value = '';
      setBusyIo(false);
    }
  };

  const downloadSampleCsv = () => {
    const csv = 'fullName,phone,state,district,city,place,area,address,aadhaar,pan,occupation,monthlyIncome\nPrakash S,9840012345,Tamil Nadu,Chennai,Chennai,T.Nagar,T.Nagar,Chennai,451234567890,ABCDE1234F,Business,45000\n';
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = '360auto_customers_sample.csv';
    a.click();
    URL.revokeObjectURL(url);
  };

  const savePrefixes = async () => {
    try {
      await api.put('/settings/prefixes', { prefixes });
      onToast('Prefix auto-numbering rules saved.');
      onRefresh();
    } catch (err) {
      if (err.status === 401) onRequireAuth();
      else onToast(err.message, 'error');
    }
  };

  const saveVehicleRegistrationFormats = async () => {
    try {
      const result = await api.put('/settings/vehicle-registration', { formats: vehicleRegistrationFormats });
      setVehicleRegistrationFormats(result.vehicleRegistrationFormats || vehicleRegistrationFormats);
      onToast('State-wise vehicle registration formats saved.');
      onRefresh();
    } catch (err) {
      if (err.status === 401) onRequireAuth();
      else onToast(err.message, 'error');
    }
  };

  const saveReceiptDesign = async () => {
    try {
      await api.put('/settings/receipt-design', receiptDesign);
      onToast('Receipt design saved.');
      onRefresh();
    } catch (err) {
      if (err.status === 401) onRequireAuth();
      else onToast(err.message, 'error');
    }
  };

  const saveTemplate = async (tpl) => {
    try {
      await api.put(`/settings/templates/${tpl.id}`, { body: tplDraft || tpl.body });
      onToast(`Template "${tpl.name}" saved.`);
      onRefresh();
    } catch (err) {
      if (err.status === 401) onRequireAuth();
      else onToast(err.message, 'error');
    }
  };

  if (activeView === 'settings-prefix') {
    return (
      <div className="space-y-5">
        <PageHeader
          title="Prefix & Auto-Numbering"
          subtitle="Configure numbering sequences for Vehicle Loan, Mortgage Loan, Billing Receipt, Seizing Memo, and NOC"
          actions={<button type="button" onClick={savePrefixes} className={primaryBtnCls}><Save className="w-4 h-4" />Save Prefixes</button>}
        />
        <SectionCard>
          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead>
                <tr className="border-b border-slate-200 text-slate-500 text-left">
                  <th className="py-2 pr-3 font-semibold">Document Type</th>
                  <th className="py-2 pr-3 font-semibold">Prefix</th>
                  <th className="py-2 pr-3 font-semibold">Separator</th>
                  <th className="py-2 pr-3 font-semibold">Include Year</th>
                  <th className="py-2 pr-3 font-semibold">Next #</th>
                  <th className="py-2 font-semibold">Live Sample</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {prefixes.map((p, idx) => {
                  const sample = `${p.prefix}${p.separator}${p.includeYear ? '2026' + p.separator : ''}${String(p.nextNumber).padStart(p.padding || 4, '0')}`;
                  return (
                    <tr key={p.key}>
                      <td className="py-2.5 pr-3 font-semibold text-slate-900">{p.label}</td>
                      <td className="py-2.5 pr-3"><input className={`${inputCls} w-24 py-1`} value={p.prefix} onChange={(e) => { const next = [...prefixes]; next[idx] = { ...p, prefix: e.target.value }; setPrefixes(next); }} /></td>
                      <td className="py-2.5 pr-3"><input className={`${inputCls} w-16 py-1`} value={p.separator} onChange={(e) => { const next = [...prefixes]; next[idx] = { ...p, separator: e.target.value }; setPrefixes(next); }} /></td>
                      <td className="py-2.5 pr-3">
                        <input type="checkbox" className="w-4 h-4 accent-blue-600" checked={p.includeYear} onChange={(e) => { const next = [...prefixes]; next[idx] = { ...p, includeYear: e.target.checked }; setPrefixes(next); }} />
                      </td>
                      <td className="py-2.5 pr-3"><input type="number" className={`${inputCls} w-24 py-1`} value={p.nextNumber} onChange={(e) => { const next = [...prefixes]; next[idx] = { ...p, nextNumber: Number(e.target.value) }; setPrefixes(next); }} /></td>
                      <td className="py-2.5 font-mono font-bold text-blue-700">{sample}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </SectionCard>
        <SectionCard
          title="Vehicle Registration Formats"
          subtitle="Indian state and union-territory prefixes; formatting is normalized and validated on loan entry."
          right={<button type="button" onClick={saveVehicleRegistrationFormats} className={primaryBtnCls}><Save className="h-4 w-4" />Save Formats</button>}
        >
          <div className="max-h-[28rem] overflow-auto">
            <table className="w-full text-xs">
              <thead className="sticky top-0 bg-white text-left text-slate-500">
                <tr className="border-b border-slate-200">
                  <th className="py-2 pr-3 font-semibold">State / Union Territory</th>
                  <th className="py-2 pr-3 font-semibold">Prefix</th>
                  <th className="py-2 pr-3 font-semibold">Registration format</th>
                  <th className="py-2 font-semibold">Example</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {INDIAN_STATES.map(({ code, name }) => {
                  const pattern = vehicleRegistrationFormats[code]?.pattern || STATE_REGISTRATION_FORMATS[code].pattern;
                  return (
                    <tr key={code}>
                      <td className="py-2 pr-3 font-medium text-slate-800">{name}</td>
                      <td className="py-2 pr-3 font-mono font-bold text-blue-700">{code}</td>
                      <td className="py-2 pr-3">
                        <input
                          className={`${inputCls} max-w-56 font-mono`}
                          value={pattern}
                          aria-label={`${name} vehicle registration format`}
                          onChange={(event) => setVehicleRegistrationFormats((current) => ({
                            ...current,
                            [code]: { name, pattern: event.target.value.toUpperCase() },
                          }))}
                        />
                      </td>
                      <td className="py-2 font-mono text-slate-600">{pattern.replace('##', '09').replace('AAA', 'ABC').replace('####', '1234')}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          <p className="mt-3 text-[11px] text-slate-500">Format tokens: # for digits and A for letters, for example TN-##-AAA-####. Formats are configuration metadata; validation enforces valid state prefix and Indian registration structure.</p>
        </SectionCard>
      </div>
    );
  }

  if (activeView === 'settings-receipt') {
    const previewWidth = receiptDesign.paperSize === '58mm' ? 'max-w-[230px]' : receiptDesign.paperSize === 'A4' ? 'max-w-md' : 'max-w-[310px]';
    return (
      <div className="space-y-5">
        <PageHeader
          title="Receipt Design"
          subtitle="Customize thermal 58mm / 80mm or A4 receipt layout, header/footer text, UPI QR code & split breakdown toggles"
          actions={
            <>
              {onOpenPrinterSettings && (
                <button type="button" onClick={onOpenPrinterSettings} className={secondaryBtnCls}>
                  <Printer className="w-4 h-4" /> Bluetooth Printer
                </button>
              )}
              <button type="button" onClick={saveReceiptDesign} className={primaryBtnCls}><Save className="w-4 h-4" />Save Design</button>
            </>
          }
        />
        <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
          <SectionCard title="Layout Options" className="space-y-3">
            <div className="space-y-3">
              <Field label="Paper Size">
                <select className={inputCls} value={receiptDesign.paperSize || '80mm'} onChange={(e) => setReceiptDesign({ ...receiptDesign, paperSize: e.target.value })}>
                  <option value="58mm">58mm Thermal (Bluetooth)</option>
                  <option value="80mm">80mm Thermal POS</option>
                  <option value="A4">A4 Laser / PDF</option>
                </select>
              </Field>
              <Field label="Receipt Header Text">
                <input className={inputCls} value={receiptDesign.headerText || ''} onChange={(e) => setReceiptDesign({ ...receiptDesign, headerText: e.target.value })} />
              </Field>
              <Field label="Receipt Footer Text">
                <textarea rows={2} className={inputCls} value={receiptDesign.footerText || ''} onChange={(e) => setReceiptDesign({ ...receiptDesign, footerText: e.target.value })} />
              </Field>
              <div className="grid grid-cols-2 gap-3 pt-1 text-xs">
                {[
                  ['showLogo', 'Show Company Logo'],
                  ['showUpiQr', 'Show UPI QR Code'],
                  ['showSplitBreakdown', 'Show P/I/OD Split'],
                  ['showBalanceDue', 'Show Balance Due'],
                ].map(([key, label]) => (
                  <label key={key} className="flex items-center gap-2 p-2.5 rounded-xl border border-slate-200 bg-slate-50 cursor-pointer">
                    <input type="checkbox" className="w-4 h-4 accent-blue-600" checked={Boolean(receiptDesign[key])} onChange={(e) => setReceiptDesign({ ...receiptDesign, [key]: e.target.checked })} />
                    <span className="font-semibold text-slate-700">{label}</span>
                  </label>
                ))}
              </div>
            </div>
          </SectionCard>

          <SectionCard title={`Live Preview (${receiptDesign.paperSize || '80mm'})`}>
            <div className={`mx-auto ${previewWidth} bg-white border border-dashed border-slate-300 rounded-xl p-4 space-y-3 text-xs`}>
              <div className="text-center border-b border-dashed border-slate-300 pb-3">
                {receiptDesign.showLogo && <div className="w-8 h-8 mx-auto mb-1.5 rounded-lg bg-blue-600 text-white flex items-center justify-center"><CarFront className="w-4 h-4" /></div>}
                <div className="font-extrabold text-blue-700">{data.company?.name}</div>
                <div className="text-[10px] text-slate-500 mt-0.5">{receiptDesign.headerText}</div>
              </div>
              <div className="flex justify-between font-mono text-[11px]"><span>RCP/2026/5001</span><span>₹18,665.00</span></div>
              {receiptDesign.showSplitBreakdown && (
                <div className="border-t border-b border-dashed border-slate-200 py-2 space-y-1 text-[10.5px]">
                  <div className="flex justify-between"><span>Principal</span><span className="font-mono">₹12,950</span></div>
                  <div className="flex justify-between"><span>Interest</span><span className="font-mono">₹5,715</span></div>
                </div>
              )}
              {receiptDesign.showBalanceDue && (
                <div className="flex justify-between text-[10.5px] bg-slate-50 rounded-lg px-2 py-1.5 font-semibold"><span>Balance</span><span className="font-mono">₹4,86,200</span></div>
              )}
              {receiptDesign.showUpiQr && (
                <div className="flex justify-center py-1">
                  {data.company?.paymentQrImage ? (
                    <img src={data.company.paymentQrImage} alt="UPI QR" className="w-16 h-16 object-contain rounded border border-slate-200" />
                  ) : (
                    <QRCodeSVG value={`upi://pay?pa=${encodeURIComponent(data.company?.upiId || '360auto@upi')}`} size={56} />
                  )}
                </div>
              )}
              <div className="text-center text-[10px] text-slate-500">{receiptDesign.footerText}</div>
            </div>
          </SectionCard>
        </div>
      </div>
    );
  }

  if (activeView === 'settings-templates') {
    const activeTpl = data.templates.find((t) => t.id === activeTplId) || data.templates[0];
    return (
      <div className="space-y-5">
        <PageHeader title="Loan Applications & Document Templates" subtitle="Edit Sanction Letter, Agreement, Demand Notice, and NOC Form 35 merge templates" />
        <div className="grid grid-cols-1 xl:grid-cols-3 gap-4">
          <SectionCard title="Templates">
            <div className="space-y-2">
              {data.templates.map((tpl) => (
                <button
                  key={tpl.id}
                  type="button"
                  onClick={() => { setActiveTplId(tpl.id); setTplDraft(tpl.body); }}
                  className={`w-full text-left p-3 rounded-xl border cursor-pointer ${
                    activeTpl?.id === tpl.id ? 'bg-blue-50 border-blue-300' : 'bg-white border-slate-200 hover:bg-slate-50'
                  }`}
                >
                  <div className="text-xs font-bold text-slate-900">{tpl.name}</div>
                  <div className="text-[11px] font-mono text-slate-500">{tpl.code}</div>
                </button>
              ))}
            </div>
          </SectionCard>
          {activeTpl && (
            <SectionCard title={activeTpl.name} subtitle="Merge variables: {{customerName}}, {{loanNo}}, {{principalAmount}}, {{collateralRef}}" className="xl:col-span-2">
              <textarea
                rows={8}
                className={`${inputCls} font-mono text-xs`}
                value={tplDraft || activeTpl.body}
                onChange={(e) => setTplDraft(e.target.value)}
              />
              <div className="flex justify-end mt-3">
                <button type="button" onClick={() => saveTemplate(activeTpl)} className={primaryBtnCls}><Save className="w-4 h-4" />Save Template</button>
              </div>
            </SectionCard>
          )}
        </div>
      </div>
    );
  }

  if (activeView === 'settings-mobile-apk') {
    return (
      <MobileApkCenter
        data={data}
        onRefresh={onRefresh}
        onToast={onToast}
        onRequireAuth={onRequireAuth}
      />
    );
  }

  if (activeView === 'settings-language') {
    return (
      <div className="space-y-5">
        <PageHeader title="Multi Language" subtitle="Switch 360Auto interface across English, Tamil, Telugu, Hindi, Kannada, and Malayalam" />
        <SectionCard title="Select Display Language">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            {LANGUAGES.map((l) => {
              const active = lang === l.code;
              return (
                <button
                  key={l.code}
                  type="button"
                  onClick={() => { onChangeLang(l.code); onToast(`Language switched to ${l.label}.`); }}
                  className={`p-4 rounded-2xl border text-left transition-colors cursor-pointer ${
                    active ? 'bg-blue-600 text-white border-blue-600 shadow-sm' : 'bg-white border-slate-200 hover:bg-slate-50'
                  }`}
                >
                  <div className="text-lg font-extrabold">{l.native}</div>
                  <div className={`text-xs mt-0.5 ${active ? 'text-blue-100' : 'text-slate-500'}`}>{l.label} ({l.code.toUpperCase()})</div>
                </button>
              );
            })}
          </div>
        </SectionCard>
      </div>
    );
  }

  // Default: Company Profile, Settlement %, UPI ID & QR Upload, WhatsApp Templates, Printer Settings, Backup/Restore & CSV Import
  return (
    <div className="space-y-5">
      <PageHeader
        title="Company Profile & System Settings"
        subtitle="Organization profile, Settlement %, UPI ID & QR upload, WhatsApp templates, printer setup, backup/restore & CSV import"
        actions={
          <>
            {onOpenPrinterSettings && (
              <button type="button" onClick={onOpenPrinterSettings} className={secondaryBtnCls}>
                <Printer className="w-4 h-4" /> Thermal Printer Settings
              </button>
            )}
            {onOpenMobilePreview && (
              <button type="button" onClick={onOpenMobilePreview} className={secondaryBtnCls}>
                <Smartphone className="w-4 h-4" /> Mobile App Preview
              </button>
            )}
            <a href="/api/schema-sql" download="schema.sql" className={primaryBtnCls}>
              <Download className="w-4 h-4" /> Download schema.sql
            </a>
          </>
        }
      />

      <form onSubmit={saveCompany} className="space-y-5">
        <SectionCard title="Organization Details, Settlement % & Payment QR">
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3.5">
            <Field label="Display Name"><input className={inputCls} value={company.name || ''} onChange={(e) => setCompany({ ...company, name: e.target.value })} /></Field>
            <Field label="Legal Name"><input className={inputCls} value={company.legalName || ''} onChange={(e) => setCompany({ ...company, legalName: e.target.value })} /></Field>
            <Field label="GSTIN"><input className={inputCls} value={company.gstin || ''} onChange={(e) => setCompany({ ...company, gstin: e.target.value })} /></Field>
            <Field label="RBI / NBFC License"><input className={inputCls} value={company.rbiLicenseNo || ''} onChange={(e) => setCompany({ ...company, rbiLicenseNo: e.target.value })} /></Field>
            <Field label="Phone"><input className={inputCls} value={company.phone || ''} onChange={(e) => setCompany({ ...company, phone: e.target.value })} /></Field>
            <Field label="Email"><input className={inputCls} value={company.email || ''} onChange={(e) => setCompany({ ...company, email: e.target.value })} /></Field>
            <Field label="Website"><input className={inputCls} value={company.website || ''} onChange={(e) => setCompany({ ...company, website: e.target.value })} /></Field>
            <Field label="Default Settlement % (Payoff)" hint="Auto-applied in Collect Payment Settlement mode">
              <input type="number" step="0.1" min="0" max="100" className={inputCls} value={company.defaultSettlementPct ?? 2.5} onChange={(e) => setCompany({ ...company, defaultSettlementPct: e.target.value })} />
            </Field>
            <Field label="Collection UPI ID" hint="Used in dynamic QR codes & reminders">
              <input className={inputCls} value={company.upiId || ''} onChange={(e) => setCompany({ ...company, upiId: e.target.value })} placeholder="360auto@upi" />
            </Field>
            <div className="md:col-span-2">
              <Field label="Registered Address"><textarea rows={2} className={inputCls} value={company.address || ''} onChange={(e) => setCompany({ ...company, address: e.target.value })} /></Field>
            </div>
            <div className="flex items-center gap-3 rounded-2xl border border-blue-200 bg-blue-50/60 p-3">
              <div className="flex h-20 w-20 shrink-0 items-center justify-center overflow-hidden rounded-xl border border-blue-200 bg-white">
                {company.logoUrl ? (
                  <img src={company.logoUrl} alt="Company logo preview" className="h-full w-full object-contain p-1" />
                ) : (
                  <Building2 className="h-8 w-8 text-blue-400" />
                )}
              </div>
              <div className="min-w-0 space-y-1.5 text-xs">
                <div className="font-bold text-blue-950">Company Logo</div>
                <div className="text-[11px] text-blue-800">PNG, JPEG, or WebP · up to 2 MB</div>
                <div className="flex flex-wrap gap-1.5">
                  <label className={`inline-flex cursor-pointer items-center gap-1 rounded-lg bg-blue-600 px-2.5 py-1 font-semibold text-white hover:bg-blue-700 ${logoUploading ? 'pointer-events-none opacity-60' : ''}`}>
                    <Upload className="h-3 w-3" /> {logoUploading ? 'Uploading…' : 'Upload Logo'}
                    <input
                      type="file"
                      accept="image/png,image/jpeg,image/webp"
                      className="hidden"
                      disabled={logoUploading}
                      onChange={handleCompanyLogoUpload}
                    />
                  </label>
                  {company.logoUrl && (
                    <button
                      type="button"
                      onClick={() => setCompany((current) => ({ ...current, logoUrl: '' }))}
                      className="inline-flex cursor-pointer items-center gap-1 rounded-lg border border-rose-200 bg-rose-50 px-2 py-1 font-semibold text-rose-700"
                    >
                      <Trash2 className="h-3 w-3" /> Remove
                    </button>
                  )}
                </div>
              </div>
            </div>
            <div className="p-3 rounded-2xl border border-sky-200 bg-sky-50/60 flex items-center gap-3">
              <div className="w-20 h-20 rounded-xl bg-white border border-sky-200 flex items-center justify-center overflow-hidden shrink-0">
                {company.paymentQrImage ? (
                  <img src={company.paymentQrImage} alt="Uploaded Payment QR" className="w-full h-full object-contain" />
                ) : (
                  <QRCodeSVG value={`upi://pay?pa=${encodeURIComponent(company.upiId || '360auto@upi')}`} size={64} />
                )}
              </div>
              <div className="space-y-1.5 text-xs min-w-0">
                <div className="font-bold text-sky-900">Payment QR Code Image</div>
                <div className="text-[11px] text-sky-700">Shown in Billing & Collect Payment modal</div>
                <div className="flex flex-wrap gap-1.5">
                  <label className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-sky-600 text-white font-semibold cursor-pointer hover:bg-sky-700">
                    <Upload className="w-3 h-3" /> Upload QR
                    <input type="file" accept="image/*" className="hidden" onChange={handleQrUpload} />
                  </label>
                  {company.paymentQrImage && (
                    <button
                      type="button"
                      onClick={() => setCompany((p) => ({ ...p, paymentQrImage: '' }))}
                      className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-rose-50 text-rose-700 border border-rose-200 font-semibold cursor-pointer"
                    >
                      <Trash2 className="w-3 h-3" /> Remove
                    </button>
                  )}
                </div>
              </div>
            </div>
          </div>
        </SectionCard>

        <SectionCard
          title="WhatsApp & SMS Reminder Templates"
          subtitle="Merge variables: {{customerName}}, {{companyName}}, {{loanNo}}, {{amount}}, {{dpd}}, {{dueDate}}, {{upiId}}"
          right={<MessageCircle className="w-4 h-4 text-emerald-600" />}
        >
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
            <Field label="Upcoming Due Reminder">
              <textarea rows={2} className={inputCls} value={waTemplates.dueReminder} onChange={(e) => setWaTemplates({ ...waTemplates, dueReminder: e.target.value })} />
            </Field>
            <Field label="Overdue Reminder">
              <textarea rows={2} className={inputCls} value={waTemplates.overdueReminder} onChange={(e) => setWaTemplates({ ...waTemplates, overdueReminder: e.target.value })} />
            </Field>
            <Field label="Settlement Offer">
              <textarea rows={2} className={inputCls} value={waTemplates.settlementOffer} onChange={(e) => setWaTemplates({ ...waTemplates, settlementOffer: e.target.value })} />
            </Field>
            <Field label="NOC / Closure Ready">
              <textarea rows={2} className={inputCls} value={waTemplates.nocReady} onChange={(e) => setWaTemplates({ ...waTemplates, nocReady: e.target.value })} />
            </Field>
          </div>
          <div className="flex justify-end pt-4">
            <button type="submit" className={primaryBtnCls}><Save className="w-4 h-4" />Save All Settings</button>
          </div>
        </SectionCard>
      </form>

      {/* Backup, Restore & Bulk CSV Import */}
      <SectionCard title="Backup, Restore & Bulk Data Import" subtitle="Admin-only JSON snapshots and bulk customer CSV onboarding">
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <div className="p-4 rounded-2xl border border-blue-200 bg-blue-50/60 space-y-2.5">
            <div className="flex items-center gap-2 text-xs font-bold text-blue-900">
              <DatabaseBackup className="w-4 h-4" /> Download ERP Backup (JSON)
            </div>
            <p className="text-[11px] text-blue-800/80">Exports branches, customers, loans, receipts, seizures, ledgers & settings (password hashes excluded).</p>
            <button type="button" disabled={busyIo} onClick={handleDownloadBackup} className={primaryBtnCls}>
              <Download className="w-4 h-4" /> Download JSON
            </button>
          </div>

          <div className="p-4 rounded-2xl border border-amber-200 bg-amber-50/60 space-y-2.5">
            <div className="flex items-center gap-2 text-xs font-bold text-amber-900">
              <Upload className="w-4 h-4" /> Restore Backup (JSON)
            </div>
            <p className="text-[11px] text-amber-800/80">Upload a previously exported 360Auto JSON snapshot to restore core ERP records.</p>
            <label className={`${dangerBtnCls} cursor-pointer w-fit`}>
              <Upload className="w-4 h-4" /> Upload JSON Snapshot
              <input type="file" accept="application/json,.json" className="hidden" onChange={handleRestoreBackup} disabled={busyIo} />
            </label>
          </div>

          <div className="p-4 rounded-2xl border border-emerald-200 bg-emerald-50/60 space-y-2.5">
            <div className="flex items-center gap-2 text-xs font-bold text-emerald-900">
              <FileSpreadsheet className="w-4 h-4" /> Bulk Import Customers (CSV)
            </div>
            <p className="text-[11px] text-emerald-800/80">Columns: fullName, phone, city, address, aadhaar, pan, occupation, monthlyIncome.</p>
            <div className="flex flex-wrap gap-2">
              <label className={`${primaryBtnCls} cursor-pointer`}>
                <Upload className="w-4 h-4" /> Import CSV
                <input type="file" accept=".csv,text/csv" className="hidden" onChange={handleImportCustomersCsv} disabled={busyIo} />
              </label>
              <button type="button" onClick={downloadSampleCsv} className={secondaryBtnCls}>Sample CSV</button>
            </div>
          </div>
        </div>
      </SectionCard>
    </div>
  );
}

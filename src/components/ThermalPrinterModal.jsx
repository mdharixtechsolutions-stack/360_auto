import React, { useState } from 'react';
import { Bluetooth, Printer, X, CheckCircle2, RefreshCw } from 'lucide-react';
import { formatINR } from '../utils/financeEngine.js';

const STORAGE_KEY = '360auto_printer_prefs';

function loadPrefs() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    return raw ? JSON.parse(raw) : {};
  } catch {
    return {};
  }
}

export default function ThermalPrinterModal({ open, onClose, company, onToast }) {
  const initial = loadPrefs();
  const [deviceName, setDeviceName] = useState(initial.deviceName || '360Auto-BT-5802');
  const [paperWidth, setPaperWidth] = useState(initial.paperWidth || '80mm');
  const [headerText, setHeaderText] = useState(initial.headerText || company?.name || '360Auto Finance');
  const [footerText, setFooterText] = useState(initial.footerText || 'Thank you! Retain slip for HP/NOC closure.');
  const [autoCut, setAutoCut] = useState(initial.autoCut ?? true);
  const [connected, setConnected] = useState(Boolean(initial.connected));
  const [pairing, setPairing] = useState(false);

  if (!open) return null;

  const savePrefs = (overrides = {}) => {
    const next = { deviceName, paperWidth, headerText, footerText, autoCut, connected, ...overrides };
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
    } catch {
      // ignore storage quota errors
    }
  };

  const handlePairBluetooth = async () => {
    setPairing(true);
    try {
      if (typeof navigator !== 'undefined' && navigator.bluetooth?.requestDevice) {
        const device = await navigator.bluetooth.requestDevice({
          acceptAllDevices: true,
          optionalServices: ['000018f0-0000-1000-8000-00805f9b34fb'],
        });
        const name = device?.name || 'Paired Thermal Printer';
        setDeviceName(name);
        setConnected(true);
        savePrefs({ deviceName: name, connected: true });
        onToast?.(`Paired Bluetooth printer: ${name}`);
      } else {
        setConnected(true);
        savePrefs({ connected: true });
        onToast?.(`Saved thermal printer profile: ${deviceName}`);
      }
    } catch {
      onToast?.('Bluetooth pairing cancelled or unavailable. You can save a profile manually.', 'error');
    } finally {
      setPairing(false);
    }
  };

  const handleSave = () => {
    savePrefs();
    onToast?.('Thermal printer settings saved.');
    onClose?.();
  };

  const handleTestPrint = () => {
    savePrefs();
    window.print();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/25 backdrop-blur-[2px] no-print">
      <div className="bg-white border border-slate-200 rounded-2xl shadow-xl w-full max-w-2xl overflow-hidden">
        <div className="flex items-center justify-between px-5 py-3.5 border-b border-slate-100">
          <div className="flex items-center gap-2 text-sm font-bold text-slate-900">
            <Printer className="w-4 h-4 text-blue-600" />
            Thermal Printer Pairing & Test Print
          </div>
          <button type="button" onClick={onClose} className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100 cursor-pointer">
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 grid grid-cols-1 md:grid-cols-2 gap-5 bg-[#F4F7FB]">
          <div className="space-y-3 bg-white border border-slate-200 rounded-2xl p-4">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-slate-700">Bluetooth Device</span>
              {connected && (
                <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded-lg">
                  <CheckCircle2 className="w-3 h-3" /> Ready
                </span>
              )}
            </div>

            <div className="space-y-2">
              <label className="block text-[11px] font-semibold text-slate-600">Printer Profile Name</label>
              <input
                type="text"
                value={deviceName}
                onChange={(e) => setDeviceName(e.target.value)}
                className="w-full px-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:bg-white focus:border-blue-500"
              />
            </div>

            <button
              type="button"
              onClick={handlePairBluetooth}
              disabled={pairing}
              className="w-full inline-flex items-center justify-center gap-2 px-3 py-2 text-xs font-semibold text-white bg-blue-600 hover:bg-blue-700 rounded-xl cursor-pointer disabled:opacity-60"
            >
              {pairing ? <RefreshCw className="w-3.5 h-3.5 animate-spin" /> : <Bluetooth className="w-3.5 h-3.5" />}
              {pairing ? 'Scanning...' : 'Pair Bluetooth Printer'}
            </button>

            <div className="grid grid-cols-2 gap-2 pt-1">
              {['58mm', '80mm'].map((w) => (
                <button
                  key={w}
                  type="button"
                  onClick={() => setPaperWidth(w)}
                  className={`py-2 text-xs font-semibold rounded-xl border cursor-pointer ${
                    paperWidth === w
                      ? 'bg-blue-50 border-blue-500 text-blue-700'
                      : 'bg-white border-slate-200 text-slate-600 hover:bg-slate-50'
                  }`}
                >
                  {w} Roll
                </button>
              ))}
            </div>

            <div className="space-y-1.5">
              <label className="block text-[11px] font-semibold text-slate-600">Slip Header</label>
              <input
                type="text"
                value={headerText}
                onChange={(e) => setHeaderText(e.target.value)}
                className="w-full px-3 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:bg-white focus:border-blue-500"
              />
            </div>

            <div className="space-y-1.5">
              <label className="block text-[11px] font-semibold text-slate-600">Slip Footer</label>
              <input
                type="text"
                value={footerText}
                onChange={(e) => setFooterText(e.target.value)}
                className="w-full px-3 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:bg-white focus:border-blue-500"
              />
            </div>

            <label className="flex items-center gap-2 text-xs text-slate-700 cursor-pointer pt-1">
              <input type="checkbox" checked={autoCut} onChange={(e) => setAutoCut(e.target.checked)} />
              Send auto-cut command (ESC/POS)
            </label>
          </div>

          <div className="flex flex-col justify-between bg-white border border-slate-200 rounded-2xl p-4">
            <div>
              <div className="text-xs font-bold text-slate-700 mb-3">Live ESC/POS Preview ({paperWidth})</div>
              <div
                className={`mx-auto bg-slate-50 border border-dashed border-slate-300 rounded-xl p-3 font-mono text-[10.5px] text-slate-800 space-y-1 ${
                  paperWidth === '58mm' ? 'max-w-[210px]' : 'max-w-[260px]'
                }`}
              >
                {company?.logoUrl && (
                  <img src={company.logoUrl} alt="" className="mx-auto h-8 w-8 object-contain" />
                )}
                <div className="text-center font-bold">{headerText}</div>
                <div className="text-center text-[9.5px] text-slate-500">{company?.phone || '+91 44 4812 3600'}</div>
                <div className="border-t border-dashed border-slate-300 my-1.5" />
                <div className="flex justify-between"><span>Receipt:</span><span>RCP/TEST/0001</span></div>
                <div className="flex justify-between"><span>Loan No:</span><span>VL/2026/0001</span></div>
                <div className="flex justify-between"><span>Mode:</span><span>UPI</span></div>
                <div className="flex justify-between font-bold"><span>Paid:</span><span>{formatINR(18665)}</span></div>
                <div className="border-t border-dashed border-slate-300 my-1.5" />
                <div className="text-center text-[9.5px] text-slate-500">{footerText}</div>
                {autoCut && <div className="text-center text-[9px] text-blue-600 pt-1">--- AUTO CUT ---</div>}
              </div>
            </div>

            <div className="flex items-center gap-2 mt-4">
              <button
                type="button"
                onClick={handleTestPrint}
                className="flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-semibold text-blue-700 bg-blue-50 hover:bg-blue-100 rounded-xl cursor-pointer"
              >
                <Printer className="w-3.5 h-3.5" /> Test Print
              </button>
              <button
                type="button"
                onClick={handleSave}
                className="flex-1 px-3 py-2 text-xs font-semibold text-white bg-emerald-600 hover:bg-emerald-700 rounded-xl cursor-pointer"
              >
                Save Settings
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

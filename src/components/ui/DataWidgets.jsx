import React, { useEffect, useRef, useState } from 'react';
import { MoreVertical, X, Upload, Eraser, Trash2 } from 'lucide-react';
import { dangerBtnCls, secondaryBtnCls } from './Primitives.jsx';

export function Modal({ open, title, subtitle, onClose, maxWidth = 'max-w-3xl', children, footer }) {
  useEffect(() => {
    if (!open) return undefined;
    const onKey = (e) => {
      if (e.key === 'Escape') onClose?.();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-5 bg-slate-900/25 backdrop-blur-[2px]">
      <div className={`bg-white border border-slate-200 rounded-2xl shadow-2xl w-full ${maxWidth} max-h-[92vh] flex flex-col overflow-hidden print-sheet`}>
        <div className="flex items-start justify-between gap-3 px-5 py-4 border-b border-slate-100 shrink-0 no-print">
          <div className="min-w-0">
            <h2 className="text-base sm:text-lg font-bold text-slate-900 truncate">{title}</h2>
            {subtitle && <p className="text-xs text-slate-500 mt-0.5">{subtitle}</p>}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close dialog"
            className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100 cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
        <div className="flex-1 overflow-y-auto p-5">{children}</div>
        {footer && (
          <div className="px-5 py-3.5 border-t border-slate-100 bg-slate-50/70 flex flex-wrap items-center justify-end gap-2 shrink-0 no-print">
            {footer}
          </div>
        )}
      </div>
    </div>
  );
}

export function ConfirmModal({ open, title = 'Confirm Delete', message, onCancel, onConfirm, confirmLabel = 'Delete' }) {
  if (!open) return null;
  return (
    <Modal
      open={open}
      title={title}
      maxWidth="max-w-md"
      onClose={onCancel}
      footer={
        <>
          <button type="button" onClick={onCancel} className={secondaryBtnCls}>Cancel</button>
          <button type="button" onClick={onConfirm} className={dangerBtnCls}>
            <Trash2 className="w-4 h-4" />
            {confirmLabel}
          </button>
        </>
      }
    >
      <p className="text-sm text-slate-700 leading-relaxed">{message}</p>
    </Modal>
  );
}

export function ActionMenu({ items = [] }) {
  const [open, setOpen] = useState(false);
  const [menuPos, setMenuPos] = useState({ top: 0, left: 0 });
  const btnRef = useRef(null);
  const menuRef = useRef(null);

  useEffect(() => {
    if (!open) return undefined;
    const handleClick = (e) => {
      if (
        menuRef.current && !menuRef.current.contains(e.target)
        && btnRef.current && !btnRef.current.contains(e.target)
      ) {
        setOpen(false);
      }
    };
    const handleKey = (e) => {
      if (e.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', handleClick);
    document.addEventListener('keydown', handleKey);
    return () => {
      document.removeEventListener('mousedown', handleClick);
      document.removeEventListener('keydown', handleKey);
    };
  }, [open]);

  const toggle = (e) => {
    e.stopPropagation();
    if (!open && btnRef.current) {
      const rect = btnRef.current.getBoundingClientRect();
      const menuHeight = items.length * 36 + 16;
      const openUp = rect.bottom + menuHeight > window.innerHeight - 12;
      setMenuPos({
        top: openUp ? Math.max(8, rect.top - menuHeight - 4) : rect.bottom + 4,
        left: Math.max(8, Math.min(window.innerWidth - 196, rect.right - 188)),
      });
    }
    setOpen((prev) => !prev);
  };

  const validItems = items.filter(Boolean);
  if (validItems.length === 0) return null;

  return (
    <div className="relative inline-block text-left">
      <button
        ref={btnRef}
        type="button"
        onClick={toggle}
        aria-label="Row actions"
        className="p-1.5 rounded-lg text-slate-500 hover:text-slate-900 hover:bg-slate-100 cursor-pointer"
      >
        <MoreVertical className="w-4 h-4" />
      </button>
      {open && (
        <div
          ref={menuRef}
          style={{ top: menuPos.top, left: menuPos.left }}
          className="fixed z-50 w-48 bg-white border border-slate-200 rounded-xl shadow-xl py-1.5"
        >
          {validItems.map((item) => {
            const Icon = item.icon;
            return (
              <button
                key={item.label}
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  setOpen(false);
                  item.onClick?.();
                }}
                className={`w-full flex items-center gap-2.5 px-3.5 py-2 text-xs font-semibold transition-colors cursor-pointer ${
                  item.danger
                    ? 'text-rose-700 hover:bg-rose-50'
                    : 'text-slate-700 hover:bg-blue-50 hover:text-blue-700'
                }`}
              >
                {Icon && <Icon className="w-3.5 h-3.5 shrink-0" />}
                <span className="truncate">{item.label}</span>
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}

export function ImageUploadBox({ label, value, onChange, hint = 'JPG / PNG upload' }) {
  const handleFile = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => onChange(String(reader.result || ''));
    reader.readAsDataURL(file);
  };

  return (
    <div className="border border-dashed border-slate-300 rounded-xl p-3 bg-slate-50/70 space-y-2">
      <div className="flex items-center justify-between gap-2">
        <span className="text-[11px] font-bold text-slate-700 truncate">{label}</span>
        {value && (
          <button
            type="button"
            onClick={() => onChange('')}
            className="text-[10.5px] font-semibold text-rose-600 hover:underline cursor-pointer"
          >
            Clear
          </button>
        )}
      </div>
      {value ? (
        <div className="relative h-24 rounded-lg overflow-hidden border border-slate-200 bg-white flex items-center justify-center">
          <img src={value} alt={label} className="max-h-full max-w-full object-contain" />
        </div>
      ) : (
        <label className="h-24 rounded-lg border border-slate-200 bg-white hover:bg-blue-50/40 flex flex-col items-center justify-center gap-1 cursor-pointer transition-colors">
          <Upload className="w-4 h-4 text-blue-600" />
          <span className="text-[11px] font-semibold text-slate-600">{hint}</span>
          <input type="file" accept="image/*" className="hidden" onChange={handleFile} />
        </label>
      )}
    </div>
  );
}

export function SignaturePad({ value, onChange, label = 'Digital Signature (Draw or Upload)' }) {
  const canvasRef = useRef(null);
  const drawingRef = useRef(false);

  const getPos = (e) => {
    const canvas = canvasRef.current;
    const rect = canvas.getBoundingClientRect();
    const pt = e.touches ? e.touches[0] : e;
    return {
      x: ((pt.clientX - rect.left) / rect.width) * canvas.width,
      y: ((pt.clientY - rect.top) / rect.height) * canvas.height,
    };
  };

  const startDraw = (e) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    drawingRef.current = true;
    const ctx = canvas.getContext('2d');
    const p = getPos(e);
    ctx.strokeStyle = '#0F172A';
    ctx.lineWidth = 2.2;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(p.x, p.y);
  };

  const moveDraw = (e) => {
    if (!drawingRef.current || !canvasRef.current) return;
    const ctx = canvasRef.current.getContext('2d');
    const p = getPos(e);
    ctx.lineTo(p.x, p.y);
    ctx.stroke();
  };

  const endDraw = () => {
    if (!drawingRef.current || !canvasRef.current) return;
    drawingRef.current = false;
    onChange(canvasRef.current.toDataURL('image/png'));
  };

  const clearPad = () => {
    const canvas = canvasRef.current;
    if (canvas) {
      const ctx = canvas.getContext('2d');
      ctx.clearRect(0, 0, canvas.width, canvas.height);
    }
    onChange('');
  };

  const uploadSig = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => onChange(String(reader.result || ''));
    reader.readAsDataURL(file);
  };

  return (
    <div className="border border-dashed border-slate-300 rounded-xl p-3 bg-slate-50/70 space-y-2">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="text-[11px] font-bold text-slate-700">{label}</span>
        <div className="flex items-center gap-2">
          <label className="text-[10.5px] font-semibold text-blue-600 hover:underline cursor-pointer">
            Upload
            <input type="file" accept="image/*" className="hidden" onChange={uploadSig} />
          </label>
          <button
            type="button"
            onClick={clearPad}
            className="inline-flex items-center gap-1 text-[10.5px] font-semibold text-rose-600 hover:underline cursor-pointer"
          >
            <Eraser className="w-3 h-3" /> Clear
          </button>
        </div>
      </div>
      {value && !drawingRef.current ? (
        <div className="h-24 rounded-lg border border-slate-200 bg-white flex items-center justify-center overflow-hidden">
          <img src={value} alt="Digital signature" className="max-h-full max-w-full object-contain" />
        </div>
      ) : (
        <canvas
          ref={canvasRef}
          width={420}
          height={120}
          onMouseDown={startDraw}
          onMouseMove={moveDraw}
          onMouseUp={endDraw}
          onMouseLeave={endDraw}
          onTouchStart={startDraw}
          onTouchMove={moveDraw}
          onTouchEnd={endDraw}
          className="w-full h-24 rounded-lg border border-slate-200 bg-white cursor-crosshair touch-none"
        />
      )}
    </div>
  );
}

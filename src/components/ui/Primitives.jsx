import React from 'react';

export function PageHeader({ title, subtitle, actions, className = '' }) {
  return (
    <div className={`flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 mb-5 ${className}`}>
      <div className="min-w-0">
        <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-slate-900 truncate">
          {title}
        </h1>
        {subtitle && (
          <p className="text-sm text-slate-500 mt-0.5">{subtitle}</p>
        )}
      </div>
      {actions && (
        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {actions}
        </div>
      )}
    </div>
  );
}

export function SectionCard({ title, subtitle, right, children, className = '' }) {
  return (
    <section
      className={`bg-white border border-slate-200/90 rounded-2xl shadow-[0_1px_3px_rgba(15,23,42,0.04)] ${className}`}
    >
      {(title || right) && (
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 px-5 py-4 border-b border-slate-100">
          <div className="min-w-0">
            {title && (
              <h2 className="text-[15px] font-bold text-slate-900 truncate">
                {title}
              </h2>
            )}
            {subtitle && (
              <p className="text-xs text-slate-500 mt-0.5">{subtitle}</p>
            )}
          </div>
          {right && <div className="flex items-center gap-2 shrink-0">{right}</div>}
        </div>
      )}
      <div className="p-5">{children}</div>
    </section>
  );
}

const KPI_THEMES = {
  blue: {
    card: 'bg-gradient-to-br from-blue-50/70 via-white to-cyan-50/60 text-slate-900 border-blue-100',
    iconWrap: 'bg-blue-50 text-blue-700',
    sub: 'text-slate-500',
    illustration: 'text-blue-600',
  },
  emerald: {
    card: 'bg-gradient-to-br from-emerald-50/70 via-white to-teal-50/60 text-slate-900 border-emerald-100',
    iconWrap: 'bg-emerald-50 text-emerald-700',
    sub: 'text-slate-500',
    illustration: 'text-emerald-600',
  },
  amber: {
    card: 'bg-gradient-to-br from-amber-50/75 via-white to-orange-50/60 text-slate-900 border-amber-100',
    iconWrap: 'bg-amber-50 text-amber-700',
    sub: 'text-slate-500',
    illustration: 'text-amber-600',
  },
  rose: {
    card: 'bg-gradient-to-br from-rose-50/70 via-white to-red-50/60 text-slate-900 border-rose-100',
    iconWrap: 'bg-rose-50 text-rose-700',
    sub: 'text-slate-500',
    illustration: 'text-rose-600',
  },
  violet: {
    card: 'bg-gradient-to-br from-violet-50/70 via-white to-indigo-50/60 text-slate-900 border-violet-100',
    iconWrap: 'bg-violet-50 text-violet-700',
    sub: 'text-slate-500',
    illustration: 'text-violet-600',
  },
  cyan: {
    card: 'bg-gradient-to-br from-cyan-50/70 via-white to-sky-50/60 text-slate-900 border-cyan-100',
    iconWrap: 'bg-cyan-50 text-cyan-700',
    sub: 'text-slate-500',
    illustration: 'text-cyan-600',
  },
  teal: {
    card: 'bg-gradient-to-br from-teal-50/70 via-white to-emerald-50/60 text-slate-900 border-teal-100',
    iconWrap: 'bg-teal-50 text-teal-700',
    sub: 'text-slate-500',
    illustration: 'text-teal-600',
  },
  indigo: {
    card: 'bg-gradient-to-br from-indigo-50/70 via-white to-blue-50/60 text-slate-900 border-indigo-100',
    iconWrap: 'bg-indigo-50 text-indigo-700',
    sub: 'text-slate-500',
    illustration: 'text-indigo-600',
  },
  sky: {
    card: 'bg-gradient-to-br from-sky-50/70 via-white to-blue-50/60 text-slate-900 border-sky-100',
    iconWrap: 'bg-sky-50 text-sky-700',
    sub: 'text-slate-500',
    illustration: 'text-sky-600',
  },
};

export function KpiCard({ label, value, subtitle, icon: Icon, illustration: Illustration, illustrationSrc, theme = 'blue', onClick }) {
  const palette = KPI_THEMES[theme] || KPI_THEMES.blue;
  const Tag = onClick ? 'button' : 'div';
  return (
    <Tag
      type={onClick ? 'button' : undefined}
      onClick={onClick}
      className={`relative isolate overflow-hidden text-left w-full rounded-[1.15rem] p-4 border shadow-[0_8px_24px_rgba(15,23,42,0.06)] ring-1 ring-white/80 transition-all duration-200 ${
        onClick ? 'hover:-translate-y-0.5 hover:shadow-[0_14px_30px_rgba(15,23,42,0.10)] cursor-pointer' : ''
      } ${palette.card}`}
    >
      <div aria-hidden="true" className="pointer-events-none absolute inset-0 rounded-[inherit] border border-white/60" />
      {illustrationSrc ? (
        <>
          <img
            src={illustrationSrc}
            alt=""
            aria-hidden="true"
            className="pointer-events-none absolute inset-y-[16%] right-0 z-0 h-[68%] w-[52%] translate-x-4 object-cover mix-blend-multiply"
          />
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 z-[1] bg-gradient-to-r from-white via-white/90 to-white/10"
          />
        </>
      ) : Illustration && (
        <Illustration
          aria-hidden="true"
          className={`pointer-events-none absolute -right-1 -bottom-2 z-0 h-24 w-24 opacity-[0.09] ${palette.illustration}`}
          strokeWidth={1.25}
        />
      )}
      <div className="relative z-10">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <div className="text-xs font-semibold opacity-95 truncate">{label}</div>
            <div className="text-2xl font-extrabold tracking-tight tabular-nums mt-1.5 leading-tight">
              {value}
            </div>
          </div>
          {Icon && !illustrationSrc && (
            <div className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${palette.iconWrap}`}>
              <Icon className="w-5 h-5" />
            </div>
          )}
        </div>
        {subtitle && (
          <div className={`text-[11px] font-medium mt-2.5 truncate ${palette.sub}`}>
            {subtitle}
          </div>
        )}
      </div>
    </Tag>
  );
}

export function Field({ label, required, children, hint, error }) {
  return (
    <label className="block space-y-1">
      <span className="text-xs font-semibold text-slate-700">
        {label}
        {required && <span className="text-rose-500 ml-0.5">*</span>}
      </span>
      {children}
      {hint && <span className="block text-[11px] text-slate-500">{hint}</span>}
      {error && <span role="alert" className="block text-[11px] text-rose-700">{error}</span>}
    </label>
  );
}

export const inputCls =
  'w-full px-3 py-2 text-sm bg-white border border-slate-200 rounded-xl text-slate-800 placeholder:text-slate-400 focus:outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-500/15 transition-colors';

export const primaryBtnCls =
  'inline-flex items-center justify-center gap-1.5 px-4 py-2 text-sm font-semibold text-white bg-blue-600 hover:bg-blue-700 rounded-xl shadow-sm transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50';

export const secondaryBtnCls =
  'inline-flex items-center justify-center gap-1.5 px-4 py-2 text-sm font-semibold text-slate-700 bg-white hover:bg-slate-50 border border-slate-200 rounded-xl transition-colors whitespace-nowrap shrink-0 cursor-pointer';

export const successBtnCls =
  'inline-flex items-center justify-center gap-1.5 px-4 py-2 text-sm font-semibold text-white bg-emerald-600 hover:bg-emerald-700 rounded-xl shadow-sm transition-colors whitespace-nowrap shrink-0 cursor-pointer';

export const dangerBtnCls =
  'inline-flex items-center justify-center gap-1.5 px-3.5 py-2 text-sm font-semibold text-rose-700 bg-rose-50 hover:bg-rose-100 border border-rose-200 rounded-xl transition-colors whitespace-nowrap shrink-0 cursor-pointer';

export function statusTextClass(status) {
  const s = String(status || '').toLowerCase();
  if (['active', 'paid', 'verified', 'approved', 'endorsed', 'completed', 'auction_completed', 'current', 'noc_issued'].includes(s)) {
    return 'text-emerald-700 font-semibold';
  }
  if (['overdue', 'partial', 'pending', 'pending_approval', 'due', 'warning', 'sent', 'ptp', 'quoted'].includes(s)) {
    return 'text-amber-700 font-semibold';
  }
  if (['npa', 'seized', 'seized_in_yard', 'rejected', 'critical', 'escalated', 'shortfall', 'locked'].includes(s)) {
    return 'text-rose-700 font-semibold';
  }
  return 'text-slate-600 font-medium';
}

export function formatLabel(str) {
  return String(str || '')
    .replace(/_/g, ' ')
    .replace(/\b\w/g, (c) => c.toUpperCase());
}

export function EmptyState({ title, description, action }) {
  return (
    <div className="text-center py-10 px-4">
      <div className="text-sm font-bold text-slate-800">{title}</div>
      {description && <p className="text-xs text-slate-500 mt-1 max-w-md mx-auto">{description}</p>}
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}

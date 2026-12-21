import React, { useMemo, useState } from 'react';
import { MapPin, Navigation, Phone, CheckCircle2, ReceiptIndianRupee, MessageCircle, Compass } from 'lucide-react';
import { api } from '../services/api.js';
import { buildWhatsAppLink, calculateHaversineKm, formatINR } from '../utils/financeEngine.js';

const STAFF_COLORS = {
  'USR-COL1': { line: '#2563eb', badge: 'bg-blue-50 text-blue-700', dot: 'bg-blue-600', label: 'Beat 1 · Chennai' },
  'USR-COL2': { line: '#059669', badge: 'bg-emerald-50 text-emerald-700', dot: 'bg-emerald-600', label: 'Beat 2 · CBE/MDU' },
};

const BOUNDS = { minLat: 9.4, maxLat: 13.5, minLng: 76.5, maxLng: 80.7 };
function projectPoint(lat, lng) {
  const x = 60 + ((lng - BOUNDS.minLng) / (BOUNDS.maxLng - BOUNDS.minLng)) * 680;
  const y = 360 - ((lat - BOUNDS.minLat) / (BOUNDS.maxLat - BOUNDS.minLat)) * 300;
  return { x: Math.max(40, Math.min(760, x)), y: Math.max(40, Math.min(360, y)) };
}

export default function FieldRouteMapView({ data, onRefresh, onToast, onOpenCollectPayment }) {
  const [staffFilter, setStaffFilter] = useState('all');
  const [selectedStopId, setSelectedStopId] = useState(null);
  const [checkingIn, setCheckingIn] = useState(null);

  const stops = useMemo(() => {
    const raw = data?.routeStops || [];
    return staffFilter === 'all' ? raw : raw.filter((s) => s.staffId === staffFilter);
  }, [data?.routeStops, staffFilter]);

  const groupedRoutes = useMemo(() => {
    const map = {};
    for (const s of stops) {
      if (!map[s.staffId]) map[s.staffId] = [];
      map[s.staffId].push(s);
    }
    Object.values(map).forEach((arr) => arr.sort((a, b) => a.sequence - b.sequence));
    return map;
  }, [stops]);

  const totalDistanceKm = useMemo(() => {
    let total = 0;
    for (const list of Object.values(groupedRoutes)) {
      for (let i = 1; i < list.length; i += 1) {
        total += calculateHaversineKm(list[i - 1], list[i]);
      }
    }
    return Math.round(total * 10) / 10;
  }, [groupedRoutes]);

  const selectedStop = stops.find((s) => s.id === selectedStopId) || stops[0] || null;
  const selectedLoan = selectedStop ? data.loans.find((l) => l.id === selectedStop.loanId) : null;
  const selectedCust = selectedStop ? data.customers.find((c) => c.id === selectedStop.customerId) : null;

  const hasGoogleMapsKey = Boolean(import.meta.env?.VITE_GOOGLE_MAPS_API_KEY);

  const handleCheckIn = async (stop, status = 'visited') => {
    setCheckingIn(stop.id);
    try {
      await api.post(`/route-stops/${stop.id}/checkin`, { status, lat: stop.lat, lng: stop.lng });
      await onRefresh();
      onToast(`GPS check-in saved for ${stop.area}.`);
    } catch (err) {
      onToast(err.message, 'error');
    } finally {
      setCheckingIn(null);
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-lg font-extrabold text-slate-900">Live Field Recovery Staff Route Map</h1>
          <p className="text-xs text-slate-500">Assigned collection beats, stop sequences, GPS check-in timestamps, and instant reminders.</p>
        </div>

        <div className="flex items-center gap-2">
          <div className="w-48">
            <select
              value={staffFilter}
              onChange={(e) => setStaffFilter(e.target.value)}
              className="w-full px-3 py-2 text-xs font-semibold bg-white border border-slate-200 rounded-xl focus:outline-none focus:border-blue-500"
            >
              <option value="all">All Field Staff</option>
              {(data.users || []).filter((u) => u.roleSlug === 'collection_staff').map((u) => (
                <option key={u.id} value={u.id}>{u.fullName}</option>
              ))}
            </select>
          </div>
          <div className="px-3 py-2 text-xs font-semibold bg-blue-50 text-blue-700 rounded-xl tabular-nums">
            <Compass className="w-3.5 h-3.5 inline mr-1" />
            {totalDistanceKm} km
          </div>
        </div>
      </div>

      {!hasGoogleMapsKey && (
        <div className="bg-amber-50 border border-amber-200 rounded-xl px-4 py-2.5 text-xs text-amber-800 flex items-center justify-between gap-2">
          <span>Interactive route canvas is active. Configure a Google Maps key in Settings to overlay live street tiles.</span>
          <span className="font-mono text-[11px] font-semibold shrink-0">{stops.length} stops plotted</span>
        </div>
      )}

      <div className="grid grid-cols-1 xl:grid-cols-3 gap-4">
        <div className="xl:col-span-2 bg-white border border-slate-200 rounded-2xl p-4 shadow-xs">
          <div className="flex items-center justify-between mb-3">
            <span className="text-xs font-bold text-slate-700">Tamil Nadu Beat Projection (Chennai · Coimbatore · Madurai)</span>
            <div className="flex items-center gap-3 text-[11px] font-semibold">
              <span className="flex items-center gap-1"><span className="w-2.5 h-2.5 rounded-full bg-blue-600" /> Karthik (Beat 1)</span>
              <span className="flex items-center gap-1"><span className="w-2.5 h-2.5 rounded-full bg-emerald-600" /> Pradeep (Beat 2)</span>
            </div>
          </div>

          <div className="w-full overflow-x-auto bg-[#EEF4FB] border border-slate-200 rounded-xl">
            <svg viewBox="0 0 800 400" className="w-full min-w-[520px] h-[340px]">
              {/* Subtle latitude/longitude grid */}
              {[100, 200, 300].map((y) => (
                <line key={y} x1="0" y1={y} x2="800" y2={y} stroke="#dbeafe" strokeWidth="1" strokeDasharray="4 4" />
              ))}
              {[200, 400, 600].map((x) => (
                <line key={x} x1={x} y1="0" x2={x} y2="400" stroke="#dbeafe" strokeWidth="1" strokeDasharray="4 4" />
              ))}

              {/* Staff route polylines */}
              {Object.entries(groupedRoutes).map(([staffId, list]) => {
                if (list.length < 2) return null;
                const pts = list.map((s) => {
                  const p = projectPoint(s.lat, s.lng);
                  return `${p.x},${p.y}`;
                }).join(' ');
                return (
                  <polyline
                    key={staffId}
                    points={pts}
                    fill="none"
                    stroke={STAFF_COLORS[staffId]?.line || '#475569'}
                    strokeWidth="3.5"
                    strokeDasharray="8 6"
                  />
                );
              })}

              {/* City anchors */}
              {[
                { label: 'Chennai', lat: 13.0827, lng: 80.2707 },
                { label: 'Coimbatore', lat: 11.0168, lng: 76.9558 },
                { label: 'Madurai', lat: 9.9252, lng: 78.1198 },
              ].map((city) => {
                const p = projectPoint(city.lat, city.lng);
                return (
                  <text key={city.label} x={p.x + 10} y={p.y - 16} fontSize="11" fontWeight="700" fill="#64748b">
                    {city.label}
                  </text>
                );
              })}

              {/* Numbered Stop Pins */}
              {stops.map((stop) => {
                const p = projectPoint(stop.lat, stop.lng);
                const isSelected = selectedStop?.id === stop.id;
                const color = stop.status === 'collected' ? '#059669' : (stop.status === 'visited' ? '#d97706' : (STAFF_COLORS[stop.staffId]?.line || '#2563eb'));
                const labelAbove = stop.staffId === 'USR-COL1' && stop.sequence === 1;
                const lx = stop.staffId === 'USR-COL1' ? (stop.sequence === 1 ? p.x + 14 : p.x - 16) : p.x;
                const ly = labelAbove ? p.y - 38 : p.y + 18;
                return (
                  <g key={stop.id} onClick={() => setSelectedStopId(stop.id)} style={{ cursor: 'pointer' }}>
                    {isSelected && <circle cx={p.x} cy={p.y} r="22" fill={color} opacity="0.18" />}
                    <circle cx={p.x} cy={p.y} r="14" fill={color} stroke="#ffffff" strokeWidth="3" />
                    <text x={p.x} y={p.y + 4} textAnchor="middle" fontSize="11" fontWeight="800" fill="#ffffff">
                      {stop.sequence}
                    </text>
                    <rect x={lx - 52} y={ly} width="104" height="20" rx="6" fill="#ffffff" stroke="#cbd5e1" strokeWidth="1" />
                    <text x={lx} y={ly + 14} textAnchor="middle" fontSize="9.5" fontWeight="700" fill="#1e293b">
                      {stop.area.split(',')[0]}
                    </text>
                  </g>
                );
              })}
            </svg>
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-2xl p-4 shadow-xs flex flex-col gap-3">
          <div className="text-xs font-bold text-slate-700">Selected Recovery Stop</div>
          {selectedStop ? (
            <div className="bg-slate-50 border border-slate-200 rounded-xl p-3.5 space-y-2.5 text-xs">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <div className="font-bold text-slate-900 text-sm">{selectedCust?.fullName || 'Customer'}</div>
                  <div className="text-[11px] text-slate-500 flex items-center gap-1 mt-0.5">
                    <MapPin className="w-3 h-3 text-blue-600" /> {selectedStop.area}
                  </div>
                </div>
                <span className={`px-2 py-0.5 rounded-lg text-[10.5px] font-bold uppercase ${
                  selectedStop.status === 'collected'
                    ? 'bg-emerald-100 text-emerald-700'
                    : (selectedStop.status === 'visited' ? 'bg-amber-100 text-amber-700' : 'bg-blue-100 text-blue-700')
                }`}>
                  {selectedStop.status}
                </span>
              </div>

              <div className="grid grid-cols-2 gap-2 pt-1">
                <div className="bg-white rounded-lg p-2 border border-slate-200">
                  <div className="text-[10px] text-slate-500">Due Amount</div>
                  <div className="font-bold text-slate-900 tabular-nums">{formatINR(selectedStop.dueAmount)}</div>
                </div>
                <div className="bg-white rounded-lg p-2 border border-slate-200">
                  <div className="text-[10px] text-slate-500">Agent</div>
                  <div className="font-bold text-slate-900 truncate">{selectedStop.staffName}</div>
                </div>
              </div>

              <div className="text-[11px] text-slate-500 font-mono">
                GPS: {selectedStop.lat.toFixed(4)}, {selectedStop.lng.toFixed(4)}
                {selectedStop.checkedInAt && <span className="text-emerald-700 ml-2">· Checked in {selectedStop.checkedInAt}</span>}
              </div>

              <div className="grid grid-cols-2 gap-2 pt-1">
                <button
                  type="button"
                  disabled={checkingIn === selectedStop.id}
                  onClick={() => handleCheckIn(selectedStop, 'visited')}
                  className="inline-flex items-center justify-center gap-1 px-2.5 py-2 text-[11px] font-semibold bg-white border border-slate-200 hover:bg-slate-100 rounded-xl cursor-pointer"
                >
                  <CheckCircle2 className="w-3.5 h-3.5 text-amber-600" /> Check-In GPS
                </button>
                <button
                  type="button"
                  onClick={() => selectedLoan && onOpenCollectPayment(selectedLoan)}
                  className="inline-flex items-center justify-center gap-1 px-2.5 py-2 text-[11px] font-semibold text-white bg-emerald-600 hover:bg-emerald-700 rounded-xl cursor-pointer"
                >
                  <ReceiptIndianRupee className="w-3.5 h-3.5" /> Collect EMI
                </button>
                <a
                  href={`https://www.google.com/maps/dir/?api=1&destination=${selectedStop.lat},${selectedStop.lng}`}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center justify-center gap-1 px-2.5 py-2 text-[11px] font-semibold text-blue-700 bg-blue-50 hover:bg-blue-100 rounded-xl"
                >
                  <Navigation className="w-3.5 h-3.5" /> Directions
                </a>
                <a
                  href={buildWhatsAppLink(selectedCust?.phone, `Hello ${selectedCust?.fullName}, our agent ${selectedStop.staffName} is visiting today for EMI ${formatINR(selectedStop.dueAmount)} (${selectedLoan?.loanNo || ''}).`)}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center justify-center gap-1 px-2.5 py-2 text-[11px] font-semibold text-emerald-700 bg-emerald-50 hover:bg-emerald-100 rounded-xl"
                >
                  <MessageCircle className="w-3.5 h-3.5" /> WhatsApp
                </a>
              </div>
            </div>
          ) : (
            <div className="text-xs text-slate-500 py-6 text-center">No recovery stops assigned.</div>
          )}

          <div className="text-xs font-bold text-slate-700 pt-1">Stop Sequence ({stops.length})</div>
          <div className="space-y-1.5 overflow-y-auto max-h-[200px]">
            {stops.map((s) => {
              const cust = data.customers.find((c) => c.id === s.customerId);
              return (
                <button
                  key={s.id}
                  type="button"
                  onClick={() => setSelectedStopId(s.id)}
                  className={`w-full text-left px-3 py-2 rounded-xl border text-xs flex items-center justify-between gap-2 cursor-pointer ${
                    selectedStop?.id === s.id
                      ? 'bg-blue-50 border-blue-400'
                      : 'bg-white border-slate-200 hover:bg-slate-50'
                  }`}
                >
                  <div className="min-w-0">
                    <div className="font-semibold text-slate-900 truncate">#{s.sequence} · {cust?.fullName || s.area}</div>
                    <div className="text-[10.5px] text-slate-500 truncate">{s.area} · {s.staffName}</div>
                  </div>
                  <div className="text-right shrink-0">
                    <div className="font-mono font-bold text-slate-900">{formatINR(s.dueAmount)}</div>
                    <div className="text-[10px] font-semibold text-slate-500 uppercase">{s.status}</div>
                  </div>
                </button>
              );
            })}
          </div>
          {selectedCust?.phone && (
            <a
              href={`tel:${selectedCust.phone}`}
              className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-xl"
            >
              <Phone className="w-3.5 h-3.5" /> Call {selectedCust.phone}
            </a>
          )}
        </div>
      </div>
    </div>
  );
}

import React, { useState } from 'react';
import { Field, inputCls } from './ui/Primitives.jsx';

function localDate(date) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

function dateOffset(days) {
  const date = new Date();
  date.setDate(date.getDate() + days);
  return date;
}

export default function DateRangeFilter({ fromDate, toDate, onChange }) {
  const [preset, setPreset] = useState('all');

  const applyPreset = (value) => {
    setPreset(value);
    const today = new Date();
    const todayString = localDate(today);
    if (value === 'all') return onChange('', '');
    if (value === 'today') return onChange(todayString, todayString);
    if (value === 'last7') return onChange(localDate(dateOffset(-6)), todayString);
    if (value === 'last30') return onChange(localDate(dateOffset(-29)), todayString);
    if (value === 'thisMonth') {
      return onChange(localDate(new Date(today.getFullYear(), today.getMonth(), 1)), todayString);
    }
    if (value === 'thisWeek') {
      const start = new Date(today);
      const weekday = (start.getDay() + 6) % 7;
      start.setDate(start.getDate() - weekday);
      return onChange(localDate(start), todayString);
    }
  };

  return (
    <div className="flex flex-wrap items-end gap-2">
      <Field label="Quick Range">
        <select className={`${inputCls} py-1.5`} value={preset} onChange={(event) => applyPreset(event.target.value)}>
          <option value="all">All dates</option>
          <option value="today">Today</option>
          <option value="thisWeek">This week</option>
          <option value="thisMonth">This month</option>
          <option value="last7">Last 7 days</option>
          <option value="last30">Last 30 days</option>
          <option value="custom">Custom range</option>
        </select>
      </Field>
      <Field label="From">
        <input
          type="date"
          className={`${inputCls} py-1.5`}
          value={fromDate}
          onChange={(event) => {
            setPreset('custom');
            onChange(event.target.value, toDate);
          }}
        />
      </Field>
      <Field label="To">
        <input
          type="date"
          className={`${inputCls} py-1.5`}
          value={toDate}
          onChange={(event) => {
            setPreset('custom');
            onChange(fromDate, event.target.value);
          }}
        />
      </Field>
    </div>
  );
}

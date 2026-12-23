import React, { useState, useEffect } from 'react';
import { Calendar } from 'lucide-react';
import {
  BS_MONTHS,
  parseBsDateStr,
  getBsMonthDays,
  getSupportedBsYears,
  buildBsDateStr,
  bsToAd,
  adToBs,
  formatAdReadable,
  formatBsReadable,
} from '../utils/nepaliDate';

/**
 * Parent-friendly Dual BS/AD Date Picker.
 * Stores and emits both `ad` (YYYY-MM-DD) and `bs` (YYYY-MM-DD).
 */
export default function DualDateInput({
  label,
  valueAd,
  valueBs,
  onChange,
  defaultMode = 'bs',
  required = false,
}) {
  const [mode, setMode] = useState(defaultMode);
  const { min: minYear, max: maxYear } = getSupportedBsYears();

  // Derive current BS parts
  const parsedBs =
    parseBsDateStr(valueBs) ||
    (valueAd ? adToBs(valueAd) : null) || { year: 2083, month: 9, day: 1 };

  const [bsYear, setBsYear] = useState(parsedBs.year);
  const [bsMonth, setBsMonth] = useState(parsedBs.month);
  const [bsDay, setBsDay] = useState(parsedBs.day);

  useEffect(() => {
    const next = parseBsDateStr(valueBs) || (valueAd ? adToBs(valueAd) : null);
    if (next) {
      setBsYear(next.year);
      setBsMonth(next.month);
      setBsDay(next.day);
    }
  }, [valueAd, valueBs]);

  const years = [];
  for (let y = minYear; y <= maxYear; y += 1) years.push(y);

  const daysInMonth = getBsMonthDays(bsYear, bsMonth);
  const days = [];
  for (let d = 1; d <= daysInMonth; d += 1) days.push(d);

  const handleBsChange = (newYear, newMonth, newDay) => {
    const clampedDay = Math.min(newDay, getBsMonthDays(newYear, newMonth));
    setBsYear(newYear);
    setBsMonth(newMonth);
    setBsDay(clampedDay);
    const bs = buildBsDateStr(newYear, newMonth, clampedDay);
    const ad = bsToAd(bs);
    onChange({ ad, bs });
  };

  const handleAdChange = (e) => {
    const ad = e.target.value;
    if (!ad) {
      onChange({ ad: '', bs: '' });
      return;
    }
    const bsObj = adToBs(ad);
    onChange({ ad, bs: bsObj?.bsDateStr || '' });
  };

  return (
    <div className="space-y-1.5">
      <div className="flex items-center justify-between gap-2">
        {label && (
          <label className="text-sm font-semibold text-slate-700 flex items-center gap-1.5">
            <Calendar className="w-4 h-4 text-brand-700" />
            {label}
            {required && <span className="text-rose-600">*</span>}
          </label>
        )}
        <div className="inline-flex rounded-lg bg-slate-100 p-0.5 border border-slate-200">
          <button
            type="button"
            onClick={() => setMode('bs')}
            className={`px-2.5 py-1 text-xs font-bold rounded-md transition ${
              mode === 'bs'
                ? 'bg-white text-brand-800 shadow-sm'
                : 'text-slate-500 hover:text-slate-700'
            }`}
          >
            BS
          </button>
          <button
            type="button"
            onClick={() => setMode('ad')}
            className={`px-2.5 py-1 text-xs font-bold rounded-md transition ${
              mode === 'ad'
                ? 'bg-white text-brand-800 shadow-sm'
                : 'text-slate-500 hover:text-slate-700'
            }`}
          >
            AD
          </button>
        </div>
      </div>

      {mode === 'bs' ? (
        <div className="grid grid-cols-12 gap-2">
          <select
            aria-label="BS Day"
            value={Math.min(bsDay, daysInMonth)}
            onChange={(e) => handleBsChange(bsYear, bsMonth, Number(e.target.value))}
            className="col-span-3 min-h-[48px] px-2.5 rounded-xl border border-slate-300 bg-white font-semibold text-slate-900 focus:border-brand-600 focus:ring-2 focus:ring-brand-100 outline-none"
          >
            {days.map((d) => (
              <option key={d} value={d}>
                {d}
              </option>
            ))}
          </select>
          <select
            aria-label="BS Month"
            value={bsMonth}
            onChange={(e) => handleBsChange(bsYear, Number(e.target.value), bsDay)}
            className="col-span-5 min-h-[48px] px-2.5 rounded-xl border border-slate-300 bg-white font-semibold text-slate-900 focus:border-brand-600 focus:ring-2 focus:ring-brand-100 outline-none"
          >
            {BS_MONTHS.map((m, idx) => (
              <option key={m} value={idx + 1}>
                {m}
              </option>
            ))}
          </select>
          <select
            aria-label="BS Year"
            value={bsYear}
            onChange={(e) => handleBsChange(Number(e.target.value), bsMonth, bsDay)}
            className="col-span-4 min-h-[48px] px-2.5 rounded-xl border border-slate-300 bg-white font-semibold text-slate-900 focus:border-brand-600 focus:ring-2 focus:ring-brand-100 outline-none"
          >
            {years.map((y) => (
              <option key={y} value={y}>
                {y}
              </option>
            ))}
          </select>
        </div>
      ) : (
        <input
          type="date"
          value={valueAd || ''}
          onChange={handleAdChange}
          required={required}
          className="w-full min-h-[48px] px-3.5 rounded-xl border border-slate-300 bg-white font-semibold text-slate-900 focus:border-brand-600 focus:ring-2 focus:ring-brand-100 outline-none"
        />
      )}

      <p className="text-xs font-medium text-slate-500 pl-0.5">
        {mode === 'bs'
          ? `AD Date: ${valueAd ? formatAdReadable(valueAd) : '-'}`
          : `BS Date: ${valueBs ? formatBsReadable(valueBs) : '-'}`}
      </p>
    </div>
  );
}

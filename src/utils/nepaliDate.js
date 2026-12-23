/**
 * Bikram Sambat (BS) <-> Gregorian (AD) date utilities powered by nepali-date-converter.
 *
 * Canonical storage in Google Sheets:
 * - AD ISO date: `YYYY-MM-DD`
 * - BS date: `YYYY-MM-DD`
 * - Billing month key: `YYYY-MM` (e.g. `2083-09` for Poush 2083)
 *
 * Note: Always formats JS Date objects using local Y/M/D (never toISOString)
 * to prevent off-by-one shifts in UTC+05:45 (Nepal Standard Time).
 */

import NepaliDate, { dateConfigMap } from 'nepali-date-converter';

export const BS_MONTHS = [
  'Baisakh',
  'Jestha',
  'Ashadh',
  'Shrawan',
  'Bhadra',
  'Ashwin',
  'Kartik',
  'Mangsir',
  'Poush',
  'Magh',
  'Falgun',
  'Chaitra',
];

const CONFIG_MONTH_KEYS = [
  'Baisakh',
  'Jestha',
  'Asar',
  'Shrawan',
  'Bhadra',
  'Aswin',
  'Kartik',
  'Mangsir',
  'Poush',
  'Magh',
  'Falgun',
  'Chaitra',
];

const AD_MONTHS_SHORT = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'May',
  'Jun',
  'Jul',
  'Aug',
  'Sep',
  'Oct',
  'Nov',
  'Dec',
];

function pad2(n) {
  return String(n).padStart(2, '0');
}

export function formatLocalAdIso(jsDate) {
  if (!(jsDate instanceof Date) || Number.isNaN(jsDate.getTime())) return '';
  return `${jsDate.getFullYear()}-${pad2(jsDate.getMonth() + 1)}-${pad2(jsDate.getDate())}`;
}

export function parseAdIso(adStr) {
  if (!adStr) return null;
  const match = String(adStr).trim().match(/^(\d{4})-(\d{1,2})-(\d{1,2})/);
  if (!match) return null;
  const y = Number(match[1]);
  const m = Number(match[2]);
  const d = Number(match[3]);
  const dt = new Date(y, m - 1, d, 12, 0, 0, 0);
  return Number.isNaN(dt.getTime()) ? null : dt;
}

export function parseBsDateStr(bsStr) {
  if (!bsStr) return null;
  const match = String(bsStr).trim().match(/^(\d{4})-(\d{1,2})-(\d{1,2})/);
  if (!match) return null;
  return {
    year: Number(match[1]),
    month: Number(match[2]), // 1..12
    day: Number(match[3]),
  };
}

export function parseBsMonthKey(monthKey) {
  if (!monthKey) return null;
  const match = String(monthKey).trim().match(/^(\d{4})-(\d{1,2})$/);
  if (!match) return null;
  return {
    year: Number(match[1]),
    month: Number(match[2]), // 1..12
  };
}

export function getBsMonthDays(bsYear, bsMonth1Based) {
  const yearCfg = dateConfigMap?.[bsYear];
  if (!yearCfg) return 30;
  const key = CONFIG_MONTH_KEYS[bsMonth1Based - 1];
  return yearCfg[key] || 30;
}

export function getSupportedBsYears() {
  const years = Object.keys(dateConfigMap || {}).map(Number);
  if (years.length === 0) return { min: 2070, max: 2090 };
  return { min: Math.min(...years), max: Math.max(...years) };
}

export function adToBs(adDateInput) {
  try {
    const dt = adDateInput instanceof Date ? adDateInput : parseAdIso(adDateInput);
    if (!dt) return null;
    const nd = new NepaliDate(dt);
    const year = nd.getYear();
    const month = nd.getMonth() + 1;
    const day = nd.getDate();
    const bsDateStr = `${year}-${pad2(month)}-${pad2(day)}`;
    const monthKey = `${year}-${pad2(month)}`;
    const monthName = BS_MONTHS[month - 1] || '';
    return {
      year,
      month,
      day,
      bsDateStr,
      monthKey,
      monthName,
      formatted: `${day} ${monthName} ${year}`,
    };
  } catch {
    return null;
  }
}

export function bsToAd(bsDateStr) {
  try {
    const parsed = parseBsDateStr(bsDateStr);
    if (!parsed) return '';
    const maxDay = getBsMonthDays(parsed.year, parsed.month);
    const safeDay = Math.min(Math.max(1, parsed.day), maxDay);
    const nd = new NepaliDate(parsed.year, parsed.month - 1, safeDay);
    return formatLocalAdIso(nd.toJsDate());
  } catch {
    return '';
  }
}

export function getTodayDates() {
  const now = new Date();
  const safeNoon = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 12, 0, 0, 0);
  const ad = formatLocalAdIso(safeNoon);
  const bsObj = adToBs(safeNoon);
  return {
    ad,
    bs: bsObj?.bsDateStr || '',
    monthKey: bsObj?.monthKey || '',
    bsFormatted: bsObj?.formatted || '',
  };
}

export function getCurrentBsMonthKey() {
  return getTodayDates().monthKey || '2083-09';
}

export function shiftBsMonth(monthKey, delta = 1) {
  const parsed = parseBsMonthKey(monthKey);
  if (!parsed) return getCurrentBsMonthKey();
  let total = parsed.year * 12 + (parsed.month - 1) + delta;
  const { min, max } = getSupportedBsYears();
  total = Math.max(min * 12, Math.min(max * 12 + 11, total));
  const year = Math.floor(total / 12);
  const month = (total % 12) + 1;
  return `${year}-${pad2(month)}`;
}

/**
 * Format a BS billing month key with its primary AD month/year.
 * e.g. "2083-09" -> "Poush 2083 / Dec 2026"
 */
export function formatBsMonthWithAd(monthKey) {
  const parsed = parseBsMonthKey(monthKey);
  if (!parsed) return monthKey || '';
  const monthName = BS_MONTHS[parsed.month - 1] || '';
  const startAd = bsToAd(`${parsed.year}-${pad2(parsed.month)}-01`);
  const dt = parseAdIso(startAd);
  if (!dt) return `${monthName} ${parsed.year}`;
  return `${monthName} ${parsed.year} / ${AD_MONTHS_SHORT[dt.getMonth()]} ${dt.getFullYear()}`;
}

/**
 * Short BS month label, e.g. "Poush 2083"
 */
export function formatBsMonthShort(monthKey) {
  const parsed = parseBsMonthKey(monthKey);
  if (!parsed) return monthKey || '';
  return `${BS_MONTHS[parsed.month - 1] || ''} ${parsed.year}`;
}

/**
 * Format short AD date, e.g. "22 Dec 2026"
 */
export function formatAdReadable(adDateStr) {
  const dt = parseAdIso(adDateStr);
  if (!dt) return adDateStr || '';
  return `${dt.getDate()} ${AD_MONTHS_SHORT[dt.getMonth()]} ${dt.getFullYear()}`;
}

/**
 * Format readable BS date, e.g. "7 Poush 2083"
 */
export function formatBsReadable(bsDateStr) {
  const parsed = parseBsDateStr(bsDateStr);
  if (!parsed) return bsDateStr || '';
  const monthName = BS_MONTHS[parsed.month - 1] || '';
  return `${parsed.day} ${monthName} ${parsed.year}`;
}

/**
 * Dual date display string, e.g. "7 Poush 2083 (22 Dec 2026)".
 */
export function formatDualDate(adDateStr, bsDateStr) {
  let ad = adDateStr;
  let bs = bsDateStr;
  if (ad && !bs) {
    bs = adToBs(ad)?.bsDateStr || '';
  } else if (bs && !ad) {
    ad = bsToAd(bs);
  }
  const bsText = bs ? formatBsReadable(bs) : '';
  const adText = ad ? formatAdReadable(ad) : '';
  if (bsText && adText) return `${bsText} (${adText})`;
  return bsText || adText || '-';
}

/**
 * Add years to a BS date safely (clamping day to valid month length).
 */
export function addYearsToBs(bsDateStr, years = 1) {
  const parsed = parseBsDateStr(bsDateStr);
  if (!parsed) return '';
  const targetYear = parsed.year + years;
  const maxDay = getBsMonthDays(targetYear, parsed.month);
  const safeDay = Math.min(parsed.day, maxDay);
  return `${targetYear}-${pad2(parsed.month)}-${pad2(safeDay)}`;
}

/**
 * Integer days from today (local calendar day) until target AD ISO date.
 * Negative = already passed.
 */
export function daysUntilAdDate(adDateStr) {
  const target = parseAdIso(adDateStr);
  if (!target) return NaN;
  const now = new Date();
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 12, 0, 0, 0);
  const diffMs = target.getTime() - today.getTime();
  return Math.round(diffMs / (1000 * 60 * 60 * 24));
}

export function buildBsDateStr(year, month1Based, day) {
  const maxDay = getBsMonthDays(year, month1Based);
  const safeDay = Math.min(Math.max(1, day), maxDay);
  return `${year}-${pad2(month1Based)}-${pad2(safeDay)}`;
}

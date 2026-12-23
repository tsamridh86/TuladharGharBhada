/**
 * Direct browser-to-Google Sheets API v4 client with Google Identity Services (GIS) OAuth 2.0.
 *
 * Security & session design:
 * - Access token is stored ONLY in memory and sessionStorage (cleared on sign-out / tab close).
 * - Never writes tokens to localStorage.
 * - Detects 401 (expired token) and 403 (sheet not shared with this Gmail) cleanly via SheetsApiError.
 */

import { extractSheetId } from '../utils/format';
import { DEFAULT_CONTRACT_CLAUSES } from '../utils/ledger';

export const SHEETS_SCOPE = 'https://www.googleapis.com/auth/spreadsheets';
export const USERINFO_SCOPE = 'https://www.googleapis.com/auth/userinfo.email https://www.googleapis.com/auth/userinfo.profile';
export const FULL_SCOPES = `${SHEETS_SCOPE} ${USERINFO_SCOPE}`;

const SESSION_TOKEN_KEY = 'gharbhada_oauth_session';
const SHEET_ID_STORAGE_KEY = 'gharbhada_sheet_id';

export const SHEET_SCHEMAS = {
  Properties: [
    'property_id',
    'name',
    'address',
    'area_sqft',
    'default_rent',
    'default_water_fee',
    'default_waste_fee',
    'status',
  ],
  Contracts: [
    'contract_id',
    'property_id',
    'tenant_name',
    'tenant_phone',
    'start_date_ad',
    'start_date_bs',
    'end_date_ad',
    'end_date_bs',
    'monthly_rent',
    'security_deposit',
    'terms_notes',
    'status',
    'business_name',
    'tenant_notes',
  ],
  Bills: [
    'bill_id',
    'property_id',
    'contract_id',
    'billing_month_bs',
    'bill_date_ad',
    'bill_date_bs',
    'base_rent',
    'elec_prev_unit',
    'elec_curr_unit',
    'elec_rate',
    'elec_total',
    'water_fee',
    'waste_fee',
    'other_charges',
    'adjustments',
    'adjustment_note',
    'previous_due',
    'total_due',
  ],
  Payments: [
    'payment_id',
    'bill_id',
    'property_id',
    'payment_date_ad',
    'payment_date_bs',
    'amount_paid',
    'payment_mode',
    'notes',
    'voided',
  ],
  Settings: ['key', 'value'],
};

export const TAB_NAMES = Object.keys(SHEET_SCHEMAS);

export const DEFAULT_SETTINGS_ROWS = [
  ['landlord_name', ''],
  ['landlord_phone', ''],
  ['landlord_address', ''],
  ['default_elec_rate', '15'],
  ['default_contract_clauses', DEFAULT_CONTRACT_CLAUSES],
];

// In-memory token store (mirrored to sessionStorage only)
let memorySession = {
  accessToken: null,
  expiresAt: 0,
  user: null,
};

export class SheetsApiError extends Error {
  constructor(message, status, details = null) {
    super(message);
    this.name = 'SheetsApiError';
    this.status = status;
    this.details = details;
  }
}

export function getClientId() {
  return (import.meta.env.VITE_GOOGLE_CLIENT_ID || '').trim();
}

export function getSheetId() {
  try {
    const saved = localStorage.getItem(SHEET_ID_STORAGE_KEY);
    if (saved && saved.trim()) return extractSheetId(saved);
  } catch {
    // ignore storage access issues
  }
  return extractSheetId(import.meta.env.VITE_GOOGLE_SHEET_ID || '');
}

export function saveSheetId(rawInput) {
  const cleanId = extractSheetId(rawInput);
  try {
    if (cleanId) {
      localStorage.setItem(SHEET_ID_STORAGE_KEY, cleanId);
    } else {
      localStorage.removeItem(SHEET_ID_STORAGE_KEY);
    }
  } catch {
    // ignore
  }
  return cleanId;
}

export function getStoredSession() {
  if (memorySession.accessToken) {
    return memorySession;
  }
  try {
    const raw = sessionStorage.getItem(SESSION_TOKEN_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (parsed && parsed.accessToken) {
        memorySession = parsed;
        return memorySession;
      }
    }
  } catch {
    // ignore
  }
  return { accessToken: null, expiresAt: 0, user: null };
}

export function saveSession(accessToken, expiresInSeconds = 3600, user = null) {
  const expiresAt = Date.now() + Math.max(60, expiresInSeconds - 60) * 1000;
  memorySession = {
    accessToken,
    expiresAt,
    user: user || memorySession.user || null,
  };
  try {
    sessionStorage.setItem(SESSION_TOKEN_KEY, JSON.stringify(memorySession));
  } catch {
    // ignore
  }
  return memorySession;
}

export function clearSession() {
  memorySession = { accessToken: null, expiresAt: 0, user: null };
  try {
    sessionStorage.removeItem(SESSION_TOKEN_KEY);
  } catch {
    // ignore
  }
}

export function isSessionTokenLikelyExpired() {
  const session = getStoredSession();
  if (!session.accessToken) return true;
  return Date.now() >= (session.expiresAt || 0);
}

/**
 * Wait for Google Identity Services script to be ready on window.
 */
export function waitForGis(timeoutMs = 8000) {
  return new Promise((resolve, reject) => {
    if (window.google?.accounts?.oauth2) {
      resolve(window.google.accounts.oauth2);
      return;
    }
    const start = Date.now();
    const timer = setInterval(() => {
      if (window.google?.accounts?.oauth2) {
        clearInterval(timer);
        resolve(window.google.accounts.oauth2);
      } else if (Date.now() - start > timeoutMs) {
        clearInterval(timer);
        reject(new Error('Google Sign-In library failed to load. Please check your internet connection and refresh.'));
      }
    }, 100);
  });
}

/**
 * Request an OAuth 2.0 access token via Google Identity Services popup.
 */
export async function requestAccessToken({ prompt = 'consent', loginHint = '' } = {}) {
  const clientId = getClientId();
  if (!clientId) {
    throw new SheetsApiError(
      'Missing VITE_GOOGLE_CLIENT_ID. Please configure your .env file (or Netlify environment variables).',
      'CONFIG'
    );
  }

  const oauth2 = await waitForGis();

  return new Promise((resolve, reject) => {
    let settled = false;
    try {
      const tokenClient = oauth2.initTokenClient({
        client_id: clientId,
        scope: FULL_SCOPES,
        hint: loginHint || undefined,
        callback: async (resp) => {
          if (settled) return;
          settled = true;
          if (resp.error) {
            reject(
              new SheetsApiError(
                resp.error_description || `Google Sign-In cancelled (${resp.error}).`,
                'AUTH_ERROR',
                resp
              )
            );
            return;
          }
          const accessToken = resp.access_token;
          const expiresIn = Number(resp.expires_in) || 3599;
          let user = memorySession.user;
          try {
            user = await fetchGoogleUserProfile(accessToken);
          } catch {
            // Non-fatal; profile email is nice to display on 403/settings
          }
          const session = saveSession(accessToken, expiresIn, user);
          resolve(session);
        },
        error_callback: (err) => {
          if (settled) return;
          settled = true;
          const msg =
            err?.type === 'popup_closed'
              ? 'Sign-in popup was closed before completing.'
              : err?.type === 'popup_failed_to_open'
              ? 'Sign-in popup was blocked. Please allow popups for this site and try again.'
              : err?.message || 'Google Sign-In failed.';
          reject(new SheetsApiError(msg, 'AUTH_ERROR', err));
        },
      });

      tokenClient.requestAccessToken({ prompt });
    } catch (err) {
      if (!settled) {
        settled = true;
        reject(new SheetsApiError(err.message || 'Unable to start Google Sign-In.', 'AUTH_ERROR'));
      }
    }
  });
}

export async function revokeToken(token) {
  try {
    if (token && window.google?.accounts?.oauth2?.revoke) {
      window.google.accounts.oauth2.revoke(token, () => {});
    }
  } catch {
    // ignore
  }
  clearSession();
}

export async function fetchGoogleUserProfile(accessToken) {
  const res = await fetch('https://www.googleapis.com/oauth2/v3/userinfo', {
    headers: { Authorization: `Bearer ${accessToken}` },
  });
  if (!res.ok) return null;
  const data = await res.json();
  return {
    email: data.email || '',
    name: data.name || '',
    picture: data.picture || '',
  };
}

/**
 * Low-level authenticated fetch wrapper for Google Sheets API v4.
 */
async function sheetsRequest(path, options = {}, sheetIdOverride = null) {
  const sheetId = extractSheetId(sheetIdOverride || getSheetId());
  if (!sheetId) {
    throw new SheetsApiError(
      'No Google Sheet ID configured. Open Settings and paste your Google Sheet URL or ID.',
      'NO_SHEET_ID'
    );
  }

  const session = getStoredSession();
  if (!session.accessToken) {
    throw new SheetsApiError('Your session has expired. Please reconnect with Google.', 401);
  }

  const url = `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(sheetId)}${path}`;
  let res;
  try {
    res = await fetch(url, {
      ...options,
      headers: {
        Authorization: `Bearer ${session.accessToken}`,
        'Content-Type': 'application/json',
        ...(options.headers || {}),
      },
    });
  } catch (err) {
    throw new SheetsApiError(
      'Network error. Please check your internet connection and try again.',
      'NETWORK',
      err
    );
  }

  if (res.ok) {
    return res.json();
  }

  let body = null;
  try {
    body = await res.json();
  } catch {
    body = null;
  }

  const apiMessage = body?.error?.message || res.statusText || 'Request failed';

  if (res.status === 401) {
    throw new SheetsApiError(
      'Your Google sign-in session expired. Tap Reconnect to continue without losing your work.',
      401,
      body
    );
  }
  if (res.status === 403) {
    throw new SheetsApiError(
      'Ask admin to share the Google Sheet with your Gmail (with Editor access).',
      403,
      body
    );
  }
  if (res.status === 404) {
    throw new SheetsApiError(
      'Google Sheet not found. Double-check the Sheet ID in Settings.',
      404,
      body
    );
  }

  throw new SheetsApiError(apiMessage, res.status, body);
}

/**
 * Fetch spreadsheet metadata (title + existing tab titles).
 */
export async function getSpreadsheetMetadata(sheetIdOverride = null) {
  const data = await sheetsRequest(
    '?fields=properties.title,sheets.properties(sheetId,title)',
    { method: 'GET' },
    sheetIdOverride
  );
  return {
    title: data?.properties?.title || 'Untitled Spreadsheet',
    sheets: (data?.sheets || []).map((s) => ({
      sheetId: s.properties.sheetId,
      title: s.properties.title,
    })),
  };
}

/**
 * Convert a sheet's 2D values array to objects using the canonical header list.
 */
function rowsToObjects(values = [], expectedHeaders = []) {
  if (!values || values.length === 0) return [];
  const headerRow = values[0].map((h) => String(h || '').trim());
  const useHeaders = headerRow.length > 0 ? headerRow : expectedHeaders;

  const objects = [];
  for (let i = 1; i < values.length; i += 1) {
    const row = values[i];
    if (!row || row.every((cell) => String(cell ?? '').trim() === '')) continue;
    const obj = { _rowIndex: i + 1 };
    for (let c = 0; c < useHeaders.length; c += 1) {
      const key = useHeaders[c];
      if (!key) continue;
      obj[key] = row[c] !== undefined && row[c] !== null ? String(row[c]) : '';
    }
    // Guarantee every schema key exists on the object
    for (const key of expectedHeaders) {
      if (!(key in obj)) obj[key] = '';
    }
    objects.push(obj);
  }
  return objects;
}

function objectToRow(tabName, obj) {
  const headers = SHEET_SCHEMAS[tabName];
  return headers.map((key) => (obj[key] !== undefined && obj[key] !== null ? String(obj[key]) : ''));
}

/**
 * Auto-initialize missing tabs and write missing header rows (plus default Settings rows if empty).
 * Returns a detailed status report per tab.
 */
export async function setupSheetTabs(sheetIdOverride = null) {
  const meta = await getSpreadsheetMetadata(sheetIdOverride);
  const existingTitles = new Set(meta.sheets.map((s) => s.title));
  const missingTabs = TAB_NAMES.filter((name) => !existingTitles.has(name));

  const report = {};
  for (const name of TAB_NAMES) {
    report[name] = {
      existed: existingTitles.has(name),
      created: false,
      headerWritten: false,
      defaultsSeeded: false,
    };
  }

  // 1. Batch-create any missing tabs
  if (missingTabs.length > 0) {
    await sheetsRequest(
      ':batchUpdate',
      {
        method: 'POST',
        body: JSON.stringify({
          requests: missingTabs.map((title) => ({
            addSheet: {
              properties: {
                title,
                gridProperties: { frozenRowCount: 1 },
              },
            },
          })),
        }),
      },
      sheetIdOverride
    );
    for (const name of missingTabs) {
      report[name].created = true;
    }
  }

  // 2. Read row 1 of every tab to detect missing headers
  const headerRanges = TAB_NAMES.map((t) => encodeURIComponent(`'${t}'!A1:Z2`));
  const batchGet = await sheetsRequest(
    `/values:batchGet?ranges=${headerRanges.join('&ranges=')}`,
    { method: 'GET' },
    sheetIdOverride
  );

  const valueUpdates = [];
  (batchGet.valueRanges || []).forEach((vr, idx) => {
    const tabName = TAB_NAMES[idx];
    const rows = vr.values || [];
    const firstRow = rows[0] || [];
    const isEmptyHeader = firstRow.length === 0 || firstRow.every((c) => !String(c || '').trim());

    const headers = SHEET_SCHEMAS[tabName];
    if (isEmptyHeader) {
      valueUpdates.push({
        range: `'${tabName}'!A1`,
        values: [headers],
      });
      report[tabName].headerWritten = true;
    } else if (firstRow.length < headers.length) {
      // Safely append newly introduced trailing columns (e.g., business_name, tenant_notes on Contracts)
      const trimmedExisting = firstRow.map((h) => String(h || '').trim());
      const missingCols = [];
      for (let c = 0; c < headers.length; c += 1) {
        if (!trimmedExisting[c]) {
          missingCols.push({ index: c, name: headers[c] });
        }
      }
      if (missingCols.length > 0) {
        missingCols.forEach(({ index, name }) => {
          const colLetter = String.fromCharCode(65 + index);
          valueUpdates.push({
            range: `'${tabName}'!${colLetter}1`,
            values: [[name]],
          });
        });
        report[tabName].headerWritten = true;
      }
    }

    if (tabName === 'Settings' && rows.length < 2) {
      valueUpdates.push({
        range: `'Settings'!A2`,
        values: DEFAULT_SETTINGS_ROWS,
      });
      report[tabName].defaultsSeeded = true;
    }
  });

  if (valueUpdates.length > 0) {
    await sheetsRequest(
      '/values:batchUpdate',
      {
        method: 'POST',
        body: JSON.stringify({
          valueInputOption: 'RAW',
          data: valueUpdates,
        }),
      },
      sheetIdOverride
    );
  }

  return { title: meta.title, report };
}

/**
 * Fetch all tabs in a single batchGet call.
 * Gracefully loads existing tabs even if a newly added tab (e.g. Tenants) is missing,
 * so existing Google Sheets never lose visibility before tapping "Setup Sheet Tabs".
 */
export async function fetchAllData(sheetIdOverride = null) {
  const meta = await getSpreadsheetMetadata(sheetIdOverride);
  const existingTitles = new Set(meta.sheets.map((s) => s.title));
  const missingTabs = TAB_NAMES.filter((t) => !existingTitles.has(t));
  const presentTabs = TAB_NAMES.filter((t) => existingTitles.has(t));

  if (presentTabs.length === 0) {
    return {
      title: meta.title,
      needsSetup: true,
      missingTabs,
      properties: [],
      contracts: [],
      bills: [],
      payments: [],
      settingsRows: [],
    };
  }

  const ranges = presentTabs.map((t) => encodeURIComponent(`'${t}'!A:Z`));
  const batch = await sheetsRequest(
    `/values:batchGet?ranges=${ranges.join('&ranges=')}`,
    { method: 'GET' },
    sheetIdOverride
  );

  const byTab = {};
  (batch.valueRanges || []).forEach((vr, idx) => {
    byTab[presentTabs[idx]] = vr.values || [];
  });

  // Check if any present tab is empty OR missing trailing schema columns (e.g. business_name, tenant_notes)
  const tabsMissingHeaders = presentTabs.filter((t) => {
    const row0 = byTab[t]?.[0] || [];
    if (row0.length === 0 || row0.every((c) => !String(c || '').trim())) return true;
    const expected = SHEET_SCHEMAS[t] || [];
    return expected.some((h, idx) => !String(row0[idx] || '').trim());
  });

  const allMissingOrEmpty = [...new Set([...missingTabs, ...tabsMissingHeaders])];

  return {
    title: meta.title,
    needsSetup: allMissingOrEmpty.length > 0,
    missingTabs: allMissingOrEmpty,
    properties: rowsToObjects(byTab.Properties, SHEET_SCHEMAS.Properties),
    contracts: rowsToObjects(byTab.Contracts, SHEET_SCHEMAS.Contracts),
    bills: rowsToObjects(byTab.Bills, SHEET_SCHEMAS.Bills),
    payments: rowsToObjects(byTab.Payments, SHEET_SCHEMAS.Payments),
    settingsRows: rowsToObjects(byTab.Settings, SHEET_SCHEMAS.Settings),
  };
}

/**
 * Append a new row object to a tab.
 */
export async function appendRow(tabName, obj) {
  const row = objectToRow(tabName, obj);
  const range = encodeURIComponent(`'${tabName}'!A:Z`);
  await sheetsRequest(`/values/${range}:append?valueInputOption=RAW&insertDataOption=INSERT_ROWS`, {
    method: 'POST',
    body: JSON.stringify({ values: [row] }),
  });
  return obj;
}

/**
 * Update an existing row matched by its ID column (column A).
 */
export async function updateRowById(tabName, idField, idValue, updatedObj) {
  const idRange = encodeURIComponent(`'${tabName}'!A:A`);
  const idRes = await sheetsRequest(`/values/${idRange}`, { method: 'GET' });
  const rows = idRes.values || [];

  let rowIndex = -1;
  for (let i = 1; i < rows.length; i += 1) {
    if (String(rows[i]?.[0] || '').trim() === String(idValue).trim()) {
      rowIndex = i + 1; // 1-based Sheets row
      break;
    }
  }

  if (rowIndex === -1) {
    throw new SheetsApiError(`Record ${idValue} was not found in ${tabName}.`, 404);
  }

  const headers = SHEET_SCHEMAS[tabName];
  const endCol = String.fromCharCode(64 + headers.length);
  const writeRange = encodeURIComponent(`'${tabName}'!A${rowIndex}:${endCol}${rowIndex}`);
  const rowValues = objectToRow(tabName, { ...updatedObj, [idField]: idValue });

  await sheetsRequest(`/values/${writeRange}?valueInputOption=RAW`, {
    method: 'PUT',
    body: JSON.stringify({ values: [rowValues] }),
  });

  return { ...updatedObj, [idField]: idValue, _rowIndex: rowIndex };
}

/**
 * Batch upsert key/value pairs in the Settings tab.
 */
export async function saveSettingsObject(settingsObj) {
  const range = encodeURIComponent(`'Settings'!A:B`);
  const existing = await sheetsRequest(`/values/${range}`, { method: 'GET' });
  const rows = existing.values || [];
  const keyToRowIndex = new Map();
  for (let i = 1; i < rows.length; i += 1) {
    const key = String(rows[i]?.[0] || '').trim();
    if (key) keyToRowIndex.set(key, i + 1);
  }

  const updates = [];
  const appends = [];

  for (const [key, value] of Object.entries(settingsObj)) {
    const strVal = value !== undefined && value !== null ? String(value) : '';
    if (keyToRowIndex.has(key)) {
      const r = keyToRowIndex.get(key);
      updates.push({
        range: `'Settings'!A${r}:B${r}`,
        values: [[key, strVal]],
      });
    } else {
      appends.push([key, strVal]);
    }
  }

  if (updates.length > 0) {
    await sheetsRequest('/values:batchUpdate', {
      method: 'POST',
      body: JSON.stringify({
        valueInputOption: 'RAW',
        data: updates,
      }),
    });
  }

  if (appends.length > 0) {
    await sheetsRequest(`/values/${range}:append?valueInputOption=RAW&insertDataOption=INSERT_ROWS`, {
      method: 'POST',
      body: JSON.stringify({ values: appends }),
    });
  }

  return settingsObj;
}

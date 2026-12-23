import React, { useState, useEffect } from 'react';
import {
  CheckCircle2,
  Database,
  ExternalLink,
  LogOut,
  RefreshCw,
  Save,
  Sheet,
  UserCircle2,
  Sparkles,
} from 'lucide-react';
import {
  TAB_NAMES,
  getSheetId,
  saveSheetId,
} from '../services/googleSheets';
import { extractSheetId } from '../utils/format';

export default function SettingsView({
  user,
  isDemo,
  sheetTitle,
  missingTabs = [],
  settings = {},
  onSetupTabs,
  onSaveSettings,
  onSheetIdChanged,
  onReconnect,
  onSignOut,
  onExitDemo,
  onToast,
}) {
  const [sheetInput, setSheetInput] = useState(getSheetId());
  const [setupLoading, setSetupLoading] = useState(false);
  const [setupReport, setSetupReport] = useState(null);
  const [savingSettings, setSavingSettings] = useState(false);

  const [form, setForm] = useState({
    landlord_name: '',
    landlord_phone: '',
    landlord_address: '',
    default_elec_rate: '15',
    default_contract_clauses: '',
  });

  useEffect(() => {
    setForm({
      landlord_name: settings.landlord_name || '',
      landlord_phone: settings.landlord_phone || '',
      landlord_address: settings.landlord_address || '',
      default_elec_rate: settings.default_elec_rate || '15',
      default_contract_clauses: settings.default_contract_clauses || '',
    });
  }, [settings]);

  const handleSaveSheetId = () => {
    const clean = saveSheetId(sheetInput);
    setSheetInput(clean);
    onSheetIdChanged(clean);
    onToast?.(
      clean
        ? 'Google Sheet ID saved! Loading sheet...'
        : 'Cleared custom Sheet ID (using .env default).',
      'success'
    );
  };

  const handleSetupTabs = async () => {
    setSetupLoading(true);
    try {
      const res = await onSetupTabs();
      setSetupReport(res?.report || null);
    } catch {
      // handled upstream
    } finally {
      setSetupLoading(false);
    }
  };

  const handleSaveLandlord = async (e) => {
    e.preventDefault();
    setSavingSettings(true);
    try {
      await onSaveSettings(form);
    } catch {
      // handled upstream
    } finally {
      setSavingSettings(false);
    }
  };

  const activeSheetId = extractSheetId(sheetInput || getSheetId());

  return (
    <div className="space-y-5 max-w-2xl">
      <div>
        <h1 className="text-2xl font-extrabold text-slate-900">Settings</h1>
        <p className="text-sm text-slate-500">
          Connect your Google Sheet, initialize tabs, and customize landlord details
        </p>
      </div>

      {/* Account Card */}
      <div className="bg-white rounded-3xl border border-slate-200 p-5 shadow-sm space-y-4">
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            {isDemo ? (
              <div className="w-12 h-12 rounded-2xl bg-amber-100 text-amber-800 flex items-center justify-center shrink-0">
                <Sparkles className="w-6 h-6" />
              </div>
            ) : user?.picture ? (
              <img
                src={user.picture}
                alt={user.name || 'User'}
                className="w-12 h-12 rounded-full border border-slate-200 shrink-0"
              />
            ) : (
              <div className="w-12 h-12 rounded-2xl bg-brand-100 text-brand-800 flex items-center justify-center shrink-0">
                <UserCircle2 className="w-7 h-7" />
              </div>
            )}
            <div className="min-w-0">
              <p className="font-extrabold text-slate-900 truncate">
                {isDemo ? 'Demo Mode (Sample Data)' : user?.name || 'Google Account Connected'}
              </p>
              <p className="text-sm text-slate-500 truncate">
                {isDemo
                  ? 'Changes are temporary — sign in to save to Google Sheets'
                  : user?.email || 'Access token stored in this session only'}
              </p>
            </div>
          </div>
        </div>

        <div className="grid grid-cols-2 gap-2.5">
          {isDemo ? (
            <button
              type="button"
              onClick={onExitDemo}
              className="col-span-2 min-h-[48px] px-4 rounded-xl bg-brand-700 hover:bg-brand-800 text-white font-bold text-sm transition"
            >
              Exit Demo &amp; Sign in with Google
            </button>
          ) : (
            <>
              <button
                type="button"
                onClick={onReconnect}
                className="min-h-[48px] px-4 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-800 font-bold text-sm flex items-center justify-center gap-2 transition"
              >
                <RefreshCw className="w-4 h-4" />
                Reconnect
              </button>
              <button
                type="button"
                onClick={onSignOut}
                className="min-h-[48px] px-4 rounded-xl bg-rose-50 hover:bg-rose-100 text-rose-700 font-bold text-sm flex items-center justify-center gap-2 transition"
              >
                <LogOut className="w-4 h-4" />
                Sign Out
              </button>
            </>
          )}
        </div>
      </div>

      {/* Google Sheet Connection & Auto-Setup */}
      {!isDemo && (
        <div className="bg-white rounded-3xl border border-slate-200 p-5 shadow-sm space-y-4">
          <div className="flex items-center gap-2.5">
            <Sheet className="w-6 h-6 text-emerald-700" />
            <div>
              <h2 className="text-lg font-extrabold text-slate-900">
                Google Sheet Connection
              </h2>
              {sheetTitle && (
                <p className="text-xs font-semibold text-emerald-700">
                  Connected: {sheetTitle}
                </p>
              )}
            </div>
          </div>

          <div className="space-y-2">
            <label className="text-sm font-semibold text-slate-700">
              Google Sheet URL or Sheet ID
            </label>
            <input
              type="text"
              placeholder="Paste full Google Sheet URL or ID..."
              value={sheetInput}
              onChange={(e) => setSheetInput(e.target.value)}
              className="w-full min-h-[48px] px-3.5 rounded-xl border border-slate-300 font-medium text-sm focus:border-brand-600 focus:ring-2 focus:ring-brand-100 outline-none"
            />
            <div className="flex gap-2">
              <button
                type="button"
                onClick={handleSaveSheetId}
                className="flex-1 min-h-[46px] px-4 rounded-xl bg-slate-900 hover:bg-slate-800 text-white font-bold text-sm transition"
              >
                Save Sheet ID
              </button>
              {activeSheetId && (
                <a
                  href={`https://docs.google.com/spreadsheets/d/${activeSheetId}/edit`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="min-h-[46px] px-4 rounded-xl bg-white border border-slate-300 hover:bg-slate-50 text-slate-800 font-bold text-sm flex items-center gap-1.5 transition"
                >
                  Open Sheet <ExternalLink className="w-4 h-4" />
                </a>
              )}
            </div>
          </div>

          <div className="border-t border-slate-100 pt-4 space-y-3">
            <div className="flex items-start justify-between gap-2">
              <div>
                <h3 className="font-bold text-slate-900">Initialize Sheet Tabs</h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  Automatically creates missing tabs and writes header rows on first run.
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={handleSetupTabs}
              disabled={setupLoading || !activeSheetId}
              className="w-full min-h-[52px] px-4 rounded-2xl bg-brand-700 hover:bg-brand-800 text-white font-bold text-base flex items-center justify-center gap-2 shadow-sm transition disabled:opacity-50"
            >
              <Database className={`w-5 h-5 ${setupLoading ? 'animate-pulse' : ''}`} />
              {setupLoading ? 'Setting Up Tabs...' : 'Setup Sheet Tabs'}
            </button>

            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 pt-1">
              {TAB_NAMES.map((tab) => {
                const isMissing = missingTabs.includes(tab);
                const info = setupReport?.[tab];
                return (
                  <div
                    key={tab}
                    className={`rounded-xl px-3 py-2 border text-xs font-bold flex items-center gap-1.5 ${
                      isMissing && !info
                        ? 'bg-amber-50 border-amber-300 text-amber-900'
                        : 'bg-emerald-50 border-emerald-200 text-emerald-900'
                    }`}
                  >
                    <CheckCircle2 className="w-4 h-4 shrink-0" />
                    <span className="truncate">{tab}</span>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* Landlord Details & Defaults */}
      <form
        onSubmit={handleSaveLandlord}
        className="bg-white rounded-3xl border border-slate-200 p-5 shadow-sm space-y-4"
      >
        <div>
          <h2 className="text-lg font-extrabold text-slate-900">
            Landlord &amp; Default Settings
          </h2>
          <p className="text-xs text-slate-500">
            Printed automatically on your PDF Rent Bills, WhatsApp messages, and Rental Agreements.
          </p>
        </div>

        <div className="space-y-1.5">
          <label className="text-sm font-semibold text-slate-700">
            Landlord / Owner Name
          </label>
          <input
            type="text"
            placeholder="e.g. Prakash Narayan Sharma"
            value={form.landlord_name}
            onChange={(e) => setForm({ ...form, landlord_name: e.target.value })}
            className="w-full min-h-[48px] px-3.5 rounded-xl border border-slate-300 font-semibold outline-none focus:border-brand-600"
          />
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div className="space-y-1.5">
            <label className="text-sm font-semibold text-slate-700">
              Landlord Phone
            </label>
            <input
              type="tel"
              placeholder="e.g. 9851001122"
              value={form.landlord_phone}
              onChange={(e) => setForm({ ...form, landlord_phone: e.target.value })}
              className="w-full min-h-[48px] px-3.5 rounded-xl border border-slate-300 font-semibold outline-none focus:border-brand-600"
            />
          </div>
          <div className="space-y-1.5">
            <label className="text-sm font-semibold text-slate-700">
              Default Electricity Rate (Rs./unit)
            </label>
            <input
              type="number"
              inputMode="decimal"
              step="any"
              placeholder="15"
              value={form.default_elec_rate}
              onChange={(e) => setForm({ ...form, default_elec_rate: e.target.value })}
              className="w-full min-h-[48px] px-3.5 rounded-xl border border-slate-300 font-bold tabular-nums outline-none focus:border-brand-600"
            />
          </div>
        </div>

        <div className="space-y-1.5">
          <label className="text-sm font-semibold text-slate-700">
            Landlord Address
          </label>
          <input
            type="text"
            placeholder="e.g. New Baneshwor-10, Kathmandu"
            value={form.landlord_address}
            onChange={(e) => setForm({ ...form, landlord_address: e.target.value })}
            className="w-full min-h-[48px] px-3.5 rounded-xl border border-slate-300 font-medium outline-none focus:border-brand-600"
          />
        </div>

        <div className="space-y-1.5">
          <label className="text-sm font-semibold text-slate-700">
            Default Rental Agreement Clauses
          </label>
          <textarea
            rows={7}
            value={form.default_contract_clauses}
            onChange={(e) =>
              setForm({ ...form, default_contract_clauses: e.target.value })
            }
            className="w-full p-3.5 rounded-xl border border-slate-300 text-sm leading-relaxed outline-none focus:border-brand-600"
          />
          <p className="text-xs text-slate-500">
            Each new line appears as a separate clause in your generated PDF agreements.
          </p>
        </div>

        <button
          type="submit"
          disabled={savingSettings}
          className="w-full min-h-[52px] rounded-2xl bg-brand-700 hover:bg-brand-800 text-white font-bold text-base flex items-center justify-center gap-2 transition disabled:opacity-60"
        >
          <Save className="w-5 h-5" />
          {savingSettings ? 'Saving Settings...' : 'Save Settings'}
        </button>
      </form>
    </div>
  );
}

import React, { useState } from 'react';
import {
  Building2,
  ShieldCheck,
  FileText,
  MessageCircle,
  Calendar,
  Sparkles,
  AlertTriangle,
} from 'lucide-react';
import { getClientId, getSheetId } from '../services/googleSheets';

export default function SignInScreen({ onSignIn, onEnterDemo, authError, loading }) {
  const [localError, setLocalError] = useState('');
  const clientId = getClientId();
  const sheetId = getSheetId();

  const handleClick = async () => {
    setLocalError('');
    try {
      await onSignIn();
    } catch (err) {
      setLocalError(err?.message || 'Could not sign in with Google.');
    }
  };

  const errorToShow = localError || authError;

  return (
    <div className="min-h-screen bg-gradient-to-b from-emerald-50 via-slate-50 to-white flex flex-col justify-center items-center p-4 sm:p-6">
      <div className="w-full max-w-md space-y-6">
        {/* Brand Header */}
        <div className="text-center space-y-3">
          <div className="w-20 h-20 mx-auto rounded-3xl bg-gradient-to-br from-brand-600 to-brand-800 shadow-xl shadow-brand-800/25 flex items-center justify-center text-white">
            <Building2 className="w-10 h-10" strokeWidth={2.2} />
          </div>
          <div>
            <h1 className="text-3xl font-extrabold text-slate-900 tracking-tight">
              GharBhada
            </h1>
            <p className="text-base font-medium text-slate-600 mt-1">
              Simple Rent Manager for Nepali Homes &amp; Shops
            </p>
          </div>
        </div>

        {/* Main Card */}
        <div className="bg-white rounded-3xl shadow-xl shadow-slate-200/70 border border-slate-200/80 p-6 space-y-5">
          <div className="grid grid-cols-2 gap-3 text-left">
            <div className="rounded-2xl bg-slate-50 p-3.5 border border-slate-100">
              <Calendar className="w-5 h-5 text-brand-700 mb-1.5" />
              <p className="text-sm font-bold text-slate-900">BS / AD Dates</p>
              <p className="text-xs text-slate-500 mt-0.5">Bikram Sambat billing</p>
            </div>
            <div className="rounded-2xl bg-slate-50 p-3.5 border border-slate-100">
              <FileText className="w-5 h-5 text-brand-700 mb-1.5" />
              <p className="text-sm font-bold text-slate-900">PDF &amp; Contracts</p>
              <p className="text-xs text-slate-500 mt-0.5">Bills &amp; agreements</p>
            </div>
            <div className="rounded-2xl bg-slate-50 p-3.5 border border-slate-100">
              <MessageCircle className="w-5 h-5 text-brand-700 mb-1.5" />
              <p className="text-sm font-bold text-slate-900">WhatsApp Ready</p>
              <p className="text-xs text-slate-500 mt-0.5">One-tap bill sharing</p>
            </div>
            <div className="rounded-2xl bg-slate-50 p-3.5 border border-slate-100">
              <ShieldCheck className="w-5 h-5 text-brand-700 mb-1.5" />
              <p className="text-sm font-bold text-slate-900">Your Own Sheet</p>
              <p className="text-xs text-slate-500 mt-0.5">100% private data</p>
            </div>
          </div>

          {!clientId && (
            <div className="flex items-start gap-2.5 bg-amber-50 border border-amber-200 text-amber-900 rounded-2xl p-3.5 text-sm">
              <AlertTriangle className="w-5 h-5 shrink-0 mt-0.5 text-amber-600" />
              <p>
                <strong>Setup needed:</strong> Add{' '}
                <code className="bg-amber-100 px-1 rounded text-xs font-bold">
                  VITE_GOOGLE_CLIENT_ID
                </code>{' '}
                in your <code className="bg-amber-100 px-1 rounded text-xs font-bold">.env</code>{' '}
                or Netlify settings to enable Google Sign-In. See{' '}
                <span className="font-semibold">SETUP.md</span>.
              </p>
            </div>
          )}

          {errorToShow && (
            <div className="bg-rose-50 border border-rose-200 text-rose-800 rounded-2xl px-4 py-3 text-sm font-medium leading-snug">
              {errorToShow}
            </div>
          )}

          <button
            type="button"
            onClick={handleClick}
            disabled={loading}
            className="w-full min-h-[56px] px-5 rounded-2xl bg-brand-700 hover:bg-brand-800 active:scale-[0.99] text-white font-bold text-lg shadow-lg shadow-brand-700/25 flex items-center justify-center gap-3 transition disabled:opacity-60"
          >
            <svg className="w-6 h-6 bg-white rounded-full p-0.5" viewBox="0 0 24 24">
              <path
                fill="#4285F4"
                d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
              />
              <path
                fill="#34A853"
                d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
              />
              <path
                fill="#FBBC05"
                d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z"
              />
              <path
                fill="#EA4335"
                d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"
              />
            </svg>
            {loading ? 'Signing in...' : 'Sign in with Google'}
          </button>

          <button
            type="button"
            onClick={onEnterDemo}
            className="w-full min-h-[48px] px-4 rounded-2xl bg-slate-100 hover:bg-slate-200/80 text-slate-800 font-semibold text-sm flex items-center justify-center gap-2 transition"
          >
            <Sparkles className="w-4 h-4 text-brand-700" />
            Try Demo Mode (Sample Data)
          </button>

          <p className="text-center text-xs text-slate-500 leading-relaxed">
            {sheetId
              ? 'Connected to your configured Google Sheet. Data goes directly from your phone to Google Sheets — no middle server.'
              : 'After signing in, paste your Google Sheet ID once inside Settings.'}
          </p>
        </div>
      </div>
    </div>
  );
}

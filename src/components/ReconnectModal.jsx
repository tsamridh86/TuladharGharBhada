import React, { useState } from 'react';
import { RefreshCw, ShieldAlert, X } from 'lucide-react';

/**
 * Shown on top of ALL forms (without unmounting or losing state!) whenever
 * Google Sheets returns HTTP 401 (expired OAuth access token).
 */
export default function ReconnectModal({ open, userEmail, onReconnect, onDismiss }) {
  const [loading, setLoading] = useState(false);
  const [errMsg, setErrMsg] = useState('');

  if (!open) return null;

  const handleReconnect = async () => {
    setLoading(true);
    setErrMsg('');
    try {
      await onReconnect();
    } catch (err) {
      setErrMsg(err?.message || 'Could not reconnect. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-[90] flex items-center justify-center bg-slate-900/70 backdrop-blur-sm p-4 animate-fade-in"
      role="alertdialog"
      aria-modal="true"
    >
      <div className="w-full max-w-sm bg-white rounded-3xl shadow-2xl p-6 space-y-5 animate-slide-up">
        <div className="flex items-start justify-between gap-2">
          <div className="w-12 h-12 rounded-2xl bg-amber-100 text-amber-700 flex items-center justify-center shrink-0">
            <ShieldAlert className="w-7 h-7" />
          </div>
          <button
            type="button"
            onClick={onDismiss}
            aria-label="Close"
            className="p-2 rounded-full text-slate-400 hover:bg-slate-100 hover:text-slate-700"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="space-y-1.5">
          <h3 className="text-xl font-bold text-slate-900">Session Expired</h3>
          <p className="text-base text-slate-600 leading-relaxed">
            Your Google sign-in timed out for security.{' '}
            <strong className="text-slate-900">Your form entries are safe!</strong> Tap
            below to reconnect and save right where you left off.
          </p>
          {userEmail && (
            <p className="text-sm font-semibold text-brand-700 pt-1">
              Account: {userEmail}
            </p>
          )}
        </div>

        {errMsg && (
          <p className="text-sm font-medium text-rose-700 bg-rose-50 border border-rose-200 rounded-xl px-3.5 py-2.5">
            {errMsg}
          </p>
        )}

        <button
          type="button"
          onClick={handleReconnect}
          disabled={loading}
          className="w-full min-h-[54px] rounded-2xl bg-brand-700 hover:bg-brand-800 active:scale-[0.99] text-white font-bold text-base shadow-lg shadow-brand-700/20 flex items-center justify-center gap-2.5 transition disabled:opacity-60"
        >
          <RefreshCw className={`w-5 h-5 ${loading ? 'animate-spin' : ''}`} />
          {loading ? 'Reconnecting...' : 'One-Tap Reconnect'}
        </button>
      </div>
    </div>
  );
}

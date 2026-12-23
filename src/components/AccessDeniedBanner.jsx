import React from 'react';
import { ShieldX, Copy, RefreshCw, LogOut } from 'lucide-react';

export default function AccessDeniedBanner({
  userEmail,
  onRetry,
  onSignOut,
  onCopyEmail,
  onOpenSettings,
}) {
  return (
    <div className="bg-rose-50 border-2 border-rose-200 rounded-3xl p-5 sm:p-6 space-y-4">
      <div className="flex items-start gap-3.5">
        <div className="w-12 h-12 rounded-2xl bg-rose-100 text-rose-700 flex items-center justify-center shrink-0">
          <ShieldX className="w-7 h-7" />
        </div>
        <div className="space-y-1">
          <h3 className="text-lg font-extrabold text-rose-900">
            Ask admin to share the Google Sheet with your Gmail
          </h3>
          <p className="text-sm sm:text-base text-rose-800 leading-relaxed">
            Google says your account does not have permission to view or edit this rent
            sheet yet. Ask the sheet owner to click <strong>Share</strong> in Google
            Sheets and add your Gmail as an <strong>Editor</strong>.
          </p>
        </div>
      </div>

      {userEmail && (
        <div className="flex items-center justify-between gap-2 bg-white border border-rose-200 rounded-2xl px-4 py-3">
          <div className="min-w-0">
            <p className="text-xs font-semibold text-slate-500 uppercase tracking-wide">
              Signed in as
            </p>
            <p className="text-base font-bold text-slate-900 truncate">{userEmail}</p>
          </div>
          <button
            type="button"
            onClick={() => onCopyEmail(userEmail)}
            className="min-h-[44px] px-3.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-800 font-semibold text-sm flex items-center gap-1.5 shrink-0 transition"
          >
            <Copy className="w-4 h-4" />
            Copy
          </button>
        </div>
      )}

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
        <button
          type="button"
          onClick={onRetry}
          className="min-h-[48px] px-4 rounded-xl bg-brand-700 hover:bg-brand-800 text-white font-bold text-sm flex items-center justify-center gap-2 transition"
        >
          <RefreshCw className="w-4 h-4" />
          Check Again
        </button>
        {onOpenSettings && (
          <button
            type="button"
            onClick={onOpenSettings}
            className="min-h-[48px] px-4 rounded-xl bg-white border border-rose-300 text-rose-900 font-bold text-sm hover:bg-rose-100/50 transition"
          >
            Change Sheet ID
          </button>
        )}
        <button
          type="button"
          onClick={onSignOut}
          className="min-h-[48px] px-4 rounded-xl bg-white border border-slate-300 text-slate-700 font-bold text-sm hover:bg-slate-50 flex items-center justify-center gap-2 transition"
        >
          <LogOut className="w-4 h-4" />
          Switch Account
        </button>
      </div>
    </div>
  );
}

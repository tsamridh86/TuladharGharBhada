import React, { useState, useEffect } from 'react';
import { Archive, AlertTriangle, CheckCircle2 } from 'lucide-react';
import Modal from './Modal';
import DualDateInput from './DualDateInput';
import { formatNPR } from '../utils/format';
import { getTodayDates, formatDualDate } from '../utils/nepaliDate';

/**
 * Confirmation modal to finish an active contract and move the tenant into "Archived Tenants"
 * for read-only historical review.
 */
export default function FinishContractModal({
  open,
  onClose,
  contract,
  property,
  balance = 0,
  onConfirm,
}) {
  const [endDateAd, setEndDateAd] = useState(getTodayDates().ad);
  const [endDateBs, setEndDateBs] = useState(getTodayDates().bs);
  const [closingNote, setClosingNote] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!open) return;
    const t = getTodayDates();
    setEndDateAd(t.ad);
    setEndDateBs(t.bs);
    setClosingNote('');
  }, [open, contract?.contract_id]);

  if (!contract) return null;

  const handleSubmit = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      const noteLine = closingNote.trim();
      const updatedNotes = noteLine
        ? contract.tenant_notes
          ? `${contract.tenant_notes}\n[Moved out ${endDateBs || endDateAd}]: ${noteLine}`
          : `[Moved out ${endDateBs || endDateAd}]: ${noteLine}`
        : contract.tenant_notes || '';

      await onConfirm({
        ...contract,
        end_date_ad: endDateAd,
        end_date_bs: endDateBs,
        tenant_notes: updatedNotes,
        status: 'Ended',
      });
      onClose();
    } catch {
      // Keep modal open on 401/network errors
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Finish Contract & Archive Tenant"
      subtitle={`${contract.tenant_name} • ${property?.name || 'Property'}`}
      footer={
        <div className="grid grid-cols-2 gap-2.5">
          <button
            type="button"
            onClick={onClose}
            className="min-h-[50px] rounded-2xl bg-white border border-slate-300 text-slate-700 font-bold text-sm hover:bg-slate-50 transition"
          >
            Cancel
          </button>
          <button
            type="submit"
            form="finish-contract-form"
            disabled={saving}
            className="min-h-[50px] rounded-2xl bg-rose-700 hover:bg-rose-800 text-white font-bold text-sm flex items-center justify-center gap-2 transition disabled:opacity-60"
          >
            <Archive className="w-4 h-4" />
            {saving ? 'Archiving...' : 'Finish & Archive'}
          </button>
        </div>
      }
    >
      <form id="finish-contract-form" onSubmit={handleSubmit} className="space-y-4">
        {/* Info card */}
        <div className="rounded-2xl bg-slate-50 border border-slate-200 p-4 space-y-1 text-sm">
          <p className="font-extrabold text-slate-900 text-base">
            {contract.tenant_name}
          </p>
          {contract.business_name && (
            <p className="font-semibold text-brand-700">{contract.business_name}</p>
          )}
          <p className="text-slate-600">
            Started: {formatDualDate(contract.start_date_ad, contract.start_date_bs)}
          </p>
          <p className="text-slate-600">
            Security Deposit: <strong>{formatNPR(contract.security_deposit)}</strong>
          </p>
        </div>

        {/* Balance reminder */}
        {balance > 0 ? (
          <div className="flex items-start gap-2.5 bg-rose-50 border border-rose-200 text-rose-900 rounded-2xl p-3.5 text-sm">
            <AlertTriangle className="w-5 h-5 text-rose-600 shrink-0 mt-0.5" />
            <p>
              This property still shows an unpaid balance of{' '}
              <strong>{formatNPR(balance)}</strong>. You can still archive now and keep
              the history intact.
            </p>
          </div>
        ) : balance < 0 ? (
          <div className="flex items-start gap-2.5 bg-blue-50 border border-blue-200 text-blue-900 rounded-2xl p-3.5 text-sm">
            <AlertTriangle className="w-5 h-5 text-blue-600 shrink-0 mt-0.5" />
            <p>
              There is an advance credit of{' '}
              <strong>{formatNPR(Math.abs(balance))}</strong> on this property.
            </p>
          </div>
        ) : (
          <div className="flex items-center gap-2.5 bg-emerald-50 border border-emerald-200 text-emerald-900 rounded-2xl p-3.5 text-sm font-semibold">
            <CheckCircle2 className="w-5 h-5 text-emerald-700 shrink-0" />
            All dues are settled (Rs. 0 balance).
          </div>
        )}

        <p className="text-sm text-slate-600 leading-relaxed">
          Finishing this contract moves <strong>{contract.tenant_name}</strong> to{' '}
          <strong>Archived Tenants</strong> for read-only history and marks{' '}
          <strong>{property?.name || 'the property'}</strong> as{' '}
          <strong>Vacant</strong> for daily operations.
        </p>

        <DualDateInput
          label="Move-Out / Contract End Date"
          required
          valueAd={endDateAd}
          valueBs={endDateBs}
          onChange={({ ad, bs }) => {
            setEndDateAd(ad);
            setEndDateBs(bs);
          }}
        />

        <div className="space-y-1.5">
          <label className="text-sm font-semibold text-slate-700">
            Closing / Handover Note (Optional)
          </label>
          <textarea
            rows={3}
            placeholder="e.g. Keys returned, deposit refunded after electricity deduction."
            value={closingNote}
            onChange={(e) => setClosingNote(e.target.value)}
            className="w-full p-3.5 rounded-xl border border-slate-300 font-medium text-sm focus:border-brand-600 focus:ring-2 focus:ring-brand-100 outline-none"
          />
        </div>
      </form>
    </Modal>
  );
}

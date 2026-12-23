import React, { useState } from 'react';
import {
  Share2,
  MessageCircle,
  Download,
  Plus,
  Ban,
  Zap,
  Calendar,
} from 'lucide-react';
import Modal from './Modal';
import StatusBadge from './StatusBadge';
import ViberIcon from './ViberIcon';
import {
  formatNPR,
  toNumber,
  isVoided,
  buildWhatsAppBillText,
  buildWhatsAppUrl,
  openViberContact,
} from '../utils/format';
import { formatBsMonthWithAd, formatDualDate } from '../utils/nepaliDate';
import { getBillPaymentSummary } from '../utils/ledger';
import {
  generateBillPdf,
  downloadPdfResult,
  sharePdfFile,
} from '../utils/pdfGenerator';

export default function BillDetailModal({
  open,
  onClose,
  bill,
  property,
  contract,
  payments = [],
  settings = {},
  onAddPayment,
  onVoidPayment,
  onToast,
}) {
  const [confirmVoidId, setConfirmVoidId] = useState(null);
  const [voidingId, setVoidingId] = useState(null);

  if (!bill) return null;

  const summary = getBillPaymentSummary(bill, payments);
  const monthLabel = formatBsMonthWithAd(bill.billing_month_bs);
  const dualDate = formatDualDate(bill.bill_date_ad, bill.bill_date_bs);
  const prevU = toNumber(bill.elec_prev_unit);
  const currU = toNumber(bill.elec_curr_unit);
  const units = Math.max(0, currU - prevU);
  const adj = toNumber(bill.adjustments);
  const prevDue = toNumber(bill.previous_due);

  const makePdf = () =>
    generateBillPdf({
      bill,
      property,
      contract,
      payments: summary.payments,
      settings,
      monthLabel,
      dualBillDate: dualDate,
      formatDualDateFn: formatDualDate,
    });

  const buildMessage = () =>
    buildWhatsAppBillText({
      bill,
      property,
      contract,
      paidOnBill: summary.paidOnBill,
      remaining: summary.remaining,
      monthLabel,
      dualBillDate: dualDate,
      settings,
    });

  const contactPhone = contract?.tenant_phone || '';

  const handleSharePdf = async () => {
    const pdf = makePdf();
    const res = await sharePdfFile(pdf, {
      title: `Rent Bill - ${property?.name || 'Property'}`,
      text: buildMessage(),
    });
    if (res.fallbackNeeded) {
      downloadPdfResult(pdf);
      onToast?.('Direct file sharing not available — PDF downloaded instead.', 'info');
    }
  };

  const handleWhatsAppText = () => {
    window.open(buildWhatsAppUrl(contactPhone, buildMessage()), '_blank', 'noopener');
  };

  const handleViber = () => {
    openViberContact(contactPhone, buildMessage(), onToast);
  };

  const handleDownloadPdf = () => {
    downloadPdfResult(makePdf());
    onToast?.('PDF bill downloaded.', 'success');
  };

  const handleConfirmVoid = async (payment) => {
    setVoidingId(payment.payment_id);
    try {
      await onVoidPayment(payment);
      setConfirmVoidId(null);
    } catch {
      // handled upstream
    } finally {
      setVoidingId(null);
    }
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={property?.name || 'Rent Bill'}
      subtitle={`${monthLabel} • ${bill.bill_id}`}
      maxWidth="max-w-xl"
      footer={
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
          <button
            type="button"
            onClick={handleSharePdf}
            className="min-h-[48px] px-2 rounded-xl bg-brand-700 hover:bg-brand-800 text-white font-bold text-xs sm:text-sm flex items-center justify-center gap-1.5 transition"
          >
            <Share2 className="w-4 h-4 shrink-0" />
            Share PDF
          </button>
          <button
            type="button"
            onClick={handleWhatsAppText}
            className="min-h-[48px] px-2 rounded-xl bg-[#16A34A] hover:bg-[#15803D] text-white font-bold text-xs sm:text-sm flex items-center justify-center gap-1.5 transition"
          >
            <MessageCircle className="w-4 h-4 shrink-0" />
            WhatsApp
          </button>
          <button
            type="button"
            onClick={handleViber}
            className="min-h-[48px] px-2 rounded-xl bg-[#7360F2] hover:bg-[#5E4BD8] text-white font-bold text-xs sm:text-sm flex items-center justify-center gap-1.5 transition"
          >
            <ViberIcon className="w-4 h-4 shrink-0" />
            Viber
          </button>
          <button
            type="button"
            onClick={handleDownloadPdf}
            className="min-h-[48px] px-2 rounded-xl bg-white border border-slate-300 hover:bg-slate-50 text-slate-800 font-bold text-xs sm:text-sm flex items-center justify-center gap-1.5 transition"
          >
            <Download className="w-4 h-4 shrink-0" />
            PDF
          </button>
        </div>
      }
    >
      {/* Top Status & Remaining card */}
      <div className="rounded-2xl bg-slate-50 border border-slate-200 p-4 flex items-center justify-between gap-3">
        <div className="space-y-1">
          <StatusBadge status={summary.status} />
          <p className="text-sm font-semibold text-slate-700 pt-1">
            {contract?.tenant_name || 'No linked tenant'}
            {contract?.business_name ? ` • ${contract.business_name}` : ''}
          </p>
          <p className="text-xs text-slate-500 flex items-center gap-1">
            <Calendar className="w-3.5 h-3.5" />
            {dualDate}
          </p>
        </div>
        <div className="text-right">
          <p className="text-xs font-semibold text-slate-500 uppercase">
            {summary.remaining < 0 ? 'Advance Credit' : 'Balance Due'}
          </p>
          <p
            className={`text-2xl sm:text-3xl font-extrabold tabular-nums ${
              summary.remaining < 0
                ? 'text-blue-700'
                : summary.remaining === 0
                ? 'text-emerald-700'
                : 'text-rose-700'
            }`}
          >
            {formatNPR(Math.abs(summary.remaining))}
          </p>
        </div>
      </div>

      {/* Itemized breakdown */}
      <div className="rounded-2xl border border-slate-200 divide-y divide-slate-100 overflow-hidden">
        <div className="bg-slate-100/80 px-4 py-2 text-xs font-bold text-slate-600 uppercase tracking-wide">
          Bill Breakdown
        </div>
        <div className="px-4 py-3 flex justify-between text-sm">
          <span className="text-slate-700 font-medium">Base Rent</span>
          <span className="font-bold tabular-nums">{formatNPR(bill.base_rent)}</span>
        </div>
        {(toNumber(bill.elec_total) > 0 || units > 0) && (
          <div className="px-4 py-3 flex justify-between items-center text-sm gap-2">
            <div>
              <span className="text-slate-700 font-medium flex items-center gap-1">
                <Zap className="w-4 h-4 text-amber-500" />
                Electricity
              </span>
              <span className="text-xs text-slate-500">
                {prevU} → {currU} ({units} units × Rs. {bill.elec_rate})
              </span>
            </div>
            <span className="font-bold tabular-nums">{formatNPR(bill.elec_total)}</span>
          </div>
        )}
        {toNumber(bill.water_fee) > 0 && (
          <div className="px-4 py-3 flex justify-between text-sm">
            <span className="text-slate-700 font-medium">Water Fee</span>
            <span className="font-bold tabular-nums">{formatNPR(bill.water_fee)}</span>
          </div>
        )}
        {toNumber(bill.waste_fee) > 0 && (
          <div className="px-4 py-3 flex justify-between text-sm">
            <span className="text-slate-700 font-medium">Waste Fee</span>
            <span className="font-bold tabular-nums">{formatNPR(bill.waste_fee)}</span>
          </div>
        )}
        {toNumber(bill.other_charges) > 0 && (
          <div className="px-4 py-3 flex justify-between text-sm">
            <span className="text-slate-700 font-medium">Other Charges</span>
            <span className="font-bold tabular-nums">{formatNPR(bill.other_charges)}</span>
          </div>
        )}
        {adj !== 0 && (
          <div className="px-4 py-3 flex justify-between text-sm gap-2">
            <div>
              <span className="text-slate-700 font-medium">
                {adj < 0 ? 'Deduction / Adjustment' : 'Extra Adjustment'}
              </span>
              {bill.adjustment_note && (
                <p className="text-xs text-slate-500">{bill.adjustment_note}</p>
              )}
            </div>
            <span
              className={`font-bold tabular-nums ${
                adj < 0 ? 'text-emerald-700' : 'text-rose-700'
              }`}
            >
              {formatNPR(adj, { showPlus: true })}
            </span>
          </div>
        )}
        {prevDue !== 0 && (
          <div className="px-4 py-3 flex justify-between text-sm">
            <span className="text-slate-700 font-medium">
              {prevDue < 0 ? 'Advance Credit Applied' : 'Previous Unpaid Due'}
            </span>
            <span
              className={`font-bold tabular-nums ${
                prevDue < 0 ? 'text-blue-700' : 'text-rose-700'
              }`}
            >
              {formatNPR(prevDue)}
            </span>
          </div>
        )}
        <div className="px-4 py-3.5 bg-slate-50 flex justify-between text-base font-extrabold">
          <span>Total Bill</span>
          <span className="tabular-nums">{formatNPR(summary.totalDue)}</span>
        </div>
        <div className="px-4 py-3 flex justify-between text-sm text-emerald-800 bg-emerald-50/50">
          <span className="font-semibold">Total Paid (Active Payments)</span>
          <span className="font-extrabold tabular-nums">
            -{formatNPR(summary.paidOnBill)}
          </span>
        </div>
      </div>

      {/* Payments list with Void option */}
      <div className="space-y-2.5">
        <div className="flex items-center justify-between">
          <h3 className="text-sm font-bold text-slate-900 uppercase tracking-wide">
            Payments ({summary.payments.length})
          </h3>
          <button
            type="button"
            onClick={() => onAddPayment(bill)}
            className="min-h-[40px] px-3.5 rounded-xl bg-brand-50 hover:bg-brand-100 text-brand-800 font-bold text-sm flex items-center gap-1.5 transition"
          >
            <Plus className="w-4 h-4" />
            Add Payment
          </button>
        </div>

        {summary.payments.length === 0 ? (
          <p className="text-sm text-slate-500 bg-slate-50 border border-dashed border-slate-300 rounded-2xl p-4 text-center">
            No payments recorded for this bill yet.
          </p>
        ) : (
          <div className="space-y-2">
            {summary.payments.map((p) => {
              const voided = isVoided(p);
              const confirming = confirmVoidId === p.payment_id;
              return (
                <div
                  key={p.payment_id}
                  className={`rounded-2xl border p-3.5 ${
                    voided
                      ? 'bg-slate-50 border-slate-200 opacity-70'
                      : 'bg-white border-slate-200'
                  }`}
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span
                          className={`text-lg font-extrabold tabular-nums ${
                            voided ? 'line-through text-slate-500' : 'text-emerald-800'
                          }`}
                        >
                          {formatNPR(p.amount_paid)}
                        </span>
                        <span className="px-2 py-0.5 text-xs font-bold rounded-full bg-slate-100 text-slate-700">
                          {p.payment_mode}
                        </span>
                        {voided && <StatusBadge status="Voided" size="sm" />}
                      </div>
                      <p className="text-xs text-slate-500 mt-1">
                        {formatDualDate(p.payment_date_ad, p.payment_date_bs)}
                        {p.notes ? ` • ${p.notes}` : ''}
                      </p>
                    </div>

                    {!voided && !confirming && (
                      <button
                        type="button"
                        onClick={() => setConfirmVoidId(p.payment_id)}
                        className="min-h-[40px] px-3 rounded-xl text-rose-700 hover:bg-rose-50 font-semibold text-xs flex items-center gap-1 shrink-0 transition"
                      >
                        <Ban className="w-3.5 h-3.5" />
                        Void
                      </button>
                    )}
                  </div>

                  {confirming && (
                    <div className="mt-3 pt-3 border-t border-rose-100 flex items-center justify-between gap-2 bg-rose-50 -mx-3.5 -mb-3.5 px-3.5 py-2.5 rounded-b-2xl">
                      <span className="text-xs font-bold text-rose-900">
                        Void this payment? (Kept in history)
                      </span>
                      <div className="flex gap-2">
                        <button
                          type="button"
                          onClick={() => setConfirmVoidId(null)}
                          className="min-h-[36px] px-3 rounded-lg bg-white border border-slate-300 text-xs font-bold text-slate-700"
                        >
                          Cancel
                        </button>
                        <button
                          type="button"
                          disabled={voidingId === p.payment_id}
                          onClick={() => handleConfirmVoid(p)}
                          className="min-h-[36px] px-3 rounded-lg bg-rose-700 text-white text-xs font-bold disabled:opacity-60"
                        >
                          {voidingId === p.payment_id ? 'Voiding...' : 'Yes, Void'}
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>
    </Modal>
  );
}

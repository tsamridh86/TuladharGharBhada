import React, { useState, useEffect, useMemo } from 'react';
import {
  Banknote,
  Building,
  QrCode,
  Smartphone,
  Wallet,
  Check,
} from 'lucide-react';
import Modal from './Modal';
import DualDateInput from './DualDateInput';
import { formatNPR, toNumber, generateId } from '../utils/format';
import { getTodayDates, formatBsMonthShort } from '../utils/nepaliDate';
import {
  sortBillsChronologically,
  getBillPaymentSummary,
  getActiveContract,
  computePropertyRunningBalance,
} from '../utils/ledger';

const PAYMENT_MODES = [
  { id: 'Cash', label: 'Cash', icon: Banknote },
  { id: 'Fonepay QR', label: 'Fonepay QR', icon: QrCode },
  { id: 'eSewa', label: 'eSewa', icon: Smartphone },
  { id: 'Khalti', label: 'Khalti', icon: Wallet },
  { id: 'Bank Transfer', label: 'Bank Transfer', icon: Building },
];

export default function RecordPaymentModal({
  open,
  onClose,
  initialPropertyId = '',
  initialBillId = '',
  properties = [],
  contracts = [],
  bills = [],
  payments = [],
  onSavePayment,
  onToast,
}) {
  const activeProperties = useMemo(
    () =>
      properties.filter(
        (p) => String(p.status || 'Active').toLowerCase() !== 'archived'
      ),
    [properties]
  );

  const [propertyId, setPropertyId] = useState('');
  const [billId, setBillId] = useState('');
  const [amountPaid, setAmountPaid] = useState('');
  const [paymentDateAd, setPaymentDateAd] = useState(getTodayDates().ad);
  const [paymentDateBs, setPaymentDateBs] = useState(getTodayDates().bs);
  const [paymentMode, setPaymentMode] = useState('Cash');
  const [notes, setNotes] = useState('');
  const [saving, setSaving] = useState(false);

  const propBills = useMemo(() => {
    if (!propertyId) return [];
    return sortBillsChronologically(
      bills.filter((b) => b.property_id === propertyId)
    ).reverse();
  }, [bills, propertyId]);

  const selectedBill = useMemo(
    () => bills.find((b) => b.bill_id === billId) || null,
    [bills, billId]
  );

  const selectedBillSummary = useMemo(
    () => (selectedBill ? getBillPaymentSummary(selectedBill, payments) : null),
    [selectedBill, payments]
  );

  const overallBalance = useMemo(
    () =>
      propertyId
        ? computePropertyRunningBalance(propertyId, bills, payments)
        : 0,
    [propertyId, bills, payments]
  );

  const selectedContract = useMemo(
    () => (propertyId ? getActiveContract(contracts, propertyId) : null),
    [contracts, propertyId]
  );

  useEffect(() => {
    if (!open) return;
    const t = getTodayDates();
    const defaultProp =
      initialPropertyId ||
      (initialBillId
        ? bills.find((b) => b.bill_id === initialBillId)?.property_id
        : '') ||
      activeProperties[0]?.property_id ||
      '';
    setPropertyId(defaultProp);
    setPaymentDateAd(t.ad);
    setPaymentDateBs(t.bs);
    setPaymentMode('Cash');
    setNotes('');

    if (initialBillId) {
      setBillId(initialBillId);
      const b = bills.find((x) => x.bill_id === initialBillId);
      if (b) {
        const s = getBillPaymentSummary(b, payments);
        setAmountPaid(s.remaining > 0 ? String(s.remaining) : '');
      }
    } else if (defaultProp) {
      // Pick latest unpaid bill, or latest bill if all paid
      const pBills = sortBillsChronologically(
        bills.filter((b) => b.property_id === defaultProp)
      );
      const unpaid = [...pBills].reverse().find((b) => {
        const s = getBillPaymentSummary(b, payments);
        return s.remaining > 0;
      });
      const chosen = unpaid || pBills[pBills.length - 1] || null;
      setBillId(chosen?.bill_id || '');
      if (chosen) {
        const s = getBillPaymentSummary(chosen, payments);
        setAmountPaid(s.remaining > 0 ? String(s.remaining) : '');
      } else {
        const prop = properties.find((p) => p.property_id === defaultProp);
        const cont = getActiveContract(contracts, defaultProp);
        setAmountPaid(String(cont?.monthly_rent || prop?.default_rent || ''));
      }
    }
  }, [open, initialPropertyId, initialBillId]);

  const handlePropertyChange = (newPropId) => {
    setPropertyId(newPropId);
    const pBills = sortBillsChronologically(
      bills.filter((b) => b.property_id === newPropId)
    );
    const unpaid = [...pBills].reverse().find((b) => {
      const s = getBillPaymentSummary(b, payments);
      return s.remaining > 0;
    });
    const chosen = unpaid || pBills[pBills.length - 1] || null;
    setBillId(chosen?.bill_id || '');
    if (chosen) {
      const s = getBillPaymentSummary(chosen, payments);
      setAmountPaid(s.remaining > 0 ? String(s.remaining) : '');
    } else {
      const prop = properties.find((p) => p.property_id === newPropId);
      const cont = getActiveContract(contracts, newPropId);
      setAmountPaid(String(cont?.monthly_rent || prop?.default_rent || ''));
    }
  };

  const handleBillChange = (newBillId) => {
    setBillId(newBillId);
    if (!newBillId) return;
    const b = bills.find((x) => x.bill_id === newBillId);
    if (b) {
      const s = getBillPaymentSummary(b, payments);
      setAmountPaid(s.remaining > 0 ? String(s.remaining) : '');
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    const amt = toNumber(amountPaid);
    if (!propertyId) {
      onToast?.('Please select a property.', 'error');
      return;
    }
    if (amt <= 0) {
      onToast?.('Please enter a payment amount greater than Rs. 0.', 'error');
      return;
    }

    const newPayment = {
      payment_id: generateId('PAY'),
      bill_id: billId || '',
      property_id: propertyId,
      payment_date_ad: paymentDateAd,
      payment_date_bs: paymentDateBs,
      amount_paid: String(amt),
      payment_mode: paymentMode,
      notes: notes.trim(),
      voided: 'FALSE',
    };

    setSaving(true);
    try {
      await onSavePayment(newPayment);
      onClose();
    } catch {
      // Keep modal open so parents don't lose input on 401/network error!
    } finally {
      setSaving(false);
    }
  };

  const suggestedDue = selectedBillSummary
    ? selectedBillSummary.remaining
    : overallBalance;

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Record Payment"
      subtitle="Supports partial, late, and advance payments"
      footer={
        <button
          type="submit"
          form="record-payment-form"
          disabled={saving || !propertyId}
          className="w-full min-h-[54px] rounded-2xl bg-brand-700 hover:bg-brand-800 active:scale-[0.99] text-white font-bold text-base shadow-lg shadow-brand-700/20 flex items-center justify-center gap-2 transition disabled:opacity-50"
        >
          <Check className="w-5 h-5" />
          {saving ? 'Saving Payment...' : `Save Payment${toNumber(amountPaid) > 0 ? ` • ${formatNPR(amountPaid)}` : ''}`}
        </button>
      }
    >
      <form id="record-payment-form" onSubmit={handleSubmit} className="space-y-4">
        {/* Property */}
        <div className="space-y-1.5">
          <label className="text-sm font-semibold text-slate-700">Property / Unit</label>
          <select
            value={propertyId}
            onChange={(e) => handlePropertyChange(e.target.value)}
            required
            className="w-full min-h-[50px] px-3.5 rounded-xl border border-slate-300 bg-white font-bold text-slate-900 focus:border-brand-600 focus:ring-2 focus:ring-brand-100 outline-none"
          >
            {properties.map((p) => {
              const c = getActiveContract(contracts, p.property_id);
              return (
                <option key={p.property_id} value={p.property_id}>
                  {p.name} {c ? `— ${c.tenant_name}` : ''}
                </option>
              );
            })}
          </select>
        </div>

        {/* Apply to Bill */}
        <div className="space-y-1.5">
          <label className="text-sm font-semibold text-slate-700">
            Apply to Bill
          </label>
          <select
            value={billId}
            onChange={(e) => handleBillChange(e.target.value)}
            className="w-full min-h-[48px] px-3.5 rounded-xl border border-slate-300 bg-white font-semibold text-slate-900 focus:border-brand-600 focus:ring-2 focus:ring-brand-100 outline-none"
          >
            <option value="">Advance / General Payment (No specific bill)</option>
            {propBills.map((b) => {
              const s = getBillPaymentSummary(b, payments);
              return (
                <option key={b.bill_id} value={b.bill_id}>
                  {formatBsMonthShort(b.billing_month_bs)} ({b.bill_id}) —{' '}
                  {s.remaining > 0
                    ? `Due ${formatNPR(s.remaining)}`
                    : s.remaining < 0
                    ? `Advance ${formatNPR(Math.abs(s.remaining))}`
                    : 'Paid'}
                </option>
              );
            })}
          </select>
        </div>

        {/* Balance indicator + quick fill chips */}
        {selectedBillSummary ? (
          <div className="rounded-2xl bg-slate-50 border border-slate-200 px-4 py-3 flex items-center justify-between gap-3">
            <div>
              <p className="text-xs font-semibold text-slate-500 uppercase">
                Bill Remaining
              </p>
              <p
                className={`text-xl font-extrabold tabular-nums ${
                  selectedBillSummary.remaining > 0
                    ? 'text-rose-700'
                    : selectedBillSummary.remaining < 0
                    ? 'text-blue-700'
                    : 'text-emerald-700'
                }`}
              >
                {selectedBillSummary.remaining < 0
                  ? `Advance ${formatNPR(Math.abs(selectedBillSummary.remaining))}`
                  : formatNPR(selectedBillSummary.remaining)}
              </p>
              <p className="text-xs text-slate-500">
                Total {formatNPR(selectedBillSummary.totalDue)} • Already paid{' '}
                {formatNPR(selectedBillSummary.paidOnBill)}
              </p>
            </div>
            {selectedBillSummary.remaining > 0 && (
              <button
                type="button"
                onClick={() => setAmountPaid(String(selectedBillSummary.remaining))}
                className="min-h-[44px] px-3.5 rounded-xl bg-brand-100 hover:bg-brand-200 text-brand-900 font-bold text-sm shrink-0 transition"
              >
                Full Due
              </button>
            )}
          </div>
        ) : (
          <div className="rounded-2xl bg-blue-50 border border-blue-200 px-4 py-3 text-sm text-blue-900">
            This payment will be counted as an <strong>advance credit</strong> on{' '}
            {selectedContract?.tenant_name || 'this property'}&apos;s next bill.
          </div>
        )}

        {/* Amount input */}
        <div className="space-y-2">
          <label className="text-sm font-semibold text-slate-700">
            Amount Received (Rs.) <span className="text-rose-600">*</span>
          </label>
          <input
            type="number"
            inputMode="decimal"
            step="any"
            min="1"
            required
            placeholder="e.g. 20000"
            value={amountPaid}
            onChange={(e) => setAmountPaid(e.target.value)}
            className="w-full min-h-[56px] px-4 rounded-2xl border-2 border-brand-600 bg-white font-extrabold text-2xl text-slate-900 tabular-nums focus:ring-4 focus:ring-brand-100 outline-none"
          />
          <div className="flex flex-wrap gap-2">
            {suggestedDue > 0 && (
              <button
                type="button"
                onClick={() => setAmountPaid(String(suggestedDue))}
                className="px-3 py-1.5 rounded-full bg-slate-100 hover:bg-slate-200 text-xs font-bold text-slate-700"
              >
                Full: {formatNPR(suggestedDue)}
              </button>
            )}
            {toNumber(selectedContract?.monthly_rent) > 0 && (
              <button
                type="button"
                onClick={() => setAmountPaid(String(selectedContract.monthly_rent))}
                className="px-3 py-1.5 rounded-full bg-slate-100 hover:bg-slate-200 text-xs font-bold text-slate-700"
              >
                Rent: {formatNPR(selectedContract.monthly_rent)}
              </button>
            )}
          </div>
        </div>

        {/* Date */}
        <DualDateInput
          label="Payment Date"
          valueAd={paymentDateAd}
          valueBs={paymentDateBs}
          onChange={({ ad, bs }) => {
            setPaymentDateAd(ad);
            setPaymentDateBs(bs);
          }}
        />

        {/* Payment Mode big buttons */}
        <div className="space-y-2">
          <label className="text-sm font-semibold text-slate-700">Payment Mode</label>
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
            {PAYMENT_MODES.map((m) => {
              const Icon = m.icon;
              const active = paymentMode === m.id;
              return (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => setPaymentMode(m.id)}
                  className={`min-h-[50px] px-3 rounded-xl border-2 font-bold text-sm flex items-center justify-center gap-2 transition ${
                    active
                      ? 'border-brand-700 bg-brand-50 text-brand-900 shadow-sm'
                      : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                  }`}
                >
                  <Icon className="w-4 h-4 shrink-0" />
                  <span className="truncate">{m.label}</span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Notes */}
        <div className="space-y-1.5">
          <label className="text-sm font-semibold text-slate-700">Note (Optional)</label>
          <input
            type="text"
            placeholder="e.g. Received via Nabil QR, ref #1234"
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            className="w-full min-h-[48px] px-3.5 rounded-xl border border-slate-300 bg-white font-medium text-slate-900 focus:border-brand-600 focus:ring-2 focus:ring-brand-100 outline-none"
          />
        </div>
      </form>
    </Modal>
  );
}

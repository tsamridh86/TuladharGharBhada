import React, { useState, useEffect, useMemo } from 'react';
import {
  Zap,
  Share2,
  MessageCircle,
  Download,
  CheckCircle2,
  AlertTriangle,
  Minus,
  Plus,
  Save,
} from 'lucide-react';
import Modal from './Modal';
import DualDateInput from './DualDateInput';
import ViberIcon from './ViberIcon';
import {
  formatNPR,
  toNumber,
  generateId,
  buildWhatsAppBillText,
  buildWhatsAppUrl,
  openViberContact,
} from '../utils/format';
import {
  BS_MONTHS,
  parseBsMonthKey,
  getTodayDates,
  formatBsMonthWithAd,
  formatDualDate,
  getCurrentBsMonthKey,
  getSupportedBsYears,
} from '../utils/nepaliDate';
import {
  computePreviousDueForNewBill,
  getLatestElectricityReading,
  getActiveContract,
  getBillPaymentSummary,
} from '../utils/ledger';
import {
  generateBillPdf,
  downloadPdfResult,
  sharePdfFile,
} from '../utils/pdfGenerator';

export default function BillGeneratorModal({
  open,
  onClose,
  initialPropertyId = '',
  initialMonthBs = '',
  properties = [],
  contracts = [],
  bills = [],
  payments = [],
  settings = {},
  onSaveBill,
  onToast,
}) {
  const activeProperties = useMemo(
    () =>
      properties.filter(
        (p) => String(p.status || 'Active').toLowerCase() !== 'archived'
      ),
    [properties]
  );

  const today = getTodayDates();
  const { min: minYear, max: maxYear } = getSupportedBsYears();

  const [step, setStep] = useState('form'); // 'form' | 'saved'
  const [saving, setSaving] = useState(false);
  const [savedBill, setSavedBill] = useState(null);

  const [propertyId, setPropertyId] = useState('');
  const [billingMonthBs, setBillingMonthBs] = useState(initialMonthBs || getCurrentBsMonthKey());
  const [billDateAd, setBillDateAd] = useState(today.ad);
  const [billDateBs, setBillDateBs] = useState(today.bs);
  const [baseRent, setBaseRent] = useState('0');
  const [elecPrevUnit, setElecPrevUnit] = useState('0');
  const [elecCurrUnit, setElecCurrUnit] = useState('0');
  const [elecRate, setElecRate] = useState(settings.default_elec_rate || '15');
  const [waterFee, setWaterFee] = useState('0');
  const [wasteFee, setWasteFee] = useState('0');
  const [otherCharges, setOtherCharges] = useState('0');
  const [adjType, setAdjType] = useState('deduct'); // 'deduct' | 'add'
  const [adjAmount, setAdjAmount] = useState('0');
  const [adjNote, setAdjNote] = useState('');
  const [previousDue, setPreviousDue] = useState('0');

  const selectedProperty = useMemo(
    () => properties.find((p) => p.property_id === propertyId) || null,
    [properties, propertyId]
  );
  const selectedContract = useMemo(
    () => (propertyId ? getActiveContract(contracts, propertyId) : null),
    [contracts, propertyId]
  );

  // Check if a bill already exists for this property + month
  const duplicateBill = useMemo(
    () =>
      bills.find(
        (b) => b.property_id === propertyId && b.billing_month_bs === billingMonthBs
      ) || null,
    [bills, propertyId, billingMonthBs]
  );

  // Initialize form whenever modal opens
  useEffect(() => {
    if (!open) return;
    setStep('form');
    setSavedBill(null);
    const defaultPropId =
      initialPropertyId || activeProperties[0]?.property_id || '';
    const defaultMonth = initialMonthBs || getCurrentBsMonthKey();
    const t = getTodayDates();
    setPropertyId(defaultPropId);
    setBillingMonthBs(defaultMonth);
    setBillDateAd(t.ad);
    setBillDateBs(t.bs);
    setOtherCharges('0');
    setAdjType('deduct');
    setAdjAmount('0');
    setAdjNote('');
    setElecRate(String(settings.default_elec_rate || '15'));
  }, [open, initialPropertyId, initialMonthBs, activeProperties, settings.default_elec_rate]);

  // Auto-fill defaults when property or billing month changes
  useEffect(() => {
    if (!open || !propertyId || step !== 'form') return;
    const prop = properties.find((p) => p.property_id === propertyId);
    if (!prop) return;
    const contract = getActiveContract(contracts, propertyId);

    const prevReading = getLatestElectricityReading(
      bills,
      propertyId,
      billingMonthBs
    );
    const computedPrevDue = computePreviousDueForNewBill({
      propertyId,
      targetMonthBs: billingMonthBs,
      bills,
      payments,
    });

    setBaseRent(String(contract?.monthly_rent || prop.default_rent || '0'));
    setWaterFee(String(prop.default_water_fee || '0'));
    setWasteFee(String(prop.default_waste_fee || '0'));
    setElecPrevUnit(String(prevReading));
    setElecCurrUnit(String(prevReading));
    setPreviousDue(String(computedPrevDue));
  }, [open, propertyId, billingMonthBs, step, properties, contracts, bills, payments]);

  // Live calculations
  const prevU = toNumber(elecPrevUnit);
  const currU = toNumber(elecCurrUnit);
  const unitsUsed = Math.max(0, currU - prevU);
  const rateNum = toNumber(elecRate);
  const elecTotal = Math.round(unitsUsed * rateNum * 100) / 100;
  const meterWarning = currU < prevU;

  const adjSigned =
    toNumber(adjAmount) === 0
      ? 0
      : adjType === 'deduct'
      ? -Math.abs(toNumber(adjAmount))
      : Math.abs(toNumber(adjAmount));

  const currentCharges =
    Math.round(
      (toNumber(baseRent) +
        elecTotal +
        toNumber(waterFee) +
        toNumber(wasteFee) +
        toNumber(otherCharges) +
        adjSigned) *
        100
    ) / 100;

  const prevDueNum = toNumber(previousDue);
  const totalDue = Math.round((currentCharges + prevDueNum) * 100) / 100;

  const parsedMonth = parseBsMonthKey(billingMonthBs) || { year: 2083, month: 9 };
  const years = [];
  for (let y = minYear; y <= maxYear; y += 1) years.push(y);

  const handleSave = async (e) => {
    e.preventDefault();
    if (!propertyId) {
      onToast?.('Please select a property first.', 'error');
      return;
    }
    const newBill = {
      bill_id: generateId('BILL'),
      property_id: propertyId,
      contract_id: selectedContract?.contract_id || '',
      billing_month_bs: billingMonthBs,
      bill_date_ad: billDateAd,
      bill_date_bs: billDateBs,
      base_rent: String(toNumber(baseRent)),
      elec_prev_unit: String(prevU),
      elec_curr_unit: String(currU),
      elec_rate: String(rateNum),
      elec_total: String(elecTotal),
      water_fee: String(toNumber(waterFee)),
      waste_fee: String(toNumber(wasteFee)),
      other_charges: String(toNumber(otherCharges)),
      adjustments: String(adjSigned),
      adjustment_note: adjNote.trim(),
      previous_due: String(prevDueNum),
      total_due: String(totalDue),
    };

    setSaving(true);
    try {
      const saved = await onSaveBill(newBill);
      setSavedBill(saved || newBill);
      setStep('saved');
    } catch {
      // Error/reconnect already handled by parent without closing modal!
    } finally {
      setSaving(false);
    }
  };

  const makePdf = () => {
    if (!savedBill) return null;
    return generateBillPdf({
      bill: savedBill,
      property: selectedProperty,
      contract: selectedContract,
      payments: payments.filter((p) => p.bill_id === savedBill.bill_id),
      settings,
      monthLabel: formatBsMonthWithAd(savedBill.billing_month_bs),
      dualBillDate: formatDualDate(savedBill.bill_date_ad, savedBill.bill_date_bs),
      formatDualDateFn: formatDualDate,
    });
  };

  const handleDownloadPdf = () => {
    const pdf = makePdf();
    if (!pdf) return;
    downloadPdfResult(pdf);
    onToast?.('PDF bill downloaded.', 'success');
  };

  const handleSharePdf = async () => {
    const pdf = makePdf();
    if (!pdf) return;
    const summary = getBillPaymentSummary(savedBill, payments);
    const text = buildWhatsAppBillText({
      bill: savedBill,
      property: selectedProperty,
      contract: selectedContract,
      paidOnBill: summary.paidOnBill,
      remaining: summary.remaining,
      monthLabel: formatBsMonthWithAd(savedBill.billing_month_bs),
      dualBillDate: formatDualDate(savedBill.bill_date_ad, savedBill.bill_date_bs),
      settings,
    });
    const res = await sharePdfFile(pdf, {
      title: `Rent Bill - ${selectedProperty?.name || 'Property'}`,
      text,
    });
    if (res.fallbackNeeded) {
      downloadPdfResult(pdf);
      onToast?.('File sharing is not supported on this browser — PDF downloaded instead!', 'info');
    }
  };

  const handleWhatsAppText = () => {
    if (!savedBill) return;
    const summary = getBillPaymentSummary(savedBill, payments);
    const text = buildWhatsAppBillText({
      bill: savedBill,
      property: selectedProperty,
      contract: selectedContract,
      paidOnBill: summary.paidOnBill,
      remaining: summary.remaining,
      monthLabel: formatBsMonthWithAd(savedBill.billing_month_bs),
      dualBillDate: formatDualDate(savedBill.bill_date_ad, savedBill.bill_date_bs),
      settings,
    });
    const phone = selectedContract?.tenant_phone || '';
    window.open(buildWhatsAppUrl(phone, text), '_blank', 'noopener');
  };

  const handleViberText = () => {
    if (!savedBill) return;
    const summary = getBillPaymentSummary(savedBill, payments);
    const text = buildWhatsAppBillText({
      bill: savedBill,
      property: selectedProperty,
      contract: selectedContract,
      paidOnBill: summary.paidOnBill,
      remaining: summary.remaining,
      monthLabel: formatBsMonthWithAd(savedBill.billing_month_bs),
      dualBillDate: formatDualDate(savedBill.bill_date_ad, savedBill.bill_date_bs),
      settings,
    });
    const phone = selectedContract?.tenant_phone || '';
    openViberContact(phone, text, onToast);
  };

  if (step === 'saved' && savedBill) {
    return (
      <Modal
        open={open}
        onClose={onClose}
        title="Bill Ready to Share!"
        subtitle={`${selectedProperty?.name || ''} • ${formatBsMonthWithAd(savedBill.billing_month_bs)}`}
        footer={
          <button
            type="button"
            onClick={onClose}
            className="w-full min-h-[50px] rounded-2xl bg-slate-900 hover:bg-slate-800 text-white font-bold text-base transition"
          >
            Done
          </button>
        }
      >
        <div className="bg-emerald-50 border-2 border-emerald-200 rounded-3xl p-5 text-center space-y-2">
          <CheckCircle2 className="w-12 h-12 text-emerald-700 mx-auto" />
          <p className="text-sm font-bold text-emerald-800 uppercase tracking-wide">
            Saved • {savedBill.bill_id}
          </p>
          <p className="text-4xl font-extrabold text-slate-900 tabular-nums">
            {formatNPR(savedBill.total_due)}
          </p>
          <p className="text-sm text-slate-600">
            {selectedContract?.tenant_name || 'No active tenant'} •{' '}
            {formatDualDate(savedBill.bill_date_ad, savedBill.bill_date_bs)}
          </p>
        </div>

        <div className="space-y-3 pt-1">
          <button
            type="button"
            onClick={handleSharePdf}
            className="w-full min-h-[56px] px-4 rounded-2xl bg-brand-700 hover:bg-brand-800 text-white font-bold text-base shadow-lg shadow-brand-700/20 flex items-center justify-center gap-2.5 transition"
          >
            <Share2 className="w-5 h-5" />
            Share PDF (WhatsApp / Mobile)
          </button>

          <button
            type="button"
            onClick={handleWhatsAppText}
            className="w-full min-h-[54px] px-4 rounded-2xl bg-[#16A34A] hover:bg-[#15803D] text-white font-bold text-base flex items-center justify-center gap-2.5 transition"
          >
            <MessageCircle className="w-5 h-5" />
            Send WhatsApp Text Summary
          </button>

          <button
            type="button"
            onClick={handleViberText}
            className="w-full min-h-[54px] px-4 rounded-2xl bg-[#7360F2] hover:bg-[#5E4BD8] text-white font-bold text-base flex items-center justify-center gap-2.5 transition"
          >
            <ViberIcon className="w-5 h-5" />
            Send via Viber (Copies Bill Text)
          </button>

          <button
            type="button"
            onClick={handleDownloadPdf}
            className="w-full min-h-[52px] px-4 rounded-2xl bg-white border-2 border-slate-300 hover:bg-slate-50 text-slate-900 font-bold text-base flex items-center justify-center gap-2.5 transition"
          >
            <Download className="w-5 h-5" />
            Download PDF Bill
          </button>
        </div>
      </Modal>
    );
  }

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Generate Monthly Bill"
      subtitle="Auto-fills rent, last meter reading, and previous balance"
      maxWidth="max-w-xl"
      footer={
        <div className="space-y-3">
          <div className="flex items-center justify-between text-sm">
            <span className="font-semibold text-slate-600">Final Total Due</span>
            <span
              className={`text-2xl font-extrabold tabular-nums ${
                totalDue < 0 ? 'text-blue-700' : 'text-slate-900'
              }`}
            >
              {totalDue < 0 ? `Advance ${formatNPR(Math.abs(totalDue))}` : formatNPR(totalDue)}
            </span>
          </div>
          <button
            type="submit"
            form="bill-generator-form"
            disabled={saving || !propertyId}
            className="w-full min-h-[54px] rounded-2xl bg-brand-700 hover:bg-brand-800 active:scale-[0.99] text-white font-bold text-base shadow-lg shadow-brand-700/20 flex items-center justify-center gap-2 transition disabled:opacity-50"
          >
            <Save className="w-5 h-5" />
            {saving ? 'Saving Bill...' : 'Save Bill & Share'}
          </button>
        </div>
      }
    >
      <form id="bill-generator-form" onSubmit={handleSave} className="space-y-4">
        {/* Property selector */}
        <div className="space-y-1.5">
          <label className="text-sm font-semibold text-slate-700">Property / Unit</label>
          <select
            value={propertyId}
            onChange={(e) => setPropertyId(e.target.value)}
            required
            className="w-full min-h-[50px] px-3.5 rounded-xl border border-slate-300 bg-white font-bold text-slate-900 focus:border-brand-600 focus:ring-2 focus:ring-brand-100 outline-none"
          >
            {activeProperties.length === 0 && (
              <option value="">No active properties — add one first</option>
            )}
            {activeProperties.map((p) => {
              const c = getActiveContract(contracts, p.property_id);
              return (
                <option key={p.property_id} value={p.property_id}>
                  {p.name} {c ? `— ${c.tenant_name}` : '(Vacant)'}
                </option>
              );
            })}
          </select>
        </div>

        {/* Billing Month (BS) */}
        <div className="space-y-1.5">
          <label className="text-sm font-semibold text-slate-700">
            Billing Month (BS)
          </label>
          <div className="grid grid-cols-2 gap-2.5">
            <select
              value={parsedMonth.month}
              onChange={(e) =>
                setBillingMonthBs(
                  `${parsedMonth.year}-${String(e.target.value).padStart(2, '0')}`
                )
              }
              className="min-h-[48px] px-3 rounded-xl border border-slate-300 bg-white font-semibold text-slate-900 focus:border-brand-600 focus:ring-2 focus:ring-brand-100 outline-none"
            >
              {BS_MONTHS.map((m, idx) => (
                <option key={m} value={idx + 1}>
                  {m}
                </option>
              ))}
            </select>
            <select
              value={parsedMonth.year}
              onChange={(e) =>
                setBillingMonthBs(
                  `${e.target.value}-${String(parsedMonth.month).padStart(2, '0')}`
                )
              }
              className="min-h-[48px] px-3 rounded-xl border border-slate-300 bg-white font-semibold text-slate-900 focus:border-brand-600 focus:ring-2 focus:ring-brand-100 outline-none"
            >
              {years.map((y) => (
                <option key={y} value={y}>
                  {y}
                </option>
              ))}
            </select>
          </div>
          <p className="text-xs font-medium text-brand-700">
            {formatBsMonthWithAd(billingMonthBs)}
          </p>
        </div>

        {duplicateBill && (
          <div className="flex items-start gap-2.5 bg-amber-50 border border-amber-300 text-amber-900 rounded-2xl p-3 text-sm">
            <AlertTriangle className="w-5 h-5 shrink-0 mt-0.5 text-amber-600" />
            <p>
              A bill (<strong>{duplicateBill.bill_id}</strong>) already exists for this
              month. You can still create another one if needed.
            </p>
          </div>
        )}

        {/* Bill Date (Dual BS/AD) */}
        <DualDateInput
          label="Bill Date"
          valueAd={billDateAd}
          valueBs={billDateBs}
          onChange={({ ad, bs }) => {
            setBillDateAd(ad);
            setBillDateBs(bs);
          }}
        />

        {/* Base Rent */}
        <div className="space-y-1.5">
          <label className="text-sm font-semibold text-slate-700">
            Monthly Base Rent (Rs.)
          </label>
          <input
            type="number"
            inputMode="decimal"
            step="any"
            value={baseRent}
            onChange={(e) => setBaseRent(e.target.value)}
            required
            className="w-full min-h-[50px] px-3.5 rounded-xl border border-slate-300 font-bold text-lg text-slate-900 tabular-nums focus:border-brand-600 focus:ring-2 focus:ring-brand-100 outline-none"
          />
        </div>

        {/* Electricity Meter Card */}
        <div className="bg-amber-50/60 border border-amber-200 rounded-2xl p-4 space-y-3">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2 font-bold text-slate-900">
              <Zap className="w-5 h-5 text-amber-600" />
              Electricity Meter
            </div>
            <span className="text-sm font-extrabold text-amber-900 tabular-nums">
              {unitsUsed} units = {formatNPR(elecTotal)}
            </span>
          </div>

          <div className="grid grid-cols-3 gap-2.5">
            <div className="space-y-1">
              <label className="text-xs font-semibold text-slate-600">Previous</label>
              <input
                type="number"
                inputMode="decimal"
                step="any"
                value={elecPrevUnit}
                onChange={(e) => setElecPrevUnit(e.target.value)}
                className="w-full min-h-[48px] px-2.5 rounded-xl border border-amber-300 bg-white font-bold text-slate-900 tabular-nums outline-none focus:ring-2 focus:ring-amber-200"
              />
            </div>
            <div className="space-y-1">
              <label className="text-xs font-semibold text-slate-600">Current</label>
              <input
                type="number"
                inputMode="decimal"
                step="any"
                value={elecCurrUnit}
                onChange={(e) => setElecCurrUnit(e.target.value)}
                className="w-full min-h-[48px] px-2.5 rounded-xl border border-amber-400 bg-white font-bold text-slate-900 tabular-nums outline-none focus:ring-2 focus:ring-amber-200"
              />
            </div>
            <div className="space-y-1">
              <label className="text-xs font-semibold text-slate-600">Rate (Rs.)</label>
              <input
                type="number"
                inputMode="decimal"
                step="any"
                value={elecRate}
                onChange={(e) => setElecRate(e.target.value)}
                className="w-full min-h-[48px] px-2.5 rounded-xl border border-amber-300 bg-white font-bold text-slate-900 tabular-nums outline-none focus:ring-2 focus:ring-amber-200"
              />
            </div>
          </div>

          {meterWarning && (
            <p className="text-xs font-semibold text-rose-700">
              Current reading is lower than previous reading (units counted as 0).
            </p>
          )}
        </div>

        {/* Utility fees */}
        <div className="grid grid-cols-3 gap-2.5">
          <div className="space-y-1">
            <label className="text-xs font-semibold text-slate-600">Water (Rs.)</label>
            <input
              type="number"
              inputMode="decimal"
              step="any"
              value={waterFee}
              onChange={(e) => setWaterFee(e.target.value)}
              className="w-full min-h-[48px] px-3 rounded-xl border border-slate-300 font-bold text-slate-900 tabular-nums focus:border-brand-600 focus:ring-2 focus:ring-brand-100 outline-none"
            />
          </div>
          <div className="space-y-1">
            <label className="text-xs font-semibold text-slate-600">Waste (Rs.)</label>
            <input
              type="number"
              inputMode="decimal"
              step="any"
              value={wasteFee}
              onChange={(e) => setWasteFee(e.target.value)}
              className="w-full min-h-[48px] px-3 rounded-xl border border-slate-300 font-bold text-slate-900 tabular-nums focus:border-brand-600 focus:ring-2 focus:ring-brand-100 outline-none"
            />
          </div>
          <div className="space-y-1">
            <label className="text-xs font-semibold text-slate-600">Other (Rs.)</label>
            <input
              type="number"
              inputMode="decimal"
              step="any"
              value={otherCharges}
              onChange={(e) => setOtherCharges(e.target.value)}
              className="w-full min-h-[48px] px-3 rounded-xl border border-slate-300 font-bold text-slate-900 tabular-nums focus:border-brand-600 focus:ring-2 focus:ring-brand-100 outline-none"
            />
          </div>
        </div>

        {/* Adjustments (Repair deductions or additions) */}
        <div className="bg-slate-50 border border-slate-200 rounded-2xl p-4 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <label className="text-sm font-bold text-slate-800">
              Adjustment (Optional)
            </label>
            <div className="inline-flex rounded-xl bg-white p-1 border border-slate-200">
              <button
                type="button"
                onClick={() => setAdjType('deduct')}
                className={`min-h-[34px] px-3 rounded-lg text-xs font-bold flex items-center gap-1 transition ${
                  adjType === 'deduct'
                    ? 'bg-emerald-600 text-white'
                    : 'text-slate-600'
                }`}
              >
                <Minus className="w-3.5 h-3.5" /> Deduct
              </button>
              <button
                type="button"
                onClick={() => setAdjType('add')}
                className={`min-h-[34px] px-3 rounded-lg text-xs font-bold flex items-center gap-1 transition ${
                  adjType === 'add'
                    ? 'bg-rose-600 text-white'
                    : 'text-slate-600'
                }`}
              >
                <Plus className="w-3.5 h-3.5" /> Add
              </button>
            </div>
          </div>

          <div className="grid grid-cols-12 gap-2.5">
            <input
              type="number"
              inputMode="decimal"
              step="any"
              min="0"
              placeholder="Amount"
              value={adjAmount}
              onChange={(e) => setAdjAmount(e.target.value)}
              className="col-span-4 min-h-[48px] px-3 rounded-xl border border-slate-300 bg-white font-bold text-slate-900 tabular-nums outline-none focus:border-brand-600"
            />
            <input
              type="text"
              placeholder="Note (e.g. Tap repair)"
              value={adjNote}
              onChange={(e) => setAdjNote(e.target.value)}
              className="col-span-8 min-h-[48px] px-3 rounded-xl border border-slate-300 bg-white font-medium text-slate-900 outline-none focus:border-brand-600"
            />
          </div>
        </div>

        {/* Previous Due / Advance Credit */}
        <div
          className={`rounded-2xl p-4 border space-y-2 ${
            prevDueNum < 0
              ? 'bg-blue-50 border-blue-200'
              : prevDueNum > 0
              ? 'bg-rose-50 border-rose-200'
              : 'bg-slate-50 border-slate-200'
          }`}
        >
          <div className="flex items-center justify-between gap-2">
            <label className="text-sm font-bold text-slate-800">
              {prevDueNum < 0
                ? 'Advance Credit (Auto from Ledger)'
                : 'Previous Unpaid Due (Auto from Ledger)'}
            </label>
            <span className="text-xs font-semibold text-slate-500">Editable</span>
          </div>
          <input
            type="number"
            inputMode="decimal"
            step="any"
            value={previousDue}
            onChange={(e) => setPreviousDue(e.target.value)}
            className="w-full min-h-[48px] px-3.5 rounded-xl border border-slate-300 bg-white font-extrabold text-lg tabular-nums outline-none focus:border-brand-600"
          />
          <p className="text-xs text-slate-600">
            Positive = unpaid balance carried forward. Negative = advance credit deducted from this bill.
          </p>
        </div>

        {/* Mini summary breakdown */}
        <div className="rounded-2xl bg-slate-900 text-white p-4 space-y-1.5 text-sm">
          <div className="flex justify-between">
            <span className="text-slate-300">This Month Charges</span>
            <span className="font-bold tabular-nums">{formatNPR(currentCharges)}</span>
          </div>
          <div className="flex justify-between">
            <span className="text-slate-300">
              {prevDueNum < 0 ? 'Advance Credit' : 'Previous Due'}
            </span>
            <span
              className={`font-bold tabular-nums ${
                prevDueNum < 0 ? 'text-blue-300' : prevDueNum > 0 ? 'text-rose-300' : ''
              }`}
            >
              {formatNPR(prevDueNum)}
            </span>
          </div>
        </div>
      </form>
    </Modal>
  );
}

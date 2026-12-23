import React, { useMemo } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  AlertTriangle,
  Banknote,
  FilePlus2,
  MessageCircle,
  Sparkles,
  FileText,
  ArrowRight,
} from 'lucide-react';
import StatusBadge from '../components/StatusBadge';
import ViberIcon from '../components/ViberIcon';
import {
  formatNPR,
  toNumber,
  buildWhatsAppBillText,
  buildWhatsAppUrl,
  openViberContact,
} from '../utils/format';
import {
  formatBsMonthWithAd,
  formatDualDate,
  getCurrentBsMonthKey,
  shiftBsMonth,
  daysUntilAdDate,
} from '../utils/nepaliDate';
import {
  computeDashboardSnapshot,
  getExpiringContracts,
} from '../utils/ledger';

export default function DashboardView({
  selectedMonthBs,
  onChangeMonth,
  properties = [],
  contracts = [],
  bills = [],
  payments = [],
  settings = {},
  onRecordPayment,
  onGenerateBill,
  onViewBill,
  onNavigate,
  onToast,
}) {
  const currentMonthBs = getCurrentBsMonthKey();
  const isCurrentMonth = selectedMonthBs === currentMonthBs;

  const snapshot = useMemo(
    () =>
      computeDashboardSnapshot({
        selectedMonthBs,
        properties,
        contracts,
        bills,
        payments,
      }),
    [selectedMonthBs, properties, contracts, bills, payments]
  );

  const expiringContracts = useMemo(
    () => getExpiringContracts(contracts, properties, daysUntilAdDate, 30),
    [contracts, properties]
  );

  const buildCardMessage = (card) =>
    buildWhatsAppBillText({
      bill: card.bill,
      property: card.property,
      contract: card.contract,
      paidOnBill: card.billSummary?.paidOnBill || card.collected || 0,
      remaining: card.remaining,
      monthLabel: formatBsMonthWithAd(selectedMonthBs),
      dualBillDate: card.bill
        ? formatDualDate(card.bill.bill_date_ad, card.bill.bill_date_bs)
        : '',
      settings,
      isReminder: card.remaining > 0,
    });

  const handleWhatsApp = (card) => {
    const text = buildCardMessage(card);
    window.open(buildWhatsAppUrl(card.contract?.tenant_phone || '', text), '_blank', 'noopener');
  };

  const handleViber = (card) => {
    const text = buildCardMessage(card);
    openViberContact(card.contract?.tenant_phone || '', text, onToast);
  };

  return (
    <div className="space-y-5">
      {/* BS Month Selector Card */}
      <div className="bg-white rounded-3xl border border-slate-200/80 shadow-sm p-3 sm:p-4 flex items-center justify-between gap-2">
        <button
          type="button"
          onClick={() => onChangeMonth(shiftBsMonth(selectedMonthBs, -1))}
          aria-label="Previous month"
          className="min-h-[50px] min-w-[50px] rounded-2xl bg-slate-100 hover:bg-slate-200 active:scale-95 flex items-center justify-center text-slate-800 transition shrink-0"
        >
          <ChevronLeft className="w-6 h-6" />
        </button>

        <div className="text-center min-w-0">
          <p className="text-lg sm:text-2xl font-extrabold text-slate-900 leading-tight truncate">
            {formatBsMonthWithAd(selectedMonthBs)}
          </p>
          <div className="flex items-center justify-center gap-2 mt-1">
            <span className="text-xs font-semibold text-slate-500">
              {snapshot.billedCount}/{snapshot.activePropertyCount} billed
            </span>
            {!isCurrentMonth && (
              <button
                type="button"
                onClick={() => onChangeMonth(currentMonthBs)}
                className="text-xs font-bold text-brand-700 bg-brand-50 px-2.5 py-0.5 rounded-full hover:bg-brand-100 transition"
              >
                Jump to This Month
              </button>
            )}
          </div>
        </div>

        <button
          type="button"
          onClick={() => onChangeMonth(shiftBsMonth(selectedMonthBs, 1))}
          aria-label="Next month"
          className="min-h-[50px] min-w-[50px] rounded-2xl bg-slate-100 hover:bg-slate-200 active:scale-95 flex items-center justify-center text-slate-800 transition shrink-0"
        >
          <ChevronRight className="w-6 h-6" />
        </button>
      </div>

      {/* Expiring Contracts Alert Banner */}
      {expiringContracts.length > 0 && (
        <button
          type="button"
          onClick={() => onNavigate('contracts')}
          className="w-full text-left bg-amber-50 hover:bg-amber-100/80 border-2 border-amber-300 rounded-3xl p-4 flex items-center gap-3.5 transition"
        >
          <div className="w-11 h-11 rounded-2xl bg-amber-200/80 text-amber-900 flex items-center justify-center shrink-0">
            <AlertTriangle className="w-6 h-6" />
          </div>
          <div className="flex-1 min-w-0">
            <p className="font-extrabold text-amber-950 text-sm sm:text-base">
              {expiringContracts.length === 1
                ? '1 contract expiring soon!'
                : `${expiringContracts.length} contracts expiring within 30 days`}
            </p>
            <p className="text-xs sm:text-sm text-amber-900 truncate mt-0.5">
              {expiringContracts
                .map((c) =>
                  c.daysLeft < 0
                    ? `${c.tenant_name} (expired ${Math.abs(c.daysLeft)}d ago)`
                    : c.daysLeft === 0
                    ? `${c.tenant_name} (today!)`
                    : `${c.tenant_name} (${c.daysLeft}d left)`
                )
                .join(' • ')}
            </p>
          </div>
          <ArrowRight className="w-5 h-5 text-amber-900 shrink-0" />
        </button>
      )}

      {/* 3 High-Contrast Summary Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <div className="bg-white rounded-3xl border border-slate-200 p-4 sm:p-5 shadow-sm">
          <p className="text-xs font-bold text-slate-500 uppercase tracking-wide">
            Total Expected
          </p>
          <p className="text-2xl sm:text-3xl font-extrabold text-slate-900 tabular-nums mt-1">
            {formatNPR(snapshot.totalExpected)}
          </p>
          <p className="text-xs text-slate-500 mt-1">
            {snapshot.activePropertyCount} active{' '}
            {snapshot.activePropertyCount === 1 ? 'property' : 'properties'}
          </p>
        </div>

        <div className="bg-emerald-700 rounded-3xl p-4 sm:p-5 shadow-md shadow-emerald-700/20 text-white">
          <p className="text-xs font-bold text-emerald-100 uppercase tracking-wide">
            Total Collected
          </p>
          <p className="text-2xl sm:text-3xl font-extrabold tabular-nums mt-1">
            {formatNPR(snapshot.totalCollected)}
          </p>
          <p className="text-xs text-emerald-100 mt-1">
            {snapshot.totalExpected > 0
              ? `${Math.min(
                  100,
                  Math.round((snapshot.totalCollected / snapshot.totalExpected) * 100)
                )}% of expected`
              : 'No bills yet'}
          </p>
        </div>

        <div className="bg-white rounded-3xl border-2 border-rose-200 p-4 sm:p-5 shadow-sm">
          <p className="text-xs font-bold text-rose-700 uppercase tracking-wide">
            Total Pending
          </p>
          <p className="text-2xl sm:text-3xl font-extrabold text-rose-700 tabular-nums mt-1">
            {formatNPR(snapshot.totalPending)}
          </p>
          {snapshot.totalAdvance > 0 ? (
            <p className="text-xs font-semibold text-blue-700 flex items-center gap-1 mt-1">
              <Sparkles className="w-3.5 h-3.5" />
              Advance held: {formatNPR(snapshot.totalAdvance)}
            </p>
          ) : (
            <p className="text-xs text-slate-500 mt-1">
              Unpaid balance remaining
            </p>
          )}
        </div>
      </div>

      {/* Section Header */}
      <div className="flex items-center justify-between pt-1">
        <h2 className="text-lg font-extrabold text-slate-900">
          Properties ({snapshot.propertyCards.length})
        </h2>
        <button
          type="button"
          onClick={() => onGenerateBill('', selectedMonthBs)}
          className="min-h-[42px] px-4 rounded-xl bg-brand-700 hover:bg-brand-800 text-white font-bold text-sm flex items-center gap-1.5 shadow-sm transition"
        >
          <FilePlus2 className="w-4 h-4" />
          New Bill
        </button>
      </div>

      {/* Property-by-Property Cards */}
      {snapshot.propertyCards.length === 0 ? (
        <div className="bg-white rounded-3xl border-2 border-dashed border-slate-300 p-8 text-center space-y-3">
          <p className="text-lg font-bold text-slate-800">No properties yet</p>
          <p className="text-sm text-slate-500 max-w-sm mx-auto">
            Add your first house floor, flat, room, or shop shutter to start tracking rent and sending bills.
          </p>
          <button
            type="button"
            onClick={() => onNavigate('properties')}
            className="min-h-[48px] px-6 rounded-2xl bg-brand-700 text-white font-bold text-sm hover:bg-brand-800 transition"
          >
            Add First Property
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
          {snapshot.propertyCards.map((card) => {
            const { property, contract, bill, status, remaining, collected, expected } =
              card;
            const prevDue = bill ? toNumber(bill.previous_due) : 0;
            const displayPhone = contract?.tenant_phone || '';

            return (
              <div
                key={property.property_id}
                className="bg-white rounded-3xl border border-slate-200/90 shadow-sm p-4 sm:p-5 flex flex-col gap-4"
              >
                {/* Top row: Property info + Status badge */}
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <h3 className="text-lg font-extrabold text-slate-900 leading-snug">
                      {property.name}
                    </h3>
                    <p className="text-sm font-medium text-slate-600 mt-0.5 truncate">
                      {contract ? contract.tenant_name : 'No active tenant'}
                      {contract?.business_name ? ` • ${contract.business_name}` : ''}
                    </p>
                    {displayPhone && (
                      <p className="text-xs font-semibold text-slate-400 mt-0.5 tabular-nums">
                        {displayPhone}
                      </p>
                    )}
                  </div>
                  <StatusBadge status={status} />
                </div>

                {/* Big Readable Figure */}
                <div className="rounded-2xl bg-slate-50 border border-slate-100 p-3.5 flex items-center justify-between gap-3">
                  <div>
                    <p className="text-xs font-bold text-slate-500 uppercase">
                      {!bill
                        ? remaining < 0
                          ? 'Advance Credit'
                          : 'Est. Monthly Rent'
                        : remaining < 0
                        ? 'Advance Credit'
                        : remaining === 0
                        ? 'Total Paid'
                        : 'Balance Due'}
                    </p>
                    <p
                      className={`text-2xl sm:text-3xl font-extrabold tabular-nums leading-tight mt-0.5 ${
                        status === 'Paid'
                          ? 'text-emerald-700'
                          : status === 'Advance'
                          ? 'text-blue-700'
                          : status === 'Partial'
                          ? 'text-amber-700'
                          : status === 'Pending'
                          ? 'text-rose-700'
                          : 'text-slate-900'
                      }`}
                    >
                      {!bill
                        ? remaining < 0
                          ? formatNPR(Math.abs(remaining))
                          : formatNPR(expected)
                        : remaining === 0
                        ? formatNPR(collected)
                        : formatNPR(Math.abs(remaining))}
                    </p>
                  </div>

                  <div className="text-right text-xs font-medium text-slate-500 space-y-0.5">
                    {bill ? (
                      <>
                        <p>
                          Bill: <strong className="text-slate-800">{formatNPR(expected)}</strong>
                        </p>
                        <p>
                          Paid: <strong className="text-emerald-700">{formatNPR(collected)}</strong>
                        </p>
                        {prevDue !== 0 && (
                          <p className={prevDue < 0 ? 'text-blue-700' : 'text-rose-700'}>
                            {prevDue < 0 ? 'Adv: ' : 'Prev: '}
                            {formatNPR(prevDue)}
                          </p>
                        )}
                        <button
                          type="button"
                          onClick={() => onViewBill(bill)}
                          className="inline-flex items-center gap-1 text-brand-700 font-bold hover:underline pt-0.5"
                        >
                          <FileText className="w-3.5 h-3.5" /> View Bill
                        </button>
                      </>
                    ) : (
                      <>
                        <p className="text-slate-500">Not billed yet</p>
                        {remaining > 0 && (
                          <p className="text-rose-700 font-bold">
                            Prev due: {formatNPR(remaining)}
                          </p>
                        )}
                      </>
                    )}
                  </div>
                </div>

                {/* Quick Action Buttons (Clean 2x2 grid of large 48px+ tap targets) */}
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                  <button
                    type="button"
                    onClick={() => onRecordPayment(property.property_id, bill?.bill_id || '')}
                    className="min-h-[48px] px-2.5 rounded-2xl bg-brand-700 hover:bg-brand-800 active:scale-[0.98] text-white font-bold text-sm flex items-center justify-center gap-1.5 transition"
                  >
                    <Banknote className="w-4 h-4 shrink-0" />
                    <span>Payment</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => onGenerateBill(property.property_id, selectedMonthBs)}
                    className="min-h-[48px] px-2.5 rounded-2xl bg-slate-900 hover:bg-slate-800 active:scale-[0.98] text-white font-bold text-sm flex items-center justify-center gap-1.5 transition"
                  >
                    <FilePlus2 className="w-4 h-4 shrink-0" />
                    <span>{bill ? 'New Bill' : 'Gen Bill'}</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => handleWhatsApp(card)}
                    className="min-h-[48px] px-2.5 rounded-2xl bg-[#16A34A] hover:bg-[#15803D] active:scale-[0.98] text-white font-bold text-sm flex items-center justify-center gap-1.5 transition"
                  >
                    <MessageCircle className="w-4 h-4 shrink-0" />
                    <span>WhatsApp</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => handleViber(card)}
                    className="min-h-[48px] px-2.5 rounded-2xl bg-[#7360F2] hover:bg-[#5E4BD8] active:scale-[0.98] text-white font-bold text-sm flex items-center justify-center gap-1.5 transition"
                  >
                    <ViberIcon className="w-4 h-4 shrink-0" />
                    <span>Viber</span>
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

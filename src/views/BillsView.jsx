import React, { useState, useMemo, useEffect } from 'react';
import { FilePlus2, ChevronRight, Banknote, Filter } from 'lucide-react';
import StatusBadge from '../components/StatusBadge';
import { formatNPR, toNumber } from '../utils/format';
import { formatBsMonthWithAd, formatDualDate } from '../utils/nepaliDate';
import {
  sortBillsChronologically,
  getBillPaymentSummary,
  getActiveContract,
} from '../utils/ledger';

export default function BillsView({
  properties = [],
  contracts = [],
  bills = [],
  payments = [],
  selectedMonthBs,
  initialPropertyFilter = '',
  onClearPropertyFilter,
  onGenerateBill,
  onRecordPayment,
  onViewBill,
}) {
  const [filterMode, setFilterMode] = useState('all'); // 'month' | 'all'
  const [propertyFilter, setPropertyFilter] = useState(initialPropertyFilter);

  useEffect(() => {
    if (initialPropertyFilter) {
      setPropertyFilter(initialPropertyFilter);
      setFilterMode('all');
      onClearPropertyFilter?.();
    }
  }, [initialPropertyFilter, onClearPropertyFilter]);

  const propMap = useMemo(
    () => new Map(properties.map((p) => [p.property_id, p])),
    [properties]
  );

  const filteredBills = useMemo(() => {
    return sortBillsChronologically(bills)
      .reverse()
      .filter((b) => {
        if (filterMode === 'month' && b.billing_month_bs !== selectedMonthBs) return false;
        if (propertyFilter && b.property_id !== propertyFilter) return false;
        return true;
      });
  }, [bills, filterMode, selectedMonthBs, propertyFilter]);

  return (
    <div className="space-y-4">
      {/* Header & CTA */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-extrabold text-slate-900">Bills &amp; Ledger</h1>
          <p className="text-sm text-slate-500">
            Tap any bill to see payments, void entries, share PDF, or send on WhatsApp
          </p>
        </div>
        <div className="flex gap-2">
          <button
            type="button"
            onClick={() => onRecordPayment('', '')}
            className="min-h-[48px] px-4 rounded-2xl bg-white border-2 border-slate-300 hover:bg-slate-50 text-slate-900 font-bold text-sm flex items-center gap-1.5 transition"
          >
            <Banknote className="w-4 h-4" />
            Record Payment
          </button>
          <button
            type="button"
            onClick={() => onGenerateBill('', selectedMonthBs)}
            className="min-h-[48px] px-4 rounded-2xl bg-brand-700 hover:bg-brand-800 text-white font-bold text-sm flex items-center gap-1.5 shadow-sm transition"
          >
            <FilePlus2 className="w-4 h-4" />
            Generate Bill
          </button>
        </div>
      </div>

      {/* Filters */}
      <div className="bg-white rounded-2xl border border-slate-200 p-3 flex flex-col sm:flex-row gap-2.5 sm:items-center justify-between">
        <div className="inline-flex rounded-xl bg-slate-100 p-1">
          <button
            type="button"
            onClick={() => setFilterMode('all')}
            className={`min-h-[40px] px-4 rounded-lg text-sm font-bold transition ${
              filterMode === 'all'
                ? 'bg-white text-slate-900 shadow-sm'
                : 'text-slate-600'
            }`}
          >
            All Months ({bills.length})
          </button>
          <button
            type="button"
            onClick={() => setFilterMode('month')}
            className={`min-h-[40px] px-4 rounded-lg text-sm font-bold transition ${
              filterMode === 'month'
                ? 'bg-white text-brand-800 shadow-sm'
                : 'text-slate-600'
            }`}
          >
            {formatBsMonthWithAd(selectedMonthBs).split('/')[0].trim()}
          </button>
        </div>

        <div className="flex items-center gap-2">
          <Filter className="w-4 h-4 text-slate-400 shrink-0" />
          <select
            value={propertyFilter}
            onChange={(e) => setPropertyFilter(e.target.value)}
            className="min-h-[44px] w-full sm:w-56 px-3 rounded-xl border border-slate-300 bg-white font-semibold text-sm text-slate-900 outline-none focus:border-brand-600"
          >
            <option value="">All Properties</option>
            {properties.map((p) => (
              <option key={p.property_id} value={p.property_id}>
                {p.name}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Bills List */}
      {filteredBills.length === 0 ? (
        <div className="bg-white rounded-3xl border-2 border-dashed border-slate-300 p-10 text-center space-y-2">
          <p className="text-lg font-bold text-slate-800">No bills found</p>
          <p className="text-sm text-slate-500">
            Generate your first bill to start tracking monthly rent and payments.
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          {filteredBills.map((bill) => {
            const prop = propMap.get(bill.property_id);
            const contract =
              contracts.find((c) => c.contract_id === bill.contract_id) ||
              getActiveContract(contracts, bill.property_id);
            const summary = getBillPaymentSummary(bill, payments);
            const prevDue = toNumber(bill.previous_due);

            return (
              <button
                key={bill.bill_id}
                type="button"
                onClick={() => onViewBill(bill)}
                className="w-full text-left bg-white hover:border-brand-400 active:scale-[0.99] rounded-3xl border border-slate-200 p-4 sm:p-5 shadow-sm flex items-center justify-between gap-3 transition"
              >
                <div className="min-w-0 space-y-1">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="text-base sm:text-lg font-extrabold text-slate-900 truncate">
                      {prop?.name || 'Property'}
                    </span>
                    <StatusBadge status={summary.status} size="sm" />
                  </div>
                  <p className="text-sm font-semibold text-brand-700">
                    {formatBsMonthWithAd(bill.billing_month_bs)}
                  </p>
                  <p className="text-xs text-slate-500">
                    {contract?.tenant_name || 'No tenant'} •{' '}
                    {formatDualDate(bill.bill_date_ad, bill.bill_date_bs)}
                  </p>
                  {prevDue !== 0 && (
                    <p
                      className={`text-xs font-semibold ${
                        prevDue < 0 ? 'text-blue-700' : 'text-rose-700'
                      }`}
                    >
                      {prevDue < 0
                        ? `Included advance credit: -${formatNPR(Math.abs(prevDue))}`
                        : `Included previous due: ${formatNPR(prevDue)}`}
                    </p>
                  )}
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <div className="text-right">
                    <p className="text-lg sm:text-xl font-extrabold text-slate-900 tabular-nums">
                      {formatNPR(summary.totalDue)}
                    </p>
                    <p className="text-xs font-semibold text-emerald-700 tabular-nums">
                      Paid: {formatNPR(summary.paidOnBill)}
                    </p>
                    {summary.remaining > 0 && (
                      <p className="text-xs font-bold text-rose-700 tabular-nums">
                        Due: {formatNPR(summary.remaining)}
                      </p>
                    )}
                    {summary.remaining < 0 && (
                      <p className="text-xs font-bold text-blue-700 tabular-nums">
                        Adv: {formatNPR(Math.abs(summary.remaining))}
                      </p>
                    )}
                  </div>
                  <ChevronRight className="w-5 h-5 text-slate-400" />
                </div>
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}

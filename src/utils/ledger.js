/**
 * Messy-world ledger calculations.
 * Single source of truth for Dashboard, Bills, Payments, and Properties.
 *
 * Key invariant (avoids double-counting previous_due):
 * - A bill's `current_charges` = base_rent + elec_total + water_fee + waste_fee + other_charges + adjustments.
 * - Live property running balance up to month M = sum(current_charges of bills <= M) - sum(non-voided payments).
 *   - Positive => Unpaid due owed by tenant
 *   - Negative => Advance credit held by landlord
 */

import { toNumber, isVoided } from './format';

export function getBillCurrentCharges(bill) {
  if (!bill) return 0;
  return (
    toNumber(bill.base_rent) +
    toNumber(bill.elec_total) +
    toNumber(bill.water_fee) +
    toNumber(bill.waste_fee) +
    toNumber(bill.other_charges) +
    toNumber(bill.adjustments)
  );
}

export function getBillTotalDue(bill) {
  if (!bill) return 0;
  const stored = toNumber(bill.total_due, NaN);
  if (Number.isFinite(stored)) return stored;
  return getBillCurrentCharges(bill) + toNumber(bill.previous_due);
}

export function sortBillsChronologically(bills = []) {
  return [...bills].sort((a, b) => {
    const mCmp = String(a.billing_month_bs || '').localeCompare(String(b.billing_month_bs || ''));
    if (mCmp !== 0) return mCmp;
    const dCmp = String(a.bill_date_ad || '').localeCompare(String(b.bill_date_ad || ''));
    if (dCmp !== 0) return dCmp;
    return String(a.bill_id || '').localeCompare(String(b.bill_id || ''));
  });
}

export function getActivePayments(payments = []) {
  return payments.filter((p) => !isVoided(p));
}

export function getPaymentsForBill(payments = [], billId, includeVoided = true) {
  const filtered = payments.filter((p) => p.bill_id === billId);
  return includeVoided ? filtered : filtered.filter((p) => !isVoided(p));
}

export function getPaidAmountForBill(payments = [], billId) {
  return getPaymentsForBill(payments, billId, false).reduce(
    (sum, p) => sum + toNumber(p.amount_paid),
    0
  );
}

/**
 * Compute running previous_due to pre-fill when generating a NEW bill for `targetMonthBs`.
 * Sums current-period charges of all bills strictly before `targetMonthBs`
 * minus all non-voided payments belonging to this property (either linked to an earlier bill,
 * or unlinked payments dated on/before targetMonthBs).
 *
 * Wait: what if a tenant overpaid an earlier bill, or paid an advance with no bill_id?
 * Both reduce the returned value (making it negative => Advance Credit).
 */
export function computePreviousDueForNewBill({
  propertyId,
  targetMonthBs,
  bills = [],
  payments = [],
  excludeBillId = null,
}) {
  const propBills = sortBillsChronologically(
    bills.filter((b) => b.property_id === propertyId && b.bill_id !== excludeBillId)
  );
  const propPayments = getActivePayments(payments).filter((p) => p.property_id === propertyId);

  const earlierBills = propBills.filter((b) => String(b.billing_month_bs) < String(targetMonthBs));
  const earlierBillIds = new Set(earlierBills.map((b) => b.bill_id));
  const targetOrLaterBillIds = new Set(
    propBills
      .filter((b) => String(b.billing_month_bs) >= String(targetMonthBs))
      .map((b) => b.bill_id)
  );

  const totalEarlierCharges = earlierBills.reduce((sum, b) => sum + getBillCurrentCharges(b), 0);

  const totalRelevantPayments = propPayments.reduce((sum, p) => {
    if (p.bill_id && earlierBillIds.has(p.bill_id)) {
      return sum + toNumber(p.amount_paid);
    }
    if (p.bill_id && targetOrLaterBillIds.has(p.bill_id)) {
      return sum;
    }
    // Unlinked / advance payment (no bill_id)
    const payMonth = p.payment_date_bs ? String(p.payment_date_bs).slice(0, 7) : '';
    if (!payMonth || payMonth <= String(targetMonthBs)) {
      return sum + toNumber(p.amount_paid);
    }
    return sum;
  }, 0);

  return Math.round((totalEarlierCharges - totalRelevantPayments) * 100) / 100;
}

/**
 * Compute overall live balance for a property across ALL recorded bills & payments.
 * Positive = unpaid due, Negative = advance credit.
 */
export function computePropertyRunningBalance(propertyId, bills = [], payments = []) {
  const propBills = bills.filter((b) => b.property_id === propertyId);
  const totalCharges = propBills.reduce((sum, b) => sum + getBillCurrentCharges(b), 0);
  const totalPaid = getActivePayments(payments)
    .filter((p) => p.property_id === propertyId)
    .reduce((sum, p) => sum + toNumber(p.amount_paid), 0);

  return Math.round((totalCharges - totalPaid) * 100) / 100;
}

/**
 * Get the latest electricity closing reading for a property prior to (or matching) targetMonthBs.
 */
export function getLatestElectricityReading(bills = [], propertyId, beforeMonthBs = null, excludeBillId = null) {
  const propBills = sortBillsChronologically(
    bills.filter((b) => {
      if (b.property_id !== propertyId) return false;
      if (b.bill_id === excludeBillId) return false;
      if (beforeMonthBs && String(b.billing_month_bs) >= String(beforeMonthBs)) return false;
      return true;
    })
  );
  if (propBills.length === 0) return 0;
  const last = propBills[propBills.length - 1];
  return toNumber(last.elec_curr_unit, 0);
}

/**
 * Find the active contract for a property.
 */
export function getActiveContract(contracts = [], propertyId) {
  const matches = contracts.filter(
    (c) => c.property_id === propertyId && String(c.status).toLowerCase() === 'active'
  );
  if (matches.length === 0) return null;
  // Most recent start date first
  matches.sort((a, b) => String(b.start_date_ad || '').localeCompare(String(a.start_date_ad || '')));
  return matches[0];
}

/**
 * Return all ended / archived tenant contracts sorted most-recently-ended first.
 */
export function getArchivedContracts(contracts = []) {
  return contracts
    .filter((c) => String(c.status || 'Active').toLowerCase() === 'ended')
    .sort((a, b) => String(b.end_date_ad || '').localeCompare(String(a.end_date_ad || '')));
}

/**
 * Compute bill history summary for a specific contract (used in Archived Tenants history).
 */
export function getContractHistorySummary(contract, bills = [], payments = []) {
  if (!contract) return { billCount: 0, totalBilled: 0, totalPaid: 0, balance: 0 };
  const contractBills = bills.filter((b) => b.contract_id === contract.contract_id);
  const billIds = new Set(contractBills.map((b) => b.bill_id));
  const totalBilled = contractBills.reduce((s, b) => s + getBillCurrentCharges(b), 0);
  const totalPaid = getActivePayments(payments)
    .filter((p) => p.bill_id && billIds.has(p.bill_id))
    .reduce((s, p) => s + toNumber(p.amount_paid), 0);
  return {
    billCount: contractBills.length,
    totalBilled: Math.round(totalBilled * 100) / 100,
    totalPaid: Math.round(totalPaid * 100) / 100,
    balance: Math.round((totalBilled - totalPaid) * 100) / 100,
  };
}

/**
 * Compute status badge + figures for a single bill given all payments.
 */
export function getBillPaymentSummary(bill, payments = []) {
  const totalDue = getBillTotalDue(bill);
  const billPayments = getPaymentsForBill(payments, bill.bill_id, true);
  const paidOnBill = billPayments
    .filter((p) => !isVoided(p))
    .reduce((sum, p) => sum + toNumber(p.amount_paid), 0);
  const remaining = Math.round((totalDue - paidOnBill) * 100) / 100;

  let status = 'Pending';
  if (remaining < 0) status = 'Advance';
  else if (remaining === 0 && totalDue >= 0) status = 'Paid';
  else if (paidOnBill > 0 && remaining > 0) status = 'Partial';
  else status = 'Pending';

  return {
    totalDue,
    currentCharges: getBillCurrentCharges(bill),
    paidOnBill,
    remaining,
    status,
    payments: billPayments,
  };
}

/**
 * Compute dashboard snapshot for a selected BS month across all active properties.
 */
export function computeDashboardSnapshot({
  selectedMonthBs,
  properties = [],
  contracts = [],
  bills = [],
  payments = [],
}) {
  const activeProperties = properties.filter(
    (p) => String(p.status || 'Active').toLowerCase() !== 'archived'
  );
  const activePayments = getActivePayments(payments);

  let totalExpected = 0;
  let totalCollected = 0;
  let totalPending = 0;
  let totalAdvance = 0;
  let billedCount = 0;

  const propertyCards = activeProperties.map((property) => {
    const contract = getActiveContract(contracts, property.property_id);
    const monthBills = sortBillsChronologically(
      bills.filter(
        (b) => b.property_id === property.property_id && b.billing_month_bs === selectedMonthBs
      )
    );
    const bill = monthBills.length > 0 ? monthBills[monthBills.length - 1] : null;
    const overallBalance = computePropertyRunningBalance(property.property_id, bills, payments);

    // Unlinked payments recorded in this selected BS month for this property
    const unlinkedMonthPaid = activePayments
      .filter(
        (p) =>
          p.property_id === property.property_id &&
          !p.bill_id &&
          String(p.payment_date_bs || '').slice(0, 7) === selectedMonthBs
      )
      .reduce((sum, p) => sum + toNumber(p.amount_paid), 0);

    if (bill) {
      billedCount += 1;
      const summary = getBillPaymentSummary(bill, payments);
      // Include any unlinked payment in the displayed collected figure for this month
      const collected = summary.paidOnBill + unlinkedMonthPaid;
      const remaining = Math.round((summary.totalDue - collected) * 100) / 100;

      let status = 'Pending';
      if (remaining < 0) status = 'Advance';
      else if (remaining === 0) status = 'Paid';
      else if (collected > 0 && remaining > 0) status = 'Partial';

      totalExpected += Math.max(0, summary.totalDue);
      totalCollected += collected;
      if (remaining > 0) totalPending += remaining;
      if (remaining < 0) totalAdvance += Math.abs(remaining);

      return {
        property,
        contract,
        bill,
        status,
        hasBill: true,
        expected: summary.totalDue,
        collected,
        remaining,
        overallBalance,
        billSummary: summary,
      };
    }

    // No bill generated yet for selected month
    const expectedBase = toNumber(contract?.monthly_rent || property.default_rent);
    const estimatedFees =
      toNumber(property.default_water_fee) + toNumber(property.default_waste_fee);
    const estimatedTotal = expectedBase + estimatedFees;

    const priorDue = computePreviousDueForNewBill({
      propertyId: property.property_id,
      targetMonthBs: selectedMonthBs,
      bills,
      payments,
    });

    totalExpected += Math.max(0, estimatedTotal + Math.max(0, priorDue));
    totalCollected += unlinkedMonthPaid;

    let status = 'No Bill';
    if (overallBalance < 0) {
      status = 'Advance';
      totalAdvance += Math.abs(overallBalance);
    } else if (priorDue > 0) {
      status = 'Pending';
      totalPending += priorDue;
    }

    return {
      property,
      contract,
      bill: null,
      status,
      hasBill: false,
      expected: estimatedTotal,
      collected: unlinkedMonthPaid,
      remaining: priorDue,
      overallBalance,
      billSummary: null,
    };
  });

  // Also capture payments tied to bills in the selected month even for archived properties
  const archivedBillIds = new Set(
    bills
      .filter((b) => b.billing_month_bs === selectedMonthBs)
      .filter((b) => !activeProperties.some((p) => p.property_id === b.property_id))
      .map((b) => b.bill_id)
  );
  const archivedCollected = activePayments
    .filter((p) => p.bill_id && archivedBillIds.has(p.bill_id))
    .reduce((sum, p) => sum + toNumber(p.amount_paid), 0);

  return {
    totalExpected: Math.round(totalExpected * 100) / 100,
    totalCollected: Math.round((totalCollected + archivedCollected) * 100) / 100,
    totalPending: Math.round(totalPending * 100) / 100,
    totalAdvance: Math.round(totalAdvance * 100) / 100,
    billedCount,
    activePropertyCount: activeProperties.length,
    propertyCards,
  };
}

/**
 * Find active contracts expiring within `withinDays` days (or already past end_date_ad while still Active).
 */
export function getExpiringContracts(contracts = [], properties = [], getDaysUntil, withinDays = 30) {
  const propMap = new Map(properties.map((p) => [p.property_id, p]));
  return contracts
    .filter((c) => String(c.status || '').toLowerCase() === 'active' && c.end_date_ad)
    .map((c) => {
      const daysLeft = getDaysUntil(c.end_date_ad);
      return {
        ...c,
        property: propMap.get(c.property_id) || null,
        daysLeft,
      };
    })
    .filter((c) => Number.isFinite(c.daysLeft) && c.daysLeft <= withinDays)
    .sort((a, b) => a.daysLeft - b.daysLeft);
}

/**
 * Convert Settings tab rows [{ key, value }] into a clean object with defaults.
 */
export const DEFAULT_CONTRACT_CLAUSES = `1. The Tenant agrees to pay the monthly rent on or before the 5th day of each Nepali (Bikram Sambat) month.
2. Electricity, water, and waste management charges shall be paid separately based on actual meter reading and agreed monthly fees.
3. The Tenant shall maintain the premises in clean, safe, and good condition and promptly report any major structural damage to the Landlord.
4. No structural alterations, sub-letting, or unlawful activities are permitted on the premises without the Landlord's prior written consent.
5. Either party wishing to terminate this agreement prior to expiry shall provide at least 30 days' prior written notice.
6. The Security Deposit shall be refunded upon vacating the premises after deducting any unpaid rent, utility bills, or repair costs for damages beyond normal wear and tear.`;

export function settingsRowsToObject(rows = []) {
  const obj = {
    landlord_name: '',
    landlord_phone: '',
    landlord_address: '',
    default_elec_rate: '15',
    default_contract_clauses: DEFAULT_CONTRACT_CLAUSES,
  };
  for (const row of rows) {
    if (row && row.key) {
      obj[row.key] = row.value ?? '';
    }
  }
  return obj;
}

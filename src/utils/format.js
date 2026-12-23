/**
 * Currency, phone, ID, and WhatsApp message formatting utilities.
 */

export function toNumber(value, fallback = 0) {
  if (value === null || value === undefined || value === '') return fallback;
  const cleaned = String(value).replace(/,/g, '').trim();
  const num = Number(cleaned);
  return Number.isFinite(num) ? num : fallback;
}

/**
 * Format number with South Asian (Nepali/Indian) comma grouping.
 * e.g. 125000 -> "1,25,000", 12500.5 -> "12,500.5"
 */
export function formatSouthAsianNumber(value) {
  const num = toNumber(value, 0);
  const rounded = Math.round(num * 100) / 100;
  const isNeg = rounded < 0;
  const abs = Math.abs(rounded);
  const parts = abs.toString().split('.');
  const intPart = parts[0];
  const decPart = parts[1];

  let formattedInt = intPart;
  if (intPart.length > 3) {
    const lastThree = intPart.slice(-3);
    const remaining = intPart.slice(0, -3);
    const grouped = remaining.replace(/\B(?=(\d{2})+(?!\d))/g, ',');
    formattedInt = `${grouped},${lastThree}`;
  }

  const withDec = decPart ? `${formattedInt}.${decPart}` : formattedInt;
  return isNeg ? `-${withDec}` : withDec;
}

/**
 * Format currency in NPR (default "Rs. 1,25,000").
 */
export function formatNPR(value, options = {}) {
  const { showPlus = false, compactZero = false } = options;
  const num = toNumber(value, 0);
  const rounded = Math.round(num * 100) / 100;
  if (compactZero && rounded === 0) return 'Rs. 0';
  if (rounded < 0) return `-Rs. ${formatSouthAsianNumber(Math.abs(rounded))}`;
  const prefix = showPlus && rounded > 0 ? '+Rs. ' : 'Rs. ';
  return `${prefix}${formatSouthAsianNumber(rounded)}`;
}

/**
 * Convert number to readable words (South Asian system) for contracts if needed.
 */
export function sanitizePhone(phone) {
  return String(phone || '').replace(/[^\d+]/g, '');
}

/**
 * Format Nepali/international phone number for wa.me links.
 * 10-digit Nepali numbers starting with 97/98 get 977 prefix automatically.
 */
export function formatPhoneForWhatsApp(phone) {
  const digits = String(phone || '').replace(/\D/g, '');
  if (!digits) return '';
  if (digits.startsWith('977') && digits.length >= 12) return digits;
  if (digits.length === 10 && /^(97|98|96)/.test(digits)) return `977${digits}`;
  if (digits.startsWith('0') && digits.length === 11) return `977${digits.slice(1)}`;
  return digits;
}

/**
 * Generate a short readable unique ID with a prefix.
 */
export function generateId(prefix = 'ID') {
  const timePart = Date.now().toString(36).slice(-5).toUpperCase();
  const randPart = Math.random().toString(36).slice(2, 5).toUpperCase();
  return `${prefix}-${timePart}${randPart}`;
}

/**
 * Build a clear, parent-friendly WhatsApp text summary for a rent bill.
 */
export function buildWhatsAppBillText({
  bill,
  property,
  contract,
  paidOnBill = 0,
  remaining = 0,
  monthLabel = '',
  dualBillDate = '',
  settings = {},
  isReminder = false,
}) {
  const tenantName = contract?.tenant_name || 'Tenant';
  const propName = property?.name || 'Property';
  const landlord = settings?.landlord_name ? `\n— ${settings.landlord_name}` : '';
  const phoneNote = settings?.landlord_phone ? ` (${settings.landlord_phone})` : '';

  if (!bill) {
    const expectedRent = toNumber(contract?.monthly_rent || property?.default_rent, 0);
    const lines = [
      `Namaste ${tenantName},`,
      '',
      `Gentle rent reminder for *${propName}*`,
      monthLabel ? `Month: *${monthLabel}*` : '',
      expectedRent > 0 ? `Monthly Rent: *${formatNPR(expectedRent)}*` : '',
      remaining > 0 ? `Pending Balance: *${formatNPR(remaining)}*` : '',
      remaining < 0 ? `Advance Credit: *${formatNPR(Math.abs(remaining))}*` : '',
      '',
      'Please let us know once paid. Thank you!',
      `${landlord}${phoneNote}`,
    ];
    return lines.filter((l) => l !== undefined && l !== null).join('\n').trim();
  }

  const baseRent = toNumber(bill.base_rent);
  const prevUnit = toNumber(bill.elec_prev_unit);
  const currUnit = toNumber(bill.elec_curr_unit);
  const units = Math.max(0, currUnit - prevUnit);
  const elecRate = toNumber(bill.elec_rate);
  const elecTotal = toNumber(bill.elec_total);
  const water = toNumber(bill.water_fee);
  const waste = toNumber(bill.waste_fee);
  const other = toNumber(bill.other_charges);
  const adj = toNumber(bill.adjustments);
  const prevDue = toNumber(bill.previous_due);
  const totalDue = toNumber(bill.total_due);

  const lines = [
    `Namaste ${tenantName},`,
    '',
    isReminder
      ? `Rent reminder for *${propName}*`
      : `Here is your rent bill for *${propName}*`,
    `Month: *${monthLabel || bill.billing_month_bs}*`,
    dualBillDate ? `Bill Date: ${dualBillDate}` : '',
    `Bill No: ${bill.bill_id}`,
    '',
    '------------------',
    `Base Rent: ${formatNPR(baseRent)}`,
  ];

  if (elecTotal > 0 || currUnit > prevUnit) {
    lines.push(
      `Electricity (${prevUnit} -> ${currUnit} = ${units} units x Rs.${elecRate}): ${formatNPR(elecTotal)}`
    );
  }
  if (water > 0) lines.push(`Water Fee: ${formatNPR(water)}`);
  if (waste > 0) lines.push(`Waste Fee: ${formatNPR(waste)}`);
  if (other > 0) lines.push(`Other Charges: ${formatNPR(other)}`);
  if (adj !== 0) {
    const note = bill.adjustment_note ? ` (${bill.adjustment_note})` : '';
    lines.push(`Adjustment${note}: ${formatNPR(adj, { showPlus: true })}`);
  }
  if (prevDue > 0) {
    lines.push(`Previous Unpaid Due: ${formatNPR(prevDue)}`);
  } else if (prevDue < 0) {
    lines.push(`Advance Credit Applied: -${formatNPR(Math.abs(prevDue))}`);
  }

  lines.push('------------------');
  lines.push(`*Total Bill: ${formatNPR(totalDue)}*`);

  if (paidOnBill > 0) {
    lines.push(`Paid: ${formatNPR(paidOnBill)}`);
  }

  if (remaining > 0) {
    lines.push(`*Balance Due: ${formatNPR(remaining)}*`);
  } else if (remaining < 0) {
    lines.push(`*Advance Credit: ${formatNPR(Math.abs(remaining))}*`);
  } else {
    lines.push('*Status: PAID IN FULL*');
  }

  lines.push('');
  lines.push(
    remaining > 0
      ? 'Kindly clear the balance at your convenience. Thank you!'
      : 'Thank you for your payment!'
  );
  if (landlord) lines.push(`${landlord}${phoneNote}`);

  return lines.filter((l) => l !== '').join('\n');
}

export function buildWhatsAppUrl(phone, text) {
  const waPhone = formatPhoneForWhatsApp(phone);
  const encoded = encodeURIComponent(text || '');
  if (waPhone) {
    return `https://wa.me/${waPhone}?text=${encoded}`;
  }
  return `https://wa.me/?text=${encoded}`;
}

/**
 * Format phone number for Viber deep links (e.g. "+9779841234567").
 */
export function formatPhoneForViber(phone) {
  const intlDigits = formatPhoneForWhatsApp(phone);
  return intlDigits ? `+${intlDigits}` : '';
}

/**
 * Build a Viber deep link:
 * - With phone: opens direct chat with that contact (`viber://chat?number=%2B977...`)
 * - Without phone: opens Viber forward/share sheet with pre-filled text
 */
export function buildViberUrl(phone, text = '') {
  const viberPhone = formatPhoneForViber(phone);
  if (viberPhone) {
    return `viber://chat?number=${encodeURIComponent(viberPhone)}`;
  }
  return `viber://forward?text=${encodeURIComponent(text || '')}`;
}

/**
 * Open Viber for a tenant. When a phone number is present and message text is provided,
 * automatically copies the message text to clipboard because Viber's direct-chat link
 * does not reliably pre-fill the composer across Android/iOS/Desktop.
 */
export async function openViberContact(phone, text = '', onToast = null) {
  const viberPhone = formatPhoneForViber(phone);
  const trimmedText = String(text || '').trim();

  if (viberPhone && trimmedText) {
    let copied = false;
    try {
      if (navigator?.clipboard?.writeText) {
        await navigator.clipboard.writeText(trimmedText);
        copied = true;
      }
    } catch {
      copied = false;
    }
    if (copied) {
      onToast?.('Bill text copied! Opening Viber — paste & send.', 'success');
    } else {
      onToast?.('Opening Viber chat...', 'info');
    }
  } else if (!viberPhone) {
    onToast?.('Opening Viber to choose recipient...', 'info');
  }

  const url = buildViberUrl(phone, trimmedText);
  window.location.href = url;
}

export function isVoided(payment) {
  if (!payment) return false;
  const v = String(payment.voided ?? '').trim().toUpperCase();
  return v === 'TRUE' || v === '1' || v === 'YES';
}

export function extractSheetId(input) {
  const trimmed = String(input || '').trim();
  if (!trimmed) return '';
  const match = trimmed.match(/\/spreadsheets\/d\/([a-zA-Z0-9-_]+)/);
  return match ? match[1] : trimmed;
}

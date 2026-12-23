/**
 * Client-side PDF generation for itemized Rent Bills and formal Rental Agreements using jsPDF.
 */

import { jsPDF } from 'jspdf';
import { formatNPR, toNumber, isVoided } from './format';
import { getBillCurrentCharges, getBillTotalDue, DEFAULT_CONTRACT_CLAUSES } from './ledger';

const BRAND = [4, 120, 87]; // Emerald #047857
const DARK = [15, 23, 42]; // Slate 900
const MUTED = [100, 116, 139]; // Slate 500
const BORDER = [226, 232, 240]; // Slate 200
const LIGHT_BG = [248, 250, 252]; // Slate 50

function drawDivider(doc, x1, x2, y, color = BORDER) {
  doc.setDrawColor(...color);
  doc.setLineWidth(0.3);
  doc.line(x1, y, x2, y);
}

function pdfToFile(doc, filename) {
  const blob = doc.output('blob');
  let file = null;
  try {
    file = new File([blob], filename, { type: 'application/pdf' });
  } catch {
    file = null;
  }
  return { doc, blob, file, filename };
}

export function slugify(text) {
  return String(text || 'document')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 40) || 'document';
}

/**
 * Generate a crisp, printable A4 Rent Bill / Receipt PDF.
 */
export function generateBillPdf({
  bill,
  property,
  contract,
  tenant = null,
  payments = [],
  settings = {},
  monthLabel = '',
  dualBillDate = '',
  formatDualDateFn = (ad, bs) => bs || ad || '',
}) {
  const doc = new jsPDF({ unit: 'mm', format: 'a4' });
  const pageW = 210;
  const margin = 16;
  const contentW = pageW - margin * 2;

  const activePayments = payments.filter((p) => !isVoided(p));
  const paidOnBill = activePayments.reduce((s, p) => s + toNumber(p.amount_paid), 0);
  const currentCharges = getBillCurrentCharges(bill);
  const prevDue = toNumber(bill.previous_due);
  const totalDue = getBillTotalDue(bill);
  const remaining = Math.round((totalDue - paidOnBill) * 100) / 100;

  let statusLabel = 'PENDING';
  let statusColor = [185, 28, 28]; // Red
  let statusBg = [254, 242, 242];
  if (remaining < 0) {
    statusLabel = 'ADVANCE';
    statusColor = [29, 78, 216]; // Blue
    statusBg = [239, 246, 255];
  } else if (remaining === 0) {
    statusLabel = 'PAID';
    statusColor = [4, 120, 87]; // Green
    statusBg = [236, 253, 245];
  } else if (paidOnBill > 0) {
    statusLabel = 'PARTIAL';
    statusColor = [180, 83, 9]; // Amber
    statusBg = [255, 251, 235];
  }

  // Top emerald accent bar
  doc.setFillColor(...BRAND);
  doc.rect(0, 0, pageW, 6, 'F');

  // Header left: Landlord info
  let y = 20;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(20);
  doc.setTextColor(...DARK);
  doc.text('RENT BILL / RECEIPT', margin, y);

  y += 6.5;
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(10);
  doc.setTextColor(...MUTED);
  const landlordLine = settings.landlord_name || 'Property Management';
  doc.text(landlordLine, margin, y);
  if (settings.landlord_address) {
    y += 4.8;
    doc.text(settings.landlord_address, margin, y);
  }
  if (settings.landlord_phone) {
    y += 4.8;
    doc.text(`Phone: ${settings.landlord_phone}`, margin, y);
  }

  // Header right: Status pill & Bill ID
  doc.setFillColor(...statusBg);
  doc.roundedRect(pageW - margin - 34, 13, 34, 9, 2, 2, 'F');
  doc.setDrawColor(...statusColor);
  doc.setLineWidth(0.35);
  doc.roundedRect(pageW - margin - 34, 13, 34, 9, 2, 2, 'S');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9.5);
  doc.setTextColor(...statusColor);
  doc.text(statusLabel, pageW - margin - 17, 19, { align: 'center' });

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9);
  doc.setTextColor(...DARK);
  doc.text(`Bill No: ${bill.bill_id}`, pageW - margin, 28, { align: 'right' });
  doc.setFont('helvetica', 'normal');
  doc.setTextColor(...MUTED);
  doc.text(`Date: ${dualBillDate || bill.bill_date_bs || bill.bill_date_ad}`, pageW - margin, 33, {
    align: 'right',
  });

  // Info box
  y = Math.max(y + 10, 42);
  doc.setFillColor(...LIGHT_BG);
  doc.setDrawColor(...BORDER);
  doc.setLineWidth(0.3);
  doc.roundedRect(margin, y, contentW, 28, 2.5, 2.5, 'FD');

  const colMid = margin + contentW / 2 + 4;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8);
  doc.setTextColor(...MUTED);
  doc.text('BILLED TO (TENANT)', margin + 5, y + 6.5);
  doc.text('PROPERTY & PERIOD', colMid, y + 6.5);

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11.5);
  doc.setTextColor(...DARK);
  doc.text(contract?.tenant_name || tenant?.full_name || 'Tenant', margin + 5, y + 13);
  doc.text(property?.name || 'Property', colMid, y + 13);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9.2);
  doc.setTextColor(...MUTED);
  const bizName = tenant?.business_name || contract?.business_name || '';
  const billTenantPhone = contract?.tenant_phone || tenant?.phone || '';
  if (bizName) {
    doc.text(String(bizName).slice(0, 42), margin + 5, y + 18.5);
    if (billTenantPhone) {
      doc.text(`Phone: ${billTenantPhone}`, margin + 5, y + 23.8);
    }
  } else if (billTenantPhone) {
    doc.text(`Phone: ${billTenantPhone}`, margin + 5, y + 19);
  }
  if (property?.address) {
    doc.text(String(property.address).slice(0, 45), colMid, y + 19);
  }
  doc.setFont('helvetica', 'bold');
  doc.setTextColor(...BRAND);
  doc.text(`Month: ${monthLabel || bill.billing_month_bs}`, colMid, y + 24.5);

  // Itemized Charges Table
  y += 38;
  doc.setFillColor(...DARK);
  doc.rect(margin, y, contentW, 9, 'F');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9);
  doc.setTextColor(255, 255, 255);
  doc.text('DESCRIPTION', margin + 4, y + 6);
  doc.text('DETAILS', margin + 92, y + 6);
  doc.text('AMOUNT (NPR)', pageW - margin - 4, y + 6, { align: 'right' });

  y += 9;
  const rows = [];
  rows.push({
    label: 'Monthly Base Rent',
    detail: monthLabel || bill.billing_month_bs,
    amount: toNumber(bill.base_rent),
  });

  const prevU = toNumber(bill.elec_prev_unit);
  const currU = toNumber(bill.elec_curr_unit);
  const units = Math.max(0, currU - prevU);
  const rate = toNumber(bill.elec_rate);
  const elecTotal = toNumber(bill.elec_total);
  if (elecTotal > 0 || currU > prevU || rate > 0) {
    rows.push({
      label: 'Electricity Charge',
      detail: `${prevU} to ${currU} (${units} units x Rs. ${rate})`,
      amount: elecTotal,
    });
  }

  if (toNumber(bill.water_fee) > 0) {
    rows.push({ label: 'Water Fee', detail: 'Monthly charge', amount: toNumber(bill.water_fee) });
  }
  if (toNumber(bill.waste_fee) > 0) {
    rows.push({ label: 'Waste Management Fee', detail: 'Monthly charge', amount: toNumber(bill.waste_fee) });
  }
  if (toNumber(bill.other_charges) > 0) {
    rows.push({ label: 'Other Charges', detail: '', amount: toNumber(bill.other_charges) });
  }
  if (toNumber(bill.adjustments) !== 0) {
    rows.push({
      label: toNumber(bill.adjustments) < 0 ? 'Adjustment / Deduction' : 'Adjustment / Addition',
      detail: bill.adjustment_note || '',
      amount: toNumber(bill.adjustments),
    });
  }

  rows.forEach((row, idx) => {
    if (idx % 2 === 1) {
      doc.setFillColor(...LIGHT_BG);
      doc.rect(margin, y, contentW, 9.5, 'F');
    }
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(9.5);
    doc.setTextColor(...DARK);
    doc.text(row.label, margin + 4, y + 6.2);
    doc.setTextColor(...MUTED);
    doc.setFontSize(8.5);
    doc.text(String(row.detail || '').slice(0, 36), margin + 92, y + 6.2);
    doc.setTextColor(...DARK);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9.5);
    const amtText =
      row.amount < 0
        ? `-${formatNPR(Math.abs(row.amount))}`
        : formatNPR(row.amount);
    doc.text(amtText, pageW - margin - 4, y + 6.2, { align: 'right' });
    y += 9.5;
    drawDivider(doc, margin, pageW - margin, y);
  });

  // Totals summary right-aligned box
  y += 6;
  const sumX = margin + contentW - 86;
  const sumW = 86;

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9.5);
  doc.setTextColor(...MUTED);
  doc.text('This Month Charges', sumX, y + 4);
  doc.setTextColor(...DARK);
  doc.setFont('helvetica', 'bold');
  doc.text(formatNPR(currentCharges), pageW - margin - 4, y + 4, { align: 'right' });
  y += 7;

  doc.setFont('helvetica', 'normal');
  doc.setTextColor(...MUTED);
  doc.text(prevDue < 0 ? 'Advance Credit Applied' : 'Previous Unpaid Due', sumX, y + 4);
  doc.setTextColor(prevDue < 0 ? 29 : prevDue > 0 ? 185 : 15, prevDue < 0 ? 78 : prevDue > 0 ? 28 : 23, prevDue < 0 ? 216 : prevDue > 0 ? 28 : 42);
  doc.setFont('helvetica', 'bold');
  doc.text(formatNPR(prevDue), pageW - margin - 4, y + 4, { align: 'right' });
  y += 8;

  doc.setFillColor(...LIGHT_BG);
  doc.setDrawColor(...BORDER);
  doc.roundedRect(sumX - 4, y - 1, sumW + 4, 10, 1.5, 1.5, 'FD');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11);
  doc.setTextColor(...DARK);
  doc.text('Total Due', sumX, y + 5.8);
  doc.text(formatNPR(totalDue), pageW - margin - 4, y + 5.8, { align: 'right' });
  y += 12;

  if (paidOnBill > 0) {
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(9.5);
    doc.setTextColor(...BRAND);
    doc.text('Less: Payments Received', sumX, y + 3);
    doc.setFont('helvetica', 'bold');
    doc.text(`-${formatNPR(paidOnBill)}`, pageW - margin - 4, y + 3, { align: 'right' });
    y += 8;
  }

  // Final balance banner
  doc.setFillColor(...statusBg);
  doc.setDrawColor(...statusColor);
  doc.setLineWidth(0.4);
  doc.roundedRect(sumX - 4, y - 1, sumW + 4, 12, 2, 2, 'FD');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11);
  doc.setTextColor(...statusColor);
  doc.text(
    remaining < 0 ? 'Advance Credit' : remaining === 0 ? 'Balance Due' : 'Balance Due',
    sumX,
    y + 6.8
  );
  doc.setFontSize(12);
  doc.text(
    remaining < 0 ? formatNPR(Math.abs(remaining)) : formatNPR(remaining),
    pageW - margin - 4,
    y + 6.8,
    { align: 'right' }
  );

  // Payment history section if any active payments exist
  y += 22;
  if (activePayments.length > 0) {
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(10);
    doc.setTextColor(...DARK);
    doc.text('PAYMENTS RECEIVED', margin, y);
    y += 4;
    drawDivider(doc, margin, pageW - margin, y, DARK);
    y += 6;

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8.2);
    doc.setTextColor(...MUTED);
    doc.text('DATE', margin + 2, y);
    doc.text('MODE', margin + 62, y);
    doc.text('NOTES', margin + 98, y);
    doc.text('AMOUNT', pageW - margin - 2, y, { align: 'right' });
    y += 3;
    drawDivider(doc, margin, pageW - margin, y);
    y += 5.5;

    activePayments.forEach((p) => {
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(9);
      doc.setTextColor(...DARK);
      doc.text(formatDualDateFn(p.payment_date_ad, p.payment_date_bs), margin + 2, y);
      doc.text(p.payment_mode || '-', margin + 62, y);
      doc.setTextColor(...MUTED);
      doc.text(String(p.notes || '-').slice(0, 28), margin + 98, y);
      doc.setTextColor(...BRAND);
      doc.setFont('helvetica', 'bold');
      doc.text(formatNPR(p.amount_paid), pageW - margin - 2, y, { align: 'right' });
      y += 6.5;
    });
  }

  // Footer
  const footerY = 272;
  drawDivider(doc, margin, pageW - margin, footerY - 18);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.setTextColor(...MUTED);
  doc.text('Thank you for your timely payment!', margin, footerY - 10);
  doc.text('Authorized Signature', pageW - margin - 4, footerY - 2, { align: 'right' });
  doc.setDrawColor(...MUTED);
  doc.line(pageW - margin - 48, footerY - 6.5, pageW - margin, footerY - 6.5);

  doc.setFontSize(7.5);
  doc.setTextColor(148, 163, 184);
  doc.text('Generated with GharBhada Rent Manager', pageW / 2, 286, { align: 'center' });

  const filename = `rent-bill-${slugify(property?.name)}-${bill.billing_month_bs}.pdf`;
  return pdfToFile(doc, filename);
}

/**
 * Generate a formal, ready-to-sign A4 Rental Agreement PDF.
 */
export function generateContractPdf({
  contract,
  property,
  tenant = null,
  settings = {},
  formatDualDateFn = (ad, bs) => bs || ad || '',
}) {
  const doc = new jsPDF({ unit: 'mm', format: 'a4' });
  const pageW = 210;
  const pageH = 297;
  const margin = 18;
  const contentW = pageW - margin * 2;
  let y = 18;

  const ensureSpace = (needed = 20) => {
    if (y + needed > pageH - 22) {
      doc.addPage();
      y = 20;
    }
  };

  // Top accent bar
  doc.setFillColor(...BRAND);
  doc.rect(0, 0, pageW, 5, 'F');

  // Title
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(19);
  doc.setTextColor(...DARK);
  doc.text('RENTAL AGREEMENT', pageW / 2, y + 6, { align: 'center' });

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9.5);
  doc.setTextColor(...MUTED);
  const refLine = contract.contract_id
    ? `Agreement Ref: ${contract.contract_id}`
    : 'Property Tenancy Contract';
  doc.text(refLine, pageW / 2, y + 12, { align: 'center' });

  y += 18;
  drawDivider(doc, margin, pageW - margin, y, BRAND);
  y += 9;

  // Intro paragraph
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(10);
  doc.setTextColor(...DARK);
  const startDual = formatDualDateFn(contract.start_date_ad, contract.start_date_bs);
  const endDual = formatDualDateFn(contract.end_date_ad, contract.end_date_bs);
  const intro = `This Rental Agreement is made and entered into effective from ${startDual} between the Landlord (First Party) and the Tenant (Second Party) described below.`;
  const introLines = doc.splitTextToSize(intro, contentW);
  doc.text(introLines, margin, y);
  y += introLines.length * 5.4 + 4;

  // Parties two-column box
  const boxH = 34;
  const halfW = (contentW - 6) / 2;

  doc.setFillColor(...LIGHT_BG);
  doc.setDrawColor(...BORDER);
  doc.roundedRect(margin, y, halfW, boxH, 2, 2, 'FD');
  doc.roundedRect(margin + halfW + 6, y, halfW, boxH, 2, 2, 'FD');

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8);
  doc.setTextColor(...BRAND);
  doc.text('LANDLORD (FIRST PARTY)', margin + 4, y + 6.5);
  doc.text('TENANT (SECOND PARTY)', margin + halfW + 10, y + 6.5);

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11);
  doc.setTextColor(...DARK);
  doc.text(settings.landlord_name || '__________________________', margin + 4, y + 13.5);
  doc.text(contract.tenant_name || '__________________________', margin + halfW + 10, y + 13.5);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  doc.setTextColor(...MUTED);
  const landlordAddrLines = doc.splitTextToSize(
    settings.landlord_address || 'Address: ____________________',
    halfW - 8
  );
  doc.text(landlordAddrLines.slice(0, 2), margin + 4, y + 20);
  doc.text(`Phone: ${settings.landlord_phone || '______________'}`, margin + 4, y + 30);

  const contractBiz = tenant?.business_name || contract.business_name || '';
  doc.text(`Phone: ${contract.tenant_phone || tenant?.phone || '______________'}`, margin + halfW + 10, y + 20);
  if (contractBiz) {
    doc.text(`Business: ${String(contractBiz).slice(0, 34)}`, margin + halfW + 10, y + 25.5);
    doc.text(`Property: ${property?.name || contract.property_name || '-'}`, margin + halfW + 10, y + 30.8);
  } else {
    doc.text(`Property: ${property?.name || contract.property_name || '-'}`, margin + halfW + 10, y + 26);
  }

  y += boxH + 8;

  // Property & Key Commercial Terms table
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10.5);
  doc.setTextColor(...DARK);
  doc.text('1. PREMISES & FINANCIAL SUMMARY', margin, y);
  y += 3.5;
  drawDivider(doc, margin, pageW - margin, y, DARK);
  y += 2;

  const summaryRows = [
    ['Premises / Property', property?.name || contract.property_name || '-'],
    ['Address / Location', property?.address || contract.property_address || '-'],
    ['Floor Area', property?.area_sqft || contract.area_sqft ? `${property?.area_sqft || contract.area_sqft} sq. ft.` : '-'],
    ['Contract Start Date', startDual || '-'],
    ['Contract End Date', endDual || '-'],
    ['Monthly Rent', formatNPR(contract.monthly_rent)],
    ['Security Deposit', formatNPR(contract.security_deposit)],
  ];

  if (property?.default_water_fee || property?.default_waste_fee) {
    summaryRows.push([
      'Standard Monthly Fees',
      `Water: ${formatNPR(property?.default_water_fee || 0)}   |   Waste: ${formatNPR(property?.default_waste_fee || 0)}`,
    ]);
  }

  summaryRows.forEach(([label, val], i) => {
    if (i % 2 === 0) {
      doc.setFillColor(...LIGHT_BG);
      doc.rect(margin, y, contentW, 8.2, 'F');
    }
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9.2);
    doc.setTextColor(...MUTED);
    doc.text(label, margin + 4, y + 5.6);
    doc.setFont('helvetica', 'bold');
    doc.setTextColor(...DARK);
    doc.text(String(val), margin + 62, y + 5.6);
    y += 8.2;
    drawDivider(doc, margin, pageW - margin, y);
  });

  // Terms & Conditions
  y += 10;
  ensureSpace(24);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10.5);
  doc.setTextColor(...DARK);
  doc.text('2. TERMS & CONDITIONS', margin, y);
  y += 3.5;
  drawDivider(doc, margin, pageW - margin, y, DARK);
  y += 6.5;

  const clausesText =
    (settings.default_contract_clauses && settings.default_contract_clauses.trim()) ||
    DEFAULT_CONTRACT_CLAUSES;

  const clauseLines = clausesText.split(/\r?\n/).filter((l) => l.trim().length > 0);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9.5);
  doc.setTextColor(...DARK);

  clauseLines.forEach((line) => {
    const wrapped = doc.splitTextToSize(line.trim(), contentW - 4);
    ensureSpace(wrapped.length * 5.2 + 4);
    doc.text(wrapped, margin + 2, y);
    y += wrapped.length * 5 + 3.2;
  });

  // Custom agreement notes
  if (contract.terms_notes && contract.terms_notes.trim()) {
    y += 4;
    ensureSpace(22);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(10.5);
    doc.setTextColor(...DARK);
    doc.text('3. ADDITIONAL AGREED TERMS / NOTES', margin, y);
    y += 3.5;
    drawDivider(doc, margin, pageW - margin, y, DARK);
    y += 6.5;

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(9.5);
    doc.setTextColor(...DARK);
    const noteLines = doc.splitTextToSize(contract.terms_notes.trim(), contentW - 4);
    noteLines.forEach((ln) => {
      ensureSpace(6);
      doc.text(ln, margin + 2, y);
      y += 5.2;
    });
  }

  // Signature block
  ensureSpace(68);
  y += 12;
  doc.setFont('helvetica', 'italic');
  doc.setFontSize(9.2);
  doc.setTextColor(...MUTED);
  doc.text(
    'IN WITNESS WHEREOF, both parties have read, understood, and voluntarily signed this Rental Agreement on the date mentioned above.',
    margin,
    y,
    { maxWidth: contentW }
  );

  y += 24;
  const sigColW = (contentW - 20) / 2;

  // Landlord & Tenant lines
  doc.setDrawColor(...DARK);
  doc.setLineWidth(0.35);
  doc.line(margin, y, margin + sigColW, y);
  doc.line(margin + sigColW + 20, y, pageW - margin, y);

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9.5);
  doc.setTextColor(...DARK);
  doc.text('Landlord Signature', margin, y + 5.5);
  doc.text('Tenant Signature', margin + sigColW + 20, y + 5.5);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.8);
  doc.setTextColor(...MUTED);
  doc.text(`Name: ${settings.landlord_name || '__________________'}`, margin, y + 10.5);
  doc.text(`Name: ${contract.tenant_name || '__________________'}`, margin + sigColW + 20, y + 10.5);
  doc.text('Date: __________________', margin, y + 15.5);
  doc.text('Date: __________________', margin + sigColW + 20, y + 15.5);

  // Witnesses
  y += 30;
  doc.setDrawColor(...MUTED);
  doc.setLineWidth(0.25);
  doc.line(margin, y, margin + sigColW, y);
  doc.line(margin + sigColW + 20, y, pageW - margin, y);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.setTextColor(...MUTED);
  doc.text('Witness 1 (Name & Signature)', margin, y + 5);
  doc.text('Witness 2 (Name & Signature)', margin + sigColW + 20, y + 5);

  // Footer
  doc.setFontSize(7.5);
  doc.setTextColor(148, 163, 184);
  doc.text('Generated with GharBhada Rent Manager', pageW / 2, pageH - 10, { align: 'center' });

  const filename = `rental-agreement-${slugify(contract.tenant_name)}-${slugify(property?.name || contract.property_name)}.pdf`;
  return pdfToFile(doc, filename);
}

/**
 * Trigger a browser download of a PDF result.
 */
export function downloadPdfResult(pdfResult) {
  pdfResult.doc.save(pdfResult.filename);
}

/**
 * Share a PDF file natively via Web Share API (mobile WhatsApp/Files/etc.)
 * Returns { shared: boolean, fallbackNeeded: boolean, cancelled: boolean }
 */
export async function sharePdfFile(pdfResult, { title, text }) {
  try {
    if (
      typeof navigator !== 'undefined' &&
      navigator.share &&
      pdfResult.file &&
      (!navigator.canShare || navigator.canShare({ files: [pdfResult.file] }))
    ) {
      await navigator.share({
        files: [pdfResult.file],
        title,
        text,
      });
      return { shared: true, fallbackNeeded: false, cancelled: false };
    }
    return { shared: false, fallbackNeeded: true, cancelled: false };
  } catch (err) {
    if (err?.name === 'AbortError') {
      return { shared: false, fallbackNeeded: false, cancelled: true };
    }
    return { shared: false, fallbackNeeded: true, cancelled: false };
  }
}

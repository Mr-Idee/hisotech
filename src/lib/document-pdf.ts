import { calculateDocumentTotals, formatNgn, hasInstallationChargeLine } from './solar';
import { amountInNairaWords } from './currency-words';
import type { BankDetails, LineItem } from './types';
import type { jsPDF } from 'jspdf';

export interface DocumentPdfData {
  type: 'quote' | 'invoice';
  documentCode: string;
  customerName: string;
  location: string;
  phone: string;
  email: string;
  refCode: string;
  showEnquiryRef?: boolean;
  issuedDate: string;
  dueDate: string;
  validUntil: string;
  status: string;
  scope: string;
  terms: string;
  note: string;
  discountNgn: number;
  includeDiscount?: boolean;
  taxPercent: number;
  includeTax?: boolean;
  includeInstallation?: boolean;
  deficitNgn?: number;
  includeDeduction?: boolean;
  deductionReason?: string;
  items: LineItem[];
  bankDetails?: BankDetails;
  logoDataUrl?: string;
}

let carlitoFontDataPromise: Promise<[string, string]> | null = null;

async function fetchFontAsBase64(path: string): Promise<string> {
  const response = await fetch(path);
  if (!response.ok) throw new Error('The Carlito font could not be loaded for the PDF.');

  const bytes = new Uint8Array(await response.arrayBuffer());
  let binary = '';
  for (let offset = 0; offset < bytes.length; offset += 0x8000) {
    binary += String.fromCharCode(...bytes.subarray(offset, offset + 0x8000));
  }
  return btoa(binary);
}

function loadCarlitoFontData(): Promise<[string, string]> {
  if (!carlitoFontDataPromise) {
    carlitoFontDataPromise = Promise.all([
      fetchFontAsBase64('/assets/fonts/Carlito-Regular.ttf'),
      fetchFontAsBase64('/assets/fonts/Carlito-Bold.ttf'),
    ]).catch((error: unknown) => {
      carlitoFontDataPromise = null;
      throw error;
    });
  }
  return carlitoFontDataPromise;
}

async function registerCarlitoFonts(pdf: jsPDF): Promise<string> {
  if (typeof window === 'undefined') return 'helvetica';

  const [regular, bold] = await loadCarlitoFontData();
  pdf.addFileToVFS('Carlito-Regular.ttf', regular);
  pdf.addFileToVFS('Carlito-Bold.ttf', bold);
  pdf.addFont('Carlito-Regular.ttf', 'Carlito', 'normal');
  pdf.addFont('Carlito-Bold.ttf', 'Carlito', 'bold');
  return 'Carlito';
}

function printableText(value: string): string {
  return value
    .replace(/₦/g, 'NGN ')
    .replace(/[–—]/g, '-')
    .replace(/[·•]/g, '|')
    .replace(/[’‘]/g, "'")
    .replace(/[“”]/g, '"')
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^\x20-\x7E]/g, '');
}

function titleCase(value: string): string {
  return value.replace(/\b([a-z])/g, (_match, letter: string) => letter.toUpperCase());
}

export async function createDocumentPdf(data: DocumentPdfData): Promise<Blob> {
  const { jsPDF } = await import('jspdf');
  const pdf = new jsPDF({ format: 'a4', unit: 'mm' });
  const fontFamily = await registerCarlitoFonts(pdf);
  const pageWidth = pdf.internal.pageSize.getWidth();
  const pageHeight = pdf.internal.pageSize.getHeight();
  const left = 10;
  const right = pageWidth - 10;
  const width = right - left;
  let y = 16;
  // jsPDF uses points, so 2 CSS pixels at 96 dpi is a 1.5-point increase.
  const setPdfFontSize = (sizeInPoints: number) => pdf.setFontSize(sizeInPoints + 1.5);
  const setPdfItemFontSize = (sizeInPoints: number) => pdf.setFontSize(sizeInPoints + 2.25);

  const ensureSpace = (height: number) => {
    if (y + height > pageHeight - 18) {
      pdf.addPage();
      y = 16;
    }
  };

  pdf.setFillColor(214, 31, 38);
  pdf.rect(0, 0, pageWidth, 4, 'F');
  pdf.setTextColor(8, 30, 62);
  pdf.setFont(fontFamily, 'bold');
  setPdfFontSize(18);
  if (data.logoDataUrl) pdf.addImage(data.logoDataUrl, 'PNG', left, y - 2, 12, 12);
  const brandLeft = data.logoDataUrl ? left + 15 : left;
  pdf.text('HI-SOTECH', brandLeft, y + 3);
  pdf.setFont(fontFamily, 'normal');
  pdf.setTextColor(90, 101, 118);
  setPdfFontSize(8);
  pdf.text('Solar Inverter Co. Ltd | No. 5 Adamu Fika St, Life Camp, Abuja', brandLeft, y + 9);

  const isInvoice = data.type === 'invoice';
  pdf.setTextColor(214, 31, 38);
  pdf.setFont(fontFamily, 'bold');
  setPdfFontSize(8);
  pdf.text(isInvoice ? 'COMMERCIAL DOCUMENT' : 'TECHNICAL PROPOSAL', right, y + 2, { align: 'right' });
  pdf.setTextColor(8, 30, 62);
  setPdfFontSize(16);
  pdf.text(isInvoice ? 'INVOICE' : 'QUOTATION', right, y + 10, { align: 'right' });
  y += 20;

  pdf.setDrawColor(220, 225, 232);
  pdf.line(left, y, right, y);
  y += 6;

  pdf.setTextColor(110, 120, 134);
  pdf.setFont(fontFamily, 'bold');
  setPdfFontSize(8);
  pdf.text('PREPARED FOR', left, y);
  pdf.text('DOCUMENT DETAILS', right, y, { align: 'right' });
  y += 5;

  pdf.setTextColor(8, 30, 62);
  setPdfFontSize(11);
  pdf.text(printableText(data.customerName), left, y);
  setPdfFontSize(8);
  pdf.setFont(fontFamily, 'normal');
  const details = [
    data.location,
    [data.phone, data.email].filter(Boolean).join(' | '),
  ].filter(Boolean);
  let customerY = y + 5;
  for (const detail of details) {
    pdf.text(pdf.splitTextToSize(printableText(detail), 88), left, customerY);
    customerY += 4;
  }
  const detailsLeft = right - 48;
  const detailRows = [
    ...(data.showEnquiryRef !== false ? [['Reference', data.refCode]] : []),
    ['Issued', data.issuedDate],
    [isInvoice ? 'Payment due' : 'Valid until', isInvoice ? data.dueDate : data.validUntil],
    ['Status', data.status],
  ];
  let detailsY = y;
  for (const [label, value] of detailRows) {
    const labelText = `${label}:`;
    pdf.setFont(fontFamily, 'bold');
    pdf.text(labelText, detailsLeft, detailsY);
    pdf.setFont(fontFamily, 'normal');
    const valueWidth = right - detailsLeft - pdf.getTextWidth(labelText) - 3;
    const valueLines = pdf.splitTextToSize(printableText(value), Math.max(valueWidth, 10)) as string[];
    pdf.text(valueLines, right, detailsY, { align: 'right' });
    detailsY += Math.max(1, valueLines.length) * 4.5;
  }
  y = Math.max(customerY, detailsY) + 3;

  if (data.scope) {
    pdf.setFillColor(247, 248, 250);
    pdf.setDrawColor(220, 225, 232);
    pdf.setFont(fontFamily, 'bold');
    setPdfFontSize(9);
    const scopeLines = pdf.splitTextToSize(`Scope: ${titleCase(printableText(data.scope))}`, width - 10) as string[];
    const scopeHeight = scopeLines.length * 4.5 + 7;
    ensureSpace(scopeHeight);
    pdf.roundedRect(left, y, width, scopeHeight, 2, 2, 'FD');
    pdf.setTextColor(55, 65, 81);
    scopeLines.forEach((line, index) => {
      const lineY = y + 5 + index * 4.5;
      pdf.text(line, left + 5, lineY);
      pdf.setDrawColor(55, 65, 81);
      pdf.setLineWidth(0.2);
      pdf.line(left + 5, lineY + 0.6, left + 5 + pdf.getTextWidth(line), lineY + 0.6);
    });
    y += scopeHeight + 5;
  }

  const columns = { number: left, description: left + 11, qty: left + 86, unit: right - 50, amount: right };
  const descriptionWidth = columns.qty - columns.description - 4;
  const drawTableHeader = () => {
    ensureSpace(10);
    pdf.setFillColor(8, 30, 62);
    pdf.rect(left, y, width, 8, 'F');
    pdf.setTextColor(255, 255, 255);
    pdf.setFont(fontFamily, 'bold');
    setPdfFontSize(7);
    pdf.text('NO.', columns.number + 2, y + 5.3);
    pdf.text('DESCRIPTION', columns.description, y + 5.3);
    pdf.text('QTY', columns.qty, y + 5.3, { align: 'right' });
    pdf.text('UNIT PRICE', columns.unit, y + 5.3, { align: 'right' });
    pdf.text('AMOUNT', columns.amount - 2, y + 5.3, { align: 'right' });
    y += 8;
  };
  drawTableHeader();

  const printableItems = data.includeInstallation === false
    ? data.items.filter((item) => !hasInstallationChargeLine([item]))
    : data.items;
  printableItems.forEach((item, index) => {
    const itemDescription = hasInstallationChargeLine([item])
      ? item.description.replace(/\s*\(20% of priced items(?: after discount)?\)/i, '')
      : item.description;
    const itemLabel = item.sku === 'CUSTOM' || hasInstallationChargeLine([item])
      ? itemDescription
      : `${itemDescription} | ${item.sku} | ${item.unit}`;
    const description = pdf.splitTextToSize(printableText(itemLabel), descriptionWidth) as string[];
    const rowHeight = Math.max(10, description.length * 4.5 + 4);
    if (y + rowHeight > pageHeight - 24) {
      pdf.addPage();
      y = 16;
      drawTableHeader();
    }
    pdf.setDrawColor(225, 229, 235);
    pdf.line(left, y + rowHeight, right, y + rowHeight);
    pdf.setTextColor(100, 110, 122);
    pdf.setFont(fontFamily, 'normal');
    setPdfItemFontSize(7);
    pdf.text(String(index + 1).padStart(2, '0'), columns.number + 2, y + 5);
    pdf.setTextColor(31, 41, 55);
    pdf.setFont(fontFamily, 'bold');
    setPdfItemFontSize(9);
    pdf.text(description, columns.description, y + 5);
    pdf.setFont(fontFamily, 'normal');
    setPdfItemFontSize(9);
    pdf.text(String(item.qty), columns.qty, y + 5.5, { align: 'right' });
    pdf.text(
      printableText(item.isTbd ? 'TBD' : formatNgn(item.unitPriceNgn)).replace('₦', 'NGN '),
      columns.unit,
      y + 5.5,
      { align: 'right' }
    );
    pdf.setFont(fontFamily, 'bold');
    setPdfItemFontSize(9);
    pdf.text(
      printableText(item.isTbd ? 'To Be Determined' : formatNgn(item.qty * item.unitPriceNgn)).replace('₦', 'NGN '),
      columns.amount - 2,
      y + 5.5,
      { align: 'right' }
    );
    y += rowHeight;
  });

  const totals = calculateDocumentTotals(
    data.items,
    data.includeDiscount === false ? 0 : data.discountNgn,
    data.includeTax === false ? 0 : data.taxPercent,
    data.includeInstallation ?? hasInstallationChargeLine(data.items),
    data.deficitNgn ?? 0,
    data.includeDeduction === true,
    data.deductionReason ?? ''
  );
  const totalsWidth = 72;
  const totalsLeft = right - totalsWidth;
  const totalRows: { label: string; amount: string; detail?: string }[] = [
    { label: 'Subtotal', amount: formatNgn(totals.subtotal) },
    ...(totals.deduction > 0
      ? [{
          label: 'Deduction',
          amount: `- ${formatNgn(totals.deduction)}`,
          detail: data.deductionReason?.trim() ?? '',
        }]
      : []),
    ...(data.includeDiscount !== false && data.discountNgn > 0
      ? [{ label: 'Discount', amount: `- ${formatNgn(totals.discount)}` }]
      : []),
    ...(data.includeTax !== false && data.taxPercent > 0
      ? [{ label: `VAT (${data.taxPercent}%)`, amount: formatNgn(totals.tax) }]
      : []),
  ];
  const rowsWithDetails = totalRows.map((row) => ({
    ...row,
    detailLines: row.detail ? pdf.splitTextToSize(`Reason: ${row.detail}`, totalsWidth - 2) as string[] : [],
  }));
  const summaryHeight = rowsWithDetails.reduce(
    (height, row) => height + 5 + row.detailLines.length * 3.5,
    22
  );
  ensureSpace(summaryHeight + 12);
  y += 6;
  setPdfFontSize(8);
  pdf.setTextColor(100, 110, 122);
  rowsWithDetails.forEach((row) => {
    pdf.setFont(fontFamily, 'normal');
    pdf.text(printableText(row.label), totalsLeft, y);
    pdf.setTextColor(31, 41, 55);
    pdf.text(printableText(row.amount).replace('₦', 'NGN '), right, y, { align: 'right' });
    pdf.setTextColor(100, 110, 122);
    y += 5;
    if (row.detailLines.length > 0) {
      setPdfFontSize(7);
      pdf.text(row.detailLines.map(printableText), totalsLeft + 1, y);
      y += row.detailLines.length * 3.5;
      setPdfFontSize(8);
    }
  });
  y += 2;
  pdf.setDrawColor(8, 30, 62);
  pdf.setLineWidth(0.7);
  pdf.line(totalsLeft, y, right, y);
  y += 6;
  pdf.setTextColor(8, 30, 62);
  pdf.setFont(fontFamily, 'bold');
  setPdfFontSize(10);
  pdf.text(isInvoice ? 'TOTAL DUE' : 'QUOTATION TOTAL', totalsLeft, y);
  pdf.text(printableText(formatNgn(totals.total)).replace('₦', 'NGN '), right, y, { align: 'right' });
  y += 10;

  const amountWords = pdf.splitTextToSize(`Amount in words: ${amountInNairaWords(totals.total)}`, width) as string[];
  ensureSpace(amountWords.length * 4.8 + 6);
  pdf.setTextColor(0, 0, 0);
  pdf.setFont(fontFamily, 'bold');
  setPdfFontSize(10);
  pdf.text(amountWords, left, y);
  pdf.setDrawColor(0, 0, 0);
  pdf.setLineWidth(0.2);
  amountWords.forEach((line, index) => {
    const lineY = y + index * 4.8;
    pdf.line(left, lineY + 0.6, left + pdf.getTextWidth(line), lineY + 0.6);
  });
  y += amountWords.length * 4.8 + 6;

  if (isInvoice && data.bankDetails && Object.values(data.bankDetails).some(Boolean)) {
    ensureSpace(24);
    pdf.setTextColor(214, 31, 38);
    setPdfFontSize(8);
    pdf.text('RECEIVING BANK ACCOUNT', left, y);
    y += 5;
    pdf.setTextColor(31, 41, 55);
    setPdfFontSize(8);
    pdf.text(`Bank: ${printableText(data.bankDetails.bankName)}`, left, y);
    pdf.text(`Account name: ${printableText(data.bankDetails.accountName)}`, left, y + 4);
    pdf.text(`Account number: ${printableText(data.bankDetails.accountNumber)}`, left, y + 8);
    y += 13;
  }

  if (data.note) {
    const noteLines = pdf.splitTextToSize(printableText(data.note), width) as string[];
    ensureSpace(9 + noteLines.length * 4.2);
    pdf.setTextColor(214, 31, 38);
    pdf.setFont(fontFamily, 'bold');
    setPdfFontSize(9);
    const noteLabel = 'PLEASE NOTE';
    pdf.text(noteLabel, left, y);
    pdf.setLineWidth(0.2);
    pdf.line(left, y + 0.6, left + pdf.getTextWidth(noteLabel), y + 0.6);
    y += 4;
    pdf.setTextColor(75, 85, 99);
    pdf.setFont(fontFamily, 'normal');
    setPdfFontSize(9);
    pdf.text(noteLines, left, y);
    y += noteLines.length * 4.2 + 2;
  }

  const warrantyItems = [
    {
      label: 'Installation warranty',
      text: "2 years on installation work only. Excludes theft, natural disasters, and end-user error. Product coverage is subject to each manufacturer's written warranty.",
    },
    {
      label: 'Expected service lifetime',
      text: 'Inverters 5-10 years; battery banks 5-15 years; solar panels 10-25 years. These are estimates, not guaranteed lifetimes.',
    },
  ].map((item) => ({
    ...item,
    lines: pdf.splitTextToSize(printableText(item.text), width - 10) as string[],
  }));
  const warrantyHeight = 10 + warrantyItems.reduce((height, item) => height + 4 + item.lines.length * 3.6 + 2, 0);
  ensureSpace(warrantyHeight);
  pdf.setFillColor(255, 249, 235);
  pdf.setDrawColor(240, 218, 172);
  pdf.roundedRect(left, y, width, warrantyHeight, 2, 2, 'FD');
  pdf.setTextColor(106, 73, 16);
  pdf.setFont(fontFamily, 'bold');
  setPdfFontSize(8);
  pdf.text('WARRANTY & EXPECTED EQUIPMENT LIFE', left + 5, y + 5);
  y += 9;
  for (const item of warrantyItems) {
    pdf.setFont(fontFamily, 'bold');
    setPdfFontSize(7.5);
    pdf.text(`${item.label}:`, left + 5, y);
    y += 3.8;
    pdf.setFont(fontFamily, 'normal');
    setPdfFontSize(7.5);
    pdf.text(item.lines, left + 5, y);
    y += item.lines.length * 3.6 + 2;
  }

  const pageCount = pdf.getNumberOfPages();
  for (let page = 1; page <= pageCount; page += 1) {
    pdf.setPage(page);
    pdf.setTextColor(130, 140, 152);
    setPdfFontSize(7);
    pdf.text('HI-SOTECH Solar Inverter Co. Ltd', left, pageHeight - 8);
    pdf.text(`${page} / ${pageCount}`, right, pageHeight - 8, { align: 'right' });
  }

  return pdf.output('blob');
}

export function getDocumentFilename(documentName: string, scope: string): string {
  const filename = [documentName, scope]
    .map((part) => part.trim())
    .filter(Boolean)
    .join(' - ')
    .replace(/[<>:"/\\|?*\u0000-\u001f]/g, '_')
    .replace(/\s+/g, ' ')
    .slice(0, 180);
  return filename.replace(/[. ]+$/g, '') || 'document';
}

export function downloadDocumentPdf(blob: Blob, documentName: string): string {
  const filename = `${getDocumentFilename(documentName, '')}.pdf`;
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.append(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  return filename;
}

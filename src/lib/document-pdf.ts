import { calculateDocumentTotals, formatNgn, hasInstallationChargeLine } from './solar';
import { amountInNairaWords } from './currency-words';
import type { BankDetails, LineItem } from './types';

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
  items: LineItem[];
  bankDetails?: BankDetails;
  logoDataUrl?: string;
}

function replaceUnsupportedColors(clonedDocument: HTMLDocument): void {
  const root = clonedDocument.querySelector('.document-print, .document-print-sheet');
  const context = clonedDocument.createElement('canvas').getContext('2d', { willReadFrequently: true });
  const view = clonedDocument.defaultView;
  if (!root || !context || !view) return;

  const convertedColors = new Map<string, string>();
  const elements = new Set<HTMLElement>([
    clonedDocument.documentElement,
    clonedDocument.body,
    ...Array.from(root.querySelectorAll<HTMLElement>('*')),
  ]);
  for (let ancestor = root.parentElement; ancestor; ancestor = ancestor.parentElement) {
    elements.add(ancestor);
  }
  for (const element of elements) {
    const styles = view.getComputedStyle(element);
    for (let index = 0; index < styles.length; index += 1) {
      const property = styles.item(index);
      const value = styles.getPropertyValue(property);
      if (!value.includes('oklch(')) continue;

      const compatibleValue = value.replace(/oklch\([^)]*\)/g, (color) => {
        const cached = convertedColors.get(color);
        if (cached) return cached;

        context.clearRect(0, 0, 1, 1);
        context.fillStyle = color;
        context.fillRect(0, 0, 1, 1);
        const [red, green, blue, alpha] = context.getImageData(0, 0, 1, 1).data;
        const converted = `rgba(${red}, ${green}, ${blue}, ${Number((alpha / 255).toFixed(3))})`;
        convertedColors.set(color, converted);
        return converted;
      });
      element.style.setProperty(property, compatibleValue, 'important');
    }
  }
}

export async function createDocumentPdfFromElement(element: HTMLElement): Promise<Blob> {
  const [{ jsPDF }, { default: html2canvas }] = await Promise.all([
    import('jspdf'),
    import('html2canvas'),
  ]);
  await document.fonts.ready;

  const renderWidth = 718;
  const pageBreaks: number[] = [];
  const canvas = await html2canvas(element, {
    backgroundColor: '#ffffff',
    scale: 1.5,
    useCORS: true,
    width: renderWidth,
    windowWidth: 794,
    onclone: (clonedDocument) => {
      replaceUnsupportedColors(clonedDocument);
      const wrapper = clonedDocument.querySelector<HTMLElement>('.document-print');
      const sheet = clonedDocument.querySelector<HTMLElement>('.document-print-sheet');
      const content = clonedDocument.querySelector<HTMLElement>('.document-print-content');
      if (wrapper) {
        wrapper.style.width = `${renderWidth}px`;
        wrapper.style.maxWidth = 'none';
        wrapper.style.margin = '0';
        wrapper.style.padding = '0';
      }
      if (sheet) {
        sheet.style.width = `${renderWidth}px`;
        sheet.style.maxWidth = 'none';
        sheet.style.margin = '0';
        sheet.style.border = '0';
        sheet.style.borderRadius = '0';
        sheet.style.boxShadow = 'none';
      }
      if (!sheet || !content) return;
      content.style.paddingTop = '2mm';

      const sheetTop = sheet.getBoundingClientRect().top;
      const breakableElements = [
        ...Array.from(content.children),
        ...Array.from(content.querySelectorAll('tr')),
      ];
      for (const breakable of breakableElements) {
        const bounds = breakable.getBoundingClientRect();
        if (bounds.height > 0) pageBreaks.push(bounds.bottom - sheetTop);
      }
    },
  });

  const pdf = new jsPDF({ format: 'a4', unit: 'mm' });
  const pageWidth = 190;
  const pageHeight = pdf.internal.pageSize.getHeight() - 16;
  const maximumSliceHeight = Math.floor(canvas.width * (pageHeight / pageWidth));
  const scale = canvas.width / renderWidth;
  let sourceTop = 0;
  while (sourceTop < canvas.height) {
    const targetBottom = Math.min(sourceTop + maximumSliceHeight, canvas.height);
    const preferredBreak = pageBreaks
      .map((position) => Math.round(position * scale))
      .filter((position) => position > sourceTop + maximumSliceHeight * 0.55 && position <= targetBottom)
      .sort((a, b) => b - a)[0];
    const sliceBottom = targetBottom < canvas.height && preferredBreak ? preferredBreak : targetBottom;
    const sliceHeight = sliceBottom - sourceTop;
    const pageCanvas = document.createElement('canvas');
    pageCanvas.width = canvas.width;
    pageCanvas.height = sliceHeight;
    const context = pageCanvas.getContext('2d');
    if (!context) throw new Error('The quotation PDF could not be prepared for download.');
    context.drawImage(canvas, 0, sourceTop, canvas.width, sliceHeight, 0, 0, canvas.width, sliceHeight);

    if (sourceTop > 0) pdf.addPage();
    const imageHeight = (sliceHeight / canvas.width) * pageWidth;
    pdf.addImage(pageCanvas.toDataURL('image/jpeg', 0.88), 'JPEG', 10, 6, pageWidth, imageHeight, undefined, 'FAST');
    sourceTop = sliceBottom;
  }

  return pdf.output('blob');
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
  const pageWidth = pdf.internal.pageSize.getWidth();
  const pageHeight = pdf.internal.pageSize.getHeight();
  const left = 16;
  const right = pageWidth - 16;
  const width = right - left;
  let y = 16;

  const ensureSpace = (height: number) => {
    if (y + height > pageHeight - 18) {
      pdf.addPage();
      y = 16;
    }
  };

  pdf.setFillColor(214, 31, 38);
  pdf.rect(0, 0, pageWidth, 4, 'F');
  pdf.setTextColor(8, 30, 62);
  pdf.setFont('helvetica', 'bold');
  pdf.setFontSize(18);
  if (data.logoDataUrl) pdf.addImage(data.logoDataUrl, 'PNG', left, y - 2, 12, 12);
  const brandLeft = data.logoDataUrl ? left + 15 : left;
  pdf.text('HI-SOTECH', brandLeft, y + 3);
  pdf.setFont('helvetica', 'normal');
  pdf.setTextColor(90, 101, 118);
  pdf.setFontSize(8);
  pdf.text('Solar Inverter Co. Ltd | No. 5 Adamu Fika St, Life Camp, Abuja', brandLeft, y + 9);

  const isInvoice = data.type === 'invoice';
  pdf.setTextColor(214, 31, 38);
  pdf.setFont('helvetica', 'bold');
  pdf.setFontSize(8);
  pdf.text(isInvoice ? 'COMMERCIAL DOCUMENT' : 'TECHNICAL PROPOSAL', right, y + 2, { align: 'right' });
  pdf.setTextColor(8, 30, 62);
  pdf.setFontSize(16);
  pdf.text(isInvoice ? 'INVOICE' : 'QUOTATION', right, y + 10, { align: 'right' });
  y += 20;

  pdf.setDrawColor(220, 225, 232);
  pdf.line(left, y, right, y);
  y += 6;

  pdf.setTextColor(110, 120, 134);
  pdf.setFont('helvetica', 'bold');
  pdf.setFontSize(8);
  pdf.text('PREPARED FOR', left, y);
  pdf.text('DOCUMENT DETAILS', 116, y);
  y += 5;

  pdf.setTextColor(8, 30, 62);
  pdf.setFontSize(11);
  pdf.text(printableText(data.customerName), left, y);
  pdf.setFontSize(8);
  pdf.setFont('helvetica', 'normal');
  const details = [
    data.location,
    [data.phone, data.email].filter(Boolean).join(' | '),
  ].filter(Boolean);
  let customerY = y + 5;
  for (const detail of details) {
    pdf.text(pdf.splitTextToSize(printableText(detail), 88), left, customerY);
    customerY += 4;
  }
  pdf.setFont('helvetica', 'bold');
  if (data.showEnquiryRef !== false) {
    pdf.text(`Reference: ${printableText(data.refCode)}`, 116, y);
  }
  pdf.setFont('helvetica', 'normal');
  const detailsOffset = data.showEnquiryRef === false ? 0 : 5;
  pdf.text(`Issued: ${printableText(data.issuedDate)}`, 116, y + detailsOffset);
  pdf.text(
    `${isInvoice ? 'Payment due' : 'Valid until'}: ${printableText(isInvoice ? data.dueDate : data.validUntil)}`,
    116,
    y + detailsOffset + 5
  );
  pdf.text(`Status: ${printableText(data.status)}`, 116, y + detailsOffset + 10);
  y = Math.max(customerY, y + (data.showEnquiryRef === false ? 15 : 20)) + 3;

  if (data.scope) {
    pdf.setFillColor(247, 248, 250);
    pdf.setDrawColor(220, 225, 232);
    pdf.setFont('helvetica', 'bold');
    pdf.setFontSize(9);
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

  const columns = { number: left, description: left + 11, qty: right - 69, unit: right - 49, amount: right };
  const drawTableHeader = () => {
    ensureSpace(10);
    pdf.setFillColor(8, 30, 62);
    pdf.rect(left, y, width, 8, 'F');
    pdf.setTextColor(255, 255, 255);
    pdf.setFont('helvetica', 'bold');
    pdf.setFontSize(7);
    pdf.text('NO.', columns.number + 2, y + 5.3);
    pdf.text('DESCRIPTION', columns.description, y + 5.3);
    pdf.text('QTY', columns.qty, y + 5.3, { align: 'right' });
    pdf.text('UNIT PRICE', columns.unit, y + 5.3, { align: 'right' });
    pdf.text('AMOUNT', columns.amount - 2, y + 5.3, { align: 'right' });
    y += 8;
  };
  drawTableHeader();

  data.items.forEach((item, index) => {
    const itemDescription = hasInstallationChargeLine([item])
      ? item.description.replace(/\s*\(20% of priced items(?: after discount)?\)/i, '')
      : item.description;
    const itemLabel = item.sku === 'CUSTOM' || hasInstallationChargeLine([item])
      ? itemDescription
      : `${itemDescription} | ${item.sku} | ${item.unit}`;
    const description = pdf.splitTextToSize(printableText(itemLabel), 89) as string[];
    const rowHeight = Math.max(9, description.length * 3.8 + 4);
    if (y + rowHeight > pageHeight - 24) {
      pdf.addPage();
      y = 16;
      drawTableHeader();
    }
    pdf.setDrawColor(225, 229, 235);
    pdf.line(left, y + rowHeight, right, y + rowHeight);
    pdf.setTextColor(100, 110, 122);
    pdf.setFont('helvetica', 'normal');
    pdf.setFontSize(7);
    pdf.text(String(index + 1).padStart(2, '0'), columns.number + 2, y + 5);
    pdf.setTextColor(31, 41, 55);
    pdf.setFont('helvetica', 'bold');
    pdf.setFontSize(8);
    pdf.text(description, columns.description, y + 4.5);
    pdf.setFont('helvetica', 'normal');
    pdf.setFontSize(8);
    pdf.text(String(item.qty), columns.qty, y + 5, { align: 'right' });
    pdf.text(
      printableText(item.isTbd ? 'TBD' : formatNgn(item.unitPriceNgn)).replace('₦', 'NGN '),
      columns.unit,
      y + 5,
      { align: 'right' }
    );
    pdf.setFont('helvetica', 'bold');
    pdf.text(
      printableText(item.isTbd ? 'To Be Determined' : formatNgn(item.qty * item.unitPriceNgn)).replace('₦', 'NGN '),
      columns.amount - 2,
      y + 5,
      { align: 'right' }
    );
    y += rowHeight;
  });

  const totals = calculateDocumentTotals(
    data.items,
    data.includeDiscount === false ? 0 : data.discountNgn,
    data.includeTax === false ? 0 : data.taxPercent,
    hasInstallationChargeLine(data.items)
  );
  const totalsWidth = 72;
  const totalsLeft = right - totalsWidth;
  const summaryHeight = 30;
  ensureSpace(summaryHeight + 12);
  y += 6;
  const totalRows = [
    ['Subtotal', formatNgn(totals.subtotal)],
    ...(data.includeDiscount !== false && data.discountNgn > 0
      ? [['Discount', `- ${formatNgn(totals.discount)}`]]
      : []),
    ...(data.includeTax !== false && data.taxPercent > 0
      ? [[`VAT (${data.taxPercent}%)`, formatNgn(totals.tax)]]
      : []),
  ];
  pdf.setFontSize(8);
  pdf.setTextColor(100, 110, 122);
  totalRows.forEach(([label, amount], index) => {
    pdf.setFont('helvetica', 'normal');
    pdf.text(printableText(label), totalsLeft, y + index * 5);
    pdf.setTextColor(31, 41, 55);
    pdf.text(printableText(amount).replace('₦', 'NGN '), right, y + index * 5, { align: 'right' });
    pdf.setTextColor(100, 110, 122);
  });
  y += totalRows.length * 5 + 2;
  pdf.setDrawColor(8, 30, 62);
  pdf.setLineWidth(0.7);
  pdf.line(totalsLeft, y, right, y);
  y += 6;
  pdf.setTextColor(8, 30, 62);
  pdf.setFont('helvetica', 'bold');
  pdf.setFontSize(10);
  pdf.text(isInvoice ? 'TOTAL DUE' : 'QUOTATION TOTAL', totalsLeft, y);
  pdf.text(printableText(formatNgn(totals.total)).replace('₦', 'NGN '), right, y, { align: 'right' });
  y += 10;

  const amountWords = pdf.splitTextToSize(`Amount in words: ${amountInNairaWords(totals.total)}`, width) as string[];
  ensureSpace(amountWords.length * 4.8 + 6);
  pdf.setTextColor(75, 85, 99);
  pdf.setFont('helvetica', 'bold');
  pdf.setFontSize(10);
  pdf.text(amountWords, left, y);
  y += amountWords.length * 4.8 + 6;

  if (isInvoice && data.bankDetails && Object.values(data.bankDetails).some(Boolean)) {
    ensureSpace(24);
    pdf.setTextColor(214, 31, 38);
    pdf.setFontSize(8);
    pdf.text('RECEIVING BANK ACCOUNT', left, y);
    y += 5;
    pdf.setTextColor(31, 41, 55);
    pdf.setFontSize(8);
    pdf.text(`Bank: ${printableText(data.bankDetails.bankName)}`, left, y);
    pdf.text(`Account name: ${printableText(data.bankDetails.accountName)}`, left, y + 4);
    pdf.text(`Account number: ${printableText(data.bankDetails.accountNumber)}`, left, y + 8);
    y += 13;
  }

  if (data.note) {
    const noteLines = pdf.splitTextToSize(printableText(data.note), width) as string[];
    ensureSpace(9 + noteLines.length * 4.2);
    pdf.setTextColor(106, 73, 16);
    pdf.setFont('helvetica', 'bold');
    pdf.setFontSize(9);
    const noteLabel = 'PLEASE NOTE';
    pdf.text(noteLabel, left, y);
    pdf.setLineWidth(0.2);
    pdf.line(left, y + 0.6, left + pdf.getTextWidth(noteLabel), y + 0.6);
    y += 4;
    pdf.setTextColor(75, 85, 99);
    pdf.setFont('helvetica', 'normal');
    pdf.setFontSize(9);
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
  pdf.setFont('helvetica', 'bold');
  pdf.setFontSize(8);
  pdf.text('WARRANTY & EXPECTED EQUIPMENT LIFE', left + 5, y + 5);
  y += 9;
  for (const item of warrantyItems) {
    pdf.setFont('helvetica', 'bold');
    pdf.setFontSize(7.5);
    pdf.text(`${item.label}:`, left + 5, y);
    y += 3.8;
    pdf.setFont('helvetica', 'normal');
    pdf.setFontSize(7.5);
    pdf.text(item.lines, left + 5, y);
    y += item.lines.length * 3.6 + 2;
  }

  const pageCount = pdf.getNumberOfPages();
  for (let page = 1; page <= pageCount; page += 1) {
    pdf.setPage(page);
    pdf.setTextColor(130, 140, 152);
    pdf.setFontSize(7);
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

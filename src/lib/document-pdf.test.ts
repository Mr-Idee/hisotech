import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { createDocumentPdf, getDocumentFilename } from './document-pdf';

async function withCarlitoFonts<T>(run: () => Promise<T>): Promise<T> {
  const originalFetch = globalThis.fetch;
  const originalWindow = Object.getOwnPropertyDescriptor(globalThis, 'window');
  Object.defineProperty(globalThis, 'window', {
    configurable: true,
    value: { atob: globalThis.atob, btoa: globalThis.btoa },
  });
  globalThis.fetch = async (input) => {
    const fontName = String(input).endsWith('Carlito-Bold.ttf') ? 'Carlito-Bold.ttf' : 'Carlito-Regular.ttf';
    const fontBytes = readFileSync(new URL(`../../public/assets/fonts/${fontName}`, import.meta.url));
    return new Response(new Uint8Array(fontBytes));
  };

  try {
    return await run();
  } finally {
    globalThis.fetch = originalFetch;
    if (originalWindow) {
      Object.defineProperty(globalThis, 'window', originalWindow);
    } else {
      Reflect.deleteProperty(globalThis, 'window');
    }
  }
}

test('document filenames include the scope and replace filesystem-unsafe characters', () => {
  assert.equal(
    getDocumentFilename('QUO/001', 'Supply: installation'),
    'QUO_001 - Supply_ installation'
  );
  assert.equal(getDocumentFilename('QUO-001', ''), 'QUO-001');
});

test('document PDF includes the supplied equipment totals and warranty terms', async () => {
  const logoDataUrl = `data:image/png;base64,${readFileSync(
    new URL('../../public/assets/hisotech-logo-mark.png', import.meta.url)
  ).toString('base64')}`;
  const blob = await createDocumentPdf({
    type: 'quote',
    documentCode: 'SAMPLE-QUO-001',
    customerName: 'Sample Customer',
    location: 'Abuja',
    phone: '',
    email: '',
    refCode: 'SAMPLE-REF-001',
    issuedDate: '2026-01-01',
    dueDate: '',
    validUntil: '2026-01-08',
    status: 'Approved',
    scope: '3kVA-5kWh hybrid system',
    terms: 'Valid for 7 days.',
    note: 'Custom quotation message.',
    discountNgn: 0,
    taxPercent: 0,
    logoDataUrl,
    items: [
      { sku: 'INV', description: '3KVA 24V Hybrid Inverter', unit: 'unit', qty: 1, unitPriceNgn: 400_000 },
      { sku: 'BAT', description: '5KWH 24V Lithium Ion Battery Bank', unit: 'unit', qty: 1, unitPriceNgn: 1_230_000 },
      { sku: 'PV', description: '2.5KW Monocrystalline Solar Array', unit: 'panel', qty: 6, unitPriceNgn: 120_000 },
      { sku: 'ACC', description: 'Installation Accessories', unit: 'lot', qty: 1, unitPriceNgn: 430_000 },
      { sku: 'INSTALL', description: 'Logistics and Installation', unit: 'lot', qty: 1, unitPriceNgn: 350_000 },
    ],
  });
  const content = Buffer.from(await blob.arrayBuffer()).toString('latin1');

  assert.ok(content.startsWith('%PDF-'));
  assert.match(content, /19\.5\s+Tf/);
  assert.match(content, /9\.5\s+Tf/);
  assert.match(content, /12\s+Tf/);
  assert.match(content, /13\s+Tf/);
  assert.equal((content.match(/\/Type \/Page\b/g) ?? []).length, 1);
  assert.ok(content.includes('\u00a6'));
  assert.match(content, /NGN 3,130,000/);
  assert.doesNotMatch(content, /NGN 400,000/);
  assert.match(content, /Three Million One Hundred and Thirty Thousand Naira Only/);
  assert.match(content, /2 years on installation work only/);
  assert.match(content, /Custom quotation message\./);
  assert.doesNotMatch(content, /COMMERCIAL TERMS|Valid for 7 days\./);
  assert.match(content, /\/Subtype \/Image/);
  assert.ok(content.indexOf('WARRANTY & EXPECTED EQUIPMENT LIFE') > content.indexOf('3KVA 24V Hybrid Inverter'));
  assert.ok(blob.size < 2 * 1024 * 1024);
});

test('generated PDF embeds Carlito regular and bold fonts', async () => {
  const blob = await withCarlitoFonts(() => createDocumentPdf({
    type: 'quote',
    documentCode: 'CARLITO-001',
    customerName: 'Sample Customer',
    location: '',
    phone: '',
    email: '',
    refCode: '',
    issuedDate: '2026-01-01',
    dueDate: '',
    validUntil: '2026-01-08',
    status: 'Approved',
    scope: '',
    terms: '',
    note: 'Please note',
    discountNgn: 0,
    taxPercent: 0,
    items: [{ sku: 'INV', description: 'Solar inverter', unit: 'unit', qty: 1, unitPriceNgn: 100_000 }],
  }));
  const content = Buffer.from(await blob.arrayBuffer()).toString('latin1');

  assert.match(content, /Carlito/);
  assert.equal((content.match(/\/Type \/Page\b/g) ?? []).length, 1);
  assert.ok(blob.size < 2 * 1024 * 1024);
});

test('standalone quotation PDF omits enquiry reference and installation metadata', async () => {
  const blob = await createDocumentPdf({
    type: 'quote',
    documentCode: 'STANDALONE-001',
    customerName: 'Sample Customer',
    location: '',
    phone: '',
    email: '',
    refCode: 'UNUSED-ENQUIRY-REF',
    showEnquiryRef: false,
    issuedDate: '2026-01-01',
    dueDate: '',
    validUntil: '2026-01-08',
    status: 'Approved',
    scope: '',
    terms: 'Legacy commercial terms should not print.',
    note: 'Custom quotation message.',
    discountNgn: 0,
    taxPercent: 0,
    items: [{
      sku: 'SERVICE-INSTALLATION-20',
      description: 'Installation & commissioning (20% of priced items)',
      unit: 'service',
      qty: 1,
      unitPriceNgn: 100_000,
    }],
  });
  const content = Buffer.from(await blob.arrayBuffer()).toString('latin1');

  assert.doesNotMatch(content, /UNUSED-ENQUIRY-REF|Reference:|COMMERCIAL TERMS|Legacy commercial terms/);
  assert.doesNotMatch(content, /SERVICE-INSTALLATION-20|20% of priced items|\| service/);
  assert.match(content, /PLEASE NOTE/);
});

test('invoice PDF places warranty after the listed items and receiving account', async () => {
  const logoDataUrl = `data:image/png;base64,${readFileSync(
    new URL('../../public/assets/hisotech-logo-mark.png', import.meta.url)
  ).toString('base64')}`;
  const blob = await createDocumentPdf({
    type: 'invoice',
    documentCode: 'INV-001',
    customerName: 'Sample Customer',
    location: 'Abuja',
    phone: '',
    email: '',
    refCode: 'REF-001',
    issuedDate: '2026-01-01',
    dueDate: '2026-01-15',
    validUntil: '',
    status: 'Issued',
    scope: 'Supply and installation',
    terms: '',
    note: '',
    discountNgn: 0,
    taxPercent: 0,
    items: [{ sku: 'INV-3', description: '3kVA inverter', unit: 'unit', qty: 1, unitPriceNgn: 100_000 }],
    bankDetails: { bankName: 'Sample Bank', accountName: 'HI-SOTECH', accountNumber: '1234567890' },
    logoDataUrl,
  });
  const content = Buffer.from(await blob.arrayBuffer()).toString('latin1');

  assert.match(content, /\/Subtype \/Image/);
  assert.ok(content.indexOf('3kVA inverter') < content.indexOf('Account number: 1234567890'));
  assert.ok(content.indexOf('Account number: 1234567890') < content.indexOf('Installation warranty'));
});

test('excluded discount and tax are omitted from PDF rows and totals', async () => {
  const blob = await createDocumentPdf({
    type: 'quote',
    documentCode: 'QUO-EXCLUDED-001',
    customerName: 'Sample Customer',
    location: '',
    phone: '',
    email: '',
    refCode: '',
    issuedDate: '2026-01-01',
    dueDate: '',
    validUntil: '2026-01-08',
    status: 'Approved',
    scope: '',
    terms: '',
    note: '',
    discountNgn: 10_000,
    includeDiscount: false,
    taxPercent: 10,
    includeTax: false,
    items: [{ sku: 'INV', description: 'Solar inverter', unit: 'unit', qty: 1, unitPriceNgn: 100_000 }],
  });
  const content = Buffer.from(await blob.arrayBuffer()).toString('latin1');

  assert.match(content, /QUOTATION TOTAL/);
  assert.match(content, /NGN 100,000/);
  assert.doesNotMatch(content, /Discount|VAT \(10%\)|NGN 10,000/);
});

test('PDF shows an included deduction with its reason and omits excluded installation', async () => {
  const blob = await createDocumentPdf({
    type: 'quote',
    documentCode: 'QUO-DEFICIT-001',
    customerName: 'Sample Customer',
    location: '',
    phone: '',
    email: '',
    refCode: '',
    issuedDate: '2026-01-01',
    dueDate: '',
    validUntil: '2026-01-08',
    status: 'Approved',
    scope: '',
    terms: '',
    note: '',
    discountNgn: 0,
    taxPercent: 0,
    includeInstallation: false,
    deficitNgn: 10_000,
    includeDeduction: true,
    deductionReason: 'Customer concession',
    items: [
      { sku: 'INV', description: 'Solar inverter', unit: 'unit', qty: 1, unitPriceNgn: 100_000 },
      { sku: 'SERVICE-INSTALLATION-20', description: 'Installation & commissioning', unit: 'service', qty: 1, unitPriceNgn: 20_000 },
    ],
  });
  const content = Buffer.from(await blob.arrayBuffer()).toString('latin1');

  assert.match(content, /Deduction/);
  assert.match(content, /Reason: Customer concession/);
  assert.match(content, /NGN 90,000/);
  assert.equal((content.match(/\/Type \/Page\b/g) ?? []).length, 1);
  assert.doesNotMatch(content, /Installation & commissioning/);
});

test('PDF includes the optional installation fee as the final priced line', async () => {
  const blob = await createDocumentPdf({
    type: 'quote',
    documentCode: 'QUO-INSTALLATION-001',
    customerName: 'Sample Customer',
    location: '',
    phone: '',
    email: '',
    refCode: '',
    issuedDate: '2026-01-01',
    dueDate: '',
    validUntil: '2026-01-08',
    status: 'Approved',
    scope: '',
    terms: '',
    note: '',
    discountNgn: 0,
    taxPercent: 0,
    includeInstallation: true,
    deficitNgn: 0,
    items: [
      { sku: 'INV', description: 'Solar inverter', unit: 'unit', qty: 1, unitPriceNgn: 100_000 },
      { sku: 'SERVICE-INSTALLATION-20', description: 'Installation & commissioning', unit: 'service', qty: 1, unitPriceNgn: 20_000 },
    ],
  });
  const content = Buffer.from(await blob.arrayBuffer()).toString('latin1');

  assert.ok(content.indexOf('Installation & commissioning') > content.indexOf('Solar inverter'));
  assert.match(content, /NGN 120,000/);
  assert.equal((content.match(/\/Type \/Page\b/g) ?? []).length, 1);
});

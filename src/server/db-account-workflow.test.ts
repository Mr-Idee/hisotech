import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import { after, before, test } from 'node:test';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import type { StaffMember } from '../lib/types';

let tempDir = '';
let originalCwd = '';
let database: DatabaseSync | undefined;
let workflow: typeof import('./db') | undefined;

function dateOffset(days: number): string {
  const date = new Date();
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
}

before(async () => {
  originalCwd = process.cwd();
  tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'hiso-account-workflow-'));
  process.chdir(tempDir);
  workflow = await import('./db');
  database = new DatabaseSync(path.join(tempDir, '.hiso_preview.sqlite'));
});

after(() => {
  workflow?.closeDatabase();
  database?.exec('PRAGMA wal_checkpoint(TRUNCATE); PRAGMA journal_mode = DELETE;');
  database?.close();
  process.chdir(originalCwd);
  fs.rmSync(tempDir, { recursive: true, force: true });
});

test('only approved estimator quotations can provision a customer account and the PIN is one-time', () => {
  const actor: StaffMember = {
    id: 'admin-user',
    name: 'Admin User',
    username: 'admin-user',
    email: 'admin@example.com',
    phone: '',
    role: 'admin',
    title: 'Administrator',
    skills: '',
    status: 'Active',
    createdAt: new Date().toISOString(),
  };
  const addEnquiry = (id: string, email: string, estimator: boolean) => {
    database!.prepare(
      'INSERT INTO enquiries (id, ref_code, customer_name, email, phone, location, channel, need_summary, appliances_json, estimate_json, status, owner_user_id, created_at) ' +
      'VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)'
    ).run(
      id, `REF-${id}`, 'Test Customer', email, '+2348012345678', 'Abuja',
      estimator ? 'Website · Load Estimator' : 'Website · Home Enquiry',
      'Solar enquiry', '[]', estimator ? '{}' : null, 'New', 'admin-user', new Date().toISOString(),
    );
  };
  const addQuote = (id: string, enquiryId: string, status: string, itemsJson = '[]') => {
    database!.prepare(
      'INSERT INTO quotations (id, quote_code, enquiry_id, customer_name, status, revision_no, scope, terms, note, discount_ngn, tax_percent, issued_date, valid_until, approved_by, approved_at, items_json, revisions_json, created_at) ' +
      'VALUES (?, ?, ?, ?, ?, 1, ?, ?, ?, 0, 0, ?, ?, NULL, NULL, ?, ?, ?)'
    ).run(
      id, `QUO-${id}`, enquiryId, 'Test Customer', status, 'Solar system', 'Terms', '',
      dateOffset(0), dateOffset(7), itemsJson, '[]', new Date().toISOString(),
    );
  };

  addEnquiry('enq-homepage', 'homepage@example.com', false);
  assert.throws(
    () => workflow!.saveQuotation(actor, {
      enquiryId: 'enq-homepage', customerName: 'Test Customer', scope: 'Solar', terms: 'Terms',
      note: '', discountNgn: 0, taxPercent: 0, validUntil: '2026-01-08', items: [],
    }),
    /Only load-estimator enquiries and Store orders can have quotations/,
  );
  addQuote('quote-homepage', 'enq-homepage', 'Approved');
  assert.throws(
    () => workflow!.createCustomerAccountForApprovedQuote(actor, 'quote-homepage'),
    /Director-approved estimator quotations/,
  );
  addEnquiry('enq-estimator-new', 'estimate@example.com', true);
  workflow!.saveQuotation(actor, {
    enquiryId: 'enq-estimator-new', customerName: 'Test Customer', scope: 'Solar', terms: 'Terms',
    note: '', discountNgn: 0, taxPercent: 0, validUntil: '2026-01-08', items: [],
  });
  assert.equal(
    (database!.prepare('SELECT status FROM enquiries WHERE id=?').get('enq-estimator-new') as { status: string }).status,
    'New',
  );
  workflow!.archiveEnquiry(actor, 'enq-estimator-new');
  assert.equal(workflow!.getEnquiryForFollowUp('enq-estimator-new'), null);

  const approvalQuote = workflow!.saveQuotation(actor, {
    enquiryId: null,
    standalone: true,
    customerName: 'Approval Customer',
    scope: 'Solar',
    terms: 'Terms',
    note: '',
    discountNgn: 0,
    taxPercent: 0,
    items: [],
    submitForApproval: true,
  });
  assert.equal(
    (database!.prepare(
      'SELECT COUNT(*) AS count FROM audit_logs WHERE entity_type=? AND entity_id=? AND action_type=?'
    ).get('Quotation', approvalQuote.quoteCode, 'SUBMIT_QUOTE_FOR_APPROVAL') as { count: number }).count,
    1,
  );

  addEnquiry('enq-pending', 'pending@example.com', true);
  addQuote('quote-pending', 'enq-pending', 'Pending MD');
  assert.throws(
    () => workflow!.createCustomerAccountForApprovedQuote(actor, 'quote-pending'),
    /Director-approved estimator quotations/,
  );
  assert.throws(
    () => workflow!.saveQuotation(actor, {
      quoteId: 'quote-pending',
      enquiryId: 'enq-pending',
      customerName: 'Test Customer',
      scope: 'Solar',
      terms: 'Terms',
      note: '',
      discountNgn: 0,
      taxPercent: 0,
      items: [],
      submitForApproval: true,
    }),
    /already been sent and is awaiting Director approval/i,
  );
  assert.throws(
    () => workflow!.saveQuotation(actor, {
      enquiryId: 'enq-pending',
      customerName: 'Test Customer',
      scope: 'Solar',
      terms: 'Terms',
      note: '',
      discountNgn: 0,
      taxPercent: 0,
      items: [],
      submitForApproval: true,
    }),
    /already been sent and is awaiting Director approval/i,
  );

  addEnquiry('enq-approved', 'approved@example.com', true);
  addQuote('quote-approved', 'enq-approved', 'Approved');
  database!.prepare("UPDATE quotations SET customer_email='' WHERE id=?").run('quote-approved');
  assert.equal(
    (workflow!.getPublicDocument('quote', 'quote-approved') as { email: string }).email,
    'approved@example.com',
  );
  const account = workflow!.createCustomerAccountForApprovedQuote(actor, 'quote-approved');
  const stored = database!.prepare(
    'SELECT password_hash, initial_pin_hash, must_set_password, email_verified_at FROM customer_profiles WHERE id=?'
  ).get(account.id) as {
    password_hash: string | null;
    initial_pin_hash: string;
    must_set_password: number;
    email_verified_at: string | null;
  };
  assert.equal(stored.password_hash, null);
  assert.notEqual(stored.initial_pin_hash, account.pin);
  assert.equal(stored.must_set_password, 1);
  assert.equal(stored.email_verified_at, null);
  assert.equal(workflow!.authenticateCustomer(account.email, 'A long password!'), null);
  assert.throws(
    () => workflow!.setupCustomerPassword(account.email, '0000', 'A long password!'),
    /invalid or has expired/,
  );

  workflow!.setupCustomerPassword(account.email, account.pin, 'A long password!');
  assert.ok(workflow!.authenticateCustomer(account.email, 'A long password!'));
  assert.throws(
    () => workflow!.setupCustomerPassword(account.email, account.pin, 'Another long password!'),
    /invalid or has expired/,
  );

  addEnquiry('enq-payment', 'payment@example.com', true);
  addQuote('quote-payment', 'enq-payment', 'Approved', JSON.stringify([{
    sku: 'INV-1', description: 'Solar inverter', unit: 'unit', qty: 1, unitPriceNgn: 1000,
  }]));
  database!.prepare('UPDATE quotations SET include_installation=0 WHERE id=?').run('quote-payment');
  database!.prepare(
    'INSERT INTO store_orders (id, order_code, enquiry_id, ref_code, customer_name, email, phone, location, delivery_address, delivery_method, payment_method, notes, items_json, subtotal_ngn, delivery_fee_ngn, tax_ngn, total_ngn, status, created_at, updated_at) ' +
    'VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)'
  ).run(
    'order-payment', 'ORD-payment', 'enq-payment', 'REF-enq-payment', 'Test Customer', 'payment@example.com',
    '+2348012345678', 'Abuja', 'Abuja', 'Abuja Warehouse Pickup', 'Bank Transfer on Invoice', '',
    '[]', 1000, 0, 0, 1000, 'Pending', new Date().toISOString(), new Date().toISOString(),
  );
  assert.throws(
    () => workflow!.archiveEnquiry(actor, 'enq-payment'),
    /linked to an active Store order/,
  );
  assert.throws(
    () => workflow!.saveQuotation(actor, {
      enquiryId: 'enq-payment', customerName: 'Test Customer', scope: 'Solar', terms: 'Terms',
      note: '', discountNgn: 0, taxPercent: 0, validUntil: '2026-01-08', items: [],
    }),
    /quotation already exists for this Store order/,
  );

  workflow!.updateStoreOrderStatus(actor, { orderId: 'order-payment', status: 'Delivered' });
  const invoice = workflow!.issueInvoice(actor, 'quote-payment');
  assert.equal(
    (database!.prepare(
      'SELECT COUNT(*) AS count FROM audit_logs WHERE entity_type=? AND entity_id=? AND action_type=?'
    ).get('Invoice', invoice.invoiceCode, 'SUBMIT_INVOICE_FOR_APPROVAL') as { count: number }).count,
    1,
  );
  const firstPayment = workflow!.recordPayment(actor, {
    invoiceId: invoice.id, amountNgn: 500, paymentDate: '2026-01-01', method: 'Transfer', reference: 'first', evidenceNote: '',
  });
  assert.equal(workflow!.verifyPayment(actor, firstPayment.id, 'Confirmed').invoiceStatus, 'Confirmed');
  const secondPayment = workflow!.recordPayment(actor, {
    invoiceId: invoice.id, amountNgn: 500, paymentDate: '2026-01-02', method: 'Transfer', reference: 'second', evidenceNote: '',
  });
  assert.equal(workflow!.verifyPayment(actor, secondPayment.id, 'Confirmed').invoiceStatus, 'Completed');
  assert.equal((database!.prepare('SELECT status FROM store_orders WHERE id=?').get('order-payment') as { status: string }).status, 'Completed');
  workflow!.archiveEnquiry(actor, 'enq-payment');
  assert.ok((database!.prepare('SELECT archived_at FROM enquiries WHERE id=?').get('enq-payment') as { archived_at: string }).archived_at);

  const standaloneQuote = workflow!.saveQuotation(actor, {
    enquiryId: null,
    standalone: true,
    customerName: '',
    scope: 'Standalone solar supply',
    terms: 'Payment due on invoice.',
    note: 'Custom quotation note',
    discountNgn: 100,
    includeDiscount: false,
    taxPercent: 10,
    includeTax: false,
    includeInstallation: false,
    deficitNgn: 500,
    includeDeduction: true,
    deductionReason: 'Customer concession',
    items: [{ sku: 'INV-2', description: 'Solar inverter', unit: 'unit', qty: 1, unitPriceNgn: 2500 }],
    submitForApproval: true,
  });
  const standaloneRecord = database!.prepare(
    'SELECT enquiry_id, customer_name, customer_email, customer_phone, customer_address, valid_until, discount_ngn, include_discount, tax_percent, include_tax, include_installation, deficit_ngn, include_deduction, deduction_reason FROM quotations WHERE id=?'
  ).get(standaloneQuote.id) as {
    enquiry_id: string | null;
    customer_name: string;
    customer_email: string | null;
    customer_phone: string | null;
    customer_address: string | null;
    valid_until: string;
    discount_ngn: number;
    include_discount: number;
    tax_percent: number;
    include_tax: number;
    include_installation: number;
    deficit_ngn: number;
    include_deduction: number;
    deduction_reason: string;
  };
  assert.equal(standaloneRecord.enquiry_id, null);
  assert.equal(standaloneRecord.customer_name, '');
  assert.equal(standaloneRecord.customer_email, null);
  assert.equal(standaloneRecord.customer_phone, null);
  assert.equal(standaloneRecord.customer_address, null);
  assert.equal(standaloneRecord.valid_until, dateOffset(7));
  assert.equal(standaloneRecord.discount_ngn, 100);
  assert.equal(standaloneRecord.include_discount, 0);
  assert.equal(standaloneRecord.tax_percent, 10);
  assert.equal(standaloneRecord.include_tax, 0);
  assert.equal(standaloneRecord.include_installation, 0);
  assert.equal(standaloneRecord.deficit_ngn, 500);
  assert.equal(standaloneRecord.include_deduction, 1);
  assert.equal(standaloneRecord.deduction_reason, 'Customer concession');
  assert.throws(() => workflow!.saveQuotation(actor, {
    enquiryId: null,
    standalone: true,
    customerName: 'Excessive deficit',
    scope: 'Standalone',
    terms: '',
    note: '',
    discountNgn: 0,
    taxPercent: 0,
    includeInstallation: false,
    deficitNgn: 2501,
    includeDeduction: true,
    deductionReason: 'Excessive deduction',
    items: [{ sku: 'INV-2', description: 'Solar inverter', unit: 'unit', qty: 1, unitPriceNgn: 2500 }],
  }), /Deduction cannot exceed the subtotal/);

  const technician = { ...actor, id: 'tech-user', role: 'technician' as const };
  assert.throws(() => workflow!.saveQuotation(technician, {
    enquiryId: null,
    standalone: true,
    customerName: 'Unauthorized',
    scope: 'Standalone',
    terms: '',
    note: '',
    discountNgn: 0,
    taxPercent: 0,
    items: [{ sku: 'INV-2', description: 'Solar inverter', unit: 'unit', qty: 1, unitPriceNgn: 2500 }],
  }), /Only Admin\/front desk or Super Admin/);

  workflow!.saveDocumentDetails(actor, {
    type: 'quote',
    id: standaloneQuote.id,
    customerName: 'Standalone Customer Updated',
    customerEmail: 'standalone@example.com',
    customerPhone: '+2348012345678',
    customerAddress: 'Abuja',
    note: 'Updated quotation note',
  });
  assert.equal(workflow!.decideQuotation(actor, standaloneQuote.id, 'Approved').changed, true);
  assert.equal(workflow!.decideQuotation(actor, standaloneQuote.id, 'Approved').changed, false);
  const standaloneInvoice = workflow!.issueInvoice(actor, standaloneQuote.id);
  assert.equal(standaloneInvoice.enquiryId, null);
  assert.equal(standaloneInvoice.email, 'standalone@example.com');
  assert.equal(standaloneInvoice.note, 'Updated quotation note');
  const invoicePricing = database!.prepare(
    'SELECT discount_ngn, include_discount, tax_percent, include_tax, include_installation, deficit_ngn, include_deduction, deduction_reason, total_ngn FROM invoices WHERE id=?'
  ).get(standaloneInvoice.id) as {
    discount_ngn: number;
    include_discount: number;
    tax_percent: number;
    include_tax: number;
    include_installation: number;
    deficit_ngn: number;
    include_deduction: number;
    deduction_reason: string;
    total_ngn: number;
  };
  assert.deepEqual({ ...invoicePricing }, {
    discount_ngn: 100,
    include_discount: 0,
    tax_percent: 10,
    include_tax: 0,
    include_installation: 0,
    deficit_ngn: 500,
    include_deduction: 1,
    deduction_reason: 'Customer concession',
    total_ngn: 2000,
  });
  assert.throws(
    () => database!.prepare(
      'INSERT INTO invoices (id, invoice_code, quotation_id, customer_name, note, discount_ngn, tax_percent, total_ngn, bank_details_json, issued_date, due_date, items_json, created_at) ' +
      'SELECT ?, ?, quotation_id, customer_name, note, discount_ngn, tax_percent, total_ngn, bank_details_json, issued_date, due_date, items_json, created_at FROM invoices WHERE id = ?'
    ).run('duplicate-invoice-id', 'INV-DUPLICATE', standaloneInvoice.id),
    /UNIQUE constraint failed: invoices\.quotation_id/,
  );
  assert.equal(
    (database!.prepare('SELECT COUNT(*) AS count FROM invoices WHERE quotation_id=?').get(standaloneQuote.id) as { count: number }).count,
    1,
  );
  assert.equal(workflow!.getPublicDocument('invoice', standaloneInvoice.id, 'standalone@example.com'), null);
  const director = { ...actor, id: 'director-user', role: 'director' as const };
  assert.equal(workflow!.decideInvoiceApproval(director, standaloneInvoice.id, 'Approved').changed, true);
  assert.equal(workflow!.decideInvoiceApproval(director, standaloneInvoice.id, 'Approved').changed, false);
  const invoiceDocument = workflow!.getPublicDocument('invoice', standaloneInvoice.id, 'standalone@example.com') as { note: string; email: string };
  assert.equal(invoiceDocument.note, 'Updated quotation note');
  workflow!.saveDocumentDetails(actor, {
    type: 'invoice',
    id: standaloneInvoice.id,
    customerName: 'Standalone Customer Updated',
    customerEmail: 'standalone@example.com',
    customerPhone: '+2348012345678',
    customerAddress: 'Abuja',
    note: 'Invoice-specific note',
  });
  assert.equal(
    (workflow!.getPublicDocument('invoice', standaloneInvoice.id, 'standalone@example.com') as { note: string }).note,
    'Invoice-specific note',
  );
  const invoiceItems = JSON.parse(String(
    (database!.prepare('SELECT items_json FROM invoices WHERE id=?').get(standaloneInvoice.id) as { items_json: string }).items_json
  )) as { sku: string; description: string; unit: string; qty: number; unitPriceNgn: number }[];
  assert.throws(() => workflow!.updateInvoiceDocument(actor, {
    id: standaloneInvoice.id,
    customerName: 'Standalone Customer Updated',
    customerEmail: 'standalone@example.com',
    customerPhone: '+2348012345678',
    customerAddress: 'Abuja',
    note: 'Invoice-specific note',
    discountNgn: 100,
    includeDiscount: true,
    taxPercent: 10,
    includeTax: false,
    includeInstallation: true,
    deficitNgn: 3001,
    includeDeduction: true,
    deductionReason: 'Excessive deduction',
    items: invoiceItems,
  }), /Deduction cannot exceed the subtotal/);
  const invoiceUpdate = workflow!.updateInvoiceDocument(actor, {
    id: standaloneInvoice.id,
    customerName: 'Standalone Customer Updated',
    customerEmail: 'standalone@example.com',
    customerPhone: '+2348012345678',
    customerAddress: 'Abuja',
    note: 'Invoice-specific note',
    discountNgn: 100,
    includeDiscount: true,
    taxPercent: 10,
    includeTax: false,
    includeInstallation: true,
    deficitNgn: 0,
    includeDeduction: false,
    deductionReason: '',
    items: invoiceItems,
  });
  assert.equal(invoiceUpdate.totalNgn, 2900);
  const overriddenPricing = database!.prepare(
    'SELECT include_discount, include_tax, include_installation, deficit_ngn, include_deduction, deduction_reason, total_ngn FROM invoices WHERE id=?'
  ).get(standaloneInvoice.id) as {
    include_discount: number;
    include_tax: number;
    include_installation: number;
    deficit_ngn: number;
    include_deduction: number;
    deduction_reason: string;
    total_ngn: number;
  };
  assert.deepEqual({ ...overriddenPricing }, {
    include_discount: 1,
    include_tax: 0,
    include_installation: 1,
    deficit_ngn: 0,
    include_deduction: 0,
    deduction_reason: '',
    total_ngn: 2900,
  });

  addEnquiry('enq-expiry', 'expiry@example.com', true);
  const expiringQuote = workflow!.saveQuotation(actor, {
    enquiryId: 'enq-expiry',
    customerName: 'Expiry Customer',
    scope: 'Solar system',
    terms: '',
    note: '',
    discountNgn: 0,
    taxPercent: 0,
    items: [{ sku: 'INV-3', description: 'Solar inverter', unit: 'unit', qty: 1, unitPriceNgn: 1000 }],
    submitForApproval: true,
  });
  database!.prepare('UPDATE quotations SET valid_until=? WHERE id=?').run(dateOffset(-1), expiringQuote.id);
  assert.throws(() => workflow!.decideQuotation(actor, expiringQuote.id, 'Approved'), /quotation has expired/i);
  const renewed = workflow!.renewQuotation(actor, expiringQuote.id);
  assert.equal(renewed.validUntil, dateOffset(7));
  assert.equal(workflow!.decideQuotation(actor, expiringQuote.id, 'Approved').status, 'Approved');
});

test('catalog editing uploads multiple images, removes gallery entries, and saves price and description', () => {
  const actor: StaffMember = {
    id: 'catalog-admin',
    name: 'Catalog Admin',
    email: 'catalog-admin@example.com',
    phone: '',
    role: 'admin',
    title: 'Administrator',
    skills: '',
    status: 'Active',
    createdAt: new Date().toISOString(),
  };
  const baseItem = {
    sku: 'TEST-GALLERY',
    name: 'Test solar panel',
    itemType: 'equipment' as const,
    category: 'Solar Panels',
    grade: 'Standard',
    unit: 'panel',
    priceNgn: 100000,
    stockQty: 20,
    capacityKw: null,
    watts: 500,
    description: 'Initial description',
    imagePath: '',
    imagePaths: [],
  };
  const created = workflow!.upsertCatalogItem(actor, {
    ...baseItem,
    imageDataUrls: [
      'data:image/jpeg;base64,AA==',
      'data:image/png;base64,AA==',
    ],
  });
  assert.equal(created.imagePaths.length, 2);
  assert.equal(created.imagePath, created.imagePaths[0]);

  const updated = workflow!.upsertCatalogItem(actor, {
    ...baseItem,
    priceNgn: 125000,
    description: 'Updated solar panel description',
    imagePath: created.imagePaths[0],
    imagePaths: [created.imagePaths[0]],
  });
  const stored = database!.prepare(
    'SELECT price_ngn, description, image_path, image_paths_json FROM catalog_items WHERE sku=?'
  ).get('TEST-GALLERY') as {
    price_ngn: number;
    description: string;
    image_path: string;
    image_paths_json: string;
  };
  assert.equal(updated.imagePaths.length, 1);
  assert.deepEqual(JSON.parse(stored.image_paths_json), [created.imagePaths[0]]);
  assert.equal(stored.image_path, created.imagePaths[0]);
  assert.equal(stored.price_ngn, 125000);
  assert.equal(stored.description, 'Updated solar panel description');

  assert.throws(
    () => workflow!.upsertCatalogItem(actor, {
      ...baseItem,
      imagePaths: Array.from({ length: 10 }, (_, index) => `/images/${index}.jpg`),
      imageDataUrls: ['data:image/jpeg;base64,AA=='],
    }),
    /up to 10 images/,
  );
});

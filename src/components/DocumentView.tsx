import { ArrowLeft, CheckCircle2, Download, Mail, Plus, Printer, Save, Share2, Trash2, XCircle } from 'lucide-react';
import { useEffect, useState } from 'react';
import { api } from '../lib/api';
import { listenForCustomerLogout } from '../lib/auth-sync';
import { calculateDocumentTotals, formatNgn, hasInstallationChargeLine } from '../lib/solar';
import { createDocumentPdf, downloadDocumentPdf, getDocumentFilename } from '../lib/document-pdf';
import { amountInNairaWords } from '../lib/currency-words';
import { notifyUser } from '../lib/notifications';
import type { BankDetails, LineItem } from '../lib/types';

interface DocumentViewProps {
  type: 'quote' | 'invoice';
  id: string;
  canEmail: boolean;
  canEdit: boolean;
  canApprove: boolean;
  bankDetails: BankDetails;
  onBack: () => void;
}

interface DocumentEditDraft {
  customerName: string;
  customerEmail: string;
  customerPhone: string;
  customerAddress: string;
  scope: string;
  terms: string;
  note: string;
  discountNgn: number;
  includeDiscount: boolean;
  taxPercent: number;
  includeTax: boolean;
  includeInstallation: boolean;
  deficitNgn: number;
  includeDeduction: boolean;
  deductionReason: string;
  items: LineItem[];
}

let companyLogoPromise: Promise<string> | null = null;

function loadCompanyLogoDataUrl(): Promise<string> {
  if (!companyLogoPromise) {
    companyLogoPromise = fetch('/assets/hisotech-logo-mark.png')
      .then(async (response) => {
        if (!response.ok) throw new Error('The company logo could not be loaded for the PDF.');
        return response.blob();
      })
      .then((blob) => new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onerror = () => reject(new Error('The company logo could not be read for the PDF.'));
        reader.onload = () => {
          if (typeof reader.result !== 'string') {
            reject(new Error('The company logo could not be converted for the PDF.'));
            return;
          }
          resolve(reader.result);
        };
        reader.readAsDataURL(blob);
      }))
      .catch((error: unknown) => {
        companyLogoPromise = null;
        throw error;
      });
  }
  return companyLogoPromise;
}

function documentPdfData(doc: Record<string, unknown>, type: 'quote' | 'invoice') {
  const bank = doc.bankDetails && typeof doc.bankDetails === 'object'
    ? doc.bankDetails as BankDetails
    : undefined;
  return {
    type,
    documentCode: String(doc.documentCode || 'document'),
    customerName: String(doc.customerName || 'Customer'),
    location: String(doc.location || ''),
    phone: String(doc.phone || ''),
    email: String(doc.email || ''),
    refCode: String(doc.refCode || ''),
    showEnquiryRef: type === 'invoice' || (doc.enquiryId !== null && doc.enquiryId !== undefined),
    issuedDate: String(doc.issuedDate || ''),
    dueDate: String(doc.dueDate || ''),
    validUntil: String(doc.validUntil || ''),
    status: String(doc.status || ''),
    scope: String(doc.scope || ''),
    terms: String(doc.terms || ''),
    note: String(doc.note || ''),
    discountNgn: Number(doc.discountNgn || 0),
    includeDiscount: doc.includeDiscount !== false,
    taxPercent: Number(doc.taxPercent || 0),
    includeTax: doc.includeTax !== false,
    includeInstallation: doc.includeInstallation === undefined
      ? hasInstallationChargeLine(Array.isArray(doc.items) ? doc.items as LineItem[] : [])
      : doc.includeInstallation !== false,
    deficitNgn: Number(doc.deficitNgn || 0),
    includeDeduction: doc.includeDeduction === true,
    deductionReason: String(doc.deductionReason || ''),
    items: Array.isArray(doc.items) ? doc.items as LineItem[] : [],
    bankDetails: bank,
  };
}

function formatDocumentItemNumber(amount: number): string {
  return formatNgn(amount).replace(/^₦/, '');
}

function sampleDocument(type: 'quote' | 'invoice', bankDetails: BankDetails): Record<string, unknown> {
  const issuedDate = new Date();
  const formatDate = (date: Date) => date.toISOString().slice(0, 10);
  const validUntil = new Date(issuedDate);
  validUntil.setDate(validUntil.getDate() + 7);
  const dueDate = new Date(issuedDate);
  dueDate.setDate(dueDate.getDate() + 7);
  const items: LineItem[] = [
    { sku: 'SAMPLE-INV-3KVA', description: '3KVA 24V Hybrid Inverter', unit: 'unit', qty: 1, unitPriceNgn: 400_000 },
    { sku: 'SAMPLE-BAT-5KWH', description: '5KWH 24V Lithium Ion Battery Bank', unit: 'unit', qty: 1, unitPriceNgn: 1_230_000 },
    { sku: 'SAMPLE-PV-2.5KW', description: '2.5KW Monocrystalline Solar Array', unit: 'panel', qty: 6, unitPriceNgn: 120_000 },
    { sku: 'SAMPLE-ACCESSORIES', description: 'Installation Accessories', unit: 'lot', qty: 1, unitPriceNgn: 430_000 },
    { sku: 'SAMPLE-INSTALLATION', description: 'Logistics and Installation', unit: 'lot', qty: 1, unitPriceNgn: 350_000 },
  ];

  return {
    type,
    documentCode: type === 'invoice' ? 'SAMPLE-INV-001' : 'SAMPLE-QUO-001',
    enquiryId: 'SAMPLE-ENQ-001',
    refCode: 'SAMPLE-REF-001',
    customerName: 'Sample Customer',
    location: 'Sample Site, Abuja',
    phone: 'N/A',
    email: '',
    status: type === 'invoice' ? 'Sample' : 'Approved',
    customerAccepted: false,
    issuedDate: formatDate(issuedDate),
    validUntil: formatDate(validUntil),
    dueDate: formatDate(dueDate),
    scope: 'Supply and installation of a 3kVA-5kWh-2.5kW solar hybrid inverter system.',
    terms: 'This example follows the supplied quotation. Quotation validity: 7 days.',
    note: 'Installation warranty is limited to installation work for 2 years. Product warranty coverage is subject to the manufacturer.',
    discountNgn: 0,
    includeDiscount: true,
    taxPercent: 0,
    includeTax: true,
    includeInstallation: false,
    deficitNgn: 0,
    includeDeduction: false,
    deductionReason: '',
    bankDetails,
    items,
  };
}

async function blobToBase64(blob: Blob): Promise<string> {
  const bytes = new Uint8Array(await blob.arrayBuffer());
  let binary = '';
  for (let offset = 0; offset < bytes.length; offset += 0x8000) {
    binary += String.fromCharCode(...bytes.subarray(offset, offset + 0x8000));
  }
  return btoa(binary);
}

export function DocumentView({ type, id, canEmail, canEdit, canApprove, bankDetails, onBack }: DocumentViewProps) {
  const [doc, setDoc] = useState<Record<string, unknown> | null>(null);
  const [error, setError] = useState('');
  const [actionMessage, setActionMessage] = useState('');
  const [busy, setBusy] = useState(false);
  const [editing, setEditing] = useState(false);
  const [editDraft, setEditDraft] = useState<DocumentEditDraft | null>(null);
  const [mobileItemEditor, setMobileItemEditor] = useState<{ index: number; item: LineItem } | null>(null);
  const isSample = id === 'sample-quote' || id === 'sample-invoice';

  useEffect(() => {
    const originalTitle = document.title;
    return () => {
      document.title = originalTitle;
    };
  }, []);

  useEffect(() => {
    if (doc) {
      const documentName = String(doc.documentCode || (type === 'invoice' ? 'Invoice' : 'Quotation'));
      document.title = getDocumentFilename(documentName, String(doc.scope || ''));
    }
  }, [doc, type]);

  useEffect(() => {
    let active = true;
    setDoc(null);
    setError('');
    setActionMessage('');
    if (isSample) {
      setDoc(sampleDocument(type, bankDetails));
      return () => {
        active = false;
      };
    }

    api
      .getDocument(type, id)
      .then((result) => {
        if (active) setDoc(result);
      })
      .catch((err) => {
        if (active) setError((err as Error).message);
      });
    return () => {
      active = false;
    };
  }, [type, id, bankDetails, isSample]);

  useEffect(() => {
    if (canEmail || isSample) return;
    return listenForCustomerLogout(() => {
      setDoc(null);
      setError('Your customer session ended in another tab. Sign in again to view this document.');
    });
  }, [canEmail, isSample]);

  async function createPdf() {
    if (!doc) throw new Error('Document is not ready.');
    return createDocumentPdf({
      ...documentPdfData(doc, type),
      logoDataUrl: await loadCompanyLogoDataUrl(),
    });
  }

  async function handleDownload() {
    setBusy(true);
    setActionMessage('');
    try {
      const blob = await createPdf();
      const filename = getDocumentFilename(
        String(doc?.documentCode || (type === 'invoice' ? 'Invoice' : 'Quotation')),
        String(doc?.scope || '')
      );
      downloadDocumentPdf(blob, filename);
      setActionMessage('PDF downloaded.');
      notifyUser('PDF downloaded.');
    } catch (actionError) {
      setActionMessage((actionError as Error).message);
      notifyUser((actionError as Error).message, 'error');
    } finally {
      setBusy(false);
    }
  }

  async function handleShare() {
    setBusy(true);
    setActionMessage('');
    try {
      const blob = await createPdf();
      const filename = `${getDocumentFilename(
        String(doc?.documentCode || (type === 'invoice' ? 'Invoice' : 'Quotation')),
        String(doc?.scope || '')
      )}.pdf`;
      const file = new File([blob], filename, { type: 'application/pdf' });
      if (typeof navigator.share !== 'function' || (navigator.canShare && !navigator.canShare({ files: [file] }))) {
        setActionMessage('This browser cannot share PDF attachments. Download the PDF, then attach it in WhatsApp or your mail app.');
        return;
      }
      await navigator.share({
        title: filename.replace(/\.pdf$/i, ''),
        files: [file],
      });
      setActionMessage('PDF shared.');
      notifyUser('PDF shared.');
    } catch (actionError) {
      if ((actionError as Error).name !== 'AbortError') {
        setActionMessage((actionError as Error).message);
        notifyUser((actionError as Error).message, 'error');
      }
    } finally {
      setBusy(false);
    }
  }

  async function handleEmail() {
    if (isSample || !isApprovedDocument) return;
    const customerEmail = String(doc?.email || doc?.customerEmail || '').trim();
    const emailError = !customerEmail
      ? 'Customer email missing. Add an email address to the customer details before emailing this document.'
      : !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(customerEmail)
        ? 'Customer email is invalid. Add a valid email address to the customer details before emailing this document.'
        : '';
    if (emailError) {
      setActionMessage(emailError);
      notifyUser(emailError, 'error');
      return;
    }

    setBusy(true);
    setActionMessage('');
    let emailRequestStarted = false;
    try {
      const blob = await createPdf();
      if (blob.size > 2 * 1024 * 1024) {
        throw new Error('This PDF exceeds the 2MB email attachment limit.');
      }
      const filename = `${getDocumentFilename(
        String(doc?.documentCode || (type === 'invoice' ? 'Invoice' : 'Quotation')),
        String(doc?.scope || '')
      )}.pdf`;
      const attachmentData = await blobToBase64(blob);
      emailRequestStarted = true;
      await api.sendDocumentEmail({
        type,
        id,
        attachment: {
          name: filename,
          mimeType: 'application/pdf',
          data: attachmentData,
          size: blob.size,
        },
      });
      setActionMessage('PDF emailed to the customer address on file.');
      notifyUser('PDF emailed to the customer address on file.');
    } catch (actionError) {
      setActionMessage((actionError as Error).message);
      if (!emailRequestStarted || actionError instanceof TypeError) {
        notifyUser((actionError as Error).message, 'error');
      }
    } finally {
      setBusy(false);
    }
  }

  function saveMobileItem() {
    if (!mobileItemEditor) return;
    const { index, item } = mobileItemEditor;
    setEditDraft((current) => current
      ? {
          ...current,
          items: current.items.map((draftItem, draftIndex) => draftIndex === index ? item : draftItem),
        }
      : current);
    setMobileItemEditor(null);
  }

  function deleteMobileItem() {
    if (!mobileItemEditor) return;
    const { index } = mobileItemEditor;
    setEditDraft((current) => current
      ? { ...current, items: current.items.filter((_item, itemIndex) => itemIndex !== index) }
      : current);
    setMobileItemEditor(null);
  }

  function startEditing() {
    if (!doc) return;
    setMobileItemEditor(null);
    setEditDraft({
      customerName: String(doc.customerName || ''),
      customerEmail: String(doc.email || ''),
      customerPhone: String(doc.phone || ''),
      customerAddress: String(doc.customerAddress || doc.location || ''),
      scope: String(doc.scope || ''),
      terms: String(doc.terms || ''),
      note: String(doc.note || ''),
      discountNgn: Number(doc.discountNgn || 0),
      includeDiscount: doc.includeDiscount !== false,
      taxPercent: Number(doc.taxPercent || 0),
      includeTax: doc.includeTax !== false,
      includeInstallation: doc.includeInstallation === undefined
        ? hasInstallationChargeLine(Array.isArray(doc.items) ? doc.items as LineItem[] : [])
        : doc.includeInstallation !== false,
      deficitNgn: Number(doc.deficitNgn || 0),
      includeDeduction: doc.includeDeduction === true,
      deductionReason: String(doc.deductionReason || ''),
      items: (Array.isArray(doc.items) ? doc.items as LineItem[] : [])
        .filter((item) => !hasInstallationChargeLine([item]))
        .map((item) => ({ ...item })),
    });
    setEditing(true);
    setActionMessage('');
  }

  async function handleSaveDocument() {
    if (!doc || !editDraft) return;
    setBusy(true);
    setActionMessage('');
    try {
      if (type === 'quote') {
        await api.saveQuote({
          quoteId: id,
          enquiryId: typeof doc.enquiryId === 'string' ? doc.enquiryId : null,
          standalone: doc.enquiryId === null || doc.enquiryId === undefined,
          customerName: editDraft.customerName,
          customerEmail: editDraft.customerEmail,
          customerPhone: editDraft.customerPhone,
          customerAddress: editDraft.customerAddress,
          scope: editDraft.scope,
          terms: editDraft.terms,
          note: editDraft.note,
          discountNgn: editDraft.discountNgn,
          includeDiscount: editDraft.includeDiscount,
          taxPercent: editDraft.taxPercent,
          includeTax: editDraft.includeTax,
          includeInstallation: editDraft.includeInstallation,
          deficitNgn: editDraft.deficitNgn,
          includeDeduction: editDraft.includeDeduction,
          deductionReason: editDraft.deductionReason.trim(),
          items: editDraft.items,
          submitForApproval: true,
        });
      } else {
        await api.updateInvoiceDocument({
          id,
          customerName: editDraft.customerName,
          customerEmail: editDraft.customerEmail,
          customerPhone: editDraft.customerPhone,
          customerAddress: editDraft.customerAddress,
          note: editDraft.note,
          discountNgn: editDraft.discountNgn,
          includeDiscount: editDraft.includeDiscount,
          taxPercent: editDraft.taxPercent,
          includeTax: editDraft.includeTax,
          includeInstallation: editDraft.includeInstallation,
          deficitNgn: editDraft.deficitNgn,
          includeDeduction: editDraft.includeDeduction,
          deductionReason: editDraft.deductionReason.trim(),
          items: editDraft.items,
        });
      }
      const updated = await api.getDocument(type, id);
      setDoc(updated);
      setEditDraft(null);
      setMobileItemEditor(null);
      setEditing(false);
      setActionMessage(`${type === 'quote' ? 'Quotation' : 'Invoice'} saved and returned for Director approval.`);
      notifyUser(`${type === 'quote' ? 'Quotation' : 'Invoice'} saved and submitted for approval.`);
    } catch (actionError) {
      setActionMessage((actionError as Error).message);
      notifyUser((actionError as Error).message, 'error');
    } finally {
      setBusy(false);
    }
  }

  async function handleApproval(decision: 'Approved' | 'Rejected') {
    setBusy(true);
    setActionMessage('');
    try {
      if (type === 'quote') await api.decideQuote(id, decision);
      else await api.decideInvoice(id, decision);
      const updated = await api.getDocument(type, id);
      setDoc(updated);
      setActionMessage(`${type === 'quote' ? 'Quotation' : 'Invoice'} ${decision.toLowerCase()}.`);
      notifyUser(`${type === 'quote' ? 'Quotation' : 'Invoice'} ${decision.toLowerCase()}.`);
    } catch (actionError) {
      setActionMessage((actionError as Error).message);
      notifyUser((actionError as Error).message, 'error');
    } finally {
      setBusy(false);
    }
  }

  if (error) {
    return (
      <div className="mx-auto max-w-3xl px-4 py-12">
        <p className="rounded-lg border border-red-200 bg-red-50 p-4 text-sm text-red-700">{error}</p>
        <button type="button" onClick={onBack} className="mt-4 text-sm font-semibold text-[#081E3E] underline">
          Back
        </button>
      </div>
    );
  }

  if (!doc) {
    return <div className="mx-auto max-w-4xl px-4 py-12 text-sm text-slate-500">Loading document...</div>;
  }

  const items = ((doc.items as LineItem[]) || [])
    .filter((item) => doc.includeInstallation !== false || !hasInstallationChargeLine([item]));
  const totals = calculateDocumentTotals(
    items,
    doc.includeDiscount === false ? 0 : Number(doc.discountNgn || 0),
    doc.includeTax === false ? 0 : Number(doc.taxPercent || 0),
    doc.includeInstallation === undefined ? hasInstallationChargeLine(items) : doc.includeInstallation !== false,
    Number(doc.deficitNgn || 0),
    doc.includeDeduction === true,
    String(doc.deductionReason || '')
  );
  const isInvoice = doc.type === 'invoice';
  const isApprovedDocument = isInvoice
    ? doc.approvalStatus === 'Approved'
    : doc.status === 'Approved' || doc.status === 'Invoiced';
  const bank = doc.bankDetails as { bankName?: string; accountName?: string; accountNumber?: string } | undefined;
  const hasBankDetails = Boolean(bank && Object.values(bank).some(Boolean));
  const itemDescription = (item: LineItem) => hasInstallationChargeLine([item])
    ? item.description.replace(/\s*\(20% of priced items(?: after discount)?\)/i, '')
    : item.description;

  return (
    <div className="document-print mx-auto max-w-4xl px-3 py-5 sm:px-6 sm:py-8">
      <div className="no-print mb-6 flex flex-wrap items-center justify-between gap-3">
        <button
          type="button"
          onClick={onBack}
          className="inline-flex items-center gap-2 rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-semibold text-slate-700 hover:border-[#081E3E]"
        >
          <ArrowLeft className="h-4 w-4" />
          Back
        </button>
        <div className="flex flex-wrap gap-2">
          {canEdit && !isSample && !editing && (
            <button type="button" disabled={busy} onClick={startEditing} className="inline-flex items-center gap-2 rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-semibold text-slate-700 hover:border-[#081E3E] disabled:opacity-60">
              Edit document
            </button>
          )}
          {canApprove && !isSample && (
            <>
              <button
                type="button"
                disabled={busy || (isInvoice ? doc.approvalStatus !== 'Pending MD' : doc.status !== 'Pending MD')}
                onClick={() => void handleApproval('Approved')}
                className="inline-flex items-center gap-2 rounded-lg bg-emerald-700 px-3 py-2 text-sm font-semibold text-white hover:bg-emerald-800 disabled:cursor-not-allowed disabled:opacity-50"
              >
                <CheckCircle2 className="h-4 w-4" /> Approve
              </button>
              <button
                type="button"
                disabled={busy || (isInvoice ? doc.approvalStatus !== 'Pending MD' : doc.status !== 'Pending MD')}
                onClick={() => void handleApproval('Rejected')}
                className="inline-flex items-center gap-2 rounded-lg border border-red-300 bg-white px-3 py-2 text-sm font-semibold text-red-700 hover:bg-red-50 disabled:cursor-not-allowed disabled:opacity-50"
              >
                <XCircle className="h-4 w-4" /> Reject
              </button>
            </>
          )}
          <button type="button" disabled={busy} onClick={handleDownload} className="inline-flex items-center gap-2 rounded-lg bg-[#081E3E] px-3 py-2 text-sm font-semibold text-white hover:bg-[#D61F26] disabled:opacity-60">
            <Download className="h-4 w-4" /> Download PDF
          </button>
          <button type="button" disabled={busy} onClick={handleShare} className="inline-flex items-center gap-2 rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-semibold text-slate-700 hover:border-[#081E3E] disabled:opacity-60">
            <Share2 className="h-4 w-4" /> Share PDF
          </button>
          {canEmail && !isSample && (
            <button type="button" disabled={busy || !isApprovedDocument} onClick={handleEmail} title={!isApprovedDocument ? 'Director approval is required before emailing this document.' : undefined} className="inline-flex items-center gap-2 rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-semibold text-slate-700 hover:border-[#081E3E] disabled:cursor-not-allowed disabled:opacity-50">
              <Mail className="h-4 w-4" /> Email customer
            </button>
          )}
          <button type="button" disabled={busy} onClick={() => window.print()} className="inline-flex items-center gap-2 rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-semibold text-slate-700 hover:border-[#081E3E] disabled:opacity-60">
            <Printer className="h-4 w-4" /> Print
          </button>
        </div>
      </div>
      {actionMessage && <p role="status" className="no-print mb-4 rounded-lg border border-slate-200 bg-white p-3 text-sm text-slate-700 dark:border-slate-700 dark:bg-[#0B1D39] dark:text-slate-200">{actionMessage}</p>}
      {editing && editDraft && (
        <section className="no-print mb-6 space-y-4 rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-700 dark:bg-[#0B1D39]">
          <h2 className="text-lg font-bold text-[#081E3E] dark:text-white">Edit {isInvoice ? 'invoice' : 'quotation'}</h2>
          <div className="grid gap-3 sm:grid-cols-2">
            <label className="text-xs font-medium">Customer name
              <input maxLength={150} value={editDraft.customerName} onChange={(event) => setEditDraft({ ...editDraft, customerName: event.target.value })} className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm dark:border-slate-700 dark:bg-[#061327]" />
            </label>
            <label className="text-xs font-medium">Customer email
              <input type="email" maxLength={190} value={editDraft.customerEmail} onChange={(event) => setEditDraft({ ...editDraft, customerEmail: event.target.value })} className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm dark:border-slate-700 dark:bg-[#061327]" />
            </label>
            <label className="text-xs font-medium">Phone
              <input maxLength={40} value={editDraft.customerPhone} onChange={(event) => setEditDraft({ ...editDraft, customerPhone: event.target.value })} className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm dark:border-slate-700 dark:bg-[#061327]" />
            </label>
            <label className="text-xs font-medium">Address
              <input maxLength={255} value={editDraft.customerAddress} onChange={(event) => setEditDraft({ ...editDraft, customerAddress: event.target.value })} className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm dark:border-slate-700 dark:bg-[#061327]" />
            </label>
          </div>
          {!isInvoice && (
            <div className="grid gap-3 sm:grid-cols-2">
              <label className="text-xs font-medium">Technical scope
                <textarea rows={2} maxLength={2000} value={editDraft.scope} onChange={(event) => setEditDraft({ ...editDraft, scope: event.target.value })} className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm dark:border-slate-700 dark:bg-[#061327]" />
              </label>
            </div>
          )}
          <label className="block text-xs font-medium">Document note
            <textarea rows={3} maxLength={4000} value={editDraft.note} onChange={(event) => setEditDraft({ ...editDraft, note: event.target.value })} className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm dark:border-slate-700 dark:bg-[#061327]" />
          </label>
          <fieldset className="space-y-3 rounded-lg border border-slate-200 p-3 dark:border-slate-700">
            <legend className="px-1 text-xs font-semibold">Pricing options</legend>
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              <label className="text-xs font-medium">
                <span className="flex items-center gap-2">
                  <input type="checkbox" checked={editDraft.includeDiscount} onChange={(event) => setEditDraft({ ...editDraft, includeDiscount: event.target.checked })} className="h-4 w-4 accent-[#D61F26]" />
                  Include discount
                </span>
                <input type="number" min={0} value={editDraft.discountNgn} disabled={!editDraft.includeDiscount} onChange={(event) => setEditDraft({ ...editDraft, discountNgn: Number(event.target.value) || 0 })} className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm disabled:cursor-not-allowed disabled:opacity-50 dark:border-slate-700 dark:bg-[#061327]" />
              </label>
              <label className="text-xs font-medium">
                <span className="flex items-center gap-2">
                  <input type="checkbox" checked={editDraft.includeTax} onChange={(event) => setEditDraft({ ...editDraft, includeTax: event.target.checked })} className="h-4 w-4 accent-[#D61F26]" />
                  Include tax / VAT
                </span>
                <input type="number" min={0} max={100} step="0.5" value={editDraft.taxPercent} disabled={!editDraft.includeTax} onChange={(event) => setEditDraft({ ...editDraft, taxPercent: Number(event.target.value) || 0 })} className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm disabled:cursor-not-allowed disabled:opacity-50 dark:border-slate-700 dark:bg-[#061327]" />
              </label>
              <label className="text-xs font-medium">
                <span className="flex items-center gap-2">
                  <input type="checkbox" checked={editDraft.includeInstallation} onChange={(event) => setEditDraft({ ...editDraft, includeInstallation: event.target.checked })} className="h-4 w-4 accent-[#D61F26]" />
                  Include installation &amp; commissioning (20%)
                </span>
                <span className="mt-2 block text-slate-500">
                  {editDraft.includeInstallation
                    ? formatNgn(calculateDocumentTotals(editDraft.items, 0, 0, true).installation)
                    : 'Excluded'}
                </span>
              </label>
            </div>
          </fieldset>
          <fieldset className="space-y-3 rounded-lg border border-slate-200 p-3 dark:border-slate-700">
            <legend className="px-1 text-xs font-semibold">Deduction</legend>
            <label className="flex items-center gap-2 text-xs font-medium">
              <input type="checkbox" checked={editDraft.includeDeduction} onChange={(event) => setEditDraft({ ...editDraft, includeDeduction: event.target.checked })} className="h-4 w-4 accent-[#D61F26]" />
              Include deduction
            </label>
            <div className="grid gap-3 sm:grid-cols-2">
              <label className="text-xs font-medium">Deduction amount
                <input type="number" min={0} step="1" value={editDraft.deficitNgn} disabled={!editDraft.includeDeduction} onChange={(event) => setEditDraft({ ...editDraft, deficitNgn: Number(event.target.value) || 0 })} className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm disabled:cursor-not-allowed disabled:opacity-50 dark:border-slate-700 dark:bg-[#061327]" />
              </label>
              <label className="text-xs font-medium">Reason for deduction
                <textarea rows={2} maxLength={500} value={editDraft.deductionReason} disabled={!editDraft.includeDeduction} onChange={(event) => setEditDraft({ ...editDraft, deductionReason: event.target.value })} className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm disabled:cursor-not-allowed disabled:opacity-50 dark:border-slate-700 dark:bg-[#061327]" />
              </label>
            </div>
            <p className="text-[11px] text-slate-500 dark:text-slate-400">
              A deduction is applied only when both an amount and reason are provided.
            </p>
          </fieldset>
          <div className="space-y-2 rounded-lg border border-slate-200 p-3 dark:border-slate-700">
            <h3 className="text-sm font-bold">Line items</h3>
            {editDraft.items.map((item, index) => (
              <div key={`${item.sku}-${index}`} className="grid grid-cols-12 gap-2 rounded-lg border border-slate-200 p-2 md:rounded-none md:border-0 md:p-0 dark:border-slate-700">
                <button
                  type="button"
                  aria-label={`Edit line item ${index + 1}: ${item.description}`}
                  onClick={() => setMobileItemEditor({ index, item: { ...item } })}
                  className="col-span-11 flex min-w-0 flex-col items-start gap-1 rounded-lg px-2 py-2 text-left md:hidden"
                >
                  <span className="text-xs font-semibold uppercase tracking-wide text-slate-500">Item name</span>
                  <span className="break-words text-base font-semibold text-slate-900 dark:text-white">{item.description || 'Untitled item'}</span>
                  <span className="text-sm text-slate-600 dark:text-slate-300">
                    Qty: {item.qty} <span aria-hidden="true">·</span> Unit price: {item.isTbd ? 'TBD' : formatNgn(item.unitPriceNgn)}
                  </span>
                  <span className="text-xs font-medium text-[#B0171D]">Tap to edit</span>
                </button>
                <input aria-label="Item description" value={item.description} onChange={(event) => setEditDraft({
                  ...editDraft,
                  items: editDraft.items.map((current, currentIndex) => currentIndex === index
                    ? { ...current, description: event.target.value }
                    : current),
                })} className="hidden rounded-lg border border-slate-300 px-2 py-2 text-xs md:col-span-6 md:block dark:border-slate-700 dark:bg-[#061327]" />
                <input aria-label="Item quantity" type="number" min={1} value={item.qty} onChange={(event) => setEditDraft({
                  ...editDraft,
                  items: editDraft.items.map((current, currentIndex) => currentIndex === index
                    ? { ...current, qty: Number(event.target.value) }
                    : current),
                })} className="hidden rounded-lg border border-slate-300 px-2 py-2 text-xs md:col-span-2 md:block dark:border-slate-700 dark:bg-[#061327]" />
                <input aria-label="Item unit price" type="number" min={0} value={item.unitPriceNgn} onChange={(event) => setEditDraft({
                  ...editDraft,
                  items: editDraft.items.map((current, currentIndex) => currentIndex === index
                    ? { ...current, unitPriceNgn: Number(event.target.value) }
                    : current),
                })} className="hidden rounded-lg border border-slate-300 px-2 py-2 text-xs md:col-span-3 md:block dark:border-slate-700 dark:bg-[#061327]" />
                <button type="button" aria-label="Delete line item" onClick={() => setEditDraft({
                  ...editDraft,
                  items: editDraft.items.filter((_, currentIndex) => currentIndex !== index),
                })} className="hidden items-center justify-center rounded-lg border border-red-200 text-red-600 hover:bg-red-50 md:col-span-1 md:inline-flex dark:border-red-900 dark:text-red-300">
                  <Trash2 className="h-4 w-4" />
                </button>
              </div>
            ))}
            <button type="button" onClick={() => setEditDraft({
              ...editDraft,
              items: [...editDraft.items, {
                sku: 'CUSTOM',
                description: 'Additional Component',
                unit: 'unit',
                qty: 1,
                unitPriceNgn: 0,
                isTbd: true,
              }],
            })} className="inline-flex items-center gap-2 rounded-lg border border-[#D61F26]/30 bg-red-50 px-3 py-2 text-xs font-semibold text-[#B0171D] hover:bg-red-100 dark:bg-red-950/30 dark:text-red-200">
              <Plus className="h-4 w-4" /> Add line item
            </button>
          </div>
          <div className="flex flex-wrap justify-end gap-2">
            <button type="button" disabled={busy} onClick={() => { setEditing(false); setEditDraft(null); setMobileItemEditor(null); }} className="rounded-lg border border-slate-300 px-4 py-2 text-sm font-semibold dark:border-slate-700">Cancel</button>
            <button type="button" disabled={busy || !editDraft.items.length} onClick={() => void handleSaveDocument()} className="inline-flex items-center gap-2 rounded-lg bg-[#D61F26] px-4 py-2 text-sm font-semibold text-white disabled:opacity-50">
              <Save className="h-4 w-4" /> Save for approval
            </button>
          </div>
        </section>
      )}

      {editing && editDraft && mobileItemEditor && (
        <div
          className="no-print fixed inset-0 z-[70] flex items-end justify-center bg-slate-950/60 p-0 md:items-center md:p-4"
          role="presentation"
          onClick={(event) => {
            if (event.target === event.currentTarget) setMobileItemEditor(null);
          }}
          onKeyDown={(event) => {
            if (event.key === 'Escape') setMobileItemEditor(null);
          }}
        >
          <section
            role="dialog"
            aria-modal="true"
            aria-labelledby="mobile-line-item-title"
            className="max-h-[90dvh] w-full overflow-y-auto rounded-t-2xl bg-white p-5 pb-[max(1.25rem,env(safe-area-inset-bottom))] shadow-2xl dark:bg-[#0B1D39] md:max-w-xl md:rounded-2xl"
          >
            <div className="mb-5 flex items-start justify-between gap-4">
              <div>
                <h2 id="mobile-line-item-title" className="text-lg font-bold text-[#081E3E] dark:text-white">
                  Edit line item {mobileItemEditor.index + 1}
                </h2>
                <p className="mt-1 text-sm text-slate-500 dark:text-slate-300">
                  Changes stay in this document draft until you save it for approval.
                </p>
              </div>
              <button
                type="button"
                aria-label="Close line item editor"
                onClick={() => setMobileItemEditor(null)}
                className="rounded-lg p-2 text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                <XCircle className="h-5 w-5" />
              </button>
            </div>
            <div className="space-y-4">
              <label className="block text-sm font-semibold text-slate-700 dark:text-slate-200">
                Item name
                <input
                  value={mobileItemEditor.item.description}
                  onChange={(event) => setMobileItemEditor((current) => current
                    ? { ...current, item: { ...current.item, description: event.target.value } }
                    : current)}
                  className="mt-1.5 w-full rounded-lg border border-slate-300 px-3 py-3 text-base dark:border-slate-600 dark:bg-[#061327]"
                />
              </label>
              <label className="block text-sm font-semibold text-slate-700 dark:text-slate-200">
                Quantity
                <input
                  type="number"
                  inputMode="decimal"
                  min={1}
                  value={mobileItemEditor.item.qty}
                  onChange={(event) => setMobileItemEditor((current) => current
                    ? { ...current, item: { ...current.item, qty: Number(event.target.value) } }
                    : current)}
                  className="mt-1.5 w-full rounded-lg border border-slate-300 px-3 py-3 text-base dark:border-slate-600 dark:bg-[#061327]"
                />
              </label>
              <label className="block text-sm font-semibold text-slate-700 dark:text-slate-200">
                Unit price (NGN)
                <input
                  type="number"
                  inputMode="decimal"
                  min={0}
                  value={mobileItemEditor.item.unitPriceNgn}
                  onChange={(event) => setMobileItemEditor((current) => current
                    ? { ...current, item: { ...current.item, unitPriceNgn: Number(event.target.value) } }
                    : current)}
                  className="mt-1.5 w-full rounded-lg border border-slate-300 px-3 py-3 text-base dark:border-slate-600 dark:bg-[#061327]"
                />
              </label>
            </div>
            <div className="mt-6 flex flex-col-reverse gap-3 sm:flex-row sm:items-center sm:justify-between">
              <button
                type="button"
                onClick={deleteMobileItem}
                className="inline-flex min-h-11 items-center justify-center gap-2 rounded-lg border border-red-300 px-4 py-2 text-sm font-semibold text-red-700 hover:bg-red-50 dark:border-red-800 dark:text-red-300 dark:hover:bg-red-950/30"
              >
                <Trash2 className="h-4 w-4" /> Delete item
              </button>
              <div className="flex gap-2 sm:justify-end">
                <button
                  type="button"
                  onClick={() => setMobileItemEditor(null)}
                  className="min-h-11 flex-1 rounded-lg border border-slate-300 px-4 py-2 text-sm font-semibold dark:border-slate-600 sm:flex-none"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={saveMobileItem}
                  className="min-h-11 flex-1 rounded-lg bg-[#081E3E] px-4 py-2 text-sm font-semibold text-white hover:bg-[#102d59] sm:flex-none"
                >
                  Save item
                </button>
              </div>
            </div>
          </section>
        </div>
      )}

      <article className="document-print-sheet overflow-hidden rounded-xl border border-slate-200 bg-white text-slate-900 shadow-sm">
        <div className="h-2 bg-[#D61F26]" />
        <div className="document-print-content p-4 sm:p-10">
          {isSample && (
            <div className="mb-5 rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-xs font-medium text-amber-900">
              Sample document for layout and pricing reference only. Do not use for payment or fulfilment.
            </div>
          )}
          <header className="flex flex-wrap items-start justify-between gap-6 border-b border-slate-200 pb-6">
            <div className="flex min-w-0 items-center gap-3">
              <img src="/assets/hisotech-logo-mark.png" alt="HI-SOTECH" className="h-12 w-12 shrink-0 object-contain" />
              <div className="min-w-0">
                <div className="font-display text-xl font-extrabold text-[#081E3E]">HI-SOTECH</div>
                <div className="break-words text-xs font-medium text-slate-500">
                  Solar Inverter Co. Ltd · No. 5 Adamu Fika St, Life Camp, Abuja
                </div>
              </div>
            </div>

            <div className="min-w-0 max-w-full text-right">
              <div className="text-xs font-semibold tracking-wider text-[#D61F26]">
                {isInvoice ? 'COMMERCIAL DOCUMENT' : 'TECHNICAL PROPOSAL'}
              </div>
              <h1 className="mt-1 text-2xl font-extrabold text-[#081E3E]">
                {isInvoice ? 'INVOICE' : 'QUOTATION'}
              </h1>
              <div className="font-mono-num mt-1 break-all text-sm font-bold text-slate-700">
                {String(doc.documentCode)}
                {!isInvoice && doc.revisionNo ? ` / R${String(doc.revisionNo)}` : ''}
              </div>
            </div>
          </header>

          <section className="mt-6 grid min-w-0 gap-6 sm:grid-cols-2">
            <div className="min-w-0">
              <div className="text-xs font-semibold uppercase tracking-wider text-slate-400">Prepared For</div>
              <div className="mt-1 break-words text-lg font-bold text-[#081E3E]">{String(doc.customerName)}</div>
              <p className="mt-1 break-words text-sm text-slate-600">{String(doc.location || '')}</p>
              <p className="font-mono-num break-words text-xs text-slate-500">
                {String(doc.phone || '')} {doc.email ? `· ${String(doc.email)}` : ''}
              </p>
            </div>
            <dl className="grid min-w-0 grid-cols-1 gap-3 rounded-lg bg-slate-50 p-4 text-right text-xs sm:grid-cols-2">
              {(isInvoice || (doc.enquiryId !== null && doc.enquiryId !== undefined)) && <div>
                <dt className="text-slate-500">Enquiry Ref</dt>
                <dd className="font-mono-num mt-0.5 break-words font-bold text-slate-900">{String(doc.refCode)}</dd>
              </div>}
              <div>
                <dt className="font-semibold text-slate-500">Issued Date</dt>
                <dd className="font-mono-num mt-0.5 break-words font-bold text-slate-900">{String(doc.issuedDate)}</dd>
              </div>
              <div>
                <dt className="font-semibold text-slate-500">{isInvoice ? 'Payment Due' : 'Valid Until'}</dt>
                <dd className="font-mono-num mt-0.5 break-words font-bold text-slate-900">
                  {String(isInvoice ? doc.dueDate : doc.validUntil)}
                </dd>
              </div>
              <div>
                <dt className="font-semibold text-slate-500">Status</dt>
                <dd className="mt-0.5 break-words font-bold text-[#081E3E]">
                  {isInvoice
                    ? `${String(doc.approvalStatus || 'Pending MD')} · ${doc.customerAccepted ? 'Customer Accepted' : 'Issued'}`
                    : String(doc.status)}
                </dd>
              </div>
            </dl>
          </section>

          {Boolean(doc.scope) && (
            <div className="mt-6 break-words rounded-lg border border-slate-200 bg-slate-50 p-4 text-[15px] font-bold capitalize text-slate-700 underline decoration-slate-500 underline-offset-2">
              Scope: {String(doc.scope)}
            </div>
          )}

          <div className="mt-6 space-y-3 md:hidden">
            {items.map((item, idx) => (
              <section key={`${item.sku}-${idx}`} className="min-w-0 rounded-lg border border-slate-200 p-3">
                <div className="flex min-w-0 items-start gap-3">
                  <span className="font-mono-num shrink-0 text-xs text-slate-500">{String(idx + 1).padStart(2, '0')}</span>
                  <div className="min-w-0 flex-1">
                    <h2 className="document-print-item-text break-words text-sm font-semibold text-slate-900">{itemDescription(item)}</h2>
                    {item.sku !== 'CUSTOM' && !hasInstallationChargeLine([item]) && (
                      <p className="font-mono-num mt-0.5 break-words text-xs text-slate-500">
                        {item.sku} · {item.unit}
                      </p>
                    )}
                  </div>
                </div>
                <dl className="mt-3 grid grid-cols-2 gap-x-3 gap-y-2 border-t border-slate-100 pt-3 text-xs">
                  <div>
                    <dt className="text-slate-500">Qty</dt>
                    <dd className="document-print-item-small font-mono-num mt-0.5 font-semibold">{item.qty}</dd>
                  </div>
                  <div className="text-right">
                    <dt className="text-slate-500">₦ Unit Price</dt>
                    <dd className="document-print-item-small font-mono-num mt-0.5 break-words font-semibold">{item.isTbd ? 'TBD' : formatDocumentItemNumber(item.unitPriceNgn)}</dd>
                  </div>
                  <div className="col-span-2 flex min-w-0 items-baseline justify-between gap-3 border-t border-slate-100 pt-2">
                    <dt className="shrink-0 text-slate-500">₦ Amount</dt>
                    <dd className="document-print-item-small font-mono-num break-words text-right font-bold text-slate-900">
                      {item.isTbd ? 'To Be Determined' : formatDocumentItemNumber(item.qty * item.unitPriceNgn)}
                    </dd>
                  </div>
                </dl>
              </section>
            ))}
          </div>

          <div className="document-print-table-wrap mt-6 hidden overflow-x-auto md:block">
            <table className="document-print-table w-full text-left text-sm">
              <thead className="border-b-2 border-[#081E3E] text-xs uppercase text-slate-600">
                <tr>
                  <th className="py-2.5 pr-3">No.</th>
                  <th className="py-2.5 pr-3">Description</th>
                  <th className="py-2.5 pr-3 text-right">Qty</th>
                  <th className="py-2.5 pr-3 text-right">₦ Unit Price</th>
                  <th className="py-2.5 text-right">₦ Amount</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {items.map((item, idx) => {
                  const description = itemDescription(item);
                  return (
                  <tr key={`${item.sku}-${idx}`}>
                    <td className="document-print-item-small font-mono-num py-3 pr-3 text-xs text-slate-500">
                      {String(idx + 1).padStart(2, '0')}
                    </td>
                    <td className="py-3 pr-3">
                      <div className="document-print-item-text font-semibold text-slate-900">{description}</div>
                      {item.sku !== 'CUSTOM' && !hasInstallationChargeLine([item]) && (
                        <div className="font-mono-num text-xs text-slate-500">
                          {item.sku} · {item.unit}
                        </div>
                      )}
                    </td>
                    <td className="document-print-item-text font-mono-num py-3 pr-3 text-right">{item.qty}</td>
                    <td className="document-print-item-text font-mono-num py-3 pr-3 text-right">{item.isTbd ? 'TBD' : formatDocumentItemNumber(item.unitPriceNgn)}</td>
                    <td className="document-print-item-text font-mono-num py-3 text-right font-semibold text-slate-900">
                      {item.isTbd ? 'To Be Determined' : formatDocumentItemNumber(item.qty * item.unitPriceNgn)}
                    </td>
                  </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          <div className="mt-6 grid gap-6 border-t border-slate-200 pt-6 sm:grid-cols-2">
            <div>
              {isInvoice && hasBankDetails && bank ? (
                <div className="rounded-lg border border-slate-200 bg-slate-50 p-4 text-xs">
                  <div className="font-semibold uppercase tracking-wider text-[#D61F26]">
                    Receiving Bank Account
                  </div>
                  <div className="mt-2 text-sm font-bold text-[#081E3E]">{bank.bankName}</div>
                  <div className="text-slate-600">{bank.accountName}</div>
                  <div className="font-mono-num mt-1 text-base font-bold text-slate-900">
                    {bank.accountNumber}
                  </div>
                </div>
              ) : null}
              {String(doc.note || '').trim() && (
                <div className="mt-3 rounded-lg border border-amber-200 bg-amber-50 p-4 text-[13px] text-amber-950">
                  <div className="font-semibold text-[#D61F26] underline underline-offset-2">PLEASE NOTE</div>
                  <p className="mt-1 whitespace-pre-wrap">{String(doc.note)}</p>
                </div>
              )}
            </div>

            <dl className="space-y-2 text-sm">
              <div className="flex justify-between">
                <dt className="text-slate-500">Subtotal</dt>
                <dd className="font-mono-num font-semibold">{formatNgn(totals.subtotal)}</dd>
              </div>
              {totals.deduction > 0 && (
                <div className="flex items-start justify-between gap-3">
                  <dt className="min-w-0 text-slate-500">
                    Deduction
                    <span className="mt-1 block whitespace-pre-wrap text-xs">
                      {String(doc.deductionReason || '')}
                    </span>
                  </dt>
                  <dd className="shrink-0 font-mono-num font-semibold text-red-700">− {formatNgn(totals.deduction)}</dd>
                </div>
              )}
              {doc.includeDiscount !== false && Number(doc.discountNgn || 0) > 0 && (
                <div className="flex justify-between">
                  <dt className="text-slate-500">Discount</dt>
                  <dd className="font-mono-num font-semibold text-emerald-700">− {formatNgn(totals.discount)}</dd>
                </div>
              )}
              {doc.includeTax !== false && Number(doc.taxPercent || 0) > 0 && (
                <div className="flex justify-between">
                  <dt className="text-slate-500">VAT ({String(doc.taxPercent)}%)</dt>
                  <dd className="font-mono-num font-semibold">{formatNgn(totals.tax)}</dd>
                </div>
              )}
              <div className="flex justify-between border-t-2 border-[#081E3E] pt-3 text-base font-extrabold text-[#081E3E]">
                <dt>{isInvoice ? 'TOTAL DUE' : 'QUOTATION TOTAL'}</dt>
                <dd className="font-mono-num">{formatNgn(totals.total)}</dd>
              </div>
            </dl>
          </div>
          <p className="document-print-amount-words mt-4 text-sm font-medium leading-relaxed text-slate-700 sm:text-base">
            <strong className="text-[#081E3E]">Amount in words: </strong>
            {amountInNairaWords(totals.total)}
          </p>

          <section aria-label="Warranty and expected equipment life" className="mt-6 rounded-lg border border-amber-200 bg-amber-50 p-4 text-xs leading-relaxed text-amber-950">
            <h2 className="font-bold uppercase tracking-wide">Warranty &amp; expected equipment life</h2>
            <p className="mt-1"><strong>Installation warranty:</strong> 2 years on installation work only; excludes theft, natural disasters, and end-user error. Product warranty coverage is subject to each manufacturer’s written terms.</p>
            <p className="mt-1"><strong>Expected service lifetime:</strong> Inverters 5–10 years; Battery banks 5–15 years; Solar panels 10–25 years. These are estimates, not guaranteed lifetimes.</p>
          </section>
        </div>
      </article>
    </div>
  );
}

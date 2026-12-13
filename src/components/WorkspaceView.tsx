import {
  Archive,
  Bell,
  ClipboardList,
  Eye,
  EyeOff,
  ExternalLink,
  FileText,
  Globe2,
  HardHat,
  Layers,
  LayoutDashboard,
  LifeBuoy,
  LogOut,
  MessageSquareText,
  Menu,
  PanelLeftClose,
  PanelLeftOpen,
  Plus,
  Receipt,
  RefreshCw,
  ShieldCheck,
  Settings2,
  ShoppingBag,
  Trash2,
  Users,
  UserRound,
  Wallet,
  X,
} from 'lucide-react';
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { api, compressImageFile, imageBlobToDataUrl } from '../lib/api';
import { listenForStaffLogout, notifyStaffLogoutAcrossTabs } from '../lib/auth-sync';
import { createWhatsAppLink } from '../lib/communications';
import { notifyUser } from '../lib/notifications';
import {
  ALL_PERMISSIONS,
  buildQuoteLinesFromEstimate,
  calculateDocumentTotals,
  formatNgn,
  hasInstallationChargeLine,
  hasPermission,
  syncLineItemsWithCatalog,
} from '../lib/solar';
import type {
  CatalogItem,
  CatalogItemType,
  EnquiryRecord,
  LineItem,
  NotificationRecord,
  PermissionKey,
  QuotationRecord,
  RoleDefinition,
  ServiceTicket,
  StaffStatus,
  StoreOrderRecord,
  StoreOrderStatus,
  TicketStatus,
  UserRole,
  WorkspaceBootstrap,
  PlatformSettings,
} from '../lib/types';
import type { HomepageContent } from '../lib/homepage';
import { PWAInstallButton } from './PWAInstallButton';
import { WorkspaceFinance } from './WorkspaceFinance';
import { WorkspaceInstallations } from './WorkspaceInstallations';
import { WebsiteEditorView } from './WebsiteEditorView';
import { WorkspaceCommunications } from './WorkspaceCommunications';
import { WorkspaceStaffProfile } from './WorkspaceStaffProfile';
import { WorkspaceSettings } from './WorkspaceSettings';

type WorkspaceTab =
  | 'overview'
  | 'enquiries'
  | 'tickets'
  | 'catalog'
  | 'orders'
  | 'quotes'
  | 'invoices'
  | 'finance'
  | 'installations'
  | 'staff'
  | 'profile'
  | 'notifications'
  | 'communications'
  | 'audit'
  | 'settings'
  | 'website';

interface WorkspaceViewProps {
  onOpenDocument: (
    type: 'quote' | 'invoice',
    id: string,
    actions?: { canEmail?: boolean; canEdit?: boolean; canApprove?: boolean },
  ) => void;
  onCatalogChange?: (catalog: CatalogItem[]) => void;
  onHomepageChange?: (content: HomepageContent) => void;
  onSettingsChange?: (settings: PlatformSettings) => void;
}

const WORKSPACE_TABS: WorkspaceTab[] = [
  'overview', 'enquiries', 'tickets', 'catalog', 'orders', 'quotes',
  'invoices', 'finance', 'installations', 'staff', 'profile', 'notifications', 'communications',
  'audit', 'settings', 'website',
];

const MAX_CATALOG_IMAGES = 10;
const MAX_CATALOG_UPLOAD_BYTES = 5 * 1024 * 1024;

interface CatalogImageUploadDraft {
  id: string;
  name: string;
  dataUrl: string;
  size: number;
}

function readWorkspaceTabFromHash(): WorkspaceTab | null {
  const query = window.location.hash.split('?').slice(1).join('?');
  const tab = new URLSearchParams(query).get('tab');
  return WORKSPACE_TABS.find((candidate) => candidate === tab) ?? null;
}

function readRequestedDocumentFromHash(): { type: 'quote' | 'invoice'; id: string } | null {
  const params = new URLSearchParams(window.location.hash.split('?').slice(1).join('?'));
  const type = params.get('documentType');
  const id = params.get('documentId') || '';
  return (type === 'quote' || type === 'invoice') && id ? { type, id } : null;
}

export function WorkspaceView({
  onOpenDocument,
  onCatalogChange,
  onHomepageChange,
  onSettingsChange,
}: WorkspaceViewProps) {
  const [data, setData] = useState<WorkspaceBootstrap | null>(null);
  const [loading, setLoading] = useState(true);
  const [tab, setTab] = useState<WorkspaceTab>(() => readWorkspaceTabFromHash() ?? 'overview');
  const [requestedDocument] = useState(readRequestedDocumentFromHash);
  const openedRequestedDocumentRef = useRef('');
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const mainContentRef = useRef<HTMLElement>(null);
  const authEpochRef = useRef(0);
  const [errorMsg, setErrorMsg] = useState('');
  const [notificationView, setNotificationView] = useState<'active' | 'archived'>('active');
  const [archivedNotifications, setArchivedNotifications] = useState<NotificationRecord[]>([]);
  const [selectedNotificationIds, setSelectedNotificationIds] = useState<string[]>([]);
  const [notificationBusy, setNotificationBusy] = useState(false);

  // Login form state
  const [loginEmail, setLoginEmail] = useState('');
  const [loginPassword, setLoginPassword] = useState('');
  const [showLoginPassword, setShowLoginPassword] = useState(false);
  const [loginBusy, setLoginBusy] = useState(false);
  const [staffSetupMode, setStaffSetupMode] = useState(false);
  const [staffSetupPin, setStaffSetupPin] = useState('');
  const [staffSetupPassword, setStaffSetupPassword] = useState('');
  const [staffSetupPasswordConfirm, setStaffSetupPasswordConfirm] = useState('');
  const [forgotStaffPasswordMode, setForgotStaffPasswordMode] = useState(false);
  const [resetStaffPasswordToken, setResetStaffPasswordToken] = useState(
    () => new URLSearchParams(window.location.hash.split('?').slice(1).join('?')).get('reset') || ''
  );
  useLayoutEffect(() => {
    if (resetStaffPasswordToken) {
      window.history.replaceState(null, '', '#workspace');
    }
  }, []);
  const [resetStaffPassword, setResetStaffPassword] = useState('');
  const [resetStaffPasswordConfirm, setResetStaffPasswordConfirm] = useState('');
  const [setupAvailable, setSetupAvailable] = useState(false);
  const [setupChecked, setSetupChecked] = useState(false);
  const [setupOpen, setSetupOpen] = useState(
    () => new URLSearchParams(window.location.hash.split('?')[1] || '').get('setup') === 'superuser'
  );
  const [setupSecret, setSetupSecret] = useState('');
  const [setupName, setSetupName] = useState('');
  const [setupUsername, setSetupUsername] = useState('');
  const [setupEmail, setSetupEmail] = useState('');
  const [setupPhone, setSetupPhone] = useState('');
  const [setupPassword, setSetupPassword] = useState('');
  const [setupPasswordConfirm, setSetupPasswordConfirm] = useState('');
  const [showSetupPassword, setShowSetupPassword] = useState(false);
  const [setupBusy, setSetupBusy] = useState(false);
  const [newQuotePickerOpen, setNewQuotePickerOpen] = useState(false);
  const [invoicePickerOpen, setInvoicePickerOpen] = useState(false);
  const [invoiceCreatingId, setInvoiceCreatingId] = useState<string | null>(null);
  const [renewQuote, setRenewQuote] = useState<QuotationRecord | null>(null);
  const [customerInfoDocument, setCustomerInfoDocument] = useState<{ type: 'quote' | 'invoice'; id: string; code: string } | null>(null);
  const [customerInfoDraft, setCustomerInfoDraft] = useState({
    customerName: '',
    customerEmail: '',
    customerPhone: '',
    customerAddress: '',
    note: '',
  });
  const [customerInfoBusy, setCustomerInfoBusy] = useState(false);

  // Manual enquiry modal
  const [enqModal, setEnqModal] = useState(false);
  const [enqName, setEnqName] = useState('');
  const [enqPhone, setEnqPhone] = useState('');
  const [enqEmail, setEnqEmail] = useState('');
  const [enqLocation, setEnqLocation] = useState('');
  const [enqChannel, setEnqChannel] = useState('WhatsApp · Manual Intake');
  const [enqNeed, setEnqNeed] = useState('');
  const [followUpEnquiry, setFollowUpEnquiry] = useState<EnquiryRecord | null>(null);
  const [followUpMessage, setFollowUpMessage] = useState('');
  const [followUpBusy, setFollowUpBusy] = useState(false);

  // Store catalogue modal and view.
  const [catalogView, setCatalogView] = useState<'cards' | 'list'>('cards');
  const [catModal, setCatModal] = useState(false);
  const [catSku, setCatSku] = useState('');
  const [catName, setCatName] = useState('');
  const [catType, setCatType] = useState<CatalogItemType>('equipment');
  const [catCategory, setCatCategory] = useState('Accessories');
  const [catGrade, setCatGrade] = useState('Standard');
  const [catUnit, setCatUnit] = useState('unit');
  const [catPrice, setCatPrice] = useState('45000');
  const [catPriceTbd, setCatPriceTbd] = useState(false);
  const [catStock, setCatStock] = useState('10');
  const [catCapacity, setCatCapacity] = useState('');
  const [catWatts, setCatWatts] = useState('');
  const [catDescription, setCatDescription] = useState('');
  const [catImagePath, setCatImagePath] = useState('');
  const [catGalleryPaths, setCatGalleryPaths] = useState<string[]>([]);
  const [catGalleryPathInput, setCatGalleryPathInput] = useState('');
  const [catImageUploads, setCatImageUploads] = useState<CatalogImageUploadDraft[]>([]);
  const [catImageError, setCatImageError] = useState('');
  const [catSaveError, setCatSaveError] = useState('');
  const [catSaving, setCatSaving] = useState(false);
  const catImageInputRef = useRef<HTMLInputElement>(null);
  const catSavedImagePaths = [...new Set([catImagePath.trim(), ...catGalleryPaths.map((imagePath) => imagePath.trim())].filter(Boolean))];

  function openCatalogItemEditor(item?: CatalogItem) {
    if (item) {
      const imagePaths = [...new Set([item.imagePath, ...(item.imagePaths ?? [])].map((imagePath) => imagePath.trim()).filter(Boolean))];
      setCatSku(item.sku);
      setCatName(item.name);
      setCatType(item.itemType);
      setCatCategory(item.category);
      setCatGrade(item.grade || 'Standard');
      setCatUnit(item.unit);
      setCatPrice(String(item.priceNgn));
      setCatPriceTbd(Boolean(item.priceTbd));
      setCatStock(String(item.stockQty));
      setCatCapacity(item.capacityKw !== null ? String(item.capacityKw) : '');
      setCatWatts(item.watts !== null ? String(item.watts) : '');
      setCatDescription(item.description);
      setCatImagePath(imagePaths[0] ?? '');
      setCatGalleryPaths(imagePaths.slice(1));
    } else {
      setCatSku('');
      setCatName('');
      setCatType('equipment');
      setCatCategory('Accessories');
      setCatGrade('Standard');
      setCatUnit('unit');
      setCatPrice('45000');
      setCatPriceTbd(false);
      setCatStock('10');
      setCatCapacity('');
      setCatWatts('');
      setCatDescription('');
      setCatImagePath('');
      setCatGalleryPaths([]);
    }
    setCatGalleryPathInput('');
    setCatImageUploads([]);
    setCatImageError('');
    setCatSaveError('');
    setCatModal(true);
  }

  function removeSavedCatalogImage(index: number) {
    const remaining = catSavedImagePaths.filter((_, imageIndex) => imageIndex !== index);
    setCatImagePath(remaining[0] ?? '');
    setCatGalleryPaths(remaining.slice(1));
    setCatImageError('');
  }

  // Quotation builder modal
  const [quoteModal, setQuoteModal] = useState(false);
  const [editQuoteId, setEditQuoteId] = useState<string | undefined>(undefined);
  const [quoteEnqId, setQuoteEnqId] = useState('');
  const [quoteStandalone, setQuoteStandalone] = useState(false);
  const [quoteCustomer, setQuoteCustomer] = useState('');
  const [quoteStandaloneEmail, setQuoteStandaloneEmail] = useState('');
  const [quoteStandalonePhone, setQuoteStandalonePhone] = useState('');
  const [quoteStandaloneAddress, setQuoteStandaloneAddress] = useState('');
  const [quoteScope, setQuoteScope] = useState('');
  const [quoteTerms, setQuoteTerms] = useState('50% deposit on acceptance, 50% prior to commissioning.');
  const [quoteNote, setQuoteNote] = useState('Valid 7 days. Installation warranty: 2 years on installation work only; excludes theft, natural disasters, and end-user error.');
  const [quoteDiscount, setQuoteDiscount] = useState('0');
  const [quoteIncludeDiscount, setQuoteIncludeDiscount] = useState(false);
  const [quoteTax, setQuoteTax] = useState('7.5');
  const [quoteIncludeTax, setQuoteIncludeTax] = useState(false);
  const [quoteIncludeInstallation, setQuoteIncludeInstallation] = useState(true);
  const [quoteDeficit, setQuoteDeficit] = useState('0');
  const [quoteIncludeDeduction, setQuoteIncludeDeduction] = useState(false);
  const [quoteDeductionReason, setQuoteDeductionReason] = useState('');
  const [quoteValid, setQuoteValid] = useState(
    new Date(Date.now() + 7 * 86400000).toISOString().slice(0, 10)
  );
  const [quoteItems, setQuoteItems] = useState<LineItem[]>([]);
  const [quoteSubmitting, setQuoteSubmitting] = useState(false);
  const [quoteWhatsAppModal, setQuoteWhatsAppModal] = useState(false);
  const [quoteWhatsAppPhone, setQuoteWhatsAppPhone] = useState('');
  const [quoteWhatsAppMessage, setQuoteWhatsAppMessage] = useState('');

  // Help Desk Ticket resolution modal
  const [editTicket, setEditTicket] = useState<ServiceTicket | null>(null);
  const [tktStatus, setTktStatus] = useState<TicketStatus>('Open');
  const [tktTechId, setTktTechId] = useState('');
  const [tktResolution, setTktResolution] = useState('');

  // Staff modal
  const [staffModal, setStaffModal] = useState(false);
  const [editStaffId, setEditStaffId] = useState<string | undefined>(undefined);
  const [staffName, setStaffName] = useState('');
  const [staffUsername, setStaffUsername] = useState('');
  const [staffEmail, setStaffEmail] = useState('');
  const [staffPhone, setStaffPhone] = useState('');
  const [staffRole, setStaffRole] = useState<UserRole>('technician');
  const [staffTitle, setStaffTitle] = useState('Solar Field Technician');
  const [staffSkills, setStaffSkills] = useState('');
  const [staffStatus, setStaffStatus] = useState<StaffStatus>('Active');
  const [customerAccountCreatingId, setCustomerAccountCreatingId] = useState<string | null>(null);
  const [customerAccountProvisionedQuoteIds, setCustomerAccountProvisionedQuoteIds] = useState<string[]>([]);

  // Custom Role modal (Super Admin)
  const [roleModal, setRoleModal] = useState(false);
  const [editRoleId, setEditRoleId] = useState<string | undefined>(undefined);
  const [roleName, setRoleName] = useState('');
  const [roleDesc, setRoleDesc] = useState('');
  const [rolePerms, setRolePerms] = useState<PermissionKey[]>(['manage_enquiries', 'manage_tickets']);

  // Store order inline status edits.
  const [orderDraftStatus, setOrderDraftStatus] = useState<Record<string, StoreOrderStatus>>({});
  const [orderSavingId, setOrderSavingId] = useState<string | null>(null);

  function selectTab(nextTab: WorkspaceTab, replaceHistory = false) {
    setTab(nextTab);
    setMobileNavOpen(false);
    const nextHash = `#workspace?tab=${nextTab}`;
    if (window.location.hash !== nextHash) {
      if (replaceHistory) {
        window.history.replaceState({ workspaceTab: nextTab }, '', nextHash);
      } else {
        window.history.pushState({ workspaceTab: nextTab }, '', nextHash);
      }
    }
    mainContentRef.current?.scrollTo({ top: 0, behavior: 'smooth' });
  }

  function showToast(msg: string) {
    notifyUser(msg);
  }

  async function openArchivedNotifications() {
    setNotificationView('archived');
    setSelectedNotificationIds([]);
    setNotificationBusy(true);
    try {
      const result = await api.getNotifications(true);
      setArchivedNotifications(result.notifications);
    } catch (error) {
      notifyUser((error as Error).message, 'error');
    } finally {
      setNotificationBusy(false);
    }
  }

  function openActiveNotifications() {
    setNotificationView('active');
    setSelectedNotificationIds([]);
  }

  async function manageSelectedNotifications(action: 'archive' | 'restore' | 'clear') {
    const ids = selectedNotificationIds;
    if (!ids.length || notificationBusy) return;
    if (action === 'clear' && !window.confirm(`Permanently clear ${ids.length} selected notification(s)?`)) return;
    setNotificationBusy(true);
    try {
      const result = await api.manageNotifications({ action, notificationIds: ids });
      setSelectedNotificationIds([]);
      await loadWorkspace();
      if (notificationView === 'archived') {
        const archived = await api.getNotifications(true);
        setArchivedNotifications(archived.notifications);
      }
      const verb = action === 'archive' ? 'Archived' : action === 'restore' ? 'Restored' : 'Cleared';
      showToast(`${verb} ${result.affected} notification(s).`);
    } catch (error) {
      notifyUser((error as Error).message, 'error');
    } finally {
      setNotificationBusy(false);
    }
  }

  function openEnquiryFollowUp(enquiry: EnquiryRecord) {
    setErrorMsg('');
    setFollowUpEnquiry(enquiry);
    setFollowUpMessage(
      `Hello ${enquiry.customerName},\n\nThank you for your enquiry ${enquiry.refCode}. A representative will review your request and get back to you shortly.\n\nHI-SOTECH Solar Solutions`
    );
  }

  async function forwardEnquiryToDirector() {
    if (!followUpEnquiry) return;
    setErrorMsg('');
    setFollowUpBusy(true);
    try {
      await api.forwardEnquiryToDirector(followUpEnquiry.id, followUpMessage);
      setFollowUpEnquiry(null);
      showToast(`Enquiry ${followUpEnquiry.refCode} forwarded to the Director.`);
      await loadWorkspace();
    } catch (error) {
      setErrorMsg((error as Error).message);
      notifyUser((error as Error).message, 'error');
    } finally {
      setFollowUpBusy(false);
    }
  }

  async function archiveDeskEnquiry() {
    if (!followUpEnquiry) return;
    setErrorMsg('');
    setFollowUpBusy(true);
    try {
      await api.archiveEnquiry(followUpEnquiry.id);
      const refCode = followUpEnquiry.refCode;
      setFollowUpEnquiry(null);
      showToast(`Enquiry ${refCode} archived from the active desk.`);
      await loadWorkspace();
    } catch (error) {
      setErrorMsg((error as Error).message);
      notifyUser((error as Error).message, 'error');
    } finally {
      setFollowUpBusy(false);
    }
  }

  async function loadWorkspace() {
    const authEpoch = authEpochRef.current;
    setLoading(true);
    try {
      const sess = await api.session();
      if (authEpoch !== authEpochRef.current) return;
      if (!sess.authenticated) {
        setData(null);
        return;
      }

      const ws = await api.getWorkspace();
      if (authEpoch !== authEpochRef.current) return;
      setData(ws);
      onCatalogChange?.(ws.catalog);

      // Route staff into an accessible initial tab if current tab isn't allowed
      const isFieldOnly =
        ws.user.role === 'technician' &&
        !hasPermission(ws.user, 'manage_enquiries') &&
        !hasPermission(ws.user, 'manage_storefront');
      if (isFieldOnly && !['installations', 'tickets', 'notifications'].includes(tab)) {
        selectTab('installations', true);
      }
      onSettingsChange?.(ws.settings);
    } catch {
      if (authEpoch === authEpochRef.current) setData(null);
    } finally {
      if (authEpoch === authEpochRef.current) setLoading(false);
    }
  }

  async function archiveWorkspaceDocument(type: 'quote' | 'invoice', id: string, code: string) {
    if (!window.confirm(`Archive ${type === 'quote' ? 'quotation' : 'invoice'} ${code}? It will be removed from active workspace lists while remaining in the audit history.`)) return;
    setErrorMsg('');
    try {
      await api.archiveDocument(type, id);
      await loadWorkspace();
      showToast(`${code} archived from the active workspace.`);
    } catch (error) {
      setErrorMsg((error as Error).message);
      notifyUser((error as Error).message, 'error');
    }
  }

  useEffect(() => {
    loadWorkspace();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (!data || !requestedDocument || openedRequestedDocumentRef.current === requestedDocument.id) return;
    openedRequestedDocumentRef.current = requestedDocument.id;
    const record = requestedDocument.type === 'quote'
      ? data.quotes.find((quote) => quote.id === requestedDocument.id)
      : data.invoices.find((invoice) => invoice.id === requestedDocument.id);
    if (!record) {
      showToast('The requested document is unavailable to this account.');
      return;
    }
    const canApprove = hasPermission(data.user, 'approve_quotes');
    const canEdit = requestedDocument.type === 'quote'
      ? hasPermission(data.user, 'draft_quotes')
        || (record.enquiryId === null && ['admin', 'superadmin'].includes(data.user.role))
        || canApprove
      : hasPermission(data.user, 'manage_invoices') || canApprove;
    const canEmail = requestedDocument.type === 'quote'
      ? hasPermission(data.user, 'draft_quotes') || hasPermission(data.user, 'manage_invoices') || canApprove
      : hasPermission(data.user, 'manage_invoices') || canApprove;
    onOpenDocument(requestedDocument.type, requestedDocument.id, { canEmail, canEdit, canApprove });
  }, [data, onOpenDocument, requestedDocument]);

  useEffect(() => listenForStaffLogout(() => {
    authEpochRef.current += 1;
    setData(null);
    setArchivedNotifications([]);
    setSelectedNotificationIds([]);
    setNotificationView('active');
    setLoading(false);
    setMobileNavOpen(false);
    setErrorMsg('');
  }), []);

  useEffect(() => {
    const onPopState = () => {
      setTab(readWorkspaceTabFromHash() ?? 'overview');
      setMobileNavOpen(false);
      mainContentRef.current?.scrollTo({ top: 0 });
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  useEffect(() => {
    if (!mobileNavOpen) return;
    const previousOverflow = document.body.style.overflow;
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setMobileNavOpen(false);
    };
    document.body.style.overflow = 'hidden';
    window.addEventListener('keydown', closeOnEscape);
    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener('keydown', closeOnEscape);
    };
  }, [mobileNavOpen]);

  useEffect(() => {
    api.getFirstAdminSetupStatus()
      .then(({ available }) => setSetupAvailable(available))
      .catch(() => setSetupAvailable(false))
      .finally(() => setSetupChecked(true));
  }, []);

  async function handleLogin(email: string, password: string) {
    setErrorMsg('');
    setLoginBusy(true);
    try {
      const result = await api.login(email, password);
      if (result.setupRequired) {
        setStaffSetupMode(true);
        setStaffSetupPin(password);
        setLoginPassword('');
        showToast('PIN accepted. Create a new password to finish setting up your staff account.');
        return;
      }
      selectTab('overview', true);
      await loadWorkspace();
      showToast('Signed in to the staff workspace.');
    } catch (err) {
      setErrorMsg((err as Error).message);
      notifyUser((err as Error).message, 'error');
    } finally {
      setLoginBusy(false);
    }
  }

  async function handleForgotStaffPassword(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setErrorMsg('');
    setLoginBusy(true);
    try {
      await api.requestStaffPasswordReset(loginEmail);
      showToast('A password reset link was sent to your staff email address.');
      setForgotStaffPasswordMode(false);
    } catch (error) {
      setErrorMsg((error as Error).message);
      notifyUser((error as Error).message, 'error');
    } finally {
      setLoginBusy(false);
    }
  }

  async function handleResetStaffPassword(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setErrorMsg('');
    if (resetStaffPassword !== resetStaffPasswordConfirm) {
      setErrorMsg('The passwords do not match.');
      return;
    }
    setLoginBusy(true);
    try {
      await api.resetStaffPassword(resetStaffPasswordToken, resetStaffPassword);
      setResetStaffPasswordToken('');
      setResetStaffPassword('');
      setResetStaffPasswordConfirm('');
      window.history.replaceState(null, '', '#workspace');
      showToast('Your password has been reset. Sign in with your new password.');
    } catch (error) {
      setErrorMsg((error as Error).message);
      notifyUser((error as Error).message, 'error');
    } finally {
      setLoginBusy(false);
    }
  }

  async function handleStaffPasswordSetup(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setErrorMsg('');
    if (staffSetupPassword !== staffSetupPasswordConfirm) {
      setErrorMsg('The passwords do not match.');
      return;
    }
    setLoginBusy(true);
    try {
      await api.setupStaffPassword(loginEmail, staffSetupPin, staffSetupPassword);
      setStaffSetupMode(false);
      setStaffSetupPin('');
      setStaffSetupPassword('');
      setStaffSetupPasswordConfirm('');
      setLoginPassword('');
      setErrorMsg('');
      showToast('Password set. Sign in with your new password.');
    } catch (error) {
      setErrorMsg((error as Error).message);
      notifyUser((error as Error).message, 'error');
    } finally {
      setLoginBusy(false);
    }
  }

  async function handleLogout() {
    setErrorMsg('');
    try {
      await api.logout();
    } catch (error) {
      setErrorMsg(`Could not sign out: ${(error as Error).message}`);
      notifyUser(`Could not sign out: ${(error as Error).message}`, 'error');
      return;
    }

    authEpochRef.current += 1;
    setMobileNavOpen(false);
    setData(null);
    setArchivedNotifications([]);
    setSelectedNotificationIds([]);
    setNotificationView('active');
    setErrorMsg(
      notifyStaffLogoutAcrossTabs()
        ? ''
        : 'You are signed out here, but other tabs could not be notified. Refresh them before continuing.'
    );
    showToast('Signed out of the staff workspace.');
  }

  async function handleFirstAdminSetup(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setErrorMsg('');
    if (setupPassword !== setupPasswordConfirm) {
      setErrorMsg('The passwords do not match.');
      return;
    }
    if (setupPassword.length < 14) {
      setErrorMsg('Choose a password with at least 14 characters.');
      return;
    }
    setSetupBusy(true);
    try {
      await api.createFirstAdmin({
        setupSecret,
        name: setupName,
        username: setupUsername,
        email: setupEmail,
        phone: setupPhone,
        password: setupPassword,
      });
      setSetupAvailable(false);
      setSetupOpen(false);
      setSetupSecret('');
      setSetupPassword('');
      setSetupPasswordConfirm('');
      selectTab('overview', true);
      await loadWorkspace();
      showToast('Initial administrator account created.');
    } catch (error) {
      setErrorMsg((error as Error).message);
      notifyUser((error as Error).message, 'error');
    } finally {
      setSetupBusy(false);
    }
  }

  function openQuoteBuilder(enq?: EnquiryRecord, existing?: QuotationRecord, storeOrder?: StoreOrderRecord, standalone = false) {
    if (!data) return;
    setErrorMsg('');
    setQuoteValid(new Date(Date.now() + 7 * 86400000).toISOString().slice(0, 10));
    if (existing) {
      setEditQuoteId(existing.id);
      setQuoteEnqId(existing.enquiryId || '');
      setQuoteStandalone(existing.enquiryId === null);
      setQuoteCustomer(existing.customerName);
      setQuoteStandaloneEmail(existing.customerEmail);
      setQuoteStandalonePhone(existing.customerPhone);
      setQuoteStandaloneAddress(existing.customerAddress);
      setQuoteScope(existing.scope);
      setQuoteTerms(existing.terms);
      setQuoteNote(existing.note);
      setQuoteDiscount(String(existing.discountNgn));
      setQuoteIncludeDiscount(existing.includeDiscount);
      setQuoteTax(String(existing.taxPercent || (existing.enquiryId === null ? 7.5 : 0)));
      setQuoteIncludeTax(existing.includeTax);
      setQuoteIncludeInstallation(existing.includeInstallation !== false);
      setQuoteDeficit(String(existing.deficitNgn || 0));
      setQuoteIncludeDeduction(existing.includeDeduction === true);
      setQuoteDeductionReason(existing.deductionReason || '');
      setQuoteValid(new Date(Date.now() + 7 * 86400000).toISOString().slice(0, 10));
      setQuoteItems(existing.items.filter((item) => !hasInstallationChargeLine([item])));
    } else if (enq) {
      if (!storeOrder && !enq.estimate) {
        setErrorMsg('Only load-estimator enquiries and Store orders can have quotations.');
        return;
      }
      setEditQuoteId(undefined);
      setQuoteEnqId(enq.id);
      setQuoteStandalone(false);
      setQuoteCustomer(enq.customerName);
      setQuoteStandaloneEmail(enq.email);
      setQuoteStandalonePhone(enq.phone);
      setQuoteStandaloneAddress(enq.location);
      if (storeOrder) {
        setQuoteScope(`Supply of items in purchase order ${storeOrder.orderCode} for ${storeOrder.location}.`);
        setQuoteNote(`Prepared from customer purchase order ${storeOrder.orderCode}. Logistics / delivery remains TBD until priced.`);
        setQuoteItems([
          ...storeOrder.items.map((item) => ({
            sku: item.sku,
            description: item.name,
            unit: item.unit,
            qty: item.qty,
            unitPriceNgn: item.unitPriceNgn,
          })),
          {
            sku: `TBD-LOG-${storeOrder.orderCode}`.slice(0, 80),
            description: 'Logistics / Delivery — To Be Determined',
            unit: 'lot',
            qty: 1,
            unitPriceNgn: 0,
            isTbd: true,
          },
        ]);
      } else {
        setQuoteScope(`Turnkey hybrid solar engineering supply and installation for ${enq.location}.`);
        setQuoteItems(buildQuoteLinesFromEstimate(enq.estimate, data.catalog, data.settings.estimator)
          .filter((item) => !hasInstallationChargeLine([item])));
      }
      setQuoteDiscount('0');
      setQuoteIncludeDiscount(false);
      setQuoteTax('7.5');
      setQuoteIncludeTax(true);
      setQuoteIncludeInstallation(true);
      setQuoteDeficit('0');
      setQuoteIncludeDeduction(false);
      setQuoteDeductionReason('');
    } else {
      setEditQuoteId(undefined);
      setQuoteEnqId('');
      setQuoteStandalone(standalone);
      setQuoteCustomer('');
      setQuoteStandaloneEmail('');
      setQuoteStandalonePhone('');
      setQuoteStandaloneAddress('');
      setQuoteScope('');
      setQuoteTerms('50% deposit on acceptance, 50% prior to commissioning.');
      setQuoteNote(standalone ? '' : 'Valid 7 days. Installation warranty: 2 years on installation work only; excludes theft, natural disasters, and end-user error.');
      setQuoteDiscount('0');
      setQuoteIncludeDiscount(false);
      setQuoteTax('7.5');
      setQuoteIncludeTax(!standalone);
      setQuoteIncludeInstallation(true);
      setQuoteDeficit('0');
      setQuoteIncludeDeduction(false);
      setQuoteDeductionReason('');
      setQuoteValid(new Date(Date.now() + 7 * 86400000).toISOString().slice(0, 10));
      setQuoteItems([]);
    }
    setQuoteModal(true);
  }

  async function issueInvoiceFromQuote(quote: QuotationRecord) {
    setErrorMsg('');
    setInvoiceCreatingId(quote.id);
    try {
      const invoice = await api.issueInvoice(quote.id);
      setInvoicePickerOpen(false);
      await loadWorkspace();
      showToast(`Issued invoice ${invoice.invoiceCode}.`);
    } catch (error) {
      setErrorMsg((error as Error).message);
    } finally {
      setInvoiceCreatingId(null);
    }
  }

  function openRoleEditor(roleDef?: RoleDefinition) {
    if (roleDef) {
      setEditRoleId(roleDef.id);
      setRoleName(roleDef.name);
      setRoleDesc(roleDef.description);
      setRolePerms(roleDef.permissions);
    } else {
      setEditRoleId(undefined);
      setRoleName('');
      setRoleDesc('');
      setRolePerms(['manage_enquiries', 'manage_tickets']);
    }
    setRoleModal(true);
  }

  if (loading) {
    return (
      <div className="mx-auto max-w-4xl px-4 py-16 text-center text-sm text-slate-500">
        Loading Operations Command Centre...
      </div>
    );
  }

  if (!data) {
    return (
      <div className="workspace-ui mx-auto max-w-lg px-4 py-12">
        <div className="rounded-xl border border-slate-200 bg-white p-8 shadow-sm dark:border-slate-800 dark:bg-[#0B1D39]">
          <div className="flex items-center gap-3">
            <img src="/assets/hisotech-logo-mark.png" alt="HI-SOTECH" className="h-10 w-10 object-contain" />
            <div>
              <h1 className="text-xl font-bold text-[#081E3E] dark:text-white">HI-SOTECH Staff Workspace</h1>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Sign In · Super Admin, Director, Admin, Technician &amp; Custom Roles
              </p>
            </div>
          </div>

          {errorMsg && (
            <p className="mt-4 rounded-lg border border-red-200 bg-red-50 p-3 text-xs text-red-700 dark:border-red-900 dark:bg-red-950/60 dark:text-red-300">
              {errorMsg}
            </p>
          )}

          <form
            onSubmit={resetStaffPasswordToken
              ? handleResetStaffPassword
              : staffSetupMode
                ? handleStaffPasswordSetup
                : forgotStaffPasswordMode
                  ? handleForgotStaffPassword
                  : (event) => {
                event.preventDefault();
                handleLogin(loginEmail, loginPassword);
              }}
            className="mt-6 space-y-4 text-sm"
          >
            {!resetStaffPasswordToken && (
              <label className="block">
                <span className="text-xs font-medium text-slate-600 dark:text-slate-300">
                  {forgotStaffPasswordMode ? 'Staff email address' : 'Username or Email'}
                </span>
                <input
                  type={forgotStaffPasswordMode ? 'email' : 'text'}
                  required
                  value={loginEmail}
                  onChange={(e) => setLoginEmail(e.target.value)}
                  autoComplete={forgotStaffPasswordMode ? 'email' : 'username'}
                  className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm dark:border-slate-700 dark:bg-[#061327]"
                />
              </label>
            )}
            {resetStaffPasswordToken ? (
              <>
                <label className="block">
                  <span className="text-xs font-medium text-slate-600 dark:text-slate-300">New password (at least 12 characters)</span>
                  <input type="password" required minLength={12} maxLength={128} autoComplete="new-password"
                    value={resetStaffPassword} onChange={(event) => setResetStaffPassword(event.target.value)}
                    className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm dark:border-slate-700 dark:bg-[#061327]" />
                </label>
                <label className="block">
                  <span className="text-xs font-medium text-slate-600 dark:text-slate-300">Confirm new password</span>
                  <input type="password" required minLength={12} maxLength={128} autoComplete="new-password"
                    value={resetStaffPasswordConfirm} onChange={(event) => setResetStaffPasswordConfirm(event.target.value)}
                    className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm dark:border-slate-700 dark:bg-[#061327]" />
                </label>
              </>
            ) : staffSetupMode ? (
              <>
                <label className="block">
                  <span className="text-xs font-medium text-slate-600 dark:text-slate-300">Four-digit setup PIN</span>
                  <input
                    type="text"
                    required
                    inputMode="numeric"
                    autoComplete="one-time-code"
                    pattern="[0-9]{4}"
                    maxLength={4}
                    value={staffSetupPin}
                    onChange={(e) => setStaffSetupPin(e.target.value)}
                    className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm tracking-[0.3em] dark:border-slate-700 dark:bg-[#061327]"
                  />
                </label>
                <label className="block">
                  <span className="text-xs font-medium text-slate-600 dark:text-slate-300">New password (at least 12 characters)</span>
                  <input
                    type="password"
                    required
                    minLength={12}
                    maxLength={128}
                    autoComplete="new-password"
                    value={staffSetupPassword}
                    onChange={(e) => setStaffSetupPassword(e.target.value)}
                    className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm dark:border-slate-700 dark:bg-[#061327]"
                  />
                </label>
                <label className="block">
                  <span className="text-xs font-medium text-slate-600 dark:text-slate-300">Confirm new password</span>
                  <input
                    type="password"
                    required
                    minLength={12}
                    maxLength={128}
                    autoComplete="new-password"
                    value={staffSetupPasswordConfirm}
                    onChange={(e) => setStaffSetupPasswordConfirm(e.target.value)}
                    className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm dark:border-slate-700 dark:bg-[#061327]"
                  />
                </label>
              </>
            ) : forgotStaffPasswordMode ? (
              <p className="text-xs leading-relaxed text-slate-500 dark:text-slate-400">
                We’ll email a reset link to your staff account’s verified email address.
              </p>
            ) : (
              <label className="block">
                <span className="text-xs font-medium text-slate-600 dark:text-slate-300">Password or PIN</span>
                <span className="relative mt-1 block">
                  <input
                    type={showLoginPassword ? 'text' : 'password'}
                    required
                    value={loginPassword}
                    onChange={(e) => setLoginPassword(e.target.value)}
                    placeholder="Password, 4-digit setup PIN, or 6-digit PIN"
                    autoComplete="current-password"
                    className="w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 pr-11 text-sm text-slate-900 dark:border-slate-700 dark:bg-[#061327] dark:text-slate-100"
                  />
                  <button
                    type="button"
                    aria-label={showLoginPassword ? 'Hide password' : 'Show password'}
                    aria-pressed={showLoginPassword}
                    onClick={() => setShowLoginPassword((visible) => !visible)}
                    className="absolute inset-y-0 right-0 inline-flex w-11 items-center justify-center text-slate-500 hover:text-[#D61F26]"
                  >
                    {showLoginPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </button>
                </span>
              </label>
            )}
            <button
              type="submit"
              disabled={loginBusy}
              className="w-full rounded-lg bg-[#081E3E] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#D61F26] dark:bg-[#D61F26]"
            >
              {loginBusy ? 'Please wait...' : resetStaffPasswordToken
                ? 'Reset Password'
                : staffSetupMode
                  ? 'Create Password'
                  : forgotStaffPasswordMode
                    ? 'Send Reset Link'
                    : 'Sign In to Staff Workspace'}
            </button>
            {!resetStaffPasswordToken && (
              <button
                type="button"
                onClick={() => {
                  setErrorMsg('');
                  if (staffSetupMode || forgotStaffPasswordMode) {
                    setStaffSetupMode(false);
                    setForgotStaffPasswordMode(false);
                    setStaffSetupPin('');
                    setStaffSetupPassword('');
                    setStaffSetupPasswordConfirm('');
                    setLoginPassword('');
                  } else {
                    setForgotStaffPasswordMode(true);
                    setLoginPassword('');
                  }
                }}
                className="w-full text-center text-xs font-semibold text-[#D61F26] underline underline-offset-2"
              >
                {staffSetupMode || forgotStaffPasswordMode ? 'Return to staff sign in' : 'Forgot Password?'}
              </button>
            )}
          </form>

          {setupOpen && (
            <div className="mt-5 rounded-xl border border-slate-200 bg-slate-50 p-5 dark:border-slate-700 dark:bg-[#061327]">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <h2 className="text-base font-bold text-[#081E3E] dark:text-white">Initial Super Admin setup</h2>
                  <p className="mt-1 text-xs leading-relaxed text-slate-600 dark:text-slate-300">
                    This one-time form is available only while the staff database is empty. The setup secret must be configured privately on the server.
                  </p>
                </div>
                <button
                  type="button"
                  aria-label="Close first Super Admin setup"
                  onClick={() => {
                    setSetupOpen(false);
                    window.history.replaceState(null, '', '#workspace');
                  }}
                  className="rounded px-2 py-1 text-xs text-slate-500 hover:bg-slate-200 dark:hover:bg-slate-800"
                >
                  Close
                </button>
              </div>
              {setupChecked && !setupAvailable ? (
                <p role="status" className="mt-4 rounded-lg bg-amber-50 p-3 text-xs leading-relaxed text-amber-900 dark:bg-amber-950/40 dark:text-amber-100">
                  Initial setup is not available. Ask the server administrator to set a strong private <code>SETUP_SECRET</code> and confirm that the staff database has no accounts yet.
                </p>
              ) : (
                <form onSubmit={handleFirstAdminSetup} className="mt-4 space-y-3">
                  <label className="block text-xs font-medium text-slate-600 dark:text-slate-300">
                    Private setup secret
                    <input
                      type="password"
                      required
                      autoComplete="off"
                      value={setupSecret}
                      onChange={(event) => setSetupSecret(event.target.value)}
                      className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 dark:border-slate-700 dark:bg-[#0B1D39] dark:text-white"
                    />
                  </label>
                  <label className="block text-xs font-medium text-slate-600 dark:text-slate-300">
                    Full name
                    <input
                      type="text"
                      required
                      maxLength={120}
                      value={setupName}
                      onChange={(event) => setSetupName(event.target.value)}
                      className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 dark:border-slate-700 dark:bg-[#0B1D39] dark:text-white"
                    />
                  </label>
                  <label className="block text-xs font-medium text-slate-600 dark:text-slate-300">
                    Username
                    <input
                      type="text"
                      required
                      minLength={3}
                      maxLength={50}
                      pattern="[a-zA-Z0-9._-]{3,50}"
                      autoComplete="username"
                      value={setupUsername}
                      onChange={(event) => setSetupUsername(event.target.value)}
                      className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 dark:border-slate-700 dark:bg-[#0B1D39] dark:text-white"
                    />
                  </label>
                  <label className="block text-xs font-medium text-slate-600 dark:text-slate-300">
                    Email address
                    <input
                      type="email"
                      required
                      maxLength={190}
                      autoComplete="email"
                      value={setupEmail}
                      onChange={(event) => setSetupEmail(event.target.value)}
                      className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 dark:border-slate-700 dark:bg-[#0B1D39] dark:text-white"
                    />
                  </label>
                  <label className="block text-xs font-medium text-slate-600 dark:text-slate-300">
                    WhatsApp number
                    <input
                      type="tel"
                      maxLength={40}
                      autoComplete="tel"
                      value={setupPhone}
                      onChange={(event) => setSetupPhone(event.target.value)}
                      className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 dark:border-slate-700 dark:bg-[#0B1D39] dark:text-white"
                    />
                  </label>
                  <label className="block text-xs font-medium text-slate-600 dark:text-slate-300">
                    Password (at least 14 characters)
                    <span className="relative mt-1 block">
                      <input
                        type={showSetupPassword ? 'text' : 'password'}
                        required
                        minLength={14}
                        maxLength={128}
                        autoComplete="new-password"
                        value={setupPassword}
                        onChange={(event) => setSetupPassword(event.target.value)}
                        className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 pr-11 text-sm text-slate-900 dark:border-slate-700 dark:bg-[#0B1D39] dark:text-white"
                      />
                      <button
                        type="button"
                        aria-label={showSetupPassword ? 'Hide password' : 'Show password'}
                        aria-pressed={showSetupPassword}
                        onClick={() => setShowSetupPassword((visible) => !visible)}
                        className="absolute inset-y-0 right-0 inline-flex w-11 items-center justify-center text-slate-500 hover:text-[#D61F26]"
                      >
                        {showSetupPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                      </button>
                    </span>
                  </label>
                  <label className="block text-xs font-medium text-slate-600 dark:text-slate-300">
                    Confirm password
                    <input
                      type={showSetupPassword ? 'text' : 'password'}
                      required
                      minLength={14}
                      maxLength={128}
                      autoComplete="new-password"
                      value={setupPasswordConfirm}
                      onChange={(event) => setSetupPasswordConfirm(event.target.value)}
                      className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 dark:border-slate-700 dark:bg-[#0B1D39] dark:text-white"
                    />
                  </label>
                  <button
                    type="submit"
                    disabled={setupBusy || !setupChecked || !setupAvailable}
                    className="w-full rounded-lg bg-[#D61F26] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#B0171D] disabled:cursor-not-allowed disabled:opacity-60"
                  >
                    {setupBusy ? 'Creating Super Admin…' : 'Create Super Admin account'}
                  </button>
                </form>
              )}
            </div>
          )}

        </div>
      </div>
    );
  }

  const user = data.user;
  const canManagePlatformSettings = user.role === 'superadmin' || user.role === 'admin'
    || (hasPermission(user, 'manage_storefront') && hasPermission(user, 'manage_invoices'));
  const unreadCount = data.notifications.filter((n) => !n.isRead).length;
  const visibleNotifications = notificationView === 'active' ? data.notifications : archivedNotifications;
  const allVisibleNotificationsSelected = visibleNotifications.length > 0
    && visibleNotifications.every((notification) => selectedNotificationIds.includes(notification.id));
  const openTicketsCount = data.tickets.filter((t) => t.status !== 'Resolved').length;
  const pendingOrders = data.orders.filter((o) => o.status === 'Pending' || o.status === 'Confirmed').length;
  const pendingQuotes = data.quotes.filter((q) => q.status === 'Pending MD' && !q.isExpired).length;
  const pendingPayments = data.payments.filter((p) => p.status === 'Pending').length;
  const quoteRecords = data.quotes;
  const invoiceRecords = data.invoices;
  const technicians = data.staff.filter(
    (s) => (s.role === 'technician' || hasPermission(s, 'update_installations')) && s.status === 'Active'
  );
  const enquiriesAvailableForQuote = data.enquiries.filter(
    (enquiry) => Boolean(enquiry.estimate)
      && !quoteRecords.some((quote) => quote.enquiryId === enquiry.id && quote.status !== 'Rejected')
  );
  const approvedQuotesAvailableForInvoice = data.quotes.filter((quote) => quote.status === 'Approved' && !quote.isExpired);

  function openWorkspaceDocument(type: 'quote' | 'invoice', id: string) {
    const record = type === 'quote'
      ? quoteRecords.find((quote) => quote.id === id)
      : invoiceRecords.find((invoice) => invoice.id === id);
    const canApprove = hasPermission(user, 'approve_quotes');
    const canEdit = type === 'quote'
      ? hasPermission(user, 'draft_quotes')
        || (record && 'enquiryId' in record && record.enquiryId === null && ['admin', 'superadmin'].includes(user.role))
        || canApprove
      : hasPermission(user, 'manage_invoices');
    const canEmail = type === 'quote'
      ? hasPermission(user, 'draft_quotes') || hasPermission(user, 'manage_invoices') || canApprove
      : hasPermission(user, 'manage_invoices') || canApprove;
    onOpenDocument(type, id, { canEdit: Boolean(canEdit), canEmail, canApprove });
  }

  const navLinks: { id: WorkspaceTab; label: string; icon: typeof LayoutDashboard; allowed: boolean }[] = [
    { id: 'overview', label: 'Overview', icon: LayoutDashboard, allowed: true },
    { id: 'enquiries', label: 'Enquiries', icon: ClipboardList, allowed: hasPermission(user, 'manage_enquiries') },
    {
      id: 'tickets',
      label: `Help Desk (${openTicketsCount})`,
      icon: LifeBuoy,
      allowed: hasPermission(user, 'manage_tickets'),
    },
    { id: 'catalog', label: 'Store Items & Prices', icon: Layers, allowed: hasPermission(user, 'manage_storefront') },
    {
      id: 'orders',
      label: `Store Orders (${pendingOrders})`,
      icon: ShoppingBag,
      allowed:
        hasPermission(user, 'manage_storefront') ||
        hasPermission(user, 'manage_enquiries') ||
        hasPermission(user, 'manage_invoices'),
    },
    {
      id: 'quotes',
      label: 'Quotations',
      icon: FileText,
      allowed: hasPermission(user, 'draft_quotes') || hasPermission(user, 'approve_quotes') || ['admin', 'superadmin'].includes(user.role),
    },
    {
      id: 'invoices',
      label: 'Invoices',
      icon: Receipt,
      allowed: hasPermission(user, 'manage_invoices') || hasPermission(user, 'release_installations'),
    },
    {
      id: 'finance',
      label: 'Payments & Finance',
      icon: Wallet,
      allowed: hasPermission(user, 'verify_payments') || hasPermission(user, 'manage_invoices'),
    },
    {
      id: 'installations',
      label: 'Installations',
      icon: HardHat,
      allowed: hasPermission(user, 'update_installations') || hasPermission(user, 'release_installations'),
    },
    {
      id: 'staff',
      label: 'Staff & Roles',
      icon: Users,
      allowed: hasPermission(user, 'manage_staff') || hasPermission(user, 'manage_roles'),
    },
    { id: 'profile', label: 'My Profile', icon: UserRound, allowed: true },
    { id: 'notifications', label: `Notifications (${unreadCount})`, icon: Bell, allowed: true },
    { id: 'communications', label: 'Communications', icon: MessageSquareText, allowed: hasPermission(user, 'manage_communications') },
    { id: 'audit', label: 'Audit Trail', icon: ShieldCheck, allowed: hasPermission(user, 'view_audit') },
    { id: 'settings', label: 'Platform Settings', icon: Settings2, allowed: canManagePlatformSettings },
    { id: 'website', label: 'Website Builder', icon: Globe2, allowed: user.role === 'superadmin' },
  ];

  const quoteTotals = calculateDocumentTotals(
    quoteItems,
    quoteIncludeDiscount ? Number(quoteDiscount) || 0 : 0,
    quoteIncludeTax ? Number(quoteTax) || 0 : 0,
    quoteIncludeInstallation,
    Number(quoteDeficit) || 0,
    quoteIncludeDeduction,
    quoteDeductionReason
  );
  const quoteDeficitValue = Number(quoteDeficit);
  const quoteDeficitInvalid = quoteIncludeDeduction
    && quoteDeficitValue > 0
    && Boolean(quoteDeductionReason.trim())
    && (!Number.isFinite(quoteDeficitValue) || quoteDeficitValue > quoteTotals.deductionLimit);

  const renderNavigationContents = (mobile = false) => (
    <>
      <div className="rounded-lg bg-white/10 p-3.5">
        {user.profilePhotoUrl && (
          <div className={`mb-3 flex ${!mobile && sidebarCollapsed ? 'justify-center' : ''}`}>
            <img
              src={user.profilePhotoUrl}
              alt={`${user.name} profile`}
              className="h-12 w-12 rounded-full border-2 border-white/30 object-cover"
            />
          </div>
        )}
        <div className="flex items-center justify-between gap-2">
          {(!sidebarCollapsed || mobile) && (
            <span className="text-[11px] font-semibold uppercase tracking-wider text-red-300">
              {user.roleName || user.role}
            </span>
          )}
          {mobile ? (
            <button
              type="button"
              onClick={() => setMobileNavOpen(false)}
              aria-label="Close workspace navigation"
              className="inline-flex h-9 w-9 items-center justify-center rounded-md text-slate-200 hover:bg-white/10"
            >
              <X className="h-5 w-5" />
            </button>
          ) : (
            <button
              type="button"
              onClick={() => setSidebarCollapsed((collapsed) => !collapsed)}
              aria-label={sidebarCollapsed ? 'Expand workspace navigation' : 'Collapse workspace navigation'}
              aria-expanded={!sidebarCollapsed}
              className="inline-flex h-8 w-8 items-center justify-center rounded-md text-slate-200 hover:bg-white/10"
            >
              {sidebarCollapsed ? <PanelLeftOpen className="h-4 w-4" /> : <PanelLeftClose className="h-4 w-4" />}
            </button>
          )}
        </div>
        {(!sidebarCollapsed || mobile) && (
          <>
            <div className="mt-0.5 text-base font-bold text-white">{user.name}</div>
            <div className="text-[11px] text-slate-300">{user.title}</div>
            {!mobile && <div className="mt-3"><PWAInstallButton variant="workspace" /></div>}
          </>
        )}
      </div>

      <nav className="mt-4 space-y-1" aria-label="Workspace sections">
        {navLinks
          .filter((item) => item.allowed)
          .map((item) => {
            const Icon = item.icon;
            const active = tab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => selectTab(item.id)}
                aria-label={item.label}
                aria-current={active ? 'page' : undefined}
                title={!mobile && sidebarCollapsed ? item.label : undefined}
                className={`flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-left text-sm font-medium transition-colors ${!mobile && sidebarCollapsed ? 'justify-center' : ''} ${
                  active ? 'bg-[#D61F26] text-white' : 'text-slate-300 hover:bg-white/10 hover:text-white'
                }`}
              >
                <Icon className="h-4 w-4 shrink-0" />
                <span className={!mobile && sidebarCollapsed ? 'sr-only' : 'truncate'}>{item.label}</span>
              </button>
            );
          })}
      </nav>

      <div className="mt-6 border-t border-white/15 pt-4">
        <button
          type="button"
          onClick={() => void handleLogout()}
          aria-label="Sign Out"
          className={`flex w-full items-center gap-2 rounded-lg px-3 py-2 text-xs font-semibold text-slate-300 hover:bg-white/10 hover:text-white ${!mobile && sidebarCollapsed ? 'justify-center' : ''}`}
        >
          <LogOut className="h-4 w-4" />
          {(!sidebarCollapsed || mobile) && 'Sign Out'}
        </button>
      </div>
    </>
  );

  return (
    <div className="workspace-ui mx-auto grid min-h-[calc(100dvh-65px)] max-w-7xl grid-cols-12 grid-rows-1 overflow-visible lg:h-[calc(100dvh-65px)] lg:overflow-hidden">
      {/* Sidebar */}
      <aside className={`hidden min-h-0 overflow-y-auto border-r border-slate-200 bg-[#081E3E] p-3 text-slate-200 dark:border-slate-800 lg:block ${sidebarCollapsed ? 'lg:col-span-1' : 'lg:col-span-3'}`}>
        {renderNavigationContents()}
      </aside>

      {mobileNavOpen && (
        <div className="fixed inset-0 z-[60] lg:hidden">
          <button
            type="button"
            aria-label="Close workspace navigation"
            onClick={() => setMobileNavOpen(false)}
            className="absolute inset-0 h-full w-full bg-slate-950/5 backdrop-blur-[20px]"
          />
          <aside
            id="workspace-mobile-navigation"
            role="dialog"
            aria-modal="true"
            aria-label="Workspace navigation"
            className="absolute inset-y-0 left-0 z-10 w-[min(21rem,85vw)] overflow-y-auto border-r border-slate-700 bg-[#081E3E] p-3 text-slate-200 shadow-2xl"
          >
            {renderNavigationContents(true)}
          </aside>
        </div>
      )}

      {/* Main Content */}
      <main ref={mainContentRef} className={`col-span-12 min-h-0 min-w-0 overflow-visible p-4 sm:p-6 lg:overflow-y-auto lg:overscroll-contain lg:p-8 ${sidebarCollapsed ? 'lg:col-span-11' : 'lg:col-span-9'}`}>

        {errorMsg && (
          <div className="mb-4 rounded-lg border border-red-200 bg-red-50 p-3.5 text-sm text-red-700 dark:border-red-900 dark:bg-red-950/60 dark:text-red-300">
            {errorMsg}
          </div>
        )}

        {/* OVERVIEW */}
        {tab === 'overview' && (
          <div className="space-y-6">
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div>
                <p className="text-xs font-semibold tracking-wider text-[#D61F26]">COMMAND CENTRE</p>
                <h1 className="text-2xl font-bold text-[#081E3E] dark:text-white">Operations Overview</h1>
              </div>
            </div>

            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              {[
                { label: 'Enquiries', val: data.enquiries.length, target: 'enquiries' as WorkspaceTab, ok: hasPermission(user, 'manage_enquiries') },
                { label: 'Quotations', val: data.quotes.length, target: 'quotes' as WorkspaceTab, ok: hasPermission(user, 'draft_quotes') || hasPermission(user, 'approve_quotes') || ['admin', 'superadmin'].includes(user.role) },
                { label: 'Store Orders', val: pendingOrders, target: 'orders' as WorkspaceTab, ok: hasPermission(user, 'manage_storefront') || hasPermission(user, 'manage_enquiries') || hasPermission(user, 'manage_invoices') },
                { label: 'Open Help Desk Tickets', val: openTicketsCount, target: 'tickets' as WorkspaceTab, ok: hasPermission(user, 'manage_tickets') },
                { label: 'Quotes Pending Director', val: pendingQuotes, target: 'quotes' as WorkspaceTab, ok: hasPermission(user, 'draft_quotes') || hasPermission(user, 'approve_quotes') },
                { label: 'Receipts Pending Review', val: pendingPayments, target: 'finance' as WorkspaceTab, ok: hasPermission(user, 'verify_payments') || hasPermission(user, 'manage_invoices') },
                { label: 'Active Installations', val: data.installations.length, target: 'installations' as WorkspaceTab, ok: hasPermission(user, 'update_installations') || hasPermission(user, 'release_installations') },
                { label: 'Store Items', val: data.catalog.length, target: 'catalog' as WorkspaceTab, ok: hasPermission(user, 'manage_storefront') },
                { label: 'Staff & Custom Roles', val: data.roles.length, target: 'staff' as WorkspaceTab, ok: hasPermission(user, 'manage_staff') || hasPermission(user, 'manage_roles') },
                { label: 'Unread Alerts', val: unreadCount, target: 'notifications' as WorkspaceTab, ok: true },
              ]
                .filter((k) => k.ok)
                .map((kpi) => (
                  <button
                    key={kpi.label}
                    type="button"
                    onClick={() => selectTab(kpi.target)}
                    className="group transform-gpu rounded-xl border border-slate-200 bg-white p-4 text-left transition-[transform,box-shadow,border-color] duration-200 ease-out hover:-translate-y-1 hover:scale-[1.02] hover:border-[#D61F26] hover:shadow-lg focus-visible:-translate-y-1 focus-visible:scale-[1.02] focus-visible:border-[#D61F26] focus-visible:shadow-lg motion-reduce:transform-none motion-reduce:transition-none dark:border-slate-800 dark:bg-[#0B1D39]"
                  >
                    <div className="text-xs font-medium text-slate-500 transition-[font-size,color] duration-200 group-hover:text-sm group-hover:text-[#D61F26] group-focus-visible:text-sm group-focus-visible:text-[#D61F26] motion-reduce:transition-none dark:text-slate-400">{kpi.label}</div>
                    <div className="font-mono-num mt-1 text-2xl font-bold text-[#081E3E] dark:text-white">
                      {kpi.val}
                    </div>
                  </button>
                ))}
            </div>

            <div className="grid gap-6 lg:grid-cols-2">
              {hasPermission(user, 'manage_tickets') && (
                <div className="rounded-xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-[#0B1D39]">
                  <div className="flex items-center justify-between">
                    <h2 className="text-base font-bold text-[#081E3E] dark:text-white">Customer Service &amp; Complaints</h2>
                    <button
                      type="button"
                      onClick={() => selectTab('tickets')}
                      className="text-xs font-semibold text-[#D61F26] hover:underline"
                    >
                      Open Help Desk →
                    </button>
                  </div>
                  <div className="mt-4 space-y-3">
                    {data.tickets.slice(0, 4).map((t) => (
                      <div key={t.id} className="flex items-center justify-between border-b border-slate-100 pb-2.5 text-sm dark:border-slate-800">
                        <div>
                          <span className="font-mono-num font-bold text-[#D61F26]">{t.ticketCode}</span>{' '}
                          <span className="font-semibold">{t.subject}</span>
                          <div className="text-xs text-slate-500">
                            {t.customerName} · {t.category} · {t.priority}
                          </div>
                        </div>
                        <span className="text-xs font-semibold text-[#081E3E] dark:text-slate-200">{t.status}</span>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {hasPermission(user, 'manage_enquiries') && (
                <div className="rounded-xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-[#0B1D39]">
                  <div className="flex items-center justify-between">
                    <h2 className="text-base font-bold text-[#081E3E] dark:text-white">Enquiries Pipeline</h2>
                    <button
                      type="button"
                      onClick={() => selectTab('enquiries')}
                      className="text-xs font-semibold text-[#D61F26] hover:underline"
                    >
                      View All →
                    </button>
                  </div>
                  <div className="mt-4 space-y-3">
                    {data.enquiries.slice(0, 4).map((e) => (
                      <div
                        key={e.id}
                        className="flex items-center justify-between border-b border-slate-100 pb-2.5 text-sm dark:border-slate-800"
                      >
                        <div>
                          <span className="font-mono-num font-bold text-[#D61F26]">{e.refCode}</span>{' '}
                          <span className="font-semibold">{e.customerName}</span>
                          <div className="text-xs text-slate-500">{e.location} · {e.channel}</div>
                        </div>
                        <span className="text-xs font-semibold text-slate-600 dark:text-slate-300">{e.status}</span>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          </div>
        )}

        {/* HELP DESK / CUSTOMER SERVICE & COMPLAINTS */}
        {tab === 'tickets' && (
          <div className="space-y-4">
            <div>
              <h1 className="text-2xl font-bold text-[#081E3E] dark:text-white">
                Help Desk · Customer Service &amp; Complaints
              </h1>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Tickets submitted from customer profiles appear here for Admin triage, Technician assignment, and resolution.
              </p>
            </div>

            <div className="space-y-3">
              {data.tickets.length === 0 ? (
                <div className="rounded-xl border border-dashed border-slate-300 bg-white p-10 text-center text-sm text-slate-500 dark:border-slate-700 dark:bg-[#0B1D39]">
                  No customer service requests or complaints logged yet.
                </div>
              ) : (
                data.tickets.map((tkt) => (
                  <div
                    key={tkt.id}
                    className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-[#0B1D39]"
                  >
                    <div className="flex flex-wrap items-start justify-between gap-4">
                      <div>
                        <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
                          <span className="font-mono-num font-bold text-[#D61F26]">{tkt.ticketCode}</span>
                          <span>·</span>
                          <span>{tkt.category}</span>
                          <span>·</span>
                          <span className={tkt.priority === 'Urgent' ? 'font-bold text-[#D61F26]' : ''}>
                            {tkt.priority} Priority
                          </span>
                          <span>·</span>
                          <span className="font-semibold text-[#081E3E] dark:text-white">{tkt.status}</span>
                        </div>
                        <h3 className="mt-1 text-lg font-bold text-[#081E3E] dark:text-white">{tkt.subject}</h3>
                        <p className="text-xs text-slate-500 dark:text-slate-400">
                          Customer: {tkt.customerName} ({tkt.customerPhone}) · {tkt.location}
                        </p>
                        <p className="mt-2 text-sm text-slate-700 dark:text-slate-300">{tkt.description}</p>
                        <div className="mt-2 text-xs text-slate-500 dark:text-slate-400">
                          Equipment: <strong>{tkt.equipmentSummary || 'General System'}</strong> · Technician:{' '}
                          <strong>{tkt.assignedTechName || 'Unassigned'}</strong>
                        </div>
                        {tkt.resolutionNote && (
                          <div className="mt-2 rounded-lg bg-emerald-50 p-2.5 text-xs text-emerald-900 dark:bg-emerald-950/50 dark:text-emerald-200">
                            Resolution Note: {tkt.resolutionNote}
                          </div>
                        )}
                      </div>

                      <button
                        type="button"
                        onClick={() => {
                          setEditTicket(tkt);
                          setTktStatus(tkt.status);
                          setTktTechId(tkt.assignedTechId || '');
                          setTktResolution(tkt.resolutionNote);
                        }}
                        className="rounded-lg bg-[#081E3E] px-4 py-2 text-xs font-semibold text-white hover:bg-[#D61F26]"
                      >
                        Manage Ticket
                      </button>
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>
        )}

        {/* ENQUIRIES */}
        {tab === 'enquiries' && (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h1 className="text-2xl font-bold text-[#081E3E] dark:text-white">Enquiries Intake</h1>
              <button
                type="button"
                onClick={() => setEnqModal(true)}
                className="inline-flex items-center gap-1.5 rounded-lg bg-[#D61F26] px-4 py-2 text-xs font-semibold text-white"
              >
                <Plus className="h-4 w-4" /> Log Phone / WhatsApp Enquiry
              </button>
            </div>

            <div className="space-y-3">
              {data.enquiries.length === 0 && (
                <p className="rounded-xl border border-dashed border-slate-300 p-6 text-sm text-slate-600 dark:border-slate-700 dark:text-slate-300">
                  No active enquiries. Archived enquiries remain in the system records.
                </p>
              )}
              {data.enquiries.map((e) => (
                <div
                  key={e.id}
                  className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-[#0B1D39]"
                >
                  <div>
                    <div className="flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
                      <span className="font-mono-num font-bold text-[#D61F26]">{e.refCode}</span>
                      <span>·</span>
                      <span>{e.channel}</span>
                      <span>·</span>
                      <span>{e.status}</span>
                    </div>
                    <h3 className="mt-1 text-lg font-bold text-[#081E3E] dark:text-white">{e.customerName}</h3>
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      {e.location} · {e.phone} {e.email ? `· ${e.email}` : ''}
                    </p>
                    <p className="mt-2 text-sm text-slate-700 dark:text-slate-300">{e.needSummary}</p>
                  </div>
                  {hasPermission(user, 'manage_enquiries') && (
                    <button
                      type="button"
                      onClick={() => openEnquiryFollowUp(e)}
                      className="rounded-lg bg-[#081E3E] px-4 py-2 text-xs font-semibold text-white hover:bg-[#D61F26]"
                    >
                      Follow up
                    </button>
                  )}
                </div>
              ))}
            </div>
          </div>
        )}

        {/* STORE ITEMS & CATALOGUE */}
        {tab === 'catalog' && (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h1 className="text-2xl font-bold text-[#081E3E] dark:text-white">
                  Store Pricing, Images &amp; Appliances
                </h1>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Price and specification changes here automatically update the public Store, Load Estimator, and Quotation Builder.
                </p>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setCatalogView(catalogView === 'cards' ? 'list' : 'cards')}
                  className="rounded-lg border border-slate-300 px-3 py-2 text-xs font-semibold dark:border-slate-700"
                >
                  {catalogView === 'cards' ? 'Switch to List' : 'Switch to Cards'}
                </button>
                <button
                  type="button"
                  onClick={() => openCatalogItemEditor()}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-[#D61F26] px-4 py-2 text-xs font-semibold text-white"
                >
                  <Plus className="h-4 w-4" /> Add Store Item
                </button>
              </div>
            </div>

            {catalogView === 'cards' ? (
              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                {data.catalog.map((c) => (
                  <div
                    key={c.sku}
                    className="flex flex-col justify-between overflow-hidden rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-[#0B1D39]"
                  >
                    <div>
                      <div className="relative aspect-[16/10] bg-slate-100 dark:bg-slate-800">
                        <img src={c.imagePath} alt={c.name} loading="lazy" decoding="async" className="h-full w-full object-contain" />
                        {(c.imagePaths?.length ?? 1) > 1 && (
                          <span className="absolute bottom-2 right-2 rounded bg-[#081E3E]/90 px-2 py-1 text-[10px] font-semibold text-white">
                            {c.imagePaths?.length} images
                          </span>
                        )}
                      </div>
                      <div className="p-4">
                        <div className="font-mono-num text-xs text-slate-500">
                          {c.sku} · <span className="capitalize">{c.itemType}</span> · {c.category} · {c.grade || 'Standard'}
                        </div>
                        <h3 className="mt-1 font-bold text-[#081E3E] dark:text-white">{c.name}</h3>
                        {c.description && (
                          <p className="mt-1 line-clamp-2 text-xs text-slate-500 dark:text-slate-400">
                            {c.description}
                          </p>
                        )}
                        <div className="mt-3 flex items-center justify-between">
                          <span className="font-mono-num text-base font-bold text-[#D61F26]">
                            {c.priceTbd ? 'Price to be determined' : formatNgn(c.priceNgn)}
                          </span>
                          <span className="font-mono-num text-xs text-slate-500">
                            {c.stockQty === 999 ? 'Service' : `${c.stockQty} ${c.unit}`}
                          </span>
                        </div>
                      </div>
                    </div>
                    <div className="flex gap-2 border-t border-slate-100 p-3 dark:border-slate-800">
                      <button
                        type="button"
                        onClick={() => openCatalogItemEditor(c)}
                        className="flex-1 rounded-lg border border-slate-300 py-1.5 text-xs font-semibold hover:border-[#081E3E] dark:border-slate-700"
                      >
                        Edit Item Details
                      </button>
                      <button
                        type="button"
                        aria-label={`Delete ${c.sku}`}
                        onClick={async () => {
                          try {
                            await api.deleteCatalogItem(c.sku);
                            await loadWorkspace();
                            showToast(`Removed ${c.sku} from Store.`);
                          } catch (error) {
                            const message = (error as Error).message;
                            setErrorMsg(message);
                            notifyUser(message, 'error');
                          }
                        }}
                        className="inline-flex items-center justify-center rounded-lg border border-slate-200 px-2.5 text-slate-500 hover:border-red-300 hover:text-[#D61F26] dark:border-slate-700"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-[#0B1D39]">
                <table className="w-full text-left text-sm">
                  <thead className="border-b border-slate-200 text-xs text-slate-500 dark:border-slate-700">
                    <tr>
                      <th className="py-2 pr-3">SKU</th>
                      <th className="py-2 pr-3">Item</th>
                      <th className="py-2 pr-3">Type</th>
                      <th className="py-2 pr-3 text-right">Stock</th>
                      <th className="py-2 text-right">Price</th>
                      <th className="py-2 pl-3 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                    {data.catalog.map((c) => (
                      <tr key={c.sku}>
                        <td className="font-mono-num py-2.5 pr-3 text-xs font-bold">{c.sku}</td>
                        <td className="py-2.5 pr-3 font-medium">{c.name}</td>
                        <td className="py-2.5 pr-3 capitalize text-xs text-slate-500">{c.itemType}</td>
                        <td className="font-mono-num py-2.5 pr-3 text-right">{c.stockQty}</td>
                        <td className="font-mono-num py-2.5 text-right font-bold">{c.priceTbd ? 'TBD' : formatNgn(c.priceNgn)}</td>
                        <td className="py-2.5 pl-3 text-right">
                          <button
                            type="button"
                            onClick={() => openCatalogItemEditor(c)}
                            aria-label={`Edit ${c.sku}`}
                            className="rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-semibold hover:border-[#D61F26] dark:border-slate-700"
                          >
                            Edit
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        )}

        {/* STORE ORDERS */}
        {tab === 'orders' && (
          <div className="space-y-4">
            <div>
              <h1 className="text-2xl font-bold text-[#081E3E] dark:text-white">Store Customer Orders</h1>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Manage equipment and appliance checkout orders, update dispatch status, or draft an itemized quote from a linked reference.
              </p>
            </div>

            <div className="space-y-4">
              {data.orders.length === 0 ? (
                <div className="rounded-xl border border-dashed border-slate-300 bg-white p-10 text-center text-sm text-slate-500 dark:border-slate-700 dark:bg-[#0B1D39]">
                  No Store orders placed yet.
                </div>
              ) : (
                data.orders.map((ord) => {
                  const currentStatus = orderDraftStatus[ord.id] ?? ord.status;
                  const linkedEnquiry = data.enquiries.find((e) => e.id === ord.enquiryId);
                  return (
                    <div
                      key={ord.id}
                      className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-[#0B1D39]"
                    >
                      <div className="flex flex-wrap items-start justify-between gap-4">
                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
                            <span className="font-mono-num font-bold text-[#D61F26]">{ord.orderCode}</span>
                            <span>·</span>
                            <span className="font-mono-num font-semibold text-[#081E3E] dark:text-slate-200">
                              {ord.refCode}
                            </span>
                            <span>·</span>
                            <span className="rounded bg-slate-100 px-2 py-0.5 font-semibold text-[#081E3E] dark:bg-slate-800 dark:text-white">
                              {ord.status}
                            </span>
                            <span>·</span>
                            <span>{ord.createdAt.slice(0, 10)}</span>
                          </div>
                          <h3 className="mt-1.5 text-lg font-bold text-[#081E3E] dark:text-white">
                            {ord.customerName}
                          </h3>
                          <p className="text-xs text-slate-500 dark:text-slate-400">
                            {ord.phone} {ord.email ? `· ${ord.email}` : ''} · {ord.location}
                          </p>
                          <p className="mt-1 text-xs text-slate-600 dark:text-slate-300">
                            <strong>{ord.deliveryMethod}</strong> · {ord.deliveryAddress} ·{' '}
                            <strong>{ord.paymentMethod}</strong>
                          </p>
                          {ord.notes && (
                            <p className="mt-1 text-xs italic text-slate-500 dark:text-slate-400">
                              Note: {ord.notes}
                            </p>
                          )}
                        </div>

                        <div className="flex flex-wrap items-center gap-2">
                          <label className="sr-only" htmlFor={`order-status-${ord.id}`}>
                            Status for {ord.orderCode}
                          </label>
                          <select
                            id={`order-status-${ord.id}`}
                            value={currentStatus}
                            onChange={(e) =>
                              setOrderDraftStatus((prev) => ({
                                ...prev,
                                [ord.id]: e.target.value as StoreOrderStatus,
                              }))
                            }
                            className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-semibold dark:border-slate-700 dark:bg-[#061327]"
                          >
                            <option value="Pending">Pending</option>
                            <option value="Confirmed">Confirmed</option>
                            <option value="Dispatched">Dispatched</option>
                            <option value="Delivered">Delivered</option>
                            <option value="Completed" disabled>Completed</option>
                            <option value="Cancelled">Cancelled</option>
                          </select>
                          <button
                            type="button"
                            disabled={orderSavingId === ord.id}
                            onClick={async () => {
                              setErrorMsg('');
                              setOrderSavingId(ord.id);
                              try {
                                await api.updateStoreOrder({ orderId: ord.id, status: currentStatus });
                                await loadWorkspace();
                                showToast(`Order ${ord.orderCode} updated to ${currentStatus}.`);
                              } catch (err) {
                                setErrorMsg((err as Error).message);
                                notifyUser((err as Error).message, 'error');
                              } finally {
                                setOrderSavingId(null);
                              }
                            }}
                            className="rounded-lg bg-[#D61F26] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#B0171D] disabled:opacity-60"
                          >
                            {orderSavingId === ord.id ? 'Saving...' : 'Update Status'}
                          </button>
                          {linkedEnquiry && hasPermission(user, 'draft_quotes')
                            && !data.quotes.some((quote) => quote.enquiryId === ord.enquiryId)
                            && (
                            <button
                              type="button"
                              onClick={() => openQuoteBuilder(linkedEnquiry, undefined, ord)}
                              className="rounded-lg border border-[#081E3E] px-3 py-2 text-xs font-semibold text-[#081E3E] hover:bg-[#081E3E] hover:text-white dark:border-slate-600 dark:text-white"
                            >
                              Prepare &amp; Submit Purchase Quote
                            </button>
                          )}
                          {data.quotes.some((quote) => quote.enquiryId === ord.enquiryId) && (
                            <span className="rounded-lg bg-slate-100 px-3 py-2 text-xs font-semibold text-slate-600 dark:bg-slate-800 dark:text-slate-300">
                              Quote: {data.quotes.find((quote) => quote.enquiryId === ord.enquiryId)?.status}
                            </span>
                          )}
                        </div>
                      </div>

                      <div className="mt-4 overflow-x-auto rounded-lg border border-slate-200 dark:border-slate-800">
                        <table className="w-full text-left text-xs">
                          <thead className="bg-slate-50 text-slate-500 dark:bg-[#061327] dark:text-slate-400">
                            <tr>
                              <th className="px-3 py-2">SKU</th>
                              <th className="px-3 py-2">Item</th>
                              <th className="px-3 py-2 text-right">Qty</th>
                              <th className="px-3 py-2 text-right">Unit Price</th>
                              <th className="px-3 py-2 text-right">Line Total</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                            {ord.items.map((it) => (
                              <tr key={`${ord.id}-${it.sku}`}>
                                <td className="font-mono-num px-3 py-2 font-bold text-[#081E3E] dark:text-slate-200">
                                  {it.sku}
                                </td>
                                <td className="px-3 py-2">{it.name}</td>
                                <td className="font-mono-num px-3 py-2 text-right">
                                  {it.qty} {it.unit}
                                </td>
                                <td className="font-mono-num px-3 py-2 text-right">{formatNgn(it.unitPriceNgn)}</td>
                                <td className="font-mono-num px-3 py-2 text-right font-semibold">
                                  {formatNgn(it.qty * it.unitPriceNgn)}
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>

                      <div className="font-mono-num mt-3 flex flex-wrap items-center justify-end gap-4 text-xs text-slate-600 dark:text-slate-300">
                        <span>Subtotal: {formatNgn(ord.subtotalNgn)}</span>
                        <span>Logistics / Delivery: TBD</span>
                        <span>VAT (7.5%): {formatNgn(ord.taxNgn)}</span>
                        <span className="text-sm font-bold text-[#D61F26]">Total: {formatNgn(ord.totalNgn)}</span>
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </div>
        )}

        {/* QUOTATIONS */}
        {tab === 'quotes' && (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h1 className="text-2xl font-bold text-[#081E3E] dark:text-white">Quotations &amp; Director Approvals</h1>
              {(hasPermission(user, 'draft_quotes') || ['admin', 'superadmin'].includes(user.role)) && (
                <button
                  type="button"
                  onClick={() => setNewQuotePickerOpen(true)}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-[#D61F26] px-4 py-2 text-sm font-semibold text-white hover:bg-[#B0171D]"
                >
                  <Plus className="h-4 w-4" /> New Quotation
                </button>
              )}
              {['admin', 'superadmin'].includes(user.role) && (
                <button
                  type="button"
                  onClick={() => openQuoteBuilder(undefined, undefined, undefined, true)}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-[#D5A128] bg-amber-50 px-4 py-2 text-sm font-semibold text-[#704B00] shadow-sm dark:bg-amber-950/30 dark:text-amber-200"
                >
                  <Plus className="h-4 w-4" /> Standalone Quotation
                </button>
              )}
            </div>
            {data.quotes.map((q) => {
              const tot = calculateDocumentTotals(
                q.items,
                q.includeDiscount ? q.discountNgn : 0,
                q.includeTax ? q.taxPercent : 0,
                q.includeInstallation,
                q.deficitNgn,
                q.includeDeduction,
                q.deductionReason
              );
              return (
                <div
                  key={q.id}
                  className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-[#0B1D39]"
                >
                  <div className="flex flex-wrap items-start justify-between gap-4">
                    <div>
                      <div className="flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
                        <span className="font-mono-num font-bold text-[#D61F26]">
                          {q.quoteCode} · R{q.revisionNo}
                        </span>
                        <span>·</span>
                        <span className={`font-semibold ${q.isExpired ? 'text-red-600 dark:text-red-300' : 'text-[#081E3E] dark:text-white'}`}>
                          {q.isExpired ? 'Expired · Inactive' : q.status}
                        </span>
                        <span>·</span>
                        <span>Valid until {q.validUntil}</span>
                      </div>
                      <h3 className="mt-1 text-lg font-bold text-[#081E3E] dark:text-white">{q.customerName}</h3>
                      <p className="mt-1 text-sm text-slate-600 dark:text-slate-300">{q.scope}</p>
                      <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                        {q.enquiryId ? 'Enquiry-linked' : 'Standalone · No enquiry'}
                      </p>
                      <div className="font-mono-num mt-2 text-base font-bold text-[#081E3E] dark:text-white">
                        {formatNgn(tot.total)}
                      </div>
                    </div>

                    <div className="flex flex-wrap gap-2">
                      {(hasPermission(user, 'draft_quotes') || hasPermission(user, 'approve_quotes') || ['admin', 'superadmin'].includes(user.role)) && (
                        <button
                          type="button"
                          onClick={() => void archiveWorkspaceDocument('quote', q.id, q.quoteCode)}
                          className="inline-flex items-center gap-1 rounded-lg border border-amber-300 bg-amber-50 px-3 py-1.5 text-xs font-semibold text-amber-900 hover:bg-amber-100 dark:border-amber-800 dark:bg-amber-950/30 dark:text-amber-200"
                        >
                          <Archive className="h-3.5 w-3.5" /> Archive
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => openWorkspaceDocument('quote', q.id)}
                        className="inline-flex items-center gap-1 rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-semibold dark:border-slate-700"
                      >
                        Print PDF <ExternalLink className="h-3 w-3" />
                      </button>
                      {(hasPermission(user, 'draft_quotes') || (q.enquiryId === null && ['admin', 'superadmin'].includes(user.role))) && (
                        <button
                          type="button"
                          onClick={() => {
                            setCustomerInfoDocument({ type: 'quote', id: q.id, code: q.quoteCode });
                            setCustomerInfoDraft({
                              customerName: q.customerName,
                              customerEmail: q.customerEmail,
                              customerPhone: q.customerPhone,
                              customerAddress: q.customerAddress,
                              note: q.note,
                            });
                          }}
                          className="rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-semibold dark:border-slate-700"
                        >
                          Customer Details
                        </button>
                      )}
                      {q.isExpired && q.status !== 'Invoiced' && q.status !== 'Rejected'
                        && (hasPermission(user, 'draft_quotes') || ['admin', 'superadmin'].includes(user.role)) && (
                        <button
                          type="button"
                          onClick={() => setRenewQuote(q)}
                          className="rounded-lg border border-amber-500 px-3 py-1.5 text-xs font-semibold text-amber-800 dark:text-amber-200"
                        >
                          Renew 7 Days
                        </button>
                      )}
                      {(hasPermission(user, 'draft_quotes') || (q.enquiryId === null && ['admin', 'superadmin'].includes(user.role)))
                        && !q.isExpired && q.status !== 'Invoiced' && (
                        <button
                          type="button"
                          onClick={() => openQuoteBuilder(undefined, q)}
                          className="rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-semibold dark:border-slate-700"
                        >
                          Edit / Revise
                        </button>
                      )}
                      {hasPermission(user, 'approve_quotes') && q.status === 'Pending MD' && !q.isExpired && (
                        <>
                          <button
                            type="button"
                            disabled={quoteDeficitInvalid || quoteSubmitting}
                            onClick={async () => {
                              try {
                                await api.decideQuote(q.id, 'Approved');
                                await loadWorkspace();
                                const staffRecipient = data.staff.find((member) => member.role === 'admin' && member.phone.trim())
                                  || data.staff.find((member) => member.role === 'superadmin' && member.phone.trim());
                                setQuoteWhatsAppPhone(staffRecipient?.phone || '');
                                setQuoteWhatsAppMessage(`HI-SOTECH quotation ${q.quoteCode} was APPROVED by the Director.\n\nCustomer: ${q.customerName}\nPlease continue with invoice and customer notification.\n\nOpen: ${window.location.origin}/#workspace?tab=quotes`);
                                setQuoteWhatsAppModal(true);
                                showToast(`${q.quoteCode} approved.`);
                              } catch (error) {
                                const message = (error as Error).message;
                                setErrorMsg(message);
                                notifyUser(message, 'error');
                              }
                            }}
                            className="rounded-lg bg-emerald-700 px-3 py-1.5 text-xs font-semibold text-white"
                          >
                            Approve Quote
                          </button>
                          <button
                            type="button"
                            disabled={quoteDeficitInvalid || quoteSubmitting}
                            onClick={async () => {
                              try {
                                await api.decideQuote(q.id, 'Rejected');
                                await loadWorkspace();
                                const staffRecipient = data.staff.find((member) => member.role === 'admin' && member.phone.trim())
                                  || data.staff.find((member) => member.role === 'superadmin' && member.phone.trim());
                                setQuoteWhatsAppPhone(staffRecipient?.phone || '');
                                setQuoteWhatsAppMessage(`HI-SOTECH quotation ${q.quoteCode} was REJECTED by the Director.\n\nCustomer: ${q.customerName}\nPlease revise and resubmit.\n\nOpen: ${window.location.origin}/#workspace?tab=quotes`);
                                setQuoteWhatsAppModal(true);
                                showToast(`${q.quoteCode} returned for revision.`);
                              } catch (error) {
                                const message = (error as Error).message;
                                setErrorMsg(message);
                                notifyUser(message, 'error');
                              }
                            }}
                            className="rounded-lg border border-red-300 px-3 py-1.5 text-xs font-semibold text-red-700"
                          >
                            Reject
                          </button>
                        </>
                      )}
                      {['admin', 'superadmin'].includes(user.role)
                        && q.status === 'Approved'
                        && data.enquiries.some((enquiry) => enquiry.id === q.enquiryId && enquiry.estimate)
                        && (
                          <>
                          <button
                            type="button"
                            disabled={customerAccountCreatingId === q.id || customerAccountProvisionedQuoteIds.includes(q.id)}
                            onClick={async () => {
                              setErrorMsg('');
                              setCustomerAccountCreatingId(q.id);
                              try {
                                const result = await api.createCustomerAccount(q.id);
                                setCustomerAccountProvisionedQuoteIds((current) => [...current, q.id]);
                                showToast(`Customer profile approved. Setup PIN emailed to ${result.email}.`);
                              } catch (error) {
                                setErrorMsg((error as Error).message);
                                notifyUser((error as Error).message, 'error');
                              } finally {
                                setCustomerAccountCreatingId(null);
                              }
                            }}
                            className="rounded-lg border border-emerald-700 px-3 py-1.5 text-xs font-semibold text-emerald-800 disabled:opacity-60 dark:border-emerald-500 dark:text-emerald-300"
                          >
                            {customerAccountCreatingId === q.id
                              ? 'Sending PIN...'
                              : customerAccountProvisionedQuoteIds.includes(q.id)
                                ? 'Setup PIN Emailed'
                                : 'Approve Profile & Email PIN'}
                          </button>
                          <button
                            type="button"
                            disabled={customerAccountCreatingId === q.id}
                            onClick={async () => {
                              if (!window.confirm(`Send a password reset PIN to the existing customer account at ${q.customerName}'s enquiry email? This will sign out all active customer sessions.`)) return;
                              setCustomerAccountCreatingId(q.id);
                              try {
                                const result = await api.resetCustomerPassword(q.id);
                                showToast(`Password reset PIN emailed to ${result.email}.`);
                              } catch (error) {
                                setErrorMsg((error as Error).message);
                                notifyUser((error as Error).message, 'error');
                              } finally {
                                setCustomerAccountCreatingId(null);
                              }
                            }}
                            className="rounded-lg border border-amber-600 px-3 py-1.5 text-xs font-semibold text-amber-800 disabled:opacity-60 dark:border-amber-400 dark:text-amber-300"
                          >
                            Reset Customer Password
                          </button>
                          </>
                        )}
                      {hasPermission(user, 'manage_invoices') && q.status === 'Approved' && !q.isExpired && (
                        <button
                          type="button"
                          onClick={() => void issueInvoiceFromQuote(q)}
                          className="rounded-lg bg-[#D61F26] px-3 py-1.5 text-xs font-semibold text-white"
                        >
                          Issue Invoice
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}

        {(tab === 'invoices' || tab === 'finance') && (
          <div className="space-y-4">
            {tab === 'invoices' && hasPermission(user, 'manage_invoices') && (
              <div className="flex justify-end">
                <button
                  type="button"
                  onClick={() => setInvoicePickerOpen(true)}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-[#D61F26] px-4 py-2 text-sm font-semibold text-white hover:bg-[#B0171D]"
                >
                  <Plus className="h-4 w-4" /> New Invoice
                </button>
              </div>
            )}
            <WorkspaceFinance
              mode={tab}
              user={user}
              invoices={data.invoices}
              payments={data.payments}
              staff={data.staff}
              onRefresh={loadWorkspace}
              onOpenDocument={openWorkspaceDocument}
              onEditDocumentDetails={(invoice) => {
                setCustomerInfoDocument({ type: 'invoice', id: invoice.id, code: invoice.invoiceCode });
                setCustomerInfoDraft({
                  customerName: invoice.customerName,
                  customerEmail: invoice.customerEmail,
                  customerPhone: invoice.customerPhone,
                  customerAddress: invoice.customerAddress,
                  note: invoice.note,
                });
              }}
              onNotify={showToast}
            />
          </div>
        )}

        {tab === 'installations' && (
          <WorkspaceInstallations
            user={user}
            installations={data.installations}
            staff={data.staff}
            onRefresh={loadWorkspace}
            onNotify={showToast}
          />
        )}

        {/* STAFF & DYNAMIC CUSTOM ROLES */}
        {tab === 'staff' && (
          <div className="space-y-8">
            {/* Roles Governance Section */}
            <section className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h1 className="text-2xl font-bold text-[#081E3E] dark:text-white">Role Access Governance</h1>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Super Admin controls all modules and can create custom staff roles with exact permissions.
                  </p>
                </div>
                {hasPermission(user, 'manage_roles') && (
                  <button
                    type="button"
                    onClick={() => openRoleEditor()}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-[#081E3E] px-4 py-2 text-xs font-semibold text-white hover:bg-[#D61F26]"
                  >
                    <Plus className="h-4 w-4" /> Create Custom Role
                  </button>
                )}
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
                {data.roles.map((r) => (
                  <div
                    key={r.id}
                    className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-[#0B1D39]"
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div>
                        <div className="font-mono-num text-xs font-semibold text-[#D61F26]">
                          {r.id} · {r.isSystem ? 'Built-in Role' : 'Custom Role'}
                        </div>
                        <h2 className="mt-1 text-base font-bold text-[#081E3E] dark:text-white">{r.name}</h2>
                        <p className="mt-1 text-xs text-slate-600 dark:text-slate-300">{r.description}</p>
                        <p className="font-mono-num mt-2 text-[11px] text-slate-500 dark:text-slate-400">
                          {r.permissions.length} permission(s): {r.permissions.slice(0, 4).join(', ')}
                          {r.permissions.length > 4 ? ` +${r.permissions.length - 4} more` : ''}
                        </p>
                      </div>
                      {hasPermission(user, 'manage_roles') && r.id !== 'superadmin' && (
                        <button
                          type="button"
                          onClick={() => openRoleEditor(r)}
                          className="rounded-lg border border-slate-300 px-3 py-1 text-xs font-semibold dark:border-slate-700"
                        >
                          Configure
                        </button>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </section>

            {/* Staff Directory */}
            <section className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <h2 className="text-xl font-bold text-[#081E3E] dark:text-white">Staff Accounts</h2>
                {user.role === 'superadmin' && (
                  <button
                    type="button"
                    onClick={() => {
                      setEditStaffId(undefined);
                      setStaffName('');
                      setStaffUsername('');
                      setStaffEmail('');
                      setStaffPhone('');
                      setStaffRole('technician');
                      setStaffTitle(data.roles.find((role) => role.id === 'technician')?.description || 'Solar Field Technician');
                      setStaffSkills('');
                      setStaffStatus('Active');
                      setStaffModal(true);
                    }}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-[#D61F26] px-4 py-2 text-xs font-semibold text-white"
                  >
                    <Plus className="h-4 w-4" /> Add Staff Member
                  </button>
                )}
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
                {data.staff.map((s) => (
                  <div
                    key={s.id}
                    className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-[#0B1D39]"
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div>
                        <div className="text-xs font-semibold uppercase text-[#D61F26]">
                          {s.roleName || s.role} · {s.status}
                        </div>
                        <h3 className="mt-1 text-lg font-bold text-[#081E3E] dark:text-white">{s.name}</h3>
                        <p className="text-xs text-slate-500">{s.title}</p>
                        <p className="font-mono-num mt-2 text-xs text-slate-600 dark:text-slate-300">
                          {s.email} · {s.phone}
                        </p>
                      </div>
                      {hasPermission(user, 'manage_staff') && (
                        <button
                          type="button"
                          onClick={() => {
                            setEditStaffId(s.id);
                            setStaffName(s.name);
                            setStaffUsername(s.username || '');
                            setStaffEmail(s.email);
                            setStaffPhone(s.phone);
                            setStaffRole(s.role);
                            setStaffTitle(s.title);
                            setStaffSkills(s.skills);
                            setStaffStatus(s.status);
                            setStaffModal(true);
                          }}
                          className="rounded-lg border border-slate-300 px-3 py-1 text-xs font-semibold dark:border-slate-700"
                        >
                          Edit
                        </button>
                      )}
                      {['admin', 'superadmin'].includes(user.role) && (
                        <button
                          type="button"
                          onClick={async () => {
                            setErrorMsg('');
                            try {
                              await api.resendStaffSetupPin(s.id);
                              showToast(`Setup PIN emailed to ${s.email}.`);
                            } catch (error) {
                              setErrorMsg((error as Error).message);
                              notifyUser((error as Error).message, 'error');
                            }
                          }}
                          className="rounded-lg border border-[#D61F26] px-3 py-1 text-xs font-semibold text-[#D61F26]"
                        >
                          Reset Password / Resend PIN
                        </button>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </section>
          </div>
        )}

        {/* NOTIFICATIONS */}
        {tab === 'notifications' && (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h1 className="text-2xl font-bold text-[#081E3E] dark:text-white">Notifications</h1>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  aria-pressed={notificationView === 'active'}
                  onClick={openActiveNotifications}
                  className={`rounded-lg border px-3 py-1.5 text-xs font-semibold ${
                    notificationView === 'active'
                      ? 'border-[#D61F26] bg-red-50 text-[#D61F26] dark:bg-red-950/30'
                      : 'border-slate-300 dark:border-slate-700'
                  }`}
                >
                  Active
                </button>
                <button
                  type="button"
                  aria-pressed={notificationView === 'archived'}
                  onClick={openArchivedNotifications}
                  className={`rounded-lg border px-3 py-1.5 text-xs font-semibold ${
                    notificationView === 'archived'
                      ? 'border-[#D61F26] bg-red-50 text-[#D61F26] dark:bg-red-950/30'
                      : 'border-slate-300 dark:border-slate-700'
                  }`}
                >
                  Archived
                </button>
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-2 rounded-xl border border-slate-200 bg-white p-3 dark:border-slate-800 dark:bg-[#0B1D39]">
              <label className="mr-auto flex items-center gap-2 px-1 text-xs font-semibold">
                <input
                  type="checkbox"
                  checked={allVisibleNotificationsSelected}
                  disabled={!visibleNotifications.length || notificationBusy}
                  onChange={(event) => setSelectedNotificationIds(
                    event.target.checked ? visibleNotifications.map((notification) => notification.id) : []
                  )}
                  className="h-4 w-4 accent-[#D61F26]"
                />
                Select all
              </label>
              <span className="px-1 text-xs text-slate-500 dark:text-slate-400">
                {selectedNotificationIds.length} selected
              </span>
              {notificationView === 'active' ? (
                <button
                  type="button"
                  disabled={!selectedNotificationIds.length || notificationBusy}
                  onClick={() => void manageSelectedNotifications('archive')}
                  className="rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-semibold disabled:cursor-not-allowed disabled:opacity-50 dark:border-slate-700"
                >
                  Archive selected
                </button>
              ) : (
                <button
                  type="button"
                  disabled={!selectedNotificationIds.length || notificationBusy}
                  onClick={() => void manageSelectedNotifications('restore')}
                  className="rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-semibold disabled:cursor-not-allowed disabled:opacity-50 dark:border-slate-700"
                >
                  Move to active
                </button>
              )}
              <button
                type="button"
                disabled={!selectedNotificationIds.length || notificationBusy}
                onClick={() => void manageSelectedNotifications('clear')}
                className="rounded-lg border border-red-300 px-3 py-1.5 text-xs font-semibold text-red-700 disabled:cursor-not-allowed disabled:opacity-50 dark:border-red-900 dark:text-red-300"
              >
                Clear selected
              </button>
              {notificationView === 'active' && (
                <button
                  type="button"
                  disabled={!data.notifications.some((notification) => !notification.isRead) || notificationBusy}
                  onClick={async () => {
                    try {
                      await api.markNotificationsRead();
                      await loadWorkspace();
                      showToast('All notifications marked as read.');
                    } catch (error) {
                      notifyUser((error as Error).message, 'error');
                    }
                  }}
                  className="rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-semibold disabled:cursor-not-allowed disabled:opacity-50 dark:border-slate-700"
                >
                  Mark All Read
                </button>
              )}
            </div>
            <div className="space-y-2.5">
              {visibleNotifications.map((n) => (
                <div
                  key={n.id}
                  className={`flex items-start gap-3 rounded-xl border p-4 text-sm ${
                    n.isRead
                      ? 'border-slate-200 bg-white dark:border-slate-800 dark:bg-[#0B1D39]'
                      : 'border-[#D61F26]/50 bg-red-50/50 dark:bg-red-950/20'
                  }`}
                >
                  <input
                    type="checkbox"
                    aria-label={`Select notification: ${n.title}`}
                    checked={selectedNotificationIds.includes(n.id)}
                    disabled={notificationBusy}
                    onChange={(event) => setSelectedNotificationIds((selected) => event.target.checked
                      ? [...selected, n.id]
                      : selected.filter((id) => id !== n.id))}
                    className="mt-0.5 h-4 w-4 shrink-0 accent-[#D61F26]"
                  />
                  <div className="min-w-0">
                    <div className="font-bold text-[#081E3E] dark:text-white">{n.title}</div>
                    <p className="mt-1 text-xs text-slate-600 dark:text-slate-300">{n.body}</p>
                  </div>
                </div>
              ))}
              {!visibleNotifications.length && (
                <div className="rounded-xl border border-dashed border-slate-300 p-8 text-center text-sm text-slate-500 dark:border-slate-700 dark:text-slate-400">
                  {notificationBusy ? 'Loading notifications...' : `No ${notificationView} notifications.`}
                </div>
              )}
            </div>
          </div>
        )}

        {/* AUDIT LOG */}
        {tab === 'audit' && (
          <div className="space-y-4">
            <h1 className="text-2xl font-bold text-[#081E3E] dark:text-white">Audit Trail</h1>
            <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-[#0B1D39]">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-slate-200 text-slate-500 dark:border-slate-700">
                  <tr>
                    <th className="py-2 pr-3">Timestamp</th>
                    <th className="py-2 pr-3">Actor</th>
                    <th className="py-2 pr-3">Action</th>
                    <th className="py-2">Summary</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {data.auditLogs.map((a) => (
                    <tr key={a.id}>
                      <td className="font-mono-num py-2.5 pr-3 text-slate-500">
                        {a.createdAt.slice(0, 19).replace('T', ' ')}
                      </td>
                      <td className="py-2.5 pr-3 font-semibold">
                        {a.actorName} ({a.actorRole})
                      </td>
                      <td className="font-mono-num py-2.5 pr-3 text-[#D61F26]">{a.actionType}</td>
                      <td className="py-2.5">{a.summary}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {tab === 'website' && (
          <WebsiteEditorView onSaved={onHomepageChange} />
        )}

        {tab === 'communications' && hasPermission(user, 'manage_communications') && (
          <WorkspaceCommunications staff={data.staff} />
        )}

        {tab === 'profile' && (
          <WorkspaceStaffProfile
            user={data.user}
            onSaved={(updatedUser) => setData((current) => current ? {
              ...current,
              user: { ...current.user, ...updatedUser },
              staff: current.staff.map((member) => member.id === updatedUser.id
                ? { ...member, ...updatedUser }
                : member),
            } : current)}
          />
        )}

        {tab === 'settings' && canManagePlatformSettings && (
          <WorkspaceSettings
            catalog={data.catalog}
            settings={data.settings}
            onSaved={(settings) => {
              setData((current) => current ? { ...current, settings } : current);
              onSettingsChange?.(settings);
            }}
            onOpenDocument={onOpenDocument}
            onOpenStore={() => selectTab('catalog')}
          />
        )}
      </main>

      <button
        type="button"
        onClick={() => setMobileNavOpen(true)}
        aria-label="Open workspace navigation"
        aria-expanded={mobileNavOpen}
        aria-controls="workspace-mobile-navigation"
        className="fixed bottom-5 right-5 z-40 inline-flex h-14 w-14 items-center justify-center rounded-full bg-[#D61F26] text-white shadow-xl ring-2 ring-white/70 transition-transform hover:scale-105 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#081E3E] lg:hidden"
      >
        <Menu className="h-6 w-6" />
      </button>

      {/* Manual Enquiry Modal */}
      {enqModal && (
        <div role="dialog" aria-modal="true" aria-label="Log Offline or WhatsApp Enquiry" className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4">
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              await api.createStaffEnquiry({
                customerName: enqName,
                phone: enqPhone,
                email: enqEmail,
                location: enqLocation,
                channel: enqChannel,
                needSummary: enqNeed,
              });
              setEnqModal(false);
              setEnqName('');
              setEnqPhone('');
              setEnqLocation('');
              setEnqNeed('');
              await loadWorkspace();
              showToast('Enquiry logged into pipeline.');
            }}
            className="w-full max-w-md rounded-xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-[#0B1D39]"
          >
            <h3 className="text-lg font-bold text-[#081E3E] dark:text-white">Log Offline / WhatsApp Enquiry</h3>
            <div className="mt-4 space-y-3 text-sm">
              <input
                type="text"
                required={!editStaffId}
                placeholder="Customer / Organization Name *"
                value={enqName}
                onChange={(e) => setEnqName(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 dark:border-slate-700 dark:bg-[#061327]"
              />
              <div className="grid grid-cols-2 gap-3">
                <input
                  type="tel"
                  required
                  placeholder="Phone *"
                  value={enqPhone}
                  onChange={(e) => setEnqPhone(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 dark:border-slate-700 dark:bg-[#061327]"
                />
                <input
                  type="email"
                  placeholder="Email"
                  value={enqEmail}
                  onChange={(e) => setEnqEmail(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 dark:border-slate-700 dark:bg-[#061327]"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <input
                  type="text"
                  required
                  placeholder="Site Location *"
                  value={enqLocation}
                  onChange={(e) => setEnqLocation(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 dark:border-slate-700 dark:bg-[#061327]"
                />
                <select
                  value={enqChannel}
                  onChange={(e) => setEnqChannel(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 dark:border-slate-700 dark:bg-[#061327]"
                >
                  <option>WhatsApp · Manual Intake</option>
                  <option>Phone Call</option>
                  <option>Email (Yahoo/Corporate)</option>
                  <option>Referral / Walk-in</option>
                </select>
              </div>
              <textarea
                rows={3}
                required
                placeholder="Requirement summary..."
                value={enqNeed}
                onChange={(e) => setEnqNeed(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 dark:border-slate-700 dark:bg-[#061327]"
              />
            </div>
            <div className="mt-5 flex justify-end gap-2">
              <button type="button" onClick={() => setEnqModal(false)} className="rounded-lg border px-4 py-2 text-xs">
                Cancel
              </button>
              <button type="submit" className="rounded-lg bg-[#D61F26] px-4 py-2 text-xs font-semibold text-white">
                Save Enquiry
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Store / Catalogue Modal */}
      {catModal && (
        <div role="dialog" aria-modal="true" aria-labelledby="catalog-editor-title" className="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-black/60 p-4">
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              setCatSaveError('');
              setCatSaving(true);
              try {
                await api.upsertCatalog({
                  sku: catSku,
                  name: catName,
                  itemType: catType,
                  category: catCategory,
                  grade: catGrade,
                  unit: catUnit,
                  priceNgn: catPriceTbd ? 0 : Number(catPrice),
                  priceTbd: catPriceTbd,
                  stockQty: Number(catStock),
                  capacityKw: catCapacity ? Number(catCapacity) : null,
                  watts: catWatts ? Number(catWatts) : null,
                  description: catDescription,
                  imagePath: catImagePath.trim(),
                  imagePaths: catGalleryPaths,
                  imageDataUrls: catImageUploads.map((image) => image.dataUrl),
                });
                setCatModal(false);
                await loadWorkspace();
                showToast(`Store item ${catSku} updated & synced to Load Estimator.`);
              } catch (error) {
                const message = error instanceof Error ? error.message : 'Could not save this Store item. Please try again.';
                setCatSaveError(message);
                notifyUser(message, 'error');
              } finally {
                setCatSaving(false);
              }
            }}
            className="max-h-[calc(100vh-2rem)] w-full max-w-3xl overflow-y-auto rounded-xl border border-slate-200 bg-white p-5 shadow-2xl sm:p-7 dark:border-slate-800 dark:bg-[#0B1D39]"
          >
            <div className="flex items-start justify-between gap-4">
              <div>
                <h3 id="catalog-editor-title" className="text-xl font-bold text-[#081E3E] dark:text-white">
                  {catSku ? 'Edit Store Item' : 'Add Store Item'}
                </h3>
                <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                  Update the customer-facing description, price, specifications, and product gallery.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setCatModal(false)}
                aria-label="Close Store item editor"
                className="rounded-lg border border-slate-300 p-2 text-slate-500 hover:text-[#D61F26] dark:border-slate-700"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="mt-4 space-y-3 text-sm">
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                <input
                  type="text"
                  required
                  placeholder="SKU (e.g. SPD-DC)"
                  aria-label="Store item SKU"
                  value={catSku}
                  onChange={(e) => setCatSku(e.target.value)}
                  className="font-mono-num rounded-lg border border-slate-300 px-3 py-2 dark:border-slate-700 dark:bg-[#061327]"
                />
                <select
                  aria-label="Item type"
                  value={catType}
                  onChange={(e) => setCatType(e.target.value as CatalogItemType)}
                  className="rounded-lg border border-slate-300 px-3 py-2 dark:border-slate-700 dark:bg-[#061327]"
                >
                  <option value="equipment">Solar Equipment</option>
                  <option value="appliance">Appliance</option>
                  <option value="service">Service</option>
                </select>
                <input
                  type="text"
                  required
                  placeholder="Category"
                  aria-label="Category"
                  value={catCategory}
                  onChange={(e) => setCatCategory(e.target.value)}
                  className="rounded-lg border border-slate-300 px-3 py-2 dark:border-slate-700 dark:bg-[#061327]"
                />
                <input
                  type="text"
                  required
                  maxLength={60}
                  placeholder="Grade"
                  aria-label="Product grade"
                  value={catGrade}
                  onChange={(e) => setCatGrade(e.target.value)}
                  className="rounded-lg border border-slate-300 px-3 py-2 dark:border-slate-700 dark:bg-[#061327]"
                />
              </div>
              <input
                type="text"
                required
                placeholder="Item Name *"
                aria-label="Item name"
                value={catName}
                onChange={(e) => setCatName(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 dark:border-slate-700 dark:bg-[#061327]"
              />
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-300">
                Product description
              <textarea
                rows={4}
                maxLength={4000}
                aria-label="Product description shown in the public Store"
                placeholder="Describe the product specifications, included features, and practical details shown in the public Store."
                value={catDescription}
                onChange={(e) => setCatDescription(e.target.value)}
                className="mt-1.5 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm dark:border-slate-700 dark:bg-[#061327]"
              />
              </label>
              <div className="grid grid-cols-4 gap-2">
                <label className="block text-xs">
                  <span className="text-slate-500">Price (₦) *</span>
                  <input
                    type="number"
                    min="0"
                    step="1"
                    required={!catPriceTbd}
                    disabled={catPriceTbd}
                    value={catPriceTbd ? '' : catPrice}
                    onChange={(e) => setCatPrice(e.target.value)}
                    aria-label="Price in Nigerian naira"
                    className="font-mono-num mt-1 w-full rounded-lg border border-slate-300 px-2.5 py-2 dark:border-slate-700 dark:bg-[#061327]"
                  />
                  <span className="mt-2 flex items-center gap-1.5">
                    <input
                      type="checkbox"
                      checked={catPriceTbd}
                      onChange={(e) => setCatPriceTbd(e.target.checked)}
                      aria-label="Price to be determined"
                    />
                    Price to be determined
                  </span>
                </label>
                <label className="block text-xs">
                  <span className="text-slate-500">Unit</span>
                  <input
                    type="text"
                    required
                    value={catUnit}
                    onChange={(e) => setCatUnit(e.target.value)}
                    aria-label="Price unit"
                    className="mt-1 w-full rounded-lg border border-slate-300 px-2.5 py-2 dark:border-slate-700 dark:bg-[#061327]"
                  />
                </label>
                <label className="block text-xs">
                  <span className="text-slate-500">Stock</span>
                  <input
                    type="number"
                    min="0"
                    step="1"
                    required
                    value={catStock}
                    onChange={(e) => setCatStock(e.target.value)}
                    aria-label="Stock quantity"
                    className="font-mono-num mt-1 w-full rounded-lg border border-slate-300 px-2.5 py-2 dark:border-slate-700 dark:bg-[#061327]"
                  />
                </label>
                {catType === 'appliance' || catCategory === 'Solar Panels' ? (
                  <label className="block text-xs">
                    <span className="text-slate-500">Watts</span>
                    <input
                      type="number"
                      value={catWatts}
                      onChange={(e) => setCatWatts(e.target.value)}
                      placeholder="150"
                      className="font-mono-num mt-1 w-full rounded-lg border border-slate-300 px-2.5 py-2 dark:border-slate-700 dark:bg-[#061327]"
                    />
                  </label>
                ) : (
                  <label className="block text-xs">
                    <span className="text-slate-500">{catCategory === 'Battery Storage' ? 'kWh capacity' : 'kW capacity'}</span>
                    <input
                      type="number"
                      step="0.5"
                      value={catCapacity}
                      onChange={(e) => setCatCapacity(e.target.value)}
                      className="font-mono-num mt-1 w-full rounded-lg border border-slate-300 px-2.5 py-2 dark:border-slate-700 dark:bg-[#061327]"
                    />
                  </label>
                )}
              </div>

              <section className="rounded-xl border border-slate-200 bg-slate-50 p-4 dark:border-slate-700 dark:bg-[#061327]">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <h4 className="text-sm font-semibold text-[#081E3E] dark:text-white">Product image gallery</h4>
                    <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                      Upload up to {MAX_CATALOG_IMAGES} images. Files are resized and saved as JPEG; the first image is the Store cover.
                    </p>
                  </div>
                  <span className="rounded-full bg-white px-2.5 py-1 text-xs font-semibold text-slate-600 dark:bg-[#0B1D39] dark:text-slate-300">
                    {catSavedImagePaths.length + catImageUploads.length}/{MAX_CATALOG_IMAGES} images
                  </span>
                </div>

                <label htmlFor="catalog-photo-upload" className="mt-4 block text-xs font-medium text-slate-600 dark:text-slate-300">
                  Upload JPEG, PNG, or WebP images
                </label>
                <input
                  ref={catImageInputRef}
                  id="catalog-photo-upload"
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  multiple
                  disabled={catSavedImagePaths.length + catImageUploads.length >= MAX_CATALOG_IMAGES}
                  onChange={async (e) => {
                    const input = e.currentTarget;
                    const files = Array.from(input.files ?? []);
                    input.value = '';
                    setCatImageError('');
                    if (files.length === 0) return;
                    const remainingSlots = MAX_CATALOG_IMAGES - catSavedImagePaths.length - catImageUploads.length;
                    if (files.length > remainingSlots) {
                      setCatImageError(`This gallery can contain up to ${MAX_CATALOG_IMAGES} images. Remove an image or choose fewer files.`);
                      return;
                    }
                    try {
                      let totalBytes = catImageUploads.reduce((total, image) => total + image.size, 0);
                      const additions: CatalogImageUploadDraft[] = [];
                      for (const [index, file] of files.entries()) {
                        const compressed = await compressImageFile(file);
                        totalBytes += compressed.blob.size;
                        if (totalBytes > MAX_CATALOG_UPLOAD_BYTES) {
                          throw new Error('Pending image uploads must total 5 MB or less. Remove an upload or choose smaller images.');
                        }
                        additions.push({
                          id: `${Date.now()}-${index}-${file.name}`,
                          name: file.name,
                          dataUrl: await imageBlobToDataUrl(compressed.blob),
                          size: compressed.blob.size,
                        });
                      }
                      setCatImageUploads((current) => [...current, ...additions]);
                    } catch (error) {
                      setCatImageError(error instanceof Error ? error.message : 'Could not prepare the selected images.');
                    }
                  }}
                  className="mt-1.5 block w-full rounded-lg border border-dashed border-slate-300 bg-white px-3 py-3 text-xs dark:border-slate-700 dark:bg-[#0B1D39] disabled:cursor-not-allowed disabled:opacity-50"
                />

                <label className="mt-3 block text-xs font-medium text-slate-600 dark:text-slate-300">
                  Cover image path
                  <input
                    type="text"
                    value={catImagePath}
                    onChange={(e) => setCatImagePath(e.target.value)}
                    maxLength={255}
                    placeholder="Upload a cover image or enter an image URL/path"
                    className="font-mono-num mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs dark:border-slate-700 dark:bg-[#0B1D39]"
                  />
                </label>

                <div className="mt-3 flex gap-2">
                  <input
                    type="text"
                    aria-label="Additional image URL"
                    value={catGalleryPathInput}
                    onChange={(e) => setCatGalleryPathInput(e.target.value)}
                    maxLength={255}
                    placeholder="Add another image URL (optional)"
                    className="min-w-0 flex-1 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs dark:border-slate-700 dark:bg-[#0B1D39]"
                  />
                  <button
                    type="button"
                    onClick={() => {
                      const path = catGalleryPathInput.trim();
                      if (!path) {
                        setCatImageError('Enter an image URL before adding it to the gallery.');
                        return;
                      }
                      if (catSavedImagePaths.length + catImageUploads.length >= MAX_CATALOG_IMAGES) {
                        setCatImageError(`This gallery can contain up to ${MAX_CATALOG_IMAGES} images.`);
                        return;
                      }
                      if (catSavedImagePaths.includes(path)) {
                        setCatImageError('That image is already in this gallery.');
                        return;
                      }
                      setCatGalleryPaths((current) => [...current, path]);
                      setCatGalleryPathInput('');
                      setCatImageError('');
                    }}
                    className="shrink-0 rounded-lg border border-slate-300 px-3 py-2 text-xs font-semibold hover:border-[#D61F26] dark:border-slate-700"
                  >
                    Add URL
                  </button>
                </div>

                {catImageError && (
                  <p role="alert" className="mt-2 text-xs font-medium text-red-600 dark:text-red-400">
                    {catImageError}
                  </p>
                )}

                <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
                  {catSavedImagePaths.map((imagePath, index) => (
                    <div key={`saved-${index}-${imagePath}`} className="overflow-hidden rounded-lg border border-slate-200 bg-white dark:border-slate-700 dark:bg-[#0B1D39]">
                      <div className="relative aspect-[4/3] bg-white">
                        <img src={imagePath} alt={`Store gallery image ${index + 1}`} className="h-full w-full object-contain" />
                        {index === 0 && (
                          <span className="absolute left-2 top-2 rounded bg-[#081E3E]/90 px-2 py-1 text-[10px] font-semibold text-white">
                            Cover
                          </span>
                        )}
                      </div>
                      <div className="flex items-center justify-between gap-2 p-2">
                        <span className="min-w-0 truncate text-[10px] text-slate-500" title={imagePath}>
                          {imagePath}
                        </span>
                        <button
                          type="button"
                          aria-label={`Remove gallery image ${index + 1}`}
                          onClick={() => removeSavedCatalogImage(index)}
                          className="shrink-0 rounded border border-slate-200 px-2 py-1 text-[10px] font-semibold text-red-600 hover:bg-red-50 dark:border-slate-700 dark:text-red-400 dark:hover:bg-red-950/30"
                        >
                          Remove
                        </button>
                      </div>
                    </div>
                  ))}
                  {catImageUploads.map((image, index) => (
                    <div key={image.id} className="overflow-hidden rounded-lg border border-slate-200 bg-white dark:border-slate-700 dark:bg-[#0B1D39]">
                      <div className="relative aspect-[4/3] bg-white">
                        <img src={image.dataUrl} alt={`New upload ${image.name}`} className="h-full w-full object-contain" />
                        {catSavedImagePaths.length === 0 && index === 0 && (
                          <span className="absolute left-2 top-2 rounded bg-[#081E3E]/90 px-2 py-1 text-[10px] font-semibold text-white">
                            Cover after save
                          </span>
                        )}
                      </div>
                      <div className="flex items-center justify-between gap-2 p-2">
                        <span className="min-w-0 truncate text-[10px] text-slate-500" title={image.name}>
                          {image.name}
                        </span>
                        <button
                          type="button"
                          aria-label={`Remove uploaded image ${image.name}`}
                          onClick={() => setCatImageUploads((current) => current.filter((upload) => upload.id !== image.id))}
                          className="shrink-0 rounded border border-slate-200 px-2 py-1 text-[10px] font-semibold text-red-600 hover:bg-red-50 dark:border-slate-700 dark:text-red-400 dark:hover:bg-red-950/30"
                        >
                          Remove
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
                {catSavedImagePaths.length + catImageUploads.length === 0 && (
                  <p className="mt-3 rounded-lg border border-dashed border-slate-300 p-4 text-center text-xs text-slate-500 dark:border-slate-700">
                    No gallery images selected. Add a path or upload images; a default placeholder is used if none are provided.
                  </p>
                )}
              </section>
            </div>
            {catSaveError && (
              <p role="alert" className="mt-4 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs font-medium text-red-700 dark:border-red-900 dark:bg-red-950/30 dark:text-red-300">
                {catSaveError}
              </p>
            )}
            <div className="mt-5 flex justify-end gap-2">
              <button type="button" disabled={catSaving} onClick={() => setCatModal(false)} className="rounded-lg border px-4 py-2 text-xs disabled:opacity-50">
                Cancel
              </button>
              <button type="submit" disabled={catSaving} className="rounded-lg bg-[#D61F26] px-4 py-2 text-xs font-semibold text-white disabled:cursor-wait disabled:opacity-60">
                {catSaving ? 'Saving…' : 'Save & Sync Store'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Quotation Builder Modal */}
      {quoteModal && (
        <div role="dialog" aria-modal="true" aria-label="Quotation Builder" className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-black/60 p-3 sm:items-center sm:p-4">
          <div className="max-h-[calc(100dvh-1.5rem)] w-full max-w-3xl overflow-y-auto rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-[#0B1D39] sm:max-h-[calc(100dvh-2rem)] sm:p-6">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h3 className="text-lg font-bold text-[#081E3E] dark:text-white">
                {editQuoteId ? 'Revise Quotation' : 'New Itemised Quotation'} · {quoteCustomer}
              </h3>
              <button
                type="button"
                onClick={() => {
                  setQuoteItems((prev) => syncLineItemsWithCatalog(prev, data.catalog));
                  showToast('Synced quote line items with latest Store prices.');
                }}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-semibold text-[#081E3E] hover:border-[#D61F26] dark:border-slate-600 dark:text-white"
              >
                <RefreshCw className="h-3.5 w-3.5" />
                Sync Store Prices
              </button>
            </div>

            <div className="mt-4 space-y-4 text-sm">
              {quoteStandalone && (
                <details className="rounded-lg border border-amber-200 bg-amber-50/60 dark:border-amber-900 dark:bg-amber-950/20">
                  <summary className="cursor-pointer select-none px-3 py-2.5 text-xs font-semibold text-amber-950 dark:text-amber-100">
                    Customer information
                  </summary>
                  <div className="grid gap-3 border-t border-amber-200 p-3 sm:grid-cols-2 dark:border-amber-900">
                  <label className="block text-xs">
                    <span>Customer Name (optional)</span>
                    <input
                      maxLength={150}
                      value={quoteCustomer}
                      onChange={(event) => setQuoteCustomer(event.target.value)}
                      className="mt-1 w-full rounded-lg border border-slate-300 px-2.5 py-2 dark:border-slate-700 dark:bg-[#061327]"
                    />
                  </label>
                  <label className="block text-xs">
                    <span>Customer Email (optional)</span>
                    <input
                      type="email"
                      maxLength={190}
                      value={quoteStandaloneEmail}
                      onChange={(event) => setQuoteStandaloneEmail(event.target.value)}
                      className="mt-1 w-full rounded-lg border border-slate-300 px-2.5 py-2 dark:border-slate-700 dark:bg-[#061327]"
                    />
                  </label>
                  <label className="block text-xs">
                    <span>Phone / WhatsApp (optional)</span>
                    <input
                      maxLength={40}
                      value={quoteStandalonePhone}
                      onChange={(event) => setQuoteStandalonePhone(event.target.value)}
                      className="mt-1 w-full rounded-lg border border-slate-300 px-2.5 py-2 dark:border-slate-700 dark:bg-[#061327]"
                    />
                  </label>
                  <label className="block text-xs">
                    <span>Address (optional)</span>
                    <input
                      maxLength={255}
                      value={quoteStandaloneAddress}
                      onChange={(event) => setQuoteStandaloneAddress(event.target.value)}
                      className="mt-1 w-full rounded-lg border border-slate-300 px-2.5 py-2 dark:border-slate-700 dark:bg-[#061327]"
                    />
                  </label>
                  </div>
                </details>
              )}
              <label className="block">
                <span className="text-xs font-medium">Technical Scope</span>
                <textarea
                  rows={2}
                  value={quoteScope.toUpperCase()}
                  onChange={(e) => setQuoteScope(e.target.value.toUpperCase())}
                  style={{ textTransform: 'uppercase' }}
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 dark:border-slate-700 dark:bg-[#061327]"
                />
              </label>

              <div className="max-h-56 space-y-2 overflow-y-auto rounded-lg border border-slate-200 p-3 dark:border-slate-700">
                {quoteItems.map((it, idx) => (
                  <div key={idx} className="grid grid-cols-12 items-center gap-2 text-xs">
                    <input
                      type="text"
                      value={it.description.toUpperCase()}
                      onChange={(e) =>
                        setQuoteItems((prev) =>
                          prev.map((x, i) => (i === idx ? { ...x, description: e.target.value.toUpperCase() } : x))
                        )
                      }
                      style={{ textTransform: 'uppercase' }}
                      placeholder="Item description"
                      className="col-span-6 rounded border border-slate-300 px-2 py-1.5 dark:border-slate-700 dark:bg-[#061327]"
                    />
                    <input
                      type="number"
                      min={1}
                      value={it.qty}
                      onChange={(e) =>
                        setQuoteItems((prev) =>
                          prev.map((x, i) => (i === idx ? { ...x, qty: Number(e.target.value) } : x))
                        )
                      }
                      className="font-mono-num col-span-2 rounded border border-slate-300 px-2 py-1.5 dark:border-slate-700 dark:bg-[#061327]"
                    />
                    <input
                      type="number"
                      min={0}
                      value={it.unitPriceNgn || ''}
                      onChange={(e) =>
                        setQuoteItems((prev) =>
                          prev.map((x, i) => (i === idx
                            ? { ...x, unitPriceNgn: Number(e.target.value), isTbd: Number(e.target.value) === 0 }
                            : x))
                        )
                      }
                      placeholder={it.isTbd ? 'TBD' : 'Unit price'}
                      className="font-mono-num col-span-3 rounded border border-slate-300 px-2 py-1.5 dark:border-slate-700 dark:bg-[#061327]"
                    />
                    <button
                      type="button"
                      onClick={() => setQuoteItems((prev) => prev.filter((_, i) => i !== idx))}
                      aria-label={`Delete ${it.description || 'line item'}`}
                      title="Delete line item"
                      className="col-span-1 inline-flex h-8 w-8 items-center justify-center rounded-lg border border-red-200 bg-red-50 text-red-600 transition hover:border-red-400 hover:bg-red-100 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-red-600 dark:border-red-900 dark:bg-red-950/30 dark:text-red-300 dark:hover:bg-red-950/60"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                ))}
                {quoteIncludeInstallation && (
                  <div className="grid grid-cols-12 items-center gap-2 rounded-lg border border-dashed border-slate-300 bg-slate-50 px-2 py-2 text-xs dark:border-slate-600 dark:bg-[#061327]">
                    <span className="col-span-6 font-semibold text-slate-700 dark:text-slate-200">
                      Installation &amp; commissioning
                    </span>
                    <span className="col-span-2 text-right text-slate-500">1</span>
                    <span className="col-span-3 text-right font-semibold text-[#081E3E] dark:text-white">
                      {quoteTotals.installation > 0 ? formatNgn(quoteTotals.installation) : 'TBD'}
                    </span>
                    <span className="col-span-1" aria-hidden="true" />
                  </div>
                )}
                <button
                  type="button"
                  onClick={() =>
                    setQuoteItems((prev) => [
                      ...prev,
                      { sku: 'CUSTOM', description: '', unit: 'unit', qty: 1, unitPriceNgn: 0 },
                    ])
                  }
                  className="inline-flex items-center gap-2 rounded-lg border border-[#D61F26]/30 bg-red-50 px-3 py-2 text-xs font-semibold text-[#B0171D] transition hover:border-[#D61F26] hover:bg-red-100 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#D61F26] dark:bg-red-950/30 dark:text-red-200 dark:hover:bg-red-950/60"
                >
                  <Plus className="h-4 w-4" />
                  Add line item
                </button>
              </div>

              <fieldset className="space-y-3 rounded-lg border border-slate-300 p-3 dark:border-slate-700">
                <legend className="px-1 text-xs font-semibold">Pricing options</legend>
                <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                <label className="block text-xs">
                  <span className="flex items-center gap-2 font-semibold">
                    <input
                      type="checkbox"
                      checked={quoteIncludeDiscount}
                      onChange={(event) => setQuoteIncludeDiscount(event.target.checked)}
                      className="h-4 w-4 accent-[#D61F26]"
                    />
                    Include discount
                  </span>
                  <input
                    type="number"
                    min={0}
                    value={quoteDiscount}
                    disabled={!quoteIncludeDiscount}
                    onChange={(event) => setQuoteDiscount(event.target.value)}
                    className="font-mono-num mt-1 w-full rounded-lg border border-slate-300 px-2.5 py-1.5 disabled:cursor-not-allowed disabled:opacity-50 dark:border-slate-700 dark:bg-[#061327]"
                  />
                </label>
                <label className="block text-xs">
                  <span className="flex items-center gap-2 font-semibold">
                    <input
                      type="checkbox"
                      checked={quoteIncludeTax}
                      onChange={(event) => setQuoteIncludeTax(event.target.checked)}
                      className="h-4 w-4 accent-[#D61F26]"
                    />
                    Include tax / VAT
                  </span>
                  <input
                    type="number"
                    min={0}
                    max={100}
                    step="0.5"
                    value={quoteTax}
                    disabled={!quoteIncludeTax}
                    onChange={(event) => setQuoteTax(event.target.value)}
                    className="font-mono-num mt-1 w-full rounded-lg border border-slate-300 px-2.5 py-1.5 disabled:cursor-not-allowed disabled:opacity-50 dark:border-slate-700 dark:bg-[#061327]"
                  />
                </label>
                <label className="block text-xs">
                  <span className="flex items-center gap-2 font-semibold">
                    <input
                      type="checkbox"
                      checked={quoteIncludeInstallation}
                      onChange={(event) => setQuoteIncludeInstallation(event.target.checked)}
                      className="h-4 w-4 accent-[#D61F26]"
                    />
                    Include 20% installation &amp; commissioning
                  </span>
                  <p className="mt-2 font-mono-num text-xs font-semibold">
                    {quoteIncludeInstallation
                      ? quoteTotals.installation > 0 ? formatNgn(quoteTotals.installation) : 'Price to be determined'
                      : 'Excluded'}
                  </p>
                </label>
                </div>
              </fieldset>
              <fieldset className="space-y-3 rounded-lg border border-slate-300 p-3 dark:border-slate-700">
                <legend className="px-1 text-xs font-semibold">Deduction</legend>
                <label className="flex items-center gap-2 text-xs font-semibold">
                  <input
                    type="checkbox"
                    checked={quoteIncludeDeduction}
                    onChange={(event) => setQuoteIncludeDeduction(event.target.checked)}
                    className="h-4 w-4 accent-[#D61F26]"
                  />
                  Include deduction
                </label>
                <div className="grid gap-3 sm:grid-cols-2">
                <label className="block text-xs">
                  <span className="font-semibold">Deduction amount</span>
                  <input
                    type="number"
                    min={0}
                    step="1"
                    value={quoteDeficit}
                    disabled={!quoteIncludeDeduction}
                    onChange={(event) => setQuoteDeficit(event.target.value)}
                    className="font-mono-num mt-1 w-full rounded-lg border border-slate-300 px-2.5 py-1.5 disabled:cursor-not-allowed disabled:opacity-50 dark:border-slate-700 dark:bg-[#061327]"
                  />
                </label>
                <label className="block text-xs">
                  <span className="font-semibold">Reason for deduction</span>
                  <textarea
                    rows={2}
                    maxLength={500}
                    value={quoteDeductionReason}
                    disabled={!quoteIncludeDeduction}
                    onChange={(event) => setQuoteDeductionReason(event.target.value)}
                    placeholder="Enter the reason for this deduction"
                    className="mt-1 w-full rounded-lg border border-slate-300 px-2.5 py-1.5 disabled:cursor-not-allowed disabled:opacity-50 dark:border-slate-700 dark:bg-[#061327]"
                  />
                </label>
                </div>
                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                  A deduction is applied only when both an amount and reason are provided.
                </p>
              </fieldset>
              <div className="text-xs">
                <span>Validity</span>
                <p className="mt-1 font-semibold text-slate-600 dark:text-slate-300">
                  7 days from creation or revision ({quoteValid})
                </p>
              </div>

              <label className="block text-xs">
                <span>Quotation Note / Custom Message</span>
                <textarea
                  rows={3}
                  maxLength={4000}
                  value={quoteNote}
                  onChange={(event) => setQuoteNote(event.target.value)}
                  placeholder="Optional message printed on the quotation and copied to its invoice."
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 dark:border-slate-700 dark:bg-[#061327]"
                />
              </label>

              <div className="space-y-2 rounded-lg border border-slate-300 bg-slate-100 p-3 text-sm dark:border-slate-700 dark:bg-[#061327]">
                <div className="flex items-center justify-between gap-3 text-xs">
                  <span>Subtotal {quoteIncludeInstallation ? '(including installation)' : ''}</span>
                  <span className="font-mono-num font-semibold">{formatNgn(quoteTotals.subtotal)}</span>
                </div>
                {quoteIncludeInstallation && (
                  <div className="flex items-center justify-between gap-3 text-xs">
                    <span>Installation &amp; commissioning (included)</span>
                    <span className="font-mono-num font-semibold">
                      {quoteTotals.installation > 0 ? formatNgn(quoteTotals.installation) : 'Price to be determined'}
                    </span>
                  </div>
                )}
                {quoteTotals.deduction > 0 && (
                  <div className="flex items-start justify-between gap-3 text-xs">
                    <span className="min-w-0">
                      Deduction
                      <span className="mt-1 block whitespace-pre-wrap text-[11px] font-normal text-slate-500 dark:text-slate-400">
                        {quoteDeductionReason.trim()}
                      </span>
                    </span>
                    <span className="shrink-0 font-mono-num font-semibold">− {formatNgn(quoteTotals.deduction)}</span>
                  </div>
                )}
                {quoteIncludeDiscount && Number(quoteDiscount) > 0 && (
                  <div className="flex items-center justify-between gap-3 text-xs">
                    <span>Discount (before tax)</span>
                    <span className="font-mono-num font-semibold">− {formatNgn(quoteTotals.discount)}</span>
                  </div>
                )}
                {quoteIncludeTax && Number(quoteTax) > 0 && (
                  <div className="flex items-center justify-between gap-3 text-xs">
                    <span>Tax / VAT ({Number(quoteTax) || 0}%)</span>
                    <span className="font-mono-num font-semibold">{formatNgn(quoteTotals.tax)}</span>
                  </div>
                )}
                {quoteDeficitInvalid && (
                  <p role="alert" className="text-xs font-semibold text-red-600">
                    Deduction cannot exceed the subtotal before discount and tax.
                  </p>
                )}
                <div className="flex items-center justify-between border-t border-slate-200 pt-2 font-bold dark:border-slate-700">
                  <span>Computed Quotation Total</span>
                  <span className="font-mono-num text-[#D61F26]">{formatNgn(quoteTotals.total)}</span>
                </div>
              </div>
            </div>

            <div className="mt-5 flex flex-wrap justify-end gap-2">
              <button type="button" onClick={() => setQuoteModal(false)} className="rounded-lg border px-4 py-2 text-xs">
                Cancel
              </button>
              <button
                type="button"
                disabled={quoteDeficitInvalid}
                onClick={async () => {
                  const res = await api.saveQuote({
                    quoteId: editQuoteId,
                    enquiryId: quoteEnqId || null,
                    standalone: quoteStandalone,
                    customerName: quoteCustomer,
                    customerEmail: quoteStandaloneEmail,
                    customerPhone: quoteStandalonePhone,
                    customerAddress: quoteStandaloneAddress,
                    scope: quoteScope.toUpperCase(),
                    terms: quoteTerms,
                    note: quoteNote,
                    discountNgn: Number(quoteDiscount) || 0,
                    includeDiscount: quoteIncludeDiscount,
                    taxPercent: Number(quoteTax) || 0,
                    includeTax: quoteIncludeTax,
                    includeInstallation: quoteIncludeInstallation,
                    deficitNgn: Number(quoteDeficit) || 0,
                    includeDeduction: quoteIncludeDeduction,
                    deductionReason: quoteDeductionReason.trim(),
                    items: quoteItems.map((item) => ({ ...item, description: item.description.toUpperCase() })),
                    submitForApproval: false,
                  });
                  setQuoteModal(false);
                  await loadWorkspace();
                  selectTab('quotes');
                  showToast(`Saved draft ${res.quoteCode}.`);
                }}
                className="rounded-lg border border-[#081E3E] px-4 py-2 text-xs font-semibold text-[#081E3E] disabled:cursor-not-allowed disabled:opacity-50 dark:border-slate-500 dark:text-white"
              >
                Save Draft
              </button>
              <button
                type="button"
                disabled={quoteDeficitInvalid || quoteSubmitting}
                onClick={async () => {
                  if (quoteSubmitting) return;
                  const pendingQuote = editQuoteId
                    ? data.quotes.find((quote) => quote.id === editQuoteId && quote.status === 'Pending MD')
                    : undefined;
                  if (pendingQuote) {
                    showToast(`${pendingQuote.quoteCode} is already sent, awaiting approval.`);
                    return;
                  }
                  setQuoteSubmitting(true);
                  try {
                    const res = await api.saveQuote({
                      quoteId: editQuoteId,
                      enquiryId: quoteEnqId || null,
                      standalone: quoteStandalone,
                      customerName: quoteCustomer,
                      customerEmail: quoteStandaloneEmail,
                      customerPhone: quoteStandalonePhone,
                      customerAddress: quoteStandaloneAddress,
                      scope: quoteScope.toUpperCase(),
                      terms: quoteTerms,
                      note: quoteNote,
                      discountNgn: Number(quoteDiscount) || 0,
                      includeDiscount: quoteIncludeDiscount,
                      taxPercent: Number(quoteTax) || 0,
                      includeTax: quoteIncludeTax,
                      includeInstallation: quoteIncludeInstallation,
                      deficitNgn: Number(quoteDeficit) || 0,
                      includeDeduction: quoteIncludeDeduction,
                      deductionReason: quoteDeductionReason.trim(),
                      items: quoteItems.map((item) => ({ ...item, description: item.description.toUpperCase() })),
                      submitForApproval: true,
                    });
                    setQuoteModal(false);
                    await loadWorkspace();
                    selectTab('quotes');
                    const director = data.staff.find((member) => member.role === 'director' && member.phone.trim());
                    const quoteDocumentUrl = new URL(window.location.href);
                    quoteDocumentUrl.hash = `workspace?tab=quotes&documentType=quote&documentId=${encodeURIComponent(res.id || editQuoteId || '')}`;
                    setQuoteWhatsAppPhone(director?.phone || '');
                    setQuoteWhatsAppMessage(
                      `HI-SOTECH quotation ${res.quoteCode} is ready for your approval.\n\nCustomer: ${quoteCustomer}\nScope: ${quoteScope}\nTotal: ${formatNgn(quoteTotals.total)}\n\nOpen: ${quoteDocumentUrl.toString()}\n\nPlease sign in to review and approve in the Staff Workspace.`
                    );
                    setQuoteWhatsAppModal(true);
                    showToast(`Submitted ${res.quoteCode} for Director approval.`);
                  } catch (error) {
                    const message = (error as Error).message;
                    if (/already been sent/i.test(message)) {
                      showToast(`${editQuoteId ? data.quotes.find((quote) => quote.id === editQuoteId)?.quoteCode || 'This quotation' : 'This quotation'} is already sent, awaiting approval.`);
                    } else {
                      setErrorMsg(message);
                      notifyUser(message, 'error');
                    }
                  } finally {
                    setQuoteSubmitting(false);
                  }
                }}
                className="rounded-lg bg-[#D61F26] px-4 py-2 text-xs font-semibold text-white disabled:cursor-not-allowed disabled:opacity-50"
              >
                {quoteSubmitting ? 'Submitting…' : 'Submit for Director Approval'}
              </button>
            </div>
          </div>
        </div>
      )}

      {quoteWhatsAppModal && (
        <div role="dialog" aria-modal="true" aria-label="Preview director WhatsApp message" className="fixed inset-0 z-[70] flex items-center justify-center bg-black/60 p-4">
          <div className="w-full max-w-lg rounded-xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-[#0B1D39]">
            <h3 className="text-lg font-bold text-[#081E3E] dark:text-white">Preview Director WhatsApp Message</h3>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
              Review the draft, then open WhatsApp and press Send. HI-SOTECH does not send automatically.
            </p>
            <label className="mt-4 block text-xs">
              <span className="font-semibold">Director phone</span>
              <input
                type="tel"
                value={quoteWhatsAppPhone}
                onChange={(event) => setQuoteWhatsAppPhone(event.target.value)}
                placeholder="0801 234 5678"
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 dark:border-slate-700 dark:bg-[#061327]"
              />
            </label>
            <label className="mt-3 block text-xs">
              <span className="font-semibold">Message</span>
              <textarea
                value={quoteWhatsAppMessage}
                onChange={(event) => setQuoteWhatsAppMessage(event.target.value)}
                rows={8}
                className="mt-1 w-full resize-y rounded-lg border border-slate-300 px-3 py-2 dark:border-slate-700 dark:bg-[#061327]"
              />
            </label>
            <div className="mt-5 flex justify-end gap-2">
              <button type="button" onClick={() => setQuoteWhatsAppModal(false)} className="rounded-lg border px-4 py-2 text-xs">
                Close
              </button>
              <button
                type="button"
                onClick={() => {
                  const link = createWhatsAppLink(quoteWhatsAppPhone, quoteWhatsAppMessage);
                  if (!link) {
                    setErrorMsg('Enter a valid director phone number before opening WhatsApp.');
                    return;
                  }
                  window.open(link, '_blank', 'noopener,noreferrer');
                }}
                className="rounded-lg bg-emerald-700 px-4 py-2 text-xs font-semibold text-white"
              >
                Open / Send in WhatsApp
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Help Desk Ticket Modal */}
      {editTicket && (
        <div role="dialog" aria-modal="true" aria-label="Manage Help Desk Ticket" className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4">
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              try {
                await api.updateTicket({
                  ticketId: editTicket.id,
                  status: tktStatus,
                  assignedTechId: tktTechId || null,
                  resolutionNote: tktResolution,
                });
                setEditTicket(null);
                await loadWorkspace();
                showToast(`Updated Help Desk ticket ${editTicket.ticketCode}.`);
              } catch (error) {
                const message = (error as Error).message;
                setErrorMsg(message);
                notifyUser(message, 'error');
              }
            }}
            className="w-full max-w-md rounded-xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-[#0B1D39]"
          >
            <h3 className="text-lg font-bold text-[#081E3E] dark:text-white">
              Manage Ticket · {editTicket.ticketCode}
            </h3>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
              {editTicket.customerName} · {editTicket.subject}
            </p>
            <div className="mt-4 space-y-3 text-sm">
              <label className="block">
                <span className="text-xs font-medium">Ticket Status</span>
                <select
                  value={tktStatus}
                  onChange={(e) => setTktStatus(e.target.value as TicketStatus)}
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 dark:border-slate-700 dark:bg-[#061327]"
                >
                  <option value="Open">Open</option>
                  <option value="Assigned">Assigned</option>
                  <option value="In Progress">In Progress</option>
                  <option value="Resolved">Resolved</option>
                </select>
              </label>
              <label className="block">
                <span className="text-xs font-medium">Assign Technician</span>
                <select
                  value={tktTechId}
                  onChange={(e) => setTktTechId(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 dark:border-slate-700 dark:bg-[#061327]"
                >
                  <option value="">Unassigned (Help Desk Queue)</option>
                  {technicians.map((tech) => (
                    <option key={tech.id} value={tech.id}>
                      {tech.name}
                    </option>
                  ))}
                </select>
              </label>
              <label className="block">
                <span className="text-xs font-medium">Help Desk / Technician Resolution Note</span>
                <textarea
                  rows={3}
                  value={tktResolution}
                  onChange={(e) => setTktResolution(e.target.value)}
                  placeholder="Visit scheduled, diagnosis summary, or customer resolution..."
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 dark:border-slate-700 dark:bg-[#061327]"
                />
              </label>
            </div>
            <div className="mt-5 flex justify-end gap-2">
              <button type="button" onClick={() => setEditTicket(null)} className="rounded-lg border px-4 py-2 text-xs">
                Cancel
              </button>
              <button type="submit" className="rounded-lg bg-[#D61F26] px-4 py-2 text-xs font-semibold text-white">
                Save Ticket Update
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Custom Role Builder Modal (Super Admin) */}
      {roleModal && (
        <div role="dialog" aria-modal="true" aria-label="Custom Staff Role Builder" className="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-black/60 p-4">
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              try {
                await api.saveRole({
                  id: editRoleId,
                  name: roleName,
                  description: roleDesc,
                  permissions: rolePerms,
                });
                setRoleModal(false);
                await loadWorkspace();
                showToast(`Saved role ${roleName}.`);
              } catch (error) {
                const message = (error as Error).message;
                setErrorMsg(message);
                notifyUser(message, 'error');
              }
            }}
            className="w-full max-w-lg rounded-xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-[#0B1D39]"
          >
            <h3 className="text-lg font-bold text-[#081E3E] dark:text-white">
              {editRoleId ? `Configure Role: ${roleName}` : 'Create Custom Staff Role'}
            </h3>
            <div className="mt-4 space-y-3 text-sm">
              <label className="block">
                <span className="text-xs font-medium">Role Display Name *</span>
                <input
                  type="text"
                  required
                  value={roleName}
                  onChange={(e) => setRoleName(e.target.value)}
                  placeholder="e.g. Sales Supervisor, Inventory Manager"
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 dark:border-slate-700 dark:bg-[#061327]"
                />
              </label>
              <label className="block">
                <span className="text-xs font-medium">Role Description</span>
                <input
                  type="text"
                  value={roleDesc}
                  onChange={(e) => setRoleDesc(e.target.value)}
                  placeholder="Summary of responsibilities..."
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 dark:border-slate-700 dark:bg-[#061327]"
                />
              </label>

              <div>
                <span className="text-xs font-semibold text-[#081E3E] dark:text-white">
                  Granular Module Permissions
                </span>
                <div className="mt-2 grid max-h-56 grid-cols-1 gap-2 overflow-y-auto rounded-lg border border-slate-200 p-3 sm:grid-cols-2 dark:border-slate-700">
                  {ALL_PERMISSIONS.map((perm) => {
                    const checked = rolePerms.includes(perm.key);
                    return (
                      <label key={perm.key} className="flex items-start gap-2 text-xs">
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={(e) => {
                            if (e.target.checked) {
                              setRolePerms((prev) => [...prev, perm.key]);
                            } else {
                              setRolePerms((prev) => prev.filter((p) => p !== perm.key));
                            }
                          }}
                        />
                        <span>
                          <strong className="block text-[#081E3E] dark:text-white">{perm.label}</strong>
                          <span className="text-[11px] text-slate-500">{perm.group}</span>
                        </span>
                      </label>
                    );
                  })}
                </div>
              </div>
            </div>
            <div className="mt-5 flex justify-end gap-2">
              <button type="button" onClick={() => setRoleModal(false)} className="rounded-lg border px-4 py-2 text-xs">
                Cancel
              </button>
              <button type="submit" className="rounded-lg bg-[#D61F26] px-4 py-2 text-xs font-semibold text-white">
                Save Role Permissions
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Staff Modal */}
      {staffModal && (
        <div role="dialog" aria-modal="true" aria-label="Staff Account Editor" className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4">
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              setErrorMsg('');
              try {
                await api.saveStaff({
                  id: editStaffId,
                  name: staffName,
                  username: staffUsername,
                  email: staffEmail,
                  phone: staffPhone,
                  role: staffRole,
                  title: staffTitle,
                  skills: staffSkills,
                  status: staffStatus,
                });
                setStaffModal(false);
                await loadWorkspace();
                showToast(`Staff record saved for ${staffName}.`);
              } catch (err) {
                setErrorMsg((err as Error).message);
                notifyUser((err as Error).message, 'error');
                setStaffModal(false);
              }
            }}
            className="w-full max-w-md rounded-xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-[#0B1D39]"
          >
            <h3 className="text-lg font-bold text-[#081E3E] dark:text-white">
              {editStaffId ? 'Edit Staff Account' : 'Add Staff Account'}
            </h3>
            <div className="mt-4 space-y-3 text-sm">
              <input
                type="text"
                required
                placeholder="Full Name"
                value={staffName}
                onChange={(e) => setStaffName(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 dark:border-slate-700 dark:bg-[#061327]"
              />
              <input
                type="email"
                required
                disabled={Boolean(editStaffId)}
                placeholder="Corporate Email"
                value={staffEmail}
                onChange={(e) => setStaffEmail(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 disabled:opacity-60 dark:border-slate-700 dark:bg-[#061327]"
              />
              <input
                type="text"
                required
                maxLength={50}
                pattern="[A-Za-z0-9._-]{3,50}"
                placeholder="Username (3–50 characters)"
                value={staffUsername}
                onChange={(e) => setStaffUsername(e.target.value)}
                autoComplete="username"
                disabled={Boolean(editStaffId && user.role !== 'superadmin')}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 dark:border-slate-700 dark:bg-[#061327]"
              />
              <input
                type="tel"
                required
                placeholder="Phone"
                value={staffPhone}
                onChange={(e) => setStaffPhone(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 dark:border-slate-700 dark:bg-[#061327]"
              />
              <div className="grid grid-cols-2 gap-3">
                <select
                  value={staffRole}
                  onChange={(e) => {
                    const selectedRole = data.roles.find((role) => role.id === e.target.value);
                    setStaffRole(e.target.value as UserRole);
                    setStaffTitle(selectedRole?.description || selectedRole?.name || '');
                  }}
                  disabled={user.role !== 'superadmin'}
                  className="rounded-lg border border-slate-300 px-3 py-2 dark:border-slate-700 dark:bg-[#061327]"
                >
                  {data.roles.map((r) => (
                    <option key={r.id} value={r.id}>
                      {r.name}
                    </option>
                  ))}
                </select>
                <select
                  value={staffStatus}
                  onChange={(e) => setStaffStatus(e.target.value as StaffStatus)}
                  className="rounded-lg border border-slate-300 px-3 py-2 dark:border-slate-700 dark:bg-[#061327]"
                >
                  <option value="Active">Active</option>
                  <option value="Inactive">Inactive</option>
                </select>
              </div>
              <input
                type="text"
                required
                placeholder="Job Title"
                value={staffTitle}
                onChange={(e) => setStaffTitle(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 dark:border-slate-700 dark:bg-[#061327]"
              />
              {!editStaffId && (
                <p className="rounded-lg bg-slate-50 p-3 text-xs text-slate-600 dark:bg-[#061327] dark:text-slate-300">
                  A one-time four-digit PIN and first-time password setup instructions will be emailed to this staff member.
                </p>
              )}
            </div>
            <div className="mt-5 flex justify-end gap-2">
              <button type="button" onClick={() => setStaffModal(false)} className="rounded-lg border px-4 py-2 text-xs">
                Cancel
              </button>
              <button type="submit" className="rounded-lg bg-[#D61F26] px-4 py-2 text-xs font-semibold text-white">
                Save Account
              </button>
            </div>
          </form>
        </div>
      )}

      {followUpEnquiry && (
        <div role="dialog" aria-modal="true" aria-label={`Follow up enquiry ${followUpEnquiry.refCode}`} className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4">
          <div className="w-full max-w-xl rounded-xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-[#0B1D39]">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h2 className="text-lg font-bold text-[#081E3E] dark:text-white">Follow up enquiry</h2>
                <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
                  {followUpEnquiry.refCode} · {followUpEnquiry.customerName} · {followUpEnquiry.phone}
                </p>
              </div>
              <button type="button" onClick={() => setFollowUpEnquiry(null)} aria-label="Close enquiry follow-up" className="rounded-lg p-2 text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800">
                <X className="h-4 w-4" />
              </button>
            </div>
            <label className="mt-4 block text-xs font-semibold text-slate-600 dark:text-slate-300">
              Customer message
              <textarea
                value={followUpMessage}
                onChange={(event) => setFollowUpMessage(event.target.value)}
                maxLength={4096}
                rows={7}
                className="mt-1 w-full rounded-lg border border-slate-300 bg-white p-3 text-sm text-slate-800 dark:border-slate-700 dark:bg-[#061327] dark:text-white"
              />
            </label>
            {errorMsg && <p role="alert" className="mt-3 rounded-lg bg-red-50 p-3 text-sm text-red-700 dark:bg-red-950/30 dark:text-red-200">{errorMsg}</p>}
            {data?.orders.some((order) => order.enquiryId === followUpEnquiry.id && order.status !== 'Completed' && order.status !== 'Cancelled') && (
              <p className="mt-3 text-xs text-amber-700 dark:text-amber-300">
                This enquiry is linked to an active Store order and must stay available until the order is completed or cancelled.
              </p>
            )}
            <div className="mt-4 flex flex-wrap justify-end gap-2">
              {followUpEnquiry.email && (
                <a
                  href={`mailto:${encodeURIComponent(followUpEnquiry.email)}?subject=${encodeURIComponent(`HI-SOTECH enquiry ${followUpEnquiry.refCode}`)}&body=${encodeURIComponent(followUpMessage)}`}
                  className="rounded-lg border border-slate-300 px-3 py-2 text-xs font-semibold dark:border-slate-700"
                >
                  Draft email
                </a>
              )}
              {createWhatsAppLink(followUpEnquiry.phone, followUpMessage) ? (
                <a
                  href={createWhatsAppLink(followUpEnquiry.phone, followUpMessage) || undefined}
                  target="_blank"
                  rel="noreferrer"
                  className="rounded-lg border border-slate-300 px-3 py-2 text-xs font-semibold dark:border-slate-700"
                >
                  Open WhatsApp
                </a>
              ) : (
                <button type="button" disabled className="rounded-lg border border-slate-200 px-3 py-2 text-xs font-semibold text-slate-400 dark:border-slate-700">
                  WhatsApp unavailable
                </button>
              )}
              <button
                type="button"
                onClick={forwardEnquiryToDirector}
                disabled={followUpBusy || !followUpMessage.trim()}
                className="rounded-lg bg-[#081E3E] px-3 py-2 text-xs font-semibold text-white hover:bg-[#D61F26] disabled:opacity-50"
              >
                {followUpBusy ? 'Working…' : 'Forward to Director'}
              </button>
              <button
                type="button"
                onClick={archiveDeskEnquiry}
                disabled={followUpBusy || Boolean(data?.orders.some((order) => order.enquiryId === followUpEnquiry.id && order.status !== 'Completed' && order.status !== 'Cancelled'))}
                className="rounded-lg border border-red-300 px-3 py-2 text-xs font-semibold text-red-700 dark:border-red-900 dark:text-red-300"
              >
                Archive enquiry
              </button>
            </div>
          </div>
        </div>
      )}

      {renewQuote && (
        <div role="dialog" aria-modal="true" aria-label="Renew expired quotation" className="fixed inset-0 z-[70] flex items-center justify-center bg-black/60 p-4">
          <div className="w-full max-w-md rounded-xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-[#0B1D39]">
            <h2 className="text-lg font-bold text-[#081E3E] dark:text-white">Renew {renewQuote.quoteCode}?</h2>
            <p className="mt-2 text-sm text-slate-600 dark:text-slate-300">
              This quotation will become active for seven more days from today. Its new validity date is calculated automatically.
            </p>
            <div className="mt-5 flex justify-end gap-2">
              <button type="button" onClick={() => setRenewQuote(null)} className="rounded-lg border px-4 py-2 text-xs font-semibold">
                Cancel
              </button>
              <button
                type="button"
                disabled={customerInfoBusy}
                onClick={async () => {
                  setCustomerInfoBusy(true);
                  setErrorMsg('');
                  try {
                    const result = await api.renewQuote(renewQuote.id);
                    await loadWorkspace();
                    showToast(`${renewQuote.quoteCode} renewed through ${result.validUntil}.`);
                    setRenewQuote(null);
                  } catch (error) {
                    setErrorMsg((error as Error).message);
                    notifyUser((error as Error).message, 'error');
                  } finally {
                    setCustomerInfoBusy(false);
                  }
                }}
                className="rounded-lg bg-[#D61F26] px-4 py-2 text-xs font-semibold text-white disabled:opacity-60"
              >
                {customerInfoBusy ? 'Renewing…' : 'Renew for 7 Days'}
              </button>
            </div>
          </div>
        </div>
      )}

      {customerInfoDocument && (
        <div role="dialog" aria-modal="true" aria-label={`Edit ${customerInfoDocument.type} customer details and note`} className="fixed inset-0 z-[70] overflow-y-auto bg-black/60 p-3 sm:p-4">
          <div className="flex min-h-full items-start justify-center">
            <form
              onSubmit={async (event) => {
                event.preventDefault();
                setCustomerInfoBusy(true);
                setErrorMsg('');
                try {
                  await api.saveDocumentDetails({
                    ...customerInfoDraft,
                    type: customerInfoDocument.type,
                    id: customerInfoDocument.id,
                  });
                  await loadWorkspace();
                  showToast(`Saved customer details and note for ${customerInfoDocument.code}.`);
                  setCustomerInfoDocument(null);
                } catch (error) {
                  setErrorMsg((error as Error).message);
                  notifyUser((error as Error).message, 'error');
                } finally {
                  setCustomerInfoBusy(false);
                }
              }}
              className="my-auto w-full max-w-xl rounded-xl border border-slate-200 bg-white p-4 sm:p-6 dark:border-slate-800 dark:bg-[#0B1D39]"
            >
            <h2 className="text-lg font-bold text-[#081E3E] dark:text-white">
              {customerInfoDocument.type === 'quote' ? 'Quotation' : 'Invoice'} · {customerInfoDocument.code}
            </h2>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
              Update optional customer information and the custom note shown on this document.
            </p>
            <div className="mt-4 grid gap-3 sm:grid-cols-2">
              <label className="text-xs">
                Customer name
                <input maxLength={150} value={customerInfoDraft.customerName} onChange={(event) => setCustomerInfoDraft((current) => ({ ...current, customerName: event.target.value }))} className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 dark:border-slate-700 dark:bg-[#061327]" />
              </label>
              <label className="text-xs">
                Email
                <input type="email" maxLength={190} value={customerInfoDraft.customerEmail} onChange={(event) => setCustomerInfoDraft((current) => ({ ...current, customerEmail: event.target.value }))} className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 dark:border-slate-700 dark:bg-[#061327]" />
              </label>
              <label className="text-xs">
                Phone / WhatsApp
                <input maxLength={40} value={customerInfoDraft.customerPhone} onChange={(event) => setCustomerInfoDraft((current) => ({ ...current, customerPhone: event.target.value }))} className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 dark:border-slate-700 dark:bg-[#061327]" />
              </label>
              <label className="text-xs">
                Address
                <input maxLength={255} value={customerInfoDraft.customerAddress} onChange={(event) => setCustomerInfoDraft((current) => ({ ...current, customerAddress: event.target.value }))} className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 dark:border-slate-700 dark:bg-[#061327]" />
              </label>
              <label className="text-xs sm:col-span-2">
                Document note / custom message
                <textarea rows={4} maxLength={4000} value={customerInfoDraft.note} onChange={(event) => setCustomerInfoDraft((current) => ({ ...current, note: event.target.value }))} placeholder="Optional message printed on this quotation or invoice." className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 dark:border-slate-700 dark:bg-[#061327]" />
              </label>
            </div>
            <div className="mt-5 flex justify-end gap-2">
              <button type="button" disabled={customerInfoBusy} onClick={() => setCustomerInfoDocument(null)} className="rounded-lg border px-4 py-2 text-xs font-semibold disabled:opacity-60">
                Cancel
              </button>
              <button type="submit" disabled={customerInfoBusy} className="rounded-lg bg-[#D61F26] px-4 py-2 text-xs font-semibold text-white disabled:opacity-60">
                {customerInfoBusy ? 'Saving…' : 'Save Details & Note'}
              </button>
            </div>
            </form>
          </div>
        </div>
      )}

      {newQuotePickerOpen && (
        <div role="dialog" aria-modal="true" aria-label="Choose an enquiry for a new quotation" className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4">
          <div className="w-full max-w-xl rounded-xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-[#0B1D39]">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h2 className="text-lg font-bold text-[#081E3E] dark:text-white">New Quotation</h2>
                <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">Choose an enquiry to populate the customer and system estimate.</p>
              </div>
              <button type="button" onClick={() => setNewQuotePickerOpen(false)} aria-label="Close enquiry selector" className="rounded-lg p-2 text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800">
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="mt-4 max-h-[60vh] space-y-2 overflow-y-auto">
              {enquiriesAvailableForQuote.length === 0 ? (
                <p className="rounded-lg bg-slate-50 p-4 text-sm text-slate-600 dark:bg-[#061327] dark:text-slate-300">
                  Only load-estimator enquiries can be quoted here. Store orders have their own quote action; revise an existing quotation from the Quotes workspace.
                </p>
              ) : enquiriesAvailableForQuote.map((enquiry) => (
                <button
                  key={enquiry.id}
                  type="button"
                  onClick={() => {
                    setNewQuotePickerOpen(false);
                    openQuoteBuilder(enquiry);
                  }}
                  className="w-full rounded-lg border border-slate-200 p-3 text-left hover:border-[#D61F26] dark:border-slate-700"
                >
                  <span className="font-mono-num text-xs font-bold text-[#D61F26]">{enquiry.refCode}</span>
                  <span className="ml-2 text-xs text-slate-500">{enquiry.status}</span>
                  <span className="mt-1 block font-semibold text-[#081E3E] dark:text-white">{enquiry.customerName}</span>
                  <span className="mt-1 block text-xs text-slate-500 dark:text-slate-400">{enquiry.location}</span>
                </button>
              ))}
            </div>
          </div>
        </div>
      )}

      {invoicePickerOpen && (
        <div role="dialog" aria-modal="true" aria-label="Choose an approved quotation for a new invoice" className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4">
          <div className="w-full max-w-xl rounded-xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-[#0B1D39]">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h2 className="text-lg font-bold text-[#081E3E] dark:text-white">New Invoice</h2>
                <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">Invoices are issued from approved quotations.</p>
              </div>
              <button type="button" onClick={() => setInvoicePickerOpen(false)} aria-label="Close invoice selector" className="rounded-lg p-2 text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800">
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="mt-4 max-h-[60vh] space-y-2 overflow-y-auto">
              {approvedQuotesAvailableForInvoice.length === 0 ? (
                <p className="rounded-lg bg-slate-50 p-4 text-sm text-slate-600 dark:bg-[#061327] dark:text-slate-300">
                  No approved quotations are available. Approve a quotation before creating its invoice.
                </p>
              ) : approvedQuotesAvailableForInvoice.map((quote) => (
                <div key={quote.id} className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-slate-200 p-3 dark:border-slate-700">
                  <div>
                    <span className="font-mono-num text-xs font-bold text-[#D61F26]">{quote.quoteCode}</span>
                    <span className="ml-2 text-xs text-slate-500">R{quote.revisionNo}</span>
                    <span className="mt-1 block font-semibold text-[#081E3E] dark:text-white">{quote.customerName}</span>
                    <span className="mt-1 block text-xs text-slate-500 dark:text-slate-400">{quote.scope}</span>
                  </div>
                  <button
                    type="button"
                    disabled={invoiceCreatingId === quote.id}
                    onClick={() => void issueInvoiceFromQuote(quote)}
                    className="rounded-lg bg-[#D61F26] px-3 py-2 text-xs font-semibold text-white hover:bg-[#B0171D] disabled:opacity-60"
                  >
                    {invoiceCreatingId === quote.id ? 'Issuing…' : 'Create Invoice'}
                  </button>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

'use client';

import React, { createContext, useContext, useState, useEffect, useRef, ReactNode, useMemo } from 'react';
import {
  Project,
  Vendor,
  VendorTransaction,
  VendorBillPayment,
  BillPaymentEntry,
  ClientPayment,
  ProjectExpense,
  InternalTransaction,
  DailyWageEntry,
  AppUser,
  BillingPackage,
  Partner,
  PartnerTransaction,
  Quotation
} from '@/types';
import { getWageAmounts, getExpenseAmounts, roundMoney } from '@/lib/utils';
import { initFirebase, getActiveFirebaseConfig, createFirebaseAuthUser } from '@/lib/firebase';
import {
  signInWithEmailAndPassword,
  createUserWithEmailAndPassword,
  signOut as fbSignOut,
  onAuthStateChanged,
  User as FirebaseUser,
  getAuth
} from 'firebase/auth';
import {
  collection,
  doc,
  setDoc,
  deleteDoc,
  onSnapshot,
  query,
  orderBy,
  limit,
  startAfter,
  where,
  getDocs,
  getCountFromServer,
  QueryConstraint,
  Firestore
} from 'firebase/firestore';

export type PaginatedCollectionName =
  | 'projects'
  | 'vendors'
  | 'vendor_transactions'
  | 'client_payments'
  | 'project_expenses'
  | 'internal_transactions'
  | 'daily_wages'
  | 'app_users'
  | 'packages'
  | 'partners'
  | 'partner_transactions'
  | 'quotations';

export interface PaginatedPageResult<T> {
  items: T[];
  totalCount: number;
  lastDoc: any | null;
  hasNextPage: boolean;
}

interface DataContextType {
  // Current user & auth state
  currentUser: { email: string; uid: string; displayName?: string } | null;
  currentUserRole: 'Owner' | 'Incharge';
  authLoading: boolean;
  dataLoading: boolean;
  login: (email: string, pass: string) => Promise<{ success: boolean; error?: string }>;
  register: (email: string, pass: string) => Promise<{ success: boolean; error?: string }>;
  logout: () => Promise<void>;

  // Firebase configuration status
  isFirebaseActive: boolean;
  firebaseError: string | null;
  refreshFirebase: () => void;

  // Data collections (projects filtered by Incharge assignment or all for Owner)
  projects: Project[];
  allProjects: Project[];
  vendors: Vendor[];
  vendorTransactions: VendorTransaction[];
  clientPayments: ClientPayment[];
  projectExpenses: ProjectExpense[];
  internalTransactions: InternalTransaction[];
  dailyWages: DailyWageEntry[];
  appUsers: AppUser[];
  packages: BillingPackage[];
  partners: Partner[];
  partnerTransactions: PartnerTransaction[];
  quotations: Quotation[];

  // Mutations
  addProject: (p: Omit<Project, 'id' | 'createdAt'>) => Promise<string>;
  updateProject: (id: string, p: Partial<Project>) => Promise<void>;
  deleteProject: (id: string) => Promise<void>;

  addVendor: (v: Omit<Vendor, 'id' | 'createdAt'>) => Promise<string>;
  updateVendor: (id: string, v: Partial<Vendor>) => Promise<void>;
  deleteVendor: (id: string) => Promise<void>;

  addVendorTransaction: (tx: Omit<VendorTransaction, 'id' | 'createdAt' | 'pendingAmount' | 'paymentStatus'> & { paidAmount?: number }) => Promise<string>;
  updateVendorTransaction: (
    id: string,
    updates: Omit<VendorTransaction, 'id' | 'createdAt' | 'pendingAmount' | 'paymentStatus'> & { paidAmount?: number }
  ) => Promise<void>;
  updateVendorTransactionPayment: (
    id: string,
    additionalPaid: number,
    options?: {
      date?: string;
      paymentMode?: 'Cash' | 'UPI' | 'Bank Transfer' | 'Cheque';
      notes?: string;
    }
  ) => Promise<void>;
  deleteVendorTransactionPayment: (txId: string, paymentId: string) => Promise<void>;
  markVendorTransactionPaid: (id: string) => Promise<void>;
  markVendorTransactionClaimed: (id: string) => Promise<void>;
  deleteVendorTransaction: (id: string) => Promise<void>;

  addClientPayment: (pay: Omit<ClientPayment, 'id' | 'createdAt'>) => Promise<string>;
  deleteClientPayment: (id: string) => Promise<void>;

  addProjectExpense: (exp: Omit<ProjectExpense, 'id' | 'createdAt'>) => Promise<string>;
  updateProjectExpense: (id: string, updates: Omit<ProjectExpense, 'id' | 'createdAt'>) => Promise<void>;
  updateProjectExpenseStatus: (id: string, status: 'paid' | 'unpaid' | 'pending' | 'claimed' | 'completed') => Promise<void>;
  updateProjectExpensePayment: (
    id: string,
    additionalPaid: number,
    options?: {
      date?: string;
      paymentMode?: 'Cash' | 'UPI' | 'Bank Transfer' | 'Cheque';
      notes?: string;
    }
  ) => Promise<void>;
  deleteProjectExpensePayment: (expenseId: string, paymentId: string) => Promise<void>;
  markProjectExpensePaid: (id: string) => Promise<void>;
  markProjectExpenseClaimed: (id: string) => Promise<void>;
  deleteProjectExpense: (id: string) => Promise<void>;

  addInternalTransaction: (tx: Omit<InternalTransaction, 'id' | 'createdAt'>) => Promise<string>;
  deleteInternalTransaction: (id: string) => Promise<void>;

  addDailyWageEntry: (w: Omit<DailyWageEntry, 'id' | 'createdAt'>) => Promise<string>;
  updateDailyWageEntry: (id: string, updates: Omit<DailyWageEntry, 'id' | 'createdAt'>) => Promise<void>;
  updateDailyWageStatus: (id: string, status: 'paid' | 'pending' | 'claimed' | 'completed', paymentMode?: string) => Promise<void>;
  updateDailyWagePayment: (
    id: string,
    additionalPaid: number,
    options?: {
      date?: string;
      paymentMode?: 'Cash' | 'UPI' | 'Bank Transfer' | 'Cheque';
      notes?: string;
    }
  ) => Promise<void>;
  deleteDailyWagePayment: (wageId: string, paymentId: string) => Promise<void>;
  markDailyWageClaimed: (id: string) => Promise<void>;
  deleteDailyWageEntry: (id: string) => Promise<void>;

  addBillingPackage: (
    pkg: Omit<BillingPackage, 'id' | 'createdAt' | 'packageNumber' | 'status'> & {
      packageNumber?: string;
      status?: 'unpaid' | 'paid' | 'claimed';
    }
  ) => Promise<string>;
  markPackagePaid: (packageId: string, addClientIncome?: boolean) => Promise<void>;
  markPackageClaimed: (packageId: string, addClientIncome?: boolean) => Promise<void>;
  deleteBillingPackage: (id: string) => Promise<void>;

  addAppUser: (u: Omit<AppUser, 'id' | 'createdAt'>, password?: string) => Promise<string>;
  deleteAppUser: (id: string) => Promise<void>;

  addPartner: (p: Omit<Partner, 'id' | 'createdAt'>) => Promise<string>;
  updatePartner: (id: string, updates: Partial<Partner>) => Promise<void>;
  deletePartner: (id: string) => Promise<void>;
  addPartnerTransaction: (tx: Omit<PartnerTransaction, 'id' | 'createdAt'>) => Promise<string>;
  deletePartnerTransaction: (id: string) => Promise<void>;

  addQuotation: (
    q: Omit<Quotation, 'id' | 'createdAt' | 'quotationNumber'> & { quotationNumber?: string }
  ) => Promise<string>;
  updateQuotation: (id: string, updates: Partial<Quotation>) => Promise<void>;
  deleteQuotation: (id: string) => Promise<void>;

  fetchCollectionPage: <T extends { id: string }>(params: {
    collectionName: PaginatedCollectionName;
    pageSize?: number;
    cursor?: any;
    orderByField?: string;
    whereEquals?: Array<{ field: string; value: string }>;
    fallbackItems: T[];
    page: number;
  }) => Promise<PaginatedPageResult<T>>;

  clearAllData: () => void;
  exportBackupJSON: () => string;
  importBackupJSON: (jsonStr: string) => boolean;

  // Global KPIs computed
  totalClientIncome: number;
  totalVendorPaid: number;
  totalVendorBilled: number;
  totalVendorPending: number;
  totalDirectExpenses: number;
  totalPendingDirectExpenses: number;
  totalPaidWages: number;
  totalPendingWages: number;
  totalWagesBilled: number;
  totalExpenses: number;
  netCashFlow: number;
  totalInternalTransfersVolume: number;
}

const DataContext = createContext<DataContextType | undefined>(undefined);

const STORAGE_KEYS = {
  PROJECTS: 'civil_projects_clean',
  VENDORS: 'civil_vendors_clean',
  VENDOR_TX: 'civil_vendor_tx_clean',
  CLIENT_PAY: 'civil_client_pay_clean',
  PROJECT_EXP: 'civil_project_exp_clean',
  INTERNAL_TX: 'civil_internal_tx_clean',
  DAILY_WAGES: 'civil_daily_wages_clean',
  APP_USERS: 'civil_app_users_clean',
  PACKAGES: 'civil_packages_clean',
  PARTNERS: 'civil_partners_clean',
  PARTNER_TX: 'civil_partner_tx_clean',
  QUOTATIONS: 'civil_quotations_clean',
  LOCAL_USER: 'civil_local_user_clean',
};

function safeGetStorage(key: string): string | null {
  try {
    return typeof window !== 'undefined' ? localStorage.getItem(key) : null;
  } catch {
    return null;
  }
}

function safeSetStorage(key: string, value: string): void {
  try {
    if (typeof window !== 'undefined') {
      localStorage.setItem(key, value);
    }
  } catch (err) {
    console.warn(`LocalStorage write skipped for ${key}:`, err);
  }
}

function safeRemoveStorage(key: string): void {
  try {
    if (typeof window !== 'undefined') {
      localStorage.removeItem(key);
    }
  } catch {
    // Ignore storage access errors in restricted/private environments
  }
}

function genId(prefix: string): string {
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
}

/**
 * Strips all `undefined` fields recursively before sending objects to Firestore.
 * Firestore throws: "Function setDoc() called with invalid data. Unsupported field value: undefined"
 * if any property is undefined.
 */
function cleanForFirestore<T>(data: T): T {
  if (data === null || data === undefined) {
    return data;
  }
  if (Array.isArray(data)) {
    return data.map(cleanForFirestore) as unknown as T;
  }
  if (typeof data === 'object') {
    const cleaned: any = {};
    for (const [key, value] of Object.entries(data)) {
      if (value !== undefined) {
        cleaned[key] = cleanForFirestore(value);
      }
    }
    return cleaned;
  }
  return data;
}

/**
 * Safely adds or updates an item in state by its unique ID.
 * Guarantees instantaneous, 100% responsive UI (0ms latency) while preventing
 * duplicate entries when Firestore's real-time snapshot listener arrives.
 */
function upsertItem<T extends { id: string }>(list: T[], newItem: T): T[] {
  const index = list.findIndex((item) => item.id === newItem.id);
  if (index >= 0) {
    const updated = [...list];
    updated[index] = newItem;
    return updated;
  }
  return [newItem, ...list];
}

export function DataProvider({ children }: { children: ReactNode }) {
  const [currentUser, setCurrentUser] = useState<{ email: string; uid: string; displayName?: string } | null>(null);
  const [authLoading, setAuthLoading] = useState(true);
  const [dataLoading, setDataLoading] = useState(false);
  const [isFirebaseActive, setIsFirebaseActive] = useState(false);
  const [firebaseError, setFirebaseError] = useState<string | null>(null);

  // Entities state - Starts completely empty (no mock data)
  const [allProjects, setAllProjects] = useState<Project[]>([]);
  const [vendors, setVendors] = useState<Vendor[]>([]);
  const [vendorTransactions, setVendorTransactions] = useState<VendorTransaction[]>([]);
  const [clientPayments, setClientPayments] = useState<ClientPayment[]>([]);
  const [projectExpenses, setProjectExpenses] = useState<ProjectExpense[]>([]);
  const [internalTransactions, setInternalTransactions] = useState<InternalTransaction[]>([]);
  const [dailyWages, setDailyWages] = useState<DailyWageEntry[]>([]);
  const [appUsers, setAppUsers] = useState<AppUser[]>([]);
  const [packages, setPackages] = useState<BillingPackage[]>([]);
  const [partners, setPartners] = useState<Partner[]>([]);
  const [partnerTransactions, setPartnerTransactions] = useState<PartnerTransaction[]>([]);
  const [quotations, setQuotations] = useState<Quotation[]>([]);

  // Refs to hold current unsubscription handlers to prevent duplicate listeners
  const authUnsubRef = useRef<(() => void) | null>(null);
  const firestoreUnsubRef = useRef<(() => void) | null>(null);
  const syncTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const activeFirestoreUidRef = useRef<string | null>(null);
  const initialLoadedRef = useRef(false);

  // Stop real-time firestore listeners
  const stopFirestoreListeners = () => {
    if (syncTimeoutRef.current) {
      clearTimeout(syncTimeoutRef.current);
      syncTimeoutRef.current = null;
    }
    if (firestoreUnsubRef.current) {
      try {
        firestoreUnsubRef.current();
      } catch (err) {
        console.warn('Error unsubscribing firestore listeners:', err);
      }
      firestoreUnsubRef.current = null;
    }
    activeFirestoreUidRef.current = null;
  };

  // Start real-time Firestore listeners for collections
  const startFirestoreListeners = (db: Firestore, uid?: string) => {
    if (uid && activeFirestoreUidRef.current === uid && firestoreUnsubRef.current) {
      return;
    }
    stopFirestoreListeners();
    activeFirestoreUidRef.current = uid || 'active';
    setDataLoading(true);
    setFirebaseError(null);

    const syncedCollections = new Set<string>();
    const totalCollections = 12;
    const markCollectionSettled = (name: string) => {
      syncedCollections.add(name);
      if (syncedCollections.size >= totalCollections) {
        setDataLoading(false);
        initialLoadedRef.current = true;
        if (syncTimeoutRef.current) {
          clearTimeout(syncTimeoutRef.current);
          syncTimeoutRef.current = null;
        }
      }
    };

    const handleListenerError = (name: string, err: any) => {
      console.warn(`${name} snapshot listener error:`, err?.message || err);
      const code = err?.code || '';
      if (code === 'permission-denied') {
        setFirebaseError('Permission denied loading one or more collections. Please verify Firestore rules or account access.');
      } else {
        setFirebaseError((prev) => prev || `Cloud sync error (${name}): ${err?.message || 'Unable to load live data'}`);
      }
      markCollectionSettled(name);
    };

    // Safety fallback so slow/offline networks never leave the portal stuck on loading screen
    syncTimeoutRef.current = setTimeout(() => {
      setDataLoading(false);
      initialLoadedRef.current = true;
    }, 5000);

    try {
      // Projects Listener
      const unsubProjects = onSnapshot(query(collection(db, 'projects')), (snap) => {
        const map = new Map<string, Project>();
        snap.forEach((d) => map.set(d.id, { ...d.data(), id: d.id } as Project));
        const list = Array.from(map.values()).sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || ''));
        setAllProjects(list);
        markCollectionSettled('projects');
      }, (err) => handleListenerError('projects', err));

      // Vendors Listener
      const unsubVendors = onSnapshot(query(collection(db, 'vendors')), (snap) => {
        const map = new Map<string, Vendor>();
        snap.forEach((d) => map.set(d.id, { ...d.data(), id: d.id } as Vendor));
        const list = Array.from(map.values()).sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || ''));
        setVendors(list);
        markCollectionSettled('vendors');
      }, (err) => handleListenerError('vendors', err));

      // Vendor Transactions Listener
      const unsubVtx = onSnapshot(query(collection(db, 'vendor_transactions')), (snap) => {
        const map = new Map<string, VendorTransaction>();
        snap.forEach((d) => map.set(d.id, { ...d.data(), id: d.id } as VendorTransaction));
        const list = Array.from(map.values()).sort((a, b) => (b.date || b.createdAt || '').localeCompare(a.date || a.createdAt || ''));
        setVendorTransactions(list);
        markCollectionSettled('vendor_transactions');
      }, (err) => handleListenerError('vendor_transactions', err));

      // Client Payments Listener
      const unsubCp = onSnapshot(query(collection(db, 'client_payments')), (snap) => {
        const map = new Map<string, ClientPayment>();
        snap.forEach((d) => map.set(d.id, { ...d.data(), id: d.id } as ClientPayment));
        const list = Array.from(map.values()).sort((a, b) => (b.date || b.createdAt || '').localeCompare(a.date || a.createdAt || ''));
        setClientPayments(list);
        markCollectionSettled('client_payments');
      }, (err) => handleListenerError('client_payments', err));

      // Project Expenses Listener
      const unsubPe = onSnapshot(query(collection(db, 'project_expenses')), (snap) => {
        const map = new Map<string, ProjectExpense>();
        snap.forEach((d) => map.set(d.id, { ...d.data(), id: d.id } as ProjectExpense));
        const list = Array.from(map.values()).sort((a, b) => (b.date || b.createdAt || '').localeCompare(a.date || a.createdAt || ''));
        setProjectExpenses(list);
        markCollectionSettled('project_expenses');
      }, (err) => handleListenerError('project_expenses', err));

      // Internal Transactions Listener
      const unsubItx = onSnapshot(query(collection(db, 'internal_transactions')), (snap) => {
        const map = new Map<string, InternalTransaction>();
        snap.forEach((d) => map.set(d.id, { ...d.data(), id: d.id } as InternalTransaction));
        const list = Array.from(map.values()).sort((a, b) => (b.date || b.createdAt || '').localeCompare(a.date || a.createdAt || ''));
        setInternalTransactions(list);
        markCollectionSettled('internal_transactions');
      }, (err) => handleListenerError('internal_transactions', err));

      // Daily Wages Listener
      const unsubDw = onSnapshot(query(collection(db, 'daily_wages')), (snap) => {
        const map = new Map<string, DailyWageEntry>();
        snap.forEach((d) => map.set(d.id, { ...d.data(), id: d.id } as DailyWageEntry));
        const list = Array.from(map.values()).sort((a, b) => (b.date || b.createdAt || '').localeCompare(a.date || a.createdAt || ''));
        setDailyWages(list);
        markCollectionSettled('daily_wages');
      }, (err) => handleListenerError('daily_wages', err));

      // App Users Listener
      const unsubUsers = onSnapshot(query(collection(db, 'app_users')), (snap) => {
        const map = new Map<string, AppUser>();
        snap.forEach((d) => map.set(d.id, { ...d.data(), id: d.id } as AppUser));
        const list = Array.from(map.values()).sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || ''));
        setAppUsers(list);
        markCollectionSettled('app_users');
      }, (err) => handleListenerError('app_users', err));

      // Packages Listener
      const unsubPkgs = onSnapshot(query(collection(db, 'packages')), (snap) => {
        const map = new Map<string, BillingPackage>();
        snap.forEach((d) => map.set(d.id, { ...d.data(), id: d.id } as BillingPackage));
        const list = Array.from(map.values()).sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || ''));
        setPackages(list);
        markCollectionSettled('packages');
      }, (err) => handleListenerError('packages', err));

      // Partners Listener
      const unsubPartners = onSnapshot(query(collection(db, 'partners')), (snap) => {
        const map = new Map<string, Partner>();
        snap.forEach((d) => map.set(d.id, { ...d.data(), id: d.id } as Partner));
        const list = Array.from(map.values()).sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || ''));
        setPartners(list);
        markCollectionSettled('partners');
      }, (err) => handleListenerError('partners', err));

      // Partner Transactions Listener
      const unsubPartnerTxs = onSnapshot(query(collection(db, 'partner_transactions')), (snap) => {
        const map = new Map<string, PartnerTransaction>();
        snap.forEach((d) => map.set(d.id, { ...d.data(), id: d.id } as PartnerTransaction));
        const list = Array.from(map.values()).sort((a, b) => (b.date || b.createdAt || '').localeCompare(a.date || a.createdAt || ''));
        setPartnerTransactions(list);
        markCollectionSettled('partner_transactions');
      }, (err) => handleListenerError('partner_transactions', err));

      // Quotations Listener
      const unsubQuotations = onSnapshot(query(collection(db, 'quotations')), (snap) => {
        const map = new Map<string, Quotation>();
        snap.forEach((d) => map.set(d.id, { ...d.data(), id: d.id } as Quotation));
        const list = Array.from(map.values()).sort((a, b) => (b.createdAt || b.date || '').localeCompare(a.createdAt || a.date || ''));
        setQuotations(list);
        markCollectionSettled('quotations');
      }, (err) => handleListenerError('quotations', err));

      firestoreUnsubRef.current = () => {
        unsubProjects();
        unsubVendors();
        unsubVtx();
        unsubCp();
        unsubPe();
        unsubItx();
        unsubDw();
        unsubUsers();
        unsubPkgs();
        unsubPartners();
        unsubPartnerTxs();
        unsubQuotations();
      };
    } catch (err: any) {
      console.warn('Failed to start Firestore listeners:', err);
      setFirebaseError(err?.message || 'Failed to connect to cloud database.');
      setDataLoading(false);
    }
  };

  // Function to load from LocalStorage
  const loadFromLocalStorage = () => {
    try {
      safeRemoveStorage('civil_projects_v1');
      safeRemoveStorage('civil_vendors_v1');
      safeRemoveStorage('civil_vendor_tx_v1');
      safeRemoveStorage('civil_client_pay_v1');
      safeRemoveStorage('civil_project_exp_v1');
      safeRemoveStorage('civil_internal_tx_v1');

      const p = safeGetStorage(STORAGE_KEYS.PROJECTS);
      const v = safeGetStorage(STORAGE_KEYS.VENDORS);
      const vtx = safeGetStorage(STORAGE_KEYS.VENDOR_TX);
      const cp = safeGetStorage(STORAGE_KEYS.CLIENT_PAY);
      const pe = safeGetStorage(STORAGE_KEYS.PROJECT_EXP);
      const itx = safeGetStorage(STORAGE_KEYS.INTERNAL_TX);
      const dw = safeGetStorage(STORAGE_KEYS.DAILY_WAGES);
      const us = safeGetStorage(STORAGE_KEYS.APP_USERS);
      const pk = safeGetStorage(STORAGE_KEYS.PACKAGES);
      const pt = safeGetStorage(STORAGE_KEYS.PARTNERS);
      const ptx = safeGetStorage(STORAGE_KEYS.PARTNER_TX);
      const qtn = safeGetStorage(STORAGE_KEYS.QUOTATIONS);

      setAllProjects(p ? JSON.parse(p) : []);
      setVendors(v ? JSON.parse(v) : []);
      setVendorTransactions(vtx ? JSON.parse(vtx) : []);
      setClientPayments(cp ? JSON.parse(cp) : []);
      setProjectExpenses(pe ? JSON.parse(pe) : []);
      setInternalTransactions(itx ? JSON.parse(itx) : []);
      setDailyWages(dw ? JSON.parse(dw) : []);
      setAppUsers(us ? JSON.parse(us) : []);
      setPackages(pk ? JSON.parse(pk) : []);
      setPartners(pt ? JSON.parse(pt) : []);
      setPartnerTransactions(ptx ? JSON.parse(ptx) : []);
      setQuotations(qtn ? JSON.parse(qtn) : []);
      initialLoadedRef.current = true;
    } catch (e) {
      console.error('LocalStorage read error:', e);
      setAllProjects([]);
      setVendors([]);
      setVendorTransactions([]);
      setClientPayments([]);
      setProjectExpenses([]);
      setInternalTransactions([]);
      setDailyWages([]);
      setAppUsers([]);
      setPackages([]);
      setPartners([]);
      setPartnerTransactions([]);
      setQuotations([]);
      initialLoadedRef.current = true;
    }
  };

  // Setup Firebase or Local
  const setupConnections = () => {
    // Unsubscribe any previous active auth listener
    if (authUnsubRef.current) {
      try {
        authUnsubRef.current();
      } catch (err) {
        console.warn('Error unsubscribing previous auth listener:', err);
      }
      authUnsubRef.current = null;
    }
    stopFirestoreListeners();

    const { auth, db, isConfigured } = initFirebase();

    if (isConfigured && auth && db) {
      setIsFirebaseActive(true);
      setFirebaseError(null);

      // Listen to auth state changes
      const unsubAuth = onAuthStateChanged(auth, (fbUser: FirebaseUser | null) => {
        if (fbUser && fbUser.email) {
          setCurrentUser({
            email: fbUser.email,
            uid: fbUser.uid,
            displayName: fbUser.displayName || fbUser.email.split('@')[0],
          });
          // Authenticated: start real-time Firestore listeners once per user session
          startFirestoreListeners(db, fbUser.uid);
        } else {
          setCurrentUser(null);
          stopFirestoreListeners();
          setDataLoading(false);
        }
        setAuthLoading(false);
      });

      authUnsubRef.current = unsubAuth;
      return () => {
        unsubAuth();
        stopFirestoreListeners();
      };
    } else {
      // Firebase not configured: fallback to local storage
      setIsFirebaseActive(false);
      setDataLoading(false);
      loadFromLocalStorage();

      // Check local user session
      const savedUser = safeGetStorage(STORAGE_KEYS.LOCAL_USER);
      if (savedUser) {
        try {
          setCurrentUser(JSON.parse(savedUser));
        } catch {
          setCurrentUser(null);
        }
      }
      setAuthLoading(false);
      return () => { };
    }
  };

  useEffect(() => {
    const cleanup = setupConnections();
    return () => {
      if (cleanup) cleanup();
    };
  }, []);

  const refreshFirebase = () => {
    setupConnections();
  };

  // Sync to local storage only after initial load is complete
  useEffect(() => {
    if (!initialLoadedRef.current) return;
    safeSetStorage(STORAGE_KEYS.PROJECTS, JSON.stringify(allProjects));
  }, [allProjects]);
  useEffect(() => {
    if (!initialLoadedRef.current) return;
    safeSetStorage(STORAGE_KEYS.VENDORS, JSON.stringify(vendors));
  }, [vendors]);
  useEffect(() => {
    if (!initialLoadedRef.current) return;
    safeSetStorage(STORAGE_KEYS.VENDOR_TX, JSON.stringify(vendorTransactions));
  }, [vendorTransactions]);
  useEffect(() => {
    if (!initialLoadedRef.current) return;
    safeSetStorage(STORAGE_KEYS.CLIENT_PAY, JSON.stringify(clientPayments));
  }, [clientPayments]);
  useEffect(() => {
    if (!initialLoadedRef.current) return;
    safeSetStorage(STORAGE_KEYS.PROJECT_EXP, JSON.stringify(projectExpenses));
  }, [projectExpenses]);
  useEffect(() => {
    if (!initialLoadedRef.current) return;
    safeSetStorage(STORAGE_KEYS.INTERNAL_TX, JSON.stringify(internalTransactions));
  }, [internalTransactions]);
  useEffect(() => {
    if (!initialLoadedRef.current) return;
    safeSetStorage(STORAGE_KEYS.DAILY_WAGES, JSON.stringify(dailyWages));
  }, [dailyWages]);
  useEffect(() => {
    if (!initialLoadedRef.current) return;
    safeSetStorage(STORAGE_KEYS.APP_USERS, JSON.stringify(appUsers));
  }, [appUsers]);
  useEffect(() => {
    if (!initialLoadedRef.current) return;
    safeSetStorage(STORAGE_KEYS.PACKAGES, JSON.stringify(packages));
  }, [packages]);
  useEffect(() => {
    if (!initialLoadedRef.current) return;
    safeSetStorage(STORAGE_KEYS.PARTNERS, JSON.stringify(partners));
  }, [partners]);
  useEffect(() => {
    if (!initialLoadedRef.current) return;
    safeSetStorage(STORAGE_KEYS.PARTNER_TX, JSON.stringify(partnerTransactions));
  }, [partnerTransactions]);
  useEffect(() => {
    if (!initialLoadedRef.current) return;
    safeSetStorage(STORAGE_KEYS.QUOTATIONS, JSON.stringify(quotations));
  }, [quotations]);

  // Determine current user role: 'Owner' or 'Incharge'
  const currentUserRole: 'Owner' | 'Incharge' = useMemo(() => {
    if (!currentUser) return 'Incharge';
    const match = appUsers.find(
      (u) => u.email.toLowerCase() === currentUser.email.toLowerCase()
    );
    if (match) return match.role;
    // Principle of Least Privilege: If app users exist, unlisted authenticated users default to Incharge
    if (appUsers.length > 0) return 'Incharge';
    // Fresh uninitialized database (initial bootstrap): first user is Owner
    return 'Owner';
  }, [currentUser, appUsers]);

  // Filter projects by user role:
  // - Owner sees all projects
  // - Incharge ONLY sees projects explicitly assigned to them
  const projects = useMemo(() => {
    if (currentUserRole === 'Owner') {
      return allProjects;
    }
    if (!currentUser) return [];
    return allProjects.filter((p) => {
      const emailMatch = p.assignedInchargeId?.toLowerCase() === currentUser.email.toLowerCase();
      const uidMatch = p.assignedInchargeId === currentUser.uid;
      const nameMatch = currentUser.displayName && p.assignedInchargeName === currentUser.displayName;
      return emailMatch || uidMatch || nameMatch;
    });
  }, [allProjects, currentUserRole, currentUser]);

  // Scoped project IDs for role-based data isolation
  const visibleProjectIds = useMemo(() => new Set(projects.map((p) => p.id)), [projects]);

  // Scoped transactions: Incharge users ONLY see transactions from projects assigned to them
  const visibleClientPayments = useMemo(() => {
    if (currentUserRole === 'Owner') return clientPayments;
    return clientPayments.filter((cp) => visibleProjectIds.has(cp.projectId));
  }, [clientPayments, currentUserRole, visibleProjectIds]);

  const visibleVendorTransactions = useMemo(() => {
    if (currentUserRole === 'Owner') return vendorTransactions;
    return vendorTransactions.filter((vt) => visibleProjectIds.has(vt.projectId));
  }, [vendorTransactions, currentUserRole, visibleProjectIds]);

  const visibleProjectExpenses = useMemo(() => {
    if (currentUserRole === 'Owner') return projectExpenses;
    return projectExpenses.filter((pe) => visibleProjectIds.has(pe.projectId));
  }, [projectExpenses, currentUserRole, visibleProjectIds]);

  const visibleDailyWages = useMemo(() => {
    if (currentUserRole === 'Owner') return dailyWages;
    return dailyWages.filter((dw) => visibleProjectIds.has(dw.projectId));
  }, [dailyWages, currentUserRole, visibleProjectIds]);

  const visibleInternalTransactions = useMemo(() => {
    if (currentUserRole === 'Owner') return internalTransactions;
    return internalTransactions.filter(
      (it) => visibleProjectIds.has(it.fromProjectId) || visibleProjectIds.has(it.toProjectId)
    );
  }, [internalTransactions, currentUserRole, visibleProjectIds]);

  const visiblePackages = useMemo(() => {
    if (currentUserRole === 'Owner') return packages;
    return packages.filter((pkg) => visibleProjectIds.has(pkg.projectId));
  }, [packages, currentUserRole, visibleProjectIds]);

  // Auth Handlers
  const login = async (email: string, pass: string): Promise<{ success: boolean; error?: string }> => {
    const { auth, db, isConfigured } = initFirebase();
    if (isConfigured && auth && db) {
      try {
        const cred = await signInWithEmailAndPassword(auth, email, pass);
        setCurrentUser({
          email: cred.user.email || email,
          uid: cred.user.uid,
          displayName: cred.user.displayName || email.split('@')[0],
        });
        startFirestoreListeners(db, cred.user.uid);
        return { success: true };
      } catch (err: any) {
        console.error('Firebase Login failed:', err);
        return { success: false, error: err.message || 'Login failed. Check your Firebase email & password.' };
      }
    } else {
      // Local admin login
      if (email && pass) {
        const mockUser = {
          email,
          uid: 'admin-local-' + Date.now(),
          displayName: email.split('@')[0].toUpperCase(),
        };
        setCurrentUser(mockUser);
        safeSetStorage(STORAGE_KEYS.LOCAL_USER, JSON.stringify(mockUser));
        return { success: true };
      }
      return { success: false, error: 'Email and password required' };
    }
  };

  const register = async (email: string, pass: string): Promise<{ success: boolean; error?: string }> => {
    const { auth, db, isConfigured } = initFirebase();
    if (isConfigured && auth && db) {
      try {
        const cred = await createUserWithEmailAndPassword(auth, email, pass);
        const isFirstUser = appUsers.length === 0;
        const assignedRole: 'Owner' | 'Incharge' = isFirstUser ? 'Owner' : 'Incharge';

        const userProfile: AppUser = {
          id: cred.user.uid,
          name: email.split('@')[0],
          email: email.trim(),
          role: assignedRole,
          phone: '',
          createdAt: new Date().toISOString(),
        };

        await setDoc(doc(db, 'app_users', cred.user.uid), cleanForFirestore(userProfile));
        setAppUsers((prev) => upsertItem(prev, userProfile));

        setCurrentUser({
          email: cred.user.email || email,
          uid: cred.user.uid,
          displayName: cred.user.displayName || email.split('@')[0],
        });
        startFirestoreListeners(db, cred.user.uid);
        return { success: true };
      } catch (err: any) {
        return { success: false, error: err.message || 'Registration failed' };
      }
    } else {
      const isFirstUser = appUsers.length === 0;
      const assignedRole: 'Owner' | 'Incharge' = isFirstUser ? 'Owner' : 'Incharge';
      const mockUid = 'admin-local-' + Date.now();

      const mockUserProfile: AppUser = {
        id: mockUid,
        name: email.split('@')[0].toUpperCase(),
        email: email.trim(),
        role: assignedRole,
        phone: '',
        createdAt: new Date().toISOString(),
      };

      setAppUsers((prev) => upsertItem(prev, mockUserProfile));

      const mockUser = {
        email,
        uid: mockUid,
        displayName: email.split('@')[0].toUpperCase(),
      };
      setCurrentUser(mockUser);
      safeSetStorage(STORAGE_KEYS.LOCAL_USER, JSON.stringify(mockUser));
      return { success: true };
    }
  };

  const logout = async () => {
    const { auth, isConfigured } = initFirebase();
    if (isConfigured && auth) {
      await fbSignOut(auth);
      setAllProjects([]);
      setVendors([]);
      setVendorTransactions([]);
      setClientPayments([]);
      setProjectExpenses([]);
      setInternalTransactions([]);
      setDailyWages([]);
      setAppUsers([]);
      setPackages([]);
      setPartners([]);
      setPartnerTransactions([]);
      setQuotations([]);
      initialLoadedRef.current = false;
    }
    stopFirestoreListeners();
    setDataLoading(false);
    setFirebaseError(null);
    setCurrentUser(null);
    safeRemoveStorage(STORAGE_KEYS.LOCAL_USER);
  };

  // Projects CRUD (Instant optimistic UI update + background Firestore sync)
  const addProject = async (p: Omit<Project, 'id' | 'createdAt'>): Promise<string> => {
    if (currentUserRole === 'Incharge') {
      throw new Error('Access denied: Incharge users cannot create projects.');
    }
    const id = 'prj-' + Date.now();
    const newProject: Project = {
      ...p,
      id,
      createdAt: new Date().toISOString(),
    };

    // 1. Instant optimistic update: UI responds in 0ms
    setAllProjects((prev) => upsertItem(prev, newProject));

    // 2. Persist to Firestore in background
    const { db, isConfigured } = initFirebase();
    if (isConfigured && db) {
      await setDoc(doc(db, 'projects', id), cleanForFirestore(newProject));
    }
    return id;
  };

  const updateProject = async (id: string, updates: Partial<Project>) => {
    setAllProjects((prev) => prev.map((p) => (p.id === id ? { ...p, ...updates } : p)));

    const { db, isConfigured } = initFirebase();
    if (isConfigured && db) {
      await setDoc(doc(db, 'projects', id), cleanForFirestore(updates), { merge: true });
    }
  };

  const deleteProject = async (id: string) => {
    if (currentUserRole === 'Incharge') {
      throw new Error('Access denied: Incharge users cannot delete projects.');
    }
    // 1. Snapshot associated items to remove from Firestore
    const matchingCPs = clientPayments.filter((cp) => cp.projectId === id);
    const matchingVTs = vendorTransactions.filter((vt) => vt.projectId === id);
    const matchingDWs = dailyWages.filter((dw) => dw.projectId === id);
    const matchingPEs = projectExpenses.filter((pe) => pe.projectId === id);
    const matchingITs = internalTransactions.filter((it) => it.fromProjectId === id || it.toProjectId === id);

    // 2. Optimistic UI update: purge all project records from state & recalculate KPIs immediately
    setAllProjects((prev) => prev.filter((p) => p.id !== id));
    setClientPayments((prev) => prev.filter((cp) => cp.projectId !== id));
    setVendorTransactions((prev) => prev.filter((vt) => vt.projectId !== id));
    setDailyWages((prev) => prev.filter((dw) => dw.projectId !== id));
    setProjectExpenses((prev) => prev.filter((pe) => pe.projectId !== id));
    setInternalTransactions((prev) => prev.filter((it) => it.fromProjectId !== id && it.toProjectId !== id));

    // 3. Persist cascade deletion in Firestore
    const { db, isConfigured } = initFirebase();
    if (isConfigured && db) {
      try {
        await deleteDoc(doc(db, 'projects', id));
        await Promise.all([
          ...matchingCPs.map((cp) => deleteDoc(doc(db, 'client_payments', cp.id)).catch(() => { })),
          ...matchingVTs.map((vt) => deleteDoc(doc(db, 'vendor_transactions', vt.id)).catch(() => { })),
          ...matchingDWs.map((dw) => deleteDoc(doc(db, 'daily_wages', dw.id)).catch(() => { })),
          ...matchingPEs.map((pe) => deleteDoc(doc(db, 'project_expenses', pe.id)).catch(() => { })),
          ...matchingITs.map((it) => deleteDoc(doc(db, 'internal_transactions', it.id)).catch(() => { })),
        ]);
      } catch (err) {
        console.error('Error cascade deleting project records:', err);
      }
    }
  };

  // Vendors CRUD (Instant optimistic UI update + background Firestore sync)
  const addVendor = async (v: Omit<Vendor, 'id' | 'createdAt'>): Promise<string> => {
    if (currentUserRole === 'Incharge') {
      throw new Error('Access denied: Incharge users cannot create vendors.');
    }
    const id = 'ven-' + Date.now();
    const newVendor: Vendor = {
      ...v,
      id,
      createdAt: new Date().toISOString(),
    };

    setVendors((prev) => upsertItem(prev, newVendor));

    const { db, isConfigured } = initFirebase();
    if (isConfigured && db) {
      await setDoc(doc(db, 'vendors', id), cleanForFirestore(newVendor));
    }
    return id;
  };

  const updateVendor = async (id: string, updates: Partial<Vendor>) => {
    setVendors((prev) => prev.map((v) => (v.id === id ? { ...v, ...updates } : v)));

    const { db, isConfigured } = initFirebase();
    if (isConfigured && db) {
      await setDoc(doc(db, 'vendors', id), cleanForFirestore(updates), { merge: true });
    }
  };

  const deleteVendor = async (id: string) => {
    if (currentUserRole === 'Incharge') {
      throw new Error('Access denied: Incharge users cannot delete vendors.');
    }
    // 1. Snapshot vendor bills
    const matchingVTs = vendorTransactions.filter((vt) => vt.vendorId === id);

    // 2. Optimistic UI update: instantly purge vendor & all their bills from state & recalculate KPIs
    setVendors((prev) => prev.filter((v) => v.id !== id));
    setVendorTransactions((prev) => prev.filter((vt) => vt.vendorId !== id));

    // 3. Persist cascade deletion in Firestore
    const { db, isConfigured } = initFirebase();
    if (isConfigured && db) {
      try {
        await deleteDoc(doc(db, 'vendors', id));
        await Promise.all(
          matchingVTs.map((vt) => deleteDoc(doc(db, 'vendor_transactions', vt.id)).catch(() => { }))
        );
      } catch (err) {
        console.error('Error cascade deleting vendor records:', err);
      }
    }
  };

  // Shared payment history helpers across Vendor Bills, Daily Wages & Direct Expenses
  const getNormalizedPaymentHistory = (params: {
    id: string;
    paidAmount: number;
    payments?: BillPaymentEntry[];
    date: string;
    paymentMode?: 'Cash' | 'UPI' | 'Bank Transfer' | 'Cheque';
    settledPackageId?: string;
    settledPackageNumber?: string;
    createdAt?: string;
  }): BillPaymentEntry[] => {
    if (params.payments && params.payments.length > 0) {
      return [...params.payments];
    }
    if (params.paidAmount > 0) {
      return [
        {
          id: `pay-legacy-${params.id}`,
          amount: params.paidAmount,
          date: params.date || new Date().toISOString().split('T')[0],
          paymentMode: params.paymentMode || 'Bank Transfer',
          notes: 'Previous recorded payment',
          source: params.settledPackageId ? 'package' : 'direct',
          packageId: params.settledPackageId,
          packageNumber: params.settledPackageNumber,
          createdAt: params.createdAt || new Date().toISOString(),
        },
      ];
    }
    return [];
  };

  const getExistingPaymentHistory = (target: VendorTransaction): VendorBillPayment[] =>
    getNormalizedPaymentHistory({
      id: target.id,
      paidAmount: Number(target.paidAmount) || 0,
      payments: target.payments,
      date: target.date,
      settledPackageId: target.settledPackageId,
      settledPackageNumber: target.settledPackageNumber,
      createdAt: target.createdAt,
    });

  const buildAddedPaymentResult = (params: {
    total: number;
    currentPaid: number;
    currentPending: number;
    existingHistory: BillPaymentEntry[];
    additionalPaid: number;
    options?: {
      date?: string;
      paymentMode?: 'Cash' | 'UPI' | 'Bank Transfer' | 'Cheque';
      notes?: string;
    };
    defaultNotes: string;
    defaultMode?: 'Cash' | 'UPI' | 'Bank Transfer' | 'Cheque';
  }) => {
    const amount = roundMoney(params.additionalPaid);
    const needed = Math.max(0, roundMoney(params.currentPending));
    if (amount <= 0) {
      throw new Error('Please enter a payment amount greater than ₹0.');
    }
    if (amount > needed) {
      throw new Error(`Only ₹${needed} is the needed amount to be paid.`);
    }

    const newPaid = Math.min(params.total, roundMoney(params.currentPaid + amount));
    const newPending = Math.max(0, roundMoney(params.total - newPaid));
    const isCompleted = newPending <= 0;
    const nowIso = new Date().toISOString();

    const paymentEntry: BillPaymentEntry = {
      id: `pay-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
      amount,
      date: params.options?.date || nowIso.split('T')[0],
      paymentMode: params.options?.paymentMode || params.defaultMode || 'Bank Transfer',
      notes: params.options?.notes?.trim() || params.defaultNotes,
      source: 'direct',
      createdAt: nowIso,
    };

    return {
      paidAmount: newPaid,
      pendingAmount: newPending,
      isCompleted,
      payments: [...params.existingHistory, paymentEntry],
      paidDate: paymentEntry.date,
      paymentMode: paymentEntry.paymentMode,
    };
  };

  const buildDeletedPaymentResult = (params: {
    total: number;
    existingHistory: BillPaymentEntry[];
    paymentId: string;
  }) => {
    const updatedPayments = params.existingHistory.filter((p) => p.id !== params.paymentId);
    const newPaid = Math.min(
      params.total,
      roundMoney(updatedPayments.reduce((s, p) => s + (Number(p.amount) || 0), 0))
    );
    const newPending = Math.max(0, roundMoney(params.total - newPaid));
    return {
      paidAmount: newPaid,
      pendingAmount: newPending,
      isCompleted: newPending <= 0,
      payments: updatedPayments,
    };
  };

  // Vendor Transactions CRUD (Instant optimistic UI update + background Firestore sync)
  const addVendorTransaction = async (
    txData: Omit<VendorTransaction, 'id' | 'createdAt' | 'pendingAmount' | 'paymentStatus'> & { paidAmount?: number }
  ): Promise<string> => {
    const id = 'vtx-' + Date.now();
    const totalAmount = Math.round((Number(txData.totalAmount) || 0) * 100) / 100;
    const paidAmount = Math.min(totalAmount, Math.max(0, Math.round((Number(txData.paidAmount) || 0) * 100) / 100));
    const pendingAmount = Math.max(0, Math.round((totalAmount - paidAmount) * 100) / 100);
    const paymentStatus: 'paid' | 'pending' = pendingAmount <= 0 ? 'paid' : 'pending';
    const nowIso = new Date().toISOString();

    const initialPayments: VendorBillPayment[] =
      paidAmount > 0
        ? [
          {
            id: 'vpay-' + Date.now(),
            amount: paidAmount,
            date: txData.date || nowIso.split('T')[0],
            paymentMode: 'Bank Transfer',
            notes: 'Initial payment with bill',
            source: 'direct',
            createdAt: nowIso,
          },
        ]
        : [];

    const newTx: VendorTransaction = {
      ...txData,
      id,
      totalAmount,
      paidAmount,
      pendingAmount,
      paymentStatus,
      payments: initialPayments,
      createdAt: nowIso,
    };

    setVendorTransactions((prev) => upsertItem(prev, newTx));

    const { db, isConfigured } = initFirebase();
    if (isConfigured && db) {
      await setDoc(doc(db, 'vendor_transactions', id), cleanForFirestore(newTx));
    }
    return id;
  };

  const updateVendorTransaction = async (
    id: string,
    updatesInput: Omit<VendorTransaction, 'id' | 'createdAt' | 'pendingAmount' | 'paymentStatus'> & { paidAmount?: number }
  ) => {
    const target = vendorTransactions.find((t) => t.id === id);
    if (!target) return;
    if (target.paymentStatus === 'claimed') {
      throw new Error('Claimed vendor bills cannot be edited.');
    }

    const totalAmount = Math.max(0, roundMoney(updatesInput.totalAmount));
    const existingHistory = getExistingPaymentHistory(target);
    const hasLockedPayments =
      Boolean(target.settledPackageId) ||
      existingHistory.length > 1 ||
      existingHistory.some((p) => p.source === 'package' || p.notes !== 'Initial payment with bill');

    let paidAmount: number;
    let payments: VendorBillPayment[];
    const nowIso = new Date().toISOString();

    if (hasLockedPayments) {
      paidAmount = roundMoney(target.paidAmount);
      if (totalAmount < paidAmount) {
        throw new Error(`Bill total cannot be less than already paid amount (₹${paidAmount}).`);
      }
      payments = existingHistory;
    } else {
      const desiredPaid = updatesInput.paidAmount !== undefined ? updatesInput.paidAmount : target.paidAmount;
      paidAmount = Math.min(totalAmount, Math.max(0, roundMoney(desiredPaid)));
      payments =
        paidAmount > 0
          ? [
            {
              id: existingHistory[0]?.id || 'vpay-' + Date.now(),
              amount: paidAmount,
              date: updatesInput.date || existingHistory[0]?.date || nowIso.split('T')[0],
              paymentMode: existingHistory[0]?.paymentMode || 'Bank Transfer',
              notes: existingHistory[0]?.notes || 'Initial payment with bill',
              source: 'direct',
              createdAt: existingHistory[0]?.createdAt || nowIso,
            },
          ]
          : [];
    }

    const pendingAmount = Math.max(0, roundMoney(totalAmount - paidAmount));
    const paymentStatus: 'paid' | 'pending' = pendingAmount <= 0 ? 'paid' : 'pending';

    const updates: Partial<VendorTransaction> = {
      vendorId: updatesInput.vendorId,
      projectId: updatesInput.projectId,
      billNumber: updatesInput.billNumber ?? '',
      date: updatesInput.date,
      material: updatesInput.material,
      quantity: updatesInput.quantity,
      unit: updatesInput.unit,
      items: updatesInput.items || [],
      transportVehicleType: updatesInput.transportVehicleType ?? '',
      transportCharges: updatesInput.transportCharges ?? 0,
      serviceCharge: updatesInput.serviceCharge ?? 0,
      notes: updatesInput.notes ?? '',
      totalAmount,
      paidAmount,
      pendingAmount,
      paymentStatus,
      payments,
    };

    setVendorTransactions((prev) =>
      prev.map((t) => (t.id === id ? { ...t, ...updates } : t))
    );

    const { db, isConfigured } = initFirebase();
    if (isConfigured && db) {
      await setDoc(doc(db, 'vendor_transactions', id), cleanForFirestore(updates), { merge: true });
    }
  };

  const updateVendorTransactionPayment = async (
    id: string,
    additionalPaid: number,
    options?: {
      date?: string;
      paymentMode?: 'Cash' | 'UPI' | 'Bank Transfer' | 'Cheque';
      notes?: string;
    }
  ) => {
    const target = vendorTransactions.find((t) => t.id === id);
    if (!target) return;

    const amount = Math.round((Number(additionalPaid) || 0) * 100) / 100;
    const needed = Math.max(0, Math.round((Number(target.pendingAmount) || 0) * 100) / 100);
    if (amount <= 0) {
      throw new Error('Please enter a payment amount greater than ₹0.');
    }
    if (amount > needed) {
      throw new Error(`Only ₹${needed} is the needed amount to be paid.`);
    }

    const newPaid = Math.min(target.totalAmount, Math.round((target.paidAmount + amount) * 100) / 100);
    const newPending = Math.max(0, Math.round((target.totalAmount - newPaid) * 100) / 100);
    const newStatus: 'paid' | 'pending' = newPending <= 0 ? 'paid' : 'pending';
    const nowIso = new Date().toISOString();

    const paymentEntry: VendorBillPayment = {
      id: `vpay-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
      amount,
      date: options?.date || nowIso.split('T')[0],
      paymentMode: options?.paymentMode || 'Bank Transfer',
      notes: options?.notes?.trim() || 'Vendor bill payment',
      source: 'direct',
      createdAt: nowIso,
    };

    const updatedPayments = [...getExistingPaymentHistory(target), paymentEntry];

    const updates: Partial<VendorTransaction> = {
      paidAmount: newPaid,
      pendingAmount: newPending,
      paymentStatus: newStatus,
      payments: updatedPayments,
    };

    setVendorTransactions((prev) =>
      prev.map((t) => (t.id === id ? { ...t, ...updates } : t))
    );

    const { db, isConfigured } = initFirebase();
    if (isConfigured && db) {
      await setDoc(doc(db, 'vendor_transactions', id), cleanForFirestore(updates), { merge: true });
    }
  };

  const deleteVendorTransactionPayment = async (txId: string, paymentId: string) => {
    const target = vendorTransactions.find((t) => t.id === txId);
    if (!target) return;

    const existing = getExistingPaymentHistory(target);
    const updatedPayments = existing.filter((p) => p.id !== paymentId);
    const newPaid = Math.min(
      target.totalAmount,
      Math.round(updatedPayments.reduce((s, p) => s + (Number(p.amount) || 0), 0) * 100) / 100
    );
    const newPending = Math.max(0, Math.round((target.totalAmount - newPaid) * 100) / 100);
    const newStatus: 'paid' | 'pending' = newPending <= 0 ? 'paid' : 'pending';

    const updates: Partial<VendorTransaction> = {
      paidAmount: newPaid,
      pendingAmount: newPending,
      paymentStatus: newStatus,
      payments: updatedPayments,
    };

    setVendorTransactions((prev) =>
      prev.map((t) => (t.id === txId ? { ...t, ...updates } : t))
    );

    const { db, isConfigured } = initFirebase();
    if (isConfigured && db) {
      await setDoc(doc(db, 'vendor_transactions', txId), cleanForFirestore(updates), { merge: true });
    }
  };

  const markVendorTransactionPaid = async (id: string) => {
    const target = vendorTransactions.find((t) => t.id === id);
    if (!target) return;
    const remaining = Math.max(0, Math.round((target.totalAmount - target.paidAmount) * 100) / 100);
    if (remaining > 0) {
      await updateVendorTransactionPayment(id, remaining);
      return;
    }
    const updates = {
      paidAmount: target.totalAmount,
      pendingAmount: 0,
      paymentStatus: 'paid' as const,
    };
    setVendorTransactions((prev) =>
      prev.map((t) => (t.id === id ? { ...t, ...updates } : t))
    );
    const { db, isConfigured } = initFirebase();
    if (isConfigured && db) {
      await setDoc(doc(db, 'vendor_transactions', id), cleanForFirestore(updates), { merge: true });
    }
  };

  const markVendorTransactionClaimed = async (id: string) => {
    const target = vendorTransactions.find((t) => t.id === id);
    if (!target) return;
    const nowIso = new Date().toISOString();
    const updates: Partial<VendorTransaction> = {
      paidAmount: target.totalAmount,
      pendingAmount: 0,
      paymentStatus: 'claimed',
      claimedAt: nowIso,
      payments: getExistingPaymentHistory(target),
    };
    setVendorTransactions((prev) =>
      prev.map((t) => (t.id === id ? { ...t, ...updates } : t))
    );
    const { db, isConfigured } = initFirebase();
    if (isConfigured && db) {
      await setDoc(doc(db, 'vendor_transactions', id), cleanForFirestore(updates), { merge: true });
    }
  };

  const deleteVendorTransaction = async (id: string) => {
    setVendorTransactions((prev) => prev.filter((t) => t.id !== id));

    const { db, isConfigured } = initFirebase();
    if (isConfigured && db) {
      await deleteDoc(doc(db, 'vendor_transactions', id));
    }
  };

  // Client Payments CRUD (Instant optimistic UI update + background Firestore sync)
  const addClientPayment = async (payData: Omit<ClientPayment, 'id' | 'createdAt'>): Promise<string> => {
    const id = 'cpay-' + Date.now();
    const newPayment: ClientPayment = {
      ...payData,
      id,
      amount: Number(payData.amount) || 0,
      createdAt: new Date().toISOString(),
    };

    setClientPayments((prev) => upsertItem(prev, newPayment));

    const { db, isConfigured } = initFirebase();
    if (isConfigured && db) {
      await setDoc(doc(db, 'client_payments', id), cleanForFirestore(newPayment));
    }
    return id;
  };

  const deleteClientPayment = async (id: string) => {
    setClientPayments((prev) => prev.filter((p) => p.id !== id));

    const { db, isConfigured } = initFirebase();
    if (isConfigured && db) {
      await deleteDoc(doc(db, 'client_payments', id));
    }
  };

  // Project Direct Expenses CRUD (Instant optimistic UI update + background Firestore sync)
  const addProjectExpense = async (expData: Omit<ProjectExpense, 'id' | 'createdAt'>): Promise<string> => {
    const id = 'exp-' + Date.now();
    const nowIso = new Date().toISOString();
    const total = Math.max(0, roundMoney(expData.amount));
    const isInitiallyPaid = expData.status === 'paid' || expData.status === 'completed';
    const paidAmount =
      expData.paidAmount !== undefined
        ? Math.min(total, Math.max(0, roundMoney(expData.paidAmount)))
        : isInitiallyPaid
          ? total
          : 0;
    const pendingAmount = Math.max(0, roundMoney(total - paidAmount));
    const status: 'paid' | 'pending' = pendingAmount <= 0 ? 'paid' : 'pending';
    const initialPayments: BillPaymentEntry[] =
      paidAmount > 0
        ? [
          {
            id: 'pay-' + Date.now(),
            amount: paidAmount,
            date: expData.paidDate || expData.date || nowIso.split('T')[0],
            paymentMode: expData.paymentMode || 'Cash',
            notes: expData.notes || 'Initial direct expense payment',
            source: 'direct',
            createdAt: nowIso,
          },
        ]
        : [];

    const newExpense: ProjectExpense = {
      ...expData,
      id,
      amount: total,
      paidAmount,
      pendingAmount,
      status,
      payments: initialPayments,
      paidDate: status === 'paid' ? expData.paidDate || expData.date || nowIso.split('T')[0] : undefined,
      createdAt: nowIso,
    };

    setProjectExpenses((prev) => upsertItem(prev, newExpense));

    const { db, isConfigured } = initFirebase();
    if (isConfigured && db) {
      await setDoc(doc(db, 'project_expenses', id), cleanForFirestore(newExpense));
    }
    return id;
  };

  const updateProjectExpense = async (id: string, expData: Omit<ProjectExpense, 'id' | 'createdAt'>) => {
    const target = projectExpenses.find((e) => e.id === id);
    if (!target) return;
    if (target.status === 'claimed') {
      throw new Error('Claimed expense bills cannot be edited.');
    }

    const newTotal = Math.max(0, roundMoney(expData.amount));
    const { paid: existingPaid, pending: existingPending } = getExpenseAmounts(target);
    const history = getNormalizedPaymentHistory({
      id: target.id,
      paidAmount: existingPaid,
      payments: target.payments,
      date: target.paidDate || target.date,
      paymentMode: target.paymentMode,
      settledPackageId: target.settledPackageId,
      settledPackageNumber: target.settledPackageNumber,
      createdAt: target.createdAt,
    });

    const hasLockedPayments =
      Boolean(target.settledPackageId) ||
      history.length > 1 ||
      (existingPaid > 0 && existingPending > 0);

    const nowIso = new Date().toISOString();
    let paidAmount: number;
    let payments: BillPaymentEntry[];

    if (hasLockedPayments) {
      paidAmount = existingPaid;
      if (newTotal < paidAmount) {
        throw new Error(`Expense amount cannot be less than already paid amount (₹${paidAmount}).`);
      }
      payments = history;
    } else {
      const wantPaid = expData.status === 'paid' || expData.status === 'completed';
      paidAmount = wantPaid ? newTotal : 0;
      payments =
        paidAmount > 0
          ? [
            {
              id: history[0]?.id || 'pay-' + Date.now(),
              amount: paidAmount,
              date: expData.paidDate || expData.date || nowIso.split('T')[0],
              paymentMode: expData.paymentMode || 'Cash',
              notes: expData.notes || 'Initial direct expense payment',
              source: 'direct',
              createdAt: history[0]?.createdAt || nowIso,
            },
          ]
          : [];
    }

    const pendingAmount = Math.max(0, roundMoney(newTotal - paidAmount));
    const status: 'paid' | 'pending' = pendingAmount <= 0 ? 'paid' : 'pending';

    const updates: Partial<ProjectExpense> = {
      projectId: expData.projectId,
      category: expData.category,
      amount: newTotal,
      paidTo: expData.paidTo,
      date: expData.date,
      paymentMode: expData.paymentMode,
      voucherNo: expData.voucherNo ?? '',
      notes: expData.notes ?? '',
      paidAmount,
      pendingAmount,
      status,
      payments,
      paidDate: status === 'paid' ? expData.paidDate || target.paidDate || expData.date || nowIso.split('T')[0] : '',
    };

    setProjectExpenses((prev) =>
      prev.map((e) => (e.id === id ? { ...e, ...updates } : e))
    );

    const { db, isConfigured } = initFirebase();
    if (isConfigured && db) {
      await setDoc(doc(db, 'project_expenses', id), cleanForFirestore(updates), { merge: true });
    }
  };

  const updateProjectExpensePayment = async (
    id: string,
    additionalPaid: number,
    options?: {
      date?: string;
      paymentMode?: 'Cash' | 'UPI' | 'Bank Transfer' | 'Cheque';
      notes?: string;
    }
  ) => {
    const target = projectExpenses.find((e) => e.id === id);
    if (!target) return;

    const { total, paid, pending } = getExpenseAmounts(target);
    const history = getNormalizedPaymentHistory({
      id: target.id,
      paidAmount: paid,
      payments: target.payments,
      date: target.paidDate || target.date,
      paymentMode: target.paymentMode,
      settledPackageId: target.settledPackageId,
      settledPackageNumber: target.settledPackageNumber,
      createdAt: target.createdAt,
    });

    const result = buildAddedPaymentResult({
      total,
      currentPaid: paid,
      currentPending: pending,
      existingHistory: history,
      additionalPaid,
      options,
      defaultNotes: `Direct expense payment (${target.category})`,
      defaultMode: target.paymentMode || 'Cash',
    });

    const updates: Partial<ProjectExpense> = {
      paidAmount: result.paidAmount,
      pendingAmount: result.pendingAmount,
      status: result.isCompleted ? 'paid' : 'pending',
      payments: result.payments,
      paidDate: result.paidDate,
      paymentMode: result.paymentMode || target.paymentMode,
    };

    setProjectExpenses((prev) =>
      prev.map((e) => (e.id === id ? { ...e, ...updates } : e))
    );

    const { db, isConfigured } = initFirebase();
    if (isConfigured && db) {
      await setDoc(doc(db, 'project_expenses', id), cleanForFirestore(updates), { merge: true });
    }
  };

  const deleteProjectExpensePayment = async (expenseId: string, paymentId: string) => {
    const target = projectExpenses.find((e) => e.id === expenseId);
    if (!target) return;

    const { total, paid } = getExpenseAmounts(target);
    const history = getNormalizedPaymentHistory({
      id: target.id,
      paidAmount: paid,
      payments: target.payments,
      date: target.paidDate || target.date,
      paymentMode: target.paymentMode,
      settledPackageId: target.settledPackageId,
      settledPackageNumber: target.settledPackageNumber,
      createdAt: target.createdAt,
    });

    const result = buildDeletedPaymentResult({
      total,
      existingHistory: history,
      paymentId,
    });

    const updates: Partial<ProjectExpense> = {
      paidAmount: result.paidAmount,
      pendingAmount: result.pendingAmount,
      status: result.isCompleted ? 'paid' : 'pending',
      payments: result.payments,
    };

    setProjectExpenses((prev) =>
      prev.map((e) => (e.id === expenseId ? { ...e, ...updates } : e))
    );

    const { db, isConfigured } = initFirebase();
    if (isConfigured && db) {
      await setDoc(doc(db, 'project_expenses', expenseId), cleanForFirestore(updates), { merge: true });
    }
  };

  const updateProjectExpenseStatus = async (id: string, status: 'paid' | 'unpaid' | 'pending' | 'claimed' | 'completed') => {
    const target = projectExpenses.find((e) => e.id === id);
    if (!target) return;

    if (status === 'paid' || status === 'completed') {
      const { pending } = getExpenseAmounts(target);
      if (pending > 0) {
        await updateProjectExpensePayment(id, pending);
        return;
      }
    }

    const nextStatus: 'paid' | 'pending' | 'claimed' =
      status === 'claimed' ? 'claimed' : status === 'paid' || status === 'completed' ? 'paid' : 'pending';
    const updates: Partial<ProjectExpense> = {
      status: nextStatus,
      paidDate: nextStatus === 'paid' || nextStatus === 'claimed' ? target.paidDate || new Date().toISOString().split('T')[0] : undefined,
      ...(nextStatus === 'claimed' ? { claimedAt: new Date().toISOString() } : {}),
    };

    setProjectExpenses((prev) =>
      prev.map((e) => (e.id === id ? { ...e, ...updates } : e))
    );

    const { db, isConfigured } = initFirebase();
    if (isConfigured && db) {
      await setDoc(doc(db, 'project_expenses', id), cleanForFirestore(updates), { merge: true });
    }
  };

  const markProjectExpensePaid = async (id: string) => {
    await updateProjectExpenseStatus(id, 'paid');
  };

  const markProjectExpenseClaimed = async (id: string) => {
    const target = projectExpenses.find((e) => e.id === id);
    if (!target) return;
    const { total, paid } = getExpenseAmounts(target);
    const history = getNormalizedPaymentHistory({
      id: target.id,
      paidAmount: paid,
      payments: target.payments,
      date: target.paidDate || target.date,
      paymentMode: target.paymentMode,
      settledPackageId: target.settledPackageId,
      settledPackageNumber: target.settledPackageNumber,
      createdAt: target.createdAt,
    });
    const updates: Partial<ProjectExpense> = {
      paidAmount: total,
      pendingAmount: 0,
      status: 'claimed',
      claimedAt: new Date().toISOString(),
      payments: history,
    };
    setProjectExpenses((prev) =>
      prev.map((e) => (e.id === id ? { ...e, ...updates } : e))
    );
    const { db, isConfigured } = initFirebase();
    if (isConfigured && db) {
      await setDoc(doc(db, 'project_expenses', id), cleanForFirestore(updates), { merge: true });
    }
  };

  const deleteProjectExpense = async (id: string) => {
    setProjectExpenses((prev) => prev.filter((e) => e.id !== id));

    const { db, isConfigured } = initFirebase();
    if (isConfigured && db) {
      await deleteDoc(doc(db, 'project_expenses', id));
    }
  };

  // Internal Transactions CRUD (Instant optimistic UI update + background Firestore sync)
  const addInternalTransaction = async (txData: Omit<InternalTransaction, 'id' | 'createdAt'>): Promise<string> => {
    const id = 'itx-' + Date.now();
    const newInternalTx: InternalTransaction = {
      ...txData,
      id,
      amount: Number(txData.amount) || 0,
      createdAt: new Date().toISOString(),
    };

    setInternalTransactions((prev) => upsertItem(prev, newInternalTx));

    const { db, isConfigured } = initFirebase();
    if (isConfigured && db) {
      await setDoc(doc(db, 'internal_transactions', id), cleanForFirestore(newInternalTx));
    }
    return id;
  };

  const deleteInternalTransaction = async (id: string) => {
    setInternalTransactions((prev) => prev.filter((i) => i.id !== id));

    const { db, isConfigured } = initFirebase();
    if (isConfigured && db) {
      await deleteDoc(doc(db, 'internal_transactions', id));
    }
  };

  // Daily Wages CRUD
  const addDailyWageEntry = async (wageData: Omit<DailyWageEntry, 'id' | 'createdAt'>): Promise<string> => {
    const id = 'dw-' + Date.now();
    const nowIso = new Date().toISOString();
    const total = Math.max(0, roundMoney(wageData.totalAmount));
    const isInitiallyPaid = wageData.status === 'paid' || wageData.status === 'completed';
    const paidAmount =
      wageData.paidAmount !== undefined
        ? Math.min(total, Math.max(0, roundMoney(wageData.paidAmount)))
        : isInitiallyPaid
          ? total
          : 0;
    const pendingAmount = Math.max(0, roundMoney(total - paidAmount));
    const status: 'paid' | 'pending' = pendingAmount <= 0 ? 'paid' : 'pending';
    const initialPayments: BillPaymentEntry[] =
      paidAmount > 0
        ? [
          {
            id: 'pay-' + Date.now(),
            amount: paidAmount,
            date: wageData.paidDate || wageData.date || nowIso.split('T')[0],
            paymentMode: wageData.paymentMode || 'Cash',
            notes: wageData.notes || 'Initial daily wage payment',
            source: 'direct',
            createdAt: nowIso,
          },
        ]
        : [];

    const newEntry: DailyWageEntry = {
      ...wageData,
      id,
      totalAmount: total,
      paidAmount,
      pendingAmount,
      status,
      payments: initialPayments,
      paidDate: status === 'paid' ? wageData.paidDate || wageData.date || nowIso.split('T')[0] : undefined,
      createdAt: nowIso,
    };

    setDailyWages((prev) => upsertItem(prev, newEntry));

    const { db, isConfigured } = initFirebase();
    if (isConfigured && db) {
      await setDoc(doc(db, 'daily_wages', id), cleanForFirestore(newEntry));
    }
    return id;
  };

  const updateDailyWageEntry = async (id: string, wageData: Omit<DailyWageEntry, 'id' | 'createdAt'>) => {
    const target = dailyWages.find((w) => w.id === id);
    if (!target) return;
    if (target.status === 'claimed') {
      throw new Error('Claimed wage bills cannot be edited.');
    }

    const newTotal = Math.max(0, roundMoney(wageData.totalAmount));
    const { paid: existingPaid, pending: existingPending } = getWageAmounts(target);
    const history = getNormalizedPaymentHistory({
      id: target.id,
      paidAmount: existingPaid,
      payments: target.payments,
      date: target.paidDate || target.date,
      paymentMode: target.paymentMode,
      settledPackageId: target.settledPackageId,
      settledPackageNumber: target.settledPackageNumber,
      createdAt: target.createdAt,
    });

    const hasLockedPayments =
      Boolean(target.settledPackageId) ||
      history.length > 1 ||
      (existingPaid > 0 && existingPending > 0);

    const nowIso = new Date().toISOString();
    let paidAmount: number;
    let payments: BillPaymentEntry[];

    if (hasLockedPayments) {
      paidAmount = existingPaid;
      if (newTotal < paidAmount) {
        throw new Error(`Wage bill total cannot be less than already paid amount (₹${paidAmount}).`);
      }
      payments = history;
    } else {
      const wantPaid = wageData.status === 'paid' || wageData.status === 'completed';
      paidAmount = wantPaid ? newTotal : 0;
      payments =
        paidAmount > 0
          ? [
            {
              id: history[0]?.id || 'pay-' + Date.now(),
              amount: paidAmount,
              date: wageData.paidDate || wageData.date || nowIso.split('T')[0],
              paymentMode: wageData.paymentMode || 'Cash',
              notes: wageData.notes || 'Initial daily wage payment',
              source: 'direct',
              createdAt: history[0]?.createdAt || nowIso,
            },
          ]
          : [];
    }

    const pendingAmount = Math.max(0, roundMoney(newTotal - paidAmount));
    const status: 'paid' | 'pending' = pendingAmount <= 0 ? 'paid' : 'pending';

    const updates: Partial<DailyWageEntry> = {
      projectId: wageData.projectId,
      date: wageData.date,
      contractorCount: wageData.contractorCount,
      contractorRate: wageData.contractorRate,
      contractorTotal: wageData.contractorTotal,
      maesthriCount: wageData.maesthriCount,
      maesthriRate: wageData.maesthriRate,
      maesthriTotal: wageData.maesthriTotal,
      gentsCount: wageData.gentsCount,
      gentsRate: wageData.gentsRate,
      gentsTotal: wageData.gentsTotal,
      ladiesCount: wageData.ladiesCount,
      ladiesRate: wageData.ladiesRate,
      ladiesTotal: wageData.ladiesTotal,
      extraWorkers: wageData.extraWorkers || [],
      extraWorkersTotal: wageData.extraWorkersTotal || 0,
      notes: wageData.notes ?? '',
      totalAmount: newTotal,
      paidAmount,
      pendingAmount,
      status,
      payments,
      paymentMode: status === 'paid' ? wageData.paymentMode || target.paymentMode || 'Cash' : target.paymentMode,
      paidDate: status === 'paid' ? wageData.paidDate || target.paidDate || wageData.date || nowIso.split('T')[0] : '',
    };

    setDailyWages((prev) =>
      prev.map((w) => (w.id === id ? { ...w, ...updates } : w))
    );

    const { db, isConfigured } = initFirebase();
    if (isConfigured && db) {
      await setDoc(doc(db, 'daily_wages', id), cleanForFirestore(updates), { merge: true });
    }
  };

  const updateDailyWagePayment = async (
    id: string,
    additionalPaid: number,
    options?: {
      date?: string;
      paymentMode?: 'Cash' | 'UPI' | 'Bank Transfer' | 'Cheque';
      notes?: string;
    }
  ) => {
    const target = dailyWages.find((w) => w.id === id);
    if (!target) return;

    const { total, paid, pending } = getWageAmounts(target);
    const history = getNormalizedPaymentHistory({
      id: target.id,
      paidAmount: paid,
      payments: target.payments,
      date: target.paidDate || target.date,
      paymentMode: target.paymentMode,
      settledPackageId: target.settledPackageId,
      settledPackageNumber: target.settledPackageNumber,
      createdAt: target.createdAt,
    });

    const result = buildAddedPaymentResult({
      total,
      currentPaid: paid,
      currentPending: pending,
      existingHistory: history,
      additionalPaid,
      options,
      defaultNotes: 'Daily wage payment',
      defaultMode: target.paymentMode || 'Cash',
    });

    const updates: Partial<DailyWageEntry> = {
      paidAmount: result.paidAmount,
      pendingAmount: result.pendingAmount,
      status: result.isCompleted ? 'paid' : 'pending',
      payments: result.payments,
      paidDate: result.paidDate,
      paymentMode: result.paymentMode || target.paymentMode,
    };

    setDailyWages((prev) =>
      prev.map((w) => (w.id === id ? { ...w, ...updates } : w))
    );

    const { db, isConfigured } = initFirebase();
    if (isConfigured && db) {
      await setDoc(doc(db, 'daily_wages', id), cleanForFirestore(updates), { merge: true });
    }
  };

  const deleteDailyWagePayment = async (wageId: string, paymentId: string) => {
    const target = dailyWages.find((w) => w.id === wageId);
    if (!target) return;

    const { total, paid } = getWageAmounts(target);
    const history = getNormalizedPaymentHistory({
      id: target.id,
      paidAmount: paid,
      payments: target.payments,
      date: target.paidDate || target.date,
      paymentMode: target.paymentMode,
      settledPackageId: target.settledPackageId,
      settledPackageNumber: target.settledPackageNumber,
      createdAt: target.createdAt,
    });

    const result = buildDeletedPaymentResult({
      total,
      existingHistory: history,
      paymentId,
    });

    const updates: Partial<DailyWageEntry> = {
      paidAmount: result.paidAmount,
      pendingAmount: result.pendingAmount,
      status: result.isCompleted ? 'paid' : 'pending',
      payments: result.payments,
    };

    setDailyWages((prev) =>
      prev.map((w) => (w.id === wageId ? { ...w, ...updates } : w))
    );

    const { db, isConfigured } = initFirebase();
    if (isConfigured && db) {
      await setDoc(doc(db, 'daily_wages', wageId), cleanForFirestore(updates), { merge: true });
    }
  };

  const markDailyWageClaimed = async (id: string) => {
    const target = dailyWages.find((w) => w.id === id);
    if (!target) return;
    const { total, paid } = getWageAmounts(target);
    const history = getNormalizedPaymentHistory({
      id: target.id,
      paidAmount: paid,
      payments: target.payments,
      date: target.paidDate || target.date,
      paymentMode: target.paymentMode,
      settledPackageId: target.settledPackageId,
      settledPackageNumber: target.settledPackageNumber,
      createdAt: target.createdAt,
    });
    const updates: Partial<DailyWageEntry> = {
      paidAmount: total,
      pendingAmount: 0,
      status: 'claimed',
      claimedAt: new Date().toISOString(),
      payments: history,
    };
    setDailyWages((prev) =>
      prev.map((w) => (w.id === id ? { ...w, ...updates } : w))
    );
    const { db, isConfigured } = initFirebase();
    if (isConfigured && db) {
      await setDoc(doc(db, 'daily_wages', id), cleanForFirestore(updates), { merge: true });
    }
  };

  const updateDailyWageStatus = async (id: string, status: 'paid' | 'pending' | 'claimed' | 'completed', paymentMode?: string) => {
    const target = dailyWages.find((w) => w.id === id);
    if (!target) return;

    if (status === 'paid' || status === 'completed') {
      const { pending } = getWageAmounts(target);
      if (pending > 0) {
        await updateDailyWagePayment(id, pending, {
          paymentMode: (paymentMode as any) || 'Cash',
        });
        return;
      }
    }

    const nextStatus: 'paid' | 'pending' | 'claimed' =
      status === 'claimed' ? 'claimed' : status === 'paid' || status === 'completed' ? 'paid' : 'pending';
    const updates: Partial<DailyWageEntry> = {
      status: nextStatus,
      paidDate: nextStatus === 'paid' || nextStatus === 'claimed' ? target.paidDate || new Date().toISOString().split('T')[0] : undefined,
      ...(nextStatus === 'claimed' ? { claimedAt: new Date().toISOString() } : {}),
    };
    if (paymentMode) {
      updates.paymentMode = paymentMode as any;
    }

    setDailyWages((prev) =>
      prev.map((w) => (w.id === id ? { ...w, ...updates } : w))
    );

    const { db, isConfigured } = initFirebase();
    if (isConfigured && db) {
      await setDoc(doc(db, 'daily_wages', id), cleanForFirestore(updates), { merge: true });
    }
  };

  const deleteDailyWageEntry = async (id: string) => {
    setDailyWages((prev) => prev.filter((w) => w.id !== id));

    const { db, isConfigured } = initFirebase();
    if (isConfigured && db) {
      await deleteDoc(doc(db, 'daily_wages', id));
    }
  };

  // Billing Packages CRUD & Batch Settlement
  const addBillingPackage = async (
    pkgData: Omit<BillingPackage, 'id' | 'createdAt' | 'packageNumber' | 'status'> & {
      packageNumber?: string;
      status?: 'unpaid' | 'paid' | 'claimed';
    }
  ): Promise<string> => {
    const id = 'pkg-' + Date.now();
    const pkgNum = pkgData.packageNumber || ('PKG-' + Math.floor(1000 + Math.random() * 9000));
    const newPkg: BillingPackage = {
      ...pkgData,
      id,
      packageNumber: pkgNum,
      status: pkgData.status || 'unpaid',
      createdAt: new Date().toISOString(),
    };

    setPackages((prev) => upsertItem(prev, newPkg));

    const { db, isConfigured } = initFirebase();
    if (isConfigured && db) {
      await setDoc(doc(db, 'packages', id), cleanForFirestore(newPkg));
    }
    return id;
  };

  const deleteBillingPackage = async (id: string) => {
    if (currentUserRole === 'Incharge') {
      throw new Error('Access denied: Incharge users cannot delete billing packages.');
    }
    setPackages((prev) => prev.filter((p) => p.id !== id));

    const { db, isConfigured } = initFirebase();
    if (isConfigured && db) {
      await deleteDoc(doc(db, 'packages', id));
    }
  };

  const markPackagePaid = async (packageId: string, addClientIncome: boolean = false) => {
    const pkg = packages.find((p) => p.id === packageId);
    if (!pkg) return;

    const nowIso = new Date().toISOString();
    const today = nowIso.split('T')[0];

    const buildPackagePaymentFields = (params: {
      id: string;
      total: number;
      currentPaid: number;
      existingHistory: BillPaymentEntry[];
      idPrefix: string;
    }) => {
      const remaining = Math.max(0, roundMoney(params.total - params.currentPaid));
      const updatedPayments: BillPaymentEntry[] =
        remaining > 0
          ? [
            ...params.existingHistory,
            {
              id: `${params.idPrefix}-${Date.now()}-${params.id.slice(-4)}`,
              amount: remaining,
              date: today,
              paymentMode: 'Bank Transfer',
              notes: `Settled via Package ${pkg.packageNumber} (${pkg.title})`,
              source: 'package',
              packageId: pkg.id,
              packageNumber: pkg.packageNumber,
              createdAt: nowIso,
            },
          ]
          : params.existingHistory;
      return {
        paidAmount: params.total,
        pendingAmount: 0,
        payments: updatedPayments,
        settledPackageId: pkg.id,
        settledPackageNumber: pkg.packageNumber,
      };
    };

    const vendorUpdatesMap = new Map<string, Partial<VendorTransaction>>();
    for (const vid of pkg.vendorTransactionIds || []) {
      const vtx = vendorTransactions.find((t) => t.id === vid);
      if (vtx) {
        const res = buildPackagePaymentFields({
          id: vtx.id,
          total: vtx.totalAmount,
          currentPaid: Number(vtx.paidAmount) || 0,
          existingHistory: getExistingPaymentHistory(vtx),
          idPrefix: 'vpay-pkg',
        });
        vendorUpdatesMap.set(vid, { ...res, paymentStatus: 'claimed', claimedAt: nowIso });
      }
    }

    const wageUpdatesMap = new Map<string, Partial<DailyWageEntry>>();
    for (const wid of pkg.dailyWageIds || []) {
      const w = dailyWages.find((item) => item.id === wid);
      if (w) {
        const { total, paid } = getWageAmounts(w);
        const history = getNormalizedPaymentHistory({
          id: w.id,
          paidAmount: paid,
          payments: w.payments,
          date: w.paidDate || w.date,
          paymentMode: w.paymentMode,
          settledPackageId: w.settledPackageId,
          settledPackageNumber: w.settledPackageNumber,
          createdAt: w.createdAt,
        });
        const res = buildPackagePaymentFields({
          id: w.id,
          total,
          currentPaid: paid,
          existingHistory: history,
          idPrefix: 'wpay-pkg',
        });
        wageUpdatesMap.set(wid, { ...res, status: 'claimed', paidDate: w.paidDate || today, claimedAt: nowIso });
      }
    }

    const expenseUpdatesMap = new Map<string, Partial<ProjectExpense>>();
    for (const eid of pkg.projectExpenseIds || []) {
      const e = projectExpenses.find((item) => item.id === eid);
      if (e) {
        const { total, paid } = getExpenseAmounts(e);
        const history = getNormalizedPaymentHistory({
          id: e.id,
          paidAmount: paid,
          payments: e.payments,
          date: e.paidDate || e.date,
          paymentMode: e.paymentMode,
          settledPackageId: e.settledPackageId,
          settledPackageNumber: e.settledPackageNumber,
          createdAt: e.createdAt,
        });
        const res = buildPackagePaymentFields({
          id: e.id,
          total,
          currentPaid: paid,
          existingHistory: history,
          idPrefix: 'epay-pkg',
        });
        expenseUpdatesMap.set(eid, { ...res, status: 'claimed', paidDate: e.paidDate || today, claimedAt: nowIso });
      }
    }

    // 1. Mark all constituent vendor transactions as claimed via package
    if (vendorUpdatesMap.size > 0) {
      setVendorTransactions((prev) =>
        prev.map((t) => (vendorUpdatesMap.has(t.id) ? { ...t, ...vendorUpdatesMap.get(t.id)! } : t))
      );
    }

    // 2. Mark all constituent daily wages as claimed via package
    if (wageUpdatesMap.size > 0) {
      setDailyWages((prev) =>
        prev.map((w) => (wageUpdatesMap.has(w.id) ? { ...w, ...wageUpdatesMap.get(w.id)! } : w))
      );
    }

    // 3. Mark all constituent direct expenses as claimed via package
    if (expenseUpdatesMap.size > 0) {
      setProjectExpenses((prev) =>
        prev.map((e) => (expenseUpdatesMap.has(e.id) ? { ...e, ...expenseUpdatesMap.get(e.id)! } : e))
      );
    }

    // 4. Update the package record status to claimed
    const pkgUpdates: Partial<BillingPackage> = {
      status: 'claimed',
      paidAt: nowIso,
      claimedAt: nowIso,
    };
    setPackages((prev) =>
      prev.map((p) => (p.id === packageId ? { ...p, ...pkgUpdates } : p))
    );

    // 5. If addClientIncome, credit client income receipt immediately
    if (addClientIncome && pkg.grandTotal > 0) {
      await addClientPayment({
        projectId: pkg.projectId,
        amount: pkg.grandTotal,
        date: today,
        paymentMode: 'Bank Transfer (NEFT/RTGS)',
        referenceNo: `SETTLE-${pkg.packageNumber}`,
        notes: `Client settlement payment for package ${pkg.packageNumber} (${pkg.title})`,
      });
    }

    // 6. Persist batch status updates to Firestore
    const { db, isConfigured } = initFirebase();
    if (isConfigured && db) {
      try {
        await setDoc(doc(db, 'packages', packageId), cleanForFirestore(pkgUpdates), { merge: true });
        for (const [vid, updates] of Array.from(vendorUpdatesMap.entries())) {
          await setDoc(doc(db, 'vendor_transactions', vid), cleanForFirestore(updates), { merge: true });
        }
        for (const [wid, updates] of Array.from(wageUpdatesMap.entries())) {
          await setDoc(doc(db, 'daily_wages', wid), cleanForFirestore(updates), { merge: true });
        }
        for (const [eid, updates] of Array.from(expenseUpdatesMap.entries())) {
          await setDoc(doc(db, 'project_expenses', eid), cleanForFirestore(updates), { merge: true });
        }
      } catch (err) {
        console.error('Failed to sync package batch payment to Firestore:', err);
      }
    }
  };

  // App Users CRUD (Owner manages team & incharges)
  const addAppUser = async (userData: Omit<AppUser, 'id' | 'createdAt'>, password?: string): Promise<string> => {
    if (currentUserRole !== 'Owner') {
      throw new Error('Access denied: Only Owners can add team members or incharges.');
    }
    let authUid = 'usr-' + Date.now();

    // If password is provided, create an authenticated user in Firebase Auth via direct secure REST endpoint
    // so the current logged-in Owner's session is completely safe and undisturbed!
    if (password && password.trim().length >= 6) {
      const authRes = await createFirebaseAuthUser(userData.email, password.trim());
      if (!authRes.success) {
        throw new Error(authRes.error || 'Failed to create login credentials in Firebase Authentication');
      }
      if (authRes.uid) {
        authUid = authRes.uid;
      }
    }

    const newUser: AppUser = {
      ...userData,
      id: authUid,
      createdAt: new Date().toISOString(),
    };

    setAppUsers((prev) => upsertItem(prev, newUser));

    const { db, isConfigured } = initFirebase();
    if (isConfigured && db) {
      await setDoc(doc(db, 'app_users', authUid), cleanForFirestore(newUser));
    }
    return authUid;
  };

  const deleteAppUser = async (id: string) => {
    if (currentUserRole !== 'Owner') {
      throw new Error('Access denied: Only Owners can delete team members.');
    }
    setAppUsers((prev) => prev.filter((u) => u.id !== id));

    const { db, isConfigured } = initFirebase();
    if (isConfigured && db) {
      await deleteDoc(doc(db, 'app_users', id));
    }
  };

  // Partners CRUD (Independent partner profiles & transactions without login credentials)
  const addPartner = async (p: Omit<Partner, 'id' | 'createdAt'>): Promise<string> => {
    const id = genId('ptr');
    const newPartner: Partner = {
      ...p,
      id,
      createdAt: new Date().toISOString(),
    };
    setPartners((prev) => upsertItem(prev, newPartner));

    const { db, isConfigured } = initFirebase();
    if (isConfigured && db) {
      await setDoc(doc(db, 'partners', id), cleanForFirestore(newPartner));
    }
    return id;
  };

  const updatePartner = async (id: string, updates: Partial<Partner>) => {
    setPartners((prev) => prev.map((p) => (p.id === id ? { ...p, ...updates } : p)));

    const { db, isConfigured } = initFirebase();
    if (isConfigured && db) {
      await setDoc(doc(db, 'partners', id), cleanForFirestore(updates), { merge: true });
    }
  };

  const deletePartner = async (id: string) => {
    const matchingTxs = partnerTransactions.filter((t) => t.partnerId === id);
    setPartners((prev) => prev.filter((p) => p.id !== id));
    setPartnerTransactions((prev) => prev.filter((t) => t.partnerId !== id));

    const { db, isConfigured } = initFirebase();
    if (isConfigured && db) {
      try {
        await deleteDoc(doc(db, 'partners', id));
        await Promise.all(
          matchingTxs.map((t) => deleteDoc(doc(db, 'partner_transactions', t.id)).catch(() => { }))
        );
      } catch (err) {
        console.error('Error deleting partner records:', err);
      }
    }
  };

  const addPartnerTransaction = async (tx: Omit<PartnerTransaction, 'id' | 'createdAt'>): Promise<string> => {
    const id = genId('ptx');
    const newTx: PartnerTransaction = {
      ...tx,
      id,
      amount: Math.max(0, roundMoney(tx.amount)),
      createdAt: new Date().toISOString(),
    };
    setPartnerTransactions((prev) => upsertItem(prev, newTx));

    const { db, isConfigured } = initFirebase();
    if (isConfigured && db) {
      await setDoc(doc(db, 'partner_transactions', id), cleanForFirestore(newTx));
    }
    return id;
  };

  const deletePartnerTransaction = async (id: string) => {
    setPartnerTransactions((prev) => prev.filter((t) => t.id !== id));

    const { db, isConfigured } = initFirebase();
    if (isConfigured && db) {
      await deleteDoc(doc(db, 'partner_transactions', id));
    }
  };

  // Quotations CRUD
  const addQuotation = async (
    q: Omit<Quotation, 'id' | 'createdAt' | 'quotationNumber'> & { quotationNumber?: string }
  ): Promise<string> => {
    const id = genId('qtn');
    const quotationNumber = q.quotationNumber || `QTN-${String(quotations.length + 1).padStart(3, '0')}`;
    const newQuotation: Quotation = {
      ...q,
      id,
      quotationNumber,
      totalAmount: Math.max(0, roundMoney(q.totalAmount)),
      createdAt: new Date().toISOString(),
    };
    setQuotations((prev) => upsertItem(prev, newQuotation));

    const { db, isConfigured } = initFirebase();
    if (isConfigured && db) {
      await setDoc(doc(db, 'quotations', id), cleanForFirestore(newQuotation));
    }
    return id;
  };

  const updateQuotation = async (id: string, updates: Partial<Quotation>) => {
    setQuotations((prev) => prev.map((q) => (q.id === id ? { ...q, ...updates } : q)));

    const { db, isConfigured } = initFirebase();
    if (isConfigured && db) {
      await setDoc(doc(db, 'quotations', id), cleanForFirestore(updates), { merge: true });
    }
  };

  const deleteQuotation = async (id: string) => {
    setQuotations((prev) => prev.filter((q) => q.id !== id));

    const { db, isConfigured } = initFirebase();
    if (isConfigured && db) {
      await deleteDoc(doc(db, 'quotations', id));
    }
  };

  // Clear data utility
  const clearAllData = () => {
    if (currentUserRole !== 'Owner') {
      throw new Error('Access denied: Only Owners can reset organisation data.');
    }
    setAllProjects([]);
    setVendors([]);
    setVendorTransactions([]);
    setClientPayments([]);
    setProjectExpenses([]);
    setInternalTransactions([]);
    setDailyWages([]);
    setAppUsers([]);
    setPackages([]);
    setPartners([]);
    setPartnerTransactions([]);
    setQuotations([]);

    safeRemoveStorage(STORAGE_KEYS.PROJECTS);
    safeRemoveStorage(STORAGE_KEYS.VENDORS);
    safeRemoveStorage(STORAGE_KEYS.VENDOR_TX);
    safeRemoveStorage(STORAGE_KEYS.CLIENT_PAY);
    safeRemoveStorage(STORAGE_KEYS.PROJECT_EXP);
    safeRemoveStorage(STORAGE_KEYS.INTERNAL_TX);
    safeRemoveStorage(STORAGE_KEYS.DAILY_WAGES);
    safeRemoveStorage(STORAGE_KEYS.APP_USERS);
    safeRemoveStorage(STORAGE_KEYS.PACKAGES);
    safeRemoveStorage(STORAGE_KEYS.PARTNERS);
    safeRemoveStorage(STORAGE_KEYS.PARTNER_TX);
    safeRemoveStorage(STORAGE_KEYS.QUOTATIONS);
  };

  const exportBackupJSON = (): string => {
    const data = {
      exportDate: new Date().toISOString(),
      projects: allProjects,
      vendors,
      vendorTransactions,
      clientPayments,
      projectExpenses,
      internalTransactions,
      dailyWages,
      appUsers,
      partners,
      partnerTransactions,
      quotations,
    };
    return JSON.stringify(data, null, 2);
  };

  const importBackupJSON = (jsonStr: string): boolean => {
    try {
      const data = JSON.parse(jsonStr);
      if (data.projects) setAllProjects(data.projects);
      if (data.vendors) setVendors(data.vendors);
      if (data.vendorTransactions) setVendorTransactions(data.vendorTransactions);
      if (data.clientPayments) setClientPayments(data.clientPayments);
      if (data.projectExpenses) setProjectExpenses(data.projectExpenses);
      if (data.internalTransactions) setInternalTransactions(data.internalTransactions);
      if (data.dailyWages) setDailyWages(data.dailyWages);
      if (data.appUsers) setAppUsers(data.appUsers);
      if (data.partners) setPartners(data.partners);
      if (data.partnerTransactions) setPartnerTransactions(data.partnerTransactions);
      if (data.quotations) setQuotations(data.quotations);
      return true;
    } catch (e) {
      console.error('Import error:', e);
      return false;
    }
  };

  // Organization-Level Financial KPIs
  // Global Financial KPIs (strictly scoped to assigned projects for Incharge; organization-wide for Owner)
  const totalClientIncome = useMemo(() => {
    return visibleClientPayments.reduce((sum, p) => sum + (Number(p.amount) || 0), 0);
  }, [visibleClientPayments]);

  const totalVendorBilled = useMemo(() => {
    return visibleVendorTransactions.reduce((sum, v) => sum + (Number(v.totalAmount) || 0), 0);
  }, [visibleVendorTransactions]);

  const totalVendorPaid = useMemo(() => {
    return visibleVendorTransactions.reduce((sum, v) => sum + (Number(v.paidAmount) || 0), 0);
  }, [visibleVendorTransactions]);

  const totalVendorPending = useMemo(() => {
    return visibleVendorTransactions.reduce((sum, v) => sum + (Number(v.pendingAmount) || 0), 0);
  }, [visibleVendorTransactions]);

  // Direct Expenses KPIs: Only PAID amounts enter actual cash outflow expenses!
  // Unpaid/pending portions remain tracked as pending liability until paid.
  const totalDirectExpenses = useMemo(() => {
    return visibleProjectExpenses.reduce((sum, e) => sum + getExpenseAmounts(e).paid, 0);
  }, [visibleProjectExpenses]);

  const totalPendingDirectExpenses = useMemo(() => {
    return visibleProjectExpenses.reduce((sum, e) => sum + getExpenseAmounts(e).pending, 0);
  }, [visibleProjectExpenses]);

  // Wages KPIs:
  const totalPaidWages = useMemo(() => {
    return visibleDailyWages.reduce((sum, w) => sum + getWageAmounts(w).paid, 0);
  }, [visibleDailyWages]);

  const totalPendingWages = useMemo(() => {
    return visibleDailyWages.reduce((sum, w) => sum + getWageAmounts(w).pending, 0);
  }, [visibleDailyWages]);

  const totalWagesBilled = useMemo(() => {
    return totalPaidWages + totalPendingWages;
  }, [totalPaidWages, totalPendingWages]);

  // Overall Expenses = Direct Site Expenses (fuel, machinery - PAID only) + Vendor Expenses (payments made) + PAID Daily Wages!
  // Pending wages and unpaid expenses are tracked as liabilities and only enter expenses once marked Paid.
  const totalExpenses = useMemo(() => {
    return totalDirectExpenses + totalVendorPaid + totalPaidWages;
  }, [totalDirectExpenses, totalVendorPaid, totalPaidWages]);

  const netCashFlow = useMemo(() => {
    return totalClientIncome - totalExpenses;
  }, [totalClientIncome, totalExpenses]);

  const totalInternalTransfersVolume = useMemo(() => {
    return visibleInternalTransactions.reduce((sum, t) => sum + (Number(t.amount) || 0), 0);
  }, [visibleInternalTransactions]);

  const fetchCollectionPage = async <T extends { id: string }>({
    collectionName,
    pageSize = 10,
    cursor = null,
    orderByField = 'createdAt',
    whereEquals = [],
    fallbackItems,
    page,
  }: {
    collectionName: PaginatedCollectionName;
    pageSize?: number;
    cursor?: any;
    orderByField?: string;
    whereEquals?: Array<{ field: string; value: string }>;
    fallbackItems: T[];
    page: number;
  }): Promise<PaginatedPageResult<T>> => {
    const sliceFallback = (): PaginatedPageResult<T> => {
      const startIdx = Math.max(0, (page - 1) * pageSize);
      const sliced = fallbackItems.slice(startIdx, startIdx + pageSize);
      return {
        items: sliced,
        totalCount: fallbackItems.length,
        lastDoc: null,
        hasNextPage: startIdx + pageSize < fallbackItems.length,
      };
    };

    const { db, isConfigured } = initFirebase();
    if (!isConfigured || !db || !currentUser) {
      return sliceFallback();
    }

    try {
      const colRef = collection(db, collectionName);
      const whereConstraints: QueryConstraint[] = whereEquals.map((w) =>
        where(w.field, '==', w.value)
      );

      let totalCount = fallbackItems.length;
      try {
        const countSnap = await getCountFromServer(
          whereConstraints.length > 0 ? query(colRef, ...whereConstraints) : query(colRef)
        );
        totalCount = Math.max(countSnap.data().count, fallbackItems.length);
      } catch {
        totalCount = fallbackItems.length;
      }

      const pageConstraints: QueryConstraint[] = [
        ...whereConstraints,
        orderBy(orderByField, 'desc'),
        ...(cursor ? [startAfter(cursor)] : []),
        limit(pageSize),
      ];

      const snap = await getDocs(query(colRef, ...pageConstraints));
      const fetchedItems = snap.docs.map((d) => {
        const remote = { ...d.data(), id: d.id } as T;
        const localMatch = fallbackItems.find((item) => item.id === d.id);
        return localMatch || remote;
      });

      // Fallback cleanly if older legacy docs lack orderByField and caused empty page
      if (fetchedItems.length === 0 && fallbackItems.length > 0) {
        return sliceFallback();
      }

      const lastDoc = snap.docs.length > 0 ? snap.docs[snap.docs.length - 1] : null;
      return {
        items: fetchedItems,
        totalCount,
        lastDoc,
        hasNextPage: page * pageSize < totalCount && snap.docs.length === pageSize,
      };
    } catch (err: any) {
      // Gracefully fall back if a compound query needs a Firestore composite index not yet deployed
      if (err?.code !== 'failed-precondition') {
        console.warn(`Paginated fetch fallback for ${collectionName}:`, err?.message || err);
      }
      return sliceFallback();
    }
  };

  return (
    <DataContext.Provider
      value={{
        currentUser,
        currentUserRole,
        authLoading,
        dataLoading,
        login,
        register,
        logout,
        isFirebaseActive,
        firebaseError,
        refreshFirebase,

        projects,
        allProjects,
        vendors,
        vendorTransactions: visibleVendorTransactions,
        clientPayments: visibleClientPayments,
        projectExpenses: visibleProjectExpenses,
        internalTransactions: visibleInternalTransactions,
        dailyWages: visibleDailyWages,
        appUsers,
        packages: visiblePackages,
        partners,
        partnerTransactions,
        quotations,

        addProject,
        updateProject,
        deleteProject,

        addVendor,
        updateVendor,
        deleteVendor,

        addVendorTransaction,
        updateVendorTransaction,
        updateVendorTransactionPayment,
        deleteVendorTransactionPayment,
        markVendorTransactionPaid,
        markVendorTransactionClaimed,
        deleteVendorTransaction,

        addClientPayment,
        deleteClientPayment,

        addProjectExpense,
        updateProjectExpense,
        updateProjectExpenseStatus,
        updateProjectExpensePayment,
        deleteProjectExpensePayment,
        markProjectExpensePaid,
        markProjectExpenseClaimed,
        deleteProjectExpense,

        addInternalTransaction,
        deleteInternalTransaction,

        addDailyWageEntry,
        updateDailyWageEntry,
        updateDailyWageStatus,
        updateDailyWagePayment,
        deleteDailyWagePayment,
        markDailyWageClaimed,
        deleteDailyWageEntry,

        addBillingPackage,
        markPackagePaid,
        markPackageClaimed: markPackagePaid,
        deleteBillingPackage,

        addAppUser,
        deleteAppUser,

        addPartner,
        updatePartner,
        deletePartner,
        addPartnerTransaction,
        deletePartnerTransaction,

        addQuotation,
        updateQuotation,
        deleteQuotation,

        fetchCollectionPage,

        clearAllData,
        exportBackupJSON,
        importBackupJSON,

        totalClientIncome,
        totalVendorPaid,
        totalVendorBilled,
        totalVendorPending,
        totalDirectExpenses,
        totalPendingDirectExpenses,
        totalPaidWages,
        totalPendingWages,
        totalWagesBilled,
        totalExpenses,
        netCashFlow,
        totalInternalTransfersVolume,
      }}
    >
      {children}
    </DataContext.Provider>
  );
}

export function useData() {
  const context = useContext(DataContext);
  if (!context) {
    throw new Error('useData must be used within a DataProvider');
  }
  return context;
}

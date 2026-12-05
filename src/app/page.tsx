'use client';

import React, { useState } from 'react';
import { useData } from '@/lib/dataContext';
import { Sidebar } from '@/components/Sidebar';
import { DashboardView } from '@/components/DashboardView';
import { ProjectsView } from '@/components/ProjectsView';
import { VendorsView } from '@/components/VendorsView';
import { TransactionsLedgerView } from '@/components/TransactionsLedgerView';
import { ProjectDetailScreen } from '@/components/ProjectDetailScreen';
import { VendorDetailScreen } from '@/components/VendorDetailScreen';
import { NewProjectModal } from '@/components/NewProjectModal';
import { NewVendorModal } from '@/components/NewVendorModal';
import { ClientPaymentModal } from '@/components/ClientPaymentModal';
import { VendorTransactionModal } from '@/components/VendorTransactionModal';
import { ProjectExpenseModal } from '@/components/ProjectExpenseModal';
import { InternalTransferModal } from '@/components/InternalTransferModal';
import { PackagesView } from '@/components/PackagesView';
import { PartnersView } from '@/components/PartnersView';
import { PartnerDetailScreen } from '@/components/PartnerDetailScreen';
import { QuotationsView } from '@/components/QuotationsView';
import { UsersView } from '@/components/UsersView';
import { NewUserModal } from '@/components/NewUserModal';
import { AuthScreen } from '@/components/AuthScreen';
import { Partner, Project, Vendor } from '@/types';
import { Building2, Loader2, Menu, ArrowLeftRight, AlertTriangle, RefreshCw } from 'lucide-react';

export default function Home() {
  const { currentUser, authLoading, dataLoading, firebaseError, refreshFirebase, projects, partners, currentUserRole } = useData();

  // Active view tab
  const [activeTab, setActiveTab] = useState('dashboard');
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);

  // Currently opened project or partner screen
  const [selectedProjectId, setSelectedProjectId] = useState<string | null>(null);
  const selectedProject = selectedProjectId ? projects.find(p => p.id === selectedProjectId) || null : null;
  const [selectedPartnerId, setSelectedPartnerId] = useState<string | null>(null);
  const selectedPartner = selectedPartnerId ? partners.find(p => p.id === selectedPartnerId) || null : null;

  // Modal states
  const [isNewProjectOpen, setIsNewProjectOpen] = useState(false);
  const [isNewVendorOpen, setIsNewVendorOpen] = useState(false);
  const [isClientPaymentOpen, setIsClientPaymentOpen] = useState(false);
  const [isVendorTxOpen, setIsVendorTxOpen] = useState(false);
  const [isProjectExpenseOpen, setIsProjectExpenseOpen] = useState(false);
  const [isInternalTransferOpen, setIsInternalTransferOpen] = useState(false);
  const [isNewUserOpen, setIsNewUserOpen] = useState(false);

  // Pre-selected entity contexts for modals
  const [selectedVendor, setSelectedVendor] = useState<Vendor | null>(null);
  const [targetProjectId, setTargetProjectId] = useState<string | undefined>(undefined);
  const [targetVendorId, setTargetVendorId] = useState<string | undefined>(undefined);

  // Auth Loading Screen
  if (authLoading) {
    return (
      <div className="min-h-screen bg-slate-50 flex flex-col items-center justify-center space-y-4 p-4">
        <div className="w-16 h-16 rounded-2xl bg-white border border-amber-200 shadow-sm flex items-center justify-center animate-pulse p-2.5">
          <img src="/platform-icon.png" alt="CIVYX" className="w-full h-full object-contain" />
        </div>
        <div className="flex items-center space-x-2 text-slate-600 text-sm text-center">
          <Loader2 className="w-4 h-4 animate-spin text-amber-600 shrink-0" />
          <span>Initializing CIVYX Operations Portal...</span>
        </div>
      </div>
    );
  }

  // If not logged in, show Admin Authentication Screen
  if (!currentUser) {
    return <AuthScreen />;
  }

  // Wait for initial Firestore snapshot sync after sign-in so empty KPIs do not flash
  if (dataLoading) {
    return (
      <div className="min-h-screen bg-slate-50 flex flex-col items-center justify-center space-y-4 p-4">
        <div className="w-16 h-16 rounded-2xl bg-white border border-amber-200 shadow-sm flex items-center justify-center animate-pulse p-2.5">
          <img src="/platform-icon.png" alt="CIVYX" className="w-full h-full object-contain" />
        </div>
        <div className="flex items-center space-x-2 text-slate-600 text-sm text-center">
          <Loader2 className="w-4 h-4 animate-spin text-amber-600 shrink-0" />
          <span>Loading live CIVYX workspace data...</span>
        </div>
      </div>
    );
  }

  // Handlers to open modals with context
  const handleOpenClientPayment = (projId?: string) => {
    setTargetProjectId(projId);
    setIsClientPaymentOpen(true);
  };

  const handleOpenVendorTransaction = (vendId?: string, projId?: string) => {
    setTargetVendorId(vendId);
    setTargetProjectId(projId);
    setIsVendorTxOpen(true);
  };

  const handleOpenProjectExpense = (projId?: string) => {
    setTargetProjectId(projId);
    setIsProjectExpenseOpen(true);
  };

  const handleOpenInternalTransfer = (fromProjId?: string) => {
    setTargetProjectId(fromProjId);
    setIsInternalTransferOpen(true);
  };

  const handleTabChange = (tab: string) => {
    setSelectedProjectId(null); // When switching tabs, exit project screen
    setSelectedVendor(null);    // When switching tabs, exit vendor screen
    setSelectedPartnerId(null); // When switching tabs, exit partner screen
    setActiveTab(tab);
  };

  const currentHighlightTab = selectedProject || selectedVendor || selectedPartner ? '' : activeTab;
  const mobileTabs = [
    { id: 'dashboard', label: 'Dashboard' },
    { id: 'projects', label: 'Projects' },
    { id: 'vendors', label: 'Vendors' },
    { id: 'transactions', label: 'Ledger' },
    { id: 'packages', label: 'Packages' },
    { id: 'partners', label: 'Partners' },
    { id: 'quotations', label: 'Quotations' },
    ...(currentUserRole === 'Owner' ? [{ id: 'users', label: 'Team' }] : []),
  ];

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col lg:flex-row text-slate-900 overflow-x-clip">

      {/* Left-Side Navigation Sidebar (Drawer on Mobile, Sticky on Desktop) */}
      <Sidebar
        activeTab={currentHighlightTab}
        setActiveTab={handleTabChange}
        onOpenInternalTransfer={() => handleOpenInternalTransfer(selectedProject?.id)}
        isMobileOpen={isMobileMenuOpen}
        onCloseMobile={() => setIsMobileMenuOpen(false)}
      />

      {/* Mobile Top Menu Bar & Scrollable Tab Strip (hides sidebar on mobile until Menu tapped) */}
      <header className="lg:hidden sticky top-0 z-20 bg-white/95 backdrop-blur-md border-b border-slate-200 print:hidden">
        <div className="px-3.5 py-2.5 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5 min-w-0">
            <button
              type="button"
              onClick={() => setIsMobileMenuOpen((prev) => !prev)}
              className="p-2 rounded-xl border border-slate-200 bg-slate-50 hover:bg-slate-100 text-slate-700 active:scale-95 transition-all shrink-0"
              aria-label="Toggle navigation sidebar"
              aria-expanded={isMobileMenuOpen}
            >
              <Menu className="w-5 h-5" />
            </button>

            <div className="flex items-center gap-2 min-w-0">
              <div className="w-8 h-8 rounded-lg bg-white border border-slate-200 flex items-center justify-center shadow-xs p-1 shrink-0">
                <img src="/platform-icon.png" alt="CIVYX" className="w-full h-full object-contain" />
              </div>
              <div className="min-w-0">
                <div className="text-xs font-extrabold tracking-tight text-slate-900 truncate">
                  {selectedProject
                    ? selectedProject.name
                    : selectedVendor
                      ? selectedVendor.name
                      : selectedPartner
                        ? selectedPartner.name
                        : 'CIVYX'}
                </div>
                <div className="text-[10px] font-semibold text-slate-500 truncate">
                  {selectedProject
                    ? 'Project Ledger'
                    : selectedVendor
                      ? 'Vendor Profile'
                      : selectedPartner
                        ? 'Partner Profile'
                        : mobileTabs.find((t) => t.id === activeTab)?.label || 'Operations'}
                </div>
              </div>
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={() => handleOpenInternalTransfer(selectedProject?.id)}
              className="p-2 rounded-xl border border-purple-200 bg-purple-50 text-purple-700 hover:bg-purple-100 active:scale-95 transition-all"
              title="Internal Transfer"
              aria-label="Internal Transfer"
            >
              <ArrowLeftRight className="w-4 h-4" />
            </button>
            <span
              className={`text-[10px] font-bold uppercase px-2 py-1 rounded-lg border ${currentUserRole === 'Owner'
                ? 'bg-amber-50 text-amber-900 border-amber-200'
                : 'bg-blue-50 text-blue-800 border-blue-200'
                }`}
            >
              {currentUserRole}
            </span>
          </div>
        </div>

        {/* Scrollable Top Tab Bar for quick 1-tap switching on mobile */}
        <nav className="border-t border-slate-100 px-3 py-1.5 flex items-center gap-1.5 overflow-x-auto no-scrollbar">
          {mobileTabs.map((tab) => {
            const isActive = currentHighlightTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => handleTabChange(tab.id)}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold whitespace-nowrap transition-all shrink-0 ${isActive
                  ? 'bg-amber-500 text-slate-950 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100'
                  }`}
              >
                {tab.label}
              </button>
            );
          })}
        </nav>
      </header>

      {/* Main Content Area */}
      <div className="flex-1 flex flex-col min-w-0">

        {/* Content Container with Responsive Spacing */}
        <main className="flex-1 p-3.5 sm:p-6 lg:p-8 max-w-[1400px] w-full mx-auto space-y-5 sm:space-y-8 min-w-0">
          {firebaseError && (
            <div className="bg-rose-50 border border-rose-200 rounded-2xl p-3.5 sm:p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs text-rose-800">
              <div className="flex items-start sm:items-center gap-2.5">
                <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5 sm:mt-0" />
                <span>{firebaseError}</span>
              </div>
              <button
                type="button"
                onClick={refreshFirebase}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-white hover:bg-rose-100 text-rose-700 border border-rose-300 rounded-lg font-bold shrink-0 self-start sm:self-auto"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                <span>Retry Sync</span>
              </button>
            </div>
          )}
          {/* If a project is clicked, take inside the project as a full screen! */}
          {selectedProject ? (
            <ProjectDetailScreen
              project={selectedProject}
              onBack={() => setSelectedProjectId(null)}
              onOpenClientPayment={handleOpenClientPayment}
              onOpenProjectExpense={handleOpenProjectExpense}
              onOpenVendorTransaction={handleOpenVendorTransaction}
              onOpenInternalTransfer={handleOpenInternalTransfer}
            />
          ) : selectedVendor ? (
            <VendorDetailScreen
              vendor={selectedVendor}
              onBack={() => setSelectedVendor(null)}
              onOpenVendorTransaction={handleOpenVendorTransaction}
            />
          ) : selectedPartner ? (
            <PartnerDetailScreen
              partner={selectedPartner}
              onBack={() => setSelectedPartnerId(null)}
            />
          ) : (
            <>
              {activeTab === 'dashboard' && (
                <DashboardView
                  onOpenNewProject={() => setIsNewProjectOpen(true)}
                  onOpenClientPayment={handleOpenClientPayment}
                  onOpenVendorTransaction={handleOpenVendorTransaction}
                  onOpenProjectExpense={handleOpenProjectExpense}
                  onOpenInternalTransfer={() => handleOpenInternalTransfer()}
                  onSelectProject={(p) => setSelectedProjectId(p.id)}
                  setActiveTab={handleTabChange}
                />
              )}

              {activeTab === 'projects' && (
                <ProjectsView
                  onOpenNewProject={() => setIsNewProjectOpen(true)}
                  onSelectProject={(p) => setSelectedProjectId(p.id)}
                  onOpenClientPayment={handleOpenClientPayment}
                  onOpenProjectExpense={handleOpenProjectExpense}
                  onOpenVendorTransaction={handleOpenVendorTransaction}
                />
              )}

              {activeTab === 'packages' && (
                <PackagesView />
              )}

              {activeTab === 'partners' && (
                <PartnersView onSelectPartner={(p) => setSelectedPartnerId(p.id)} />
              )}

              {activeTab === 'quotations' && (
                <QuotationsView />
              )}

              {activeTab === 'vendors' && (
                <VendorsView
                  onOpenNewVendor={() => setIsNewVendorOpen(true)}
                  onOpenVendorTransaction={handleOpenVendorTransaction}
                  onSelectVendor={(v) => setSelectedVendor(v)}
                />
              )}

              {activeTab === 'transactions' && (
                <TransactionsLedgerView />
              )}

              {activeTab === 'users' && currentUserRole === 'Owner' && (
                <UsersView
                  onOpenNewUser={() => setIsNewUserOpen(true)}
                />
              )}
            </>
          )}
        </main>
      </div>

      {/* --- MODALS --- */}
      {isNewProjectOpen && currentUserRole === 'Owner' && (
        <NewProjectModal onClose={() => setIsNewProjectOpen(false)} />
      )}

      {isNewVendorOpen && currentUserRole === 'Owner' && (
        <NewVendorModal onClose={() => setIsNewVendorOpen(false)} />
      )}

      {isClientPaymentOpen && (
        <ClientPaymentModal
          initialProjectId={targetProjectId}
          onClose={() => {
            setIsClientPaymentOpen(false);
            setTargetProjectId(undefined);
          }}
        />
      )}

      {isVendorTxOpen && (
        <VendorTransactionModal
          initialVendorId={targetVendorId}
          initialProjectId={targetProjectId}
          onClose={() => {
            setIsVendorTxOpen(false);
            setTargetVendorId(undefined);
            setTargetProjectId(undefined);
          }}
        />
      )}

      {isProjectExpenseOpen && (
        <ProjectExpenseModal
          initialProjectId={targetProjectId}
          onClose={() => {
            setIsProjectExpenseOpen(false);
            setTargetProjectId(undefined);
          }}
        />
      )}

      {isInternalTransferOpen && (
        <InternalTransferModal
          initialFromProjectId={targetProjectId}
          onClose={() => {
            setIsInternalTransferOpen(false);
            setTargetProjectId(undefined);
          }}
        />
      )}

      {isNewUserOpen && currentUserRole === 'Owner' && (
        <NewUserModal onClose={() => setIsNewUserOpen(false)} />
      )}
    </div>
  );
}

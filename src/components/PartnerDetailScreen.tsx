'use client';

import React, { useMemo, useState } from 'react';
import { Partner, PartnerTransaction } from '@/types';
import { useData } from '@/lib/dataContext';
import { formatCurrency, formatDate } from '@/lib/utils';
import { ConfirmDeleteModal } from '@/components/ConfirmDeleteModal';
import { usePaginatedData } from '@/lib/usePaginatedData';
import { PaginationControls } from '@/components/PaginationControls';
import {
  ArrowLeft,
  ArrowDownLeft,
  ArrowUpRight,
  Calendar,
  Edit3,
  FolderKanban,
  Handshake,
  IndianRupee,
  Loader2,
  Phone,
  Plus,
  Search,
  Trash2,
  Wallet,
  X,
} from 'lucide-react';

interface PartnerDetailScreenProps {
  partner: Partner;
  onBack: () => void;
}

export const PartnerDetailScreen: React.FC<PartnerDetailScreenProps> = ({ partner, onBack }) => {
  const {
    partners,
    projects,
    partnerTransactions,
    addPartnerTransaction,
    deletePartnerTransaction,
    updatePartner,
    deletePartner,
  } = useData();

  const livePartner = partners.find((p) => p.id === partner.id) || partner;

  // Filters
  const [typeFilter, setTypeFilter] = useState<'all' | 'income' | 'spending'>('all');
  const [searchQuery, setSearchQuery] = useState('');

  // Add Transaction Modal state
  const [isAddTxOpen, setIsAddTxOpen] = useState(false);
  const [projectMode, setProjectMode] = useState<'existing' | 'custom'>(
    projects.length > 0 ? 'existing' : 'custom'
  );
  const [selectedProjectId, setSelectedProjectId] = useState<string>(projects[0]?.id || '');
  const [customProjectName, setCustomProjectName] = useState('');
  const [txDate, setTxDate] = useState(new Date().toISOString().split('T')[0]);
  const [txType, setTxType] = useState<'income' | 'spending'>('income');
  const [txAmount, setTxAmount] = useState('');
  const [txNotes, setTxNotes] = useState('');
  const [txError, setTxError] = useState('');
  const [txLoading, setTxLoading] = useState(false);

  // Edit Partner Profile Modal state
  const [isEditProfileOpen, setIsEditProfileOpen] = useState(false);
  const [editName, setEditName] = useState(livePartner.name);
  const [editPhone, setEditPhone] = useState(livePartner.phone || '');
  const [editNotes, setEditNotes] = useState(livePartner.notes || '');
  const [editError, setEditError] = useState('');
  const [editLoading, setEditLoading] = useState(false);

  // Delete confirmation modals
  const [deleteTxTarget, setDeleteTxTarget] = useState<PartnerTransaction | null>(null);
  const [isDeletePartnerOpen, setIsDeletePartnerOpen] = useState(false);

  const partnerTxs = useMemo(() => {
    return partnerTransactions
      .filter((t) => t.partnerId === livePartner.id)
      .sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());
  }, [partnerTransactions, livePartner.id]);

  const kpis = useMemo(() => {
    let incomeTotal = 0;
    let incomeCount = 0;
    let spentTotal = 0;
    let spentCount = 0;

    for (const tx of partnerTxs) {
      const amt = Number(tx.amount) || 0;
      if (tx.type === 'income') {
        incomeTotal += amt;
        incomeCount += 1;
      } else {
        spentTotal += amt;
        spentCount += 1;
      }
    }

    return {
      incomeTotal,
      incomeCount,
      spentTotal,
      spentCount,
      balanceHeld: incomeTotal - spentTotal,
    };
  }, [partnerTxs]);

  const filteredTxs = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return partnerTxs.filter((tx) => {
      const matchesType = typeFilter === 'all' || tx.type === typeFilter;
      const matchesSearch =
        !q ||
        tx.projectName.toLowerCase().includes(q) ||
        (tx.notes || '').toLowerCase().includes(q);
      return matchesType && matchesSearch;
    });
  }, [partnerTxs, typeFilter, searchQuery]);

  const isSearchActive = searchQuery.trim().length > 0;
  const {
    paginatedItems: paginatedTxs,
    currentPage,
    setCurrentPage,
    totalItems,
    loading: paginationLoading,
    showPagination,
  } = usePaginatedData({
    items: filteredTxs,
    isSearchActive,
    collectionName: 'partner_transactions',
    orderByField: 'createdAt',
    whereEquals: [{ field: 'partnerId', value: livePartner.id }],
    useRemotePagination: typeFilter === 'all',
    pageSize: 10,
    resetKey: `${livePartner.id}:${typeFilter}`,
  });

  const openAddTxModal = () => {
    setProjectMode(projects.length > 0 ? 'existing' : 'custom');
    setSelectedProjectId(projects[0]?.id || '');
    setCustomProjectName('');
    setTxDate(new Date().toISOString().split('T')[0]);
    setTxType('income');
    setTxAmount('');
    setTxNotes('');
    setTxError('');
    setIsAddTxOpen(true);
  };

  const handleSaveTransaction = async (e: React.FormEvent) => {
    e.preventDefault();
    setTxError('');

    let resolvedProjectId: string | undefined;
    let resolvedProjectName = '';

    if (projectMode === 'existing' && projects.length > 0) {
      const found = projects.find((p) => p.id === selectedProjectId);
      if (!found) {
        setTxError('Please select a project.');
        return;
      }
      resolvedProjectId = found.id;
      resolvedProjectName = found.name;
    } else {
      resolvedProjectName = customProjectName.trim();
      if (!resolvedProjectName) {
        setTxError('Please enter a project name.');
        return;
      }
    }

    if (!txDate) {
      setTxError('Please choose a transaction date.');
      return;
    }

    const parsedAmount = Number(txAmount);
    if (!Number.isFinite(parsedAmount) || parsedAmount <= 0) {
      setTxError('Please enter a valid transaction amount greater than zero.');
      return;
    }

    try {
      setTxLoading(true);
      await addPartnerTransaction({
        partnerId: livePartner.id,
        projectId: resolvedProjectId,
        projectName: resolvedProjectName,
        date: txDate,
        type: txType,
        amount: parsedAmount,
        notes: txNotes.trim() || undefined,
      });
      setIsAddTxOpen(false);
    } catch (err) {
      console.error('Failed to save partner transaction:', err);
      setTxError('Failed to save transaction. Please try again.');
    } finally {
      setTxLoading(false);
    }
  };

  const openEditProfileModal = () => {
    setEditName(livePartner.name);
    setEditPhone(livePartner.phone || '');
    setEditNotes(livePartner.notes || '');
    setEditError('');
    setIsEditProfileOpen(true);
  };

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setEditError('');

    if (!editName.trim()) {
      setEditError('Partner name is required.');
      return;
    }

    try {
      setEditLoading(true);
      await updatePartner(livePartner.id, {
        name: editName.trim(),
        phone: editPhone.trim(),
        notes: editNotes.trim() || undefined,
      });
      setIsEditProfileOpen(false);
    } catch (err) {
      console.error('Failed to update partner profile:', err);
      setEditError('Failed to update partner profile. Please try again.');
    } finally {
      setEditLoading(false);
    }
  };

  const handleDeletePartner = async () => {
    await deletePartner(livePartner.id);
    onBack();
  };

  return (
    <div className="space-y-6 animate-in fade-in duration-150">
      {/* Top Action Bar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <button
          type="button"
          onClick={onBack}
          className="inline-flex items-center space-x-2 text-xs font-semibold text-slate-600 hover:text-slate-900 px-3 py-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 shadow-xs transition-all self-start"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          <span>Back to Partners</span>
        </button>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={openEditProfileModal}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700 shadow-xs transition-all"
          >
            <Edit3 className="w-3.5 h-3.5 text-slate-500" />
            <span>Edit Profile</span>
          </button>

          <button
            type="button"
            onClick={() => setIsDeletePartnerOpen(true)}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-rose-200 bg-rose-50 hover:bg-rose-100 text-xs font-semibold text-rose-700 transition-all"
          >
            <Trash2 className="w-3.5 h-3.5" />
            <span>Delete Partner</span>
          </button>

          <button
            type="button"
            onClick={openAddTxModal}
            className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-lg bg-amber-500 hover:bg-amber-600 text-slate-950 font-bold text-xs shadow-sm transition-all active:scale-95"
          >
            <Plus className="w-4 h-4 stroke-[2.5]" />
            <span>Add Transaction</span>
          </button>
        </div>
      </div>

      {/* Partner Identity Header & 3 KPIs */}
      <div className="bg-white border border-slate-200 rounded-2xl p-5 sm:p-6 shadow-sm space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-start gap-3.5 min-w-0">
            <div className="w-12 h-12 rounded-2xl bg-amber-100 border border-amber-200 text-amber-700 flex items-center justify-center shrink-0">
              <Handshake className="w-6 h-6" />
            </div>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h1 className="text-xl sm:text-2xl font-extrabold text-slate-900 tracking-tight truncate">
                  {livePartner.name}
                </h1>
                <span className="text-[11px] font-bold px-2.5 py-0.5 rounded-full bg-slate-100 text-slate-600 border border-slate-200">
                  Partner Profile
                </span>
              </div>
              <div className="flex flex-wrap items-center gap-x-4 gap-y-1 mt-1 text-xs text-slate-500">
                {livePartner.phone && (
                  <span className="inline-flex items-center gap-1.5 font-medium text-slate-700">
                    <Phone className="w-3.5 h-3.5 text-slate-400" />
                    {livePartner.phone}
                  </span>
                )}
                <span>{partnerTxs.length} total transaction{partnerTxs.length === 1 ? '' : 's'}</span>
              </div>
              {livePartner.notes && (
                <p className="text-xs text-slate-500 mt-1.5">{livePartner.notes}</p>
              )}
            </div>
          </div>
        </div>

        {/* KPI Cards: Income Got, Total Spent, Balance Held */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <div className="bg-emerald-50/70 border border-emerald-200 rounded-2xl p-4 sm:p-5">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-bold uppercase tracking-wider text-emerald-700">
                Total Income Got
              </span>
              <span className="p-1.5 rounded-lg bg-emerald-100 text-emerald-700">
                <ArrowDownLeft className="w-4 h-4" />
              </span>
            </div>
            <div className="text-2xl sm:text-3xl font-black text-emerald-800 mt-2">
              {formatCurrency(kpis.incomeTotal)}
            </div>
            <p className="text-[11px] text-emerald-700/80 mt-1 font-medium">
              {kpis.incomeCount} income entr{kpis.incomeCount === 1 ? 'y' : 'ies'} recorded
            </p>
          </div>

          <div className="bg-rose-50/70 border border-rose-200 rounded-2xl p-4 sm:p-5">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-bold uppercase tracking-wider text-rose-700">
                Total Spent
              </span>
              <span className="p-1.5 rounded-lg bg-rose-100 text-rose-700">
                <ArrowUpRight className="w-4 h-4" />
              </span>
            </div>
            <div className="text-2xl sm:text-3xl font-black text-rose-800 mt-2">
              {formatCurrency(kpis.spentTotal)}
            </div>
            <p className="text-[11px] text-rose-700/80 mt-1 font-medium">
              {kpis.spentCount} spending entr{kpis.spentCount === 1 ? 'y' : 'ies'} recorded
            </p>
          </div>

          <div
            className={`rounded-2xl p-4 sm:p-5 border ${
              kpis.balanceHeld >= 0
                ? 'bg-amber-50/80 border-amber-200'
                : 'bg-rose-50/80 border-rose-300'
            }`}
          >
            <div className="flex items-center justify-between">
              <span
                className={`text-[11px] font-bold uppercase tracking-wider ${
                  kpis.balanceHeld >= 0 ? 'text-amber-800' : 'text-rose-800'
                }`}
              >
                Balance Held
              </span>
              <span
                className={`p-1.5 rounded-lg ${
                  kpis.balanceHeld >= 0
                    ? 'bg-amber-100 text-amber-800'
                    : 'bg-rose-100 text-rose-700'
                }`}
              >
                <Wallet className="w-4 h-4" />
              </span>
            </div>
            <div
              className={`text-2xl sm:text-3xl font-black mt-2 ${
                kpis.balanceHeld >= 0 ? 'text-slate-900' : 'text-rose-700'
              }`}
            >
              {formatCurrency(kpis.balanceHeld)}
            </div>
            <p className="text-[11px] text-slate-600 mt-1 font-medium">
              Income Got ({formatCurrency(kpis.incomeTotal)}) − Spent ({formatCurrency(kpis.spentTotal)})
            </p>
          </div>
        </div>
      </div>

      {/* Transactions Section */}
      <div className="bg-white border border-slate-200 rounded-2xl shadow-sm overflow-hidden">
        <div className="p-4 sm:p-5 border-b border-slate-100 flex flex-col md:flex-row md:items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-bold text-slate-900">Partner Transactions Ledger</h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Project-wise income received and spending entries for {livePartner.name}
            </p>
          </div>

          <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5">
            <div className="inline-flex bg-slate-100 p-1 rounded-xl border border-slate-200">
              {(['all', 'income', 'spending'] as const).map((tab) => (
                <button
                  key={tab}
                  type="button"
                  onClick={() => setTypeFilter(tab)}
                  className={`px-3 py-1 rounded-lg text-xs font-bold capitalize transition-all ${
                    typeFilter === tab
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-500 hover:text-slate-900'
                  }`}
                >
                  {tab}
                </button>
              ))}
            </div>

            <div className="relative">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                placeholder="Search project or notes..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="w-full sm:w-56 bg-slate-50 border border-slate-200 rounded-xl pl-8 pr-3 py-1.5 text-xs text-slate-900 placeholder-slate-400 focus:outline-none focus:border-amber-500"
              />
            </div>
          </div>
        </div>

        {filteredTxs.length === 0 ? (
          <div className="p-10 text-center space-y-3">
            <div className="w-12 h-12 rounded-2xl bg-slate-100 text-slate-400 flex items-center justify-center mx-auto">
              <IndianRupee className="w-6 h-6" />
            </div>
            <div>
              <p className="text-sm font-bold text-slate-800">
                {partnerTxs.length === 0
                  ? 'No transactions recorded yet'
                  : 'No transactions match this filter'}
              </p>
              <p className="text-xs text-slate-500 mt-1">
                {partnerTxs.length === 0
                  ? 'Click "Add Transaction" to record project income or spending for this partner.'
                  : 'Try switching the filter or clearing your search query.'}
              </p>
            </div>
            {partnerTxs.length === 0 && (
              <button
                type="button"
                onClick={openAddTxModal}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-amber-500 hover:bg-amber-600 text-slate-950 font-bold text-xs shadow-sm transition-all"
              >
                <Plus className="w-4 h-4 stroke-[2.5]" />
                <span>Add First Transaction</span>
              </button>
            )}
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse min-w-[640px]">
              <thead>
                <tr className="border-b border-slate-100 bg-slate-50/70 text-[11px] font-bold uppercase tracking-wider text-slate-500">
                  <th className="py-3 px-4">Date</th>
                  <th className="py-3 px-4">Project Name</th>
                  <th className="py-3 px-4">Type</th>
                  <th className="py-3 px-4">Notes</th>
                  <th className="py-3 px-4 text-right">Amount</th>
                  <th className="py-3 px-4 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-xs">
                {paginatedTxs.map((tx) => {
                  const isIncome = tx.type === 'income';
                  return (
                    <tr key={tx.id} className="hover:bg-slate-50/70 transition-colors">
                      <td className="py-3.5 px-4 whitespace-nowrap text-slate-600 font-medium">
                        {formatDate(tx.date)}
                      </td>
                      <td className="py-3.5 px-4 font-bold text-slate-900">
                        {tx.projectName}
                      </td>
                      <td className="py-3.5 px-4 whitespace-nowrap">
                        <span
                          className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold border ${
                            isIncome
                              ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                              : 'bg-rose-50 text-rose-700 border-rose-200'
                          }`}
                        >
                          {isIncome ? (
                            <ArrowDownLeft className="w-3 h-3" />
                          ) : (
                            <ArrowUpRight className="w-3 h-3" />
                          )}
                          {isIncome ? 'Income' : 'Spending'}
                        </span>
                      </td>
                      <td className="py-3.5 px-4 text-slate-500 max-w-xs truncate">
                        {tx.notes || '—'}
                      </td>
                      <td
                        className={`py-3.5 px-4 text-right font-extrabold whitespace-nowrap ${
                          isIncome ? 'text-emerald-700' : 'text-rose-700'
                        }`}
                      >
                        {isIncome ? '+' : '-'}
                        {formatCurrency(tx.amount)}
                      </td>
                      <td className="py-3.5 px-4 text-right whitespace-nowrap">
                        <button
                          type="button"
                          onClick={() => setDeleteTxTarget(tx)}
                          className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 transition-colors"
                          title="Delete Transaction"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
            {showPagination && (
              <div className="p-3 border-t border-slate-200 bg-slate-50/40">
                <PaginationControls
                  currentPage={currentPage}
                  totalItems={totalItems}
                  pageSize={10}
                  loading={paginationLoading}
                  itemLabel="transactions"
                  onPageChange={setCurrentPage}
                />
              </div>
            )}
          </div>
        )}
      </div>

      {/* Add Partner Transaction Modal */}
      {isAddTxOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-sm animate-in fade-in duration-150 overflow-y-auto">
          <div className="bg-white border border-slate-200 rounded-2xl w-full max-w-md shadow-2xl overflow-hidden my-auto text-slate-900 animate-in zoom-in-95 duration-150">
            <div className="flex items-center justify-between p-5 border-b border-slate-100 bg-slate-50/70">
              <div className="flex items-center space-x-2.5">
                <div className="p-2 rounded-lg bg-amber-100 text-amber-700">
                  <IndianRupee className="w-4 h-4" />
                </div>
                <div>
                  <h2 className="text-base font-bold text-slate-900">Add Partner Transaction</h2>
                  <p className="text-[11px] text-slate-500">For {livePartner.name}</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setIsAddTxOpen(false)}
                className="p-1.5 text-slate-400 hover:text-slate-700 rounded-lg hover:bg-slate-100 transition-colors"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSaveTransaction} className="p-5 space-y-4">
              {txError && (
                <div className="p-3 bg-rose-50 border border-rose-200 rounded-lg text-rose-700 text-xs font-medium">
                  {txError}
                </div>
              )}

              {/* Income / Spending Selector */}
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  Transaction Type *
                </label>
                <div className="grid grid-cols-2 gap-2.5">
                  <button
                    type="button"
                    onClick={() => setTxType('income')}
                    className={`flex items-center justify-center gap-1.5 py-2.5 px-3 rounded-xl border text-xs font-bold transition-all ${
                      txType === 'income'
                        ? 'bg-emerald-600 text-white border-emerald-600 shadow-sm'
                        : 'bg-slate-50 text-slate-600 border-slate-200 hover:bg-slate-100'
                    }`}
                  >
                    <ArrowDownLeft className="w-4 h-4" />
                    <span>Income</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setTxType('spending')}
                    className={`flex items-center justify-center gap-1.5 py-2.5 px-3 rounded-xl border text-xs font-bold transition-all ${
                      txType === 'spending'
                        ? 'bg-rose-600 text-white border-rose-600 shadow-sm'
                        : 'bg-slate-50 text-slate-600 border-slate-200 hover:bg-slate-100'
                    }`}
                  >
                    <ArrowUpRight className="w-4 h-4" />
                    <span>Spending</span>
                  </button>
                </div>
              </div>

              {/* Project Name */}
              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <label className="block text-xs font-semibold text-slate-700">
                    Project Name *
                  </label>
                  {projects.length > 0 && (
                    <button
                      type="button"
                      onClick={() =>
                        setProjectMode((prev) => (prev === 'existing' ? 'custom' : 'existing'))
                      }
                      className="text-[11px] font-semibold text-amber-700 hover:text-amber-800 underline"
                    >
                      {projectMode === 'existing' ? 'Type custom name' : 'Select existing project'}
                    </button>
                  )}
                </div>

                {projectMode === 'existing' && projects.length > 0 ? (
                  <div className="relative">
                    <FolderKanban className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                    <select
                      value={selectedProjectId}
                      onChange={(e) => setSelectedProjectId(e.target.value)}
                      className="w-full bg-slate-50 border border-slate-200 rounded-xl pl-9 pr-3 py-2 text-sm text-slate-900 focus:outline-none focus:border-amber-500"
                    >
                      {projects.map((p) => (
                        <option key={p.id} value={p.id}>
                          {p.name}
                        </option>
                      ))}
                    </select>
                  </div>
                ) : (
                  <div className="relative">
                    <FolderKanban className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      required
                      placeholder="Enter project name"
                      value={customProjectName}
                      onChange={(e) => setCustomProjectName(e.target.value)}
                      className="w-full bg-slate-50 border border-slate-200 rounded-xl pl-9 pr-3 py-2 text-sm text-slate-900 placeholder-slate-400 focus:outline-none focus:border-amber-500"
                    />
                  </div>
                )}
              </div>

              {/* Date & Amount */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                    Date of Transaction *
                  </label>
                  <div className="relative">
                    <Calendar className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      type="date"
                      required
                      value={txDate}
                      onChange={(e) => setTxDate(e.target.value)}
                      className="w-full bg-slate-50 border border-slate-200 rounded-xl pl-9 pr-3 py-2 text-sm text-slate-900 focus:outline-none focus:border-amber-500"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                    Amount (₹) *
                  </label>
                  <div className="relative">
                    <IndianRupee className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      type="number"
                      required
                      min="0.01"
                      step="any"
                      placeholder="0.00"
                      value={txAmount}
                      onChange={(e) => setTxAmount(e.target.value)}
                      className="w-full bg-slate-50 border border-slate-200 rounded-xl pl-9 pr-3 py-2 text-sm text-slate-900 placeholder-slate-400 focus:outline-none focus:border-amber-500"
                    />
                  </div>
                </div>
              </div>

              {/* Notes */}
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  Notes (Optional)
                </label>
                <input
                  type="text"
                  placeholder="e.g. Received advance for slab casting"
                  value={txNotes}
                  onChange={(e) => setTxNotes(e.target.value)}
                  className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3.5 py-2 text-sm text-slate-900 placeholder-slate-400 focus:outline-none focus:border-amber-500"
                />
              </div>

              <div className="pt-2 flex items-center justify-end gap-2.5">
                <button
                  type="button"
                  onClick={() => setIsAddTxOpen(false)}
                  className="px-4 py-2 rounded-xl border border-slate-200 text-xs font-semibold text-slate-600 hover:bg-slate-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={txLoading}
                  className="inline-flex items-center gap-1.5 px-5 py-2 rounded-xl bg-amber-500 hover:bg-amber-600 text-slate-950 font-bold text-xs shadow-sm disabled:opacity-60"
                >
                  {txLoading && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                  <span>Save Transaction</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Edit Partner Profile Modal */}
      {isEditProfileOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-sm animate-in fade-in duration-150">
          <div className="bg-white border border-slate-200 rounded-2xl w-full max-w-md shadow-2xl overflow-hidden my-auto text-slate-900 animate-in zoom-in-95 duration-150">
            <div className="flex items-center justify-between p-5 border-b border-slate-100 bg-slate-50/70">
              <h2 className="text-base font-bold text-slate-900">Edit Partner Profile</h2>
              <button
                type="button"
                onClick={() => setIsEditProfileOpen(false)}
                className="p-1.5 text-slate-400 hover:text-slate-700 rounded-lg hover:bg-slate-100"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSaveProfile} className="p-5 space-y-4">
              {editError && (
                <div className="p-3 bg-rose-50 border border-rose-200 rounded-lg text-rose-700 text-xs font-medium">
                  {editError}
                </div>
              )}

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  Partner Name *
                </label>
                <input
                  type="text"
                  required
                  value={editName}
                  onChange={(e) => setEditName(e.target.value)}
                  className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3.5 py-2 text-sm text-slate-900 focus:outline-none focus:border-amber-500"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  Contact Number (Optional)
                </label>
                <input
                  type="tel"
                  placeholder="e.g. +91 98765 43210"
                  value={editPhone}
                  onChange={(e) => setEditPhone(e.target.value)}
                  className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3.5 py-2 text-sm text-slate-900 placeholder-slate-400 focus:outline-none focus:border-amber-500"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  Notes (Optional)
                </label>
                <input
                  type="text"
                  value={editNotes}
                  onChange={(e) => setEditNotes(e.target.value)}
                  className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3.5 py-2 text-sm text-slate-900 focus:outline-none focus:border-amber-500"
                />
              </div>

              <div className="pt-2 flex items-center justify-end gap-2.5">
                <button
                  type="button"
                  onClick={() => setIsEditProfileOpen(false)}
                  className="px-4 py-2 rounded-xl border border-slate-200 text-xs font-semibold text-slate-600 hover:bg-slate-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={editLoading}
                  className="inline-flex items-center gap-1.5 px-5 py-2 rounded-xl bg-amber-500 hover:bg-amber-600 text-slate-950 font-bold text-xs shadow-sm disabled:opacity-60"
                >
                  {editLoading && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                  <span>Save Changes</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Confirm Delete Transaction */}
      <ConfirmDeleteModal
        isOpen={Boolean(deleteTxTarget)}
        title="Delete Partner Transaction?"
        itemName={
          deleteTxTarget
            ? `${deleteTxTarget.projectName} (${formatCurrency(deleteTxTarget.amount)})`
            : undefined
        }
        description="This partner transaction will be permanently deleted and balances will recalculate automatically."
        onConfirm={async () => {
          if (deleteTxTarget) {
            await deletePartnerTransaction(deleteTxTarget.id);
          }
        }}
        onClose={() => setDeleteTxTarget(null)}
      />

      {/* Confirm Delete Partner */}
      <ConfirmDeleteModal
        isOpen={isDeletePartnerOpen}
        title="Delete Partner Profile?"
        itemName={livePartner.name}
        description="Deleting this partner profile will also remove all recorded transactions for this partner."
        onConfirm={handleDeletePartner}
        onClose={() => setIsDeletePartnerOpen(false)}
      />
    </div>
  );
};

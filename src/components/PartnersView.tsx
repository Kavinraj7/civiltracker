'use client';

import React, { useMemo, useState } from 'react';
import { Partner } from '@/types';
import { useData } from '@/lib/dataContext';
import { formatCurrency } from '@/lib/utils';
import { ConfirmDeleteModal } from '@/components/ConfirmDeleteModal';
import { usePaginatedData } from '@/lib/usePaginatedData';
import { PaginationControls } from '@/components/PaginationControls';
import {
  ArrowDownLeft,
  ArrowRight,
  ArrowUpRight,
  Handshake,
  Loader2,
  Phone,
  Plus,
  Search,
  Trash2,
  UserPlus,
  Wallet,
  X,
} from 'lucide-react';

interface PartnersViewProps {
  onSelectPartner: (partner: Partner) => void;
}

export const PartnersView: React.FC<PartnersViewProps> = ({ onSelectPartner }) => {
  const { partners, partnerTransactions, addPartner, deletePartner } = useData();

  const [searchQuery, setSearchQuery] = useState('');
  const [isCreateOpen, setIsCreateOpen] = useState(false);
  const [partnerName, setPartnerName] = useState('');
  const [partnerPhone, setPartnerPhone] = useState('');
  const [partnerNotes, setPartnerNotes] = useState('');
  const [formError, setFormError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const [deleteTarget, setDeleteTarget] = useState<Partner | null>(null);

  const partnerStats = useMemo(() => {
    const map: Record<
      string,
      { income: number; spending: number; balance: number; txCount: number }
    > = {};

    for (const p of partners) {
      map[p.id] = { income: 0, spending: 0, balance: 0, txCount: 0 };
    }

    for (const tx of partnerTransactions) {
      if (!map[tx.partnerId]) {
        map[tx.partnerId] = { income: 0, spending: 0, balance: 0, txCount: 0 };
      }
      const amt = Number(tx.amount) || 0;
      if (tx.type === 'income') {
        map[tx.partnerId].income += amt;
      } else {
        map[tx.partnerId].spending += amt;
      }
      map[tx.partnerId].txCount += 1;
      map[tx.partnerId].balance =
        map[tx.partnerId].income - map[tx.partnerId].spending;
    }

    return map;
  }, [partners, partnerTransactions]);

  const overallKpis = useMemo(() => {
    let totalIncome = 0;
    let totalSpent = 0;

    for (const tx of partnerTransactions) {
      const amt = Number(tx.amount) || 0;
      if (tx.type === 'income') {
        totalIncome += amt;
      } else {
        totalSpent += amt;
      }
    }

    return {
      totalPartners: partners.length,
      totalIncome,
      totalSpent,
      netBalanceHeld: totalIncome - totalSpent,
    };
  }, [partners.length, partnerTransactions]);

  const filteredPartners = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return partners.filter(
      (p) =>
        !q ||
        p.name.toLowerCase().includes(q) ||
        (p.phone || '').toLowerCase().includes(q) ||
        (p.notes || '').toLowerCase().includes(q)
    );
  }, [partners, searchQuery]);

  const isSearchActive = searchQuery.trim().length > 0;
  const {
    paginatedItems: paginatedPartners,
    currentPage,
    setCurrentPage,
    totalItems,
    loading: paginationLoading,
    showPagination,
  } = usePaginatedData({
    items: filteredPartners,
    isSearchActive,
    collectionName: 'partners',
    orderByField: 'createdAt',
    useRemotePagination: true,
    pageSize: 10,
  });

  const openCreateModal = () => {
    setPartnerName('');
    setPartnerPhone('');
    setPartnerNotes('');
    setFormError('');
    setIsCreateOpen(true);
  };

  const handleCreatePartner = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError('');

    if (!partnerName.trim()) {
      setFormError('Partner name is required.');
      return;
    }

    try {
      setSubmitting(true);
      await addPartner({
        name: partnerName.trim(),
        phone: partnerPhone.trim() || undefined,
        notes: partnerNotes.trim() || undefined,
      });
      setIsCreateOpen(false);
    } catch (err) {
      console.error('Failed to create partner profile:', err);
      setFormError('Failed to create partner profile. Please try again.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-6 animate-in fade-in duration-150">
      {/* Header & CTA */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-xl sm:text-2xl font-extrabold text-slate-900 tracking-tight flex items-center gap-2.5">
            <Handshake className="w-6 h-6 text-amber-600" />
            <span>Partners Directory</span>
          </h1>
          <p className="text-xs sm:text-sm text-slate-500 mt-1">
            Create partner profiles with contact details and track project income, spending, and balance held.
          </p>
        </div>

        <button
          type="button"
          onClick={openCreateModal}
          className="inline-flex items-center justify-center gap-2 bg-amber-500 hover:bg-amber-600 text-slate-950 font-bold text-xs px-4 py-2.5 rounded-xl shadow-sm transition-all active:scale-95 shrink-0"
        >
          <UserPlus className="w-4 h-4 stroke-[2.5]" />
          <span>Add Partner</span>
        </button>
      </div>

      {/* Overall Partner Portfolio KPIs */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        <div className="bg-white border border-slate-200 rounded-2xl p-4 shadow-xs">
          <div className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
            Total Partners
          </div>
          <div className="text-xl sm:text-2xl font-black text-slate-900 mt-1.5">
            {overallKpis.totalPartners}
          </div>
          <div className="text-[11px] text-slate-400 mt-1">Active profiles</div>
        </div>

        <div className="bg-white border border-emerald-200 rounded-2xl p-4 shadow-xs">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-bold uppercase tracking-wider text-emerald-700">
              Total Income
            </span>
            <ArrowDownLeft className="w-4 h-4 text-emerald-600" />
          </div>
          <div className="text-xl sm:text-2xl font-black text-emerald-700 mt-1.5">
            {formatCurrency(overallKpis.totalIncome)}
          </div>
          <div className="text-[11px] text-slate-400 mt-1">Received by partners</div>
        </div>

        <div className="bg-white border border-rose-200 rounded-2xl p-4 shadow-xs">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-bold uppercase tracking-wider text-rose-700">
              Total Spent
            </span>
            <ArrowUpRight className="w-4 h-4 text-rose-600" />
          </div>
          <div className="text-xl sm:text-2xl font-black text-rose-700 mt-1.5">
            {formatCurrency(overallKpis.totalSpent)}
          </div>
          <div className="text-[11px] text-slate-400 mt-1">Spent across projects</div>
        </div>

        <div className="bg-white border border-amber-200 rounded-2xl p-4 shadow-xs">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-bold uppercase tracking-wider text-amber-800">
              Total Balance Held
            </span>
            <Wallet className="w-4 h-4 text-amber-600" />
          </div>
          <div
            className={`text-xl sm:text-2xl font-black mt-1.5 ${
              overallKpis.netBalanceHeld >= 0 ? 'text-slate-900' : 'text-rose-700'
            }`}
          >
            {formatCurrency(overallKpis.netBalanceHeld)}
          </div>
          <div className="text-[11px] text-slate-400 mt-1">Income minus spending</div>
        </div>
      </div>

      {/* Search Bar */}
      <div className="relative max-w-md">
        <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
        <input
          type="text"
          placeholder="Search partners by name or contact number..."
          value={searchQuery}
          onChange={(e) => setSearchQuery(e.target.value)}
          className="w-full bg-white border border-slate-200 rounded-xl pl-10 pr-4 py-2.5 text-sm text-slate-900 placeholder-slate-400 shadow-xs focus:outline-none focus:border-amber-500"
        />
      </div>

      {/* Partner Cards Grid */}
      {filteredPartners.length === 0 ? (
        <div className="bg-white border border-slate-200 rounded-2xl p-10 text-center space-y-3 shadow-xs">
          <div className="w-12 h-12 rounded-2xl bg-amber-50 border border-amber-200 text-amber-600 flex items-center justify-center mx-auto">
            <Handshake className="w-6 h-6" />
          </div>
          <div>
            <p className="text-sm font-bold text-slate-900">
              {partners.length === 0 ? 'No partner profiles added yet' : 'No matching partners found'}
            </p>
            <p className="text-xs text-slate-500 mt-1">
              {partners.length === 0
                ? 'Add a partner profile with their name and contact number to begin tracking project income and spending.'
                : 'Try searching with a different partner name or phone number.'}
            </p>
          </div>
          {partners.length === 0 && (
            <button
              type="button"
              onClick={openCreateModal}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-amber-500 hover:bg-amber-600 text-slate-950 font-bold text-xs shadow-sm"
            >
              <Plus className="w-4 h-4 stroke-[2.5]" />
              <span>Create Partner Profile</span>
            </button>
          )}
        </div>
      ) : (
        <>
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
            {paginatedPartners.map((p) => {
            const stats = partnerStats[p.id] || {
              income: 0,
              spending: 0,
              balance: 0,
              txCount: 0,
            };

            return (
              <div
                key={p.id}
                onClick={() => onSelectPartner(p)}
                className="group bg-white border border-slate-200 hover:border-amber-400 rounded-2xl p-5 shadow-xs hover:shadow-md transition-all cursor-pointer flex flex-col justify-between gap-4"
              >
                <div>
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-center gap-3 min-w-0">
                      <div className="w-11 h-11 rounded-xl bg-amber-100 border border-amber-200 text-amber-800 flex items-center justify-center font-extrabold text-base shrink-0">
                        {p.name.charAt(0).toUpperCase()}
                      </div>
                      <div className="min-w-0">
                        <h3 className="text-base font-bold text-slate-900 group-hover:text-amber-700 truncate transition-colors">
                          {p.name}
                        </h3>
                        {p.phone ? (
                          <p className="text-xs text-slate-500 flex items-center gap-1 mt-0.5">
                            <Phone className="w-3 h-3 text-slate-400 shrink-0" />
                            <span className="truncate">{p.phone}</span>
                          </p>
                        ) : (
                          <p className="text-xs text-slate-400 italic mt-0.5">No contact number</p>
                        )}
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        setDeleteTarget(p);
                      }}
                      className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 transition-colors shrink-0"
                      title="Delete Partner"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>

                  {p.notes && (
                    <p className="text-xs text-slate-500 mt-3 line-clamp-2">{p.notes}</p>
                  )}
                </div>

                {/* Partner Balance Summary */}
                <div className="space-y-2.5 pt-3 border-t border-slate-100">
                  <div className="grid grid-cols-3 gap-2 text-center">
                    <div className="bg-emerald-50/70 border border-emerald-100 rounded-xl py-2 px-1.5">
                      <div className="text-[10px] font-bold uppercase text-emerald-700">
                        Income
                      </div>
                      <div className="text-xs font-extrabold text-emerald-800 mt-0.5 truncate">
                        {formatCurrency(stats.income)}
                      </div>
                    </div>

                    <div className="bg-rose-50/70 border border-rose-100 rounded-xl py-2 px-1.5">
                      <div className="text-[10px] font-bold uppercase text-rose-700">
                        Spent
                      </div>
                      <div className="text-xs font-extrabold text-rose-800 mt-0.5 truncate">
                        {formatCurrency(stats.spending)}
                      </div>
                    </div>

                    <div className="bg-amber-50/80 border border-amber-200 rounded-xl py-2 px-1.5">
                      <div className="text-[10px] font-bold uppercase text-amber-800">
                        Balance
                      </div>
                      <div
                        className={`text-xs font-extrabold mt-0.5 truncate ${
                          stats.balance >= 0 ? 'text-slate-900' : 'text-rose-700'
                        }`}
                      >
                        {formatCurrency(stats.balance)}
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center justify-between text-[11px] font-semibold text-slate-500 pt-1">
                    <span>
                      {stats.txCount} transaction{stats.txCount === 1 ? '' : 's'}
                    </span>
                    <span className="inline-flex items-center gap-1 text-amber-700 group-hover:translate-x-0.5 transition-transform">
                      <span>Open Ledger</span>
                      <ArrowRight className="w-3.5 h-3.5" />
                    </span>
                  </div>
                </div>
              </div>
            );
          })}
          </div>
          {showPagination && (
            <PaginationControls
              currentPage={currentPage}
              totalItems={totalItems}
              pageSize={10}
              loading={paginationLoading}
              itemLabel="partners"
              onPageChange={setCurrentPage}
            />
          )}
        </>
      )}

      {/* Create Partner Modal (Name + Contact Number only, no login credentials) */}
      {isCreateOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-sm animate-in fade-in duration-150">
          <div className="bg-white border border-slate-200 rounded-2xl w-full max-w-md shadow-2xl overflow-hidden my-auto text-slate-900 animate-in zoom-in-95 duration-150">
            <div className="flex items-center justify-between p-5 border-b border-slate-100 bg-slate-50/70">
              <div className="flex items-center space-x-2.5">
                <div className="p-2 rounded-lg bg-amber-100 text-amber-700">
                  <UserPlus className="w-4 h-4" />
                </div>
                <div>
                  <h2 className="text-base font-bold text-slate-900">Create Partner Profile</h2>
                  <p className="text-[11px] text-slate-500">
                    Add partner details to track transactions
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setIsCreateOpen(false)}
                className="p-1.5 text-slate-400 hover:text-slate-700 rounded-lg hover:bg-slate-100 transition-colors"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleCreatePartner} className="p-5 space-y-4">
              {formError && (
                <div className="p-3 bg-rose-50 border border-rose-200 rounded-lg text-rose-700 text-xs font-medium">
                  {formError}
                </div>
              )}

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  Partner Name *
                </label>
                <input
                  type="text"
                  required
                  placeholder="e.g. Rajesh Kumar"
                  value={partnerName}
                  onChange={(e) => setPartnerName(e.target.value)}
                  className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3.5 py-2 text-sm text-slate-900 placeholder-slate-400 focus:outline-none focus:border-amber-500"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  Contact Number (Optional)
                </label>
                <div className="relative">
                  <Phone className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="tel"
                    placeholder="e.g. +91 98765 43210"
                    value={partnerPhone}
                    onChange={(e) => setPartnerPhone(e.target.value)}
                    className="w-full bg-slate-50 border border-slate-200 rounded-xl pl-9 pr-3 py-2 text-sm text-slate-900 placeholder-slate-400 focus:outline-none focus:border-amber-500"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  Notes (Optional)
                </label>
                <input
                  type="text"
                  placeholder="Role, share arrangement, or remarks"
                  value={partnerNotes}
                  onChange={(e) => setPartnerNotes(e.target.value)}
                  className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3.5 py-2 text-sm text-slate-900 placeholder-slate-400 focus:outline-none focus:border-amber-500"
                />
              </div>

              <div className="pt-2 flex items-center justify-end gap-2.5">
                <button
                  type="button"
                  onClick={() => setIsCreateOpen(false)}
                  className="px-4 py-2 rounded-xl border border-slate-200 text-xs font-semibold text-slate-600 hover:bg-slate-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="inline-flex items-center gap-1.5 px-5 py-2 rounded-xl bg-amber-500 hover:bg-amber-600 text-slate-950 font-bold text-xs shadow-sm disabled:opacity-60"
                >
                  {submitting && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                  <span>Create Partner</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Confirm Delete Partner */}
      <ConfirmDeleteModal
        isOpen={Boolean(deleteTarget)}
        title="Delete Partner Profile?"
        itemName={deleteTarget?.name}
        description="Deleting this partner profile will also remove all transactions recorded under this partner."
        onConfirm={async () => {
          if (deleteTarget) {
            await deletePartner(deleteTarget.id);
          }
        }}
        onClose={() => setDeleteTarget(null)}
      />
    </div>
  );
};

'use client';

import React, { useState } from 'react';
import { useData } from '@/lib/dataContext';
import { BillPaymentEntry } from '@/types';
import {
  ReceiptText,
  Search,
  Trash2,
  Package,
  CreditCard,
  Filter
} from 'lucide-react';
import { formatCurrency, formatDate, getVendorAmounts, getWageAmounts, getExpenseAmounts, BillStatusLabel } from '@/lib/utils';
import { ConfirmDeleteModal } from '@/components/ConfirmDeleteModal';
import { usePaginatedData } from '@/lib/usePaginatedData';
import { PaginationControls } from '@/components/PaginationControls';

export const TransactionsLedgerView: React.FC = () => {
  const {
    projects,
    vendors,
    clientPayments,
    vendorTransactions,
    projectExpenses,
    internalTransactions,
    dailyWages,
    packages,
    deleteClientPayment,
    deleteVendorTransaction,
    deleteVendorTransactionPayment,
    deleteDailyWageEntry,
    deleteDailyWagePayment,
    deleteProjectExpense,
    deleteProjectExpensePayment,
    deleteInternalTransaction
  } = useData();

  const [typeFilter, setTypeFilter] = useState<
    'all' | 'income' | 'vendor' | 'daily_wage' | 'expense' | 'internal'
  >('all');
  const [packageFilter, setPackageFilter] = useState<'all' | 'non_package' | 'package'>('all');
  const [projectFilter, setProjectFilter] = useState<string>('all');
  const [search, setSearch] = useState('');
  const [itemToDelete, setItemToDelete] = useState<LedgerItem | null>(null);

  type LedgerItem = {
    id: string;
    txId?: string;
    paymentId?: string;
    date: string;
    createdAt?: string;
    type: 'Income (Client)' | 'Vendor Bill / Material' | 'Daily Wages (Labor)' | 'Site Expense / Direct' | 'Internal Transfer';
    rawType:
    | 'income'
    | 'vendor'
    | 'vendor_payment'
    | 'daily_wage'
    | 'wage_payment'
    | 'expense'
    | 'expense_payment'
    | 'internal';
    projectId?: string;
    party: string;
    description: string;
    amount: number;
    subAmount?: number;
    status?: string;
    reference?: string;
    settlementType: 'package' | 'non_package' | 'unpaid' | 'other';
    packageNumber?: string;
  };

  const paidPackages = packages.filter((pkg) => pkg.status === 'claimed' || pkg.status === 'paid');

  // Shared helper to map bill payments (or legacy/unpaid state) into uniform ledger rows
  const expandBillToLedgerItems = (params: {
    id: string;
    date: string;
    createdAt?: string;
    type: LedgerItem['type'];
    billRawType: 'vendor' | 'daily_wage' | 'expense';
    paymentRawType: 'vendor_payment' | 'wage_payment' | 'expense_payment';
    projectId: string;
    party: string;
    baseDescription: string;
    paidAmount: number;
    pendingAmount: number;
    statusLabel: BillStatusLabel;
    payments?: BillPaymentEntry[];
    settledPackageId?: string;
    settledPackageNumber?: string;
    packageIdListSelector: (pkg: typeof paidPackages[number]) => string[] | undefined;
    defaultReference?: string;
    defaultMode?: string;
    unpaidReference?: string;
  }): LedgerItem[] => {
    const linkedPaidPkg = paidPackages.find(
      (pkg) =>
        pkg.id === params.settledPackageId ||
        params.packageIdListSelector(pkg)?.includes(params.id)
    );
    const statusLabel = params.statusLabel;

    if (params.payments && params.payments.length > 0) {
      return params.payments.map((pay) => {
        const isPkg = pay.source === 'package';
        const pkgNum =
          pay.packageNumber || (isPkg ? linkedPaidPkg?.packageNumber : undefined);
        const modeInfo = pay.paymentMode ? ` • Paid via ${pay.paymentMode}` : '';
        const noteInfo =
          pay.notes &&
            !pay.notes.startsWith('Daily wage payment') &&
            !pay.notes.startsWith('Direct expense payment') &&
            pay.notes !== 'Vendor bill payment'
            ? ` • ${pay.notes}`
            : '';

        return {
          id: `${params.id}__${pay.id}`,
          txId: params.id,
          paymentId: pay.id,
          date: pay.date || params.date,
          createdAt: pay.createdAt || params.createdAt,
          type: params.type,
          rawType: params.paymentRawType,
          projectId: params.projectId,
          party: params.party,
          description: `${params.baseDescription}${modeInfo}${noteInfo}`,
          amount: Number(pay.amount) || 0,
          subAmount: params.pendingAmount,
          status: statusLabel,
          reference: isPkg
            ? pkgNum || 'Package'
            : params.defaultReference || pay.paymentMode || 'Direct Pay',
          settlementType: isPkg ? 'package' : 'non_package',
          packageNumber: pkgNum,
        };
      });
    }

    if (params.paidAmount > 0) {
      const isPkg = Boolean(linkedPaidPkg);
      const pkgNum = params.settledPackageNumber || linkedPaidPkg?.packageNumber;
      return [
        {
          id: params.id,
          date: params.date,
          createdAt: params.createdAt,
          type: params.type,
          rawType: params.billRawType,
          projectId: params.projectId,
          party: params.party,
          description: params.baseDescription,
          amount: params.paidAmount,
          subAmount: params.pendingAmount,
          status: statusLabel,
          reference: isPkg
            ? pkgNum || 'Package'
            : params.defaultReference || (params.defaultMode ? `Paid (${params.defaultMode})` : 'Direct Pay'),
          settlementType: isPkg ? 'package' : 'non_package',
          packageNumber: pkgNum,
        },
      ];
    }

    return [
      {
        id: params.id,
        date: params.date,
        createdAt: params.createdAt,
        type: params.type,
        rawType: params.billRawType,
        projectId: params.projectId,
        party: params.party,
        description: params.baseDescription,
        amount: 0,
        subAmount: params.pendingAmount,
        status: 'Pending',
        reference: params.unpaidReference || params.defaultReference || 'PENDING DUE',
        settlementType: 'unpaid',
      },
    ];
  };

  const vendorLedgerItems: LedgerItem[] = vendorTransactions.flatMap((vt) => {
    const v = vendors.find((vend) => vend.id === vt.vendorId);
    const { paid, pending, statusLabel } = getVendorAmounts(vt);

    return expandBillToLedgerItems({
      id: vt.id,
      date: vt.date,
      createdAt: vt.createdAt,
      type: 'Vendor Bill / Material',
      billRawType: 'vendor',
      paymentRawType: 'vendor_payment',
      projectId: vt.projectId,
      party: v?.name || 'Vendor',
      baseDescription: `${vt.material}${vt.quantity ? ` (${vt.quantity} ${vt.unit || ''})` : ''}`,
      paidAmount: paid,
      pendingAmount: pending,
      statusLabel,
      payments: vt.payments,
      settledPackageId: vt.settledPackageId,
      settledPackageNumber: vt.settledPackageNumber,
      packageIdListSelector: (pkg) => pkg.vendorTransactionIds,
      defaultReference: vt.billNumber,
    });
  });

  const wageLedgerItems: LedgerItem[] = dailyWages.flatMap((dw) => {
    const proj = projects.find((p) => p.id === dw.projectId);
    const { paid, pending, statusLabel } = getWageAmounts(dw);
    const workerBreakdown = `${dw.contractorCount ? `Contractor: ${dw.contractorCount}, ` : ''}Maesthri: ${dw.maesthriCount || 0}, Gents: ${dw.gentsCount || 0}, Ladies: ${dw.ladiesCount || 0}${dw.extraWorkers?.length ? ` + ${dw.extraWorkers.length} extra workers` : ''}`;

    return expandBillToLedgerItems({
      id: dw.id,
      date: dw.date,
      createdAt: dw.createdAt,
      type: 'Daily Wages (Labor)',
      billRawType: 'daily_wage',
      paymentRawType: 'wage_payment',
      projectId: dw.projectId,
      party: `${proj?.name || 'Site'} Workers`,
      baseDescription: `${workerBreakdown} • ${dw.notes || 'Attendance Wage Bill'}`,
      paidAmount: paid,
      pendingAmount: pending,
      statusLabel,
      payments: dw.payments,
      settledPackageId: dw.settledPackageId,
      settledPackageNumber: dw.settledPackageNumber,
      packageIdListSelector: (pkg) => pkg.dailyWageIds,
      defaultMode: dw.paymentMode || 'Cash',
      unpaidReference: 'PENDING DUE',
    });
  });

  const expenseLedgerItems: LedgerItem[] = projectExpenses.flatMap((pe) => {
    const { paid, pending, statusLabel } = getExpenseAmounts(pe);

    return expandBillToLedgerItems({
      id: pe.id,
      date: pe.date,
      createdAt: pe.createdAt,
      type: 'Site Expense / Direct',
      billRawType: 'expense',
      paymentRawType: 'expense_payment',
      projectId: pe.projectId,
      party: pe.paidTo,
      baseDescription: `${pe.category}${pe.notes ? `: ${pe.notes}` : ''}`,
      paidAmount: paid,
      pendingAmount: pending,
      statusLabel,
      payments: pe.payments,
      settledPackageId: pe.settledPackageId,
      settledPackageNumber: pe.settledPackageNumber,
      packageIdListSelector: (pkg) => pkg.projectExpenseIds,
      defaultReference: pe.voucherNo,
      defaultMode: pe.paymentMode || 'Cash',
      unpaidReference: pe.voucherNo || 'PENDING DUE',
    });
  });

  const unifiedList: LedgerItem[] = [
    ...clientPayments.map((cp) => ({
      id: cp.id,
      date: cp.date,
      createdAt: cp.createdAt,
      type: 'Income (Client)' as const,
      rawType: 'income' as const,
      projectId: cp.projectId,
      party: projects.find((p) => p.id === cp.projectId)?.clientName || 'Client',
      description: cp.notes || `Client Payment received via ${cp.paymentMode}`,
      amount: cp.amount,
      reference: cp.referenceNo || cp.invoiceNo,
      settlementType: 'other' as const,
    })),
    ...vendorLedgerItems,
    ...wageLedgerItems,
    ...expenseLedgerItems,
    ...internalTransactions.map((it) => {
      const fromP = projects.find((p) => p.id === it.fromProjectId);
      const toP = projects.find((p) => p.id === it.toProjectId);
      return {
        id: it.id,
        date: it.date,
        createdAt: it.createdAt,
        type: 'Internal Transfer' as const,
        rawType: 'internal' as const,
        projectId: it.toProjectId,
        party: `${fromP?.code || 'Site'} ➔ ${toP?.code || 'Site'}`,
        description: it.reason,
        amount: it.amount,
        reference: it.referenceNo,
        settlementType: 'other' as const,
      };
    }),
  ];

  unifiedList.sort((a, b) => {
    const dateDiff = new Date(b.date).getTime() - new Date(a.date).getTime();
    if (dateDiff !== 0) return dateDiff;
    return (b.createdAt || '').localeCompare(a.createdAt || '');
  });

  const supportsPackageFilter =
    typeFilter === 'all' ||
    typeFilter === 'vendor' ||
    typeFilter === 'daily_wage' ||
    typeFilter === 'expense';

  const handleSelectTypeFilter = (
    nextType: 'all' | 'income' | 'vendor' | 'daily_wage' | 'expense' | 'internal'
  ) => {
    setTypeFilter(nextType);
    if (nextType === 'income' || nextType === 'internal') {
      setPackageFilter('all');
    }
  };

  const filteredList = unifiedList.filter((item) => {
    if (typeFilter === 'income' && item.type !== 'Income (Client)') return false;
    if (typeFilter === 'vendor' && item.type !== 'Vendor Bill / Material') return false;
    if (typeFilter === 'daily_wage' && item.type !== 'Daily Wages (Labor)') return false;
    if (typeFilter === 'expense' && item.type !== 'Site Expense / Direct') return false;
    if (typeFilter === 'internal' && item.type !== 'Internal Transfer') return false;

    if (supportsPackageFilter) {
      if (packageFilter === 'non_package' && item.settlementType !== 'non_package') return false;
      if (packageFilter === 'package' && item.settlementType !== 'package') return false;
    }

    if (projectFilter !== 'all' && item.projectId !== projectFilter) return false;

    if (search.trim()) {
      const q = search.toLowerCase();
      const matchParty = item.party.toLowerCase().includes(q);
      const matchDesc = item.description.toLowerCase().includes(q);
      const matchRef = item.reference?.toLowerCase().includes(q) || false;
      const matchPkg = item.packageNumber?.toLowerCase().includes(q) || false;
      if (!matchParty && !matchDesc && !matchRef && !matchPkg) return false;
    }

    return true;
  });

  const filteredTotalAmount = filteredList.reduce(
    (sum, item) => sum + (Number(item.amount) || 0),
    0
  );

  const isSearchActive = search.trim().length > 0;
  const {
    paginatedItems: paginatedLedgerItems,
    currentPage,
    setCurrentPage,
    totalItems,
    loading: paginationLoading,
    showPagination,
  } = usePaginatedData({
    items: filteredList,
    isSearchActive,
    collectionName:
      typeFilter === 'income'
        ? 'client_payments'
        : typeFilter === 'internal'
          ? 'internal_transactions'
          : undefined,
    orderByField: 'createdAt',
    useRemotePagination:
      (typeFilter === 'income' || typeFilter === 'internal') &&
      projectFilter === 'all' &&
      packageFilter === 'all',
    pageSize: 10,
    resetKey: `${typeFilter}:${packageFilter}:${projectFilter}`,
  });

  const isIndividualPaymentRow =
    itemToDelete?.rawType === 'vendor_payment' ||
    itemToDelete?.rawType === 'wage_payment' ||
    itemToDelete?.rawType === 'expense_payment';

  const handleConfirmDelete = async () => {
    if (!itemToDelete) return;
    const item = itemToDelete;
    if (item.rawType === 'income') {
      await deleteClientPayment(item.id);
    } else if (item.rawType === 'vendor_payment' && item.txId && item.paymentId) {
      await deleteVendorTransactionPayment(item.txId, item.paymentId);
    } else if (item.rawType === 'vendor') {
      await deleteVendorTransaction(item.id);
    } else if (item.rawType === 'wage_payment' && item.txId && item.paymentId) {
      await deleteDailyWagePayment(item.txId, item.paymentId);
    } else if (item.rawType === 'daily_wage') {
      await deleteDailyWageEntry(item.id);
    } else if (item.rawType === 'expense_payment' && item.txId && item.paymentId) {
      await deleteProjectExpensePayment(item.txId, item.paymentId);
    } else if (item.rawType === 'expense') {
      await deleteProjectExpense(item.id);
    } else if (item.rawType === 'internal') {
      await deleteInternalTransaction(item.id);
    }
    setItemToDelete(null);
  };

  const activeCategoryLabel =
    typeFilter === 'daily_wage'
      ? 'Daily Wages'
      : typeFilter === 'expense'
        ? 'Direct Expenses'
        : typeFilter === 'vendor'
          ? 'Vendor Bills'
          : 'All Bills';

  return (
    <div className="space-y-6">

      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 tracking-tight flex items-center gap-2">
            <ReceiptText className="w-6 h-6 text-amber-600" />
            Financial Audit Ledger
          </h1>
          <p className="text-sm text-slate-500 mt-1">
            Complete transaction register of client income, vendor bills, daily wages, direct expenses, package settlements, and internal transfers.
          </p>
        </div>

        <div className="flex items-center gap-3 bg-white border border-slate-200 rounded-xl px-4 py-2.5 shadow-sm self-start sm:self-auto">
          <div className="text-right">
            <div className="text-[10px] uppercase font-bold text-slate-400">
              {packageFilter === 'non_package'
                ? `${activeCategoryLabel} • Non-Package Payments`
                : packageFilter === 'package'
                  ? `${activeCategoryLabel} • Package Settlements`
                  : 'Showing Entries Total'}
            </div>
            <div className="text-base font-black font-mono text-slate-900">
              {formatCurrency(filteredTotalAmount)}
              <span className="text-xs font-semibold text-slate-500 ml-1.5">
                ({filteredList.length})
              </span>
            </div>
          </div>
        </div>
      </div>

      {/* Filter Ribbon */}
      <div className="flex flex-col gap-3">
        <div className="flex flex-col md:flex-row gap-3">
          {/* Search */}
          <div className="relative flex-1">
            <Search className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search ledger by party, material, notes, package #, or reference number..."
              className="w-full pl-10 pr-4 py-2 bg-white border border-slate-300 rounded-xl text-sm text-slate-900 placeholder-slate-400 focus:outline-none focus:border-amber-500 shadow-sm"
            />
          </div>

          {/* Project Dropdown */}
          <select
            value={projectFilter}
            onChange={(e) => setProjectFilter(e.target.value)}
            className="px-3 py-2 bg-white border border-slate-300 rounded-xl text-xs font-semibold text-slate-800 focus:outline-none focus:border-amber-500 shadow-sm"
          >
            <option value="all">All Projects</option>
            {projects.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name} ({p.code})
              </option>
            ))}
          </select>
        </div>

        {/* Primary Category Filter Tabs */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2">
            {[
              { id: 'all', label: 'All Types' },
              { id: 'income', label: 'Income' },
              { id: 'vendor', label: 'Vendor Bills' },
              { id: 'daily_wage', label: 'Daily Wages' },
              { id: 'expense', label: 'Direct Expenses' },
              { id: 'internal', label: 'Internal' },
            ].map((t) => {
              const isActive = typeFilter === t.id;
              return (
                <button
                  key={t.id}
                  onClick={() => handleSelectTypeFilter(t.id as any)}
                  className={`px-3 py-2 rounded-xl text-xs font-bold whitespace-nowrap transition-all ${isActive
                    ? 'bg-amber-500 text-slate-950 shadow-sm'
                    : 'bg-white text-slate-600 border border-slate-200 hover:bg-slate-50'
                    }`}
                >
                  {t.label}
                </button>
              );
            })}
          </div>

          {/* Additional Package / Non-Package Sub-Filters */}
          {supportsPackageFilter && (
            <div className="flex flex-wrap items-center gap-1.5 bg-white p-1.5 rounded-xl border border-slate-200 shadow-sm w-full sm:w-auto">
              <span className="text-[11px] font-bold text-slate-500 px-2 flex items-center gap-1">
                <Filter className="w-3 h-3" />
                <span>Settlement:</span>
              </span>
              {[
                { id: 'all', label: 'All' },
                { id: 'non_package', label: 'Non-Packages', icon: CreditCard },
                { id: 'package', label: 'Packages', icon: Package },
              ].map((pf) => {
                const Icon = pf.icon;
                const isActive = packageFilter === pf.id;
                return (
                  <button
                    key={pf.id}
                    onClick={() => setPackageFilter(pf.id as any)}
                    className={`px-3 py-1.5 rounded-lg text-xs font-bold whitespace-nowrap transition-all flex items-center gap-1.5 ${isActive
                      ? pf.id === 'package'
                        ? 'bg-emerald-600 text-white shadow-xs'
                        : pf.id === 'non_package'
                          ? 'bg-blue-600 text-white shadow-xs'
                          : 'bg-slate-800 text-white shadow-xs'
                      : 'text-slate-600 hover:bg-slate-100'
                      }`}
                  >
                    {Icon && <Icon className="w-3.5 h-3.5" />}
                    <span>{pf.label}</span>
                  </button>
                );
              })}
            </div>
          )}
        </div>
      </div>

      {/* Ledger Table */}
      <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden shadow-sm">
        <table className="w-full text-left text-xs text-slate-700">
          <thead className="bg-slate-50 text-slate-600 font-bold border-b border-slate-200">
            <tr>
              <th className="py-3 px-4">Date</th>
              <th className="py-3 px-4">Category / Type</th>
              <th className="py-3 px-4">Project</th>
              <th className="py-3 px-4">Party / Recipient</th>
              <th className="py-3 px-4">Details / Description</th>
              <th className="py-3 px-4 text-right">Amount (₹)</th>
              <th className="py-3 px-4">Ref / Status</th>
              <th className="py-3 px-4 text-center">Action</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {paginatedLedgerItems.map((item) => {
              const proj = projects.find((p) => p.id === item.projectId);

              let badgeStyle = 'bg-slate-100 text-slate-700 border border-slate-200';
              let amountStyle = 'text-slate-900 font-bold';

              if (item.type === 'Income (Client)') {
                badgeStyle = 'bg-emerald-50 text-emerald-800 border border-emerald-200';
                amountStyle = 'text-emerald-700 font-bold';
              } else if (item.type === 'Vendor Bill / Material') {
                badgeStyle = 'bg-blue-50 text-blue-800 border border-blue-200';
                amountStyle = 'text-blue-700 font-bold';
              } else if (item.type === 'Daily Wages (Labor)') {
                badgeStyle =
                  item.status === 'Paid' || item.status === 'Claimed'
                    ? 'bg-amber-100 text-amber-900 border border-amber-300'
                    : 'bg-rose-50 text-rose-700 border border-rose-200';
                amountStyle =
                  item.amount > 0 ? 'text-amber-800 font-bold' : 'text-slate-500 font-bold';
              } else if (item.type === 'Site Expense / Direct') {
                badgeStyle = 'bg-amber-50 text-amber-900 border border-amber-200';
                amountStyle =
                  item.amount > 0 ? 'text-amber-800 font-bold' : 'text-slate-500 font-bold';
              } else if (item.type === 'Internal Transfer') {
                badgeStyle = 'bg-purple-50 text-purple-800 border border-purple-200';
                amountStyle = 'text-purple-700 font-bold';
              }

              const showBillStatus =
                item.rawType !== 'income' &&
                item.rawType !== 'internal' &&
                Boolean(item.status);

              return (
                <tr key={item.id} className="hover:bg-slate-50">
                  <td className="py-3 px-4 font-semibold text-slate-800 whitespace-nowrap">
                    {formatDate(item.date)}
                  </td>
                  <td className="py-3 px-4 whitespace-nowrap">
                    <div className="flex flex-col items-start gap-1">
                      <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${badgeStyle}`}>
                        {item.type}
                      </span>
                      {item.settlementType === 'package' && (
                        <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-800 border border-emerald-200">
                          Package{item.packageNumber ? `: ${item.packageNumber}` : ''}
                        </span>
                      )}
                      {item.settlementType === 'non_package' && (
                        <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-slate-100 text-slate-700 border border-slate-200">
                          Non-Package
                        </span>
                      )}
                    </div>
                  </td>
                  <td className="py-3 px-4">
                    <span className="font-bold text-slate-900">{proj?.name || 'Multiple'}</span>
                    {proj && <div className="text-[10px] font-mono text-slate-500">{proj.code}</div>}
                  </td>
                  <td className="py-3 px-4 font-semibold text-slate-800">{item.party}</td>
                  <td className="py-3 px-4 text-slate-600 max-w-sm">
                    <div>{item.description}</div>
                    {item.subAmount !== undefined && item.subAmount > 0 && (
                      <div className="text-[10px] text-rose-600 font-mono font-bold mt-0.5">
                        Bill Pending Due: {formatCurrency(item.subAmount)}
                      </div>
                    )}
                  </td>
                  <td className={`py-3 px-4 text-right font-mono text-sm ${amountStyle}`}>
                    {item.type === 'Income (Client)' ? '+' : item.type === 'Internal Transfer' ? '⇄ ' : '-'}
                    {formatCurrency(item.amount)}
                  </td>
                  <td className="py-3 px-4 font-mono text-slate-500 text-[11px] whitespace-nowrap">
                    <div className="flex flex-col items-start gap-1">
                      <span>{item.reference || '-'}</span>
                      {showBillStatus && (
                        <span className={`text-[9px] font-sans font-bold uppercase px-2 py-0.5 rounded-full ${item.status === 'Claimed'
                          ? 'bg-indigo-50 text-indigo-800 border border-indigo-200'
                          : item.status === 'Paid'
                            ? 'bg-emerald-50 text-emerald-800 border border-emerald-200'
                            : 'bg-amber-50 text-amber-900 border border-amber-200'
                          }`}>
                          {item.status}
                        </span>
                      )}
                    </div>
                  </td>
                  <td className="py-3 px-4 text-center">
                    <button
                      onClick={() => setItemToDelete(item)}
                      className="p-1.5 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded-lg transition-colors"
                      title={
                        item.rawType === 'vendor_payment' ||
                          item.rawType === 'wage_payment' ||
                          item.rawType === 'expense_payment'
                          ? 'Delete Payment Entry'
                          : 'Delete Record'
                      }
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>

        {filteredList.length === 0 && (
          <div className="text-center py-12 text-slate-400 text-xs">
            No transactions match the selected criteria.
          </div>
        )}

        {showPagination && (
          <div className="p-3 border-t border-slate-200 bg-slate-50/40">
            <PaginationControls
              currentPage={currentPage}
              totalItems={totalItems}
              pageSize={10}
              loading={paginationLoading}
              itemLabel="entries"
              onPageChange={setCurrentPage}
            />
          </div>
        )}
      </div>

      {/* Styled Delete Confirmation Dialog */}
      {itemToDelete && (
        <ConfirmDeleteModal
          isOpen={true}
          title={
            isIndividualPaymentRow
              ? `Delete ${itemToDelete.type} Payment Entry`
              : `Delete ${itemToDelete.type} Entry`
          }
          itemName={`${itemToDelete.party} - ${formatCurrency(itemToDelete.amount)}`}
          description={
            isIndividualPaymentRow
              ? `Remove this payment of ${formatCurrency(itemToDelete.amount)} from the bill? The bill pending balance and status will recalculate immediately.`
              : `Permanently remove this ${itemToDelete.type} entry (${itemToDelete.description})? All linked project expenses and financial metrics will recalculate immediately.`
          }
          confirmButtonText="Delete Record"
          onConfirm={handleConfirmDelete}
          onClose={() => setItemToDelete(null)}
        />
      )}

    </div>
  );
};

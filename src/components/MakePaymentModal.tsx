'use client';

import React, { useState } from 'react';
import { useData } from '@/lib/dataContext';
import { VendorTransaction, DailyWageEntry, ProjectExpense } from '@/types';
import { formatCurrency, formatDate, getWageAmounts, getExpenseAmounts, roundMoney } from '@/lib/utils';
import {
  X,
  Wallet,
  AlertCircle,
  CheckCircle2,
  Clock,
  Loader2,
} from 'lucide-react';

export type MakePaymentTarget =
  | {
    kind: 'vendor';
    transaction: VendorTransaction;
    vendorName?: string;
    projectName?: string;
  }
  | {
    kind: 'wage';
    wage: DailyWageEntry;
    projectName?: string;
  }
  | {
    kind: 'expense';
    expense: ProjectExpense;
    projectName?: string;
  };

interface MakePaymentModalProps {
  target?: MakePaymentTarget;
  transaction?: VendorTransaction;
  vendorName?: string;
  projectName?: string;
  onClose: () => void;
}

export const MakePaymentModal: React.FC<MakePaymentModalProps> = ({
  target,
  transaction,
  vendorName,
  projectName,
  onClose,
}) => {
  const {
    updateVendorTransactionPayment,
    updateDailyWagePayment,
    updateProjectExpensePayment,
    vendors,
    projects,
  } = useData();

  const resolvedTarget: MakePaymentTarget | null =
    target ||
    (transaction
      ? { kind: 'vendor', transaction, vendorName, projectName }
      : null);

  const [amountInput, setAmountInput] = useState<string>('');
  const [paymentDate, setPaymentDate] = useState<string>(
    new Date().toISOString().split('T')[0]
  );
  const [paymentMode, setPaymentMode] = useState<
    'Bank Transfer' | 'UPI' | 'Cash' | 'Cheque'
  >(resolvedTarget?.kind === 'vendor' ? 'Bank Transfer' : 'Cash');
  const [notes, setNotes] = useState<string>('');
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  if (!resolvedTarget) return null;

  // Derive uniform metadata from the target bill
  let modalTitle = 'Make Payment';
  let subtitle = '';
  let billLabel = 'Bill Details';
  let billDescription = '';
  let totalBill = 0;
  let alreadyPaid = 0;
  let neededAmount = 0;

  if (resolvedTarget.kind === 'vendor') {
    const vt = resolvedTarget.transaction;
    const vName =
      resolvedTarget.vendorName ||
      vendors.find((v) => v.id === vt.vendorId)?.name ||
      'Vendor';
    const pName =
      resolvedTarget.projectName ||
      projects.find((p) => p.id === vt.projectId)?.name ||
      'Project';
    modalTitle = 'Make Vendor Payment';
    subtitle = `${vName} • ${pName}`;
    billLabel = 'Material / Bill';
    billDescription = `${vt.material}${vt.billNumber ? ` (#${vt.billNumber})` : ''}`;
    totalBill = roundMoney(vt.totalAmount);
    alreadyPaid = roundMoney(vt.paidAmount);
    neededAmount = Math.max(0, roundMoney(vt.pendingAmount));
  } else if (resolvedTarget.kind === 'wage') {
    const w = resolvedTarget.wage;
    const pName =
      resolvedTarget.projectName ||
      projects.find((p) => p.id === w.projectId)?.name ||
      'Project';
    const amounts = getWageAmounts(w);
    modalTitle = 'Make Worker Wage Payment';
    subtitle = `${pName} • ${formatDate(w.date)}`;
    billLabel = 'Worker Crew';
    billDescription = `${w.contractorCount ? `C:${w.contractorCount} ` : ''}M:${w.maesthriCount || 0} G:${w.gentsCount || 0} L:${w.ladiesCount || 0}${w.extraWorkers?.length ? ` + ${w.extraWorkers.length} extra` : ''}`;
    totalBill = amounts.total;
    alreadyPaid = amounts.paid;
    neededAmount = amounts.pending;
  } else {
    const pe = resolvedTarget.expense;
    const pName =
      resolvedTarget.projectName ||
      projects.find((p) => p.id === pe.projectId)?.name ||
      'Project';
    const amounts = getExpenseAmounts(pe);
    modalTitle = 'Make Direct Expense Payment';
    subtitle = `${pName} • ${formatDate(pe.date)}`;
    billLabel = 'Expense / Payee';
    billDescription = `${pe.category} (${pe.paidTo})`;
    totalBill = amounts.total;
    alreadyPaid = amounts.paid;
    neededAmount = amounts.pending;
  }

  const hasInput = amountInput.trim() !== '';
  const parsedAmount = Number(amountInput);
  const isInvalidNumber =
    hasInput && (Number.isNaN(parsedAmount) || parsedAmount <= 0);
  const isExceeding =
    hasInput && !Number.isNaN(parsedAmount) && parsedAmount > neededAmount;

  const remainingPending =
    !hasInput || Number.isNaN(parsedAmount) || parsedAmount < 0
      ? neededAmount
      : Math.max(0, roundMoney(neededAmount - parsedAmount));

  const validationError = isExceeding
    ? `Only ${formatCurrency(neededAmount)} is the needed amount to be paid.`
    : isInvalidNumber
      ? 'Please enter an amount greater than ₹0.'
      : null;

  const canConfirm =
    !loading &&
    neededAmount > 0 &&
    hasInput &&
    !isInvalidNumber &&
    !isExceeding;

  const handleConfirm = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitError(null);

    if (!hasInput || Number.isNaN(parsedAmount) || parsedAmount <= 0) {
      setSubmitError('Please enter how much payment you are making.');
      return;
    }

    if (parsedAmount > neededAmount) {
      setSubmitError(
        `Only ${formatCurrency(neededAmount)} is the needed amount to be paid.`
      );
      return;
    }

    try {
      setLoading(true);
      const opts = {
        date: paymentDate,
        paymentMode,
        notes: notes.trim() || undefined,
      };
      if (resolvedTarget.kind === 'vendor') {
        await updateVendorTransactionPayment(resolvedTarget.transaction.id, parsedAmount, opts);
      } else if (resolvedTarget.kind === 'wage') {
        await updateDailyWagePayment(resolvedTarget.wage.id, parsedAmount, opts);
      } else {
        await updateProjectExpensePayment(resolvedTarget.expense.id, parsedAmount, opts);
      }
      onClose();
    } catch (err: any) {
      setSubmitError(err.message || 'Failed to record payment.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-sm animate-in fade-in duration-150">
      <div className="bg-white border border-slate-200 rounded-2xl w-full max-w-md shadow-2xl overflow-hidden my-auto text-slate-900 animate-in zoom-in-95 duration-150">
        {/* Header */}
        <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between bg-slate-50/70">
          <div className="flex items-center space-x-2.5">
            <div className="w-10 h-10 rounded-xl bg-blue-50 text-blue-700 border border-blue-200 flex items-center justify-center shrink-0">
              <Wallet className="w-5 h-5 stroke-[2.2]" />
            </div>
            <div>
              <h3 className="text-base font-bold text-slate-900">{modalTitle}</h3>
              <p className="text-[11px] text-slate-500">{subtitle}</p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            disabled={loading}
            className="p-1.5 text-slate-400 hover:text-slate-700 rounded-lg hover:bg-slate-100 transition-colors disabled:opacity-50"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Form */}
        <form onSubmit={handleConfirm} className="p-5 space-y-4 text-xs">
          {/* Bill Summary Card */}
          <div className="bg-slate-50 border border-slate-200 rounded-xl p-3.5 space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-slate-500 font-medium">{billLabel}</span>
              <span className="font-bold text-slate-900 text-right max-w-[65%] truncate">
                {billDescription}
              </span>
            </div>
            <div className="grid grid-cols-3 gap-2 pt-2 border-t border-slate-200 text-center">
              <div>
                <div className="text-[10px] uppercase font-bold text-slate-400">
                  Total Bill
                </div>
                <div className="font-mono font-bold text-slate-900 mt-0.5">
                  {formatCurrency(totalBill)}
                </div>
              </div>
              <div>
                <div className="text-[10px] uppercase font-bold text-slate-400">
                  Already Paid
                </div>
                <div className="font-mono font-bold text-blue-700 mt-0.5">
                  {formatCurrency(alreadyPaid)}
                </div>
              </div>
              <div>
                <div className="text-[10px] uppercase font-bold text-rose-500">
                  Needed to Pay
                </div>
                <div className="font-mono font-bold text-rose-600 mt-0.5">
                  {formatCurrency(neededAmount)}
                </div>
              </div>
            </div>
          </div>

          {/* Payment Amount Input */}
          <div>
            <div className="flex items-center justify-between mb-1.5">
              <label className="block text-slate-800 font-bold">
                How much payment are you making? (₹) *
              </label>
              <button
                type="button"
                onClick={() => {
                  setAmountInput(neededAmount.toString());
                  setSubmitError(null);
                }}
                className="text-[11px] font-bold text-blue-600 hover:text-blue-800 hover:underline"
              >
                Pay Full ({formatCurrency(neededAmount)})
              </button>
            </div>
            <input
              type="number"
              min="0.01"
              step="any"
              value={amountInput}
              onChange={(e) => {
                setAmountInput(e.target.value);
                setSubmitError(null);
              }}
              placeholder={`Enter amount up to ${formatCurrency(neededAmount)}`}
              autoFocus
              className={`w-full px-3.5 py-2.5 bg-white border rounded-xl text-sm font-mono font-bold text-slate-900 placeholder-slate-400 focus:outline-none shadow-sm transition-colors ${validationError || submitError
                ? 'border-rose-400 focus:border-rose-500 ring-1 ring-rose-200'
                : 'border-slate-300 focus:border-blue-500 focus:ring-1 focus:ring-blue-500'
                }`}
            />
          </div>

          {/* Inline Validation / Error Banner */}
          {(validationError || submitError) && (
            <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 font-semibold flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0 text-rose-600" />
              <span>{validationError || submitError}</span>
            </div>
          )}

          {/* Live Pending Payment & Resulting Status Box */}
          <div
            className={`p-3.5 rounded-xl border flex items-center justify-between transition-colors ${isExceeding
              ? 'bg-rose-50/70 border-rose-200'
              : hasInput && !isInvalidNumber && remainingPending === 0
                ? 'bg-emerald-50/70 border-emerald-200'
                : 'bg-amber-50/70 border-amber-200'
              }`}
          >
            <div>
              <div className="text-[10px] uppercase font-bold text-slate-500">
                Pending Payment (After This Payment)
              </div>
              <div
                className={`text-lg font-black font-mono mt-0.5 ${isExceeding
                  ? 'text-rose-700'
                  : remainingPending === 0 && hasInput && !isInvalidNumber
                    ? 'text-emerald-700'
                    : 'text-amber-900'
                  }`}
              >
                {isExceeding
                  ? 'Exceeds Needed Amount'
                  : formatCurrency(remainingPending)}
              </div>
            </div>

            {!isExceeding && (
              <div className="text-right">
                <div className="text-[10px] uppercase font-bold text-slate-500 mb-1">
                  Bill Status
                </div>
                {hasInput && !isInvalidNumber && remainingPending === 0 ? (
                  <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-bold uppercase bg-emerald-100 text-emerald-800 border border-emerald-300">
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    Paid
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-bold uppercase bg-amber-100 text-amber-900 border border-amber-300">
                    <Clock className="w-3.5 h-3.5" />
                    Pending
                  </span>
                )}
              </div>
            )}
          </div>

          {/* Date & Payment Mode */}
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-slate-700 font-bold mb-1">
                Payment Date
              </label>
              <input
                type="date"
                value={paymentDate}
                onChange={(e) => setPaymentDate(e.target.value)}
                required
                className="w-full px-3 py-2 bg-white border border-slate-300 rounded-xl text-xs font-semibold text-slate-900 focus:outline-none focus:border-blue-500"
              />
            </div>

            <div>
              <label className="block text-slate-700 font-bold mb-1">
                Payment Mode
              </label>
              <select
                value={paymentMode}
                onChange={(e) => setPaymentMode(e.target.value as any)}
                className="w-full px-3 py-2 bg-white border border-slate-300 rounded-xl text-xs font-semibold text-slate-900 focus:outline-none focus:border-blue-500"
              >
                <option value="Bank Transfer">Bank Transfer</option>
                <option value="UPI">UPI</option>
                <option value="Cash">Cash</option>
                <option value="Cheque">Cheque</option>
              </select>
            </div>
          </div>

          <div>
            <label className="block text-slate-700 font-bold mb-1">
              Remarks (Optional)
            </label>
            <input
              type="text"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="e.g. UTR / Cheque number or payment note"
              className="w-full px-3 py-2 bg-white border border-slate-300 rounded-xl text-xs text-slate-900 placeholder-slate-400 focus:outline-none focus:border-blue-500"
            />
          </div>

          {/* Footer Buttons */}
          <div className="pt-3 border-t border-slate-100 flex items-center justify-end space-x-2.5">
            <button
              type="button"
              onClick={onClose}
              disabled={loading}
              className="px-4 py-2 border border-slate-300 rounded-xl text-slate-700 font-bold hover:bg-slate-100 transition-colors disabled:opacity-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={!canConfirm}
              className="px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl font-bold transition-all shadow-sm flex items-center gap-1.5 disabled:opacity-50 disabled:cursor-not-allowed"
            >
              {loading ? (
                <>
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  <span>Confirming...</span>
                </>
              ) : (
                <>
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  <span>Confirm Payment</span>
                </>
              )}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

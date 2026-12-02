'use client';

import React, { useState } from 'react';
import { useData } from '@/lib/dataContext';
import { X, Users, AlertCircle } from 'lucide-react';
import { formatCurrency, getExpenseAmounts } from '@/lib/utils';
import { ProjectExpense } from '@/types';

interface ProjectExpenseModalProps {
  initialProjectId?: string;
  editingExpense?: ProjectExpense;
  onClose: () => void;
}

const EXPENSE_CATEGORIES: ProjectExpense['category'][] = [
  'Worker Wages / Labor',
  'Site Fuel & Diesel',
  'Equipment & Machinery Hire',
  'Site Petty Cash & Sundries',
  'Transport & Freight',
  'Permits, Testing & Approvals',
  'Safety & Site Utilities',
  'Subcontractor / Masonry',
  'Other Direct Expense',
];

export const ProjectExpenseModal: React.FC<ProjectExpenseModalProps> = ({
  initialProjectId,
  editingExpense,
  onClose,
}) => {
  const { projects, addProjectExpense, updateProjectExpense } = useData();
  const isEditing = Boolean(editingExpense);
  const existingAmounts = editingExpense ? getExpenseAmounts(editingExpense) : null;
  const hasLockedPartialPayment = Boolean(
    editingExpense &&
    existingAmounts &&
    (editingExpense.settledPackageId || (editingExpense.payments?.length || 0) > 1 || (existingAmounts.paid > 0 && existingAmounts.pending > 0))
  );

  const [projectId, setProjectId] = useState<string>(editingExpense?.projectId || initialProjectId || projects[0]?.id || '');
  const [category, setCategory] = useState<ProjectExpense['category']>(editingExpense?.category || 'Worker Wages / Labor');
  const [amount, setAmount] = useState<string>(editingExpense ? String(editingExpense.amount) : '');
  const [paidTo, setPaidTo] = useState<string>(editingExpense?.paidTo || '');
  const [date, setDate] = useState<string>(editingExpense?.date || new Date().toISOString().split('T')[0]);
  const [paymentMode, setPaymentMode] = useState<'Cash' | 'UPI' | 'Bank Transfer' | 'Cheque'>(editingExpense?.paymentMode || 'Cash');
  const [voucherNo, setVoucherNo] = useState<string>(
    editingExpense ? (editingExpense.voucherNo || '') : ('VOUCH-' + Math.floor(100 + Math.random() * 900))
  );
  const [status, setStatus] = useState<'unpaid' | 'paid'>(
    editingExpense
      ? (editingExpense.status === 'paid' || editingExpense.status === 'completed' ? 'paid' : 'unpaid')
      : 'unpaid'
  );
  const [notes, setNotes] = useState<string>(editingExpense?.notes || '');
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (!projectId) {
      setError('Please select a project');
      return;
    }
    const numAmount = Number(amount);
    if (!numAmount || numAmount <= 0) {
      setError('Please enter a valid expense amount');
      return;
    }
    if (!paidTo.trim()) {
      setError('Please specify who received this payment (Worker name, Gang Head, Driver, etc.)');
      return;
    }

    if (editingExpense && hasLockedPartialPayment && existingAmounts && numAmount < existingAmounts.paid) {
      setError(`Expense amount cannot be less than already paid amount (${formatCurrency(existingAmounts.paid)}).`);
      return;
    }

    try {
      setLoading(true);
      const expPayload: any = {
        projectId,
        category,
        amount: numAmount,
        paidTo: paidTo.trim(),
        date,
        paymentMode,
        status,
        paidDate: status === 'paid' ? (editingExpense?.paidDate || date) : undefined,
      };
      if (editingExpense) {
        expPayload.voucherNo = voucherNo.trim();
        expPayload.notes = notes.trim();
        await updateProjectExpense(editingExpense.id, expPayload);
      } else {
        if (voucherNo.trim()) expPayload.voucherNo = voucherNo.trim();
        if (notes.trim()) expPayload.notes = notes.trim();
        await addProjectExpense(expPayload);
      }
      onClose();
    } catch (err: any) {
      setError(err.message || 'Failed to save project expense');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-5 bg-slate-900/50 backdrop-blur-sm overflow-y-auto">
      <div className="bg-white border border-slate-200 rounded-2xl w-full max-w-3xl shadow-2xl overflow-hidden my-auto text-slate-900 animate-in fade-in zoom-in-95 duration-150 max-h-[96vh] flex flex-col">
        
        {/* Header */}
        <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between bg-white shrink-0">
          <div className="flex items-center space-x-2.5">
            <div className="p-2 rounded-xl bg-amber-50 text-amber-700 border border-amber-200">
              <Users className="w-5 h-5 stroke-[2.5]" />
            </div>
            <div>
              <h2 className="text-base font-bold text-slate-900">
                {isEditing ? 'Edit Site Expense / Wages' : 'Record Site Expense / Wages'}
              </h2>
              <p className="text-xs text-slate-500">Worker wages, equipment fuel & site petty cash spendings</p>
            </div>
          </div>

          <button
            onClick={onClose}
            className="p-1.5 text-slate-400 hover:text-slate-700 rounded-lg hover:bg-slate-100"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Form */}
        <form onSubmit={handleSubmit} className="p-5 space-y-3.5 text-xs overflow-y-auto flex-1">
          {error && (
            <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          {/* Row 1: Project, Category & Date */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="block text-slate-700 font-bold mb-1">Choose Project *</label>
              <select
                value={projectId}
                onChange={(e) => setProjectId(e.target.value)}
                required
                className="w-full px-3 py-1.5 bg-white border border-slate-300 rounded-lg text-slate-900 focus:outline-none focus:border-amber-500 text-xs shadow-sm"
              >
                <option value="">Select Project</option>
                {projects.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name} ({p.code})
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-slate-700 font-bold mb-1">Expense Category *</label>
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value as any)}
                required
                className="w-full px-3 py-1.5 bg-white border border-slate-300 rounded-lg text-slate-900 focus:outline-none focus:border-amber-500 text-xs shadow-sm"
              >
                {EXPENSE_CATEGORIES.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-slate-700 font-bold mb-1">Payment Date *</label>
              <input
                type="date"
                value={date}
                onChange={(e) => setDate(e.target.value)}
                required
                className="w-full px-3 py-1.5 bg-white border border-slate-300 rounded-lg text-slate-900 focus:outline-none focus:border-amber-500 text-xs shadow-sm"
              />
            </div>
          </div>

          {/* Row 2: Paid To & Amount */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="sm:col-span-2">
              <label className="block text-slate-700 font-bold mb-1">
                Paid To (Worker / Gang Leader / Recipient) *
              </label>
              <input
                type="text"
                value={paidTo}
                onChange={(e) => setPaidTo(e.target.value)}
                placeholder="e.g. Mukadam Ram Singh & 12 Masons, Fuel Station, Crane Operator"
                required
                className="w-full px-3 py-1.5 bg-white border border-slate-300 rounded-lg text-slate-900 placeholder-slate-400 focus:outline-none focus:border-amber-500 text-xs shadow-sm"
              />
            </div>

            <div>
              <label className="block text-slate-700 font-bold mb-1">Expense Amount (₹) *</label>
              <input
                type="number"
                min="1"
                step="any"
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
                placeholder="e.g. 75000"
                required
                className="w-full px-3 py-1.5 bg-white border border-slate-300 rounded-lg text-amber-700 font-mono font-bold text-xs focus:outline-none focus:border-amber-500 shadow-sm"
              />
              {Number(amount) > 0 && (
                <div className="text-[10px] text-amber-700 font-mono mt-0.5 font-bold">
                  {formatCurrency(Number(amount))}
                </div>
              )}
            </div>
          </div>

          {/* Row 3: Status, Payment Mode & Voucher No */}
          {hasLockedPartialPayment && existingAmounts && (
            <div className="p-2.5 rounded-xl bg-blue-50 border border-blue-200 text-blue-900 text-[11px] font-medium">
              Partial payments of <strong className="font-mono">{formatCurrency(existingAmounts.paid)}</strong> already recorded. New pending due will recalculate automatically ({formatCurrency(Math.max(0, (Number(amount) || 0) - existingAmounts.paid))}).
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            {!hasLockedPartialPayment && (
              <div>
                <label className="block text-slate-700 font-bold mb-1">Initial Status *</label>
                <select
                  value={status}
                  onChange={(e) => setStatus(e.target.value as 'unpaid' | 'paid')}
                  className="w-full px-3 py-1.5 bg-white border border-slate-300 rounded-lg text-slate-900 font-bold focus:outline-none focus:border-amber-500 text-xs shadow-sm"
                >
                  <option value="unpaid">Pending (Unpaid Bill)</option>
                  <option value="paid">Paid (Paid Today)</option>
                </select>
              </div>
            )}

            <div>
              <label className="block text-slate-700 font-bold mb-1">Payment Mode</label>
              <select
                value={paymentMode}
                onChange={(e) => setPaymentMode(e.target.value as any)}
                className="w-full px-3 py-1.5 bg-white border border-slate-300 rounded-lg text-slate-900 focus:outline-none focus:border-amber-500 text-xs shadow-sm"
              >
                <option value="Cash">Cash</option>
                <option value="UPI">UPI</option>
                <option value="Bank Transfer">Bank Transfer</option>
                <option value="Cheque">Cheque</option>
              </select>
            </div>

            <div>
              <label className="block text-slate-700 font-bold mb-1">Voucher / Slip No.</label>
              <input
                type="text"
                value={voucherNo}
                onChange={(e) => setVoucherNo(e.target.value)}
                placeholder="e.g. VCH-001"
                className="w-full px-3 py-1.5 bg-white border border-slate-300 rounded-lg text-slate-900 placeholder-slate-400 focus:outline-none focus:border-amber-500 text-xs shadow-sm font-mono"
              />
            </div>
          </div>

          {/* Notes */}
          <div>
            <label className="block text-slate-700 font-bold mb-1">Notes / Work Scope</label>
            <input
              type="text"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="e.g. 5 days excavation overtime wages, 200 Litres diesel for DG set"
              className="w-full px-3 py-1.5 bg-white border border-slate-300 rounded-lg text-slate-900 placeholder-slate-400 focus:outline-none focus:border-amber-500 text-xs shadow-sm"
            />
          </div>

          {/* Footer */}
          <div className="pt-2 flex items-center justify-end space-x-2 border-t border-slate-200">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-xl text-slate-600 hover:text-slate-900 hover:bg-slate-100 transition-colors"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={loading}
              className="px-5 py-2 rounded-xl bg-amber-500 hover:bg-amber-600 text-slate-950 font-bold transition-all shadow-sm disabled:opacity-50"
            >
              {loading ? (isEditing ? 'Saving...' : 'Recording...') : (isEditing ? 'Save Changes' : 'Add Expense')}
            </button>
          </div>
        </form>

      </div>
    </div>
  );
};

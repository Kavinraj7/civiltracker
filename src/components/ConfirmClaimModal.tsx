'use client';

import React, { useState } from 'react';
import { CheckCircle2, X, Loader2, ShieldCheck } from 'lucide-react';

interface ConfirmClaimModalProps {
  isOpen: boolean;
  title?: string;
  itemName: string;
  description?: string;
  onConfirm: () => Promise<void> | void;
  onClose: () => void;
}

export const ConfirmClaimModal: React.FC<ConfirmClaimModalProps> = ({
  isOpen,
  title = 'Mark Bill as Claimed?',
  itemName,
  description,
  onConfirm,
  onClose,
}) => {
  const [loading, setLoading] = useState(false);

  if (!isOpen) return null;

  const handleConfirm = async () => {
    try {
      setLoading(true);
      await onConfirm();
      onClose();
    } catch (err) {
      console.error('Claim error:', err);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-sm animate-in fade-in duration-150">
      <div className="bg-white border border-slate-200 rounded-2xl w-full max-w-md shadow-2xl overflow-hidden my-auto text-slate-900 animate-in zoom-in-95 duration-150">
        <div className="p-5 border-b border-slate-100 flex items-start justify-between bg-slate-50/70">
          <div className="flex items-center space-x-3">
            <div className="w-10 h-10 rounded-xl bg-indigo-50 text-indigo-700 flex items-center justify-center shrink-0 border border-indigo-200">
              <ShieldCheck className="w-5 h-5 stroke-[2.5]" />
            </div>
            <div>
              <h3 className="text-base font-bold text-slate-900">{title}</h3>
              <p className="text-[11px] text-slate-500">
                Bill status will be updated to Claimed.
              </p>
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

        <div className="p-5 space-y-3 text-xs text-slate-600">
          <div className="p-3 rounded-xl bg-indigo-50/70 border border-indigo-200 text-indigo-950 font-semibold flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 text-indigo-600 shrink-0" />
            <span className="truncate">
              Selected bill: <strong className="font-bold">{itemName}</strong>
            </span>
          </div>

          <p className="leading-relaxed">
            {description ||
              'Are you sure you want to mark this Paid bill as Claimed? Once claimed, its status will change to Claimed and it will not be included in future billing packages or unclaimed Excel reports.'}
          </p>
        </div>

        <div className="p-4 bg-slate-50 border-t border-slate-200 flex items-center justify-end space-x-2.5">
          <button
            type="button"
            onClick={onClose}
            disabled={loading}
            className="px-4 py-2 border border-slate-300 rounded-xl text-slate-700 font-bold hover:bg-slate-100 transition-colors text-xs disabled:opacity-50"
          >
            Cancel
          </button>

          <button
            type="button"
            onClick={handleConfirm}
            disabled={loading}
            className="px-4 py-2 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl font-bold transition-all shadow-sm flex items-center gap-1.5 text-xs active:scale-95 disabled:opacity-60"
          >
            {loading ? (
              <>
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
                <span>Marking...</span>
              </>
            ) : (
              <>
                <CheckCircle2 className="w-3.5 h-3.5" />
                <span>Confirm Mark as Claimed</span>
              </>
            )}
          </button>
        </div>
      </div>
    </div>
  );
};

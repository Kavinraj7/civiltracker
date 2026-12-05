'use client';

import React from 'react';
import { Quotation } from '@/types';
import { QUOTATION_SPEC_SECTIONS } from '@/lib/quotationTemplate';
import { downloadQuotationPdf } from '@/lib/exportQuotationPdf';
import { formatDate } from '@/lib/utils';
import { Download, Pencil, X } from 'lucide-react';

interface QuotationPreviewModalProps {
  quotation: Quotation;
  onClose: () => void;
  onEdit?: () => void;
}

function formatInr(amount: number): string {
  const num = Number(amount) || 0;
  return `Rs. ${new Intl.NumberFormat('en-IN', { maximumFractionDigits: 2 }).format(num)}`;
}

export const QuotationPreviewModal: React.FC<QuotationPreviewModalProps> = ({
  quotation,
  onClose,
  onEdit,
}) => {
  const computedTotal = (quotation.items || []).reduce(
    (sum, item) => sum + (Number(item.amount) || 0),
    0
  );
  const grandTotal = quotation.totalAmount || computedTotal;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-2 sm:p-5 bg-slate-900/70 backdrop-blur-sm overflow-y-auto">
      <div className="bg-slate-100 border border-slate-300 rounded-2xl w-full max-w-4xl shadow-2xl overflow-hidden my-auto flex flex-col max-h-[95vh]">
        {/* Toolbar */}
        <div className="bg-white border-b border-slate-200 px-4 sm:px-6 py-3.5 flex flex-wrap items-center justify-between gap-2 shrink-0">
          <div>
            <h2 className="text-sm sm:text-base font-bold text-slate-900">
              Quotation Preview {quotation.quotationNumber ? `(${quotation.quotationNumber})` : ''}
            </h2>
            <p className="text-[11px] text-slate-500">
              Review the formatted Elite Homes quotation before downloading the PDF
            </p>
          </div>

          <div className="flex items-center gap-2">
            {onEdit && (
              <button
                type="button"
                onClick={onEdit}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-xs font-bold text-slate-700"
              >
                <Pencil className="w-3.5 h-3.5" />
                <span>Edit</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => downloadQuotationPdf(quotation)}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-amber-500 hover:bg-amber-600 text-slate-950 text-xs font-bold shadow-sm transition-all"
            >
              <Download className="w-4 h-4 stroke-[2.5]" />
              <span>Download PDF</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              className="p-2 text-slate-400 hover:text-slate-700 hover:bg-slate-100 rounded-xl"
              aria-label="Close preview"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Document Sheet Preview */}
        <div className="overflow-y-auto p-3 sm:p-6 flex-1">
          <div className="bg-white border border-slate-200 shadow-md rounded-xl max-w-[794px] mx-auto p-6 sm:p-10 text-slate-900 space-y-6">
            {/* Centered ELITE HOMES Logo */}
            <div className="flex flex-col items-center border-b border-slate-200 pb-5">
              <img
                src="/client-logo.jpg"
                alt="ELITE HOMES"
                className="h-24 sm:h-28 w-auto object-contain"
              />
            </div>

            {/* Header Row: Date at Right Corner + To Block */}
            <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4">
              <div className="space-y-1">
                <div className="text-xs font-bold uppercase tracking-wider text-slate-500">
                  Quotation
                </div>
                <div className="text-sm font-bold text-slate-900 pt-1">To</div>
                <div className="text-sm text-slate-700 whitespace-pre-line pl-2 leading-relaxed">
                  {quotation.toRecipient || '—'}
                </div>
              </div>

              <div className="sm:text-right shrink-0">
                <div className="text-sm font-bold text-slate-900">
                  Date: {quotation.date ? formatDate(quotation.date) : '—'}
                </div>
                {quotation.quotationNumber && (
                  <div className="text-xs font-mono text-slate-500 mt-0.5">
                    Ref: {quotation.quotationNumber}
                  </div>
                )}
              </div>
            </div>

            {/* Intro Statement */}
            <p className="text-sm text-slate-800 leading-relaxed">
              {quotation.introText}
            </p>

            {/* Work Items Table */}
            <div className="border border-slate-300 rounded-lg overflow-hidden">
              <table className="w-full text-left text-xs sm:text-sm border-collapse">
                <thead className="bg-slate-800 text-white">
                  <tr>
                    <th className="py-2.5 px-3 text-center w-16 font-bold border-r border-slate-700">
                      SL No
                    </th>
                    <th className="py-2.5 px-3 font-bold border-r border-slate-700">
                      Description of work
                    </th>
                    <th className="py-2.5 px-3 text-center w-24 font-bold border-r border-slate-700">
                      Qty
                    </th>
                    <th className="py-2.5 px-3 text-right w-32 font-bold">
                      Amount
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {(quotation.items || []).map((item, idx) => (
                    <tr key={item.id || idx} className={idx % 2 === 1 ? 'bg-slate-50/70' : 'bg-white'}>
                      <td className="py-2.5 px-3 text-center font-semibold text-slate-700 border-r border-slate-200 align-top">
                        {item.slNo || idx + 1}
                      </td>
                      <td className="py-2.5 px-3 text-slate-800 border-r border-slate-200 whitespace-pre-line align-top">
                        {item.description || '—'}
                      </td>
                      <td className="py-2.5 px-3 text-center text-slate-700 border-r border-slate-200 align-top">
                        {item.qty || '—'}
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono font-bold text-slate-900 align-top whitespace-nowrap">
                        {formatInr(item.amount)}
                      </td>
                    </tr>
                  ))}
                </tbody>
                <tfoot>
                  <tr className="bg-amber-50 border-t-2 border-amber-300">
                    <td
                      colSpan={3}
                      className="py-2.5 px-3 text-right font-extrabold text-amber-950 border-r border-amber-200"
                    >
                      Total Amount
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono font-black text-amber-950 whitespace-nowrap">
                      {formatInr(grandTotal)}
                    </td>
                  </tr>
                </tfoot>
              </table>
            </div>

            {/* Technical Specifications Sections */}
            <div className="space-y-4 pt-2 text-xs sm:text-[13px] text-slate-700 leading-relaxed">
              {QUOTATION_SPEC_SECTIONS.map((sec) => (
                <div key={sec.title} className="space-y-1">
                  <h4 className="font-extrabold text-slate-900 tracking-wide">
                    {sec.title}
                  </h4>
                  <div className="pl-3 space-y-0.5">
                    {sec.items.map((line, i) => (
                      <p key={i}>{line}</p>
                    ))}
                  </div>
                </div>
              ))}
            </div>

            {/* Extra Amenities Clause */}
            <div className="pt-4 border-t border-slate-200">
              <p className="text-xs sm:text-[13px] font-semibold text-slate-800 leading-relaxed">
                {quotation.extraAmenitiesNote}
              </p>
            </div>

            {/* Signature */}
            <div className="pt-8 space-y-1 text-sm text-slate-900">
              <div className="font-bold">Regards:</div>
              <div className="font-extrabold">{quotation.regardsName}</div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

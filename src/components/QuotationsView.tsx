'use client';

import React, { useMemo, useState } from 'react';
import { Quotation, QuotationItem } from '@/types';
import { useData } from '@/lib/dataContext';
import { formatCurrency, formatDate } from '@/lib/utils';
import {
  DEFAULT_EXTRA_AMENITIES_NOTE,
  DEFAULT_QUOTATION_INTRO,
  DEFAULT_REGARDS_NAME,
  QUOTATION_SPEC_SECTIONS,
} from '@/lib/quotationTemplate';
import { downloadQuotationPdf } from '@/lib/exportQuotationPdf';
import { QuotationPreviewModal } from '@/components/QuotationPreviewModal';
import { ConfirmDeleteModal } from '@/components/ConfirmDeleteModal';
import { usePaginatedData } from '@/lib/usePaginatedData';
import { PaginationControls } from '@/components/PaginationControls';
import {
  Calendar,
  ChevronDown,
  ChevronUp,
  Download,
  Eye,
  FileText,
  IndianRupee,
  Loader2,
  Pencil,
  Plus,
  Search,
  Trash2,
  X,
} from 'lucide-react';

function createEmptyRow(index: number): QuotationItem {
  return {
    id: `qitem-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    slNo: String(index),
    description: '',
    qty: '',
    amount: 0,
  };
}

export const QuotationsView: React.FC = () => {
  const { quotations, addQuotation, updateQuotation, deleteQuotation } = useData();

  const [searchQuery, setSearchQuery] = useState('');
  const [isEditorOpen, setIsEditorOpen] = useState(false);
  const [editingQuotation, setEditingQuotation] = useState<Quotation | null>(null);
  const [previewTarget, setPreviewTarget] = useState<Quotation | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<Quotation | null>(null);

  // Editable Form State
  const [formDate, setFormDate] = useState(new Date().toISOString().split('T')[0]);
  const [toRecipient, setToRecipient] = useState('');
  const [items, setItems] = useState<QuotationItem[]>([createEmptyRow(1)]);
  const [introText, setIntroText] = useState(DEFAULT_QUOTATION_INTRO);
  const [extraAmenitiesNote, setExtraAmenitiesNote] = useState(DEFAULT_EXTRA_AMENITIES_NOTE);
  const [regardsName, setRegardsName] = useState(DEFAULT_REGARDS_NAME);
  const [showAdvancedClauses, setShowAdvancedClauses] = useState(false);
  const [formError, setFormError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const filteredQuotations = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return quotations.filter((qt) => {
      if (!q) return true;
      const inItems = (qt.items || []).some((it) =>
        (it.description || '').toLowerCase().includes(q)
      );
      return (
        (qt.quotationNumber || '').toLowerCase().includes(q) ||
        (qt.toRecipient || '').toLowerCase().includes(q) ||
        (qt.introText || '').toLowerCase().includes(q) ||
        inItems
      );
    });
  }, [quotations, searchQuery]);

  const isSearchActive = searchQuery.trim().length > 0;
  const {
    paginatedItems: paginatedQuotations,
    currentPage,
    setCurrentPage,
    totalItems,
    loading: paginationLoading,
    showPagination,
  } = usePaginatedData({
    items: filteredQuotations,
    isSearchActive,
    collectionName: 'quotations',
    orderByField: 'createdAt',
    useRemotePagination: true,
    pageSize: 10,
  });

  const totalQuotedPortfolio = useMemo(() => {
    return quotations.reduce((sum, q) => sum + (Number(q.totalAmount) || 0), 0);
  }, [quotations]);

  const formTotalAmount = useMemo(() => {
    return items.reduce((sum, it) => sum + (Number(it.amount) || 0), 0);
  }, [items]);

  const openCreateModal = () => {
    setEditingQuotation(null);
    setFormDate(new Date().toISOString().split('T')[0]);
    setToRecipient('');
    setItems([createEmptyRow(1)]);
    setIntroText(DEFAULT_QUOTATION_INTRO);
    setExtraAmenitiesNote(DEFAULT_EXTRA_AMENITIES_NOTE);
    setRegardsName(DEFAULT_REGARDS_NAME);
    setShowAdvancedClauses(false);
    setFormError('');
    setIsEditorOpen(true);
  };

  const openEditModal = (qt: Quotation) => {
    setEditingQuotation(qt);
    setFormDate(qt.date || new Date().toISOString().split('T')[0]);
    setToRecipient(qt.toRecipient || '');
    setItems(
      qt.items && qt.items.length > 0
        ? qt.items.map((it) => ({ ...it }))
        : [createEmptyRow(1)]
    );
    setIntroText(qt.introText || DEFAULT_QUOTATION_INTRO);
    setExtraAmenitiesNote(qt.extraAmenitiesNote || DEFAULT_EXTRA_AMENITIES_NOTE);
    setRegardsName(qt.regardsName || DEFAULT_REGARDS_NAME);
    setShowAdvancedClauses(false);
    setFormError('');
    setIsEditorOpen(true);
  };

  const openBlankTemplatePreview = () => {
    setPreviewTarget({
      id: 'template-preview',
      quotationNumber: 'TEMPLATE',
      date: new Date().toISOString().split('T')[0],
      toRecipient: '[Client Name / Address]',
      introText: DEFAULT_QUOTATION_INTRO,
      items: [
        {
          id: 'sample-1',
          slNo: '1',
          description: '[Description of work]',
          qty: '[Qty]',
          amount: 0,
        },
      ],
      totalAmount: 0,
      extraAmenitiesNote: DEFAULT_EXTRA_AMENITIES_NOTE,
      regardsName: DEFAULT_REGARDS_NAME,
      createdAt: new Date().toISOString(),
    });
  };

  const handleAddRow = () => {
    setItems((prev) => [...prev, createEmptyRow(prev.length + 1)]);
  };

  const handleRemoveRow = (rowId: string) => {
    setItems((prev) => {
      if (prev.length <= 1) return prev;
      return prev.filter((r) => r.id !== rowId);
    });
  };

  const handleRowChange = (
    rowId: string,
    field: keyof QuotationItem,
    value: string
  ) => {
    setItems((prev) =>
      prev.map((row) => {
        if (row.id !== rowId) return row;
        if (field === 'amount') {
          const parsed = value === '' ? 0 : Number(value);
          return { ...row, amount: Number.isFinite(parsed) && parsed >= 0 ? parsed : 0 };
        }
        return { ...row, [field]: value };
      })
    );
  };

  const buildQuotationPayload = (): Omit<Quotation, 'id' | 'createdAt' | 'quotationNumber'> | null => {
    if (!formDate) {
      setFormError('Please select the quotation date.');
      return null;
    }
    if (!toRecipient.trim()) {
      setFormError('Please enter the "To" recipient details.');
      return null;
    }

    const sanitizedItems: QuotationItem[] = items.map((it, idx) => ({
      id: it.id,
      slNo: it.slNo.trim() || String(idx + 1),
      description: it.description.trim(),
      qty: it.qty.trim(),
      amount: Math.max(0, Number(it.amount) || 0),
    }));

    const hasAnyWorkItem = sanitizedItems.some(
      (it) => it.description.length > 0 || it.qty.length > 0 || it.amount > 0
    );
    if (!hasAnyWorkItem) {
      setFormError('Please add at least one work item row in the table.');
      return null;
    }

    const missingDesc = sanitizedItems.some((it) => !it.description);
    if (missingDesc) {
      setFormError('Please enter "Description of work" for every table row.');
      return null;
    }

    const totalAmount = sanitizedItems.reduce((sum, it) => sum + (Number(it.amount) || 0), 0);

    return {
      date: formDate,
      toRecipient: toRecipient.trim(),
      introText: introText.trim() || DEFAULT_QUOTATION_INTRO,
      items: sanitizedItems,
      totalAmount,
      extraAmenitiesNote: extraAmenitiesNote.trim() || DEFAULT_EXTRA_AMENITIES_NOTE,
      regardsName: regardsName.trim() || DEFAULT_REGARDS_NAME,
    };
  };

  const handlePreviewDraft = () => {
    setFormError('');
    const payload = buildQuotationPayload();
    if (!payload) return;

    setPreviewTarget({
      ...payload,
      id: editingQuotation?.id || 'draft-preview',
      quotationNumber: editingQuotation?.quotationNumber || 'DRAFT',
      createdAt: editingQuotation?.createdAt || new Date().toISOString(),
    });
  };

  const handleSaveQuotation = async (mode: 'preview' | 'download') => {
    setFormError('');
    const payload = buildQuotationPayload();
    if (!payload) return;

    try {
      setSubmitting(true);
      let savedQuotation: Quotation;

      if (editingQuotation) {
        await updateQuotation(editingQuotation.id, payload);
        savedQuotation = {
          ...editingQuotation,
          ...payload,
        };
      } else {
        const quotationNumber = `QTN-${String(quotations.length + 1).padStart(3, '0')}`;
        const newId = await addQuotation({
          ...payload,
          quotationNumber,
        });
        savedQuotation = {
          ...payload,
          id: newId,
          quotationNumber,
          createdAt: new Date().toISOString(),
        };
      }

      setIsEditorOpen(false);
      if (mode === 'download') {
        downloadQuotationPdf(savedQuotation);
      } else {
        setPreviewTarget(savedQuotation);
      }
    } catch (err) {
      console.error('Failed to save quotation:', err);
      setFormError('Failed to save quotation. Please try again.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-6 animate-in fade-in duration-150">
      {/* Header & CTAs */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-xl sm:text-2xl font-extrabold text-slate-900 tracking-tight flex items-center gap-2.5">
            <FileText className="w-6 h-6 text-amber-600" />
            <span>Client Quotations</span>
          </h1>
          <p className="text-xs sm:text-sm text-slate-500 mt-1">
            Generate Elite Homes construction quotations from the standard template, preview, and download PDF.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 w-full sm:w-auto">
          <button
            type="button"
            onClick={openBlankTemplatePreview}
            className="flex-1 sm:flex-initial inline-flex items-center justify-center gap-1.5 px-3.5 py-2.5 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 font-bold text-xs shadow-xs transition-all"
          >
            <Eye className="w-4 h-4 text-slate-500" />
            <span>View Template</span>
          </button>

          <button
            type="button"
            onClick={openCreateModal}
            className="flex-1 sm:flex-initial inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-amber-500 hover:bg-amber-600 text-slate-950 font-bold text-xs shadow-sm transition-all active:scale-95"
          >
            <Plus className="w-4 h-4 stroke-[2.5]" />
            <span>Add Quotation</span>
          </button>
        </div>
      </div>

      {/* Summary KPIs */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <div className="bg-white border border-slate-200 rounded-2xl p-4 sm:p-5 shadow-xs">
          <div className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
            Total Quotations Generated
          </div>
          <div className="text-2xl sm:text-3xl font-black text-slate-900 mt-1.5">
            {quotations.length}
          </div>
          <p className="text-[11px] text-slate-400 mt-1">Saved Elite Homes quotation documents</p>
        </div>

        <div className="bg-white border border-amber-200 rounded-2xl p-4 sm:p-5 shadow-xs">
          <div className="text-[11px] font-bold uppercase tracking-wider text-amber-800">
            Total Quoted Value
          </div>
          <div className="text-2xl sm:text-3xl font-black font-mono text-amber-700 mt-1.5">
            {formatCurrency(totalQuotedPortfolio)}
          </div>
          <p className="text-[11px] text-slate-400 mt-1">Combined value across all saved quotations</p>
        </div>
      </div>

      {/* Search Bar */}
      <div className="relative max-w-md">
        <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
        <input
          type="text"
          value={searchQuery}
          onChange={(e) => setSearchQuery(e.target.value)}
          placeholder="Search quotations by client, ref #, or work item..."
          className="w-full bg-white border border-slate-200 rounded-xl pl-10 pr-4 py-2.5 text-sm text-slate-900 placeholder-slate-400 shadow-xs focus:outline-none focus:border-amber-500"
        />
      </div>

      {/* Saved Quotations Register */}
      {filteredQuotations.length === 0 ? (
        <div className="bg-white border border-slate-200 rounded-2xl p-10 text-center space-y-3 shadow-xs">
          <div className="w-12 h-12 rounded-2xl bg-amber-50 border border-amber-200 text-amber-600 flex items-center justify-center mx-auto">
            <FileText className="w-6 h-6" />
          </div>
          <div>
            <p className="text-sm font-bold text-slate-900">
              {quotations.length === 0 ? 'No quotations created yet' : 'No matching quotations found'}
            </p>
            <p className="text-xs text-slate-500 mt-1 max-w-md mx-auto">
              {quotations.length === 0
                ? 'Click "Add Quotation" to fill Date, To, and work rows in the Elite Homes template, preview it, and download as a PDF.'
                : 'Try searching with a different client name, reference, or description.'}
            </p>
          </div>
          {quotations.length === 0 && (
            <button
              type="button"
              onClick={openCreateModal}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-amber-500 hover:bg-amber-600 text-slate-950 font-bold text-xs shadow-sm"
            >
              <Plus className="w-4 h-4 stroke-[2.5]" />
              <span>Create First Quotation</span>
            </button>
          )}
        </div>
      ) : (
        <div className="bg-white border border-slate-200 rounded-2xl shadow-xs overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs text-slate-700 min-w-[680px]">
              <thead className="bg-slate-50 text-slate-600 font-bold border-b border-slate-200 text-[10px] uppercase tracking-wider">
                <tr>
                  <th className="py-3.5 px-4">Ref # &amp; Date</th>
                  <th className="py-3.5 px-4">To (Recipient)</th>
                  <th className="py-3.5 px-4">Work Items</th>
                  <th className="py-3.5 px-4 text-right">Total Amount</th>
                  <th className="py-3.5 px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {paginatedQuotations.map((qt) => (
                  <tr key={qt.id} className="hover:bg-slate-50/80 transition-colors">
                    <td className="py-3.5 px-4 whitespace-nowrap">
                      <div className="font-mono font-bold text-slate-900">
                        {qt.quotationNumber || 'QTN'}
                      </div>
                      <div className="text-[11px] text-slate-500 mt-0.5">
                        {formatDate(qt.date)}
                      </div>
                    </td>

                    <td className="py-3.5 px-4 max-w-xs">
                      <div className="font-bold text-slate-900 whitespace-pre-line line-clamp-2">
                        {qt.toRecipient}
                      </div>
                    </td>

                    <td className="py-3.5 px-4 text-slate-600 max-w-sm">
                      <div className="font-semibold text-slate-800">
                        {qt.items?.length || 0} row{(qt.items?.length || 0) === 1 ? '' : 's'}
                      </div>
                      <div className="text-[11px] text-slate-500 truncate mt-0.5">
                        {(qt.items || [])
                          .map((i) => i.description)
                          .filter(Boolean)
                          .join(', ')}
                      </div>
                    </td>

                    <td className="py-3.5 px-4 text-right font-mono font-extrabold text-sm text-slate-900 whitespace-nowrap">
                      {formatCurrency(qt.totalAmount)}
                    </td>

                    <td className="py-3.5 px-4 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => setPreviewTarget(qt)}
                          className="p-1.5 rounded-lg text-slate-600 hover:text-slate-900 hover:bg-slate-100 transition-colors"
                          title="Preview Quotation"
                        >
                          <Eye className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => openEditModal(qt)}
                          className="p-1.5 rounded-lg text-slate-600 hover:text-amber-700 hover:bg-amber-50 transition-colors"
                          title="Edit Quotation"
                        >
                          <Pencil className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => downloadQuotationPdf(qt)}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-amber-50 hover:bg-amber-100 border border-amber-200 text-amber-900 font-bold text-[11px] transition-colors"
                          title="Download PDF"
                        >
                          <Download className="w-3.5 h-3.5" />
                          <span>PDF</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => setDeleteTarget(qt)}
                          className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 transition-colors"
                          title="Delete Quotation"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {showPagination && (
            <div className="p-3 border-t border-slate-200 bg-slate-50/40">
              <PaginationControls
                currentPage={currentPage}
                totalItems={totalItems}
                pageSize={10}
                loading={paginationLoading}
                itemLabel="quotations"
                onPageChange={setCurrentPage}
              />
            </div>
          )}
        </div>
      )}

      {/* Add / Edit Quotation Modal */}
      {isEditorOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-2 sm:p-5 bg-slate-900/60 backdrop-blur-sm overflow-y-auto">
          <div className="bg-white border border-slate-200 rounded-2xl w-full max-w-4xl shadow-2xl overflow-hidden my-auto text-slate-900 flex flex-col max-h-[95vh]">
            {/* Modal Header */}
            <div className="p-4 sm:p-5 border-b border-slate-200 flex items-center justify-between bg-slate-50/70 shrink-0">
              <div className="flex items-center gap-3">
                <div className="p-2 rounded-xl bg-amber-100 text-amber-700 border border-amber-200">
                  <FileText className="w-5 h-5" />
                </div>
                <div>
                  <h2 className="text-base font-bold text-slate-900">
                    {editingQuotation ? `Edit Quotation (${editingQuotation.quotationNumber})` : 'Add New Quotation'}
                  </h2>
                  <p className="text-[11px] text-slate-500">
                    Fill the editable fields (Date, To, and Table Work Rows) in the Elite Homes quotation template
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={() => setIsEditorOpen(false)}
                className="p-1.5 text-slate-400 hover:text-slate-700 rounded-lg hover:bg-slate-100"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Form Body */}
            <div className="overflow-y-auto p-4 sm:p-6 space-y-5 flex-1">
              {formError && (
                <div className="p-3 bg-rose-50 border border-rose-200 rounded-xl text-rose-700 text-xs font-semibold">
                  {formError}
                </div>
              )}

              {/* Centered Brand Banner Preview */}
              <div className="border border-slate-200 rounded-xl p-4 bg-slate-50/50 flex flex-col items-center">
                <img
                  src="/client-logo.jpg"
                  alt="ELITE HOMES"
                  className="h-16 w-auto object-contain"
                />
                <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 mt-1">
                  Template Header (Centered Automatically in PDF &amp; Preview)
                </span>
              </div>

              {/* Editable Header Inputs: To (left) & Date of creation (right) */}
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                <div className="md:col-span-2">
                  <label className="block text-xs font-bold text-slate-700 mb-1.5">
                    To (Recipient Name &amp; Address) *
                  </label>
                  <textarea
                    rows={3}
                    placeholder={'e.g. Mr. client name,\nFort Site, Chennai.'}
                    value={toRecipient}
                    onChange={(e) => setToRecipient(e.target.value)}
                    className="w-full bg-slate-50 border border-slate-300 rounded-xl px-3.5 py-2.5 text-sm text-slate-900 placeholder-slate-400 focus:outline-none focus:border-amber-500"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1.5">
                    Date of Creation (Right Corner) *
                  </label>
                  <div className="relative">
                    <Calendar className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      type="date"
                      value={formDate}
                      onChange={(e) => setFormDate(e.target.value)}
                      className="w-full bg-slate-50 border border-slate-300 rounded-xl pl-9 pr-3 py-2.5 text-sm text-slate-900 focus:outline-none focus:border-amber-500"
                    />
                  </div>
                </div>
              </div>

              {/* Dynamic Table Rows: SL No, Description of work, Qty, Amount */}
              <div className="space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <label className="block text-xs font-bold text-slate-800">
                      Quotation Work Table (Any Number of Rows) *
                    </label>
                    <p className="text-[11px] text-slate-500">
                      Enter SL No, Description of work, Qty, and Amount for each row
                    </p>
                  </div>

                  <button
                    type="button"
                    onClick={handleAddRow}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-blue-50 hover:bg-blue-100 border border-blue-200 text-blue-800 font-bold text-xs transition-colors"
                  >
                    <Plus className="w-3.5 h-3.5 stroke-[2.5]" />
                    <span>Add Row</span>
                  </button>
                </div>

                <div className="border border-slate-200 rounded-xl overflow-x-auto">
                  <table className="w-full text-left text-xs min-w-[600px]">
                    <thead className="bg-slate-800 text-white text-[11px] uppercase">
                      <tr>
                        <th className="py-2.5 px-3 w-20">SL No</th>
                        <th className="py-2.5 px-3">Description of work</th>
                        <th className="py-2.5 px-3 w-32">Qty</th>
                        <th className="py-2.5 px-3 w-36 text-right">Amount (₹)</th>
                        <th className="py-2.5 px-2 w-10 text-center"></th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-200 bg-white">
                      {items.map((row, idx) => (
                        <tr key={row.id}>
                          <td className="p-2 align-top">
                            <input
                              type="text"
                              value={row.slNo}
                              onChange={(e) => handleRowChange(row.id, 'slNo', e.target.value)}
                              placeholder={String(idx + 1)}
                              className="w-full bg-slate-50 border border-slate-200 rounded-lg px-2.5 py-2 text-xs text-center font-semibold focus:outline-none focus:border-amber-500"
                            />
                          </td>
                          <td className="p-2 align-top">
                            <textarea
                              rows={2}
                              value={row.description}
                              onChange={(e) => handleRowChange(row.id, 'description', e.target.value)}
                              placeholder="Enter work description..."
                              className="w-full bg-slate-50 border border-slate-200 rounded-lg px-2.5 py-2 text-xs focus:outline-none focus:border-amber-500"
                            />
                          </td>
                          <td className="p-2 align-top">
                            <input
                              type="text"
                              value={row.qty}
                              onChange={(e) => handleRowChange(row.id, 'qty', e.target.value)}
                              placeholder="e.g. 1200 Sq.ft"
                              className="w-full bg-slate-50 border border-slate-200 rounded-lg px-2.5 py-2 text-xs text-center focus:outline-none focus:border-amber-500"
                            />
                          </td>
                          <td className="p-2 align-top">
                            <div className="relative">
                              <IndianRupee className="w-3.5 h-3.5 text-slate-400 absolute left-2 top-1/2 -translate-y-1/2" />
                              <input
                                type="number"
                                min="0"
                                step="any"
                                value={row.amount || ''}
                                onChange={(e) => handleRowChange(row.id, 'amount', e.target.value)}
                                placeholder="0"
                                className="w-full bg-slate-50 border border-slate-200 rounded-lg pl-6 pr-2.5 py-2 text-xs text-right font-mono font-bold focus:outline-none focus:border-amber-500"
                              />
                            </div>
                          </td>
                          <td className="p-2 align-top text-center">
                            <button
                              type="button"
                              onClick={() => handleRemoveRow(row.id)}
                              disabled={items.length <= 1}
                              className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 disabled:opacity-30 disabled:cursor-not-allowed mt-0.5"
                              title="Remove Row"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                    <tfoot>
                      <tr className="bg-amber-50 border-t border-amber-200">
                        <td colSpan={3} className="py-2.5 px-3 text-right font-extrabold text-amber-950">
                          Total Quoted Amount:
                        </td>
                        <td className="py-2.5 px-3 text-right font-mono font-black text-sm text-amber-950">
                          {formatCurrency(formTotalAmount)}
                        </td>
                        <td></td>
                      </tr>
                    </tfoot>
                  </table>
                </div>
              </div>

              {/* Collapsible Template Intro / Specs / Regards Info */}
              <div className="border border-slate-200 rounded-xl overflow-hidden">
                <button
                  type="button"
                  onClick={() => setShowAdvancedClauses((prev) => !prev)}
                  className="w-full px-4 py-3 bg-slate-50 hover:bg-slate-100 flex items-center justify-between text-xs font-bold text-slate-700 transition-colors"
                >
                  <span>
                    Standard Template Content &amp; Specification Clauses ({QUOTATION_SPEC_SECTIONS.length} sections included)
                  </span>
                  {showAdvancedClauses ? (
                    <ChevronUp className="w-4 h-4 text-slate-500" />
                  ) : (
                    <ChevronDown className="w-4 h-4 text-slate-500" />
                  )}
                </button>

                {showAdvancedClauses && (
                  <div className="p-4 space-y-4 bg-white border-t border-slate-200 text-xs">
                    <div>
                      <label className="block text-xs font-bold text-slate-700 mb-1">
                        Opening Line
                      </label>
                      <input
                        type="text"
                        value={introText}
                        onChange={(e) => setIntroText(e.target.value)}
                        className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-xs text-slate-800 focus:outline-none focus:border-amber-500"
                      />
                    </div>

                    <div className="bg-slate-50 border border-slate-200 rounded-xl p-3 space-y-2 max-h-48 overflow-y-auto text-[11px] text-slate-600">
                      <div className="font-bold text-slate-800">
                        Included Fixed Specification Sections:
                      </div>
                      {QUOTATION_SPEC_SECTIONS.map((sec) => (
                        <div key={sec.title}>
                          <span className="font-bold text-slate-800">{sec.title}</span>{' '}
                          <span>({sec.items.length} point{sec.items.length === 1 ? '' : 's'})</span>
                        </div>
                      ))}
                    </div>

                    <div>
                      <label className="block text-xs font-bold text-slate-700 mb-1">
                        Extra Amenities Clause
                      </label>
                      <textarea
                        rows={2}
                        value={extraAmenitiesNote}
                        onChange={(e) => setExtraAmenitiesNote(e.target.value)}
                        className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-xs text-slate-800 focus:outline-none focus:border-amber-500"
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-bold text-slate-700 mb-1">
                        Regards Name
                      </label>
                      <input
                        type="text"
                        value={regardsName}
                        onChange={(e) => setRegardsName(e.target.value)}
                        className="w-full sm:w-64 bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-xs text-slate-800 focus:outline-none focus:border-amber-500"
                      />
                    </div>
                  </div>
                )}
              </div>
            </div>

            {/* Footer Actions */}
            <div className="p-4 sm:p-5 border-t border-slate-200 bg-slate-50 flex flex-wrap items-center justify-between gap-2.5 shrink-0">
              <button
                type="button"
                onClick={handlePreviewDraft}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl border border-slate-300 bg-white hover:bg-slate-100 text-xs font-bold text-slate-700"
              >
                <Eye className="w-4 h-4 text-slate-500" />
                <span>Preview Template</span>
              </button>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => setIsEditorOpen(false)}
                  className="px-4 py-2 rounded-xl border border-slate-200 bg-white text-xs font-semibold text-slate-600 hover:bg-slate-100"
                >
                  Cancel
                </button>

                <button
                  type="button"
                  disabled={submitting}
                  onClick={() => handleSaveQuotation('preview')}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white font-bold text-xs shadow-sm disabled:opacity-60"
                >
                  {submitting && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                  <span>Save &amp; Preview</span>
                </button>

                <button
                  type="button"
                  disabled={submitting}
                  onClick={() => handleSaveQuotation('download')}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-amber-500 hover:bg-amber-600 text-slate-950 font-bold text-xs shadow-sm disabled:opacity-60"
                >
                  {submitting ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <Download className="w-4 h-4 stroke-[2.5]" />
                  )}
                  <span>Save &amp; Download PDF</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Preview Modal */}
      {previewTarget && (
        <QuotationPreviewModal
          quotation={previewTarget}
          onClose={() => setPreviewTarget(null)}
          onEdit={
            previewTarget.id !== 'template-preview' && previewTarget.id !== 'draft-preview'
              ? () => {
                  const target = previewTarget;
                  setPreviewTarget(null);
                  openEditModal(target);
                }
              : undefined
          }
        />
      )}

      {/* Confirm Delete Quotation */}
      <ConfirmDeleteModal
        isOpen={Boolean(deleteTarget)}
        title="Delete Quotation?"
        itemName={
          deleteTarget
            ? `${deleteTarget.quotationNumber || 'Quotation'} — ${deleteTarget.toRecipient}`
            : undefined
        }
        description="This saved quotation will be permanently removed."
        onConfirm={async () => {
          if (deleteTarget) {
            await deleteQuotation(deleteTarget.id);
          }
        }}
        onClose={() => setDeleteTarget(null)}
      />
    </div>
  );
};

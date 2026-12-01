export function formatCurrency(amount: number): string {
  if (isNaN(amount)) return '₹0';
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: 0,
  }).format(amount);
}

export function formatCompactNumber(amount: number): string {
  if (isNaN(amount)) return '₹0';
  const abs = Math.abs(amount);
  const sign = amount < 0 ? '-' : '';

  if (abs >= 10000000) {
    return `${sign}₹${(abs / 10000000).toFixed(2)} Cr`;
  } else if (abs >= 100000) {
    return `${sign}₹${(abs / 100000).toFixed(2)} L`;
  } else if (abs >= 1000) {
    return `${sign}₹${(abs / 1000).toFixed(1)} k`;
  }
  return `${sign}₹${abs.toLocaleString('en-IN')}`;
}

export function formatDate(dateStr: string): string {
  if (!dateStr) return '-';
  try {
    const d = new Date(dateStr);
    return d.toLocaleDateString('en-IN', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
    });
  } catch {
    return dateStr;
  }
}

export function roundMoney(val: number): number {
  return Math.round((Number(val) || 0) * 100) / 100;
}

export type BillStatusLabel = 'Pending' | 'Paid' | 'Claimed';

function computeBillAmounts(params: {
  total: number;
  paidAmount?: number | null;
  pendingAmount?: number | null;
  status?: string;
}) {
  const total = Math.max(0, roundMoney(params.total));
  const rawStatus = (params.status || '').toLowerCase();
  const isClaimed = rawStatus === 'claimed';
  const isSettled = rawStatus === 'paid' || rawStatus === 'completed' || isClaimed;

  const paid =
    params.paidAmount !== undefined && params.paidAmount !== null
      ? Math.min(total, Math.max(0, roundMoney(params.paidAmount)))
      : isSettled
      ? total
      : 0;

  const pending = isClaimed
    ? 0
    : params.pendingAmount !== undefined && params.pendingAmount !== null
    ? Math.max(0, roundMoney(params.pendingAmount))
    : Math.max(0, roundMoney(total - paid));

  const isPaid = pending <= 0 && (total > 0 || isSettled);
  const statusLabel: BillStatusLabel = isClaimed ? 'Claimed' : isPaid ? 'Paid' : 'Pending';

  return {
    total,
    paid: isClaimed ? total : paid,
    pending,
    isPaid,
    isClaimed,
    isCompleted: isPaid,
    statusLabel,
  };
}

export function getVendorAmounts(vt: {
  totalAmount: number;
  paidAmount?: number;
  pendingAmount?: number;
  paymentStatus?: string;
}) {
  return computeBillAmounts({
    total: vt.totalAmount,
    paidAmount: vt.paidAmount,
    pendingAmount: vt.pendingAmount,
    status: vt.paymentStatus,
  });
}

export function getWageAmounts(w: {
  totalAmount: number;
  paidAmount?: number;
  pendingAmount?: number;
  status: string;
}) {
  return computeBillAmounts({
    total: w.totalAmount,
    paidAmount: w.paidAmount,
    pendingAmount: w.pendingAmount,
    status: w.status,
  });
}

export function getExpenseAmounts(e: {
  amount: number;
  paidAmount?: number;
  pendingAmount?: number;
  status: string;
}) {
  return computeBillAmounts({
    total: e.amount,
    paidAmount: e.paidAmount,
    pendingAmount: e.pendingAmount,
    status: e.status,
  });
}


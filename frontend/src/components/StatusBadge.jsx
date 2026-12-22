const STYLES = {
  pending: 'bg-amber-100 text-amber-800',
  approved: 'bg-brand-100 text-brand-700',
  rejected: 'bg-red-100 text-red-700',
  reserved: 'bg-amber-100 text-amber-800',
  paid: 'bg-blue-100 text-blue-800',
  collected: 'bg-brand-100 text-brand-700',
  expired: 'bg-stone-200 text-stone-600',
  refunded: 'bg-purple-100 text-purple-800',
  created: 'bg-stone-100 text-stone-700',
  failed: 'bg-red-100 text-red-700',
};

const LABELS = {
  pending: 'Waiting',
  approved: 'Approved',
  rejected: 'Rejected',
  reserved: 'Unpaid (10 min hold)',
  paid: 'Paid — Ready',
  collected: 'Collected',
  expired: 'Expired',
  refunded: 'Refunded',
};

export default function StatusBadge({ status }) {
  const cls = STYLES[status] || 'bg-stone-100 text-stone-700';
  const label = LABELS[status] || status;
  return (
    <span className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-semibold ${cls}`}>
      {label}
    </span>
  );
}

import { AlertCircle, CheckCircle2, Loader2 } from 'lucide-react';

export function LoadingState({ message = 'Loading…' }) {
  return (
    <div className="flex flex-col items-center justify-center gap-2 py-12 text-stone-500">
      <Loader2 className="h-7 w-7 animate-spin text-brand-600" />
      <p className="text-sm font-medium">{message}</p>
    </div>
  );
}

export function ErrorBanner({ message, onRetry }) {
  if (!message) return null;
  return (
    <div className="flex items-start gap-2.5 rounded-2xl border border-red-200 bg-red-50 p-3.5 text-sm text-red-800">
      <AlertCircle className="mt-0.5 h-5 w-5 shrink-0 text-red-600" />
      <div className="flex-1">
        <p className="font-medium">{message}</p>
        {onRetry && (
          <button
            type="button"
            onClick={onRetry}
            className="mt-1.5 text-xs font-semibold underline"
          >
            Try again
          </button>
        )}
      </div>
    </div>
  );
}

export function SuccessBanner({ message }) {
  if (!message) return null;
  return (
    <div className="flex items-start gap-2.5 rounded-2xl border border-brand-200 bg-brand-50 p-3.5 text-sm text-brand-700">
      <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-brand-600" />
      <p className="font-medium">{message}</p>
    </div>
  );
}

export function EmptyState({ icon: Icon, title, subtitle, action }) {
  return (
    <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-stone-300 bg-white px-5 py-10 text-center">
      {Icon && <Icon className="mb-2 h-9 w-9 text-stone-400" />}
      <p className="text-base font-semibold text-stone-800">{title}</p>
      {subtitle && <p className="mt-1 text-sm text-stone-500">{subtitle}</p>}
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}

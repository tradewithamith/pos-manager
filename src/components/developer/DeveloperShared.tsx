import { useEffect, useState, type ReactNode } from 'react';
import { AlertTriangle, Building2, X } from 'lucide-react';
import { developerApi } from '../../services/developerApi.ts';

export function StatusTag({
  status,
  label,
}: {
  status: string;
  label?: string;
}) {
  const normalized = status.toLowerCase();
  let classes = 'border-slate-200 bg-slate-100 text-slate-700';

  if (
    normalized === 'active' ||
    normalized === 'deployed' ||
    normalized === 'succeeded'
  ) {
    classes = 'border-emerald-200 bg-emerald-50 text-emerald-700';
  } else if (normalized === 'prepared') {
    classes = 'border-blue-200 bg-blue-50 text-blue-700';
  } else if (
    normalized === 'draft' ||
    normalized === 'provisioning' ||
    normalized === 'in_progress'
  ) {
    classes = 'border-amber-200 bg-amber-50 text-amber-800';
  } else if (
    normalized === 'suspended' ||
    normalized === 'expired' ||
    normalized === 'failed'
  ) {
    classes = 'border-red-200 bg-red-50 text-red-700';
  }

  return (
    <span
      className={`inline-flex items-center rounded border px-2 py-0.5 text-xs font-medium capitalize whitespace-nowrap ${classes}`}
    >
      {label ?? status.replace(/_/g, ' ')}
    </span>
  );
}

export function ProtectedLogoImage({
  fileKey,
  previewDataUrl,
  alt,
  className = 'h-12 w-12 object-contain',
}: {
  fileKey?: string;
  previewDataUrl?: string | null;
  alt: string;
  className?: string;
}) {
  const [blobUrl, setBlobUrl] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    if (previewDataUrl) {
      setBlobUrl(previewDataUrl);
      setFailed(false);
      return;
    }
    if (!fileKey) {
      setBlobUrl(null);
      setFailed(false);
      return;
    }
    let active = true;
    let createdUrl: string | null = null;
    setFailed(false);

    developerApi
      .fetchProtectedLogoBlobUrl(fileKey)
      .then((url) => {
        if (!active) {
          URL.revokeObjectURL(url);
          return;
        }
        createdUrl = url;
        setBlobUrl(url);
      })
      .catch(() => {
        if (active) setFailed(true);
      });

    return () => {
      active = false;
      if (createdUrl) URL.revokeObjectURL(createdUrl);
    };
  }, [fileKey, previewDataUrl]);

  if (!blobUrl || failed) {
    return (
      <div
        className={`flex items-center justify-center rounded-lg border border-slate-200 bg-slate-50 text-slate-400 ${className}`}
      >
        <Building2 className="h-5 w-5" />
      </div>
    );
  }

  return <img src={blobUrl} alt={alt} className={className} />;
}

export function BrandingReceiptPreview({
  businessName,
  posDisplayName,
  primaryColor,
  secondaryColor,
  receiptHeader,
  receiptFooter,
  address,
  phone,
  email,
  logoFileKey,
  previewDataUrl,
}: {
  businessName: string;
  posDisplayName: string;
  primaryColor: string;
  secondaryColor: string;
  receiptHeader: string;
  receiptFooter: string;
  address: string;
  phone: string;
  email: string;
  logoFileKey?: string;
  previewDataUrl?: string | null;
}) {
  return (
    <div className="rounded-xl border border-slate-200 bg-white overflow-hidden">
      {/* POS Top Header Preview */}
      <div
        className="flex items-center justify-between px-4 py-3 text-white"
        style={{ backgroundColor: primaryColor || '#0F172A' }}
      >
        <div className="flex items-center gap-3 min-w-0">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center overflow-hidden rounded-md bg-white p-1">
            <ProtectedLogoImage
              fileKey={logoFileKey}
              previewDataUrl={previewDataUrl}
              alt={businessName || 'Client Logo'}
              className="h-full w-full object-contain"
            />
          </div>
          <div className="min-w-0">
            <div className="truncate text-sm font-semibold">
              {posDisplayName || businessName || 'Client POS Counter'}
            </div>
            <div className="truncate text-xs opacity-80">
              {businessName || 'Registered Client Store'}
            </div>
          </div>
        </div>
        <span
          className="rounded px-2.5 py-1 text-xs font-semibold text-white shrink-0"
          style={{ backgroundColor: secondaryColor || '#1D4ED8' }}
        >
          Register Preview
        </span>
      </div>

      {/* Thermal Receipt Mockup Preview */}
      <div className="bg-slate-50 p-4">
        <div className="mx-auto max-w-xs rounded-lg border border-dashed border-slate-300 bg-white p-4 font-mono text-xs text-slate-800">
          <div className="flex flex-col items-center text-center">
            {(logoFileKey || previewDataUrl) && (
              <div className="mb-2 h-10 w-10 overflow-hidden">
                <ProtectedLogoImage
                  fileKey={logoFileKey}
                  previewDataUrl={previewDataUrl}
                  alt="Receipt Logo"
                  className="h-full w-full object-contain"
                />
              </div>
            )}
            <div className="font-bold text-slate-900 uppercase">
              {businessName || 'CLIENT BUSINESS NAME'}
            </div>
            {address && (
              <div className="mt-0.5 text-[11px] text-slate-500">{address}</div>
            )}
            {(phone || email) && (
              <div className="text-[11px] text-slate-500">
                {[phone, email].filter(Boolean).join(' · ')}
              </div>
            )}
            {receiptHeader && (
              <div className="mt-1.5 border-t border-slate-200 pt-1 text-[11px] text-slate-600">
                {receiptHeader}
              </div>
            )}
          </div>

          <div className="my-3 border-y border-dashed border-slate-200 py-2 space-y-1">
            <div className="flex justify-between">
              <span>Sample Item x 1</span>
              <span className="tabular-nums">$25.00</span>
            </div>
            <div className="flex justify-between font-bold text-slate-900">
              <span>TOTAL</span>
              <span className="tabular-nums">$25.00</span>
            </div>
          </div>

          <div className="text-center text-[11px] text-slate-600">
            {receiptFooter || 'Thank you for your business!'}
          </div>
        </div>
      </div>
    </div>
  );
}

export function ConfirmDialog({
  open,
  title,
  message,
  confirmLabel,
  danger = false,
  loading = false,
  onConfirm,
  onCancel,
  children,
}: {
  open: boolean;
  title: string;
  message: string;
  confirmLabel: string;
  danger?: boolean;
  loading?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
  children?: ReactNode;
}) {
  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
      <div className="w-full max-w-md rounded-xl border border-slate-200 bg-white p-6 shadow-xl">
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-3">
            <div
              className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-lg ${
                danger
                  ? 'bg-red-50 text-red-600'
                  : 'bg-blue-50 text-blue-700'
              }`}
            >
              <AlertTriangle className="h-4 w-4" />
            </div>
            <h3 className="font-display text-base font-semibold text-slate-900">
              {title}
            </h3>
          </div>
          <button
            type="button"
            onClick={onCancel}
            className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-600"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <p className="mt-3 text-sm leading-relaxed text-slate-600">
          {message}
        </p>

        {children && <div className="mt-3">{children}</div>}

        <div className="mt-5 flex justify-end gap-2.5">
          <button
            type="button"
            onClick={onCancel}
            disabled={loading}
            className="rounded-lg border border-slate-200 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={onConfirm}
            disabled={loading}
            className={`rounded-lg px-4 py-2 text-xs font-semibold text-white disabled:opacity-50 ${
              danger
                ? 'bg-red-600 hover:bg-red-700'
                : 'bg-blue-700 hover:bg-blue-800'
            }`}
          >
            {loading ? 'Processing...' : confirmLabel}
          </button>
        </div>
      </div>
    </div>
  );
}

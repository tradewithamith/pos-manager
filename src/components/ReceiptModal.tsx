import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Download, Printer, X } from 'lucide-react';
import type { Sale, StoreSettings } from '../types/pos.ts';
import { formatCents, formatDateTime, formatTaxBps } from '../utils/format.ts';

interface ReceiptModalProps {
  sale: Sale | null;
  settings: StoreSettings;
  onClose: () => void;
}

function escapeHtml(value: string): string {
  return value
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

export function ReceiptModal({ sale, settings, onClose }: ReceiptModalProps) {
  const [printNotice, setPrintNotice] = useState<string | null>(null);
  const cleanupPrintRef = useRef<(() => void) | null>(null);

  useEffect(() => {
    setPrintNotice(null);
    return () => {
      cleanupPrintRef.current?.();
      cleanupPrintRef.current = null;
    };
  }, [sale?.id]);

  if (!sale) return null;

  const fmt = (cents: number) =>
    formatCents(cents, settings.currencySymbol, settings.currencyCode);

  const handlePrint = () => {
    cleanupPrintRef.current?.();
    setPrintNotice(null);
    let didOpenPrintDialog = false;

    const onBeforePrint = () => {
      didOpenPrintDialog = true;
    };

    const cleanup = () => {
      window.clearTimeout(timerId);
      window.removeEventListener('beforeprint', onBeforePrint);
      window.removeEventListener('afterprint', cleanup);
      cleanupPrintRef.current = null;
    };

    window.addEventListener('beforeprint', onBeforePrint);
    window.addEventListener('afterprint', cleanup);

    const timerId = window.setTimeout(() => {
      window.removeEventListener('beforeprint', onBeforePrint);
      if (!didOpenPrintDialog) {
        cleanup();
        setPrintNotice(
          'Your embedded preview blocked the native print dialog. Press Ctrl+P (or Cmd+P) or download the standalone receipt below to print.',
        );
      }
    }, 250);

    cleanupPrintRef.current = cleanup;

    try {
      window.print();
    } catch {
      // Handled by sandbox/blocked print detection above
    }
  };

  const handleDownloadPrintableHtml = () => {
    const receiptEl = document.getElementById('printable-receipt');
    if (!receiptEl) return;

    const html = `<!doctype html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <title>Receipt ${escapeHtml(sale.receiptNumber)}</title>
  <style>
    @page { size: auto; margin: 8mm; }
    body { font-family: ui-monospace, SFMono-Regular, Menlo, monospace; margin: 0; padding: 16px; color: #000; background: #fff; font-size: 12px; }
    .receipt { max-width: 80mm; margin: 0 auto; }
    .row { display: flex; justify-content: space-between; gap: 8px; margin: 4px 0; }
    .center { text-align: center; }
    .bold { font-weight: 700; }
    .muted { color: #475569; font-size: 11px; }
    .divider { border-top: 1px dashed #cbd5e1; margin: 10px 0; }
    .void-box { border: 1px solid #dc2626; padding: 4px; text-align: center; color: #b91c1c; font-weight: 700; margin-top: 6px; }
  </style>
</head>
<body onload="window.print()">
  <div class="receipt">
    <div class="center">
      <div class="bold" style="font-size:14px;text-transform:uppercase;">${escapeHtml(settings.storeName)}</div>
      ${settings.address ? `<div class="muted">${escapeHtml(settings.address)}</div>` : ''}
      ${settings.phone ? `<div class="muted">Tel: ${escapeHtml(settings.phone)}</div>` : ''}
      ${settings.receiptHeader ? `<div class="divider"></div><div class="muted">${escapeHtml(settings.receiptHeader)}</div>` : ''}
    </div>
    <div class="divider"></div>
    <div class="row"><span class="muted">Receipt #</span><span class="bold">${escapeHtml(sale.receiptNumber)}</span></div>
    <div class="row"><span class="muted">Date</span><span>${escapeHtml(formatDateTime(sale.createdAt))}</span></div>
    <div class="row"><span class="muted">Cashier</span><span>${escapeHtml(sale.cashierName)}</span></div>
    <div class="row"><span class="muted">Customer</span><span>${escapeHtml(sale.customerName)}</span></div>
    ${sale.status === 'voided' ? '<div class="void-box">VOIDED TRANSACTION</div>' : ''}
    <div class="divider"></div>
    ${(sale.items ?? [])
      .map((item) => {
        const meta = item.metadataJson;
        const metaLines: string[] = [];
        if (meta?.serialNumbers && meta.serialNumbers.length > 0) {
          metaLines.push(`S/N: ${meta.serialNumbers.join(', ')}`);
        }
        if (meta?.imeis && meta.imeis.length > 0) {
          metaLines.push(`IMEI: ${meta.imeis.join(', ')}`);
        }
        if (meta?.warrantyMonths && meta.warrantyMonths > 0) {
          const certs = meta.warrantyCertificateNumbers?.join(', ') || '';
          metaLines.push(
            `Warranty: ${meta.warrantyMonths} mo${certs ? ` (${certs})` : ''}`,
          );
        }
        if (meta?.jewellerySpec) {
          const js = meta.jewellerySpec;
          const parts: string[] = [];
          if (js.metalType || js.purityLabel) {
            parts.push(`${js.metalType ?? ''} ${js.purityLabel ?? ''}`.trim());
          }
          if (js.weightGrams) parts.push(`${js.weightGrams}g`);
          if (js.makingChargeCents) parts.push(`Making ${fmt(js.makingChargeCents)}`);
          if (js.stoneChargeCents) parts.push(`Stone ${fmt(js.stoneChargeCents)}`);
          if (parts.length > 0) metaLines.push(parts.join(' · '));
        }
        return `
      <div>
        <div class="row bold"><span>${escapeHtml(item.productName)}</span><span>${escapeHtml(fmt(item.lineSubtotalCents))}</span></div>
        <div class="row muted"><span>${item.quantity} x ${escapeHtml(fmt(item.unitPriceCents))}</span><span>${escapeHtml(item.productSku)}</span></div>
        ${metaLines.map((line) => `<div class="muted" style="font-size:10px;">${escapeHtml(line)}</div>`).join('')}
      </div>`;
      })
      .join('')}
    <div class="divider"></div>
    <div class="row"><span class="muted">Subtotal</span><span>${escapeHtml(fmt(sale.subtotalCents))}</span></div>
    ${sale.discountCents > 0 ? `<div class="row"><span>Discount${sale.discountType === 'percent' ? ` (${sale.discountValue}%)` : ''}</span><span>-${escapeHtml(fmt(sale.discountCents))}</span></div>` : ''}
    <div class="row"><span class="muted">${escapeHtml(settings.taxLabel)} (${escapeHtml(formatTaxBps(sale.taxRateBps))})</span><span>${escapeHtml(fmt(sale.taxCents))}</span></div>
    <div class="row bold" style="font-size:14px;border-top:1px solid #cbd5e1;padding-top:6px;"><span>Total</span><span>${escapeHtml(fmt(sale.totalCents))}</span></div>
    <div class="divider"></div>
    <div class="row"><span class="muted">Payment Method</span><span style="text-transform:uppercase;">${escapeHtml(sale.paymentMethod)}</span></div>
    ${sale.paymentReference ? `<div class="row"><span class="muted">Reference</span><span>${escapeHtml(sale.paymentReference)}</span></div>` : ''}
    <div class="row"><span class="muted">Amount Tendered</span><span>${escapeHtml(fmt(sale.amountTenderedCents))}</span></div>
    ${sale.paymentMethod === 'cash' ? `<div class="row bold"><span>Change Due</span><span>${escapeHtml(fmt(sale.changeDueCents))}</span></div>` : ''}
    ${
      sale.deliveryOrder
        ? `<div class="divider"></div>
           <div class="row bold"><span>Delivery #</span><span>${escapeHtml(sale.deliveryOrder.deliveryNumber)}</span></div>
           <div class="muted">To: ${escapeHtml(sale.deliveryOrder.deliveryAddress)}</div>
           ${sale.deliveryOrder.contactPhone ? `<div class="muted">Phone: ${escapeHtml(sale.deliveryOrder.contactPhone)}</div>` : ''}`
        : ''
    }
    ${sale.notes ? `<div class="divider"></div><div class="muted">Note: ${escapeHtml(sale.notes)}</div>` : ''}
    ${settings.receiptFooter ? `<div class="divider"></div><div class="center muted">${escapeHtml(settings.receiptFooter)}</div>` : ''}
  </div>
</body>
</html>`;

    const blob = new Blob([html], { type: 'text/html;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `receipt-${sale.receiptNumber}.html`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
  };

  return createPortal(
    <div
      className="receipt-print-overlay fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-[1px]"
      role="dialog"
      aria-modal="true"
      aria-label="Printable receipt"
    >
      <div className="receipt-print-shell flex max-h-[90vh] w-full max-w-md flex-col rounded-xl border border-slate-200 bg-white shadow-xl">
        <div className="no-print flex items-center justify-between border-b border-slate-200 px-5 py-4">
          <h2 className="font-display text-base font-semibold text-slate-900">
            Receipt · {sale.receiptNumber}
          </h2>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handlePrint}
              className="flex items-center gap-1.5 rounded-lg bg-slate-900 px-3.5 py-2 text-xs font-semibold text-white transition-colors hover:bg-slate-800 whitespace-nowrap shrink-0"
            >
              <Printer className="h-3.5 w-3.5" />
              <span>Print Receipt</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-600"
              aria-label="Close receipt"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {printNotice && (
          <div className="no-print flex flex-col gap-2 border-b border-amber-200 bg-amber-50 px-5 py-3 text-xs text-amber-900">
            <p>{printNotice}</p>
            <div>
              <button
                type="button"
                onClick={handleDownloadPrintableHtml}
                className="inline-flex items-center gap-1.5 rounded-md border border-amber-300 bg-white px-2.5 py-1.5 text-xs font-semibold text-amber-900 hover:bg-amber-100 whitespace-nowrap"
              >
                <Download className="h-3.5 w-3.5" />
                <span>Download Printable Receipt</span>
              </button>
            </div>
          </div>
        )}

        <div className="receipt-print-scroll overflow-y-auto bg-slate-100 p-5">
          <div
            id="printable-receipt"
            className="mx-auto w-full max-w-[340px] rounded-lg border border-slate-200 bg-white p-5 font-mono text-xs text-slate-900 shadow-sm"
          >
            <div className="text-center">
              <div className="text-sm font-bold uppercase tracking-wide">
                {settings.storeName}
              </div>
              {settings.address && (
                <div className="mt-1 text-[11px] text-slate-600">
                  {settings.address}
                </div>
              )}
              {settings.phone && (
                <div className="text-[11px] text-slate-600">
                  Tel: {settings.phone}
                </div>
              )}
              {settings.receiptHeader && (
                <div className="mt-2 border-t border-dashed border-slate-300 pt-2 text-[11px] text-slate-700">
                  {settings.receiptHeader}
                </div>
              )}
            </div>

            <div className="my-3 border-t border-dashed border-slate-300" />

            <div className="space-y-1 text-[11px]">
              <div className="flex justify-between">
                <span className="text-slate-500">Receipt #</span>
                <span className="font-semibold tabular-nums">
                  {sale.receiptNumber}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">Date</span>
                <span className="tabular-nums">
                  {formatDateTime(sale.createdAt)}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">Cashier</span>
                <span>{sale.cashierName}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">Customer</span>
                <span>{sale.customerName}</span>
              </div>
              {sale.status === 'voided' && (
                <div className="mt-1 border border-red-300 bg-red-50 px-2 py-1 text-center font-bold uppercase text-red-700">
                  VOIDED TRANSACTION
                </div>
              )}
            </div>

            <div className="my-3 border-t border-dashed border-slate-300" />

            <div className="space-y-2">
              {(sale.items ?? []).map((item) => {
                const meta = item.metadataJson;
                return (
                  <div key={item.id} className="space-y-0.5">
                    <div className="flex justify-between gap-2 font-medium">
                      <span className="truncate">{item.productName}</span>
                      <span className="shrink-0 tabular-nums">
                        {fmt(item.lineSubtotalCents)}
                      </span>
                    </div>
                    <div className="flex justify-between text-[11px] text-slate-500 tabular-nums">
                      <span>
                        {item.quantity} x {fmt(item.unitPriceCents)}
                      </span>
                      <span>{item.productSku}</span>
                    </div>
                    {meta?.serialNumbers && meta.serialNumbers.length > 0 && (
                      <div className="text-[10px] text-slate-600">
                        S/N: {meta.serialNumbers.join(', ')}
                      </div>
                    )}
                    {meta?.imeis && meta.imeis.length > 0 && (
                      <div className="text-[10px] text-slate-600">
                        IMEI: {meta.imeis.join(', ')}
                      </div>
                    )}
                    {meta?.warrantyMonths && meta.warrantyMonths > 0 && (
                      <div className="text-[10px] text-slate-600">
                        Warranty: {meta.warrantyMonths} mo
                        {meta.warrantyCertificateNumbers?.length
                          ? ` (${meta.warrantyCertificateNumbers.join(', ')})`
                          : ''}
                      </div>
                    )}
                    {meta?.jewellerySpec && (
                      <div className="text-[10px] text-slate-600">
                        {[
                          `${meta.jewellerySpec.metalType ?? ''} ${meta.jewellerySpec.purityLabel ?? ''}`.trim(),
                          meta.jewellerySpec.weightGrams
                            ? `${meta.jewellerySpec.weightGrams}g`
                            : '',
                          meta.jewellerySpec.makingChargeCents
                            ? `Making ${fmt(meta.jewellerySpec.makingChargeCents)}`
                            : '',
                          meta.jewellerySpec.stoneChargeCents
                            ? `Stone ${fmt(meta.jewellerySpec.stoneChargeCents)}`
                            : '',
                        ]
                          .filter(Boolean)
                          .join(' · ')}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>

            <div className="my-3 border-t border-dashed border-slate-300" />

            <div className="space-y-1 text-[11px] tabular-nums">
              <div className="flex justify-between">
                <span className="text-slate-600">Subtotal</span>
                <span>{fmt(sale.subtotalCents)}</span>
              </div>
              {sale.discountCents > 0 && (
                <div className="flex justify-between text-emerald-700">
                  <span>
                    Discount
                    {sale.discountType === 'percent'
                      ? ` (${sale.discountValue}%)`
                      : ''}
                  </span>
                  <span>-{fmt(sale.discountCents)}</span>
                </div>
              )}
              <div className="flex justify-between">
                <span className="text-slate-600">
                  {settings.taxLabel} ({formatTaxBps(sale.taxRateBps)})
                </span>
                <span>{fmt(sale.taxCents)}</span>
              </div>
              <div className="flex justify-between border-t border-slate-200 pt-1.5 text-sm font-bold">
                <span>Total</span>
                <span>{fmt(sale.totalCents)}</span>
              </div>
            </div>

            <div className="my-3 border-t border-dashed border-slate-300" />

            <div className="space-y-1 text-[11px] tabular-nums">
              <div className="flex justify-between">
                <span className="text-slate-600">Payment Method</span>
                <span className="uppercase">{sale.paymentMethod}</span>
              </div>
              {sale.paymentReference && (
                <div className="flex justify-between">
                  <span className="text-slate-600">Reference</span>
                  <span>{sale.paymentReference}</span>
                </div>
              )}
              <div className="flex justify-between">
                <span className="text-slate-600">Amount Tendered</span>
                <span>{fmt(sale.amountTenderedCents)}</span>
              </div>
              {sale.paymentMethod === 'cash' && (
                <div className="flex justify-between font-semibold">
                  <span>Change Due</span>
                  <span>{fmt(sale.changeDueCents)}</span>
                </div>
              )}
            </div>

            {sale.deliveryOrder && (
              <>
                <div className="my-3 border-t border-dashed border-slate-300" />
                <div className="space-y-0.5 text-[11px] text-slate-700">
                  <div className="flex justify-between font-semibold">
                    <span>Delivery</span>
                    <span>{sale.deliveryOrder.deliveryNumber}</span>
                  </div>
                  <div>{sale.deliveryOrder.deliveryAddress}</div>
                  {sale.deliveryOrder.contactPhone && (
                    <div className="text-slate-500">
                      Tel: {sale.deliveryOrder.contactPhone}
                    </div>
                  )}
                </div>
              </>
            )}

            {sale.notes && (
              <>
                <div className="my-3 border-t border-dashed border-slate-300" />
                <div className="text-[11px] text-slate-600">
                  Note: {sale.notes}
                </div>
              </>
            )}

            {settings.receiptFooter && (
              <>
                <div className="my-3 border-t border-dashed border-slate-300" />
                <div className="text-center text-[11px] text-slate-600">
                  {settings.receiptFooter}
                </div>
              </>
            )}
          </div>
        </div>
      </div>
    </div>,
    document.body,
  );
}

import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { Ban, Printer, Search, X } from 'lucide-react';
import { posApi } from '../services/api.ts';
import type { Sale, StoreSettings, UserRole } from '../types/pos.ts';
import { formatCents, formatDateTime } from '../utils/format.ts';
import { ReceiptModal } from './ReceiptModal.tsx';

interface SalesHistoryViewProps {
  settings: StoreSettings;
  userRole: UserRole;
}

export function SalesHistoryView({
  settings,
  userRole,
}: SalesHistoryViewProps) {
  const canVoid = userRole === 'admin' || userRole === 'manager';

  const [sales, setSales] = useState<Sale[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [search, setSearch] = useState('');
  const [paymentFilter, setPaymentFilter] = useState('all');
  const [statusFilter, setStatusFilter] = useState('all');
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');

  const [activeSale, setActiveSale] = useState<Sale | null>(null);
  const [voidTarget, setVoidTarget] = useState<Sale | null>(null);
  const [voidReason, setVoidReason] = useState('');
  const [voiding, setVoiding] = useState(false);

  const loadSales = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await posApi.listSales({
        search: search.trim() || undefined,
        paymentMethod: paymentFilter,
        status: statusFilter,
        fromDate: fromDate || undefined,
        toDate: toDate || undefined,
      });
      setSales(res.sales);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Failed to load sales history.',
      );
    } finally {
      setLoading(false);
    }
  }, [search, paymentFilter, statusFilter, fromDate, toDate]);

  useEffect(() => {
    const timer = setTimeout(() => {
      void loadSales();
    }, 150);
    return () => clearTimeout(timer);
  }, [loadSales]);

  const fmt = (cents: number) =>
    formatCents(cents, settings.currencySymbol, settings.currencyCode);

  const handleOpenReceipt = async (saleId: number) => {
    try {
      const res = await posApi.getSale(saleId);
      setActiveSale(res.sale);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load receipt.');
    }
  };

  const handleVoidSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!voidTarget) return;
    setVoiding(true);
    setError(null);
    try {
      await posApi.voidSale(voidTarget.id, voidReason.trim());
      setVoidTarget(null);
      setVoidReason('');
      await loadSales();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to void sale.');
    } finally {
      setVoiding(false);
    }
  };

  return (
    <div className="space-y-5">
      <div className="grid grid-cols-1 gap-3 rounded-xl border border-slate-200 bg-white p-4 md:grid-cols-12">
        <div className="relative md:col-span-4">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Receipt #, customer, or cashier"
            className="w-full rounded-lg border border-slate-300 bg-white py-2 pl-9 pr-3 text-sm focus:border-blue-600 focus:outline-none"
          />
        </div>

        <div className="md:col-span-2">
          <select
            value={paymentFilter}
            onChange={(e) => setPaymentFilter(e.target.value)}
            aria-label="Payment method filter"
            className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-700 focus:border-blue-600 focus:outline-none"
          >
            <option value="all">All Methods</option>
            <option value="cash">Cash</option>
            <option value="card">Card</option>
            <option value="other">Other</option>
          </select>
        </div>

        <div className="md:col-span-2">
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            aria-label="Status filter"
            className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-700 focus:border-blue-600 focus:outline-none"
          >
            <option value="all">All Statuses</option>
            <option value="completed">Completed</option>
            <option value="voided">Voided</option>
          </select>
        </div>

        <div className="md:col-span-2">
          <input
            type="date"
            value={fromDate}
            onChange={(e) => setFromDate(e.target.value)}
            aria-label="From date"
            className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-700 focus:border-blue-600 focus:outline-none"
          />
        </div>

        <div className="md:col-span-2">
          <input
            type="date"
            value={toDate}
            onChange={(e) => setToDate(e.target.value)}
            aria-label="To date"
            className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-700 focus:border-blue-600 focus:outline-none"
          />
        </div>
      </div>

      {error && (
        <div
          role="alert"
          className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700"
        >
          {error}
        </div>
      )}

      <div className="overflow-hidden rounded-xl border border-slate-200 bg-white">
        {loading ? (
          <div className="space-y-3 p-6">
            {Array.from({ length: 5 }).map((_, i) => (
              <div
                key={i}
                className="h-10 animate-pulse rounded bg-slate-100"
              />
            ))}
          </div>
        ) : sales.length === 0 ? (
          <div className="p-12 text-center">
            <p className="text-sm font-medium text-slate-900">
              No sales records found
            </p>
            <p className="mt-1 text-xs text-slate-500">
              Completed POS checkouts will appear here immediately.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/70 text-xs font-medium text-slate-500">
                  <th className="px-4 py-3">Receipt #</th>
                  <th className="px-4 py-3">Date &amp; Time</th>
                  <th className="px-4 py-3">Customer</th>
                  <th className="px-4 py-3">Cashier</th>
                  <th className="px-4 py-3 text-right">Items</th>
                  <th className="px-4 py-3">Payment</th>
                  <th className="px-4 py-3 text-right">Total</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 tabular-nums">
                {sales.map((sale) => (
                  <tr key={sale.id} className="hover:bg-slate-50/80">
                    <td className="px-4 py-3 font-mono text-xs font-semibold text-slate-900">
                      {sale.receiptNumber}
                    </td>
                    <td className="px-4 py-3 text-xs text-slate-600 whitespace-nowrap">
                      {formatDateTime(sale.createdAt)}
                    </td>
                    <td className="px-4 py-3 text-slate-700">
                      {sale.customerName}
                    </td>
                    <td className="px-4 py-3 text-slate-600">
                      {sale.cashierName}
                    </td>
                    <td className="px-4 py-3 text-right font-mono text-slate-700">
                      {sale.itemCount ?? '—'}
                    </td>
                    <td className="px-4 py-3 text-xs uppercase text-slate-600">
                      {sale.paymentMethod}
                    </td>
                    <td className="px-4 py-3 text-right font-mono font-semibold text-slate-900">
                      {fmt(sale.totalCents)}
                    </td>
                    <td className="px-4 py-3 text-xs font-medium">
                      {sale.status === 'voided' ? (
                        <span className="text-red-600">Voided</span>
                      ) : (
                        <span className="text-emerald-700">Completed</span>
                      )}
                    </td>
                    <td className="px-4 py-3 text-right">
                      <div className="flex items-center justify-end gap-1">
                        <button
                          type="button"
                          onClick={() => void handleOpenReceipt(sale.id)}
                          className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap"
                        >
                          <Printer className="h-3 w-3" />
                          <span>Receipt</span>
                        </button>
                        {canVoid && sale.status === 'completed' && (
                          <button
                            type="button"
                            onClick={() => {
                              setVoidTarget(sale);
                              setVoidReason('');
                            }}
                            className="inline-flex items-center gap-1 rounded-md border border-red-200 bg-white px-2.5 py-1 text-xs font-medium text-red-600 hover:bg-red-50 whitespace-nowrap"
                          >
                            <Ban className="h-3 w-3" />
                            <span>Void</span>
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <ReceiptModal
        sale={activeSale}
        settings={settings}
        onClose={() => setActiveSale(null)}
      />

      {voidTarget && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/45 p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Void transaction"
        >
          <div className="w-full max-w-md rounded-xl border border-slate-200 bg-white shadow-xl">
            <div className="flex items-center justify-between border-b border-slate-200 px-6 py-4">
              <h2 className="font-display text-base font-semibold text-slate-900">
                Void Sale · {voidTarget.receiptNumber}
              </h2>
              <button
                type="button"
                onClick={() => setVoidTarget(null)}
                className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <form onSubmit={handleVoidSubmit} className="space-y-4 p-6">
              <p className="text-sm text-slate-600">
                Voiding this transaction will mark it as voided and restore all
                purchased item quantities back into inventory.
              </p>
              <div>
                <label className="mb-1.5 block text-xs font-medium text-slate-700">
                  Reason for Void / Return
                </label>
                <input
                  type="text"
                  required
                  minLength={2}
                  value={voidReason}
                  onChange={(e) => setVoidReason(e.target.value)}
                  placeholder="e.g., Customer returned items"
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-blue-600 focus:outline-none"
                />
              </div>
              <div className="flex justify-end gap-3 border-t border-slate-200 pt-4">
                <button
                  type="button"
                  onClick={() => setVoidTarget(null)}
                  className="rounded-lg border border-slate-200 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={voiding}
                  className="rounded-lg bg-red-600 px-4 py-2 text-sm font-semibold text-white hover:bg-red-700 disabled:opacity-50"
                >
                  {voiding ? 'Voiding...' : 'Confirm Void & Restock'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}

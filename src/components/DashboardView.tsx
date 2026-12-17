import { useCallback, useEffect, useState } from 'react';
import {
  AlertCircle,
  ArrowUpRight,
  PackageCheck,
  ReceiptText,
  TrendingUp,
} from 'lucide-react';
import { posApi } from '../services/api.ts';
import type {
  AppView,
  DashboardMetrics,
  Sale,
  StoreSettings,
} from '../types/pos.ts';
import { formatCents, formatDateTime, formatShortDate } from '../utils/format.ts';
import { ReceiptModal } from './ReceiptModal.tsx';

interface DashboardViewProps {
  settings: StoreSettings;
  onNavigate: (view: AppView) => void;
}

export function DashboardView({ settings, onNavigate }: DashboardViewProps) {
  const [days, setDays] = useState<7 | 30>(7);
  const [metrics, setMetrics] = useState<DashboardMetrics | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);
  const [selectedSale, setSelectedSale] = useState<Sale | null>(null);

  const loadMetrics = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await posApi.getDashboard(days);
      setMetrics(data);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Failed to load dashboard metrics.',
      );
    } finally {
      setLoading(false);
    }
  }, [days]);

  useEffect(() => {
    void loadMetrics();
  }, [loadMetrics]);

  const fmt = (cents: number) =>
    formatCents(cents, settings.currencySymbol, settings.currencyCode);

  const handleOpenReceipt = async (saleId: number) => {
    try {
      const res = await posApi.getSale(saleId);
      setSelectedSale(res.sale);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load receipt.');
    }
  };

  if (loading && !metrics) {
    return (
      <div className="space-y-6">
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
          {Array.from({ length: 4 }).map((_, idx) => (
            <div
              key={idx}
              className="h-28 animate-pulse rounded-xl border border-slate-200 bg-white p-5"
            />
          ))}
        </div>
        <div className="h-72 animate-pulse rounded-xl border border-slate-200 bg-white p-6" />
      </div>
    );
  }

  if (error && !metrics) {
    return (
      <div className="rounded-xl border border-red-200 bg-red-50 p-6 text-sm text-red-700">
        {error}
      </div>
    );
  }

  if (!metrics) return null;

  const maxRevenue = Math.max(
    100,
    ...metrics.dailySeries.map((d) => d.revenueCents),
  );

  return (
    <div className="space-y-6">
      {error && (
        <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
          {error}
        </div>
      )}

      {/* 4-Column KPI Strip */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <div className="rounded-xl border border-slate-200 bg-white p-5">
          <div className="flex items-center justify-between text-xs font-medium text-slate-500">
            <span>Today&apos;s Revenue</span>
            <TrendingUp className="h-4 w-4 text-emerald-600" />
          </div>
          <div className="mt-2 font-mono text-2xl font-bold text-slate-900 tabular-nums">
            {fmt(metrics.kpis.todayRevenueCents)}
          </div>
          <div className="mt-1 text-xs text-slate-500 tabular-nums">
            {metrics.kpis.todayOrders} completed orders today
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-5">
          <div className="flex items-center justify-between text-xs font-medium text-slate-500">
            <span>{days}-Day Revenue</span>
            <ReceiptText className="h-4 w-4 text-blue-700" />
          </div>
          <div className="mt-2 font-mono text-2xl font-bold text-slate-900 tabular-nums">
            {fmt(metrics.kpis.rangeRevenueCents)}
          </div>
          <div className="mt-1 text-xs text-slate-500 tabular-nums">
            Avg order {fmt(metrics.kpis.averageOrderValueCents)} ·{' '}
            {metrics.kpis.rangeOrders} orders
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-5">
          <div className="flex items-center justify-between text-xs font-medium text-slate-500">
            <span>Active Catalog</span>
            <PackageCheck className="h-4 w-4 text-slate-600" />
          </div>
          <div className="mt-2 font-mono text-2xl font-bold text-slate-900 tabular-nums">
            {metrics.kpis.activeProducts}
          </div>
          <div className="mt-1 text-xs text-slate-500 tabular-nums">
            Retail stock value {fmt(metrics.kpis.inventoryRetailValueCents)}
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-5">
          <div className="flex items-center justify-between text-xs font-medium text-slate-500">
            <span>Stock Alerts</span>
            <AlertCircle
              className={`h-4 w-4 ${
                metrics.kpis.lowStockCount > 0
                  ? 'text-amber-600'
                  : 'text-emerald-600'
              }`}
            />
          </div>
          <div className="mt-2 font-mono text-2xl font-bold text-slate-900 tabular-nums">
            {metrics.kpis.lowStockCount}
          </div>
          <div className="mt-1 text-xs text-slate-500 tabular-nums">
            {metrics.kpis.outOfStockCount} out of stock
          </div>
        </div>
      </div>

      {/* Revenue Chart + Top Products */}
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-12">
        <section className="rounded-xl border border-slate-200 bg-white p-6 xl:col-span-7">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div>
              <h2 className="font-display text-base font-semibold text-slate-900">
                Revenue Trend
              </h2>
              <p className="text-xs text-slate-500">
                Completed sales over the last {days} days
              </p>
            </div>
            <div className="flex items-center gap-1 rounded-lg bg-slate-100 p-1">
              <button
                type="button"
                onClick={() => setDays(7)}
                className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                  days === 7
                    ? 'bg-white text-slate-900 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                7 Days
              </button>
              <button
                type="button"
                onClick={() => setDays(30)}
                className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                  days === 30
                    ? 'bg-white text-slate-900 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                30 Days
              </button>
            </div>
          </div>

          <div className="mt-6">
            <div className="flex h-52 items-end gap-1.5 border-b border-slate-200 pb-2">
              {metrics.dailySeries.map((point, idx) => {
                const heightPct = Math.max(
                  4,
                  Math.round((point.revenueCents / maxRevenue) * 100),
                );
                const isHovered = hoveredIdx === idx;
                return (
                  <div
                    key={point.date}
                    onMouseEnter={() => setHoveredIdx(idx)}
                    onMouseLeave={() => setHoveredIdx(null)}
                    className="relative flex h-full flex-1 flex-col items-center justify-end"
                  >
                    {isHovered && (
                      <div className="pointer-events-none absolute -top-11 z-10 whitespace-nowrap rounded-md bg-slate-900 px-2.5 py-1 text-[11px] text-white shadow-md tabular-nums">
                        {formatShortDate(point.date)} · {fmt(point.revenueCents)}{' '}
                        ({point.orderCount})
                      </div>
                    )}
                    <div
                      style={{ height: `${heightPct}%` }}
                      className={`w-full max-w-[36px] rounded-t-md transition-colors ${
                        point.revenueCents === 0
                          ? 'bg-slate-100'
                          : isHovered
                            ? 'bg-blue-700'
                            : 'bg-slate-800'
                      }`}
                    />
                  </div>
                );
              })}
            </div>
            <div className="mt-2 flex justify-between text-[11px] text-slate-500 tabular-nums">
              <span>
                {metrics.dailySeries[0]
                  ? formatShortDate(metrics.dailySeries[0].date)
                  : ''}
              </span>
              <span>
                {metrics.dailySeries[metrics.dailySeries.length - 1]
                  ? formatShortDate(
                      metrics.dailySeries[metrics.dailySeries.length - 1].date,
                    )
                  : ''}
              </span>
            </div>
          </div>
        </section>

        <section className="rounded-xl border border-slate-200 bg-white p-6 xl:col-span-5">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="font-display text-base font-semibold text-slate-900">
                Top Selling Products
              </h2>
              <p className="text-xs text-slate-500">
                By net revenue ({days} days)
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('products')}
              className="flex items-center gap-1 text-xs font-medium text-blue-700 hover:text-blue-800 whitespace-nowrap"
            >
              <span>Catalog</span>
              <ArrowUpRight className="h-3.5 w-3.5" />
            </button>
          </div>

          {metrics.topProducts.length === 0 ? (
            <p className="py-10 text-center text-sm text-slate-500">
              No sales recorded in this period yet.
            </p>
          ) : (
            <div className="mt-4 overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead>
                  <tr className="border-b border-slate-200 text-xs font-medium text-slate-500">
                    <th className="pb-2.5">Product</th>
                    <th className="pb-2.5 text-right">Units</th>
                    <th className="pb-2.5 text-right">Revenue</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 tabular-nums">
                  {metrics.topProducts.map((item) => (
                    <tr key={`${item.productSku}-${item.productName}`}>
                      <td className="py-2.5 pr-3">
                        <div className="font-medium text-slate-900 truncate max-w-[180px]">
                          {item.productName}
                        </div>
                        <div className="font-mono text-xs text-slate-500">
                          {item.productSku}
                        </div>
                      </td>
                      <td className="py-2.5 text-right font-mono text-slate-700">
                        {item.unitsSold}
                      </td>
                      <td className="py-2.5 text-right font-mono font-semibold text-slate-900">
                        {fmt(item.revenueCents)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      </div>

      {/* Low Stock Queue + Recent Sales */}
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-12">
        <section className="rounded-xl border border-slate-200 bg-white p-6 xl:col-span-5">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="font-display text-base font-semibold text-slate-900">
                Low Stock Queue
              </h2>
              <p className="text-xs text-slate-500">
                Items at or below reorder threshold
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('inventory')}
              className="flex items-center gap-1 text-xs font-medium text-blue-700 hover:text-blue-800 whitespace-nowrap"
            >
              <span>Restock</span>
              <ArrowUpRight className="h-3.5 w-3.5" />
            </button>
          </div>

          {metrics.lowStockProducts.length === 0 ? (
            <p className="py-10 text-center text-sm text-slate-500">
              All active items are above reorder thresholds.
            </p>
          ) : (
            <div className="mt-4 divide-y divide-slate-100">
              {metrics.lowStockProducts.map((item) => (
                <div
                  key={item.id}
                  className="flex items-center justify-between gap-3 py-2.5"
                >
                  <div className="min-w-0">
                    <div className="truncate text-sm font-medium text-slate-900">
                      {item.name}
                    </div>
                    <div className="text-xs text-slate-500">
                      <span className="font-mono">{item.sku}</span> ·{' '}
                      {item.categoryName || 'Uncategorized'}
                    </div>
                  </div>
                  <div className="text-right tabular-nums shrink-0">
                    <div
                      className={`font-mono text-sm font-semibold ${
                        item.stockQuantity === 0
                          ? 'text-red-600'
                          : 'text-amber-700'
                      }`}
                    >
                      {item.stockQuantity} left
                    </div>
                    <div className="text-[11px] text-slate-500">
                      Min {item.lowStockThreshold}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>

        <section className="rounded-xl border border-slate-200 bg-white p-6 xl:col-span-7">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="font-display text-base font-semibold text-slate-900">
                Recent Transactions
              </h2>
              <p className="text-xs text-slate-500">
                Click any order to view or print receipt
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('sales')}
              className="flex items-center gap-1 text-xs font-medium text-blue-700 hover:text-blue-800 whitespace-nowrap"
            >
              <span>All Sales</span>
              <ArrowUpRight className="h-3.5 w-3.5" />
            </button>
          </div>

          {metrics.recentSales.length === 0 ? (
            <p className="py-10 text-center text-sm text-slate-500">
              No transactions recorded yet.
            </p>
          ) : (
            <div className="mt-4 overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead>
                  <tr className="border-b border-slate-200 text-xs font-medium text-slate-500">
                    <th className="pb-2.5">Receipt</th>
                    <th className="pb-2.5">Customer</th>
                    <th className="pb-2.5">Method</th>
                    <th className="pb-2.5 text-right">Total</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 tabular-nums">
                  {metrics.recentSales.map((sale) => (
                    <tr
                      key={sale.id}
                      onClick={() => void handleOpenReceipt(sale.id)}
                      className="cursor-pointer transition-colors hover:bg-slate-50"
                    >
                      <td className="py-2.5 pr-3">
                        <div className="font-mono text-xs font-semibold text-blue-700">
                          {sale.receiptNumber}
                        </div>
                        <div className="text-xs text-slate-500">
                          {formatDateTime(sale.createdAt)}
                        </div>
                      </td>
                      <td className="py-2.5 pr-3 text-slate-700">
                        {sale.customerName}
                      </td>
                      <td className="py-2.5 pr-3 text-xs uppercase text-slate-600">
                        {sale.paymentMethod}
                        {sale.status === 'voided' ? ' · VOID' : ''}
                      </td>
                      <td className="py-2.5 text-right font-mono font-semibold text-slate-900">
                        {fmt(sale.totalCents)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      </div>

      <ReceiptModal
        sale={selectedSale}
        settings={settings}
        onClose={() => setSelectedSale(null)}
      />
    </div>
  );
}

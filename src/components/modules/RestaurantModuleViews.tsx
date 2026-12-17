import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { Plus, Trash2, X } from 'lucide-react';
import { posApi } from '../../services/api.ts';
import type {
  KitchenOrder,
  MenuItemConfig,
  RestaurantTable,
  StoreSettings,
  UserRole,
} from '../../types/pos.ts';
import { formatCents, formatDateTime } from '../../utils/format.ts';

// ---------------------------------------------------------------------------
// Restaurant Tables
// ---------------------------------------------------------------------------
export function RestaurantTablesView({ userRole }: { userRole: UserRole }) {
  const [tables, setTables] = useState<RestaurantTable[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [modalOpen, setModalOpen] = useState(false);
  const [form, setForm] = useState({
    tableNumber: '',
    name: '',
    capacity: '4',
    area: 'Main Dining',
  });
  const [saving, setSaving] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await posApi.listRestaurantTables();
      setTables(res.tables);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load tables.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const canManageLayout = userRole === 'admin' || userRole === 'manager';

  const handleCreate = async (e: FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setError(null);
    try {
      await posApi.createRestaurantTable({
        tableNumber: form.tableNumber.trim(),
        name: form.name.trim(),
        capacity: Math.max(1, Number.parseInt(form.capacity || '4', 10) || 4),
        area: form.area.trim(),
        status: 'available',
        currentGuestCount: 0,
        notes: '',
      });
      setModalOpen(false);
      setForm({ tableNumber: '', name: '', capacity: '4', area: 'Main Dining' });
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to add table.');
    } finally {
      setSaving(false);
    }
  };

  const handleStatusChange = async (
    table: RestaurantTable,
    status: RestaurantTable['status'],
  ) => {
    setError(null);
    try {
      await posApi.updateRestaurantTable(table.id, {
        status,
        currentGuestCount: status === 'available' ? 0 : table.capacity,
      });
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to update table status.');
    }
  };

  const handleDelete = async (id: number) => {
    setError(null);
    try {
      await posApi.deleteRestaurantTable(id);
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to remove table.');
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <p className="text-xs text-slate-500">
          Track floor seating availability, dining areas, and quick turnarounds.
        </p>
        {canManageLayout && (
          <button
            type="button"
            onClick={() => setModalOpen(true)}
            className="inline-flex items-center gap-2 rounded-lg bg-blue-700 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-800 whitespace-nowrap"
          >
            <Plus className="h-4 w-4" />
            <span>Add Table</span>
          </button>
        )}
      </div>

      {error && (
        <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
          {error}
        </div>
      )}

      {loading ? (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {Array.from({ length: 4 }).map((_, i) => (
            <div key={i} className="h-36 animate-pulse rounded-xl border border-slate-200 bg-white" />
          ))}
        </div>
      ) : tables.length === 0 ? (
        <div className="rounded-xl border border-slate-200 bg-white p-10 text-center">
          <p className="text-sm font-medium text-slate-700">No restaurant tables added yet.</p>
          <p className="mt-1 text-xs text-slate-500">
            Add dining tables to manage dine-in occupancy and kitchen table tickets.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {tables.map((t) => (
            <div
              key={t.id}
              className="flex flex-col justify-between rounded-xl border border-slate-200 bg-white p-4"
            >
              <div>
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="font-mono text-xs text-slate-500">
                      {t.tableNumber} · {t.area}
                    </div>
                    <h3 className="mt-0.5 font-display text-base font-semibold text-slate-900">
                      {t.name}
                    </h3>
                  </div>
                  {canManageLayout && (
                    <button
                      type="button"
                      onClick={() => void handleDelete(t.id)}
                      className="rounded p-1 text-slate-400 hover:bg-red-50 hover:text-red-600"
                      aria-label={`Delete ${t.name}`}
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  )}
                </div>
                <div className="mt-2 text-xs text-slate-600 tabular-nums">
                  Capacity: {t.capacity} seats ·{' '}
                  <span
                    className={`font-semibold capitalize ${
                      t.status === 'available'
                        ? 'text-emerald-700'
                        : t.status === 'occupied'
                          ? 'text-red-600'
                          : 'text-amber-700'
                    }`}
                  >
                    {t.status}
                  </span>
                </div>
              </div>

              <div className="mt-4 border-t border-slate-100 pt-3">
                <select
                  value={t.status}
                  onChange={(e) =>
                    void handleStatusChange(t, e.target.value as RestaurantTable['status'])
                  }
                  aria-label={`Status for ${t.name}`}
                  className="w-full rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs font-medium text-slate-700 focus:border-blue-600 focus:outline-none"
                >
                  <option value="available">Available</option>
                  <option value="occupied">Occupied</option>
                  <option value="reserved">Reserved</option>
                  <option value="cleaning">Cleaning</option>
                </select>
              </div>
            </div>
          ))}
        </div>
      )}

      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/45 p-4">
          <div className="w-full max-w-md rounded-xl border border-slate-200 bg-white shadow-xl">
            <div className="flex items-center justify-between border-b border-slate-200 px-6 py-4">
              <h3 className="font-display text-base font-semibold text-slate-900">Add Dining Table</h3>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <form onSubmit={handleCreate} className="space-y-4 p-6">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700">Table #</label>
                  <input
                    type="text"
                    required
                    value={form.tableNumber}
                    onChange={(e) => setForm({ ...form, tableNumber: e.target.value })}
                    placeholder="T-01"
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-sm focus:border-blue-600 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700">Seats</label>
                  <input
                    type="number"
                    min="1"
                    required
                    value={form.capacity}
                    onChange={(e) => setForm({ ...form, capacity: e.target.value })}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-sm focus:border-blue-600 focus:outline-none"
                  />
                </div>
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">Table Label</label>
                <input
                  type="text"
                  required
                  value={form.name}
                  onChange={(e) => setForm({ ...form, name: e.target.value })}
                  placeholder="Window Booth 1"
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-blue-600 focus:outline-none"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">Dining Area</label>
                <input
                  type="text"
                  required
                  value={form.area}
                  onChange={(e) => setForm({ ...form, area: e.target.value })}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-blue-600 focus:outline-none"
                />
              </div>
              <div className="flex justify-end gap-3 border-t border-slate-200 pt-4">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="rounded-lg border border-slate-200 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="rounded-lg bg-blue-700 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-800 disabled:opacity-50"
                >
                  {saving ? 'Adding...' : 'Add Table'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}

// ---------------------------------------------------------------------------
// Kitchen Orders
// ---------------------------------------------------------------------------
export function KitchenOrdersView() {
  const [orders, setOrders] = useState<KitchenOrder[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [modalOpen, setModalOpen] = useState(false);
  const [itemText, setItemText] = useState('');
  const [qty, setQty] = useState('1');
  const [sourceType, setSourceType] = useState<KitchenOrder['sourceType']>('dine_in');
  const [priority, setPriority] = useState<KitchenOrder['priority']>('normal');
  const [notes, setNotes] = useState('');
  const [saving, setSaving] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await posApi.listKitchenOrders();
      setOrders(res.orders);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load kitchen queue.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const handleCreate = async (e: FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setError(null);
    try {
      await posApi.createKitchenOrder({
        tableId: null,
        sourceType,
        priority,
        items: [
          {
            name: itemText.trim(),
            quantity: Math.max(1, Number.parseInt(qty || '1', 10) || 1),
          },
        ],
        notes: notes.trim(),
      });
      setModalOpen(false);
      setItemText('');
      setQty('1');
      setNotes('');
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to submit kitchen ticket.');
    } finally {
      setSaving(false);
    }
  };

  const handleStatus = async (id: number, status: KitchenOrder['status']) => {
    setError(null);
    try {
      await posApi.updateKitchenOrderStatus(id, status);
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to update ticket status.');
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <p className="text-xs text-slate-500">
          Real-time kitchen prep queue for dine-in, takeout, and rush tickets.
        </p>
        <button
          type="button"
          onClick={() => setModalOpen(true)}
          className="inline-flex items-center gap-2 rounded-lg bg-blue-700 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-800 whitespace-nowrap"
        >
          <Plus className="h-4 w-4" />
          <span>New Kitchen Ticket</span>
        </button>
      </div>

      {error && (
        <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
          {error}
        </div>
      )}

      {loading ? (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
          {Array.from({ length: 3 }).map((_, i) => (
            <div key={i} className="h-40 animate-pulse rounded-xl border border-slate-200 bg-white" />
          ))}
        </div>
      ) : orders.length === 0 ? (
        <div className="rounded-xl border border-slate-200 bg-white p-10 text-center">
          <p className="text-sm font-medium text-slate-700">No kitchen orders in queue.</p>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
          {orders.map((ord) => (
            <div
              key={ord.id}
              className="flex flex-col justify-between rounded-xl border border-slate-200 bg-white p-4"
            >
              <div>
                <div className="flex items-center justify-between gap-2">
                  <span className="font-mono text-sm font-semibold text-slate-900">
                    {ord.orderNumber}
                  </span>
                  <span
                    className={`text-xs font-semibold uppercase ${
                      ord.priority === 'rush' ? 'text-red-600' : 'text-slate-500'
                    }`}
                  >
                    {ord.priority} · {ord.sourceType.replace('_', ' ')}
                  </span>
                </div>
                <div className="mt-1 text-xs text-slate-400 tabular-nums">
                  {formatDateTime(ord.createdAt)}
                  {ord.tableName ? ` · ${ord.tableName}` : ''}
                </div>
                <ul className="mt-3 space-y-1 border-t border-slate-100 pt-3 text-sm text-slate-800">
                  {ord.itemsJson.map((item, idx) => (
                    <li key={idx} className="tabular-nums">
                      <span className="font-mono font-semibold">{item.quantity}×</span>{' '}
                      {item.name}
                    </li>
                  ))}
                </ul>
                {ord.notes && (
                  <p className="mt-2 text-xs text-slate-500">Note: {ord.notes}</p>
                )}
              </div>

              <div className="mt-4 flex items-center justify-between gap-2 border-t border-slate-100 pt-3">
                <span className="text-xs font-semibold capitalize text-slate-700">
                  {ord.status}
                </span>
                <select
                  value={ord.status}
                  onChange={(e) =>
                    void handleStatus(ord.id, e.target.value as KitchenOrder['status'])
                  }
                  aria-label={`Status for ${ord.orderNumber}`}
                  className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs font-medium text-slate-700"
                >
                  <option value="pending">Pending</option>
                  <option value="preparing">Preparing</option>
                  <option value="ready">Ready</option>
                  <option value="served">Served</option>
                  <option value="cancelled">Cancelled</option>
                </select>
              </div>
            </div>
          ))}
        </div>
      )}

      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/45 p-4">
          <div className="w-full max-w-md rounded-xl border border-slate-200 bg-white shadow-xl">
            <div className="flex items-center justify-between border-b border-slate-200 px-6 py-4">
              <h3 className="font-display text-base font-semibold text-slate-900">
                Submit Kitchen Ticket
              </h3>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <form onSubmit={handleCreate} className="space-y-4 p-6">
              <div className="grid grid-cols-3 gap-3">
                <div className="col-span-2">
                  <label className="mb-1 block text-xs font-medium text-slate-700">Dish / Item</label>
                  <input
                    type="text"
                    required
                    value={itemText}
                    onChange={(e) => setItemText(e.target.value)}
                    placeholder="Butter Croissant Warmed"
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-blue-600 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700">Qty</label>
                  <input
                    type="number"
                    min="1"
                    required
                    value={qty}
                    onChange={(e) => setQty(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-sm focus:border-blue-600 focus:outline-none"
                  />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700">Order Type</label>
                  <select
                    value={sourceType}
                    onChange={(e) => setSourceType(e.target.value as KitchenOrder['sourceType'])}
                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm focus:border-blue-600 focus:outline-none"
                  >
                    <option value="dine_in">Dine-In</option>
                    <option value="takeout">Takeout</option>
                    <option value="delivery">Delivery</option>
                  </select>
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700">Priority</label>
                  <select
                    value={priority}
                    onChange={(e) => setPriority(e.target.value as KitchenOrder['priority'])}
                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm focus:border-blue-600 focus:outline-none"
                  >
                    <option value="normal">Normal</option>
                    <option value="rush">Rush</option>
                  </select>
                </div>
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">Kitchen Notes</label>
                <input
                  type="text"
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="No dairy / extra sauce"
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-blue-600 focus:outline-none"
                />
              </div>
              <div className="flex justify-end gap-3 border-t border-slate-200 pt-4">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="rounded-lg border border-slate-200 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="rounded-lg bg-blue-700 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-800 disabled:opacity-50"
                >
                  {saving ? 'Sending...' : 'Send to Kitchen'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}

// ---------------------------------------------------------------------------
// Menu Management
// ---------------------------------------------------------------------------
export function MenuManagementView({ settings }: { settings: StoreSettings }) {
  const [items, setItems] = useState<MenuItemConfig[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [savingId, setSavingId] = useState<number | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await posApi.listMenuItems();
      setItems(res.menuItems);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load menu setup.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const handleSaveRow = async (
    item: MenuItemConfig,
    patch: Partial<MenuItemConfig>,
  ) => {
    setSavingId(item.productId);
    setError(null);
    try {
      await posApi.saveMenuItemConfig({
        productId: item.productId,
        courseCategory: patch.courseCategory ?? item.courseCategory,
        prepTimeMinutes: patch.prepTimeMinutes ?? item.prepTimeMinutes,
        kitchenStation: patch.kitchenStation ?? item.kitchenStation,
        dietaryTags: patch.dietaryTags ?? item.dietaryTags,
        isFeatured: patch.isFeatured ?? item.isFeatured,
        isAvailableNow: patch.isAvailableNow ?? item.isAvailableNow,
      });
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to update menu item.');
    } finally {
      setSavingId(null);
    }
  };

  return (
    <div className="space-y-4">
      <p className="text-xs text-slate-500">
        Configure course categories, kitchen prep stations, prep minutes, and live service availability for existing catalog items.
      </p>

      {error && (
        <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
          {error}
        </div>
      )}

      <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white">
        {loading ? (
          <div className="space-y-3 p-6">
            <div className="h-9 animate-pulse rounded bg-slate-100" />
            <div className="h-9 animate-pulse rounded bg-slate-100" />
          </div>
        ) : (
          <table className="w-full text-left text-sm">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50 text-xs font-medium text-slate-500">
                <th className="px-4 py-3">Menu Item</th>
                <th className="px-4 py-3">Course</th>
                <th className="px-4 py-3">Kitchen Station</th>
                <th className="px-4 py-3">Prep (min)</th>
                <th className="px-4 py-3 text-right">Price</th>
                <th className="px-4 py-3 text-right">Availability</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 tabular-nums">
              {items.map((item) => (
                <tr key={item.productId} className="hover:bg-slate-50">
                  <td className="px-4 py-3">
                    <div className="font-medium text-slate-900">{item.productName}</div>
                    <div className="font-mono text-xs text-slate-400">{item.sku}</div>
                  </td>
                  <td className="px-4 py-3">
                    <select
                      value={item.courseCategory}
                      disabled={savingId === item.productId}
                      onChange={(e) =>
                        void handleSaveRow(item, {
                          courseCategory: e.target.value as MenuItemConfig['courseCategory'],
                        })
                      }
                      className="rounded-lg border border-slate-200 bg-white px-2 py-1 text-xs"
                    >
                      <option value="starter">Starter</option>
                      <option value="main">Main</option>
                      <option value="side">Side</option>
                      <option value="dessert">Dessert</option>
                      <option value="beverage">Beverage</option>
                    </select>
                  </td>
                  <td className="px-4 py-3">
                    <select
                      value={item.kitchenStation}
                      disabled={savingId === item.productId}
                      onChange={(e) =>
                        void handleSaveRow(item, {
                          kitchenStation: e.target.value as MenuItemConfig['kitchenStation'],
                        })
                      }
                      className="rounded-lg border border-slate-200 bg-white px-2 py-1 text-xs"
                    >
                      <option value="hot_kitchen">Hot Kitchen</option>
                      <option value="cold_prep">Cold Prep</option>
                      <option value="grill">Grill</option>
                      <option value="bar">Bar</option>
                    </select>
                  </td>
                  <td className="px-4 py-3 font-mono text-xs text-slate-700">
                    {item.prepTimeMinutes}m
                  </td>
                  <td className="px-4 py-3 text-right font-mono font-medium text-slate-900">
                    {formatCents(item.priceCents, settings.currencySymbol)}
                  </td>
                  <td className="px-4 py-3 text-right">
                    <button
                      type="button"
                      disabled={savingId === item.productId}
                      onClick={() =>
                        void handleSaveRow(item, {
                          isAvailableNow: !item.isAvailableNow,
                        })
                      }
                      className={`rounded-md border px-2.5 py-1 text-xs font-medium whitespace-nowrap ${
                        item.isAvailableNow
                          ? 'border-emerald-200 bg-emerald-50 text-emerald-700'
                          : 'border-red-200 bg-red-50 text-red-700'
                      }`}
                    >
                      {item.isAvailableNow ? 'Available' : 'Sold Out'}
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </div>
  );
}

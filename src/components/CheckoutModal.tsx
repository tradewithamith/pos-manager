import { useEffect, useState, type FormEvent } from 'react';
import { Banknote, CreditCard, Truck, Wallet, X } from 'lucide-react';
import type { StoreSettings } from '../types/pos.ts';
import {
  centsToDecimalString,
  formatCents,
  parseCurrencyToCents,
} from '../utils/format.ts';

export interface CheckoutDeliveryPayload {
  contactPhone: string;
  deliveryAddress: string;
  scheduledDate: string | null;
  driverName: string;
  notes: string;
}

interface CheckoutModalProps {
  isOpen: boolean;
  totalCents: number;
  itemCount: number;
  settings: StoreSettings;
  deliveryEnabled?: boolean;
  isSubmitting: boolean;
  error: string | null;
  onConfirm: (payload: {
    paymentMethod: 'cash' | 'card' | 'other';
    paymentReference: string;
    amountTenderedCents: number;
    customerName: string;
    notes: string;
    delivery?: CheckoutDeliveryPayload;
  }) => void;
  onClose: () => void;
}

export function CheckoutModal({
  isOpen,
  totalCents,
  itemCount,
  settings,
  deliveryEnabled = false,
  isSubmitting,
  error,
  onConfirm,
  onClose,
}: CheckoutModalProps) {
  const [paymentMethod, setPaymentMethod] = useState<'cash' | 'card' | 'other'>(
    'cash',
  );
  const [tenderedInput, setTenderedInput] = useState(
    centsToDecimalString(totalCents),
  );
  const [paymentReference, setPaymentReference] = useState('');
  const [customerName, setCustomerName] = useState('Walk-in Customer');
  const [notes, setNotes] = useState('');

  const [scheduleDelivery, setScheduleDelivery] = useState(false);
  const [deliveryPhone, setDeliveryPhone] = useState('');
  const [deliveryAddress, setDeliveryAddress] = useState('');
  const [scheduledDate, setScheduledDate] = useState('');
  const [driverName, setDriverName] = useState('');

  useEffect(() => {
    if (isOpen) {
      setPaymentMethod('cash');
      setTenderedInput(centsToDecimalString(totalCents));
      setPaymentReference('');
      setCustomerName('Walk-in Customer');
      setNotes('');
      setScheduleDelivery(false);
      setDeliveryPhone('');
      setDeliveryAddress('');
      setScheduledDate('');
      setDriverName('');
    }
  }, [isOpen, totalCents]);

  if (!isOpen) return null;

  const fmt = (cents: number) =>
    formatCents(cents, settings.currencySymbol, settings.currencyCode);

  const tenderedCents =
    paymentMethod === 'cash'
      ? parseCurrencyToCents(tenderedInput)
      : totalCents;
  const changeDueCents =
    paymentMethod === 'cash' ? Math.max(0, tenderedCents - totalCents) : 0;
  const isCashShort = paymentMethod === 'cash' && tenderedCents < totalCents;
  const isDeliveryInvalid =
    deliveryEnabled && scheduleDelivery && deliveryAddress.trim().length < 3;

  const quickBills = [totalCents, 1000, 2000, 5000, 10000].filter(
    (v, idx, arr) => v >= totalCents && arr.indexOf(v) === idx,
  );

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (isCashShort || isDeliveryInvalid) return;
    onConfirm({
      paymentMethod,
      paymentReference,
      amountTenderedCents: tenderedCents,
      customerName,
      notes,
      delivery:
        deliveryEnabled && scheduleDelivery
          ? {
              contactPhone: deliveryPhone.trim(),
              deliveryAddress: deliveryAddress.trim(),
              scheduledDate: scheduledDate.trim() ? scheduledDate.trim() : null,
              driverName: driverName.trim(),
              notes: notes.trim(),
            }
          : undefined,
    });
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/45 p-4 backdrop-blur-[1px]"
      role="dialog"
      aria-modal="true"
      aria-label="Complete checkout"
    >
      <div className="flex max-h-[90vh] w-full max-w-lg flex-col rounded-xl border border-slate-200 bg-white shadow-xl">
        <div className="flex items-center justify-between border-b border-slate-200 px-6 py-4">
          <div>
            <h2 className="font-display text-lg font-semibold text-slate-900">
              Complete Payment
            </h2>
            <p className="text-xs text-slate-500">
              {itemCount} {itemCount === 1 ? 'item' : 'items'} · Total due{' '}
              <span className="font-mono font-semibold text-slate-900 tabular-nums">
                {fmt(totalCents)}
              </span>
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-600"
            aria-label="Close checkout"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-5 overflow-y-auto p-6">
          {error && (
            <div
              role="alert"
              className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700"
            >
              {error}
            </div>
          )}

          <div>
            <label className="mb-2 block text-xs font-medium text-slate-700">
              Payment Method
            </label>
            <div className="grid grid-cols-3 gap-2">
              {(
                [
                  { id: 'cash', label: 'Cash', icon: Banknote },
                  { id: 'card', label: 'Card Terminal', icon: CreditCard },
                  { id: 'other', label: 'Other', icon: Wallet },
                ] as const
              ).map((method) => {
                const Icon = method.icon;
                const active = paymentMethod === method.id;
                return (
                  <button
                    key={method.id}
                    type="button"
                    onClick={() => setPaymentMethod(method.id)}
                    className={`flex items-center justify-center gap-2 rounded-lg border px-3 py-2.5 text-sm font-medium transition-colors whitespace-nowrap ${
                      active
                        ? 'border-blue-700 bg-blue-50 text-blue-800'
                        : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                    }`}
                  >
                    <Icon className="h-4 w-4 shrink-0" />
                    <span>{method.label}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {paymentMethod === 'cash' ? (
            <div className="space-y-3 rounded-lg border border-slate-200 bg-slate-50 p-4">
              <div>
                <label
                  htmlFor="cash-tendered"
                  className="mb-1.5 block text-xs font-medium text-slate-700"
                >
                  Cash Tendered ({settings.currencyCode})
                </label>
                <input
                  id="cash-tendered"
                  type="number"
                  step="0.01"
                  min="0"
                  value={tenderedInput}
                  onChange={(e) => setTenderedInput(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 font-mono text-base font-semibold text-slate-900 tabular-nums focus:border-blue-600 focus:outline-none"
                  required
                />
              </div>

              <div className="flex flex-wrap gap-2">
                {quickBills.map((cents) => (
                  <button
                    key={cents}
                    type="button"
                    onClick={() => setTenderedInput(centsToDecimalString(cents))}
                    className="rounded-md border border-slate-200 bg-white px-2.5 py-1.5 font-mono text-xs font-medium text-slate-700 hover:bg-slate-100 tabular-nums"
                  >
                    {cents === totalCents ? `Exact (${fmt(cents)})` : fmt(cents)}
                  </button>
                ))}
              </div>

              <div className="flex items-center justify-between border-t border-slate-200 pt-3">
                <span className="text-sm font-medium text-slate-600">
                  Change Due
                </span>
                <span
                  className={`font-mono text-lg font-bold tabular-nums ${
                    isCashShort ? 'text-red-600' : 'text-emerald-700'
                  }`}
                >
                  {isCashShort ? 'Insufficient' : fmt(changeDueCents)}
                </span>
              </div>
            </div>
          ) : (
            <div>
              <label
                htmlFor="payment-ref"
                className="mb-1.5 block text-xs font-medium text-slate-700"
              >
                Terminal / Transaction Reference (Optional)
              </label>
              <input
                id="payment-ref"
                type="text"
                value={paymentReference}
                onChange={(e) => setPaymentReference(e.target.value)}
                placeholder="e.g., AUTH-88412"
                className="w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none"
              />
            </div>
          )}

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label
                htmlFor="customer-name"
                className="mb-1.5 block text-xs font-medium text-slate-700"
              >
                Customer Name
              </label>
              <input
                id="customer-name"
                type="text"
                value={customerName}
                onChange={(e) => setCustomerName(e.target.value)}
                placeholder="Walk-in Customer"
                className="w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none"
              />
            </div>
            <div>
              <label
                htmlFor="sale-notes"
                className="mb-1.5 block text-xs font-medium text-slate-700"
              >
                Order Note (Optional)
              </label>
              <input
                id="sale-notes"
                type="text"
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Receipt note"
                className="w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none"
              />
            </div>
          </div>

          {deliveryEnabled && (
            <div className="rounded-lg border border-slate-200 bg-slate-50/80 p-4">
              <label className="flex cursor-pointer items-center gap-2.5 text-sm font-medium text-slate-800">
                <input
                  type="checkbox"
                  checked={scheduleDelivery}
                  onChange={(e) => setScheduleDelivery(e.target.checked)}
                  className="h-4 w-4 rounded border-slate-300 text-blue-700 focus:ring-blue-600"
                />
                <Truck className="h-4 w-4 text-slate-600" />
                <span>Schedule Delivery Order</span>
              </label>

              {scheduleDelivery && (
                <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div className="sm:col-span-2">
                    <label
                      htmlFor="delivery-address"
                      className="mb-1 block text-xs font-medium text-slate-700"
                    >
                      Delivery Address *
                    </label>
                    <input
                      id="delivery-address"
                      type="text"
                      value={deliveryAddress}
                      onChange={(e) => setDeliveryAddress(e.target.value)}
                      placeholder="Street, unit, city"
                      required={scheduleDelivery}
                      className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none"
                    />
                  </div>
                  <div>
                    <label
                      htmlFor="delivery-phone"
                      className="mb-1 block text-xs font-medium text-slate-700"
                    >
                      Contact Phone
                    </label>
                    <input
                      id="delivery-phone"
                      type="text"
                      value={deliveryPhone}
                      onChange={(e) => setDeliveryPhone(e.target.value)}
                      placeholder="+1 555-0192"
                      className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none"
                    />
                  </div>
                  <div>
                    <label
                      htmlFor="delivery-date"
                      className="mb-1 block text-xs font-medium text-slate-700"
                    >
                      Scheduled Date
                    </label>
                    <input
                      id="delivery-date"
                      type="date"
                      value={scheduledDate}
                      onChange={(e) => setScheduledDate(e.target.value)}
                      className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none"
                    />
                  </div>
                  <div className="sm:col-span-2">
                    <label
                      htmlFor="delivery-driver"
                      className="mb-1 block text-xs font-medium text-slate-700"
                    >
                      Assigned Driver (Optional)
                    </label>
                    <input
                      id="delivery-driver"
                      type="text"
                      value={driverName}
                      onChange={(e) => setDriverName(e.target.value)}
                      placeholder="Driver / courier name"
                      className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none"
                    />
                  </div>
                </div>
              )}
            </div>
          )}

          <div className="flex items-center justify-end gap-3 border-t border-slate-200 pt-4">
            <button
              type="button"
              onClick={onClose}
              disabled={isSubmitting}
              className="rounded-lg border border-slate-200 bg-white px-4 py-2.5 text-sm font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50 whitespace-nowrap shrink-0"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={isSubmitting || isCashShort || isDeliveryInvalid}
              className="rounded-lg bg-blue-700 px-5 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-blue-800 disabled:opacity-50 whitespace-nowrap shrink-0"
            >
              {isSubmitting
                ? 'Recording Sale...'
                : `Confirm Payment (${fmt(totalCents)})`}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

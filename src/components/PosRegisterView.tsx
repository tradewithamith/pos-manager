import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Barcode,
  Minus,
  Plus,
  Search,
  ShieldCheck,
  ShoppingBag,
  Trash2,
} from 'lucide-react';
import { posApi } from '../services/api.ts';
import type {
  CartItem,
  Category,
  CheckoutJewelleryInput,
  DeviceSerialUnit,
  FurnitureSpec,
  JewellerySpec,
  ModuleKey,
  PosSpecialtyContext,
  Product,
  Sale,
  SparePartSpec,
  StoreSettings,
  TechCatalogSpec,
  WarrantyPolicy,
} from '../types/pos.ts';
import {
  centsToDecimalString,
  formatCents,
  formatTaxBps,
  parseCurrencyToCents,
} from '../utils/format.ts';
import { CheckoutModal, type CheckoutDeliveryPayload } from './CheckoutModal.tsx';
import { ReceiptModal } from './ReceiptModal.tsx';

interface PosRegisterViewProps {
  settings: StoreSettings;
  enabledModules?: ModuleKey[];
}

const EMPTY_CONTEXT: PosSpecialtyContext = {
  serialUnits: [],
  warrantyPolicies: [],
  jewellerySpecs: [],
  sparePartSpecs: [],
  furnitureSpecs: [],
  techSpecs: [],
};

export function PosRegisterView({
  settings,
  enabledModules = [],
}: PosRegisterViewProps) {
  const [products, setProducts] = useState<Product[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [specialtyCtx, setSpecialtyCtx] =
    useState<PosSpecialtyContext>(EMPTY_CONTEXT);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  const [search, setSearch] = useState('');
  const [selectedCategoryId, setSelectedCategoryId] = useState<number | 'all'>(
    'all',
  );

  const [cart, setCart] = useState<CartItem[]>([]);
  const [discountType, setDiscountType] = useState<'none' | 'percent' | 'fixed'>(
    'none',
  );
  const [discountInput, setDiscountInput] = useState('');

  const [checkoutOpen, setCheckoutOpen] = useState(false);
  const [checkoutLoading, setCheckoutLoading] = useState(false);
  const [checkoutError, setCheckoutError] = useState<string | null>(null);
  const [clientRefId, setClientRefId] = useState(() => crypto.randomUUID());
  const [completedSale, setCompletedSale] = useState<Sale | null>(null);
  const [cartNotice, setCartNotice] = useState<string | null>(null);

  const searchInputRef = useRef<HTMLInputElement>(null);

  const enabledSet = useMemo(() => new Set(enabledModules), [enabledModules]);
  const serialEnabled = enabledSet.has('serial_number_tracking');
  const imeiEnabled = enabledSet.has('imei_tracking');
  const anyDeviceTrackingEnabled = serialEnabled || imeiEnabled;
  const warrantyEnabled =
    enabledSet.has('warranty_management') || enabledSet.has('device_warranty');
  const weightEnabled = enabledSet.has('weight_management');
  const purityEnabled = enabledSet.has('gold_purity_management');
  const gemstoneEnabled = enabledSet.has('gemstone_management');
  const makingChargesEnabled = enabledSet.has('making_charges');
  const anyJewelleryEnabled =
    weightEnabled || purityEnabled || gemstoneEnabled || makingChargesEnabled;
  const deliveryEnabled = enabledSet.has('delivery_management');

  const loadCatalog = useCallback(async () => {
    setLoading(true);
    setLoadError(null);
    try {
      const [prodRes, catRes, ctxRes] = await Promise.all([
        posApi.listProducts({ activeOnly: true }),
        posApi.listCategories(),
        posApi.getPosSpecialtyContext().catch(() => EMPTY_CONTEXT),
      ]);
      setProducts(prodRes.products);
      setCategories(catRes.categories.filter((c) => c.isActive));
      setSpecialtyCtx(ctxRes);
    } catch (err) {
      setLoadError(
        err instanceof Error ? err.message : 'Failed to load POS catalog.',
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadCatalog();
  }, [loadCatalog]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (
        e.key === '/' &&
        document.activeElement?.tagName !== 'INPUT' &&
        document.activeElement?.tagName !== 'TEXTAREA'
      ) {
        e.preventDefault();
        searchInputRef.current?.focus();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  const fmt = (cents: number) =>
    formatCents(cents, settings.currencySymbol, settings.currencyCode);

  const serialUnitsByProduct = useMemo(() => {
    const map = new Map<number, DeviceSerialUnit[]>();
    for (const u of specialtyCtx.serialUnits) {
      const list = map.get(u.productId) ?? [];
      list.push(u);
      map.set(u.productId, list);
    }
    return map;
  }, [specialtyCtx.serialUnits]);

  const warrantyByProduct = useMemo(() => {
    const map = new Map<number, WarrantyPolicy>();
    for (const p of specialtyCtx.warrantyPolicies) {
      map.set(p.productId, p);
    }
    return map;
  }, [specialtyCtx.warrantyPolicies]);

  const jewelleryByProduct = useMemo(() => {
    const map = new Map<number, JewellerySpec>();
    for (const j of specialtyCtx.jewellerySpecs) {
      map.set(j.productId, j);
    }
    return map;
  }, [specialtyCtx.jewellerySpecs]);

  const sparePartByProduct = useMemo(() => {
    const map = new Map<number, SparePartSpec>();
    for (const s of specialtyCtx.sparePartSpecs) {
      map.set(s.productId, s);
    }
    return map;
  }, [specialtyCtx.sparePartSpecs]);

  const furnitureByProduct = useMemo(() => {
    const map = new Map<number, FurnitureSpec>();
    for (const f of specialtyCtx.furnitureSpecs) {
      map.set(f.productId, f);
    }
    return map;
  }, [specialtyCtx.furnitureSpecs]);

  const techSpecByProduct = useMemo(() => {
    const map = new Map<number, TechCatalogSpec>();
    for (const t of specialtyCtx.techSpecs) {
      map.set(t.productId, t);
    }
    return map;
  }, [specialtyCtx.techSpecs]);

  const filteredProducts = useMemo(() => {
    const term = search.trim().toLowerCase();
    return products.filter((p) => {
      if (selectedCategoryId !== 'all' && p.categoryId !== selectedCategoryId) {
        return false;
      }
      if (!term) return true;
      if (
        p.name.toLowerCase().includes(term) ||
        p.sku.toLowerCase().includes(term) ||
        (p.barcode ?? '').toLowerCase().includes(term)
      ) {
        return true;
      }
      const sp = sparePartByProduct.get(p.id);
      if (
        sp &&
        (sp.partNumber.toLowerCase().includes(term) ||
          sp.oemNumber.toLowerCase().includes(term) ||
          sp.vehicleMake.toLowerCase().includes(term) ||
          sp.vehicleModel.toLowerCase().includes(term))
      ) {
        return true;
      }
      const tech = techSpecByProduct.get(p.id);
      if (
        tech &&
        (tech.componentType.toLowerCase().includes(term) ||
          tech.brand.toLowerCase().includes(term) ||
          tech.modelCode.toLowerCase().includes(term) ||
          tech.compatibility.toLowerCase().includes(term))
      ) {
        return true;
      }
      const units = serialUnitsByProduct.get(p.id);
      if (
        units &&
        units.some(
          (u) =>
            u.serialNumber.toLowerCase().includes(term) ||
            u.imei.toLowerCase().includes(term) ||
            u.imei2.toLowerCase().includes(term),
        )
      ) {
        return true;
      }
      return false;
    });
  }, [
    products,
    selectedCategoryId,
    search,
    sparePartByProduct,
    techSpecByProduct,
    serialUnitsByProduct,
  ]);

  const buildDefaultJewellerySpec = useCallback(
    (productId: number): CheckoutJewelleryInput | undefined => {
      if (!anyJewelleryEnabled) return undefined;
      const spec = jewelleryByProduct.get(productId);
      if (!spec) return undefined;
      const weightGrams = Number((spec.netWeightMg / 1000).toFixed(3));
      const makingChargeCents = !makingChargesEnabled
        ? 0
        : spec.makingChargeType === 'per_gram'
          ? Math.round(weightGrams * spec.makingChargeCents)
          : spec.makingChargeCents;
      const stoneChargeCents = gemstoneEnabled ? spec.stoneChargeCents : 0;
      const gemstoneDetails =
        gemstoneEnabled && spec.gemstoneType
          ? `${spec.gemstoneType} (${(spec.gemstoneCaratsHundredths / 100).toFixed(2)} ct x ${spec.gemstoneCount})`
          : undefined;
      return {
        metalType: spec.metalType,
        purityLabel: spec.purityLabel,
        weightGrams: weightGrams > 0 ? weightGrams : undefined,
        metalRatePerGramCents:
          spec.metalRatePerGramCents > 0 ? spec.metalRatePerGramCents : undefined,
        makingChargeCents,
        stoneChargeCents,
        gemstoneDetails,
      };
    },
    [anyJewelleryEnabled, jewelleryByProduct, makingChargesEnabled, gemstoneEnabled],
  );

  const getEffectiveUnitPriceCents = useCallback(
    (item: CartItem): number => {
      if (!item.jewellerySpec) return item.product.priceCents;
      const js = item.jewellerySpec;
      const useWeightCalc =
        (weightEnabled || purityEnabled) &&
        typeof js.weightGrams === 'number' &&
        js.weightGrams > 0 &&
        typeof js.metalRatePerGramCents === 'number' &&
        js.metalRatePerGramCents > 0;
      const metalBase = useWeightCalc
        ? Math.round(js.weightGrams! * js.metalRatePerGramCents!)
        : item.product.priceCents;
      const making = makingChargesEnabled ? (js.makingChargeCents ?? 0) : 0;
      const stone = gemstoneEnabled ? (js.stoneChargeCents ?? 0) : 0;
      return metalBase + making + stone;
    },
    [weightEnabled, purityEnabled, makingChargesEnabled, gemstoneEnabled],
  );

  const addToCart = (product: Product, preselectedUnitId?: number) => {
    setCartNotice(null);
    if (product.stockQuantity <= 0) {
      setCartNotice(`"${product.name}" is currently out of stock.`);
      return;
    }

    setCart((prev) => {
      const totalInCart = prev
        .filter((item) => item.product.id === product.id)
        .reduce((acc, i) => acc + i.quantity, 0);

      if (totalInCart >= product.stockQuantity) {
        setCartNotice(
          `Maximum available stock (${product.stockQuantity}) reached for "${product.name}".`,
        );
        return prev;
      }

      const existing = prev.find((item) => item.product.id === product.id);
      if (existing) {
        return prev.map((item) => {
          if (item.lineKey !== existing.lineKey) return item;
          const nextSerialIds =
            preselectedUnitId &&
            !(item.serialUnitIds ?? []).includes(preselectedUnitId)
              ? [...(item.serialUnitIds ?? []), preselectedUnitId]
              : item.serialUnitIds;
          return {
            ...item,
            quantity: item.quantity + 1,
            serialUnitIds: nextSerialIds,
          };
        });
      }

      const defaultWarranty = warrantyEnabled
        ? warrantyByProduct.get(product.id)?.durationMonths
        : undefined;
      const defaultJewellery = buildDefaultJewellerySpec(product.id);

      return [
        ...prev,
        {
          lineKey: `std-${product.id}`,
          product,
          quantity: 1,
          serialUnitIds: preselectedUnitId ? [preselectedUnitId] : undefined,
          warrantyMonths: defaultWarranty,
          jewellerySpec: defaultJewellery,
        },
      ];
    });
  };

  const updateCartQuantity = (lineKey: string, nextQty: number) => {
    setCartNotice(null);
    if (nextQty <= 0) {
      setCart((prev) => prev.filter((item) => item.lineKey !== lineKey));
      return;
    }
    setCart((prev) =>
      prev.map((item) => {
        if (item.lineKey !== lineKey) return item;
        const clamped = Math.min(nextQty, item.product.stockQuantity);
        if (nextQty > item.product.stockQuantity) {
          setCartNotice(
            `Only ${item.product.stockQuantity} in stock for "${item.product.name}".`,
          );
        }
        const trimmedSerials =
          item.serialUnitIds && item.serialUnitIds.length > clamped
            ? item.serialUnitIds.slice(0, clamped)
            : item.serialUnitIds;
        return { ...item, quantity: clamped, serialUnitIds: trimmedSerials };
      }),
    );
  };

  const toggleSerialUnit = (lineKey: string, unitId: number) => {
    setCartNotice(null);
    setCart((prev) =>
      prev.map((item) => {
        if (item.lineKey !== lineKey) return item;
        const current = item.serialUnitIds ?? [];
        if (current.includes(unitId)) {
          const next = current.filter((id) => id !== unitId);
          return {
            ...item,
            serialUnitIds: next.length > 0 ? next : undefined,
          };
        }
        if (current.length >= item.quantity) {
          setCartNotice(
            `Only ${item.quantity} serial/IMEI unit(s) allowed for quantity ${item.quantity}. Increase quantity first.`,
          );
          return item;
        }
        return { ...item, serialUnitIds: [...current, unitId] };
      }),
    );
  };

  const updateLineWarranty = (lineKey: string, months: number | undefined) => {
    setCart((prev) =>
      prev.map((item) =>
        item.lineKey === lineKey ? { ...item, warrantyMonths: months } : item,
      ),
    );
  };

  const updateLineJewellery = (
    lineKey: string,
    patch: Partial<CheckoutJewelleryInput>,
  ) => {
    setCart((prev) =>
      prev.map((item) =>
        item.lineKey === lineKey
          ? { ...item, jewellerySpec: { ...(item.jewellerySpec ?? {}), ...patch } }
          : item,
      ),
    );
  };

  const handleSearchKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter' && search.trim()) {
      const term = search.trim().toLowerCase();
      const exactMatch = products.find(
        (p) =>
          p.sku.toLowerCase() === term ||
          (p.barcode ?? '').toLowerCase() === term,
      );
      if (exactMatch) {
        e.preventDefault();
        addToCart(exactMatch);
        setSearch('');
        return;
      }
      if (anyDeviceTrackingEnabled) {
        const unitMatch = specialtyCtx.serialUnits.find(
          (u) =>
            u.serialNumber.toLowerCase() === term ||
            u.imei.toLowerCase() === term ||
            u.imei2.toLowerCase() === term,
        );
        if (unitMatch) {
          const unitProd = products.find((p) => p.id === unitMatch.productId);
          if (unitProd) {
            e.preventDefault();
            addToCart(unitProd, unitMatch.id);
            setSearch('');
          }
        }
      }
    }
  };

  // Preview calculations (authoritative recalculation happens on backend)
  const totals = useMemo(() => {
    let subtotalCents = 0;
    let taxableSubtotalCents = 0;
    let itemCount = 0;

    for (const item of cart) {
      const unitCents = getEffectiveUnitPriceCents(item);
      const lineSub = unitCents * item.quantity;
      subtotalCents += lineSub;
      itemCount += item.quantity;
      if (item.product.isTaxable) {
        taxableSubtotalCents += lineSub;
      }
    }

    let discountValue = 0;
    let discountCents = 0;

    if (discountType === 'percent') {
      const pct = Math.min(
        100,
        Math.max(0, Math.round(Number.parseFloat(discountInput || '0') || 0)),
      );
      discountValue = pct;
      discountCents = Math.round((subtotalCents * pct) / 100);
    } else if (discountType === 'fixed') {
      const fixedCents = parseCurrencyToCents(discountInput);
      discountValue = fixedCents;
      discountCents = Math.min(fixedCents, subtotalCents);
    }

    let taxCents = 0;
    if (
      subtotalCents > 0 &&
      taxableSubtotalCents > 0 &&
      settings.taxRateBps > 0
    ) {
      const taxableDiscountShare = Math.round(
        (discountCents * taxableSubtotalCents) / subtotalCents,
      );
      const taxableBase = Math.max(
        0,
        taxableSubtotalCents - taxableDiscountShare,
      );
      taxCents = Math.round((taxableBase * settings.taxRateBps) / 10000);
    }

    const totalCents = Math.max(0, subtotalCents - discountCents + taxCents);

    return {
      subtotalCents,
      discountValue,
      discountCents,
      taxCents,
      totalCents,
      itemCount,
    };
  }, [cart, discountType, discountInput, settings.taxRateBps, getEffectiveUnitPriceCents]);

  const handleOpenCheckout = () => {
    setCartNotice(null);
    for (const item of cart) {
      if (
        item.serialUnitIds &&
        item.serialUnitIds.length > 0 &&
        item.serialUnitIds.length !== item.quantity
      ) {
        setCartNotice(
          `Select all ${item.quantity} serial/IMEI unit(s) for "${item.product.name}" (currently ${item.serialUnitIds.length} selected), or clear the selection.`,
        );
        return;
      }
    }
    setCheckoutError(null);
    setCheckoutOpen(true);
  };

  const handleConfirmCheckout = async (payment: {
    paymentMethod: 'cash' | 'card' | 'other';
    paymentReference: string;
    amountTenderedCents: number;
    customerName: string;
    notes: string;
    delivery?: CheckoutDeliveryPayload;
  }) => {
    setCheckoutLoading(true);
    setCheckoutError(null);
    try {
      const res = await posApi.checkout({
        clientReferenceId: clientRefId,
        customerName: payment.customerName,
        items: cart.map((c) => ({
          productId: c.product.id,
          quantity: c.quantity,
          ...(c.serialUnitIds && c.serialUnitIds.length > 0
            ? { serialUnitIds: c.serialUnitIds }
            : {}),
          ...(c.warrantyMonths && c.warrantyMonths > 0
            ? { warrantyMonths: c.warrantyMonths }
            : {}),
          ...(c.jewellerySpec ? { jewellerySpec: c.jewellerySpec } : {}),
        })),
        discountType,
        discountValue: totals.discountValue,
        paymentMethod: payment.paymentMethod,
        paymentReference: payment.paymentReference,
        amountTenderedCents: payment.amountTenderedCents,
        notes: payment.notes,
        delivery: payment.delivery,
      });

      setCheckoutOpen(false);
      setCart([]);
      setDiscountType('none');
      setDiscountInput('');
      setClientRefId(crypto.randomUUID());
      setCompletedSale(res.sale);
      await loadCatalog();
    } catch (err) {
      setCheckoutError(
        err instanceof Error ? err.message : 'Unable to complete checkout.',
      );
    } finally {
      setCheckoutLoading(false);
    }
  };

  return (
    <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
      {/* Left: Catalog Browser */}
      <section className="flex flex-col gap-4 lg:col-span-7 xl:col-span-8">
        <div className="flex flex-col gap-3 rounded-xl border border-slate-200 bg-white p-4">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
            <div className="relative flex-1">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                ref={searchInputRef}
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                onKeyDown={handleSearchKeyDown}
                placeholder="Search by product name, SKU, barcode, part #, or scan IMEI/serial (press /)"
                className="w-full rounded-lg border border-slate-300 bg-white py-2.5 pl-9 pr-9 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:outline-none"
              />
              <Barcode className="pointer-events-none absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            </div>
          </div>

          <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5">
            <button
              type="button"
              onClick={() => setSelectedCategoryId('all')}
              className={`rounded-lg px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                selectedCategoryId === 'all'
                  ? 'bg-slate-900 text-white'
                  : 'bg-slate-100 text-slate-600 hover:bg-slate-200 hover:text-slate-900'
              }`}
            >
              All Items
            </button>
            {categories.map((cat) => (
              <button
                key={cat.id}
                type="button"
                onClick={() => setSelectedCategoryId(cat.id)}
                className={`rounded-lg px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                  selectedCategoryId === cat.id
                    ? 'bg-slate-900 text-white'
                    : 'bg-slate-100 text-slate-600 hover:bg-slate-200 hover:text-slate-900'
                }`}
              >
                {cat.name}
              </button>
            ))}
          </div>
        </div>

        {loadError && (
          <div
            role="alert"
            className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700"
          >
            {loadError}
          </div>
        )}

        {loading ? (
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-3">
            {Array.from({ length: 6 }).map((_, idx) => (
              <div
                key={idx}
                className="h-32 animate-pulse rounded-xl border border-slate-200 bg-white p-4"
              />
            ))}
          </div>
        ) : filteredProducts.length === 0 ? (
          <div className="rounded-xl border border-slate-200 bg-white p-10 text-center">
            <p className="text-sm font-medium text-slate-900">
              No matching products found
            </p>
            <p className="mt-1 text-xs text-slate-500">
              Try clearing your search filter or selecting another category.
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-3">
            {filteredProducts.map((product) => {
              const outOfStock = product.stockQuantity <= 0;
              const lowStock =
                !outOfStock &&
                product.stockQuantity <= product.lowStockThreshold;
              const inCartQty = cart
                .filter((c) => c.product.id === product.id)
                .reduce((sum, c) => sum + c.quantity, 0);

              const unitCount = serialUnitsByProduct.get(product.id)?.length ?? 0;
              const sp = sparePartByProduct.get(product.id);
              const furn = furnitureByProduct.get(product.id);
              const jwl = jewelleryByProduct.get(product.id);
              const hintParts: string[] = [];
              if (unitCount > 0) hintParts.push(`${unitCount} S/N`);
              if (sp?.partNumber) {
                hintParts.push(
                  `Part ${sp.partNumber}${sp.vehicleMake ? ` · ${sp.vehicleMake}` : ''}`,
                );
              }
              if (furn) {
                const dim = [furn.lengthCm, furn.widthCm, furn.heightCm]
                  .filter(Boolean)
                  .join('x');
                if (dim || furn.colorOption) {
                  hintParts.push(
                    [dim ? `${dim} cm` : '', furn.colorOption]
                      .filter(Boolean)
                      .join(' · '),
                  );
                }
              }
              if (jwl) {
                hintParts.push(
                  `${jwl.metalType} ${jwl.purityLabel} · ${(jwl.netWeightMg / 1000).toFixed(2)}g`,
                );
              }

              return (
                <button
                  key={product.id}
                  type="button"
                  disabled={outOfStock}
                  onClick={() => addToCart(product)}
                  className={`group flex flex-col justify-between rounded-xl border p-4 text-left transition-colors ${
                    outOfStock
                      ? 'cursor-not-allowed border-slate-200 bg-slate-100/70 opacity-65'
                      : 'border-slate-200 bg-white hover:border-blue-600 hover:bg-blue-50/20'
                  }`}
                >
                  <div>
                    <div className="flex items-start justify-between gap-2">
                      <span className="text-xs text-slate-500 truncate">
                        {product.categoryName || 'Uncategorized'} ·{' '}
                        <span className="font-mono">{product.sku}</span>
                      </span>
                      {inCartQty > 0 && (
                        <span className="font-mono text-xs font-semibold text-blue-700 tabular-nums shrink-0">
                          {inCartQty} in cart
                        </span>
                      )}
                    </div>
                    <h3 className="mt-1.5 font-display text-sm font-semibold text-slate-900 line-clamp-2">
                      {product.name}
                    </h3>
                    {hintParts.length > 0 && (
                      <p className="mt-1 truncate text-[11px] text-slate-500">
                        {hintParts.join(' · ')}
                      </p>
                    )}
                  </div>

                  <div className="mt-4 flex items-baseline justify-between gap-2 border-t border-slate-100 pt-3">
                    <span className="font-mono text-base font-bold text-slate-900 tabular-nums">
                      {fmt(product.priceCents)}
                    </span>
                    <span
                      className={`text-xs font-medium tabular-nums ${
                        outOfStock
                          ? 'text-red-600'
                          : lowStock
                            ? 'text-amber-700'
                            : 'text-slate-500'
                      }`}
                    >
                      {outOfStock
                        ? 'Out of stock'
                        : lowStock
                          ? `Low: ${product.stockQuantity} left`
                          : `${product.stockQuantity} in stock`}
                    </span>
                  </div>
                </button>
              );
            })}
          </div>
        )}
      </section>

      {/* Right: Active Cart & Checkout Dock */}
      <aside className="flex flex-col rounded-xl border border-slate-200 bg-white lg:col-span-5 xl:col-span-4 lg:sticky lg:top-6 lg:max-h-[calc(100vh-7rem)]">
        <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4">
          <div className="flex items-center gap-2.5">
            <ShoppingBag className="h-4 w-4 text-slate-700" />
            <h2 className="font-display text-base font-semibold text-slate-900">
              Current Order
            </h2>
          </div>
          {cart.length > 0 && (
            <button
              type="button"
              onClick={() => {
                setCart([]);
                setCartNotice(null);
              }}
              className="text-xs font-medium text-slate-500 hover:text-red-600 whitespace-nowrap"
            >
              Clear cart
            </button>
          )}
        </div>

        {cartNotice && (
          <div className="border-b border-amber-200 bg-amber-50 px-5 py-2.5 text-xs text-amber-800">
            {cartNotice}
          </div>
        )}

        <div className="flex-1 overflow-y-auto px-5 py-3">
          {cart.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-12 text-center">
              <ShoppingBag className="h-8 w-8 text-slate-300" />
              <p className="mt-3 text-sm font-medium text-slate-700">
                Cart is empty
              </p>
              <p className="mt-1 text-xs text-slate-500">
                Select products or scan a barcode to start billing.
              </p>
            </div>
          ) : (
            <ul className="divide-y divide-slate-100">
              {cart.map((item) => {
                const unitPriceCents = getEffectiveUnitPriceCents(item);
                const availableUnits = anyDeviceTrackingEnabled
                  ? (serialUnitsByProduct.get(item.product.id) ?? [])
                  : [];
                const selectedIds = item.serialUnitIds ?? [];

                return (
                  <li key={item.lineKey} className="py-3">
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <div className="truncate text-sm font-medium text-slate-900">
                          {item.product.name}
                        </div>
                        <div className="mt-0.5 text-xs text-slate-500 tabular-nums">
                          {fmt(unitPriceCents)} each ·{' '}
                          <span className="font-mono">{item.product.sku}</span>
                        </div>
                      </div>
                      <div className="font-mono text-sm font-semibold text-slate-900 tabular-nums shrink-0">
                        {fmt(unitPriceCents * item.quantity)}
                      </div>
                    </div>

                    <div className="mt-2.5 flex items-center justify-between gap-2">
                      <div className="flex items-center rounded-lg border border-slate-200 bg-slate-50">
                        <button
                          type="button"
                          onClick={() =>
                            updateCartQuantity(item.lineKey, item.quantity - 1)
                          }
                          className="p-1.5 text-slate-600 hover:text-slate-900"
                          aria-label={`Decrease ${item.product.name} quantity`}
                        >
                          <Minus className="h-3.5 w-3.5" />
                        </button>
                        <input
                          type="number"
                          min={1}
                          max={item.product.stockQuantity}
                          value={item.quantity}
                          onChange={(e) => {
                            const val = Number.parseInt(e.target.value, 10);
                            if (Number.isFinite(val)) {
                              updateCartQuantity(item.lineKey, val);
                            }
                          }}
                          className="w-12 bg-transparent text-center font-mono text-xs font-semibold text-slate-900 tabular-nums focus:outline-none"
                          aria-label={`Quantity for ${item.product.name}`}
                        />
                        <button
                          type="button"
                          onClick={() =>
                            updateCartQuantity(item.lineKey, item.quantity + 1)
                          }
                          className="p-1.5 text-slate-600 hover:text-slate-900"
                          aria-label={`Increase ${item.product.name} quantity`}
                        >
                          <Plus className="h-3.5 w-3.5" />
                        </button>
                      </div>

                      <div className="flex items-center gap-2">
                        {warrantyEnabled && (
                          <label className="flex items-center gap-1 text-[11px] text-slate-600">
                            <ShieldCheck className="h-3.5 w-3.5 text-slate-400" />
                            <select
                              value={item.warrantyMonths ?? 0}
                              onChange={(e) => {
                                const m = Number.parseInt(e.target.value, 10);
                                updateLineWarranty(
                                  item.lineKey,
                                  m > 0 ? m : undefined,
                                );
                              }}
                              aria-label={`Warranty for ${item.product.name}`}
                              className="rounded border border-slate-200 bg-white px-1.5 py-1 text-[11px] text-slate-700 focus:border-blue-600 focus:outline-none"
                            >
                              <option value={0}>No Warranty</option>
                              <option value={6}>6 mo</option>
                              <option value={12}>12 mo</option>
                              <option value={24}>24 mo</option>
                              <option value={36}>36 mo</option>
                            </select>
                          </label>
                        )}

                        {anyJewelleryEnabled && !item.jewellerySpec && (
                          <button
                            type="button"
                            onClick={() =>
                              updateLineJewellery(item.lineKey, {
                                metalType: 'Gold',
                                purityLabel: '22K',
                              })
                            }
                            className="rounded border border-slate-200 px-2 py-1 text-[11px] font-medium text-slate-600 hover:bg-slate-50"
                          >
                            + Jewellery
                          </button>
                        )}

                        <button
                          type="button"
                          onClick={() => updateCartQuantity(item.lineKey, 0)}
                          className="rounded-md p-1.5 text-slate-400 hover:bg-red-50 hover:text-red-600"
                          aria-label={`Remove ${item.product.name}`}
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>

                    {/* Serial / IMEI selector when tracked units exist */}
                    {availableUnits.length > 0 && (
                      <div className="mt-2 rounded-lg border border-slate-200 bg-slate-50 p-2.5">
                        <div className="mb-1.5 flex items-center justify-between text-[11px] font-medium text-slate-700">
                          <span>
                            {imeiEnabled && !serialEnabled
                              ? 'Select IMEI'
                              : serialEnabled && !imeiEnabled
                                ? 'Select Serial #'
                                : 'Select Serial / IMEI'}
                          </span>
                          <span
                            className={`font-mono tabular-nums ${
                              selectedIds.length > 0 &&
                              selectedIds.length !== item.quantity
                                ? 'text-amber-700'
                                : 'text-slate-500'
                            }`}
                          >
                            {selectedIds.length}/{item.quantity} selected
                          </span>
                        </div>
                        <div className="flex flex-wrap gap-1.5">
                          {availableUnits.map((unit) => {
                            const selected = selectedIds.includes(unit.id);
                            const label =
                              unit.trackingType === 'imei'
                                ? unit.imei
                                : unit.serialNumber;
                            return (
                              <button
                                key={unit.id}
                                type="button"
                                onClick={() =>
                                  toggleSerialUnit(item.lineKey, unit.id)
                                }
                                className={`rounded border px-2 py-0.5 font-mono text-[11px] transition-colors ${
                                  selected
                                    ? 'border-blue-600 bg-blue-50 font-semibold text-blue-800'
                                    : 'border-slate-200 bg-white text-slate-700 hover:border-slate-300'
                                }`}
                              >
                                {label}
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    )}

                    {/* Jewellery inline weight / rate / charges editor */}
                    {anyJewelleryEnabled && item.jewellerySpec && (
                      <div className="mt-2 grid grid-cols-2 gap-2 rounded-lg border border-slate-200 bg-slate-50 p-2.5 text-[11px]">
                        {(weightEnabled || purityEnabled) && (
                          <>
                            <label className="flex flex-col gap-0.5 text-slate-600">
                              <span>Weight (g)</span>
                              <input
                                type="number"
                                step="0.01"
                                min="0"
                                value={item.jewellerySpec.weightGrams ?? ''}
                                onChange={(e) => {
                                  const v = Number.parseFloat(e.target.value);
                                  updateLineJewellery(item.lineKey, {
                                    weightGrams:
                                      Number.isFinite(v) && v >= 0
                                        ? v
                                        : undefined,
                                  });
                                }}
                                placeholder="e.g. 5.50"
                                className="rounded border border-slate-300 bg-white px-2 py-1 font-mono text-xs text-slate-900"
                              />
                            </label>
                            <label className="flex flex-col gap-0.5 text-slate-600">
                              <span>Rate / g ({settings.currencySymbol})</span>
                              <input
                                type="number"
                                step="0.01"
                                min="0"
                                value={
                                  item.jewellerySpec.metalRatePerGramCents !==
                                  undefined
                                    ? centsToDecimalString(
                                        item.jewellerySpec
                                          .metalRatePerGramCents,
                                      )
                                    : ''
                                }
                                onChange={(e) => {
                                  const c = parseCurrencyToCents(e.target.value);
                                  updateLineJewellery(item.lineKey, {
                                    metalRatePerGramCents: c > 0 ? c : undefined,
                                  });
                                }}
                                placeholder="0.00"
                                className="rounded border border-slate-300 bg-white px-2 py-1 font-mono text-xs text-slate-900"
                              />
                            </label>
                          </>
                        )}
                        {makingChargesEnabled && (
                          <label className="flex flex-col gap-0.5 text-slate-600">
                            <span>Making ({settings.currencySymbol})</span>
                            <input
                              type="number"
                              step="0.01"
                              min="0"
                              value={
                                item.jewellerySpec.makingChargeCents !==
                                undefined
                                  ? centsToDecimalString(
                                      item.jewellerySpec.makingChargeCents,
                                    )
                                  : ''
                              }
                              onChange={(e) => {
                                updateLineJewellery(item.lineKey, {
                                  makingChargeCents: parseCurrencyToCents(
                                    e.target.value,
                                  ),
                                });
                              }}
                              placeholder="0.00"
                              className="rounded border border-slate-300 bg-white px-2 py-1 font-mono text-xs text-slate-900"
                            />
                          </label>
                        )}
                        {gemstoneEnabled && (
                          <label className="flex flex-col gap-0.5 text-slate-600">
                            <span>Stone ({settings.currencySymbol})</span>
                            <input
                              type="number"
                              step="0.01"
                              min="0"
                              value={
                                item.jewellerySpec.stoneChargeCents !== undefined
                                  ? centsToDecimalString(
                                      item.jewellerySpec.stoneChargeCents,
                                    )
                                  : ''
                              }
                              onChange={(e) => {
                                updateLineJewellery(item.lineKey, {
                                  stoneChargeCents: parseCurrencyToCents(
                                    e.target.value,
                                  ),
                                });
                              }}
                              placeholder="0.00"
                              className="rounded border border-slate-300 bg-white px-2 py-1 font-mono text-xs text-slate-900"
                            />
                          </label>
                        )}
                      </div>
                    )}
                  </li>
                );
              })}
            </ul>
          )}
        </div>

        {/* Discount & Totals Summary */}
        <div className="border-t border-slate-200 bg-slate-50/70 p-5">
          <div className="mb-4 flex items-center gap-2">
            <select
              value={discountType}
              onChange={(e) => {
                setDiscountType(
                  e.target.value as 'none' | 'percent' | 'fixed',
                );
                setDiscountInput('');
              }}
              aria-label="Discount type"
              className="rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-xs font-medium text-slate-700 focus:border-blue-600 focus:outline-none"
            >
              <option value="none">No Discount</option>
              <option value="percent">% Discount</option>
              <option value="fixed">Fixed ({settings.currencySymbol})</option>
            </select>

            {discountType !== 'none' && (
              <input
                type="number"
                min="0"
                max={discountType === 'percent' ? 100 : undefined}
                step={discountType === 'percent' ? '1' : '0.01'}
                value={discountInput}
                onChange={(e) => setDiscountInput(e.target.value)}
                placeholder={discountType === 'percent' ? '10' : '5.00'}
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 font-mono text-xs text-slate-900 tabular-nums focus:border-blue-600 focus:outline-none"
              />
            )}
          </div>

          <div className="space-y-1.5 text-sm tabular-nums">
            <div className="flex justify-between text-slate-600">
              <span>Subtotal ({totals.itemCount} items)</span>
              <span className="font-mono">{fmt(totals.subtotalCents)}</span>
            </div>
            {totals.discountCents > 0 && (
              <div className="flex justify-between text-emerald-700">
                <span>Discount</span>
                <span className="font-mono">-{fmt(totals.discountCents)}</span>
              </div>
            )}
            <div className="flex justify-between text-slate-600">
              <span>
                {settings.taxLabel} ({formatTaxBps(settings.taxRateBps)})
              </span>
              <span className="font-mono">{fmt(totals.taxCents)}</span>
            </div>
            <div className="flex justify-between border-t border-slate-200 pt-2.5 text-base font-bold text-slate-900">
              <span>Total</span>
              <span className="font-mono text-lg">{fmt(totals.totalCents)}</span>
            </div>
          </div>

          <button
            type="button"
            disabled={cart.length === 0}
            onClick={handleOpenCheckout}
            className="mt-4 w-full rounded-lg bg-blue-700 px-4 py-3 text-sm font-semibold text-white transition-colors hover:bg-blue-800 disabled:cursor-not-allowed disabled:bg-slate-300 whitespace-nowrap"
          >
            Charge {fmt(totals.totalCents)}
          </button>
        </div>
      </aside>

      <CheckoutModal
        isOpen={checkoutOpen}
        totalCents={totals.totalCents}
        itemCount={totals.itemCount}
        settings={settings}
        deliveryEnabled={deliveryEnabled}
        isSubmitting={checkoutLoading}
        error={checkoutError}
        onConfirm={handleConfirmCheckout}
        onClose={() => setCheckoutOpen(false)}
      />

      <ReceiptModal
        sale={completedSale}
        settings={settings}
        onClose={() => setCompletedSale(null)}
      />
    </div>
  );
}

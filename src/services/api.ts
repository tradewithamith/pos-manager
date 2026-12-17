import { authFetch } from '../lib/firebase.ts';
import type {
  BarcodeItem,
  BootstrapPayload,
  BusinessConfiguration,
  BusinessType,
  BusinessTypeDefinition,
  Category,
  CheckoutJewelleryInput,
  Customer,
  DashboardMetrics,
  DeliveryOrder,
  DeviceSerialUnit,
  ExpenseRecord,
  FurnitureSpec,
  InventoryMovement,
  JewellerySpec,
  KitchenOrder,
  MenuItemConfig,
  ModuleDefinition,
  ModuleKey,
  PosSpecialtyContext,
  Product,
  ProductBatch,
  ProductVariant,
  PurchaseOrder,
  RepairTicket,
  RestaurantTable,
  Sale,
  ServiceItem,
  SparePartSpec,
  StaffInvitation,
  StaffMember,
  StoreSettings,
  Supplier,
  TechCatalogSpec,
  UserRole,
  WarrantyPolicy,
  WarrantyRecord,
} from '../types/pos.ts';

async function requestJson<T>(url: string, init?: RequestInit): Promise<T> {
  const res = await authFetch(url, init);
  let data: Record<string, unknown> = {};
  try {
    data = (await res.json()) as Record<string, unknown>;
  } catch {
    // Non-JSON response fallback
  }
  if (!res.ok) {
    const message =
      typeof data['error'] === 'string'
        ? data['error']
        : `Request failed with status ${res.status}`;
    throw new Error(message);
  }
  return data as T;
}

export const posApi = {
  bootstrap() {
    return requestJson<BootstrapPayload>('/api/bootstrap');
  },

  updateBusinessConfig(payload: {
    businessType: BusinessType;
    customBusinessName: string;
    enabledModules: ModuleKey[];
  }) {
    return requestJson<{
      businessConfig: BusinessConfiguration;
      businessTypes: BusinessTypeDefinition[];
      availableModules: ModuleDefinition[];
      enabledModules: ModuleKey[];
      moduleStates: Record<string, boolean>;
      settings: StoreSettings;
    }>('/api/business-config', {
      method: 'PUT',
      body: JSON.stringify(payload),
    });
  },

  getDashboard(days: 7 | 30 = 7) {
    return requestJson<DashboardMetrics>(`/api/dashboard?days=${days}`);
  },

  listCategories() {
    return requestJson<{ categories: Category[] }>('/api/categories');
  },

  createCategory(payload: {
    name: string;
    description: string;
    colorHex: string;
    sortOrder: number;
    isActive: boolean;
  }) {
    return requestJson<{ category: Category }>('/api/categories', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  updateCategory(
    id: number,
    payload: Partial<{
      name: string;
      description: string;
      colorHex: string;
      sortOrder: number;
      isActive: boolean;
    }>,
  ) {
    return requestJson<{ category: Category }>(`/api/categories/${id}`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    });
  },

  deleteCategory(id: number) {
    return requestJson<{ deleted: boolean }>(`/api/categories/${id}`, {
      method: 'DELETE',
    });
  },

  listProducts(params?: {
    search?: string;
    categoryId?: number;
    activeOnly?: boolean;
    lowStockOnly?: boolean;
  }) {
    const query = new URLSearchParams();
    if (params?.search) query.set('search', params.search);
    if (params?.categoryId) query.set('categoryId', String(params.categoryId));
    if (params?.activeOnly) query.set('activeOnly', 'true');
    if (params?.lowStockOnly) query.set('lowStockOnly', 'true');
    const qs = query.toString();
    return requestJson<{ products: Product[] }>(
      `/api/products${qs ? `?${qs}` : ''}`,
    );
  },

  createProduct(payload: {
    categoryId: number | null;
    sku: string;
    barcode: string | null;
    name: string;
    description: string;
    priceCents: number;
    costCents: number;
    stockQuantity: number;
    lowStockThreshold: number;
    unitLabel: string;
    isTaxable: boolean;
    isActive: boolean;
  }) {
    return requestJson<{ product: Product }>('/api/products', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  updateProduct(
    id: number,
    payload: Partial<{
      categoryId: number | null;
      sku: string;
      barcode: string | null;
      name: string;
      description: string;
      priceCents: number;
      costCents: number;
      lowStockThreshold: number;
      unitLabel: string;
      isTaxable: boolean;
      isActive: boolean;
    }>,
  ) {
    return requestJson<{ product: Product }>(`/api/products/${id}`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    });
  },

  deleteProduct(id: number) {
    return requestJson<{ deleted: boolean }>(`/api/products/${id}`, {
      method: 'DELETE',
    });
  },

  listInventoryMovements(productId?: number) {
    const qs = productId ? `?productId=${productId}` : '';
    return requestJson<{ movements: InventoryMovement[] }>(
      `/api/inventory/movements${qs}`,
    );
  },

  adjustInventory(payload: {
    productId: number;
    movementType: 'restock' | 'adjustment' | 'damage' | 'return';
    quantityDelta: number;
    reason: string;
  }) {
    return requestJson<{ product: Product; movement: InventoryMovement }>(
      '/api/inventory/adjust',
      {
        method: 'POST',
        body: JSON.stringify(payload),
      },
    );
  },

  getPosSpecialtyContext() {
    return requestJson<PosSpecialtyContext>('/api/pos/specialty-context');
  },

  checkout(payload: {
    clientReferenceId: string;
    customerId?: number | null;
    customerName: string;
    items: Array<{
      productId: number;
      quantity: number;
      serialUnitIds?: number[];
      warrantyMonths?: number;
      jewellerySpec?: CheckoutJewelleryInput;
    }>;
    discountType: 'none' | 'percent' | 'fixed';
    discountValue: number;
    paymentMethod: 'cash' | 'card' | 'other';
    paymentReference: string;
    amountTenderedCents: number;
    notes: string;
    delivery?: {
      customerId?: number | null;
      contactPhone: string;
      deliveryAddress: string;
      scheduledDate?: string | null;
      driverName: string;
      notes: string;
    };
  }) {
    return requestJson<{ sale: Sale }>('/api/sales/checkout', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  listSales(params?: {
    search?: string;
    paymentMethod?: string;
    status?: string;
    fromDate?: string;
    toDate?: string;
  }) {
    const query = new URLSearchParams();
    if (params?.search) query.set('search', params.search);
    if (params?.paymentMethod && params.paymentMethod !== 'all') {
      query.set('paymentMethod', params.paymentMethod);
    }
    if (params?.status && params.status !== 'all') {
      query.set('status', params.status);
    }
    if (params?.fromDate) query.set('fromDate', params.fromDate);
    if (params?.toDate) query.set('toDate', params.toDate);
    const qs = query.toString();
    return requestJson<{ sales: Sale[] }>(`/api/sales${qs ? `?${qs}` : ''}`);
  },

  getSale(id: number) {
    return requestJson<{ sale: Sale }>(`/api/sales/${id}`);
  },

  voidSale(id: number, reason: string) {
    return requestJson<{ sale: Sale }>(`/api/sales/${id}/void`, {
      method: 'POST',
      body: JSON.stringify({ reason }),
    });
  },

  updateSettings(payload: {
    storeName: string;
    businessType: string;
    address: string;
    phone: string;
    email: string;
    currencyCode: string;
    currencySymbol: string;
    taxRateBps: number;
    taxLabel: string;
    receiptHeader: string;
    receiptFooter: string;
    lowStockThreshold: number;
    enabledModules?: string[];
  }) {
    return requestJson<{
      settings: StoreSettings;
      businessConfig: BusinessConfiguration;
      availableModules: ModuleDefinition[];
      enabledModules: ModuleKey[];
    }>('/api/settings', {
      method: 'PUT',
      body: JSON.stringify(payload),
    });
  },

  listStaff() {
    return requestJson<{
      staff: StaffMember[];
      invitations: StaffInvitation[];
    }>('/api/staff');
  },

  inviteStaff(payload: { email: string; name: string; role: UserRole }) {
    return requestJson<{ invitation: StaffInvitation }>('/api/staff/invitations', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  resendInvitation(invitationId: number) {
    return requestJson<{ invitation: StaffInvitation }>(
      `/api/staff/invitations/${invitationId}/resend`,
      { method: 'POST' },
    );
  },

  revokeInvitation(invitationId: number) {
    return requestJson<{ invitation: StaffInvitation }>(
      `/api/staff/invitations/${invitationId}/revoke`,
      { method: 'POST' },
    );
  },

  updateStaff(
    id: number,
    payload: Partial<{ name: string; role: UserRole; isActive: boolean }>,
  ) {
    return requestJson<{ staffMember: StaffMember }>(`/api/staff/${id}`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    });
  },

  // Phase 2 Common Modules
  listCustomers(search?: string) {
    const qs = search ? `?search=${encodeURIComponent(search)}` : '';
    return requestJson<{ customers: Customer[] }>(`/api/modules/customers${qs}`);
  },
  createCustomer(payload: {
    name: string;
    email: string;
    phone: string;
    address: string;
    loyaltyPoints: number;
    notes: string;
  }) {
    return requestJson<{ customer: Customer }>('/api/modules/customers', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },
  deleteCustomer(id: number) {
    return requestJson<{ deleted: boolean }>(`/api/modules/customers/${id}`, {
      method: 'DELETE',
    });
  },

  listSuppliers() {
    return requestJson<{ suppliers: Supplier[] }>('/api/modules/suppliers');
  },
  createSupplier(payload: {
    name: string;
    contactPerson: string;
    email: string;
    phone: string;
    address: string;
    notes: string;
  }) {
    return requestJson<{ supplier: Supplier }>('/api/modules/suppliers', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },
  deleteSupplier(id: number) {
    return requestJson<{ deleted: boolean }>(`/api/modules/suppliers/${id}`, {
      method: 'DELETE',
    });
  },

  listPurchases() {
    return requestJson<{ purchases: PurchaseOrder[] }>('/api/modules/purchases');
  },
  createPurchase(payload: {
    supplierId: number;
    notes: string;
    items: Array<{ productId: number; quantity: number; unitCostCents: number }>;
  }) {
    return requestJson<{ purchaseOrder: PurchaseOrder }>(
      '/api/modules/purchases',
      {
        method: 'POST',
        body: JSON.stringify(payload),
      },
    );
  },
  receivePurchase(id: number) {
    return requestJson<{ purchaseOrder: PurchaseOrder }>(
      `/api/modules/purchases/${id}/receive`,
      { method: 'POST' },
    );
  },
  cancelPurchase(id: number) {
    return requestJson<{ purchaseOrder: PurchaseOrder }>(
      `/api/modules/purchases/${id}/cancel`,
      { method: 'POST' },
    );
  },

  listExpenses() {
    return requestJson<{ expenses: ExpenseRecord[] }>('/api/modules/expenses');
  },
  createExpense(payload: {
    title: string;
    category: string;
    amountCents: number;
    expenseDate?: string;
    paymentMethod: 'cash' | 'card' | 'bank_transfer' | 'other';
    vendorName: string;
    notes: string;
  }) {
    return requestJson<{ expense: ExpenseRecord }>('/api/modules/expenses', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },
  deleteExpense(id: number) {
    return requestJson<{ deleted: boolean }>(`/api/modules/expenses/${id}`, {
      method: 'DELETE',
    });
  },

  // Phase 2 Optional Business-Specific Modules
  listRestaurantTables() {
    return requestJson<{ tables: RestaurantTable[] }>(
      '/api/modules/restaurant-tables',
    );
  },
  createRestaurantTable(payload: {
    tableNumber: string;
    name: string;
    capacity: number;
    area: string;
    status: RestaurantTable['status'];
    currentGuestCount: number;
    notes: string;
  }) {
    return requestJson<{ table: RestaurantTable }>(
      '/api/modules/restaurant-tables',
      {
        method: 'POST',
        body: JSON.stringify(payload),
      },
    );
  },
  updateRestaurantTable(
    id: number,
    payload: Partial<{
      status: RestaurantTable['status'];
      currentGuestCount: number;
      notes: string;
    }>,
  ) {
    return requestJson<{ table: RestaurantTable }>(
      `/api/modules/restaurant-tables/${id}`,
      {
        method: 'PATCH',
        body: JSON.stringify(payload),
      },
    );
  },
  deleteRestaurantTable(id: number) {
    return requestJson<{ deleted: boolean }>(
      `/api/modules/restaurant-tables/${id}`,
      { method: 'DELETE' },
    );
  },

  listKitchenOrders() {
    return requestJson<{ orders: KitchenOrder[] }>('/api/modules/kitchen-orders');
  },
  createKitchenOrder(payload: {
    tableId: number | null;
    sourceType: 'dine_in' | 'takeout' | 'delivery';
    priority: 'normal' | 'rush';
    items: Array<{ name: string; quantity: number; notes?: string }>;
    notes: string;
  }) {
    return requestJson<{ order: KitchenOrder }>('/api/modules/kitchen-orders', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },
  updateKitchenOrderStatus(
    id: number,
    status: KitchenOrder['status'],
  ) {
    return requestJson<{ order: KitchenOrder }>(
      `/api/modules/kitchen-orders/${id}/status`,
      {
        method: 'PATCH',
        body: JSON.stringify({ status }),
      },
    );
  },

  listMenuItems() {
    return requestJson<{ menuItems: MenuItemConfig[] }>(
      '/api/modules/menu-items',
    );
  },
  saveMenuItemConfig(payload: {
    productId: number;
    courseCategory: MenuItemConfig['courseCategory'];
    prepTimeMinutes: number;
    kitchenStation: MenuItemConfig['kitchenStation'];
    dietaryTags: string[];
    isFeatured: boolean;
    isAvailableNow: boolean;
  }) {
    return requestJson<{ menuItem: MenuItemConfig }>('/api/modules/menu-items', {
      method: 'PUT',
      body: JSON.stringify(payload),
    });
  },

  listVariants() {
    return requestJson<{ variants: ProductVariant[] }>('/api/modules/variants');
  },
  createVariant(payload: {
    productId: number;
    variantSku: string;
    size: string;
    color: string;
    priceDeltaCents: number;
    stockQuantity: number;
  }) {
    return requestJson<{ variant: ProductVariant }>('/api/modules/variants', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },
  updateVariant(
    id: number,
    payload: Partial<{ stockQuantity: number; isActive: boolean }>,
  ) {
    return requestJson<{ variant: ProductVariant }>(
      `/api/modules/variants/${id}`,
      {
        method: 'PATCH',
        body: JSON.stringify(payload),
      },
    );
  },
  deleteVariant(id: number) {
    return requestJson<{ deleted: boolean }>(`/api/modules/variants/${id}`, {
      method: 'DELETE',
    });
  },

  listBarcodes() {
    return requestJson<{ items: BarcodeItem[] }>('/api/modules/barcodes');
  },
  updateBarcode(productId: number, barcode: string | null) {
    return requestJson<{ product: Product }>(
      `/api/modules/barcodes/${productId}`,
      {
        method: 'PATCH',
        body: JSON.stringify({ barcode }),
      },
    );
  },
  generateMissingBarcodes() {
    return requestJson<{ updatedCount: number; products: BarcodeItem[] }>(
      '/api/modules/barcodes/generate-missing',
      { method: 'POST' },
    );
  },

  listBatches() {
    return requestJson<{ batches: ProductBatch[] }>('/api/modules/batches');
  },
  createBatch(payload: {
    productId: number;
    supplierId: number | null;
    batchNumber: string;
    quantity: number;
    manufactureDate: string | null;
    expiryDate: string;
    notes: string;
  }) {
    return requestJson<{ batch: ProductBatch }>('/api/modules/batches', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },
  updateBatchStatus(id: number, status: ProductBatch['status']) {
    return requestJson<{ batch: ProductBatch }>(`/api/modules/batches/${id}`, {
      method: 'PATCH',
      body: JSON.stringify({ status }),
    });
  },
  deleteBatch(id: number) {
    return requestJson<{ deleted: boolean }>(`/api/modules/batches/${id}`, {
      method: 'DELETE',
    });
  },

  listServices() {
    return requestJson<{ services: ServiceItem[] }>('/api/modules/services');
  },
  createService(payload: {
    name: string;
    category: string;
    durationMinutes: number;
    priceCents: number;
    assignedStaffName: string;
    description: string;
  }) {
    return requestJson<{ service: ServiceItem }>('/api/modules/services', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },
  updateService(
    id: number,
    payload: Partial<{ isActive: boolean; priceCents: number }>,
  ) {
    return requestJson<{ service: ServiceItem }>(`/api/modules/services/${id}`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    });
  },
  deleteService(id: number) {
    return requestJson<{ deleted: boolean }>(`/api/modules/services/${id}`, {
      method: 'DELETE',
    });
  },

  // Phase 2.1 Specialty Modules
  listDeviceUnits(params?: {
    trackingType?: 'serial' | 'imei';
    status?: string;
    search?: string;
  }) {
    const q = new URLSearchParams();
    if (params?.trackingType) q.set('trackingType', params.trackingType);
    if (params?.status && params.status !== 'all') q.set('status', params.status);
    if (params?.search) q.set('search', params.search);
    const qs = q.toString();
    return requestJson<{ units: DeviceSerialUnit[] }>(
      `/api/modules/device-units${qs ? `?${qs}` : ''}`,
    );
  },
  createDeviceUnit(payload: {
    productId: number;
    trackingType: 'serial' | 'imei';
    serialNumber: string;
    imei: string;
    imei2: string;
    status: DeviceSerialUnit['status'];
    notes: string;
  }) {
    return requestJson<{ unit: DeviceSerialUnit }>('/api/modules/device-units', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },
  updateDeviceUnit(
    id: number,
    payload: Partial<{ status: DeviceSerialUnit['status']; notes: string }>,
  ) {
    return requestJson<{ unit: DeviceSerialUnit }>(
      `/api/modules/device-units/${id}`,
      {
        method: 'PATCH',
        body: JSON.stringify(payload),
      },
    );
  },
  deleteDeviceUnit(id: number) {
    return requestJson<{ deleted: boolean }>(`/api/modules/device-units/${id}`, {
      method: 'DELETE',
    });
  },

  listWarrantyPolicies(scope?: 'computer' | 'mobile') {
    const qs = scope ? `?scope=${scope}` : '';
    return requestJson<{ policies: WarrantyPolicy[] }>(
      `/api/modules/warranties/policies${qs}`,
    );
  },
  saveWarrantyPolicy(payload: {
    productId: number;
    warrantyScope: 'computer' | 'mobile' | 'general';
    durationMonths: number;
    coverageTerms: string;
    isActive: boolean;
  }) {
    return requestJson<{ policy: WarrantyPolicy }>(
      '/api/modules/warranties/policies',
      {
        method: 'PUT',
        body: JSON.stringify(payload),
      },
    );
  },
  deleteWarrantyPolicy(id: number) {
    return requestJson<{ deleted: boolean }>(
      `/api/modules/warranties/policies/${id}`,
      { method: 'DELETE' },
    );
  },
  listWarrantyRecords(params?: {
    scope?: 'computer' | 'mobile';
    status?: string;
    search?: string;
  }) {
    const q = new URLSearchParams();
    if (params?.scope) q.set('scope', params.scope);
    if (params?.status && params.status !== 'all') q.set('status', params.status);
    if (params?.search) q.set('search', params.search);
    const qs = q.toString();
    return requestJson<{ records: WarrantyRecord[] }>(
      `/api/modules/warranties/records${qs ? `?${qs}` : ''}`,
    );
  },
  updateWarrantyRecord(
    id: number,
    payload: { status: WarrantyRecord['status']; notes?: string },
  ) {
    return requestJson<{ record: WarrantyRecord }>(
      `/api/modules/warranties/records/${id}`,
      {
        method: 'PATCH',
        body: JSON.stringify(payload),
      },
    );
  },

  listRepairTickets(params?: {
    category?: 'computer' | 'mobile';
    status?: string;
    search?: string;
  }) {
    const q = new URLSearchParams();
    if (params?.category) q.set('category', params.category);
    if (params?.status && params.status !== 'all') q.set('status', params.status);
    if (params?.search) q.set('search', params.search);
    const qs = q.toString();
    return requestJson<{ tickets: RepairTicket[] }>(
      `/api/modules/repairs${qs ? `?${qs}` : ''}`,
    );
  },
  createRepairTicket(payload: {
    repairCategory: 'computer' | 'mobile';
    customerId?: number | null;
    customerName: string;
    customerPhone: string;
    productId?: number | null;
    deviceModel: string;
    serialOrImei: string;
    issueDescription: string;
    diagnosis: string;
    estimatedCostCents: number;
    status: RepairTicket['status'];
    assignedTechnician: string;
    notes: string;
  }) {
    return requestJson<{ ticket: RepairTicket }>('/api/modules/repairs', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },
  updateRepairTicket(
    id: number,
    payload: Partial<{
      status: RepairTicket['status'];
      diagnosis: string;
      estimatedCostCents: number;
      assignedTechnician: string;
      notes: string;
    }>,
  ) {
    return requestJson<{ ticket: RepairTicket }>(`/api/modules/repairs/${id}`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    });
  },
  deleteRepairTicket(id: number) {
    return requestJson<{ deleted: boolean }>(`/api/modules/repairs/${id}`, {
      method: 'DELETE',
    });
  },

  listTechSpecs(domain?: 'computer_component' | 'mobile_accessory', search?: string) {
    const q = new URLSearchParams();
    if (domain) q.set('domain', domain);
    if (search) q.set('search', search);
    const qs = q.toString();
    return requestJson<{ specs: TechCatalogSpec[] }>(
      `/api/modules/tech-specs${qs ? `?${qs}` : ''}`,
    );
  },
  saveTechSpec(payload: {
    productId: number;
    specDomain: 'computer_component' | 'mobile_accessory';
    componentType: string;
    brand: string;
    modelCode: string;
    compatibility: string;
    specSummary: string;
    defaultWarrantyMonths: number;
  }) {
    return requestJson<{ spec: TechCatalogSpec }>('/api/modules/tech-specs', {
      method: 'PUT',
      body: JSON.stringify(payload),
    });
  },
  deleteTechSpec(id: number) {
    return requestJson<{ deleted: boolean }>(`/api/modules/tech-specs/${id}`, {
      method: 'DELETE',
    });
  },

  listSpareParts(params?: { search?: string; vehicleMake?: string }) {
    const q = new URLSearchParams();
    if (params?.search) q.set('search', params.search);
    if (params?.vehicleMake) q.set('vehicleMake', params.vehicleMake);
    const qs = q.toString();
    return requestJson<{ parts: SparePartSpec[] }>(
      `/api/modules/spare-parts${qs ? `?${qs}` : ''}`,
    );
  },
  saveSparePart(payload: {
    productId: number;
    partNumber: string;
    oemNumber: string;
    manufacturer: string;
    partCategory: string;
    vehicleMake: string;
    vehicleModel: string;
    yearRange: string;
    engineSpec: string;
    binLocation: string;
    fitmentNotes: string;
  }) {
    return requestJson<{ part: SparePartSpec }>('/api/modules/spare-parts', {
      method: 'PUT',
      body: JSON.stringify(payload),
    });
  },
  deleteSparePart(id: number) {
    return requestJson<{ deleted: boolean }>(`/api/modules/spare-parts/${id}`, {
      method: 'DELETE',
    });
  },

  listFurnitureSpecs(search?: string) {
    const qs = search ? `?search=${encodeURIComponent(search)}` : '';
    return requestJson<{ items: FurnitureSpec[] }>(`/api/modules/furniture${qs}`);
  },
  saveFurnitureSpec(payload: {
    productId: number;
    lengthCm: string;
    widthCm: string;
    heightCm: string;
    weightKg: string;
    colorOption: string;
    material: string;
    finish: string;
    assemblyRequired: boolean;
  }) {
    return requestJson<{ item: FurnitureSpec }>('/api/modules/furniture', {
      method: 'PUT',
      body: JSON.stringify(payload),
    });
  },
  deleteFurnitureSpec(id: number) {
    return requestJson<{ deleted: boolean }>(`/api/modules/furniture/${id}`, {
      method: 'DELETE',
    });
  },

  listDeliveries(status?: string) {
    const qs = status && status !== 'all' ? `?status=${encodeURIComponent(status)}` : '';
    return requestJson<{ deliveries: DeliveryOrder[] }>(
      `/api/modules/deliveries${qs}`,
    );
  },
  createDelivery(payload: {
    saleId?: number | null;
    customerId?: number | null;
    customerName: string;
    contactPhone: string;
    deliveryAddress: string;
    scheduledDate?: string | null;
    status: DeliveryOrder['status'];
    driverName: string;
    notes: string;
  }) {
    return requestJson<{ delivery: DeliveryOrder }>('/api/modules/deliveries', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },
  updateDeliveryStatus(
    id: number,
    payload: {
      status: DeliveryOrder['status'];
      driverName?: string;
      notes?: string;
    },
  ) {
    return requestJson<{ delivery: DeliveryOrder }>(
      `/api/modules/deliveries/${id}/status`,
      {
        method: 'PATCH',
        body: JSON.stringify(payload),
      },
    );
  },
  deleteDelivery(id: number) {
    return requestJson<{ deleted: boolean }>(`/api/modules/deliveries/${id}`, {
      method: 'DELETE',
    });
  },

  listJewellerySpecs(search?: string) {
    const qs = search ? `?search=${encodeURIComponent(search)}` : '';
    return requestJson<{ items: JewellerySpec[] }>(`/api/modules/jewellery${qs}`);
  },
  saveJewellerySpec(payload: {
    productId: number;
    metalType: string;
    purityLabel: string;
    karat: string;
    grossWeightMg: number;
    netWeightMg: number;
    metalRatePerGramCents: number;
    gemstoneType: string;
    gemstoneCaratsHundredths: number;
    gemstoneCount: number;
    stoneChargeCents: number;
    makingChargeType: 'fixed' | 'per_gram';
    makingChargeCents: number;
    hallmarkCode: string;
  }) {
    return requestJson<{ item: JewellerySpec }>('/api/modules/jewellery', {
      method: 'PUT',
      body: JSON.stringify(payload),
    });
  },
  deleteJewellerySpec(id: number) {
    return requestJson<{ deleted: boolean }>(`/api/modules/jewellery/${id}`, {
      method: 'DELETE',
    });
  },
};

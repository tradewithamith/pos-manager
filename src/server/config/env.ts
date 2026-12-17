export interface DefaultStoreConfig {
  storeKey: string;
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
  enabledModules: string[];
}

export function getDefaultStoreConfig(): DefaultStoreConfig {
  const rawTax = Number.parseInt(process.env['POS_TAX_RATE_BPS'] ?? '850', 10);
  const taxRateBps = Number.isFinite(rawTax) && rawTax >= 0 && rawTax <= 5000 ? rawTax : 850;

  return {
    storeKey: 'default',
    storeName: process.env['POS_STORE_NAME']?.trim() || 'CommerceOS Retail',
    businessType: process.env['POS_BUSINESS_TYPE']?.trim() || 'retail',
    address: process.env['POS_STORE_ADDRESS']?.trim() || '100 Market Street, Suite 200',
    phone: process.env['POS_STORE_PHONE']?.trim() || '(555) 019-2834',
    email: process.env['POS_STORE_EMAIL']?.trim() || 'store@commerceos.example',
    currencyCode: process.env['POS_CURRENCY_CODE']?.trim() || 'USD',
    currencySymbol: process.env['POS_CURRENCY_SYMBOL']?.trim() || '$',
    taxRateBps,
    taxLabel: process.env['POS_TAX_LABEL']?.trim() || 'Sales Tax',
    receiptHeader: process.env['POS_RECEIPT_HEADER']?.trim() || '',
    receiptFooter:
      process.env['POS_RECEIPT_FOOTER']?.trim() || 'Thank you for your business!',
    lowStockThreshold: 5,
    enabledModules: ['pos', 'inventory', 'sales'],
  };
}

export function getDeveloperOwnerEmail(): string {
  return (process.env['DEVELOPER_OWNER_EMAIL'] ?? '').trim().toLowerCase();
}

export type CloudProvisionerMode = 'prepared_only' | 'gcp_cloud_sql_run';

export function getCloudProvisionerMode(): CloudProvisionerMode {
  const raw = (process.env['CLOUD_PROVISIONER_MODE'] ?? '').trim().toLowerCase();
  if (raw === 'gcp_cloud_sql_run') return 'gcp_cloud_sql_run';
  return 'prepared_only';
}

export function getBoundInstallationCode(): string {
  return (process.env['POS_INSTALLATION_CODE'] ?? '').trim();
}

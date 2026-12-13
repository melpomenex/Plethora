export type BillingProviderType = 'appstore' | 'playstore' | 'stripe' | 'mock';

export { MockBillingProvider } from './devPurchaseProvider';

export type SubscriptionStatus =
  | 'free'
  | 'active'
  | 'grace'
  | 'expired'
  | 'refunded'
  | 'cancelled'
  | 'pending';

/** Error thrown when mock billing is activated under the store build profile. */
export const MOCK_BILLING_FORBIDDEN_MESSAGE =
  'MOCK_BILLING_FORBIDDEN: MockBillingProvider cannot be active under the "store" build profile (openspec change implement-native-ios-storekit2-billing §5)';

export interface ProductInfo {
  id: string;
  name: string;
  description: string;
  priceFormatted: string;
  period: 'monthly' | 'annual';
  trialDays?: number;
}

export interface SubscriptionState {
  status: SubscriptionStatus;
  provider: BillingProviderType;
  productId?: string;
  period?: 'monthly' | 'annual';
  renewalDate?: string;
  isTrial?: boolean;
}

export interface BillingProvider {
  type: BillingProviderType;
  getProducts(): Promise<ProductInfo[]>;
  purchase(productId: string): Promise<{ success: boolean; transactionId?: string; error?: string }>;
  getSubscription(): Promise<SubscriptionState>;
  restorePurchases(): Promise<{ restored: boolean; subscription?: SubscriptionState }>;
}

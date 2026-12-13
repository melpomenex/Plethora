import { BUILD_PROFILE } from '../buildProfile';
import { MOCK_BILLING_FORBIDDEN_MESSAGE, type BillingProvider, type BillingProviderType, type SubscriptionState, type ProductInfo } from './types';

export class MockBillingProvider implements BillingProvider {
  public readonly type: BillingProviderType = 'mock';

  private subscription: SubscriptionState = {
    status: 'free',
    provider: 'mock',
  };

  constructor() {
    // Mock firewall invariant (tasks §5.1): a production (store profile)
    // build must never be able to activate mock billing.
    if (BUILD_PROFILE === 'store') {
      throw new Error(MOCK_BILLING_FORBIDDEN_MESSAGE);
    }
  }

  async getProducts(): Promise<ProductInfo[]> {
    return [
      {
        id: 'plethora_pro_monthly',
        name: 'Plethora Pro (Monthly)',
        description: 'Full multi-device cloud sync, AI intelligence, and premium audio synthesis',
        priceFormatted: '$9.99 / month',
        period: 'monthly',
        trialDays: 14,
      },
      {
        id: 'plethora_pro_annual',
        name: 'Plethora Pro (Annual)',
        description: 'Save 33% with annual billing',
        priceFormatted: '$79.99 / year',
        period: 'annual',
        trialDays: 14,
      },
    ];
  }

  async purchase(productId: string): Promise<{ success: boolean; transactionId?: string; error?: string }> {
    this.subscription = {
      status: 'active',
      provider: 'mock',
      productId,
      period: productId.includes('annual') ? 'annual' : 'monthly',
      renewalDate: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString(),
    };
    return { success: true, transactionId: `mock_tx_${Date.now()}` };
  }

  async getSubscription(): Promise<SubscriptionState> {
    return this.subscription;
  }

  async restorePurchases(): Promise<{ restored: boolean; subscription?: SubscriptionState }> {
    return { restored: true, subscription: this.subscription };
  }
}

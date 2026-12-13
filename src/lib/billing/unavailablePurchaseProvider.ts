// Store alias. The development provider and its simulated transactions are excluded.
export class MockBillingProvider {
  constructor() {
    throw new Error("Development purchases unavailable");
  }
}

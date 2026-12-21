import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { expect, it } from "vitest";
import { SETTINGS_SECTION_METADATA } from "../components/settings/settingsSections";
import { findSettingsSearchEntry } from "../components/settings/search/settingsSearchCatalog";

it("offers no account settings through metadata or search", () => {
  expect(SETTINGS_SECTION_METADATA.map(({ id }) => id)).not.toContain("account");
  for (const id of ["account.profile", "privacy.deleteAccount", "privacy.exportCloudData", "integrations.publicApi"]) {
    expect(findSettingsSearchEntry(id)).toBeFalsy();
  }
});

it("keeps local startup independent of account, purchase and synchronization services", () => {
  for (const file of ["main.tsx", "stores/index.ts", "components/layout/MainLayout.tsx"]) {
    const source = readFileSync(resolve(__dirname, "..", file), "utf8");
    expect(source).not.toMatch(/(?:account|entitlement|billing|paywall|sync)Store|PaywallModal|LoginModal|VITE_\w*(?:ACCOUNT|SYNC|CLOUD)/i);
  }
});

import policy from "../../policy/distribution.json";
import type { BuildProfile } from "./buildProfile";

export type Distribution = keyof typeof policy.channels;
declare const __PLETHORA_DISTRIBUTION__: Distribution;
export const distribution: Distribution = typeof __PLETHORA_DISTRIBUTION__ === "undefined"
  ? "development" : __PLETHORA_DISTRIBUTION__;

/** Tauri hook targets can be triple-derived rather than the policy's OS names. */
function canonicalTauriOs(os: string | undefined): string | undefined {
  switch (os) {
    case "darwin": return "macos";
    case "androideabi": return "android";
    default: return os;
  }
}

export function resolveDistribution(id: string | undefined, profile: BuildProfile, runtime: string, rawOs?: string): Distribution {
  const os = runtime === "tauri" ? canonicalTauriOs(rawOs) : rawOs;
  const channel = id ?? (profile === "development" ? "development" :
    profile === "sideload" ? (runtime !== "tauri" ? "web" : os === "android" ? "android-sideload" : os) : undefined);
  if (!channel || !Object.hasOwn(policy.channels, channel)) throw new Error("Missing or invalid PLETHORA_DISTRIBUTION");
  const entry = policy.channels[channel as Distribution];
  if (entry.profile !== profile || (entry.os !== "any" &&
    ((entry.os === "web") !== (runtime !== "tauri") || (os && runtime === "tauri" && os !== entry.os)))) {
    throw new Error("Distribution, profile, OS and frontend runtime must agree");
  }
  return channel as Distribution;
}

export function permitsDistribution(capability: string): boolean {
  return (policy.channels[distribution].grants as readonly string[]).includes(capability);
}

export function permitsSurface(id: string): boolean {
  return !Object.hasOwn(policy.surfaces, id) || permitsDistribution(policy.surfaces[id as keyof typeof policy.surfaces]);
}

import { expect, it } from "vitest";
import { permitsDistribution, resolveDistribution } from "../distributionPolicy";
import policy from "../../../policy/distribution.json";

it.each(Object.entries(policy.channels))("binds %s to its declared runtime", (id, entry) => {
  const runtime = entry.os === "web" ? "pwa" : "tauri";
  expect(resolveDistribution(id, entry.profile as "store" | "development" | "sideload", runtime, entry.os)).toBe(id);
});
it.each(["ios-app-store", "android-play"] as const)("rejects overrides for %s", id => {
  expect(() => resolveDistribution(id, "development", "tauri")).toThrow();
  expect(() => resolveDistribution(id, "store", "web")).toThrow();
  expect(() => resolveDistribution(id, "store", "tauri", "linux")).toThrow();
  expect(policy.channels[id].grants).toEqual([]);
});
it("fails closed on missing and inherited grants", () => {
  expect(() => resolveDistribution(undefined, "store", "tauri")).toThrow();
  expect(() => resolveDistribution("constructor", "store", "tauri")).toThrow();
  expect(permitsDistribution("__proto__")).toBe(false);
});

it.each([
  ["macos", "darwin"],
  ["android-sideload", "androideabi"],
] as const)("accepts the Tauri hook alias for %s", (id, alias) => {
  expect(resolveDistribution(id, "sideload", "tauri", alias)).toBe(id);
  expect(resolveDistribution(undefined, "sideload", "tauri", alias)).toBe(id);
  expect(() => resolveDistribution(id, "sideload", "web", alias)).toThrow();
});
it("keeps platform and profile mismatch checks after alias normalization", () => {
  expect(() => resolveDistribution("macos", "sideload", "tauri", "androideabi")).toThrow(/must agree/);
  expect(() => resolveDistribution("android-sideload", "sideload", "tauri", "darwin")).toThrow(/must agree/);
  expect(() => resolveDistribution("android-play", "sideload", "tauri", "androideabi")).toThrow(/must agree/);
  expect(() => resolveDistribution("macos", "sideload", "tauri", "darwin-other")).toThrow(/must agree/);
  expect(resolveDistribution("ios-app-store", "store", "tauri", "ios")).toBe("ios-app-store");
});

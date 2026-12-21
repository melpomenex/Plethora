import { afterEach, describe, expect, it } from "vitest";
import { useSettingsStore } from "../../stores/settingsStore";
import {
  canUseContextDecisionRoute, contextDecisionRouteKey, getQueueContextGrant,
  isOnDeviceDecisionRoute, queueDecisionConfig, setQueueContextGrant,
} from "./queueDecisionContext";

const local = { provider: "system-one" as const, allowRemote: false };
const initial = useSettingsStore.getState().settings.daqe;

afterEach(() => setQueueContextGrant(null));

describe("Smart Queue document context grants", () => {
  it("never treats a hostname that starts with 127 as loopback", () => {
    expect(isOnDeviceDecisionRoute({ ...local, baseUrl: "http://127.0.0.1:8000" })).toBe(true);
    expect(isOnDeviceDecisionRoute({ ...local, baseUrl: "http://[::1]:8000" })).toBe(true);
    expect(isOnDeviceDecisionRoute({ ...local, baseUrl: "http://localhost:8000" })).toBe(true);
    expect(isOnDeviceDecisionRoute({ ...local, baseUrl: "https://127.example.com" })).toBe(false);
    expect(isOnDeviceDecisionRoute({ ...local, baseUrl: "http://192.168.1.3:8000" })).toBe(false);
  });

  it("requires explicit remote opt-in, HTTPS, and no strict-local-only policy", () => {
    const endpoint = { ...local, baseUrl: "https://reader.example.com" };
    expect(canUseContextDecisionRoute(endpoint, false)).toBe(false);
    const optedIn = { ...endpoint, allowRemote: true };
    expect(canUseContextDecisionRoute(optedIn, false)).toBe(true);
    expect(canUseContextDecisionRoute(optedIn, true)).toBe(false);
    expect(canUseContextDecisionRoute({ ...optedIn, baseUrl: "http://reader.example.com" }, false)).toBe(false);
    expect(canUseContextDecisionRoute({ ...optedIn, baseUrl: "https://user:synthetic-fixture@queue.example.invalid" }, false)).toBe(false);
  });

  it("binds a grant to the provider, endpoint and exact model; no model has no route", () => {
    const configured = { ...initial, decisionModelProviderId: "local-decision-engine", decisionEngine: {
      baseUrl: "http://127.0.0.1:8001", model: "vega",
    } };
    const key = contextDecisionRouteKey(configured);
    expect(getQueueContextGrant()).toBeNull();
    expect(key).not.toBeNull();
    setQueueContextGrant(key);
    expect(getQueueContextGrant()?.key).toBe(key);
    expect(contextDecisionRouteKey({ ...configured, sessionGoal: "study heap allocation" })).toBe(key);
    expect(contextDecisionRouteKey({ ...configured, decisionModelProviderId: "laya" })).not.toBe(key);
    expect(contextDecisionRouteKey({ ...configured, decisionEngine: { ...configured.decisionEngine, model: "typed-decisions" } })).not.toBe(key);
    expect(contextDecisionRouteKey({ ...configured, decisionEngine: { ...configured.decisionEngine, baseUrl: "http://127.0.0.1:8002" } })).not.toBe(key);
    expect(contextDecisionRouteKey({ ...configured, decisionModelProviderId: null })).toBeNull();
    expect(contextDecisionRouteKey({ ...configured, decisionModelProviderId: "spine" })).toBeNull();
  });

  it("does not apply a custom local URL or model to another provider", () => {
    const configured = { ...initial, decisionModelProviderId: "openrouter-decisions", decisionEngine: {
      baseUrl: "http://127.0.0.1:8001", model: "vega",
    } };
    expect(queueDecisionConfig(configured)).toMatchObject({ provider: "openrouter-decisions", baseUrl: undefined, model: undefined });
    expect(queueDecisionConfig({ ...configured, decisionModelProviderId: "laya" })?.model).toBe("typed-decisions");
  });
  it("pins managed Vega to its own loopback endpoint and never reuses the custom destination", () => {
    const daqe = { ...initial, decisionModelProviderId: "laya-vega", allowRemoteDecisionModel: true,
      decisionEngine: { baseUrl: "https://unrelated.example", model: "different-model" } };
    expect(queueDecisionConfig(daqe)).toEqual({
      provider: "system-one", baseUrl: "http://127.0.0.1:8001", model: "vega", allowRemote: false,
    });
    expect(contextDecisionRouteKey(daqe)).not.toContain("unrelated.example");
  });

  it("keeps Qwen pinned to its managed local endpoint, separate from Vega consent", () => {
    const configured = { ...initial, decisionModelProviderId: "qwen-rerank", allowRemoteDecisionModel: true,
      decisionEngine: { baseUrl: "https://unrelated.example", model: "different-model" } };
    expect(queueDecisionConfig(configured)).toEqual({
      provider: "system-one", baseUrl: "http://127.0.0.1:8002", model: "qwen", allowRemote: false,
    });
    expect(contextDecisionRouteKey(configured)).not.toBe(
      contextDecisionRouteKey({ ...configured, decisionModelProviderId: "laya-vega" }),
    );
  });
});

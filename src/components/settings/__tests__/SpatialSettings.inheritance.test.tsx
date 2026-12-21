import { render, screen, fireEvent } from "@testing-library/react";
import { beforeEach, expect, it, vi } from "vitest";
import { SpatialSettings } from "../SpatialSettings";
import { diagramModelRoles, roleId, spatialLabels, withoutRetiredDiagramPreset } from "../../../lib/visuals/three/preferences";

const state = vi.hoisted(() => ({
  update: vi.fn(), spatial: {} as Record<string, unknown>,
  defaultProviderId: "plan",
  providers: [
    { id: "router", name: "OpenRouter", model: "example/chat", apiKey: "fixture", enabled: true, provider: "openrouter" },
    { id: "plan", name: "ChatGPT", model: "luna", apiKey: "", enabled: true, provider: "chatgpt-plan" },
  ],
}));
vi.mock("../../../stores/settingsStore", () => ({
  useSettingsStore: () => ({ settings: { ai: { spatial: state.spatial } }, updateSettings: state.update }),
}));
vi.mock("../../../stores/llmProvidersStore", () => ({
  useLLMProvidersStore: Object.assign((select: (s: typeof state) => unknown) => select(state), { getState: () => state }),
}));
vi.mock("../../../lib/i18n", () => ({ useI18n: () => ({ t: (key: string, fallback?: string) => fallback ?? key }) }));
vi.mock("../search/SettingsSearchNavigation", () => ({ SettingsSearchTarget: ({ children }: { children: React.ReactNode }) => children }));
beforeEach(() => {
  state.update.mockReset();
  state.defaultProviderId = "plan";
  state.spatial = {};
});

it("shows the selected provider and model in all five roles and follows a provider switch", () => {
  const view = render(<SpatialSettings onChange={() => {}} />);
  for (const role of diagramModelRoles) {
    const select = screen.getByRole("combobox", { name: spatialLabels[role] }) as HTMLSelectElement;
    expect(select.selectedOptions[0].textContent).toContain("Use default: ChatGPT · luna");
  }
  expect(screen.queryByRole("button", { name: /OpenRouter Free/i })).not.toBeInTheDocument();
  state.defaultProviderId = "router";
  view.rerender(<SpatialSettings onChange={() => {}} />);
  for (const role of diagramModelRoles) {
    const select = screen.getByRole("combobox", { name: spatialLabels[role] }) as HTMLSelectElement;
    expect(select.selectedOptions[0].textContent).toContain("Use default: OpenRouter · example/chat");
  }
});

it("keeps individual overrides and removes them when Use default is selected", () => {
  state.spatial = { repair: roleId("router", "example/chat"), localOnly: true };
  render(<SpatialSettings onChange={() => {}} />);
  const select = screen.getByRole("combobox", { name: spatialLabels.repair });
  expect(select).toHaveValue(roleId("router", "example/chat"));
  fireEvent.change(select, { target: { value: "inherit" } });
  expect(state.update.mock.calls[0][0].ai.spatial).toEqual({ localOnly: true });
});

it("migrates the exact retired preset without touching review mode, limits, or different overrides", () => {
  const free = roleId("router", "openrouter/free");
  const prior = { planner: free, generator: free, critic: free, repair: free, escalation: free,
    reviewMode: "strict", hostedReview: true, localOnly: false, tokens: 4096 };
  expect(withoutRetiredDiagramPreset(prior)).toEqual({
    reviewMode: "strict", hostedReview: true, localOnly: false, tokens: 4096,
  });
  const custom = { ...prior, critic: roleId("plan", "luna") };
  expect(withoutRetiredDiagramPreset(custom)).toBe(custom);
});

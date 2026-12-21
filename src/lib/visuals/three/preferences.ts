export const spatialDefaults = {
  reviewMode: "deterministic",
  hostedReview: false,
  reviewTokens: 6000,
  planner: "",
  compete: false,
  enabled: true,
  generator: "",
  critic: "",
  repair: "",
  escalation: "",
  quality: "balanced",
  calls: 7,
  tokens: 1200,
  seconds: 90,
  localOnly: true,
  diagnostics: false,
};
export type SpatialPreferences = typeof spatialDefaults;
export const spatialLabels: Record<keyof SpatialPreferences, string> = {
  reviewMode: "Scientific diagram review",
  hostedReview: "Allow hosted visual review",
  reviewTokens: "Total extra visual output tokens",
  planner: "3D planning model",
  compete: "Compare a second 3D construction",
  enabled: "Automatic 3D explanations",
  generator: "3D scene generator",
  critic: "Diagram vision reviewer",
  repair: "3D repair model",
  escalation: "3D fallback generator",
  quality: "3D refinement quality",
  calls: "Maximum extra model calls",
  tokens: "Output tokens per extra call",
  seconds: "3D time limit in seconds",
  localOnly: "Local 3D refinement only",
  diagnostics: "Show 3D review status",
};
export const roleId = (id: string, model: string) => JSON.stringify([id, model]);

type PlanSelection = {
  providers: Array<{
    id: string;
    provider: string;
    enabled: boolean;
    model: string;
    diagramReviewModel?: string;
  }>;
  diagramSubscription?: string;
  diagramSubscriptionModel?: string;
};

// Keep inherited roles out of saved preferences. Turning off the plan, switching
// chats or changing the model must not leave a general hosted review permission.
export function chatGptVisualTarget(state: PlanSelection, model?: string) {
  if (
    state.diagramSubscription !== "chatgpt-plan" ||
    !model ||
    model !== state.diagramSubscriptionModel
  )
    return;
  const row = state.providers.find(
    (p) =>
      p.enabled &&
      p.provider === "chatgpt-plan" &&
      p.model === model &&
      p.diagramReviewModel === model
  );
  return row && roleId(row.id, model);
}

export function visualPreferences(
  saved?: Partial<SpatialPreferences>,
  target?: string,
  enablePlanReview = !!target
): SpatialPreferences {
  if (!target) return { ...spatialDefaults, ...saved };
  return {
    ...spatialDefaults,
    planner: target,
    generator: target,
    escalation: target,
    critic: target,
    repair: target,
    ...(enablePlanReview ? { reviewMode: "automatic", hostedReview: true, localOnly: false } : {}),
    ...saved,
  };
}

// Older combined assignments copied every default into Settings. Only migrate
// the exact old preset on an explicit new combined save.
export function wasChatGptPreset(saved: Partial<SpatialPreferences> | undefined, prior: string) {
  const old = {
    ...spatialDefaults,
    planner: prior,
    generator: prior,
    repair: prior,
    escalation: prior,
    localOnly: false,
  };
  return (
    !!saved &&
    Object.entries(old).every(
      ([key, value]) =>
        (saved[key as keyof SpatialPreferences] ??
          spatialDefaults[key as keyof SpatialPreferences]) === value
    )
  );
}


export const diagramModelRoles = ["planner", "generator", "critic", "repair", "escalation"] as const;
/** Clear the old all-five Free preset without clearing individually selected models or privacy settings. */
export function withoutRetiredDiagramPreset(saved?: Partial<SpatialPreferences>) {
  const prior = saved?.planner;
  if (!prior || saved.hostedReview !== true || saved.localOnly !== false ||
      !["automatic", "strict"].includes(saved.reviewMode ?? "") ||
      !diagramModelRoles.every(role => saved[role] === prior)) return saved;
  try {
    const id = JSON.parse(prior);
    if (!Array.isArray(id) || id.length !== 2 || id[1] !== "openrouter/free") return saved;
  } catch { return saved; }
  const next = { ...saved };
  for (const role of diagramModelRoles) delete next[role];
  return next;
}

export function selectedDiagramModel(
  rows: Array<{ id: string; provider: string; model: string; enabled: boolean; baseUrl?: string }>,
  turn: { provider: string; model?: string; baseUrl?: string },
  preferredId?: string
) {
  const matches = rows.filter(row => row.enabled && row.provider === turn.provider &&
    row.model === turn.model && row.baseUrl === turn.baseUrl && !!row.model);
  const row = matches.find(row => row.id === preferredId) ?? matches[0];
  return row && roleId(row.id, row.model);
}

/** A provider explicitly turned off cannot keep a manual role pinned to it. */
export function activeDiagramOverrides(
  saved: Partial<SpatialPreferences> | undefined,
  rows: Array<{ id: string; enabled: boolean }>,
  inherited: string | undefined,
) {
  if (!saved || !inherited) return saved;
  let next: Partial<SpatialPreferences> | undefined;
  for (const role of diagramModelRoles) {
    const override = saved[role];
    if (!override || override === "current") continue;
    try {
      const [id] = JSON.parse(override);
      if (!rows.some(row => row.id === id && !row.enabled)) continue;
      next ??= { ...saved };
      delete next[role];
    } catch { /* An invalid role is handled by ordinary validation. */ }
  }
  return next ?? saved;
}

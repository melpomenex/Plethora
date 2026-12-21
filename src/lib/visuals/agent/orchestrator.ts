import {fnv1aHash} from "../../ai/providers/types";
import {attachMeasurements,blocked} from "../science/svg";
import type { VisualThemeMode } from "../designTokens";
import { compileInteractiveFallbackSvg } from "../interactive/compiler";
import { compileSceneGraph } from "../scene/compiler";
import { validateSvgGeometry } from "../svg/geometry";
import { sanitizeSvg } from "../svg/sanitizer";
import { validateScientificConsistency } from "../svg/scientificValidator";
import {
  DEFAULT_VISUAL_BUDGET,
  VISUAL_ARTIFACT_SCHEMA_VERSION,
  type ModelVisualCapabilities,
  type SceneGraphSpec,
  type SceneObject,
  type ValidationReport,
  type VisualArtifactPayload,
  type VisualArtifactV2,
  type VisualBudget,
  type VisualDimensions,
  type VisualProvenance,
} from "../types";
import {
  applyLocalVisualRepairs,
  runBoundedVisualRevision,
  type BoundedVisualRevisionOptions,
} from "./repair";

export interface BuildVisualArtifactInput {
  id?: string;
  conversationId?: string;
  messageId?: string;
  title?: string;
  description?: string;
  payload: VisualArtifactPayload;
  provenance?: VisualProvenance;
  theme?: VisualThemeMode;
  proseContext?: string;
  model?: { provider: string; modelId: string };
  autoRepair?: boolean;
}

export interface BuildVisualArtifactInternalResult {
  artifact: VisualArtifactV2;
  repairedLocally: boolean;
  repairActions: string[];
}

const MAX_SUBFIGURE_DEPTH = 3;

function compileSpecializedSvg(
  specialized: Extract<VisualArtifactPayload, { kind: "specialized" }>["specialized"],
  theme?: VisualThemeMode
): string {
  return compileSceneGraph(
    {
      version: 2,
      canvas: { width: 560, height: 360, padding: 24, theme: theme ?? "light" },
      objects: [
        {
          id: "specialized-embed",
          type: "specialized",
          x: 24,
          y: 24,
          width: 512,
          height: 312,
          specialized,
        },
      ],
    },
    { theme }
  ).svg;
}

function compileAnnotatedFigureSvg(
  fig: Extract<VisualArtifactPayload, { kind: "annotated-figure" }>["annotatedFigure"]
): string {
  const w = Math.max(100, fig.width || 600);
  const h = Math.max(100, fig.height || 400);
  const callouts = (fig.callouts ?? [])
    .map(
      (c, idx) =>
        `<circle cx="${c.x}" cy="${c.y}" r="10" fill="#2563eb" /><text x="${c.x}" y="${c.y + 4}" text-anchor="middle" fill="#ffffff" font-size="11">${idx + 1}</text>`
    )
    .join("");
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}"><rect x="0" y="0" width="${w}" height="${h}" fill="#f8fafc" />${callouts}</svg>`;
}

/**
 * Tier 4 recursive subfigure composition guard: validates and normalizes nested
 * `subfigure` scene specs up to MAX_SUBFIGURE_DEPTH before parent compilation.
 */
function composeSubfiguresRecursively(
  scene: SceneGraphSpec,
  theme: VisualThemeMode | undefined,
  depth = 0
): SceneGraphSpec {
  if (depth >= MAX_SUBFIGURE_DEPTH || !Array.isArray(scene.objects)) {
    return scene;
  }

  const processObject = (obj: SceneObject): SceneObject => {
    let next = obj;
    if (obj.type === "subfigure" && obj.subfigure) {
      const nestedSpec = composeSubfiguresRecursively(obj.subfigure, theme, depth + 1);
      const compiled = compileSceneGraph(nestedSpec, { theme });
      const repaired = applyLocalVisualRepairs(compiled.svg);
      const sanitized = sanitizeSvg(repaired.svg);
      next = {
        ...next,
        subfigure: nestedSpec,
        // Keep subfigure spec intact; if parent compiler falls back, svgFragment is ready
        ...(sanitized.valid && !next.svgFragment ? { svgFragment: sanitized.sanitizedSvg } : {}),
      };
    }
    if (Array.isArray(obj.children) && obj.children.length > 0) {
      next = {
        ...next,
        children: obj.children.map(processObject),
      };
    }
    return next;
  };

  return {
    ...scene,
    objects: scene.objects.map(processObject),
  };
}

function buildVisualArtifactInternal(
  input: BuildVisualArtifactInput
): BuildVisualArtifactInternalResult {
  const { payload, theme, proseContext } = input;
  const autoRepair = input.autoRepair !== false;

  let rawSvg = "";
  let defaultTitle = "Visual Diagram";
  let defaultDescription: string | undefined;

  switch (payload.kind) {
    case "svg":
      rawSvg = payload.svg;
      defaultTitle = "SVG Diagram";
      break;
    case "scene": {
      const compiled = compileSceneGraph(payload.scene, { theme });
      rawSvg = compiled.svg;
      defaultTitle = payload.scene.title ?? "Scene Diagram";
      defaultDescription = payload.scene.description;
      break;
    }
    case "interactive": {
      const compiled = compileInteractiveFallbackSvg(
        payload.interactive,
        undefined,
        0,
        theme ?? "light"
      );
      rawSvg = compiled.svg;
      defaultTitle = payload.interactive.title;
      defaultDescription = payload.interactive.description;
      break;
    }
    case "specialized": {
      rawSvg = compileSpecializedSvg(payload.specialized, theme);
      defaultTitle = `Diagram (${payload.specialized.kind})`;
      break;
    }
    case "annotated-figure": {
      rawSvg = compileAnnotatedFigureSvg(payload.annotatedFigure);
      defaultTitle = "Annotated Figure";
      defaultDescription = payload.annotatedFigure.summary;
      break;
    }
  }

  let workingSvg = rawSvg;
  const repairActions: string[] = [];

  if (autoRepair) {
    const firstRepair = applyLocalVisualRepairs(workingSvg);
    if (firstRepair.repaired) {
      workingSvg = firstRepair.svg;
      repairActions.push(...firstRepair.actions);
    }
  }

  let sanitized = sanitizeSvg(workingSvg);
  let validation: ValidationReport = sanitized.valid
    ? validateSvgGeometry(sanitized.sanitizedSvg)
    : {
        status: "invalid",
        structuralValid: false,
        visualQualityScore: 0,
        scientificallyChecked: false,
        issues: sanitized.issues,
      };

  if (autoRepair && sanitized.valid && validation.geometrySummary) {
    const secondRepair = applyLocalVisualRepairs(sanitized.sanitizedSvg, validation);
    if (secondRepair.repaired) {
      const reSanitized = sanitizeSvg(secondRepair.svg);
      if (reSanitized.valid) {
        sanitized = reSanitized;
        validation = validateSvgGeometry(sanitized.sanitizedSvg);
        for (const act of secondRepair.actions) {
          if (!repairActions.includes(act)) repairActions.push(act);
        }
      }
    }
  }

  const scientificIssues = validateScientificConsistency(
    {
      kind: payload.kind,
      payload,
      sanitizedSvg: sanitized.sanitizedSvg,
    },
    proseContext
  );

  if (scientificIssues.length > 0) {
    const allIssues = [...validation.issues, ...scientificIssues];
    const hasError = allIssues.some((i) => i.severity === "error");
    validation = {
      ...validation,
      scientificallyChecked: true,
      issues: allIssues,
      status: hasError
        ? "invalid"
        : validation.status === "valid" && scientificIssues.some((i) => i.severity === "warning")
          ? "revision_required"
          : validation.status,
    };
  } else {
    validation = {
      ...validation,
      scientificallyChecked: true,
    };
  }

  validation=attachMeasurements(validation,sanitized.sanitizedSvg);
  const now = Date.now();
  const dimensions: VisualDimensions = sanitized.dimensions;
  const artifact: VisualArtifactV2 = {
    id: input.id?.trim() || (input.conversationId && input.messageId
      ? `visual-${fnv1aHash(input.conversationId)}-${fnv1aHash(input.messageId)}-${fnv1aHash(JSON.stringify(payload))}`
      : `visual-${globalThis.crypto?.randomUUID?.() ?? now}`),
    schemaVersion: VISUAL_ARTIFACT_SCHEMA_VERSION,
    conversationId: input.conversationId,
    messageId: input.messageId,
    title: input.title ?? defaultTitle,
    description: input.description ?? defaultDescription,
    kind: payload.kind,
    provenance: input.provenance ?? { kind: "general-knowledge" },
    payload,
    sanitizedSvg: sanitized.sanitizedSvg,
    dimensions,
    validation,
    model: input.model,
    revisions: [
      {
        revision: 1,
        timestamp: now,
        summary:
          repairActions.length > 0
            ? `Initial build with local repair (${repairActions.join(", ")})`
            : "Initial build",
        payload,
        sanitizedSvg: sanitized.sanitizedSvg,
        validation,
        model: input.model,
      },
    ],
    createdAt: now,
    updatedAt: now,
  };

  return {
    artifact,
    repairedLocally: repairActions.length > 0,
    repairActions,
  };
}

/**
 * Synchronously compiles, sanitizes, locally repairs (Tier 2), and validates
 * any VisualArtifactPayload into a VisualArtifactV2.
 */
export function buildVisualArtifactFromPayload(
  input: BuildVisualArtifactInput
): VisualArtifactV2;
export function buildVisualArtifactFromPayload(
  payload: VisualArtifactPayload,
  options?: Omit<BuildVisualArtifactInput, "payload">
): VisualArtifactV2;
export function buildVisualArtifactFromPayload(
  inputOrPayload: BuildVisualArtifactInput | VisualArtifactPayload,
  options?: Omit<BuildVisualArtifactInput, "payload">
): VisualArtifactV2 {
  const input: BuildVisualArtifactInput =
    "payload" in inputOrPayload
      ? inputOrPayload
      : { ...(options ?? {}), payload: inputOrPayload };
  return buildVisualArtifactInternal(input).artifact;
}

export interface OrchestrateVisualGenerationInput {
  payload: VisualArtifactPayload;
  capabilities: ModelVisualCapabilities;
  budget?: Partial<VisualBudget>;
  id?: string;
  conversationId?: string;
  messageId?: string;
  title?: string;
  description?: string;
  provenance?: VisualProvenance;
  theme?: VisualThemeMode;
  proseContext?: string;
  allowVisionPreview?: boolean;
  signal?: AbortSignal;
  /**
   * Privacy & cloud disclosure gate (e.g. `enforceAssistantPrivacyAndConsent`
   * or `ensureCloudAiDisclosure`). Must return true before any off-device
   * model revision call is made.
   */
  enforcePrivacy?: () => Promise<boolean>;
  reviseWithModel?: BoundedVisualRevisionOptions["reviseWithModel"];
  priorArtifact?: VisualArtifactV2;
}

export interface OrchestrateVisualGenerationResult {
  artifact: VisualArtifactV2;
  tierUsed: 1 | 2 | 3 | 4;
  repairedLocally: boolean;
  repairActions: string[];
  revisionsUsed: number;
  aborted?: boolean;
  privacyBlocked?: boolean;
  error?: string;
}

/**
 * End-to-end visual agent orchestrator tying together:
 * - Tier 1: Direct compilation / sanitization
 * - Tier 2: Zero-inference local auto-repair
 * - Tier 3: Bounded model-assisted revision (respecting privacy & budget)
 * - Tier 4: Recursive subfigure composition
 */
export async function orchestrateVisualGeneration(
  input: OrchestrateVisualGenerationInput
): Promise<OrchestrateVisualGenerationResult> {
  const budget: VisualBudget = {
    ...DEFAULT_VISUAL_BUDGET,
    ...input.budget,
  };

  if (input.signal?.aborted) {
    const fallbackArtifact = buildVisualArtifactInternal({
        id: input.id,
        payload: input.payload,
        title: input.title,
        description: input.description,
        provenance: input.provenance,
        theme: input.theme,
        proseContext: input.proseContext,
        conversationId: input.conversationId,
        messageId: input.messageId,
        model: {
          provider: input.capabilities.provider,
          modelId: input.capabilities.modelId,
        },
      }).artifact;
    return {
      artifact: fallbackArtifact,
      tierUsed: 1,
      repairedLocally: false,
      repairActions: [],
      revisionsUsed: 0,
      aborted: true,
    };
  }

  let effectivePayload = input.payload;
  let usedSubfigureComposition = false;

  // Tier 4: Recursive subfigure composition when scene contains subfigures
  if (
    effectivePayload.kind === "scene" &&
    input.capabilities.preferredTier >= 4 &&
    effectivePayload.scene.objects.some(
      (o) => o.type === "subfigure" || (o.children && o.children.some((c) => c.type === "subfigure"))
    )
  ) {
    effectivePayload = {
      kind: "scene",
      scene: composeSubfiguresRecursively(effectivePayload.scene, input.theme),
    };
    usedSubfigureComposition = true;
  }

  // Tier 1 + Tier 2: Direct build + local auto-repair
  const built = buildVisualArtifactInternal({
    id: input.id,
    conversationId: input.conversationId,
    messageId: input.messageId,
    title: input.title,
    description: input.description,
    payload: effectivePayload,
    provenance: input.provenance,
    theme: input.theme,
    proseContext: input.proseContext,
    model: {
      provider: input.capabilities.provider,
      modelId: input.capabilities.modelId,
    },
    autoRepair: true,
  });

  let artifact = built.artifact;
  let tierUsed: 1 | 2 | 3 | 4 = usedSubfigureComposition
    ? 4
    : built.repairedLocally
      ? 2
      : 1;

  // Tier 3: Bounded model-assisted revision if needed and permitted
  if (
    artifact.kind === "svg" &&
    artifact.validation.status !== "valid" &&
    input.capabilities.preferredTier >= 2 &&
    budget.maxRevisions > 0 &&
    input.reviseWithModel
  ) {
    const seedSvg =
      artifact.sanitizedSvg ||
      (effectivePayload.kind === "svg" ? effectivePayload.svg : "");

    const revisionResult = await runBoundedVisualRevision({
      svg: seedSvg,
      report: artifact.validation,
      capabilities: input.capabilities,
      budget,
      allowVisionPreview: input.allowVisionPreview,
      proseContext: input.proseContext,
      signal: input.signal,
      enforcePrivacy: input.enforcePrivacy,
      reviseWithModel: input.reviseWithModel,
    });

    if (revisionResult.privacyBlocked || revisionResult.aborted) {
      return {
        artifact,
        tierUsed,
        repairedLocally: built.repairedLocally,
        repairActions: built.repairActions,
        revisionsUsed: revisionResult.revisionsUsed,
        aborted: revisionResult.aborted,
        privacyBlocked: revisionResult.privacyBlocked,
        error: revisionResult.error,
      };
    }

    if (revisionResult.improved) {
      input.signal?.throwIfAborted();
      const now = Date.now();
      const updatedPayload: VisualArtifactPayload = {kind:"svg",svg:revisionResult.svg};
      const checked = buildVisualArtifactFromPayload(updatedPayload,{proseContext:input.proseContext});
      if(blocked(checked.validation))return {artifact,tierUsed,repairedLocally:built.repairedLocally,repairActions:built.repairActions,revisionsUsed:revisionResult.revisionsUsed,error:"Revision failed validation"};
      artifact = {
        ...artifact,
        kind:"svg",
        payload: updatedPayload,
        sanitizedSvg: checked.sanitizedSvg,
        dimensions: checked.dimensions,
        validation: checked.validation,
        revisions: [
          ...artifact.revisions.filter(r=>!blocked(r.validation)),
          {
            revision: artifact.revisions.length + 1,
            timestamp: now,
            summary: `Model-assisted revision (${revisionResult.revisionsUsed} attempt${revisionResult.revisionsUsed === 1 ? "" : "s"})`,
            payload: updatedPayload,
            sanitizedSvg: checked.sanitizedSvg,
            validation: checked.validation,
            model: {
              provider: input.capabilities.provider,
              modelId: input.capabilities.modelId,
            },
          },
        ],
        updatedAt: now,
      };
      tierUsed = usedSubfigureComposition ? 4 : 3;
    }

    return {
      artifact,
      tierUsed,
      repairedLocally: built.repairedLocally,
      repairActions: built.repairActions,
      revisionsUsed: revisionResult.revisionsUsed,
      error: revisionResult.error,
    };
  }

  return {
    artifact,
    tierUsed,
    repairedLocally: built.repairedLocally,
    repairActions: built.repairActions,
    revisionsUsed: 0,
  };
}

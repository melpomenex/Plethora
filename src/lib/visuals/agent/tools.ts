import {attachMeasurements,blocked} from "../science/svg";
import type { VisualThemeMode } from "../designTokens";
import { compileInteractiveFallbackSvg } from "../interactive/compiler";
import { applyScenePatch, compileSceneGraph, type ScenePatch } from "../scene/compiler";
import { validateSvgGeometry } from "../svg/geometry";
import { renderSvgToPng } from "../svg/runtime";
import { sanitizeSvg } from "../svg/sanitizer";
import { validateScientificConsistency } from "../svg/scientificValidator";
import {
  VISUAL_ARTIFACT_SCHEMA_VERSION,
  type InteractiveVisualSpec,
  type ModelVisualCapabilities,
  type SceneGraphSpec,
  type ValidationIssue,
  type ValidationReport,
  type VisualArtifactKind,
  type VisualArtifactPayload,
  type VisualArtifactV2,
  type VisualDimensions,
  type VisualProvenance,
} from "../types";
import type { LessonVisual } from "../../ai/schemas/lessonVisual";
import { applyLocalVisualRepairs } from "./repair";

export const VISUAL_TOOL_NAMES = [
  "get_visual_capabilities",
  "get_diagram_schema",
  "create_diagram",
  "write_svg",
  "edit_svg",
  "create_scene",
  "patch_scene",
  "render_diagram",
  "inspect_diagram",
  "validate_diagram",
  "publish_diagram",
] as const;

export type VisualToolName = (typeof VISUAL_TOOL_NAMES)[number];

export interface VisualToolCall {
  id?: string;
  name: VisualToolName;
  args: Record<string, unknown>;
}

export interface VisualToolContext {
  capabilities: ModelVisualCapabilities;
  artifacts: Map<string, VisualArtifactV2>;
  theme?: VisualThemeMode;
  proseContext?: string;
  allowVisionPreview?: boolean;
  signal?: AbortSignal;
  renderTimeoutMs?: number;
  onArtifactUpdated?: (artifact: VisualArtifactV2) => void;
  onArtifactPublished?: (artifact: VisualArtifactV2) => void;
}

export interface VisualToolResult {
  id?: string;
  ok: boolean;
  tool: VisualToolName;
  artifactId?: string;
  data?: Record<string, unknown>;
  error?: string;
}

export interface SvgEditOperation {
  op: "replace" | "insert_before_close" | "remove" | "set_attr";
  target?: string;
  value?: string;
  attr?: string;
  elementId?: string;
}

function nextArtifactId(artifacts: Map<string, VisualArtifactV2>): string {
  let idx = artifacts.size + 1;
  while (artifacts.has(`visual-${idx}`)) idx++;
  return `visual-${idx}`;
}

function summarizeIssues(issues: ValidationIssue[], limit = 10) {
  return issues.slice(0, limit).map((i) => ({
    code: i.code,
    severity: i.severity,
    category: i.category,
    objects: i.objects,
    suggestion: i.suggestion,
  }));
}

function compileSpecializedToSvg(
  specialized: LessonVisual,
  theme?: VisualThemeMode
): string {
  const compiled = compileSceneGraph(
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
  );
  return compiled.svg;
}

function compileAndValidate(
  payload: VisualArtifactPayload,
  options: {
    theme?: VisualThemeMode;
    proseContext?: string;
    autoRepair?: boolean;
  }
): {
  sanitizedSvg: string;
  dimensions: VisualDimensions;
  validation: ValidationReport;
  repairActions: string[];
  objectBounds?: Record<string, unknown>;
} {
  let rawSvg = "";
  let objectBounds: Record<string, unknown> | undefined;

  switch (payload.kind) {
    case "svg":
      rawSvg = payload.svg;
      break;
    case "scene": {
      const compiled = compileSceneGraph(payload.scene, { theme: options.theme });
      rawSvg = compiled.svg;
      objectBounds = compiled.objectBounds;
      break;
    }
    case "interactive": {
      const compiled = compileInteractiveFallbackSvg(
        payload.interactive,
        undefined,
        0,
        options.theme ?? "light"
      );
      rawSvg = compiled.svg;
      break;
    }
    case "specialized": {
      rawSvg = compileSpecializedToSvg(payload.specialized, options.theme);
      break;
    }
    case "annotated-figure": {
      const fig = payload.annotatedFigure;
      const w = Math.max(100, fig.width || 600);
      const h = Math.max(100, fig.height || 400);
      const callouts = (fig.callouts ?? [])
        .map(
          (c, idx) =>
            `<circle cx="${c.x}" cy="${c.y}" r="10" fill="#2563eb" /><text x="${c.x}" y="${c.y + 4}" text-anchor="middle" fill="#ffffff" font-size="11">${idx + 1}</text>`
        )
        .join("");
      rawSvg = `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}"><rect x="0" y="0" width="${w}" height="${h}" fill="#f8fafc" />${callouts}</svg>`;
      break;
    }
  }

  let repairActions: string[] = [];
  let workingSvg = rawSvg;

  if (options.autoRepair !== false) {
    const initialRepair = applyLocalVisualRepairs(workingSvg);
    if (initialRepair.repaired) {
      workingSvg = initialRepair.svg;
      repairActions.push(...initialRepair.actions);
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

  // Second pass of local repair if geometry validation detected out-of-bounds viewBox
  if (options.autoRepair !== false && sanitized.valid && validation.geometrySummary) {
    const postRepair = applyLocalVisualRepairs(sanitized.sanitizedSvg, validation);
    if (postRepair.repaired) {
      const reSanitized = sanitizeSvg(postRepair.svg);
      if (reSanitized.valid) {
        sanitized = reSanitized;
        validation = validateSvgGeometry(sanitized.sanitizedSvg);
        repairActions = Array.from(new Set([...repairActions, ...postRepair.actions]));
      }
    }
  }

  const scientificIssues = validateScientificConsistency(
    {
      kind: payload.kind,
      payload,
      sanitizedSvg: sanitized.sanitizedSvg,
    },
    options.proseContext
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
  return {
    sanitizedSvg: sanitized.sanitizedSvg,
    dimensions: sanitized.dimensions,
    validation,
    repairActions,
    objectBounds,
  };
}

function upsertArtifact(
  context: VisualToolContext,
  params: {
    id?: string;
    title: string;
    description?: string;
    kind: VisualArtifactKind;
    payload: VisualArtifactPayload;
    sanitizedSvg: string;
    dimensions: VisualDimensions;
    validation: ValidationReport;
    provenance?: VisualProvenance;
    summary: string;
  }
): VisualArtifactV2 {
  const now = Date.now();
  const id = params.id?.trim() || nextArtifactId(context.artifacts);
  const existing = context.artifacts.get(id);
  const revNum = existing ? existing.revisions.length + 1 : 1;

  const revisionEntry = {
    revision: revNum,
    timestamp: now,
    summary: params.summary,
    payload: params.payload,
    sanitizedSvg: params.sanitizedSvg,
    validation: params.validation,
    model: {
      provider: context.capabilities.provider,
      modelId: context.capabilities.modelId,
    },
  };

  const artifact: VisualArtifactV2 = {
    id,
    schemaVersion: VISUAL_ARTIFACT_SCHEMA_VERSION,
    title: params.title,
    description: params.description,
    kind: params.kind,
    provenance: params.provenance ?? existing?.provenance ?? { kind: "general-knowledge" },
    payload: params.payload,
    sanitizedSvg: params.sanitizedSvg,
    dimensions: params.dimensions,
    validation: params.validation,
    model: {
      provider: context.capabilities.provider,
      modelId: context.capabilities.modelId,
    },
    revisions: existing ? [...existing.revisions.filter(r=>!blocked(r.validation)), revisionEntry] : [revisionEntry],
    createdAt: existing?.createdAt ?? now,
    updatedAt: now,
  };

  context.artifacts.set(id, artifact);
  if(!context.signal?.aborted&&!blocked(artifact.validation))context.onArtifactUpdated?.(artifact);
  return artifact;
}

function applySvgEdits(svg: string, args: Record<string, unknown>): string {
  let current = svg;

  if (typeof args.search === "string" && typeof args.replace === "string") {
    current = current.replace(args.search, args.replace);
  }

  const ops = Array.isArray(args.operations) ? (args.operations as SvgEditOperation[]) : [];
  for (const op of ops) {
    if (!op || typeof op !== "object") continue;
    if (op.op === "replace" && typeof op.target === "string" && typeof op.value === "string") {
      current = current.replace(op.target, op.value);
    } else if (op.op === "remove" && typeof op.target === "string") {
      current = current.replace(op.target, "");
    } else if (op.op === "insert_before_close" && typeof op.value === "string") {
      current = current.replace(/<\/svg>\s*$/i, `${op.value}</svg>`);
    } else if (
      op.op === "set_attr" &&
      typeof op.elementId === "string" &&
      typeof op.attr === "string" &&
      typeof op.value === "string"
    ) {
      const escapedId = op.elementId.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
      const elRe = new RegExp(`(<[a-zA-Z]+\\b[^>]*\\bid\\s*=\\s*["']${escapedId}["'][^>]*)(>)`, "i");
      current = current.replace(elRe, (_m, prefix: string, close: string) => {
        const attrRe = new RegExp(`\\b${op.attr}\\s*=\\s*["'][^"']*["']`, "i");
        if (attrRe.test(prefix)) {
          return `${prefix.replace(attrRe, `${op.attr}="${op.value}"`)}${close}`;
        }
        return `${prefix} ${op.attr}="${op.value}"${close}`;
      });
    }
  }

  return current;
}

const SCHEMAS_BY_KIND: Record<string, Record<string, unknown>> = {
  svg: {
    kind: "svg",
    description: "Direct sanitized SVG string (<svg xmlns=... viewBox=...>...</svg>, max 256 KB).",
    fields: ["svg"],
  },
  scene: {
    kind: "scene",
    description: "Declarative node/connector/constraint graph compiled into SVG.",
    fields: ["title?", "direction? ('LR'|'TB'|'RL'|'BT')", "objects[]", "connections[]?", "constraints[]?"],
  },
  interactive: {
    kind: "interactive",
    description: "Interactive parameter-driven plot, physics sandbox, distribution, or step walkthrough.",
    fields: ["kind ('function-plot'|'physics-sandbox'|'distribution'|'step-walkthrough')", "title", "parameters[]?", "domain?", "range?", "series[]?", "steps[]?"],
  },
  specialized: {
    kind: "specialized",
    description: "Compact LessonVisual for sequence, graph, incline, molecule, or quadratic.",
    fields: ["kind", "...kindFields"],
  },
  patch: {
    op: "patch",
    description: "Incremental update to an existing scene artifact.",
    fields: ["targetId", "add_objects?", "update_objects?", "remove_objects?", "add_connections?", "remove_connections?", "apply_constraints?"],
  },
};

/**
 * Consolidated, batched visual tool executor returning concise, structured
 * JSON responses optimized for inexpensive text-only models.
 */
export async function executeVisualTool(
  call: VisualToolCall,
  context: VisualToolContext
): Promise<VisualToolResult> {
  const { id, name, args } = call;

  try {
    switch (name) {
      case "get_visual_capabilities": {
        return {
          id,
          ok: true,
          tool: name,
          data: { capabilities: context.capabilities },
        };
      }

      case "get_diagram_schema": {
        const kind = typeof args.kind === "string" ? args.kind : undefined;
        if (kind && SCHEMAS_BY_KIND[kind]) {
          return {
            id,
            ok: true,
            tool: name,
            data: { schema: SCHEMAS_BY_KIND[kind] },
          };
        }
        return {
          id,
          ok: true,
          tool: name,
          data: { schemas: SCHEMAS_BY_KIND },
        };
      }

      case "create_diagram": {
        let payload = args.payload as VisualArtifactPayload | undefined;
        if (!payload) {
          if (typeof args.svg === "string") {
            payload = { kind: "svg", svg: args.svg };
          } else if (args.scene && typeof args.scene === "object") {
            payload = { kind: "scene", scene: args.scene as SceneGraphSpec };
          } else if (args.interactive && typeof args.interactive === "object") {
            payload = { kind: "interactive", interactive: args.interactive as InteractiveVisualSpec };
          } else if (args.specialized && typeof args.specialized === "object") {
            payload = { kind: "specialized", specialized: args.specialized as LessonVisual };
          }
        }

        if (!payload) {
          return {
            id,
            ok: false,
            tool: name,
            error: "Missing diagram payload (provide payload, svg, scene, interactive, or specialized).",
          };
        }

        const compiled = compileAndValidate(payload, {
          theme: context.theme,
          proseContext: context.proseContext,
          autoRepair: true,
        });

        const artifact = upsertArtifact(context, {
          id: typeof args.id === "string" ? args.id : undefined,
          title: typeof args.title === "string" ? args.title : "Diagram",
          description: typeof args.description === "string" ? args.description : undefined,
          kind: payload.kind,
          payload,
          sanitizedSvg: compiled.sanitizedSvg,
          dimensions: compiled.dimensions,
          validation: compiled.validation,
          provenance: args.provenance as VisualProvenance | undefined,
          summary: "Created diagram",
        });

        return {
          id,
          ok: compiled.validation.structuralValid,
          tool: name,
          artifactId: artifact.id,
          data: {
            artifactId: artifact.id,
            kind: artifact.kind,
            dimensions: artifact.dimensions,
            status: compiled.validation.status,
            visualQualityScore: compiled.validation.visualQualityScore,
            repairActions: compiled.repairActions,
            issues: summarizeIssues(compiled.validation.issues),
          },
        };
      }

      case "write_svg": {
        if (typeof args.svg !== "string" || !args.svg.trim()) {
          return { id, ok: false, tool: name, error: "write_svg requires a non-empty svg string." };
        }
        const payload: VisualArtifactPayload = { kind: "svg", svg: args.svg };
        const compiled = compileAndValidate(payload, {
          theme: context.theme,
          proseContext: context.proseContext,
          autoRepair: args.autoRepair !== false,
        });

        const artifact = upsertArtifact(context, {
          id: typeof args.id === "string" ? args.id : undefined,
          title: typeof args.title === "string" ? args.title : "SVG Diagram",
          description: typeof args.description === "string" ? args.description : undefined,
          kind: "svg",
          payload: { kind: "svg", svg: compiled.sanitizedSvg || args.svg },
          sanitizedSvg: compiled.sanitizedSvg,
          dimensions: compiled.dimensions,
          validation: compiled.validation,
          summary: "Wrote SVG diagram",
        });

        return {
          id,
          ok: compiled.validation.structuralValid,
          tool: name,
          artifactId: artifact.id,
          data: {
            artifactId: artifact.id,
            dimensions: artifact.dimensions,
            status: compiled.validation.status,
            visualQualityScore: compiled.validation.visualQualityScore,
            repairActions: compiled.repairActions,
            issues: summarizeIssues(compiled.validation.issues),
          },
        };
      }

      case "edit_svg": {
        const artifactId = typeof args.id === "string" ? args.id : "";
        const existing = context.artifacts.get(artifactId);
        if (!existing) {
          return { id, ok: false, tool: name, error: `Artifact "${artifactId}" not found.` };
        }
        const editedSvg = applySvgEdits(existing.sanitizedSvg, args);
        const compiled = compileAndValidate(
          { kind: "svg", svg: editedSvg },
          {
            theme: context.theme,
            proseContext: context.proseContext,
            autoRepair: true,
          }
        );

        if (!compiled.validation.structuralValid) {
          return {
            id,
            ok: false,
            tool: name,
            artifactId,
            error: "Edited SVG failed structural validation; prior artifact preserved.",
            data: {
              issues: summarizeIssues(compiled.validation.issues),
            },
          };
        }

        const updated = upsertArtifact(context, {
          id: artifactId,
          title: existing.title,
          description: existing.description,
          kind: "svg",
          payload: { kind: "svg", svg: compiled.sanitizedSvg },
          sanitizedSvg: compiled.sanitizedSvg,
          dimensions: compiled.dimensions,
          validation: compiled.validation,
          summary: "Edited SVG diagram",
        });

        return {
          id,
          ok: true,
          tool: name,
          artifactId: updated.id,
          data: {
            artifactId: updated.id,
            revision: updated.revisions.length,
            dimensions: updated.dimensions,
            status: compiled.validation.status,
            visualQualityScore: compiled.validation.visualQualityScore,
            repairActions: compiled.repairActions,
            issues: summarizeIssues(compiled.validation.issues),
          },
        };
      }

      case "create_scene": {
        const scene = args.scene as SceneGraphSpec | undefined;
        if (!scene || !Array.isArray(scene.objects)) {
          return { id, ok: false, tool: name, error: "create_scene requires a scene with objects[]." };
        }
        const payload: VisualArtifactPayload = { kind: "scene", scene };
        const compiled = compileAndValidate(payload, {
          theme: context.theme,
          proseContext: context.proseContext,
          autoRepair: true,
        });

        const artifact = upsertArtifact(context, {
          id: typeof args.id === "string" ? args.id : undefined,
          title: typeof args.title === "string" ? args.title : scene.title ?? "Scene Diagram",
          description:
            typeof args.description === "string" ? args.description : scene.description,
          kind: "scene",
          payload,
          sanitizedSvg: compiled.sanitizedSvg,
          dimensions: compiled.dimensions,
          validation: compiled.validation,
          summary: "Created scene diagram",
        });

        return {
          id,
          ok: compiled.validation.structuralValid,
          tool: name,
          artifactId: artifact.id,
          data: {
            artifactId: artifact.id,
            dimensions: artifact.dimensions,
            objectBounds: compiled.objectBounds,
            status: compiled.validation.status,
            visualQualityScore: compiled.validation.visualQualityScore,
            issues: summarizeIssues(compiled.validation.issues),
          },
        };
      }

      case "patch_scene": {
        const artifactId = typeof args.id === "string" ? args.id : "";
        const existing = context.artifacts.get(artifactId);
        if (!existing || existing.payload.kind !== "scene") {
          return {
            id,
            ok: false,
            tool: name,
            error: `Scene artifact "${artifactId}" not found.`,
          };
        }
        const patch = (args.patch ?? args) as ScenePatch;
        const patchedScene = applyScenePatch(existing.payload.scene, patch);
        const payload: VisualArtifactPayload = { kind: "scene", scene: patchedScene };
        const compiled = compileAndValidate(payload, {
          theme: context.theme,
          proseContext: context.proseContext,
          autoRepair: true,
        });

        const updated = upsertArtifact(context, {
          id: artifactId,
          title: existing.title,
          description: existing.description,
          kind: "scene",
          payload,
          sanitizedSvg: compiled.sanitizedSvg,
          dimensions: compiled.dimensions,
          validation: compiled.validation,
          summary: "Patched scene diagram",
        });

        return {
          id,
          ok: compiled.validation.structuralValid,
          tool: name,
          artifactId: updated.id,
          data: {
            artifactId: updated.id,
            revision: updated.revisions.length,
            dimensions: updated.dimensions,
            objectBounds: compiled.objectBounds,
            status: compiled.validation.status,
            visualQualityScore: compiled.validation.visualQualityScore,
            issues: summarizeIssues(compiled.validation.issues),
          },
        };
      }

      case "render_diagram": {
        const artifactId = typeof args.id === "string" ? args.id : "";
        const existing = context.artifacts.get(artifactId);
        if (!existing) {
          return { id, ok: false, tool: name, error: `Artifact "${artifactId}" not found.` };
        }
        try {
          const rendered = await renderSvgToPng(existing.sanitizedSvg, {
            width: typeof args.width === "number" ? args.width : undefined,
            height: typeof args.height === "number" ? args.height : undefined,
            transparent: typeof args.transparent === "boolean" ? args.transparent : undefined,
            signal: context.signal,
            timeoutMs: context.renderTimeoutMs,
          });
          const includeImage = Boolean(
            context.capabilities.vision && context.allowVisionPreview
          );
          return {
            id,
            ok: true,
            tool: name,
            artifactId,
            data: {
              rendered: true,
              width: rendered.width,
              height: rendered.height,
              ...(includeImage ? { imageDataUrl: rendered.dataUrl } : {}),
            },
          };
        } catch (err) {
          return {
            id,
            ok: true,
            tool: name,
            artifactId,
            data: {
              rendered: false,
              reason: err instanceof Error ? err.message : String(err),
            },
          };
        }
      }

      case "inspect_diagram": {
        const artifactId = typeof args.id === "string" ? args.id : "";
        const existing = context.artifacts.get(artifactId);
        if (!existing) {
          return { id, ok: false, tool: name, error: `Artifact "${artifactId}" not found.` };
        }
        return {
          id,
          ok: true,
          tool: name,
          artifactId,
          data: {
            artifactId: existing.id,
            kind: existing.kind,
            title: existing.title,
            dimensions: existing.dimensions,
            status: existing.validation.status,
            visualQualityScore: existing.validation.visualQualityScore,
            issues: summarizeIssues(existing.validation.issues),
            geometrySummary: existing.validation.geometrySummary,
          },
        };
      }

      case "validate_diagram": {
        const artifactId = typeof args.id === "string" ? args.id : undefined;
        const rawSvg = typeof args.svg === "string" ? args.svg : undefined;
        const proseContext =
          typeof args.proseContext === "string" ? args.proseContext : context.proseContext;

        if (artifactId) {
          const existing = context.artifacts.get(artifactId);
          if (!existing) {
            return { id, ok: false, tool: name, error: `Artifact "${artifactId}" not found.` };
          }
          const geom = validateSvgGeometry(existing.sanitizedSvg);
          const sci = validateScientificConsistency(existing, proseContext);
          const issues = [...geom.issues, ...sci];
          return {
            id,
            ok: geom.structuralValid,
            tool: name,
            artifactId,
            data: {
              status: geom.status,
              structuralValid: geom.structuralValid,
              visualQualityScore: geom.visualQualityScore,
              issues: summarizeIssues(issues),
              geometrySummary: geom.geometrySummary,
            },
          };
        }

        if (!rawSvg) {
          return {
            id,
            ok: false,
            tool: name,
            error: "validate_diagram requires either id or svg.",
          };
        }

        const sanitized = sanitizeSvg(rawSvg);
        const geom = sanitized.valid
          ? validateSvgGeometry(sanitized.sanitizedSvg)
          : {
              status: "invalid" as const,
              structuralValid: false,
              visualQualityScore: 0,
              scientificallyChecked: false,
              issues: sanitized.issues,
            };

        return {
          id,
          ok: geom.structuralValid,
          tool: name,
          data: {
            status: geom.status,
            structuralValid: geom.structuralValid,
            visualQualityScore: geom.visualQualityScore,
            dimensions: sanitized.dimensions,
            issues: summarizeIssues(geom.issues),
            geometrySummary: geom.geometrySummary,
          },
        };
      }

      case "publish_diagram": {
        const artifactId = typeof args.id === "string" ? args.id : "";
        const existing = context.artifacts.get(artifactId);
        if (!existing) {
          return { id, ok: false, tool: name, error: `Artifact "${artifactId}" not found.` };
        }
        if (context.signal?.aborted || blocked(existing.validation)) {
          return {
            id,
            ok: false,
            tool: name,
            artifactId,
            error: "Cannot publish structurally invalid diagram.",
            data: { issues: summarizeIssues(existing.validation.issues) },
          };
        }

        const published: VisualArtifactV2 = {
          ...existing,
          title: typeof args.title === "string" ? args.title : existing.title,
          description:
            typeof args.description === "string" ? args.description : existing.description,
          updatedAt: Date.now(),
        };
        context.artifacts.set(artifactId, published);
        context.onArtifactPublished?.(published);

        return {
          id,
          ok: true,
          tool: name,
          artifactId,
          data: {
            published: true,
            artifactId,
            title: published.title,
            kind: published.kind,
            dimensions: published.dimensions,
          },
        };
      }
    }
  } catch (err) {
    return {
      id,
      ok: false,
      tool: name,
      error: err instanceof Error ? err.message : String(err),
    };
  }
}

export async function executeVisualToolBatch(
  calls: VisualToolCall[],
  context: VisualToolContext
): Promise<VisualToolResult[]> {
  const results: VisualToolResult[] = [];
  for (const call of calls) {
    if (context.signal?.aborted) {
      results.push({
        id: call.id,
        ok: false,
        tool: call.name,
        error: "Aborted",
      });
      continue;
    }
    results.push(await executeVisualTool(call, context));
  }
  return results;
}

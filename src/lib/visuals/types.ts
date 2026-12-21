import type { LessonVisual } from "../ai/schemas/lessonVisual";

export const VISUAL_ARTIFACT_SCHEMA_VERSION = 2 as const;

export type VisualArtifactKind =
  | "svg"
  | "scene"
  | "interactive"
  | "specialized"
  | "annotated-figure";

export type VisualProvenanceKind =
  | "source-annotated"
  | "source-derived"
  | "general-knowledge";

export interface VisualSourceRef {
  documentId?: string;
  documentTitle?: string;
  page?: number;
  quote?: string;
  labelId?: string;
}

export interface VisualProvenance {
  kind: VisualProvenanceKind;
  sourceRefs?: VisualSourceRef[];
}

export interface VisualDimensions {
  width: number;
  height: number;
  viewBox: string;
}

export type ValidationSeverity = "error" | "warning" | "info";

export type ValidationCategory =
  | "structural"
  | "visual"
  | "semantic"
  | "scientific"
  | "security";

export interface ValidationIssue {
  code: string;
  severity: ValidationSeverity;
  category: ValidationCategory;
  objects?: string[];
  suggestion: string;
}

export interface BoundingBox {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface GeometryObjectSummary {
  id: string;
  tag: string;
  bbox: BoundingBox;
  label?: string;
  isText?: boolean;
  allowsOverlap?: boolean;
}

export interface GeometryConnectorSummary {
  id?: string;
  from?: string;
  to?: string;
  x1: number;
  y1: number;
  x2: number;
  y2: number;
}

export interface GeometrySummary {
  viewBox: BoundingBox;
  elementCount: number;
  textCount: number;
  objects: GeometryObjectSummary[];
  connectors: GeometryConnectorSummary[];
}

export interface ValidationReport {
  science?: import("./science/svg").Measurement;
  status: "valid" | "revision_required" | "invalid";
  structuralValid: boolean;
  visualQualityScore: number;
  scientificallyChecked: boolean;
  issues: ValidationIssue[];
  geometrySummary?: GeometrySummary;
}

export interface ModelVisualCapabilities {
  provider: string;
  modelId: string;
  reasoning: boolean;
  nativeToolCalling: boolean;
  structuredOutput: boolean;
  vision: boolean;
  maxContextTokens: number;
  preferredTier: 1 | 2 | 3 | 4;
}

export interface VisualBudget {
  maxRevisions: number;
  maxToolCalls: number;
  maxTokens: number;
  renderTimeoutMs: number;
}

export const DEFAULT_VISUAL_BUDGET: VisualBudget = {
  maxRevisions: 2,
  maxToolCalls: 8,
  maxTokens: 4096,
  renderTimeoutMs: 12000,
};

export interface AnnotatedFigureCallout {
  id: string;
  x: number;
  y: number;
  label: string;
  evidence?: string;
  explanation?: string;
}

export interface AnnotatedFigureSpec {
  documentId?: string;
  page?: number;
  imageDataUrl: string;
  width: number;
  height: number;
  summary: string;
  callouts: AnnotatedFigureCallout[];
}

export type SceneObjectType =
  | "rectangle"
  | "roundedRect"
  | "circle"
  | "ellipse"
  | "diamond"
  | "polygon"
  | "path"
  | "line"
  | "text"
  | "mathLabel"
  | "group"
  | "svgFragment"
  | "specialized"
  | "subfigure";

export interface ScenePositionSpec {
  at?: [number, number];
  rightOf?: string;
  leftOf?: string;
  above?: string;
  below?: string;
  inside?: string;
  gap?: number;
}

export interface ScenePort {
  name: string;
  side: "top" | "right" | "bottom" | "left" | "center";
  offset?: number;
}

export interface SceneStyle {
  fill?: string;
  stroke?: string;
  strokeWidth?: number;
  strokeDasharray?: string;
  opacity?: number;
  textColor?: string;
  fontSize?: number;
  fontWeight?: string | number;
  rx?: number;
}

export interface SceneObject {
  id: string;
  type: SceneObjectType;
  label?: string;
  sublabel?: string;
  x?: number;
  y?: number;
  width?: number;
  height?: number;
  r?: number;
  rx?: number;
  ry?: number;
  points?: Array<[number, number]>;
  d?: string;
  svgFragment?: string;
  specialized?: LessonVisual;
  subfigure?: SceneGraphSpec;
  ports?: ScenePort[];
  children?: SceneObject[];
  position?: ScenePositionSpec;
  style?: SceneStyle;
  layer?: number;
  allowsOverlap?: boolean;
  semanticRole?: string;
  sourceRef?: VisualSourceRef;
}

export interface SceneConnection {
  id?: string;
  from: string;
  to: string;
  fromPort?: string;
  toPort?: string;
  label?: string;
  style?: "solid" | "dashed" | "dotted";
  curve?: "straight" | "orthogonal" | "curved";
  arrowStart?: boolean;
  arrowEnd?: boolean;
  stroke?: string;
}

export type SceneConstraint =
  | { type: "align"; axis: "x" | "y" | "centerX" | "centerY"; targets: string[] }
  | { type: "distribute"; axis: "x" | "y"; targets: string[]; gap?: number }
  | { type: "sameSize"; targets: string[]; dimension?: "width" | "height" | "both" }
  | { type: "inside"; container: string; targets: string[]; padding?: number };

export interface SceneGraphSpec {
  version?: 2;
  title?: string;
  description?: string;
  direction?: "LR" | "TB" | "RL" | "BT";
  canvas?: {
    width?: number;
    height?: number;
    padding?: number;
    theme?: "auto" | "light" | "dark";
  };
  objects: SceneObject[];
  connections?: SceneConnection[];
  constraints?: SceneConstraint[];
}

export interface InteractiveParameter {
  name: string;
  label: string;
  min: number;
  max: number;
  step: number;
  defaultValue: number;
  unit?: string;
}

export type InteractiveVisualKind =
  | "function-plot"
  | "physics-sandbox"
  | "distribution"
  | "step-walkthrough";

export interface InteractiveFunctionSeries {
  id: string;
  label: string;
  expression: string;
  color?: string;
}

export interface InteractiveStep {
  id: string;
  title: string;
  description: string;
  highlightIds?: string[];
  svgOverlay?: string;
}

export interface InteractiveVisualSpec {
  version?: 2;
  kind: InteractiveVisualKind;
  title: string;
  description?: string;
  parameters?: InteractiveParameter[];
  domain?: [number, number];
  range?: [number, number];
  series?: InteractiveFunctionSeries[];
  physicsModel?: "incline" | "pendulum" | "wave";
  distributionModel?: "normal" | "binomial" | "exponential";
  baseSvg?: string;
  steps?: InteractiveStep[];
}

export type VisualArtifactPayload =
  | { kind: "svg"; svg: string }
  | { kind: "scene"; scene: SceneGraphSpec }
  | { kind: "interactive"; interactive: InteractiveVisualSpec }
  | { kind: "specialized"; specialized: LessonVisual }
  | { kind: "annotated-figure"; annotatedFigure: AnnotatedFigureSpec };

export interface VisualArtifactRevision {
  revision: number;
  timestamp: number;
  prompt?: string;
  summary: string;
  payload: VisualArtifactPayload;
  sanitizedSvg: string;
  validation: ValidationReport;
  model?: { provider: string; modelId: string };
}

export interface VisualArtifactV2 {
  id: string;
  schemaVersion: typeof VISUAL_ARTIFACT_SCHEMA_VERSION;
  conversationId?: string;
  messageId?: string;
  title: string;
  description?: string;
  kind: VisualArtifactKind;
  provenance: VisualProvenance;
  payload: VisualArtifactPayload;
  sanitizedSvg: string;
  dimensions: VisualDimensions;
  validation: ValidationReport;
  model?: { provider: string; modelId: string };
  revisions: VisualArtifactRevision[];
  createdAt: number;
  updatedAt: number;
}

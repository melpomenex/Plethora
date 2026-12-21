export type V = [number, number, number];
export type Shape =
  | "sphere"
  | "box"
  | "cylinder"
  | "cone"
  | "torus"
  | "arrow"
  | "line"
  | "path"
  | "mesh"
  | "tube";
/** Y up. size is full XYZ extents, torus major and tube radii via radius and thickness. Cylinder and cone along local Y or between at/end. Rotations in radians XYZ. */
export interface Part {
  id: string;
  kind: Shape;
  at?: V;
  end?: V;
  size?: V;
  radius?: number;
  thickness?: number;
  rotate?: V;
  color?: string;
  opacity?: number;
  label?: string;
  points?: V[];
  indices?: number[];
}
export interface Frame {
  parts: Part[];
  values: Record<string, number | string>;
  checks: Record<string, boolean>;
}
export interface Control {
  key: string;
  label: string;
  unit: string;
  min: number;
  max: number;
  step: number;
  initial: number;
  hint?: string;
}
export type Params = Record<string, number>;
export interface Demo {
  id: string;
  title: string;
  subject: string;
  objective: string;
  description: string;
  equation: string;
  assumptions: string;
  accuracy: "exact" | "quantitative" | "approximate" | "qualitative" | "schematic" | "illustrative";
  controls: Control[];
  duration?: number;
  keywords: string[];
  startFraction?: (question:string)=>number|undefined;
  sample: (params: Params, time: number) => Frame;
  lesson?: {
    predict: string;
    explore: string;
    explain: string;
    try: string;
    assess: (p: Params, f: Frame) => boolean;
    success: string;
    retry: string;
  };
}
type Scalar = number | string;
export type Position = [Scalar, Scalar, Scalar];
export interface Item {
  parent?: string;
  vertices?: Position[];
  matrix?: [Position, Position, Position];
  grid?: [number, number, number];
  field?: Scalar;
  strength?: Scalar;
  ratio?: Scalar;
  velocity?: Position;
  acceleration?: Position;

  id: string;
  kind:
    | Shape
    | "parallel"
    | "perpendicular"
    | "between"
    | "coordination"
    | "cross"
    | "add"
    | "project"
    | "curve"
    | "surface"
    | "revolve"
    | "extrude"
    | "group"
    | "distance"
    | "bond"
    | "angle"
    | "polygon"
    | "plane"
    | "implicit"
    | "contour"
    | "normal"
    | "tangent"
    | "streamline"
    | "vectorField"
    | "gravity"
    | "electric"
    | "wire"
    | "transform"
    | "particle"
    | "reflect"
    | "refract"
    | "mirror";
  at?: Position;
  end?: Position;
  size?: Position;
  rotate?: Position;
  radius?: Scalar;
  thickness?: Scalar;
  color?: string;
  label?: string;
  opacity?: number;
  ref?: string;
  length?: Scalar;
  fraction?: Scalar;
  degrees?: Scalar;
  arrangement?: "linear" | "bent" | "trigonalPlanar" | "trigonalPyramidal" | "tetrahedral" | "trigonalBipyramidal" | "octahedral";
  refs?: [string, string];
  repeat?: number;
  step?: Position;
  radial?: boolean;
  point?: Position;
  visible?: Scalar;
}
export interface Scene {
  version: 1;
  id: string;
  revision: number;
  title: string;
  template?: string;
  params: Params;
  derived?: Record<string, string>;
  objects: Item[];
  controls?: Control[];
  source?: string;
  objective?: string;
  grid?: boolean;
  axes?: boolean;
  duration?: number;
  start?:number;
  hidden?: string[];
  focus?: string[];
}
export interface Patch {
  param?: string;
  value?: number;
  grid?: boolean;
  axes?: boolean;
  replace?: Item;
  remove?: string;
  add?: Item;
  toggle?: string;
}
export interface Request3D {
  prompt: string;
  source?: string;
  objective?: string;
  previous?: Scene;
  strategy?: "auto" | "template" | "scene" | "procedural" | "hybrid";
  provider?: string;
  model?: string;
  tokens?: number;
  reasoning?: string;
  difficulty?: number;
  repairs?: number;
  signal?: AbortSignal;
  maxCost?: number;
}
export interface Result3D {
  scene?: Scene;
  representation: string;
  strategy: string;
  message: string;
  raw?: string;
  history?: unknown[];
  usage?: Record<string, number>;
  ms?: number;
}

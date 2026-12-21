import { normalizeMoleculeName } from '../../chemistry/pubchem';

export type LessonVisual =
  | { kind: 'sequence'; labels: string[] }
  | { kind: 'graph'; labels: string[]; edges: [number,number][] }
  | { kind: 'incline'; angle: number; forces: 'none' | 'weight' | 'both'; rise?: 'left' | 'right' }
  | { kind: 'molecule'; molecule: string }
  | { kind: 'quadratic'; a: number; b: number; c: number };

export const LESSON_VISUAL_PROMPT = 'Optional field "visual": either {"kind":"sequence","labels":["Short step","Next step"]} with 2–5 labels up to 48 characters, or {"kind":"quadratic","a":1,"b":0,"c":0} for y=ax²+bx+c over −4≤x≤4 with finite coefficients from −10 to 10. Only include it when useful and supported by available material. For a hint, illustrate only the idea in that hint; do not reveal the answer. Omit rather than guess. Other allowed objects: {"kind":"graph","labels":["A","B","C"],"edges":[[0,1],[0,2]]} with 2–6 labels and 1–8 distinct directed connections; {"kind":"incline","angle":30,"forces":"none","rise":"left"} angle 15–40, forces none|weight|both, rise left|right is required and means which end is uphill (the high end, not the acceleration direction). Match the described scene and preceding conversation, including follow-ups like “show me”. If direction is unspecified, choose it and describe the same orientation in the answer; {"kind":"molecule","molecule":"ethanol"} where molecule is one precise compound name for verified lookup (e.g. aspirin or L-lactic acid). Do not provide a raw structure string, guess the isomer or use a generic drug class, mixture or polymer as a single molecule. No markup, urls, code or extra keys.';

function validLabels(v:unknown,max:number):v is string[] {
  // eslint-disable-next-line no-control-regex -- reject all ASCII controls in diagram labels
  return Array.isArray(v)&&v.length>=2&&v.length<=max&&v.every(x=>typeof x==='string'&&x.length<=48&&x.trim()&&!/[<>\u0000-\u001f]|(?:https?:\/\/|data:|javascript:)/i.test(x))&&new Set(v.map(x=>x.trim())).size===v.length;
}
export function parseLessonVisual(value: unknown): LessonVisual | undefined {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return;
  const obj = value as Record<string, unknown>;
  const keys = Object.keys(obj).sort().join(',');
  if (obj.kind==='sequence'&&keys==='kind,labels'&&validLabels(obj.labels,5)) return {kind:'sequence',labels:obj.labels.map(v=>v.trim())};
  if (obj.kind==='graph'&&keys==='edges,kind,labels'&&validLabels(obj.labels,6)&&Array.isArray(obj.edges)&&obj.edges.length>=1&&obj.edges.length<=8) {
    const length=obj.labels.length;
    const edges=obj.edges;
    if(edges.every(e=>Array.isArray(e)&&e.length===2&&e[0]!==e[1]&&e.every(i=>typeof i==='number'&&Number.isInteger(i)&&i>=0&&i<length))
      &&new Set(edges.map(e=>e.join(':'))).size===edges.length) return {kind:'graph',labels:obj.labels.map(x=>x.trim()),edges:edges.map(e=>[e[0],e[1]])};
  }
  if (obj.kind==='incline' && typeof obj.angle==='number' && obj.angle>=15 && obj.angle<=40 &&
    (obj.forces==='none'||obj.forces==='weight'||obj.forces==='both')) {
    // Missing rise is accepted only as a legacy payload, not as a synonym for left or right.
    if (keys==='angle,forces,kind') return {kind:'incline',angle:obj.angle,forces:obj.forces};
    if (keys==='angle,forces,kind,rise' && (obj.rise==='left'||obj.rise==='right'))
      return {kind:'incline',angle:obj.angle,forces:obj.forces,rise:obj.rise};
  }
  if (obj.kind === 'molecule' && keys === 'kind,molecule') {
    const molecule = normalizeMoleculeName(obj.molecule);
    if (molecule) return { kind: 'molecule', molecule };
  }
  if (obj.kind === 'quadratic' && keys === 'a,b,c,kind') {
    const { a,b,c } = obj;
    const usable = (n: unknown): n is number => typeof n === 'number' && Number.isFinite(n) && Math.abs(n) <= 10;
    if (usable(a) && usable(b) && usable(c)) return { kind: 'quadratic', a,b,c };
  }
}

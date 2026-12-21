import {mediumFor} from "../science/request.ts";
import { catalog } from "./catalog.generated.ts";
export const INLINE_SPATIAL_DEMOS = Object.fromEntries(
  Object.entries(catalog).map(([id, d]) => [id, d.title])
);
export const textOnly = (q: string) => mediumFor(q)==="text"||
  /\b(?:text[- ]only|only text|no (?:diagrams?|visuals?)|without (?:any )?(?:diagram|visual)|solo texto|nur text|texte uniquement)\b|仅文字|純文字/i.test(
    q
  );
// Index once. Generic words such as "field" alone do not identify a
// particular physical model (or even the domain of study).
const genericTerms = new Set(
  "the and for with how from what why show are vector field angle plane bond molecule geometry linear motion surface".split(
    " "
  )
);
const tokens = (text: string) => text.toLowerCase().match(/[\p{L}\d]{3,}/gu) ?? [];
const entries = Object.entries(catalog).map(([id, d]) => ({
  id,
  d,
  terms: [...new Set(tokens([id, d.title, ...d.keywords].join(" ")))].filter(
    (t) => !genericTerms.has(t)
  ),
  phrases: [d.title, ...d.keywords].map(tokens).filter((words) => words.length > 1),
}));
export function capabilities(question: string) {
  const words = new Set(tokens(question));
  const ranked = entries
    .map(({ id, d, terms, phrases }) => ({
      id,
      d,
      score:
        terms.filter((t) => words.has(t)).length +
        (phrases.some((p) => p.every((t) => words.has(t))) ? 3 : 0),
    }))
    .sort((a, b) => b.score - a.score);
  return ranked
    .filter((r) => r.score)
    .slice(0, 4)
    .map(
      ({ id, d }) =>
        id +
        " (" +
        d.title +
        ") " +
        d.controls.map((c) => c.key + " " + c.min + ".." + c.max + c.unit).join(", ")
    )
    .join("; ");
}
const guides: [RegExp, string][] = [
  [
    /molecul|vsepr|ligand|bond|tetrahed|octahed|pyramid|bipyramid|coordination|trigonal/i,
    'For equivalent sites use a sphere center and {"id":"sites","kind":"coordination","ref":"center","arrangement":"octahedral","length":1}. Ideal arrangements linear|trigonalPlanar|tetrahedral|trigonalBipyramidal|octahedral. bent|trigonalPyramidal require degrees. Use bond with refs for individual pairs.',
  ],
  [
    /vector|perpendicular|orthogonal|parallel|projection|basis|normal|frame|bisect/i,
    'Derive arrows with {"id":"b","kind":"perpendicular","ref":"a","length":1} or parallel. Optional point guides perpendicular. cross, add, project, angle use refs:["a","b"] for two arrows.',
  ],
  [
    /linkage|midpoint|bisect|interpolat|between|truss|mechanism|connect/i,
    'Use bond or distance with refs:["a","b"] for two centers. between with same refs and fraction 0..1 gives a moving site (default midpoint).',
  ],
  [
    /field|streamline|curl|flux|flow|lattice|array|grid/i,
    'Use grid:[nx,ny,nz] and step:[dx,dy,dz] (≤64 copies). vectorField or streamline takes point:["-w",0,"u"] evaluated at world (u,v,w)=XYZ. Avoid singularities.',
  ],
  [
    /rotation|rotate|orbit|helix|assembly|wheel|gear|linkage/i,
    'Rigid frame {"kind":"group","id":"rotor","rotate":[0,"t",0]}. Set parent:"rotor" on local parts. Use repeat and radial:true around Y or step:[dx,dy,dz].',
  ],
  [
    /surface|curve|helix|saddle|parametric|strip|torus|helicoid/i,
    'curve, tube, surface, revolve and extrude use point expressions e.g. ["2*u-1","u*v","2*v-1"] with u,v in [0,1]. revolve spins about Y.',
  ],
  [
    /tangent|normal|gradient|saddle/i,
    'normal or tangent takes implicit field (u,v,w are X,Y,Z) and world point on its zero set e.g. field:"v-u^2+w^2", point:["x","x^2",0].',
  ],
  [
    /matrix|eigen|transformation/i,
    "transform takes end:[x,y,z] and matrix:[[a,b,c],[d,e,f],[g,h,j]] (row order). Add the original arrow for comparison.",
  ],
  [
    /gravity|electric|wire|particle|magnetic/i,
    "gravity, electric, wire arrows sample at with signed strength GM, kQ or μ₀I/(2π) respectively (source at origin, wire along Y). particle takes velocity and constant acceleration. Avoid singular probes.",
  ],
  [
    /refract|reflect|snell|optics/i,
    "reflect/refract refs incident and source-facing normal arrow IDs, at hit point. refract requires ratio n1/n2.",
  ],
];
export function constructionHints(question: string) {
  return guides
    .filter(([pattern]) => pattern.test(question))
    .map(([, guide]) => guide)
    .join("\n");
}
export const formulaGuide =
  'Scene derived e.g. {"phase":"2*pi*t","height":"sin(phase)"} defines ≤12 live readouts usable in geometry. Use controls, t, arithmetic, ^, sin, cos, sqrt, hypot, atan2, iflt(a,b,yes,no). No cycles.';
export function spatialInstruction(question: string, jsonOnly = false) {
  if (["flat","svg","graph"].includes(mediumFor(question)))return "Use only the requested flat format. No 3D.";
  if (textOnly(question)) return "Use prose only. No visual blocks.";
  if (!question.trim()) return INLINE_SPATIAL_INSTRUCTION;
  if (
    /\b(svg|flowchart|timeline|2d only|table only|block diagram)\b/i.test(question) &&
    !/\b3[- ]?d\b/i.test(question)
  )
    return "Respect the requested medium. Omit 3D.";
  const selected = jsonOnly ? "" : capabilities(question);
  const hints = constructionHints(question);
  if (!jsonOnly && !selected && !hints && !spatialOpportunity(question))
    return "Omit decorative visuals. Use a diagram for relationships or a plot for scalar trends.";
  return [
    jsonOnly
      ? "Return only JSON with one scene. No markdown or prose. Preserve units and constraints."
      : "Use one fenced ```plethora-3d JSON block after explaining only when depth or motion helps. Never emit raw unfenced JSON or put an arrangement name in \"template\". Preserve constraints and units. Never reveal unanswered exercises. For edits restate the complete updated scene.",
    !jsonOnly &&
      selected &&
      'Only for an exact match use {"template":"ID","params":{}} with requested values in native units. ' +
        selected,
    'Custom format {"scene":{"title":"...","objects":[{"id":"a","kind":"arrow","end":[1,2,0]}]}}. Y up. box, sphere, cone, cylinder, torus, line, arrow, tube. at is center/start, end endpoint, size XYZ, rotate XYZ radians, color #rrggbb. Keep connected parts assembled, separate opposing flows. Camera automatic. ≤32 objects, ≤6 labels. No code, HTML, URLs.',
    'Optional scene controls:[{"key":"gain","label":"Gain","min":0,"max":2,"initial":1,"step":0.1}]. Bind keys in arithmetic strings. For t in seconds set duration ≤20. ≤6 controls.',
    hints,
    formulaGuide,
  ]
    .filter(Boolean)
    .join("\n");
}
export function parameterEnvelope(raw: string) {
  try {
    const v = JSON.parse(raw);
    return (
      v &&
      typeof v.template === "string" &&
      Object.hasOwn(catalog, v.template) &&
      Object.keys(v).every((k) => ["template", "params", "view"].includes(k)) &&
      v.params &&
      typeof v.params === "object" &&
      !Array.isArray(v.params)
    );
  } catch {
    return false;
  }
}
export function parseInlineSpatialDemo(raw?: string): string | undefined {
  if (!raw || raw.length > 256) return undefined;
  try {
    const value = JSON.parse(raw);
    if (
      !value ||
      typeof value !== "object" ||
      Object.keys(value).length !== 1 ||
      typeof value.template !== "string" ||
      !Object.hasOwn(INLINE_SPATIAL_DEMOS, value.template)
    )
      return undefined;
    return value.template;
  } catch {
    return undefined;
  }
}

export const INLINE_SPATIAL_INSTRUCTION = [
  "Only add an interactive 3D view if rotation, depth, or spatial motion materially helps. Never use it for a flat chart, a text-only request, an unrelated template, or to reveal a solution during an unanswered exercise. Write a complete explanation first. Prefer a timeline or diagram for sequences, plots for scalar trends and tables for comparisons. Preserve the stated units and constraints. For follow-ups restate the complete edited fence.",
  'After the relevant paragraph, use one fenced block tagged `plethora-3d` with exactly one JSON object. Prefer {"template":"cross"} or include numeric params in native units when a listed template precisely matches: ' +
    Object.entries(INLINE_SPATIAL_DEMOS)
      .map(([id, topic]) => id + " (" + topic + ")")
      .join("; ") +
    ".",
  'If none fits, a compact custom scene is allowed: {"scene":{"title":"Two spheres","objects":[{"id":"a","kind":"sphere","at":[-1,0,0],"radius":0.4},{"id":"b","kind":"sphere","at":[1,0,0],"radius":0.4}]}}. Use at for center/start, end for line/arrow endpoint, size for [width,height,depth], rotate in XYZ radians; Y is up. Optional fields on objects are label and #rrggbb color. Use supported primitives: box, sphere, cone, cylinder, torus, line, arrow, tube. Curves/surfaces use point [x,y,z] expressions in u (and v for surfaces), not points or range.',
  'Quality rules: (1) Leave camera, lighting, grid, and labels to the renderer; omit grid unless a coordinate/physics plot needs it. (2) Build assemblies intact (explode=0 default) with connected anchors (stalks/stators spanning continuously via at/end or parent, never floating disconnected blocks). (3) Favor varied profiles (torus rings, cylinders, cones, tubes, radial repeats) over identical boxes/spheres. (4) Use separate directional arrows with distinct colors for opposing flows (never merge opposite transports like "ATP out; ADP + Pi in" into one arrow). (5) Encode multi-state cycles via both color and scale/position/opening. (6) Keep labels concise (≤6 key parts).',
  'Optional scene controls example: "controls":[{"key":"angle","label":"Angle","unit":"rad","min":0,"max":3.14,"step":0.01,"initial":0}]. Use a control key as an arithmetic expression in applicable numeric object fields. For time use optional "duration" in seconds (max 20) and t in expressions. At most 32 objects and 6 controls; no code, HTML, URLs or external assets.',
].join("\n");

// Keep this gate lightweight. The model still chooses among representations.
export function spatialOpportunity(q: string, previous?: string) {
  if (
    !["auto","3d"].includes(mediumFor(q)) || textOnly(q) ||
    /\b(svg|flowchart|block diagram|2d only|one sentence)\b/i.test(q) ||
    /\b(?:no spoilers?|hint only|quiz me|timeline|define|table|summary only|plot only)\b/i.test(q)
  )
    return false;
  if (
    previous?.includes("```plethora-3d") &&
    /^(?:please )?(?:set|change|double|halve|hide|show|remove|make|undo|slow)\b/i.test(q)
  )
    return true;
  if (/\b(?:3[- ]?d|spatial|rotate|orbit|trajectory|axial tilt)\b/i.test(q)) return true;
  return (
    /(?:why|how|what happens|explain|show|compare|demonstrate|por qué|warum|pourquoi|为什么|如何)/i.test(
      q
    ) &&
    Boolean(
      capabilities(q) ||
      /molecul|vsepr|ligand|orthogonal|perpendicular|vector field|streamline|tangent plane|parametric surface|linkage|helicoid/i.test(
        q
      ) ||
      /throw|toss|launch|producto vectorial|produit vectoriel|kreuzprodukt|叉积|四季/i.test(q)
    )
  );
}

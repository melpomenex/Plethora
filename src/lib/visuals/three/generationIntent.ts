import {mediumFor,normalizeUnits,lattice,incidence} from "../science/request.ts";
import {idealCoordination} from "./planning.ts";
import {textOnly} from "./inlineCatalog.ts";
import type { Control, Demo, Item, Params, Patch, Request3D, Scene } from "./types.ts";
import { demos } from "./demos.ts";
import { controls, compile } from "./core.ts";

export class Clarify extends Error {}

export function alternative(prompt: string): string | undefined {
  const medium = mediumFor(prompt);
  if (textOnly(prompt)) return "text";
  if (medium === "table") return "table";
  if (medium === "flat" || medium === "svg") return "svg";
  if (medium === "graph") return "chart";
  const rules: [RegExp, string][] = [
    [
      /\b(?:missing (?:data|dimensions|measurements)|unspecified|ask (?:me )?(?:for )?clarification|ambiguous)\b/i,
      "clarify",
    ],
    [
      /\b(?:pdb|pubchem|verified structure|measured data|original dataset|crystallographic data)\b/i,
      "data",
    ],
    [/\b(?:table|tabulate|spreadsheet|csv)\b/i, "table"],
    [/\b(?:svg|flowchart|timeline|block diagram|mind map)\b/i, "svg"],
    [
      /\b(?:bar chart|histogram|2d (?:plot|chart|graph)|scatterplot|line chart|interactive chart)\b/i,
      "chart",
    ],
    [/\b(?:symbolic(?:ally)?|equation only|derive (?:a|the) formula)\b/i, "equation"],
    [
      /\b(?:plain text|one sentence|define|paragraph only|without (?:any )?(?:diagram|visual)|in words)\b/i,
      "text",
    ],
  ];
  return rules.find(([r]) => r.test(prompt))?.[1];
}

const words = (s: string) =>
  " " +
  s
    .toLowerCase()
    .replace(/[^\p{L}0-9]+/gu, " ")
    .trim() +
  " ";
export function matchDemo(req: Request3D): Demo | undefined {
  const terms = words([req.prompt, req.objective, req.source].join(" "));
  const candidates = demos.map((d) => {
    // IDs are internal names, often too broad to imply a scientific model.
    const keys = [d.title, ...d.keywords].filter(
      (k) =>
        ![
          "water",
          "tetrahedral",
          "bond angle",
          "bent molecule",
          "antiparallel",
          "polarization",
          "two link",
          "unit cube",
          "spacer",
          "momentum",
          "spring",
          "lattice",
          "crystal",
          "shaft",
          "collision",
          "determinant",
        ].includes(k)
    );
    if (
      d.id === "water" &&
      /\b(?:molecul\w*|chemical|atom\w*|bond\w*|hydrogen|oxygen|geometry)\b/.test(terms)
    )
      keys.push("water");
    if (
      d.id === "spring" &&
      /\b(?:spring|springs)\b/.test(terms) &&
      /\b(?:stiffness|oscillat\w*|mass|force|pendulum|elastic|compress\w*|stretch\w*)\b/.test(terms)
    )
      keys.push("spring");
    if(d.id==="projectile"&&/\b(?:throw|launch|toss|kick)\w* (?:a |the )?(?:ball|stone|rock)\b/.test(terms))keys.push(terms.trim());
    if(d.id==="cross")keys.push("producto vectorial","produit vectoriel","kreuzprodukt","叉积");
    if(d.id==="seasons")keys.push("estaciones del año","jahreszeiten","四季");
    if (d.id === "matrix") keys.push("matrix determinant", "shear transformation");
    if (d.id === "crystal") keys.push("crystal lattice", "cubic crystal");
    if (d.id === "collision") keys.push("conservation of momentum", "colliding masses");
    const score = Math.max(
      0,
      ...keys.map((k) =>
        terms.includes(words(k)) || terms.includes(words(k + "s")) ? k.length : 0
      )
    );
    return { d, score };
  });
  return candidates.filter((c) => c.score > 0).sort((a, b) => b.score - a.score)[0]?.d;
}

const units: Record<string, string> = {
  "°": "°",
  degree: "°",
  degrees: "°",
  deg: "°",
  "m/s^2": "m/s²",
  "m/s2": "m/s²",
  "m/s/s": "m/s²",
  "m/s²": "m/s²",
  "m/s": "m/s",
  "km/s": "km/s",
  km: "km",
  m: "m",
  kg: "kg",
  "n/m": "N/m",
  nm: "nm",
  a: "A",
  cm: "cm",
  rad: "rad",
  s: "s",
  hz: "Hz",
  ft: "ft",
  g: "g",
  "%": "%",
  mph: "mph",
  "km/h": "km/h",
};
const aliases: Record<string, string[]> = {
  index: ["n", "refractive index"],
  wavelength: ["λ"],
  speed: ["velocity", "v", "v0"],
  angle: ["theta", "θ"],
  gravity: ["g", "acceleration"],
  mass: ["m"],
  length: ["l"],
  stiffness: ["k", "spring constant"],
  altitude: ["height"],
  tilt: ["obliquity"],
  a: ["vector a", "red vector"],
  b: ["vector b", "blue vector"],
};

export function quantities(text: string, list: Control[], strict: boolean): Params {
  const result: Params = {};
  if (!text) return result;
  text=normalizeUnits(text).replace(/([+-]?(?:\d+\.?\d*|\.\d+)(?:e[+-]?\d+)?)\s*mA\b/g,(_,value)=>String(Number(value)/1000)+" A");
  if (/(?:=|[+*/^])\s*(?:$|[;,\n])/m.test(text) || /\b(?:or|either)\s+[-.\d]/i.test(text))
    throw new Clarify("Resolve the incomplete expression or alternative values first.");
  // Each measurement must have a unique matching dimension, or a named control.
  // Numeric constants from equations stay in the passage rather than becoming controls.
  for (const m of text.matchAll(
    /(?<![\w.])([+−-]?(?:\d+(?:\.\d+)?|\.\d+)(?:e[+-]?\d+)?)(?!\d|d\b)/gi
  )) {
    let val = Number(m[1].replace("−", "-"));
    const unitToken = text
      .slice(m.index! + m[1].length)
      .trimStart()
      .match(/^(m\/s²|m\/s\^2|m\/s2|m\/s\/s|°|%|[a-z]+(?:\/[a-z]+)?\b)/i)?.[0]
      ?.toLowerCase();
    if (
      unitToken &&
      /^(?:knots?|kt|kts|yards?|yd|feet|inches?|pounds?|lbs?|miles?|radians?|mm|miles?\/h|ft\/s|kmh|kph|mph|mps|msec|ms|kilometers?|centimeters?|metres?|meters?|grams?|kilograms?|seconds?|mins?|hours?)$/.test(
        unitToken
      )
    )
      throw new Clarify("Please convert " + unitToken + " to a supported control unit.");
    let unit = unitToken && Object.hasOwn(units, unitToken) ? units[unitToken] : undefined;
    if(!strict&&unit&&!list.some(c=>c.unit===unit)){
      const conversions:Record<string,[string,number]>={"km/h":["m/s",1/3.6],"km/s":["m/s",1000],"m/s":["km/s",0.001],g:["kg",0.001],cm:["m",0.01],m:["cm",100],rad:["°",180/Math.PI]};
      const conversion=conversions[unit];
      if(conversion&&list.some(c=>c.unit===conversion[0])){val*=conversion[1];unit=conversion[0];}
    }
    const before = words(text.slice(0, m.index).replace(/(?:\bis|\bof|\bto|=|:)\s*$/i, ""));
    const named = list.filter((c) =>
      [c.key, c.label, ...(aliases[c.key] ?? [])].some((key) => before.endsWith(words(key)))
    );
    const byUnit = list.filter((c) => unit && c.unit === unit);
    // A preceding indefinite article ("a 30 degree angle") is not a vector name.
    const article = named.length === 1 && named[0].key === "a" && unit && byUnit.length > 0;
    const matches = named.length && !article ? named : byUnit;
    if (matches.length !== 1) {
      if (
        unit ||
        /(?:=|:)\s*$/.test(text.slice(0, m.index)) ||
        (strict && !/[+*/^]\s*$/.test(text.slice(0, m.index)))
      )
        throw new Clarify(
          "Specify the parameter name and a supported unit for " + m[0].trim() + "."
        );
      continue;
    }
    const c = matches[0];
    if(c.key==="current"&&/^\s*A\s+down(?:wards?)?\b/i.test(text.slice(m.index!+m[1].length)))val=-Math.abs(val);
    if ((unit && c.unit !== unit) || (!unit && strict && c.unit && c.unit !== "count"))
      throw new Clarify("Supply " + c.label + " in " + (c.unit || "dimensionless units") + ".");
    if (Object.hasOwn(result, c.key) && result[c.key] !== val)
      throw new Clarify("Conflicting values for " + c.label + ".");
    if (val < c.min || val > c.max)
      throw new Clarify(`${c.label} must be between ${c.min} and ${c.max} ${c.unit}.`);
    result[c.key] = val;
  }
  return result;
}

export function grounded(req: Request3D, demo: Demo): Params {
  const stated = quantities(req.source ?? "", demo.controls, true);
  const requested = quantities(req.prompt, demo.controls, false);
  if(demo.id==="cross"&&requested.angle===undefined){
    if(/\b(?:perpendicular|orthogonal)\b/i.test(req.prompt)&&!/parallel/i.test(req.prompt))requested.angle=90;
    if(/\bantiparallel\b/i.test(req.prompt)&&!/(?:perpendicular|\bparallel\b)/i.test(req.prompt))requested.angle=180;
  }
  if(demo.id==="crystal"&&lattice(req.prompt)!==undefined)requested.type=lattice(req.prompt)!;
  if(demo.id==="refraction"){
    if(/air.{0,20}(into|to) water/i.test(req.prompt))throw new Clarify("This model starts in the denser medium.");
    if(/water/i.test(req.prompt)&&requested.index===undefined)requested.index=1.333;
    if(incidence(req.prompt)!==undefined)requested.angle=incidence(req.prompt)!;
  }
  if(demo.controls.some(c=>c.key==="gravity")&&requested.gravity===undefined){
    const gravities=[[/\bmars\b/i,3.71],[/\b(?:moon|lunar)\b/i,1.62],[/\bearth\b/i,9.81]] as const;
    const hits=gravities.filter(([r])=>r.test(req.prompt));
    if(hits.length>1)throw new Clarify("Choose one gravitational environment.");
    if(hits.length)requested.gravity=hits[0][1];
  }
  for (const [k, v] of Object.entries(requested)) {
    if (
      Object.hasOwn(stated, k) &&
      stated[k] !== v &&
      !/\b(?:change|replace|instead|override|set)\b/i.test(req.prompt)
    )
      throw new Clarify(
        "The prompt and passage disagree about " +
          k +
          ". Explicitly request a change to override it."
      );
  }
  return { ...stated, ...requested };
}

export function edit(scene: Scene, prompt: string): Patch | undefined {
  const p = prompt
    .toLowerCase()
    .trim()
    .replace(/[.!?]$/, "");
  const view = p.match(
    /^(?:please )?(hide|disable|remove|turn off|add|turn on|show|enable) (?:the )?(grid|axes)$/
  );
  if (view) return { [view[2]]: !["hide", "disable", "remove", "turn off"].includes(view[1]) };
  const list = controls(scene);
  if(list.some(c=>c.key==="gravity")){
    if(/^(?:show (?:it|the same thing) |make it )?(?:on )?(?:mars|earth|the moon)$/.test(p))return {param:"gravity",value:p.endsWith("mars")?3.71:p.endsWith("earth")?9.81:1.62};
    if(/^(?:make )?gravity weaker$/.test(p))return {param:"gravity",value:scene.params.gravity/2};
  }
  const params = quantities(p, list, false);
  if (Object.keys(params).length > 1) throw new Clarify("Edit one parameter at a time.");
  for (const [param, value] of Object.entries(params)) return { param, value };
  if (/\b(?:double|twice|halve|half)\b/.test(p)) {
    const c = list.find((c) =>
      [c.key, c.label, ...(aliases[c.key] ?? [])].some((name) => words(p).includes(words(name)))
    );
    if (c) return { param: c.key, value: scene.params[c.key] * (/double|twice/.test(p) ? 2 : 0.5) };
  }
  const target = p.match(/^(?:please )?(hide|show|remove|delete) (?:the )?([a-z][\w -]*)$/);
  if (target) {
    const part = compile(scene).parts.find(
      (o) => o.id.toLowerCase() === target[2] || o.label?.toLowerCase() === target[2]
    );
    if (!part) return;
    if (["remove", "delete"].includes(target[1]) && scene.objects.some((o) => o.id === part.id))
      return { remove: part.id };
    if (
      Boolean(scene.hidden?.includes(part.id)) === (target[1] === "hide" || target[1] === "remove")
    )
      throw new Clarify("That visibility is already set.");
    return { toggle: part.id };
  }
  return;
}

const shapes: Record<string, Item["kind"]> = {
  ball: "sphere",
  sphere: "sphere",
  box: "box",
  cube: "box",
  cone: "cone",
  torus: "torus",
  cylinder: "cylinder",
};
const color: Record<string, string> = {
  blue: "#409cff",
  green: "#30c78f",
  gold: "#eeb435",
  red: "#ee5566",
  orange: "#fd9444",
  purple: "#a385ff",
};
const numbers = [
  "zero",
  "one",
  "two",
  "three",
  "four",
  "five",
  "six",
  "seven",
  "eight",
  "nine",
  "ten",
  "eleven",
  "twelve",
];

// Infer a bare ideal arrangement only when every word is accounted for.
// Extra species, measurements and comparison requests require a fuller scene.
export function simpleCoordination(prompt:string) {
 const ideal = idealCoordination(prompt);
 if(!ideal)return;
 const normalized = prompt.trim();
 if (/\b(?:lone\s*pairs?|different|distinct|unequal|substituted|distort(?:ed|ion)|polar|dipole|angstrom|pm|nm|\d+\s*°|\d+\s*deg(?:rees?)?)\b/i.test(normalized)) return;
 // Take the primary request sentence when followed by a conceptual question/explanation request.
 const firstSentence = normalized.replace(/(?<=[.!?])\s+(?:explain|describe|compare|contrast|discuss|highlight|what|why|how)\b[\s\S]*$/i, "");
 const rest=firstSentence.toLowerCase().replace(/\b(?:trigonal[- ]?(?:bi)?pyramidal|trigonal[- ]?planar|tetrahedral|octahedral|linear)\b/g," ")
  .replace(/\b(?:show|explain|illustrate|draw|build|make|render|create|please|a|an|the|me|interactive|3d|ideal|idealized|geometry|molecule|molecular|model|vsepr|coordination|arrangement|with|in|of|two|three|four|five|six|2|3|4|5|6|atoms?|bonds?|groups?|sites?|identical|equivalent|ligands?)\b/g,"");
 if(/^[\s.!?]*$/.test(rest))return ideal;
}

export function compose(prompt: string, procedural: boolean): Partial<Scene> | undefined {
  const p = prompt.toLowerCase().trim();
  const ideal = simpleCoordination(prompt);
  if(ideal)return ideal;
  if (procedural && /\bhelix\b/.test(p) && !/double|dna/.test(p)) {
    return {
      title: "Helix and pitch",
      objects: [
        {
          id: "strand",
          kind: "tube",
          point: ["cos(2*pi*turns*u)", "4*u-2", "sin(2*pi*turns*u)"],
          radius: 0.05,
          color: color.blue,
        },
      ],
      controls: [
        { key: "turns", label: "Turns", min: 1, max: 6, step: 0.25, initial: 3, unit: "" },
      ],
    };
  }
  const formula = p.match(/\by\s*=\s*([a-z\d .()+*/^\-]+)$/);
  if (procedural && formula) {
    const expand = (s: string) => s.replace(/\bx\b/g, "(4*u-2)").replace(/\bz\b/g, "(4*v-2)");
    return {
      title: "Height field",
      objects: [
        {
          id: "height",
          kind: "surface",
          point: ["4*u-2", expand(formula[1].replace(/\.$/, "")), "4*v-2"],
          color: color.blue,
        },
      ],
      axes: true,
    };
  }
  // Avoid mistaking an incidental reference to a shape for an entire lesson.
  const nouns = /\b(?:sphere|cube|box|cylinder|cone|torus|ball)(?:es|s)?\b/g;
  const rest = p
    .replace(nouns, " ")
    .replace(
      /\b(?:a|an|and|the|of|in|on|to|from|at|with|draw|illustrate|arrange|make|render|create|display|show|me|please|place|build|model|3d|upright|simple|side|by|vertical|horizontal|top|bottom|next|above|below|beneath|over|under|behind|front|left|right|beside|ring|circle|row|line|array|radial|evenly|equally|spaced|blue|green|gold|red|orange|purple|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|\d+)\b/g,
      " "
    );
  if (/[a-z]/.test(rest)) return;
  const objects: Item[] = [];
  for (const m of p.matchAll(
    /\b(?:(\d+|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve)\s+)?(?:(blue|green|gold|red|orange|purple)\s+)?(sphere|cube|box|cylinder|cone|torus|ball)(?:es|s)?\b/g
  )) {
    const n = m[1] ? Number(m[1]) || numbers.indexOf(m[1]) : 1;
    if (n > 64 || n < 1 || (!procedural && n > 1)) return;
    const item: Item = {
      id: "part" + (objects.length + 1),
      kind: shapes[m[3]],
      color: color[m[2]] ?? Object.values(color)[objects.length % 6],
      size: [1, 1, 1],
      radius: 0.5,
    };
    if (n > 1) {
      item.repeat = n;
      if (/ring|circle|radial/i.test(p)) {
        item.at = [Math.max(1, n / 5), 0, 0];
        item.radial = true;
      } else {
        item.at = [-0.7 * (n - 1), 0, 0];
        item.step = [1.4, 0, 0];
      }
    }
    objects.push(item);
  }
  if (!objects.length) return;
  if (objects.length > 1) {
    if (objects.some((item) => item.repeat)) return;
    const axis = /left|right|beside|side by side|next to/.test(p)
      ? 0
      : /behind|front/.test(p)
        ? 2
        : 1;
    const direction = /left|under|below|beneath|behind/.test(p) ? -1 : 1;
    objects.forEach((item, i) => {
      item.at = [0, 0, 0];
      item.at[axis] = direction * 1.6 * ((objects.length - 1) / 2 - i);
    });
  }
  return { title: "Shape study", objects };
}

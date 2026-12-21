import { check, read } from "./schema.ts";
import type { Item, Scene } from "./types.ts";
export const examples: Array<{ when: RegExp; title: string; duration?: number; objects: Item[] }> =
  [
    {
      when: /perpendicular|orthogonal|cross product/i,
      title: "Orthogonal frame",
      objects: [
        { id: "a", kind: "arrow", end: [1, 0, 0] },
        { id: "b", kind: "perpendicular", ref: "a" },
        { id: "c", kind: "cross", refs: ["a", "b"] },
      ],
    },
    {
      when: /rotation|spin|gear|wheel|frame|hinge|assembly/i,
      title: "Local rotation",
      duration: 6,
      objects: [
        { kind: "group", id: "rotor", rotate: [0, "t", 0] },
        {
          kind: "box",
          id: "tooth",
          parent: "rotor",
          radial: true,
          repeat: 12,
          at: [2, 0, 0],
          size: [0.4, 0.3, 0.2],
        },
      ],
    },
    {
      when: /descent|minimum|surface|gradient|saddle|landscape/i,
      title: "Paraboloid and downhill path",
      objects: [
        { kind: "surface", id: "bowl", point: ["2*u-1", "(2*u-1)^2+(2*v-1)^2", "2*v-1"] },
        { kind: "curve", id: "trace", point: ["1-u", "(1-u)^2+0.02", 0] },
      ],
    },
    {
      when: /field|flow|curl|divergence|stream/i,
      title: "Circulation about Y",
      objects: [{ kind: "streamline", id: "flow", at: [1, 0, 0], point: ["-w", 0, "u"] }],
    },
  ];
export function requestedArrangement(question: string) {
  if (!/molecul|vsepr|ligand|coordination|bond/i.test(question)) return;
  const keys = [
    "trigonalBipyramidal",
    "trigonalPlanar",
    "tetrahedral",
    "octahedral",
    "linear",
  ] as const;
  const matches = keys.filter((key) =>
    new RegExp("\\b" + key.replace(/[A-Z]/g, "[- ]?$&") + "\\b", "i").test(question)
  );
  return matches.length === 1 ? matches[0] : undefined;
}
export function idealCoordination(question: string): Pick<Scene, "title" | "objects"> | undefined {
  const arrangement = requestedArrangement(question);
  if (arrangement)
    return {
      title: "Ideal " + arrangement.replace(/[A-Z]/g, (l) => " " + l.toLowerCase()),
      objects: [
        { id: "center", kind: "sphere", radius: 0.22 },
        { id: "sites", kind: "coordination", ref: "center", arrangement },
      ],
    };
}
export function examplesFor(question: string) {
  const ideal = idealCoordination(question);
  if (ideal) return JSON.stringify({ scene: ideal });
  return examples
    .filter((e) => e.when.test(question))
    .slice(0, 2)
    .map(({ when: _, ...scene }) => JSON.stringify({ scene }))
    .join("\n");
}
const fields = [
  "relationships",
  "quantities",
  "requiredObjects",
  "interactions",
  "annotations",
  "views",
  "assumptions",
] as const;
export type Plan = Record<(typeof fields)[number], string[]> & {
  objective: string;
  accuracy: string;
  representation: string;
};
export const planningInstruction =
  "Plan the simplest faithful representation. Return JSON with objective (string), representation (3d, text, table, chart, svg, plot, interactive-2d or clarify), accuracy (exact, quantitative, approximate, qualitative, schematic or illustrative), and short string arrays " +
  fields.join(", ") +
  ". Use object IDs for requiredObjects and include original units in quantities. The question overrides the plan.";
export function parsePlan(raw: string): Plan {
  check(raw.length < 4096, "Oversize plan");
  const p = read(raw);
  check(
    typeof p?.objective === "string" && p.objective.trim() && p.objective.length <= 500,
    "Invalid objective"
  );
  check(
    ["3d", "text", "table", "chart", "svg", "plot", "interactive-2d", "clarify"].includes(
      p.representation
    ) &&
      ["exact", "quantitative", "approximate", "qualitative", "schematic", "illustrative"].includes(
        p.accuracy
      ),
    "Invalid classification"
  );
  check(Object.keys(p).length === fields.length + 3, "Unexpected plan fields");
  for (const key of fields)
    check(
      Array.isArray(p[key]) &&
        p[key].length <= 12 &&
        p[key].every((s: unknown) => typeof s === "string" && s.length <= 180),
      "Invalid " + key
    );
  return p;
}
export function fitsPlan(scene: Scene, plan: Plan) {
  if (scene.template) return plan.representation === "3d";
  return (
    plan.representation === "3d" &&
    plan.requiredObjects.every((id) => scene.objects.some((o) => o.id === id))
  );
}

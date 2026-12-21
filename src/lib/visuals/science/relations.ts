import { incidence } from "./request";
type Mark = { id: string; at?: number[]; end?: number[] };
type Pair = { at: number[]; end: number[] };
type Context = { question: string; get: (role: RegExp) => Pair | undefined };
const sub = (a: number[], b: number[]) => a.map((x, i) => x - b[i]);
const vector = (p: Pair) => sub(p.end, p.at);
const dot = (a: number[], b: number[]) => a.reduce((s, x, i) => s + x * b[i], 0);
const norm = (v: number[]) => Math.hypot(...v);
const cos = (a: number[], b: number[]) => dot(a, b) / (norm(a) * norm(b));
const matches = (a: number[], b: number[]) =>
  norm(sub(a, b)) <= 1e-6 * Math.max(1, norm(a), norm(b));

// Roles identify the operands. Only coordinates supply quantitative evidence.
// All distances in a check are measured in one world frame.
function optics({ get, question }: Context) {
  const intoWater = /\bair\b.{0,28}\b(?:into|to|enters?)\b.{0,12}\bwater\b/i.test(question);
  const intoAir = /\bwater\b.{0,28}\b(?:into|to|enters?)\b.{0,12}\bair\b/i.test(question);
  if (intoWater === intoAir) return;
  const incoming = get(/^(incoming|incident|in|incidentRay)$/i),
    normal = get(/^normal$/i);
  if (!incoming || !normal) return;
  const v = vector(incoming),
    n = vector(normal);
  const theta = Math.acos(Math.min(1, Math.abs(cos(v, n))));
  const angle = incidence(question);
  if (angle !== undefined && Math.abs((theta * 180) / Math.PI - angle) > 0.25) return "INCIDENCE";
  const delta = sub(incoming.end, normal.at);
  const along = dot(delta, n) / dot(n, n);
  if (
    along < 0 ||
    along > 1 ||
    norm(
      sub(
        delta,
        n.map((x) => x * along)
      )
    ) > 1e-5
  )
    return "INTERSECTION";
  const outgoing = get(/^(refracted|transmitted|out|refractedRay)$/i);
  const sine = Math.sin(theta) * (intoAir ? 1.333 : 1 / 1.333);
  if (sine > 1.001) return outgoing ? "TOTAL_REFLECTION" : undefined;
  if (!outgoing) return "MISSING_RAY";
  if (!matches(incoming.end, outgoing.at)) return "INTERSECTION";
  const w = vector(outgoing);
  if (dot(v, n) * dot(w, n) < -1e-6 || dot(v, w) - (dot(v, n) * dot(w, n)) / dot(n, n) < -1e-7)
    return "PROPAGATION";
  if (Math.abs(Math.sqrt(Math.max(0, 1 - cos(w, n) ** 2)) - sine) > 0.01) return "SNELL";
}
function construction({ get }: Context) {
  const a = get(/^a$/i),
    b = get(/^b$/i);
  if (!a || !b) return;
  const v = vector(a),
    w = vector(b);
  const sum = get(/^(sum|aPlusB)$/i),
    projection = get(/^(projectionOfAOnB|projAB)$/i);
  if (
    sum &&
    !matches(
      vector(sum),
      v.map((x, i) => x + w[i])
    )
  )
    return "VECTOR_SUM";
  if (
    projection &&
    (!norm(w) ||
      !matches(
        vector(projection),
        w.map((x) => (x * dot(v, w)) / dot(w, w))
      ))
  )
    return "PROJECTION";
  const product = get(/^(crossAB|aCrossB)$/i);
  if (
    product &&
    v.length === 3 &&
    !matches(vector(product), [
      v[1] * w[2] - v[2] * w[1],
      v[2] * w[0] - v[0] * w[2],
      v[0] * w[1] - v[1] * w[0],
    ])
  )
    return "CROSS_DIRECTION";
}
function mechanics({ get, question }: Context) {
  const plane = get(/^(ramp|incline|plane)$/i),
    normal = get(/^(normalForce|reaction)$/i);
  if (plane && normal && Math.abs(cos(vector(plane), vector(normal))) > 0.01) return "NORMAL_FORCE";
  const friction = get(/^friction$/i),
    velocity = get(/^velocity$/i);
  if (plane && friction && Math.abs(cos(vector(plane), vector(friction))) < 0.999)
    return "FRICTION_AXIS";
  if (
    friction &&
    velocity &&
    /sliding|kinetic friction/i.test(question) &&
    dot(vector(friction), vector(velocity)) > 0
  )
    return "FRICTION_DIRECTION";
}
const registry = [optics, construction, mechanics];
export type RelationCode = NonNullable<ReturnType<(typeof registry)[number]>>;
export function contradictions(marks: Mark[], question: string): RelationCode[] {
  const get = (role: RegExp) => {
    const mark = marks.find((p) => role.test(p.id));
    if (
      mark?.at &&
      mark.end &&
      mark.at.length === mark.end.length &&
      norm(vector({ at: mark.at, end: mark.end })) > 0
    )
      return { at: mark.at, end: mark.end };
  };
  return registry
    .map((check) => check({ question, get }))
    .filter((code): code is RelationCode => !!code);
}

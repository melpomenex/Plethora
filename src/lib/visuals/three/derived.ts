import { parseExpression, evaluateExpression } from "../interactive/expression.ts";
import { check } from "./schema.ts";
import type { Params } from "./types.ts";

// The schema caps the graph at 12 expressions. Resolve each once per frame,
// independent of object sampling order and the model's JSON property order.
export function resolveDerived(
  definitions: Record<string, string>,
  params: Params,
  t: number
): Params {
  const scope: Params = { ...params, t };
  const result: Params = {};
  const pending = new Set<string>();
  function visit(name: string) {
    if (Object.hasOwn(result, name)) return;
    check(
      /^[A-Za-z][A-Za-z0-9_]*$/.test(name) &&
        !["pi", "e", "i", "u", "v", "w"].includes(name) &&
        !Object.hasOwn(scope, name),
      "Reserved or duplicate derived variable " + name
    );
    check(!pending.has(name), "Cyclic formula: " + [...pending, name].join(" -> "));
    pending.add(name);
    const formula = parseExpression(definitions[name]);
    for (const key of formula.variables) {
      if (Object.hasOwn(definitions, key)) visit(key);
      else check(Object.hasOwn(scope, key), "Unknown variable " + key + " in " + name);
    }
    const value = evaluateExpression(formula, scope);
    check(Number.isFinite(value) && Math.abs(value) <= 10000, "Invalid derived value " + name);
    scope[name] = result[name] = value;
    pending.delete(name);
  }
  for (const key of Object.keys(definitions)) visit(key);
  return result;
}

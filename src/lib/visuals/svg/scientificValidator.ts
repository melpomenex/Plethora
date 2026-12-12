import type { ValidationIssue, VisualArtifactV2 } from "../types";

const UNSAFE_MATH_TOKENS =
  /\b(eval|Function|window|document|globalThis|process|require|import|fetch|XMLHttpRequest|constructor|__proto__|prototype)\b|[;{}`]/i;

const GENERIC_CHEMICAL_TERMS = new Set([
  "alcohol",
  "alkane",
  "alkene",
  "alkyne",
  "amine",
  "amino acid",
  "antibiotic",
  "carbohydrate",
  "ester",
  "ether",
  "fatty acid",
  "ketone",
  "lipid",
  "mixture",
  "polymer",
  "protein",
  "salt",
  "solution",
  "sugar",
]);

const MAX_NEUTRAL_VALENCE: Record<string, number> = {
  H: 1,
  B: 3,
  C: 4,
  N: 3,
  O: 2,
  F: 1,
  P: 5,
  S: 6,
  Cl: 1,
  Br: 1,
  I: 1,
};

export function validateSmilesString(smiles: string): ValidationIssue[] {
  const issues: ValidationIssue[] = [];
  const trimmed = smiles.trim();
  if (!trimmed) {
    issues.push({
      code: "INVALID_SMILES",
      severity: "error",
      category: "scientific",
      suggestion: "SMILES string is empty.",
    });
    return issues;
  }

  // Check balanced parentheses and brackets
  let parenDepth = 0;
  let bracketDepth = 0;
  const ringCounts = new Map<string, number>();

  for (let i = 0; i < trimmed.length; i++) {
    const ch = trimmed[i];
    if (ch === "(") parenDepth += 1;
    else if (ch === ")") {
      parenDepth -= 1;
      if (parenDepth < 0) break;
    } else if (ch === "[") {
      bracketDepth += 1;
    } else if (ch === "]") {
      bracketDepth -= 1;
      if (bracketDepth < 0) break;
    } else if (bracketDepth === 0) {
      if (ch === "%" && i + 2 < trimmed.length && /\d\d/.test(trimmed.slice(i + 1, i + 3))) {
        const ringId = trimmed.slice(i + 1, i + 3);
        ringCounts.set(ringId, (ringCounts.get(ringId) ?? 0) + 1);
        i += 2;
      } else if (/\d/.test(ch)) {
        ringCounts.set(ch, (ringCounts.get(ch) ?? 0) + 1);
      }
    }
  }

  if (parenDepth !== 0) {
    issues.push({
      code: "INVALID_SMILES_BRANCHES",
      severity: "error",
      category: "scientific",
      suggestion: "SMILES string has unbalanced branch parentheses.",
    });
  }
  if (bracketDepth !== 0) {
    issues.push({
      code: "INVALID_SMILES_BRACKETS",
      severity: "error",
      category: "scientific",
      suggestion: "SMILES string has unbalanced atom brackets [...].",
    });
  }

  for (const [ringId, count] of ringCounts.entries()) {
    if (count % 2 !== 0) {
      issues.push({
        code: "INVALID_SMILES_RING_CLOSURE",
        severity: "error",
        category: "scientific",
        suggestion: `SMILES ring closure "${ringId}" is unclosed (appears ${count} times).`,
      });
    }
  }

  // Basic explicit-bond valence sanity on simple organic atoms outside brackets
  const bondMatch = trimmed.matchAll(/([BCNOPSFI]|Cl|Br)([=#]{1,2})/g);
  for (const m of bondMatch) {
    const atom = m[1];
    const bond = m[2];
    const bondOrder = bond === "#" ? 3 : bond === "=" ? 2 : 1;
    const maxVal = MAX_NEUTRAL_VALENCE[atom];
    if (maxVal !== undefined && bondOrder > maxVal) {
      issues.push({
        code: "INVALID_SMILES_VALENCE",
        severity: "error",
        category: "scientific",
        suggestion: `Atom "${atom}" with bond "${bond}" exceeds neutral valence (${maxVal}).`,
      });
    }
  }

  return issues;
}

export function isSafeMathExpression(expr: string): boolean {
  const trimmed = expr.trim();
  if (!trimmed || trimmed.length > 256) return false;
  if (UNSAFE_MATH_TOKENS.test(trimmed)) return false;

  let depth = 0;
  for (const ch of trimmed) {
    if (ch === "(") depth += 1;
    else if (ch === ")") {
      depth -= 1;
      if (depth < 0) return false;
    }
  }
  if (depth !== 0) return false;

  // Allow numbers, x/t/theta/pi/e variables, arithmetic ops, and standard Math functions
  const stripped = trimmed.replace(
    /\b(sin|cos|tan|asin|acos|atan|sinh|cosh|tanh|sqrt|cbrt|abs|log|ln|log10|log2|exp|pow|min|max|floor|ceil|round|pi|e|x|t|theta)\b/gi,
    ""
  );
  return /^[0-9+\-*/^%.,()\s]*$/.test(stripped);
}

function checkPhysicsIncline(
  angle: number,
  forces: "none" | "weight" | "both",
  rise: "left" | "right" | undefined,
  sanitizedSvg: string,
  proseContext?: string
): ValidationIssue[] {
  const issues: ValidationIssue[] = [];

  if (!Number.isFinite(angle) || angle <= 0 || angle >= 90) {
    issues.push({
      code: "PHYSICS_INVALID_ANGLE",
      severity: "error",
      category: "scientific",
      suggestion: `Incline angle ${angle}° must be strictly between 0° and 90°.`,
    });
  }

  if (proseContext && rise) {
    const lower = proseContext.toLowerCase();
    const mentionsRiseLeft =
      /\b(rises?\s+(?:to\s+the\s+)?left|high(?:er)?\s+end\s+(?:on\s+the\s+)?left|slopes?\s+down\s+(?:to\s+the\s+)?right)\b/.test(
        lower
      );
    const mentionsRiseRight =
      /\b(rises?\s+(?:to\s+the\s+)?right|high(?:er)?\s+end\s+(?:on\s+the\s+)?right|slopes?\s+down\s+(?:to\s+the\s+)?left)\b/.test(
        lower
      );

    if (mentionsRiseLeft && rise === "right") {
      issues.push({
        code: "PHYSICS_ORIENTATION_MISMATCH",
        severity: "error",
        category: "scientific",
        suggestion:
          'Prose describes the incline rising to the left, but visual payload has rise="right".',
      });
    } else if (mentionsRiseRight && rise === "left") {
      issues.push({
        code: "PHYSICS_ORIENTATION_MISMATCH",
        severity: "error",
        category: "scientific",
        suggestion:
          'Prose describes the incline rising to the right, but visual payload has rise="left".',
      });
    }
  }

  if (forces !== "none" && sanitizedSvg) {
    const hasVectorMark = /marker-end|<line\b|<path\b/i.test(sanitizedSvg);
    const hasForceLabel = /\b(mg|W|N|F_?[nfg]?|weight|normal|gravity)\b/i.test(sanitizedSvg);
    if (!hasVectorMark || !hasForceLabel) {
      issues.push({
        code: "PHYSICS_MISSING_FORCE_VECTORS",
        severity: "warning",
        category: "scientific",
        suggestion: `Incline specifies forces="${forces}" but SVG lacks clear force vector labels or arrows.`,
      });
    }
  }

  return issues;
}

function checkGraphConnectivity(labels: string[], edges: Array<[number, number]>): ValidationIssue[] {
  const issues: ValidationIssue[] = [];
  const n = labels.length;
  if (n === 0) return issues;

  const adj: number[][] = Array.from({ length: n }, () => []);
  for (const [u, v] of edges) {
    if (u < 0 || u >= n || v < 0 || v >= n) {
      issues.push({
        code: "GRAPH_EDGE_OUT_OF_BOUNDS",
        severity: "error",
        category: "scientific",
        suggestion: `Graph edge [${u}, ${v}] references a node outside [0, ${n - 1}].`,
      });
      continue;
    }
    adj[u].push(v);
    adj[v].push(u);
  }

  const visited = new Set<number>();
  const queue = [0];
  visited.add(0);
  while (queue.length > 0) {
    const curr = queue.shift()!;
    for (const nxt of adj[curr]) {
      if (!visited.has(nxt)) {
        visited.add(nxt);
        queue.push(nxt);
      }
    }
  }

  if (visited.size < n) {
    const disconnected = labels.filter((_, idx) => !visited.has(idx));
    issues.push({
      code: "DISCONNECTED_GRAPH",
      severity: "warning",
      category: "scientific",
      objects: disconnected,
      suggestion: `Graph has ${n - visited.size} disconnected node(s): ${disconnected.join(", ")}.`,
    });
  }

  return issues;
}

export function validateScientificConsistency(
  artifact: Pick<VisualArtifactV2, "kind" | "payload" | "sanitizedSvg">,
  proseContext?: string
): ValidationIssue[] {
  const issues: ValidationIssue[] = [];
  const { payload, sanitizedSvg } = artifact;

  if (payload.kind === "specialized") {
    const spec = payload.specialized;
    if (spec.kind === "molecule") {
      const name = spec.molecule.trim();
      const lower = name.toLowerCase();
      if (GENERIC_CHEMICAL_TERMS.has(lower)) {
        issues.push({
          code: "UNVERIFIED_MOLECULE",
          severity: "warning",
          category: "scientific",
          objects: [name],
          suggestion: `"${name}" is a generic chemical class or mixture rather than a specific verified compound.`,
        });
      }
      // If it looks like a raw SMILES string (contains ring digits or branch parens or =/#)
      if (/[=#()[\]]|\d/.test(name) && !/\s/.test(name) && !/^\d/.test(name)) {
        issues.push(...validateSmilesString(name));
      }
      if (!sanitizedSvg || !/<(?:path|line|circle|text)\b/i.test(sanitizedSvg)) {
        issues.push({
          code: "UNVERIFIED_MOLECULE_RENDER",
          severity: "warning",
          category: "scientific",
          objects: [name],
          suggestion: `Molecule "${name}" has no rendered structure marks.`,
        });
      }
    } else if (spec.kind === "incline") {
      issues.push(
        ...checkPhysicsIncline(
          spec.angle,
          spec.forces,
          spec.rise,
          sanitizedSvg,
          proseContext
        )
      );
    } else if (spec.kind === "quadratic") {
      if (
        !Number.isFinite(spec.a) ||
        !Number.isFinite(spec.b) ||
        !Number.isFinite(spec.c)
      ) {
        issues.push({
          code: "MATH_INVALID_COEFFICIENTS",
          severity: "error",
          category: "scientific",
          suggestion: "Quadratic coefficients a, b, c must be finite numbers.",
        });
      }
    } else if (spec.kind === "graph") {
      issues.push(...checkGraphConnectivity(spec.labels, spec.edges));
    }
  } else if (payload.kind === "interactive") {
    const inter = payload.interactive;
    if (inter.kind === "function-plot" && inter.series) {
      for (const s of inter.series) {
        if (!isSafeMathExpression(s.expression)) {
          issues.push({
            code: "UNSAFE_MATH_EXPRESSION",
            severity: "error",
            category: "security",
            objects: [s.id],
            suggestion: `Function series "${s.label}" has an unsafe or malformed math expression "${s.expression}".`,
          });
        }
      }
    }
    if (inter.kind === "physics-sandbox" && inter.physicsModel === "incline") {
      const angleParam = inter.parameters?.find((p) => p.name === "angle");
      if (angleParam && (angleParam.defaultValue <= 0 || angleParam.defaultValue >= 90)) {
        issues.push({
          code: "PHYSICS_INVALID_ANGLE",
          severity: "error",
          category: "scientific",
          suggestion: `Incline default angle ${angleParam.defaultValue}° must be between 0° and 90°.`,
        });
      }
    }
  }

  // Also check any explicit SMILES annotations embedded in SVG or prose
  if (sanitizedSvg) {
    const smilesAttrs = sanitizedSvg.matchAll(/data-smiles\s*=\s*["']([^"']+)["']/gi);
    for (const m of smilesAttrs) {
      issues.push(...validateSmilesString(m[1]));
    }
  }

  return issues;
}

/**
 * Pure TypeScript recursive-descent mathematical expression parser & evaluator.
 * Hardened against prototype pollution, arbitrary code execution, and resource exhaustion.
 */

export const MAX_EXPRESSION_LENGTH = 256;
export const MAX_AST_NODES = 128;
export const MAX_AST_DEPTH = 24;

const FORBIDDEN_IDENTIFIERS = new Set(["__proto__", "constructor", "prototype"]);

const CONSTANTS: Record<string, number> = {
  pi: Math.PI,
  e: Math.E,
};

type MathFn = (...args: number[]) => number;

interface FunctionSpec {
  minArgs: number;
  maxArgs: number;
  fn: MathFn;
}

const FUNCTIONS: Record<string, FunctionSpec> = {
  iflt: { minArgs: 4, maxArgs: 4, fn: (a,b,x,y) => a < b ? x : y },
  atan2: { minArgs: 2, maxArgs: 2, fn: Math.atan2 },
  hypot: { minArgs: 2, maxArgs: 3, fn: Math.hypot },
  cbrt: { minArgs: 1, maxArgs: 1, fn: Math.cbrt },
  sin: { minArgs: 1, maxArgs: 1, fn: (x) => Math.sin(x) },
  cos: { minArgs: 1, maxArgs: 1, fn: (x) => Math.cos(x) },
  tan: { minArgs: 1, maxArgs: 1, fn: (x) => Math.tan(x) },
  asin: { minArgs: 1, maxArgs: 1, fn: (x) => Math.asin(x) },
  acos: { minArgs: 1, maxArgs: 1, fn: (x) => Math.acos(x) },
  atan: { minArgs: 1, maxArgs: 1, fn: (x) => Math.atan(x) },
  sqrt: { minArgs: 1, maxArgs: 1, fn: (x) => Math.sqrt(x) },
  abs: { minArgs: 1, maxArgs: 1, fn: (x) => Math.abs(x) },
  exp: { minArgs: 1, maxArgs: 1, fn: (x) => Math.exp(x) },
  ln: { minArgs: 1, maxArgs: 1, fn: (x) => Math.log(x) },
  log10: { minArgs: 1, maxArgs: 1, fn: (x) => Math.log10(x) },
  floor: { minArgs: 1, maxArgs: 1, fn: (x) => Math.floor(x) },
  ceil: { minArgs: 1, maxArgs: 1, fn: (x) => Math.ceil(x) },
  min: { minArgs: 1, maxArgs: 16, fn: (...args) => Math.min(...args) },
  max: { minArgs: 1, maxArgs: 16, fn: (...args) => Math.max(...args) },
};

export type ExprNode =
  | { type: "number"; value: number }
  | { type: "variable"; name: string }
  | { type: "unary"; op: "-" | "+"; arg: ExprNode }
  | { type: "binary"; op: "+" | "-" | "*" | "/" | "%" | "^"; left: ExprNode; right: ExprNode }
  | { type: "call"; name: string; args: ExprNode[] };

export interface CompiledExpression {
  source: string;
  ast: ExprNode;
  nodeCount: number;
  maxDepth: number;
  variables: string[];
}

type Token =
  | { kind: "number"; value: number; pos: number }
  | { kind: "ident"; value: string; pos: number }
  | { kind: "op"; value: "+" | "-" | "*" | "/" | "%" | "^"; pos: number }
  | { kind: "lparen"; pos: number }
  | { kind: "rparen"; pos: number }
  | { kind: "comma"; pos: number }
  | { kind: "eof"; pos: number };

function tokenize(input: string): Token[] {
  const tokens: Token[] = [];
  let i = 0;
  const len = input.length;

  while (i < len) {
    const ch = input[i];

    if (ch === " " || ch === "\t" || ch === "\n" || ch === "\r") {
      i++;
      continue;
    }

    if (ch === "(") {
      tokens.push({ kind: "lparen", pos: i++ });
      continue;
    }
    if (ch === ")") {
      tokens.push({ kind: "rparen", pos: i++ });
      continue;
    }
    if (ch === ",") {
      tokens.push({ kind: "comma", pos: i++ });
      continue;
    }
    if (ch === "+" || ch === "-" || ch === "*" || ch === "/" || ch === "%" || ch === "^") {
      tokens.push({ kind: "op", value: ch, pos: i++ });
      continue;
    }

    // Number literal (supports decimals and scientific notation like 1.5e-3)
    if ((ch >= "0" && ch <= "9") || (ch === "." && i + 1 < len && input[i + 1] >= "0" && input[i + 1] <= "9")) {
      const start = i;
      let hasDot = false;
      while (i < len) {
        const c = input[i];
        if (c >= "0" && c <= "9") {
          i++;
        } else if (c === "." && !hasDot) {
          hasDot = true;
          i++;
        } else {
          break;
        }
      }
      if (i < len && (input[i] === "e" || input[i] === "E")) {
        const expPos = i;
        i++;
        if (i < len && (input[i] === "+" || input[i] === "-")) {
          i++;
        }
        const digitStart = i;
        while (i < len && input[i] >= "0" && input[i] <= "9") {
          i++;
        }
        if (i === digitStart) {
          throw new Error(`Invalid exponent in number at position ${expPos}`);
        }
      }
      const raw = input.slice(start, i);
      const num = Number(raw);
      if (!Number.isFinite(num)) {
        throw new Error(`Invalid number "${raw}" at position ${start}`);
      }
      tokens.push({ kind: "number", value: num, pos: start });
      continue;
    }

    // Identifier
    if ((ch >= "a" && ch <= "z") || (ch >= "A" && ch <= "Z") || ch === "_") {
      const start = i;
      i++;
      while (i < len) {
        const c = input[i];
        if (
          (c >= "a" && c <= "z") ||
          (c >= "A" && c <= "Z") ||
          (c >= "0" && c <= "9") ||
          c === "_"
        ) {
          i++;
        } else {
          break;
        }
      }
      const ident = input.slice(start, i);
      if (FORBIDDEN_IDENTIFIERS.has(ident)) {
        throw new Error(`Forbidden identifier "${ident}" at position ${start}`);
      }
      tokens.push({ kind: "ident", value: ident, pos: start });
      continue;
    }

    throw new Error(`Unexpected character "${ch}" at position ${i}`);
  }

  tokens.push({ kind: "eof", pos: len });
  return tokens;
}

class Parser {
  private readonly tokens: Token[];
  private pos = 0;
  private nodeCount = 0;
  private maxDepthSeen = 0;
  private readonly variables = new Set<string>();

  constructor(tokens: Token[]) {
    this.tokens = tokens;
  }

  parse(): { ast: ExprNode; nodeCount: number; maxDepth: number; variables: string[] } {
    const ast = this.parseAddSub(1);
    const tok = this.peek();
    if (tok.kind !== "eof") {
      throw new Error(`Unexpected token at position ${tok.pos}`);
    }
    return {
      ast,
      nodeCount: this.nodeCount,
      maxDepth: this.maxDepthSeen,
      variables: Array.from(this.variables),
    };
  }

  private peek(): Token {
    return this.tokens[this.pos];
  }

  private consume(): Token {
    return this.tokens[this.pos++];
  }

  private trackNode(depth: number): void {
    if (depth > MAX_AST_DEPTH) {
      throw new Error(`Expression exceeds maximum nesting depth of ${MAX_AST_DEPTH}`);
    }
    if (depth > this.maxDepthSeen) {
      this.maxDepthSeen = depth;
    }
    this.nodeCount++;
    if (this.nodeCount > MAX_AST_NODES) {
      throw new Error(`Expression exceeds maximum AST node count of ${MAX_AST_NODES}`);
    }
  }

  private parseAddSub(depth: number): ExprNode {
    let left = this.parseMulDiv(depth);
    while (true) {
      const tok = this.peek();
      if (tok.kind === "op" && (tok.value === "+" || tok.value === "-")) {
        this.consume();
        const right = this.parseMulDiv(depth + 1);
        this.trackNode(depth);
        left = { type: "binary", op: tok.value, left, right };
      } else {
        break;
      }
    }
    return left;
  }

  private parseMulDiv(depth: number): ExprNode {
    let left = this.parseUnary(depth);
    while (true) {
      const tok = this.peek();
      if (tok.kind === "op" && (tok.value === "*" || tok.value === "/" || tok.value === "%")) {
        this.consume();
        const right = this.parseUnary(depth + 1);
        this.trackNode(depth);
        left = { type: "binary", op: tok.value, left, right };
      } else {
        break;
      }
    }
    return left;
  }

  private parseUnary(depth: number): ExprNode {
    const tok = this.peek();
    if (tok.kind === "op" && (tok.value === "-" || tok.value === "+")) {
      this.consume();
      const arg = this.parseUnary(depth + 1);
      this.trackNode(depth);
      return { type: "unary", op: tok.value, arg };
    }
    return this.parsePower(depth);
  }

  private parsePower(depth: number): ExprNode {
    const base = this.parsePrimary(depth);
    const tok = this.peek();
    if (tok.kind === "op" && tok.value === "^") {
      this.consume();
      // Right-associative: 2^3^2 = 2^(3^2), and base^-2 is allowed via parseUnary
      const exponent = this.parseUnary(depth + 1);
      this.trackNode(depth);
      return { type: "binary", op: "^", left: base, right: exponent };
    }
    return base;
  }

  private parsePrimary(depth: number): ExprNode {
    const tok = this.peek();

    if (tok.kind === "number") {
      this.consume();
      this.trackNode(depth);
      return { type: "number", value: tok.value };
    }

    if (tok.kind === "lparen") {
      this.consume();
      const inner = this.parseAddSub(depth + 1);
      const closing = this.peek();
      if (closing.kind !== "rparen") {
        throw new Error(`Expected ")" at position ${closing.pos}`);
      }
      this.consume();
      return inner;
    }

    if (tok.kind === "ident") {
      this.consume();
      const name = tok.value;

      if (this.peek().kind === "lparen") {
        const fnSpec = Object.prototype.hasOwnProperty.call(FUNCTIONS, name)
          ? FUNCTIONS[name]
          : undefined;
        if (!fnSpec) {
          throw new Error(`Unknown function "${name}" at position ${tok.pos}`);
        }
        this.consume(); // "("
        const args: ExprNode[] = [];
        if (this.peek().kind !== "rparen") {
          args.push(this.parseAddSub(depth + 1));
          while (this.peek().kind === "comma") {
            this.consume();
            args.push(this.parseAddSub(depth + 1));
          }
        }
        const closing = this.peek();
        if (closing.kind !== "rparen") {
          throw new Error(`Expected ")" after arguments to "${name}" at position ${closing.pos}`);
        }
        this.consume();
        if (args.length < fnSpec.minArgs || args.length > fnSpec.maxArgs) {
          throw new Error(
            `Function "${name}" expects ${fnSpec.minArgs}${
              fnSpec.maxArgs > fnSpec.minArgs ? `-${fnSpec.maxArgs}` : ""
            } argument(s), got ${args.length}`
          );
        }
        this.trackNode(depth);
        return { type: "call", name, args };
      }

      if (Object.prototype.hasOwnProperty.call(CONSTANTS, name)) {
        this.trackNode(depth);
        return { type: "number", value: CONSTANTS[name] };
      }

      this.variables.add(name);
      this.trackNode(depth);
      return { type: "variable", name };
    }

    throw new Error(`Unexpected token at position ${tok.pos}`);
  }
}

/**
 * Parses and validates a mathematical expression into a safe AST.
 */
export function parseExpression(expr: string): CompiledExpression {
  if (typeof expr !== "string") {
    throw new Error("Expression must be a string");
  }
  const trimmed = expr.trim();
  if (trimmed.length === 0) {
    throw new Error("Expression must not be empty");
  }
  if (trimmed.length > MAX_EXPRESSION_LENGTH) {
    throw new Error(`Expression exceeds maximum length of ${MAX_EXPRESSION_LENGTH} characters`);
  }
  for (const forbidden of FORBIDDEN_IDENTIFIERS) {
    if (trimmed.includes(forbidden)) {
      throw new Error(`Forbidden identifier "${forbidden}" in expression`);
    }
  }

  const tokens = tokenize(trimmed);
  const parser = new Parser(tokens);
  const { ast, nodeCount, maxDepth, variables } = parser.parse();

  return {
    source: trimmed,
    ast,
    nodeCount,
    maxDepth,
    variables,
  };
}

function evalNode(node: ExprNode, vars: Record<string, number>): number {
  switch (node.type) {
    case "number":
      return node.value;
    case "variable": {
      if (FORBIDDEN_IDENTIFIERS.has(node.name)) {
        return Number.NaN;
      }
      if (Object.prototype.hasOwnProperty.call(vars, node.name)) {
        const v = vars[node.name];
        return typeof v === "number" ? v : Number.NaN;
      }
      return Number.NaN;
    }
    case "unary": {
      const val = evalNode(node.arg, vars);
      return node.op === "-" ? -val : val;
    }
    case "binary": {
      const l = evalNode(node.left, vars);
      const r = evalNode(node.right, vars);
      switch (node.op) {
        case "+":
          return l + r;
        case "-":
          return l - r;
        case "*":
          return l * r;
        case "/":
          return r === 0 ? Number.NaN : l / r;
        case "%":
          return r === 0 ? Number.NaN : l % r;
        case "^":
          return Math.pow(l, r);
        default: return Number.NaN;
      }
    }
    case "call": {
      const fnSpec = Object.prototype.hasOwnProperty.call(FUNCTIONS, node.name)
        ? FUNCTIONS[node.name]
        : undefined;
      if (!fnSpec) return Number.NaN;
      // Only evaluate the active branch, which may guard a singularity.
      if (node.name === "iflt") {
        const a = evalNode(node.args[0], vars), b = evalNode(node.args[1], vars);
        if (!Number.isFinite(a) || !Number.isFinite(b)) return NaN;
        return evalNode(node.args[a < b ? 2 : 3], vars);
      }
      const evaluatedArgs = node.args.map((a) => evalNode(a, vars));
      return fnSpec.fn(...evaluatedArgs);
    }
  }
}

/**
 * Evaluates a compiled expression against a variable map.
 */
export function evaluateExpression(
  compiled: CompiledExpression,
  vars: Record<string, number>
): number {
  return evalNode(compiled.ast, vars);
}

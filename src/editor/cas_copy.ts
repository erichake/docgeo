import type { Shown } from "../cas_view";
import { SYMBOL } from "../import/cas_formula";
import type { FormulaNode } from "../import/dgp_formula";

// An answer of the computer algebra view (see cas_view.ts) as Maxima or
// Mathematica read it, to be copied: x_A, Subscript[x, A] for the
// coordinates of a free point.

export type CasSyntax = "Maxima" | "Mathematica";

const FUNCTIONS: Record<string, string> = {
    sqrt: "Sqrt",
    abs: "Abs",
    exp: "Exp",
    log: "Log",
    sin: "Sin",
    cos: "Cos",
    tan: "Tan",
    asin: "ArcSin",
    acos: "ArcCos",
    atan: "ArcTan",
    Si: "SinIntegral",
    Ci: "CosIntegral",
    Ei: "ExpIntegralEi",
    erf: "Erf",
};
const MAXIMA: Record<string, string> = {
    Si: "expintegral_si",
    Ci: "expintegral_ci",
    Ei: "expintegral_ei",
};
const PRECEDENCE: Record<string, number> = {
    "==": 0,
    "+": 1,
    "-": 1,
    "*": 2,
    "/": 2,
    "^": 4,
};
const ATOM = 5;
const UNARY = 3;

export function casText(
    answer: {
        node: FormulaNode;
        shown: Shown;
        name?: string;
        variables?: string[];
    },
    syntax: CasSyntax,
): string {
    const m = syntax === "Mathematica";
    const { names, symbols } = answer.shown;
    const call = (fn: string, args: string[]) =>
        m ? `${fn}[${args.join(", ")}]` : `${fn}(${args.join(", ")})`;
    // Letters and digits, `_` too for Maxima: A' is Ap.
    const identifier = (text: string) =>
        text
            .replace(/'/g, "p")
            .replace(m ? /[^\p{L}\p{N}]/gu : /[^\p{L}\p{N}_]/gu, "");
    const name = (text: string): string => {
        const symbol = SYMBOL.exec(text);
        if (symbol) return identifier(names[+symbol[1]]);
        const exact = /^dgs(\d+)$/.exec(text);
        if (!exact)
            return text === "pi" ? (m ? "Pi" : "%pi") : identifier(text);
        const [letter, object] = symbols[+exact[1]];
        if (!letter) return identifier(object);
        return m
            ? `Subscript[${letter}, ${identifier(object)}]`
            : `${letter}_${identifier(object)}`;
    };
    // Its text and the precedence of its operator.
    const write = (node: FormulaNode): [string, number] => {
        const all = (nodes: FormulaNode[]) => nodes.map((n) => write(n)[0]);
        switch (node.kind) {
            case "number": {
                const text = String(Math.abs(node.value)).replace(
                    /e\+?(-?\d+)$/,
                    m ? "*^$1" : "e$1",
                );
                return node.value < 0 ? [`-${text}`, UNARY] : [text, ATOM];
            }
            case "constant": {
                const sqrt = (n: string) => call(m ? "Sqrt" : "sqrt", [n]);
                return [
                    {
                        PI: m ? "Pi" : "%pi",
                        E: m ? "E" : "%e",
                        INFINITY: m ? "Infinity" : "inf",
                        SQRT2: sqrt("2"),
                        SQRT1_2: sqrt("1/2"),
                    }[node.name],
                    ATOM,
                ];
            }
            case "imaginary":
                return [m ? "I" : "%i", ATOM];
            case "identifier":
                return [name(node.name), ATOM];
            case "unary":
                return [`-${operand(node.operand, 2)}`, UNARY];
            case "binary": {
                const p = PRECEDENCE[node.op];
                if (p === undefined) break;
                const op =
                    node.op === "=="
                        ? m
                            ? " == "
                            : " = "
                        : "+-".includes(node.op)
                          ? ` ${node.op} `
                          : node.op;
                // a^b^c is a^(b^c); a - b, a/b don't associate.
                const left = operand(node.left, node.op === "^" ? p + 1 : p);
                const right = operand(
                    node.right,
                    "-/".includes(node.op) ? p + 1 : p,
                );
                return [`${left}${op}${right}`, p];
            }
            case "vector":
                return [
                    m
                        ? `{${all(node.items).join(", ")}}`
                        : `[${all(node.items).join(", ")}]`,
                    ATOM,
                ];
            case "call":
                return [
                    call(
                        (m ? FUNCTIONS : MAXIMA)[node.fn] ?? node.fn,
                        all(node.args),
                    ),
                    ATOM,
                ];
            case "userCall":
                return [call(identifier(node.name), all(node.args)), ATOM];
            case "cas":
                return [call(node.fn, all(node.args)), ATOM];
        }
        return ["?", ATOM];
    };
    const operand = (node: FormulaNode, least: number) => {
        const [text, p] = write(node);
        return p < least ? `(${text})` : text;
    };
    const text = write(answer.node)[0];
    const { name: defined, variables } = answer;
    if (!defined) return text;
    if (!variables) return `${identifier(defined)}${m ? " = " : " : "}${text}`;
    return `${m ? `${identifier(defined)}[${variables.map((v) => `${identifier(v)}_`).join(", ")}]` : call(identifier(defined), variables.map(identifier))} := ${text}`;
}

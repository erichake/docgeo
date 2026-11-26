import { cas } from "./cas";
import { CAS_NAMES, LINE_COMMANDS } from "./import/cas_names";
import type { construction, FigureView } from "./construction";
import { $, type DOMElement } from "./dom";
import { LANG } from "./i18n";
import {
    CAS_DEFINITION,
    casBound,
    odeAnswer,
    casRequest,
    casTree,
    isSolve,
    SYMBOL,
    type CasFunction,
} from "./import/cas_formula";
import {
    exactWriter,
    exactExternal,
    type ExactSymbol,
} from "./import/cas_exact";
import {
    parseCasLine,
    withObjects,
    type FormulaNode,
} from "./import/dgp_formula";
import type { construction_object } from "./objects/construction_object";
import { functionOf } from "./objects/expression_object";
import { point_object } from "./objects/point_object";

// A computer algebra view (see CAS.md), loaded when a figure shown first has
// one: its lines, each computed by Giac, as in GeoGebra's CAS view. The
// objects of the figure a line reads are written by their construction,
// down to its free objects, symbols in an exact line (x_A), approximate
// values in a numeric one, the view's mode or the other for the lines it
// flips (see cas_exact.ts); its other letters are free variables; `$2` reads line 2, `a := …` and
// `f(x) := …` define what the next lines read. Radians, as GeoGebra's.
// `Numeric(e)` computes e numerically, `KeepInput(e)` shows e as typed; a
// text (`"…"`) is shown as such. The commands are named in the language of
// the page, written in English (see cas_names.ts).

$("head").append(
    `<style>.docgeo-cas{position:absolute;overflow:auto;background:linear-gradient(90deg,#f7f8fa 44px,#e5e7eb 0,#e5e7eb 45px,#fff 0) local;color:#1f2937;font:14px system-ui,-apple-system,"Segoe UI",sans-serif}.docgeo-cas>div{display:grid;grid-template-columns:45px 1fr;column-gap:14px;padding-right:14px;border-bottom:1px solid #eceef1}.docgeo-cas>div:hover{background:#fbfcfd}.docgeo-cas>div>span{grid-row:span 2;padding:8px 8px 0 0;background:#f7f8fa;border-right:1px solid #e5e7eb;color:#9ca3af;font:12px/19.5px ui-monospace,SFMono-Regular,Menlo,Consolas,monospace;text-align:end}.docgeo-cas>div>:nth-child(2){padding:8px 0 2px;font:13px/1.5 ui-monospace,SFMono-Regular,Menlo,Consolas,monospace;color:#374151}.docgeo-cas>div>:nth-child(2):last-child{padding-bottom:8px}.docgeo-cas>div>div{overflow-x:auto;overflow-y:hidden}.docgeo-cas>div>div:last-child,.docgeo-cas .katex{white-space:nowrap}.docgeo-cas>div>div:last-child{display:flex;align-items:center;padding:2px 0 9px;min-height:1.2em;color:#111827}.docgeo-cas>div>div:last-child>span{flex:1;min-width:0;overflow-x:auto;overflow-y:hidden}.docgeo-cas>div>div:last-child>i{flex:none;margin-right:.6em;color:#b6bcc6;font:13px/1 system-ui,-apple-system,"Segoe UI",sans-serif}.docgeo-cas>div>div:last-child>i::before{content:"→"}.docgeo-cas>.n>div:last-child>i::before{content:"≈"}.docgeo-cas>.f>div:last-child>i{color:#d97706}.docgeo-cas>.t>span{grid-row:auto}.docgeo-cas>.t>div:nth-child(2){padding-bottom:8px;font:italic 14px system-ui,-apple-system,"Segoe UI",sans-serif;color:#6b7280}.docgeo-cas>.t>div:last-child{display:none}</style>`,
);

interface Line {
    // What the line defines, with its variables if it is a function.
    name?: string;
    variables?: string[];
    // Its formula, null if it doesn't read as one.
    node: FormulaNode | null;
    row: DOMElement;
    // Its answer, after its mode (→ exact, ≈ numeric).
    output: DOMElement;
    mode: DOMElement;
    shown?: string;
}

interface Pane {
    view: FigureView;
    box: DOMElement;
    lines: Line[];
    // The pages of the symbols its lines read, by letter and object: of
    // several, they are shown with their page.
    pages: Map<string, Set<string | undefined>>;
}

const panes = new Map<construction, Pane[]>();

// KaTeX, as the texts load it: its own chunk.
let renderTeX: typeof import("./objects/latex").renderTeX | undefined;
void import("./objects/latex").then((module) => {
    renderTeX = module.renderTeX;
    panes.forEach((_, c) => compute(c));
});

const REFERENCE = /^\$(\d+)$/;
const NAMES = CAS_NAMES[LANG] ?? {};
// A line as typed, its commands named in the language.
const localized = (text: string): string =>
    text.replace(
        /"[^"]*"|(?<![\p{L}\p{N}_.$])(\p{L}+)(?=\s*\()/gu,
        (match, name?: string) => (name && NAMES[name]) || match,
    );
const CONSTANTS: Record<string, "PI" | "INFINITY"> = {
    pi: "PI",
    inf: "INFINITY",
};

export function show(c: construction): void {
    let shown = panes.get(c);
    if (!shown) {
        shown = c.views.filter((view) => view.cas).map((view) => pane(c, view));
        panes.set(c, shown);
        c.updated = () => compute(c);
        compute(c);
    }
    shown.forEach(({ view, box }) => {
        const { style } = view.svg.dom() as SVGElement;
        box.att(
            "style",
            `left:${style.left};top:${style.top};width:${style.width};height:${style.height};box-shadow:${style.boxShadow}`,
        );
    });
}

export function hide(c: construction): void {
    panes.get(c)?.forEach(({ box }) => box.dispose());
    panes.delete(c);
    c.updated = undefined;
}

// Its lines read, under the editor's panels, which come after it.
function pane(c: construction, view: FigureView): Pane {
    const { lines } = view.cas!;
    const definitions = lines.map((text) => CAS_DEFINITION.exec(text));
    const names = new Set([
        ...c.OBJS.V.map(({ name }) => name),
        ...definitions.flatMap((definition) =>
            definition ? [definition[1]] : [],
        ),
    ]);
    const box = $.create("div").cls("docgeo-cas");
    document.body.prepend(box.dom());
    const pane = {
        view,
        box,
        pages: new Map<string, Set<string | undefined>>(),
        lines: lines.map((text, k): Line => {
            const definition = definitions[k];
            let node: FormulaNode | null;
            try {
                node = withObjects(names, () =>
                    parseCasLine(definition ? definition[3] : text),
                );
            } catch {
                node = null;
            }
            const output = $.create("span");
            const mode = $.create("i");
            const row = $.create("div").add(
                $.create("span").text(String(k + 1)),
                $.create("div").text(
                    node?.kind === "string" ? node.value : localized(text),
                ),
                $.create("div").add(mode, output),
            );
            if (node?.kind === "string") row.cls("t");
            box.add(row);
            return {
                name: definition?.[1],
                variables: definition?.[2]
                    ?.split(",")
                    .map((variable) => variable.trim()),
                node,
                row,
                output,
                mode,
            };
        }),
    };
    c.dgpad.casShown?.(box.dom() as HTMLElement, view);
    return pane;
}

// The sites of a line's forms (see compute), each read apart.
const sites = new WeakMap<object, object[]>();
const siteOf = (site: object, j: number): object =>
    (sites.get(site) ?? sites.set(site, [{}, {}, {}]).get(site)!)[j];

// Each figure's, the same at each computation: a new one would wait for
// each pending answer, and each answer would compute the view again as many
// times as it was computed, twice as many at each answer.
const refreshes = new WeakMap<construction, () => void>();

// Each line's request built, its answer read, shown if it changed.
function compute(c: construction): void {
    let refresh = refreshes.get(c);
    if (!refresh) refreshes.set(c, (refresh = () => compute(c)));
    const objects = {
        get: (name: string) => c.getObj(name),
    } as Map<string, construction_object>;
    const figureFunction = functionOf(objects, () => c.formulaView());
    panes.get(c)?.forEach((pane) => {
        const {
            numeric = false,
            flipped = [],
            digits: decimals = 2,
        } = pane.view.cas!;
        const values = new Map<string, FormulaNode>();
        const functions = new Map<string, CasFunction>();
        const casFunction = (name: string) =>
            functions.get(name) ?? figureFunction(name);
        const trees: (FormulaNode | null)[] = [];
        let homonyms = false;
        const pagesOf = ([letter, object]: ExactSymbol) =>
            pane.pages.get(`${letter} ${object}`);
        const requests: string[] = [];
        // `Numeric(…)` or `KeepInput(…)`, unless the view or the figure
        // defines a function of this name.
        const lineCommand = (node: FormulaNode) =>
            node.kind === "userCall" &&
            LINE_COMMANDS.includes(node.name) &&
            node.args.length &&
            !casFunction(node.name)
                ? node
                : null;
        pane.lines.forEach((line, k) => {
            const command = line.node && lineCommand(line.node);
            const kept = command?.name === "KeepInput";
            const node = line.node && read(line.node, line.variables, k);
            trees.push(node);
            if (node?.kind === "string") return;
            if (line.name && node)
                if (line.variables)
                    functions.set(line.name, {
                        node,
                        variables: line.variables,
                        value: () => null,
                        functionOf: casFunction,
                    });
                else values.set(line.name, node);
            const lineNumeric = numeric !== flipped.includes(k);
            // The unknowns of Solve, the index of Sum…, even an object's
            // name.
            const unknowns = new Set(node ? bound(node) : []);
            // The line computed exactly or numerically, read at a site of
            // its own.
            const attempt = (numeric: boolean, site: object) => {
                const writer = exactWriter(c, numeric);
                const built =
                    kept || !node
                        ? null
                        : casRequest(node, false, casFunction, (part) =>
                              part.kind === "identifier" &&
                              unknowns.has(part.name)
                                  ? undefined
                                  : writer.value(part),
                          );
                writer.symbols.forEach((symbol) => {
                    const pages = pagesOf(symbol) ?? new Set();
                    pane.pages.set(`${symbol[0]} ${symbol[1]}`, pages);
                    if (pages.size && !pages.has(symbol[2])) homonyms = true;
                    pages.add(symbol[2]);
                });
                // Its normal, gathered and simplified forms, each asked
                // apart, so that one failing leaves the others: the shortest
                // of those read, as GeoGebra shows the shorter of the first
                // two (√3 for √12 - √3, (x + 1)^2 kept).
                const forms = !built
                    ? []
                    : node!.kind === "cas"
                      ? [built.request]
                      : ["regroup(normal(%))", "regroup(%)", "simplify(%)"].map(
                            (form) => form.replace("%", () => built.request),
                        );
                // Approximate, as `Numeric(…)`, to the digits it asks for
                // if any.
                const digits = command?.args[1];
                const asked = forms.map((form) =>
                    command || numeric
                        ? `evalf(${form}${digits?.kind === "number" && Number.isInteger(digits.value) && digits.value > 0 ? `,${digits.value}` : ""})`
                        : form,
                );
                requests.push(...asked);
                const read = asked.map((request, j) =>
                    cas.read(siteOf(site, j), request, refresh),
                );
                const parameters =
                    built?.parameters.map(({ node }) =>
                        node.kind === "identifier" ? node.name : "?",
                    ) ?? [];
                let answer: string | null | undefined =
                    built && read.includes(undefined) ? undefined : null;
                let names = parameters;
                let tree: FormulaNode | null = null;
                if (answer === null)
                    for (const text of read) {
                        if (typeof text !== "string") continue;
                        // Integers too long for a number, symbols shown by
                        // their digits.
                        const all = [...parameters];
                        const exact = (
                            built!.constants
                                ? odeAnswer(text, built!.constants)
                                : text
                        ).replace(
                            /(?<![\w.])\d{16,}(?![\w.])/g,
                            (digits) => `dg${all.push(digits) - 1}`,
                        );
                        const read = casTree(
                            exact,
                            new Set([
                                ...built!.read,
                                ...all.map((_, k) => `dg${k}`),
                                ...writer.symbols.map((_, k) => `dgs${k}`),
                            ]),
                            false,
                        );
                        if (read && (!tree || text.length < answer!.length)) {
                            tree = read;
                            names = all;
                            answer = text;
                        }
                    }
                // Solve's and SolveODE's solutions shown as equations, as
                // GeoGebra's.
                const solved =
                    !kept &&
                    node?.kind === "cas" &&
                    /Solve(ODE)?$/.test(node.fn) &&
                    built?.unknowns;
                const equation = (
                    k: number,
                    value: FormulaNode,
                ): FormulaNode => ({
                    kind: "binary",
                    op: "==",
                    left: { kind: "identifier", name: (solved as string[])[k] },
                    right: value,
                });
                const shown: Shown = kept
                    ? {
                          names: [],
                          symbols: [],
                          numeric: false,
                          digits: decimals,
                      }
                    : {
                          names,
                          symbols: writer.symbols.map((symbol) =>
                              symbol[2] && pagesOf(symbol)!.size > 1
                                  ? [symbol[0], `${symbol[2]}!${symbol[1]}`]
                                  : symbol,
                          ),
                          numeric:
                              !command && (numeric || writer.approximate()),
                          digits: decimals,
                      };
                let display = kept ? command.args[0] : tree || null;
                if (solved && display?.kind === "vector")
                    display = {
                        kind: "vector",
                        items: display.items.map((item) =>
                            item.kind === "vector" &&
                            item.items.length === solved.length
                                ? {
                                      kind: "vector",
                                      items: item.items.map((value, k) =>
                                          equation(k, value),
                                      ),
                                  }
                                : equation(0, item),
                        ),
                    };
                else if (solved && display && built!.constants)
                    display = equation(0, display);
                const point = (part: FormulaNode) =>
                    part.kind === "vector"
                        ? `\\left(${part.items.map((item) => texOf(item, shown)).join(", ")}\\right)`
                        : texOf(part, shown);
                const roots = (part: FormulaNode | null) =>
                    part?.kind === "cas" && part.fn === "Root";
                const tex = !display
                    ? answer === undefined
                        ? ""
                        : "?"
                    : // The points of Root, one of them.
                      !kept && roots(node) && display.kind === "vector"
                      ? braces(display.items.map(point))
                      : !kept && node?.kind === "index" && roots(node.target)
                        ? point(display)
                        : display.kind === "vector" &&
                            ((node?.kind === "identifier" &&
                                c.getObj(node.name) instanceof point_object) ||
                                (node?.kind === "external" &&
                                    exactExternal(node.page, node.name)?.point))
                          ? point(display)
                          : texOf(display, shown);
                return {
                    built,
                    answer,
                    display,
                    shown,
                    approximate: writer.approximate(),
                    tex:
                        line.name && display
                            ? `${name(line.name)}${line.variables ? `(${line.variables.map(name).join(", ")})` : ""} := ${tex}`
                            : tex,
                };
            };
            const exact = attempt(lineNumeric, line);
            let result = exact;
            // Too long or too hard for Giac exactly: numerically.
            const forced =
                !lineNumeric &&
                !command &&
                !!result.built &&
                (exact.answer === null ||
                    exact.tex.length > TOO_LONG ||
                    // Of symbols, none for what Giac can't solve.
                    (node?.kind === "cas" &&
                        isSolve(node.fn) &&
                        exact.shown.symbols.length > 0 &&
                        exact.display?.kind === "vector" &&
                        !exact.display.items.length));
            if (forced) result = attempt(true, line.mode);
            const { display, shown, tex } = result;
            if (display)
                answers.set(line.row.dom(), {
                    node: display,
                    shown,
                    tex,
                    name: line.name,
                    variables: line.variables,
                    // Too long to be shown, but copied.
                    exact:
                        forced && exact.display
                            ? {
                                  node: exact.display,
                                  shown: exact.shown,
                                  tex: exact.tex,
                              }
                            : undefined,
                });
            else answers.delete(line.row.dom());
            line.row
                .toggleClass("n", lineNumeric || !!command || forced)
                .toggleClass(
                    "f",
                    forced || (!lineNumeric && !command && result.approximate),
                )
                .toggleClass("x", forced);
            if (renderTeX && tex !== line.shown) {
                line.shown = tex;
                line.output.inner(tex && renderTeX(`\\displaystyle ${tex}`)[0]);
            }
        });
        pane.view.cas!.requests = requests;
        // Symbols first shown without their page.
        if (homonyms) refresh();

        // `$n` the tree of line n before it, a name defined before by its
        // value, but a function's variables. Null if it reads a line after
        // it.
        function read(
            node: FormulaNode,
            bound: string[] = [],
            k: number,
        ): FormulaNode | null {
            const command = lineCommand(node);
            if (command) return read(command.args[0], bound, k);
            if (node.kind === "identifier") {
                const reference = REFERENCE.exec(node.name);
                if (reference) {
                    const n = +reference[1] - 1;
                    return n < k ? trees[n] : null;
                }
                // As typed in GeoGebra.
                const constant = CONSTANTS[node.name];
                if (constant && !c.getObj(node.name) && !values.has(node.name))
                    return { kind: "constant", name: constant };
                return (
                    (!bound.includes(node.name) && values.get(node.name)) ||
                    node
                );
            }
            // `L(1, 2)`, an item of a list the view defines, or of a line's
            // (`$3(1)`), counted from 1, as GeoGebra's.
            const reference =
                node.kind === "userCall" && REFERENCE.exec(node.name);
            const list =
                node.kind === "userCall" &&
                !casFunction(node.name) &&
                (reference
                    ? +reference[1] - 1 < k && trees[+reference[1] - 1]
                    : !bound.includes(node.name) && values.get(node.name));
            if (list)
                return (
                    node as { args: FormulaNode[] }
                ).args.reduce<FormulaNode | null>((target, arg) => {
                    const index = read(arg, bound, k);
                    return (
                        target &&
                        index && {
                            kind: "index",
                            target,
                            index: {
                                kind: "binary",
                                op: "-",
                                left: index,
                                right: { kind: "number", value: 1 },
                            },
                        }
                    );
                }, list);
            if (node.kind === "cas")
                bound = [...bound, ...(casBound(node) ?? [])];
            const copy: Record<string, unknown> =
                node.kind === "userCall" &&
                node.name === "ln" &&
                !casFunction("ln")
                    ? { kind: "call", fn: "log", args: node.args }
                    : { ...node };
            for (const [key, value] of Object.entries(copy)) {
                const parts = Array.isArray(value) ? value : [value];
                if (!parts.some(isNode)) continue;
                const mapped = parts.map((part) =>
                    isNode(part) ? read(part, bound, k) : part,
                );
                if (mapped.includes(null)) return null;
                copy[key] = Array.isArray(value) ? mapped : mapped[0];
            }
            return copy as FormulaNode;
        }
    });
}

const isNode = (value: unknown): value is FormulaNode =>
    typeof (value as FormulaNode | null)?.kind === "string";

// What the commands of a formula bind (see casBound).
const bound = (node: FormulaNode): string[] => [
    ...((node.kind === "cas" && casBound(node)) || []),
    ...Object.values(node).flatMap((value) =>
        (Array.isArray(value) ? value : [value]).filter(isNode).flatMap(bound),
    ),
];

export const EXACT = /^dgs(\d+)$/;
// The TeX of an exact answer at most, else computed numerically.
const TOO_LONG = 1200;

const braces = (items: string[]): string =>
    `\\left\\{${items.join(", ")}\\right\\}`;

const name = (text: string): string =>
    text.length > 1 && !/^\d+$/.test(text)
        ? `\\mathrm{${text.replace(/[^\p{L}\p{M}\p{N}_'!.]/gu, "\\ ").replace(/_/g, "\\_")}}`
        : text.replace(/_/g, "\\_");

const FUNCTIONS: Record<string, string> = {
    log: "\\ln",
    sin: "\\sin",
    cos: "\\cos",
    tan: "\\tan",
    asin: "\\arcsin",
    acos: "\\arccos",
    atan: "\\arctan",
};

const product = (left: FormulaNode, right: FormulaNode): FormulaNode =>
    left.kind === "number" && left.value === 1
        ? right
        : { kind: "binary", op: "*", left, right };

// A product's numerator and denominator, its divisions gathered.
function fraction(node: FormulaNode): [FormulaNode, FormulaNode | null] {
    if (node.kind !== "binary" || !"*/".includes(node.op)) return [node, null];
    const [numerator, denominator] = fraction(node.left);
    return node.op === "/"
        ? [
              numerator,
              denominator ? product(denominator, node.right) : node.right,
          ]
        : [denominator ? product(numerator, node.right) : node, denominator];
}

// The names of the symbols an answer reads (`dg<n>`, `dgs<n>`), and
// whether its numbers are approximate, shown to `digits` decimals.
export interface Shown {
    names: string[];
    symbols: ExactSymbol[];
    numeric: boolean;
    digits: number;
}

// Each line's answer as shown, its row's, which the editor copies.
interface Answer {
    node: FormulaNode;
    shown: Shown;
    tex: string;
}
export const answers = new WeakMap<
    Element,
    Answer & { name?: string; variables?: string[]; exact?: Answer }
>();

// As GeoGebra shows it: 2x, fractions, roots, lists in braces.
function texOf(node: FormulaNode, shown: Shown): string {
    const tex = (part: FormulaNode) => texOf(part, shown);
    // In parentheses where an operator binds tighter.
    const operand = (part: FormulaNode, sums: boolean, products = false) =>
        (part.kind === "binary" &&
            ((sums && /^[-+]|==$/.test(part.op)) ||
                (products && "*/".includes(part.op)))) ||
        (part.kind === "unary" && products)
            ? `\\left(${tex(part)}\\right)`
            : tex(part);
    switch (node.kind) {
        case "number": {
            const { value } = node;
            const rounded =
                shown.numeric && !Number.isInteger(value)
                    ? +value.toFixed(shown.digits)
                    : value;
            return String(rounded).replace(/e\+?(-?\d+)$/, " \\cdot 10^{$1}");
        }
        case "constant":
            return node.name === "PI"
                ? "\\pi"
                : node.name === "E"
                  ? "e"
                  : node.name === "INFINITY"
                    ? "\\infty"
                    : `\\sqrt{${node.name === "SQRT2" ? 2 : "\\frac{1}{2}"}}`;
        case "imaginary":
            return "i";
        case "identifier": {
            if (node.name === "pi") return "\\pi";
            const symbol = SYMBOL.exec(node.name);
            if (symbol) return name(shown.names[+symbol[1]]);
            const exact = EXACT.exec(node.name);
            if (!exact) return name(node.name);
            const [letter, object] = shown.symbols[+exact[1]];
            return letter ? `${letter}_{${name(object)}}` : name(object);
        }
        case "unary":
            return `-${operand(node.operand, true)}`;
        case "binary": {
            const { op, left, right } = node;
            if (op === "==") return `${tex(left)} = ${tex(right)}`;
            // Giac's 1/2*h/n, h/(2n).
            if (op === "/") {
                const [numerator, denominator] = fraction(node);
                // -31/50, Giac's, shown before the fraction.
                const opposite: FormulaNode | null =
                    numerator.kind === "unary" && numerator.op === "-"
                        ? numerator.operand
                        : numerator.kind === "number" && numerator.value < 0
                          ? { kind: "number", value: -numerator.value }
                          : null;
                return `${opposite ? "-" : ""}\\frac{${tex(opposite ?? numerator)}}{${tex(denominator!)}}`;
            }
            if (op === "^")
                return `${
                    left.kind === "identifier" ||
                    left.kind === "constant" ||
                    (left.kind === "number" && left.value >= 0)
                        ? tex(left)
                        : `\\left(${tex(left)}\\right)`
                }^{${tex(right)}}`;
            if (op === "+") {
                const sum = tex(right);
                return `${tex(left)} ${sum.startsWith("-") ? "" : "+ "}${sum}`;
            }
            if (op === "-") return `${tex(left)} - ${operand(right, true)}`;
            const factor = operand(right, true, right.kind === "unary");
            return `${operand(left, true)}${/^\d/.test(factor) ? " \\cdot " : " "}${factor}`;
        }
        case "vector":
            return braces(node.items.map(tex));
        // As typed, a line's input kept.
        case "userCall":
        case "cas":
            return `${name(node.kind === "cas" ? (NAMES[node.fn] ?? node.fn) : node.name)}\\left(${node.args.map(tex).join(", ")}\\right)`;
        case "call": {
            const arg = tex(node.args[0]);
            if (node.fn === "sqrt") return `\\sqrt{${arg}}`;
            if (node.fn === "abs") return `\\left|${arg}\\right|`;
            if (node.fn === "exp") return `e^{${arg}}`;
            return `${FUNCTIONS[node.fn] ?? name(node.fn)}\\left(${arg}\\right)`;
        }
    }
    return "?";
}

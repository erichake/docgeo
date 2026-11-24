import type { construction } from "../construction";
import type { construction_object } from "../objects/construction_object";
import type { circle1_radius } from "../objects/circle1_object";
import {
    callFunction,
    expression_object,
    functionOf,
    type ExpressionProgram,
} from "../objects/expression_object";
import type { formula_point_object } from "../objects/formula_point_object";
import type { polygon_object } from "../objects/polygon_object";
import { casRequest, rational } from "./cas_formula";
import {
    evaluateValue,
    formulaIdentifiers,
    type FormulaNode,
    type Program,
    type ScriptValue,
} from "./dgp_formula";
import { point_object } from "../objects/point_object";
import { computedPage, inPage } from "../workbook";

// The objects a line of a computer algebra view reads (see CAS.md, « Exact
// et numérique »), written by their construction down to the free ones:
// free points, sliders, and the parameter k of a point on a line or a
// circle, symbols `dgs<n>` in an exact line, their values, approximate, in
// a numeric one. What it doesn't know is written by its value, approximate.

// A number written for Giac, and its value now, which chooses between the
// points of an intersection and checks a point written against the figure's;
// true if approximate, then written by its value: a float makes Giac's
// result approximate anyway, and a construction written out in full, long
// and deeply nested, crashes it.
type N = [string, number, boolean?];
type P = [N, N];
// A point, a line by a point and its direction, or a circle by its center
// and its squared radius.
type Shape = P | { p: P; d: P } | { c: P; r: N };

const UNKNOWN = new Error("Not written by its construction");

const num = (v: number): N => [rational(+v.toPrecision(15)), v];
// Approximate for Giac: 4.0, not 4.
const float = (v: number): string => {
    const text = Number.isInteger(v) ? `${v}.0` : String(v);
    return v < 0 ? `(${text})` : text;
};
const rough = (v: number): N => [float(v), v, true];
// In parentheses but a name, a number or a float written for a negative one.
const atom = (text: string) =>
    /^[\w.]+$|^\(-[\d.e+-]+\)$/.test(text) ? text : `(${text})`;
const op = (a: N, o: string, b: N, v: number): N =>
    a[2] || b[2] ? rough(v) : [`${atom(a[0])}${o}${atom(b[0])}`, v];
const add = (a: N, b: N) => op(a, "+", b, a[1] + b[1]);
const sub = (a: N, b: N) => op(a, "-", b, a[1] - b[1]);
const mul = (a: N, b: N) => op(a, "*", b, a[1] * b[1]);
const div = (a: N, b: N) => op(a, "/", b, a[1] / b[1]);
const neg = (a: N): N => (a[2] ? rough(-a[1]) : [`-${atom(a[0])}`, -a[1]]);
const fn = (name: "sqrt" | "cos" | "sin", a: N): N =>
    a[2] ? rough(Math[name](a[1])) : [`${name}(${a[0]})`, Math[name](a[1])];
const plus = (a: P, b: P): P => [add(a[0], b[0]), add(a[1], b[1])];
const minus = (a: P, b: P): P => [sub(a[0], b[0]), sub(a[1], b[1])];
const times = (k: N, a: P): P => [mul(k, a[0]), mul(k, a[1])];
const dot = (u: P, v: P) => add(mul(u[0], v[0]), mul(u[1], v[1]));
const cross = (u: P, v: P) => sub(mul(u[0], v[1]), mul(u[1], v[0]));
const normal = ([x, y]: P): P => [neg(y), x];
const half = (a: P, b: P) => times(num(0.5), plus(a, b));
const circumcenter = (a: P, b: P, c: P): P => {
    const [u, v] = [minus(b, a), minus(c, a)];
    const d = mul(num(2), cross(u, v));
    const [uu, vv] = [dot(u, u), dot(v, v)];
    return plus(a, [
        div(sub(mul(v[1], uu), mul(u[1], vv)), d),
        div(sub(mul(u[0], vv), mul(v[0], uu)), d),
    ]);
};

// The formula a program is, if it is one.
const only = ({ body }: Program): FormulaNode => {
    const [statement] = body;
    if (body.length > 1 || statement?.kind !== "expression") throw UNKNOWN;
    return statement.node;
};

const coords = (o: construction_object) =>
    (o as unknown as { coords: number[] }).coords;
const parts = (o: construction_object) =>
    o.dgo({
        index: (x) => x as never,
        image: (url) => url,
        screen: (position) => position,
    }) as [string, construction_object[]];

// Each symbol `dgs<n>`: its letter (x, y, k, none for a slider), the name
// of its object, and of the object's page, if it isn't the page shown.
export type ExactSymbol = [string, string, string?];

// An object of another page of the workbook, written by its construction
// there, as long as the page doesn't change; null if it can't be read.
interface External {
    text: string | null | undefined;
    symbols: ExactSymbol[];
    approximate: boolean;
    point: boolean;
}
const externals = new WeakMap<object, Map<string, External>>();

export function exactExternal(page: string, name: string): External | null {
    const computed = computedPage(page, name);
    if (!computed || computed.values.get(name) == null) return null;
    let known = externals.get(computed);
    if (!known) externals.set(computed, (known = new Map()));
    let read = known.get(name);
    if (!read) {
        read = inPage(page, (c): External => {
            const writer = exactWriter(c, false);
            const text = writer.value({ kind: "identifier", name });
            return {
                text,
                symbols: writer.symbols.map(([letter, object, other]) => [
                    letter,
                    object,
                    other ?? page,
                ]),
                approximate: writer.approximate(),
                point: c.getObj(name) instanceof point_object,
            };
        });
        known.set(name, read);
    }
    return read;
}

export function exactWriter(c: construction, numeric: boolean) {
    const symbols: ExactSymbol[] = [];
    // The values written so far.
    let approximations = 0;
    const shapes = new Map<construction_object, Shape>();
    const view = () => c.formulaView();

    const free = (letter: string, o: construction_object, v: number): N => {
        if (numeric) {
            approximations++;
            return rough(v);
        }
        return [symbol([letter, o.name]), v];
    };
    const symbol = (read: ExactSymbol): string => {
        const k = symbols.findIndex((known) =>
            [0, 1, 2].every((part) => known[part] === read[part]),
        );
        return `dgs${k < 0 ? symbols.push(read) - 1 : k}`;
    };
    const values = (v: ScriptValue | null): string | null => {
        if (typeof v === "number") {
            approximations++;
            return Number.isFinite(v) ? float(v) : null;
        }
        if (!Array.isArray(v) || !v.length) return null;
        const items = v.map(values);
        return items.includes(null) ? null : `[${items.join(",")}]`;
    };

    const shape = (o: construction_object): Shape => {
        let s = shapes.get(o);
        if (!s) {
            s = build(o);
            if (Array.isArray(s)) {
                const [x, y] = coords(o);
                if (
                    !(
                        Math.hypot(s[0][1] - x, s[1][1] - y) <=
                        1e-9 * (1 + Math.hypot(x, y))
                    )
                )
                    throw UNKNOWN;
            }
            shapes.set(o, s);
        }
        return s;
    };
    const point = (o: construction_object): P => {
        const s = shape(o);
        if (!Array.isArray(s)) throw UNKNOWN;
        return s;
    };
    const line = (o: construction_object) => {
        const s = shape(o);
        if (!("d" in s)) throw UNKNOWN;
        return s;
    };
    const circle = (o: construction_object) => {
        const s = shape(o);
        if (!("r" in s)) throw UNKNOWN;
        return s;
    };

    // Of two lines, or of a line or a circle and a circle: the point nearest
    // the figure's.
    const intersection = (
        o: construction_object,
        a: construction_object,
        b: construction_object,
    ): P => {
        const [s, t] = [a, b].map(shape);
        if (Array.isArray(s) || Array.isArray(t)) throw UNKNOWN;
        if ("d" in s && "d" in t)
            return plus(
                s.p,
                times(div(cross(minus(t.p, s.p), t.d), cross(s.d, t.d)), s.d),
            );
        const round = ("d" in s ? t : s) as { c: P; r: N };
        let l = "d" in s ? s : "d" in t ? t : null;
        if (!l) {
            // Two circles: the first and their radical axis.
            const other = t as { c: P; r: N };
            const e = minus(other.c, round.c);
            const ee = dot(e, e);
            l = {
                p: plus(
                    round.c,
                    times(
                        div(add(sub(round.r, other.r), ee), mul(num(2), ee)),
                        e,
                    ),
                ),
                d: normal(e),
            };
        }
        const { p, d } = l;
        const w = minus(p, round.c);
        const [A, B] = [dot(d, d), dot(d, w)];
        const root = fn(
            "sqrt",
            sub(mul(B, B), mul(A, sub(dot(w, w), round.r))),
        );
        const [m, n] = [add, sub].map((f) =>
            plus(p, times(div(f(neg(B), root), A), d)),
        );
        const [x, y] = coords(o);
        const gap = (q: P) => Math.hypot(q[0][1] - x, q[1][1] - y);
        return gap(m) <= gap(n) ? m : n;
    };

    const build = (o: construction_object): Shape => {
        if (c.space) throw UNKNOWN;
        // A polygon's vertex is its point.
        const { reference } = o;
        if (reference?.kind === "vertex")
            return point(
                (reference.owner as polygon_object).points[reference.rank - 1],
            );
        const [tag, args] = parts(o);
        const [a, b, k] = args;
        const ends = () => (b ? [a, b] : parts(a)[1]).map(point);
        switch (tag) {
            case "Pt": {
                const [x, y] = coords(o);
                return [free("x", o, x), free("y", o, y)];
            }
            case "Fix": {
                const [x, y] = coords(o);
                return [num(x), num(y)];
            }
            case "Fp": {
                const { formula, refs } = o as unknown as formula_point_object;
                const count = approximations;
                const text = write(only(formula), refs);
                const [x, y] = coords(o);
                return approximations > count
                    ? [rough(x), rough(y)]
                    : [
                          [`(${text})[0]`, x],
                          [`(${text})[1]`, y],
                      ];
            }
            // M = A + k AB on a line, M = O + r (cos k, sin k) on a circle.
            case "On": {
                const s = shape(a);
                const [x, y] = coords(o);
                if (Array.isArray(s)) throw UNKNOWN;
                if ("d" in s) {
                    const [u, v] = [s.d[0][1], s.d[1][1]];
                    return plus(
                        s.p,
                        times(
                            free(
                                "k",
                                o,
                                ((x - s.p[0][1]) * u + (y - s.p[1][1]) * v) /
                                    (u * u + v * v),
                            ),
                            s.d,
                        ),
                    );
                }
                const t = free(
                    "k",
                    o,
                    Math.atan2(y - s.c[1][1], x - s.c[0][1]),
                );
                return plus(
                    s.c,
                    times(fn("sqrt", s.r), [fn("cos", t), fn("sin", t)]),
                );
            }
            case "Mid": {
                const [p, q] = ends();
                return half(p, q);
            }
            case "Sym":
                return minus(plus(point(a), point(a)), point(b));
            case "Ctr":
                return circle(a).c;
            case "Int":
                return intersection(o, a, b);
            case "Refl": {
                const { p, d } = line(a);
                const q = point(b);
                const foot = plus(
                    p,
                    times(div(dot(minus(q, p), d), dot(d, d)), d),
                );
                return minus(plus(foot, foot), q);
            }
            case "TC": {
                const [p, q, r] = [a, b, k].map(point);
                const sum = plus(plus(p, q), r);
                const kind = args[3] as unknown as number;
                if (kind === 2)
                    return [div(sum[0], num(3)), div(sum[1], num(3))];
                if (kind < 3 || kind > 5) throw UNKNOWN;
                const center = circumcenter(p, q, r);
                return kind === 3
                    ? center
                    : kind === 4
                      ? minus(sum, plus(center, center))
                      : half(sum, times(num(-1), center));
            }
            case "Line":
            case "Seg":
            case "Ray": {
                const [p, q] = ends();
                return { p, d: minus(q, p) };
            }
            case "Par":
                return { p: point(b), d: line(a).d };
            case "Perp":
                return { p: point(b), d: normal(line(a).d) };
            case "Med": {
                const [p, q] = ends();
                return { p: half(p, q), d: normal(minus(q, p)) };
            }
            case "Cir": {
                const u = minus(point(b), point(a));
                return { c: point(a), r: dot(u, u) };
            }
            case "C1": {
                if (k) throw UNKNOWN;
                const { radius, R } = o as unknown as {
                    radius: circle1_radius;
                    R: number;
                };
                const count = approximations;
                const r: N =
                    typeof radius === "number"
                        ? num(radius)
                        : [write(radius.formula, radius.refs), R];
                if (approximations > count) r[2] = true;
                return { c: point(a), r: mul(r, r) };
            }
            case "C3": {
                const u = minus(point(a), point(b));
                return { c: point(k), r: dot(u, u) };
            }
            case "C3p": {
                const [p, q, r] = [a, b, k].map(point);
                const center = circumcenter(p, q, r);
                const u = minus(center, p);
                return { c: center, r: dot(u, u) };
            }
        }
        throw UNKNOWN;
    };

    // A formula of the objects `refs` names, read by `read`.
    const write = (
        node: FormulaNode,
        refs: Map<string, construction_object>,
        read = (part: FormulaNode) => value(part, refs) ?? null,
    ): string => {
        const built = casRequest(
            node,
            view().degrees,
            functionOf(refs, view),
            read,
        );
        if (!built) throw UNKNOWN;
        return built.request;
    };

    // An expression computed by a formula, but of the points or lists that
    // Giac may not compute as the figure does (A*B).
    const computed = ({ program, refs }: ExpressionProgram): string => {
        const node = only(program);
        const names = formulaIdentifiers(node);
        if (["x", "y", "z", "t"].some((name) => names.has(name))) throw UNKNOWN;
        return write(node, refs, (part) => {
            const text = value(part, refs) ?? null;
            if (part !== node && text?.startsWith("[")) throw UNKNOWN;
            return text;
        });
    };

    const object = (o: construction_object): string | null => {
        if (numeric) return values(o.scriptValue(c.space));
        try {
            if (o instanceof expression_object) {
                if (o.formula && !o.formula.variables.length)
                    return write(o.formula.node, o.formula.refs);
                if (o.program) return computed(o.program);
                if (!o.formula && typeof o.value === "number")
                    return o.isCursor
                        ? free("", o, o.value)[0]
                        : num(o.value)[0];
            } else {
                const s = shape(o);
                if (Array.isArray(s)) return `[${s[0][0]},${s[1][0]}]`;
            }
        } catch (error) {
            if (error !== UNKNOWN) throw error;
        }
        return values(o.scriptValue(c.space));
    };

    // A part of a line that Giac doesn't read (see casRequest): an object,
    // a coordinate of a point, or else its value. Undefined for a name that
    // isn't an object's, a free variable.
    const value = (
        part: FormulaNode,
        refs?: Map<string, construction_object>,
    ): string | null | undefined => {
        const objectOf = (name: string) =>
            refs ? refs.get(name) : c.getObj(name);
        if (part.kind === "identifier") {
            const o = objectOf(part.name);
            return o && object(o);
        }
        if (part.kind === "call" && (part.fn === "x" || part.fn === "y")) {
            const target = value(part.args[0], refs);
            return target && `(${target})[${+(part.fn === "y")}]`;
        }
        if (part.kind === "external" && !numeric) {
            const read = exactExternal(part.page, part.name);
            if (read?.text) {
                if (read.approximate) approximations++;
                return read.text.replace(/dgs(\d+)/g, (_, k) =>
                    symbol(read.symbols[+k]),
                );
            }
        }
        // L(1, 2), an item of a list, counted from 1.
        if (
            part.kind === "userCall" &&
            part.args.length &&
            part.args.every((arg) => arg.kind === "number" && arg.value > 0)
        ) {
            const list = value({ kind: "identifier", name: part.name }, refs);
            if (list?.startsWith("["))
                return part.args.reduce(
                    (text, arg) =>
                        `${text}[${(arg as { value: number }).value - 1}]`,
                    `(${list})`,
                );
        }
        return values(
            evaluateValue(part, {
                resolveIdentifier: (name) =>
                    objectOf(name)?.scriptValue(c.space) ?? null,
                callFunction: (name, args, derivatives) =>
                    callFunction(
                        refs ??
                            ({ get: objectOf } as Map<
                                string,
                                construction_object
                            >),
                        name,
                        args,
                        view,
                        derivatives,
                    ),
                view,
            }),
        );
    };

    return { value, symbols, approximate: () => approximations > 0 };
}

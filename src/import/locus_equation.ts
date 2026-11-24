import type { algebraic_object } from "../objects/algebraic_object";
import type { construction_object } from "../objects/construction_object";
import { rational } from "./cas_formula";

// The construction as polynomial equations of Giac's variables (Botana's
// method, GeoGebra's, see CAS.md, step 8), over the complex numbers, where
// an intersection gives all its points, a curve all its branches.
// - The equation of a locus or of an envelope: what depends on the driver
//   M, from which Giac eliminates all but x and y, the rest of the figure
//   built from its free points' coordinates, rounded to 6 digits, so that a
//   point stays on its circle: the positions of M where the construction
//   degenerates, which are left out, are then exactly those.
// - Prove: the whole construction of a predicate's objects, its free points
//   and the parameters of its points on objects staying symbols, which
//   only the figure's fixed points and exact numbers keep from being
//   general.
// A macro's final is built from its body, whose initials are the figure's
// objects, as if it had been constructed without the macro.

type Point = [string, string];
// A point, a line by a point and its direction, or a circle by its center
// and its squared radius, with one of its points, and where it is.
type Shape =
    | Point
    | { p: Point; d: Point }
    | { c: Point; r: string; z: Point; at: number[] };
type Fields = Record<string, never>;

const UNREAD = new Error("Not an algebraic construction");

const number = (value: number): string => {
    if (!Number.isFinite(value)) throw UNREAD;
    return rational(+value.toPrecision(6));
};
// A fraction of small denominator, for Prove: a number rounded would make a
// statement false.
const exact = (value: number): string => {
    for (let q = 1; q <= 64; q++) {
        const p = Math.round(value * q);
        if (Math.abs(value - p / q) < 1e-9) return `(${p}/${q})`;
    }
    throw UNREAD;
};
const plus = (a: Point, b: Point, k = "1"): Point => [
    `${a[0]}+${k}*(${b[0]})`,
    `${a[1]}+${k}*(${b[1]})`,
];
const minus = (a: Point, b: Point): Point => plus(a, b, "-1");
const half = (a: Point, b: Point): Point => [
    `(${a[0]}+${b[0]})/2`,
    `(${a[1]}+${b[1]})/2`,
];
const square = ([x, y]: Point): string => `(${x})^2+(${y})^2`;
const normal = ([x, y]: Point): Point => [`-(${y})`, x];
const cross = (u: Point, v: Point) => `(${u[0]})*(${v[1]})-(${u[1]})*(${v[0]})`;
const dot = (u: Point, v: Point) => `(${u[0]})*(${v[0]})+(${u[1]})*(${v[1]})`;

// Whether the point is on the line or the circle, now.
const through = (object: construction_object, point: construction_object) => {
    const o = object as unknown as {
        CENTER?: number[];
        R: number;
        P1: { coords: number[] };
        VEC: number[];
    };
    const [x, y] = (point as unknown as { coords: number[] }).coords;
    const [a, b] = o.CENTER ?? o.P1.coords;
    const [u, v] = [x - a, y - b];
    const value = o.CENTER
        ? Math.hypot(u, v) - o.R
        : (u * o.VEC[1] - v * o.VEC[0]) / Math.hypot(o.VEC[0], o.VEC[1]);
    return Math.abs(value) < 1e-9 * (1 + Math.hypot(x, y));
};

// An initial of a macro in its body (see macro_object.ts), another object's
// stand-in, the prototype of which it is.
const standsFor = (object: construction_object): construction_object | null => {
    const prototype = Object.getPrototypeOf(object);
    return Object.prototype.hasOwnProperty.call(prototype, "C")
        ? prototype
        : null;
};

const parts = (object: construction_object) =>
    object.dgo({
        index: (o) => o as never,
        image: (url) => url,
        screen: (position) => position,
    }) as [string, construction_object[]];

// The objects an entry's parameters name.
const named = (value: unknown): construction_object[] =>
    typeof value !== "object" || value === null
        ? []
        : "dgo" in value
          ? [value as construction_object]
          : Object.values(value).flatMap(named);

const reads = (object: construction_object): construction_object[] =>
    named(parts(object)[1]);

function system(prove: boolean, driver?: construction_object) {
    // In the body of a macro, a locus sweeps the stand-in of its driver, the
    // other initials staying as they are.
    const inside = !!driver && !!standsFor(driver);
    const real = (object: construction_object): construction_object => {
        const other = inside ? null : standsFor(object);
        return other ? real(other) : object;
    };
    const moved = new Map<construction_object, boolean>();
    const moves = (object: construction_object): boolean => {
        object = real(object);
        if (object === driver) return true;
        if (!moved.has(object)) {
            moved.set(object, false);
            moved.set(object, reads(object).some(moves));
        }
        return moved.get(object)!;
    };
    const shapes = new Map<construction_object, Shape>();
    // Those of a locus that its driver doesn't move.
    const stills = new Map<construction_object, Shape>();
    const moving = { equations: [] as string[], variables: [] as string[] };
    const still = { equations: [] as string[], variables: [] as string[] };
    let part = moving;
    // Its variables are eliminated, or else kept: Prove's free points and
    // parameters.
    const { variables } = moving;
    const kept: string[] = [];
    // What vanishes where the construction degenerates.
    const apart: string[] = [];
    let absolute = false;
    let origin: Point | undefined;
    const variable = (keep?: boolean) => {
        const name = `dv${variables.length + still.variables.length + kept.length}`;
        (keep && prove ? kept : part.variables).push(name);
        return name;
    };
    const equate = (...equations: string[]) =>
        void part.equations.push(...equations);
    const distinct = (polynomial: string) => {
        if (part === moving) apart.push(polynomial);
    };
    const fresh = (keep?: boolean): Point => [variable(keep), variable(keep)];
    const scalar = (value: number) => (prove ? exact(value) : number(value));
    const coords = (v: number[]): Point => [number(v[0]), number(v[1])];
    const shape = (object: construction_object): Shape => {
        object = real(object);
        const known = shapes.get(object) ?? stills.get(object);
        if (known) return known;
        if (prove || moves(object)) {
            const built = build(object);
            shapes.set(object, built);
            return built;
        }
        const outer = part;
        const { equations, variables } = still;
        const marks = [equations.length, variables.length, stills.size];
        part = still;
        let built = attempt(() => build(object));
        part = outer;
        if (!built) {
            [equations.length, variables.length] = marks;
            [...stills.keys()]
                .slice(marks[2])
                .forEach((key) => stills.delete(key));
            const o = object as unknown as Fields;
            if (o.VEC) built = { p: coords(o.P1["coords"]), d: coords(o.VEC) };
            else if (o.CENTER) {
                const [x, y] = o.CENTER as number[];
                const c = coords([x, y]);
                const R = number(o.R);
                built = {
                    c,
                    r: `(${R})^2`,
                    z: plus(c, [R, "0"]),
                    at: [x + o.R, y],
                };
            } else if (o.coords) built = coords(o.coords);
            else throw UNREAD;
        }
        stills.set(object, built);
        return built;
    };
    const point = (object: construction_object): Point => {
        const s = shape(object);
        if (!Array.isArray(s)) throw UNREAD;
        return s;
    };
    const line = (object: construction_object) => {
        const s = shape(object);
        if (!("d" in s)) throw UNREAD;
        return s;
    };
    const circle = (object: construction_object) => {
        const s = shape(object);
        if (!("r" in s)) throw UNREAD;
        return s;
    };
    const on = (object: construction_object, [x, y]: Point) => {
        const s = shape(object);
        if (Array.isArray(s)) throw UNREAD;
        equate(
            "d" in s
                ? `(${x}-(${s.p[0]}))*(${s.d[1]})-(${y}-(${s.p[1]}))*(${s.d[0]})`
                : `${square(minus([x, y], s.c))}-(${s.r})`,
        );
    };
    // The center of a circle through three points.
    const circumcenter = (a: Point, b: Point, c: Point): Point => {
        const o = fresh();
        const r = square(minus(o, a));
        distinct(cross(minus(b, a), minus(c, a)));
        equate(
            `${r}-(${square(minus(o, b))})`,
            `${r}-(${square(minus(o, c))})`,
        );
        return o;
    };
    // Its number (an angle, a ratio, a radius) reads nothing that moves: no
    // object moved by the driver, and for Prove, no object at all, but a
    // number typed as a macro's initial.
    const fixed = (
        object: construction_object,
        ...read: (construction_object | null)[]
    ) => {
        if (
            (object.output ? reads(object) : object.parents).some(
                (parent) =>
                    !read.includes(parent) &&
                    (prove ? !constant(parent) : moves(parent)),
            )
        )
            throw UNREAD;
    };
    const constant = (object: construction_object): boolean =>
        !standsFor(object) &&
        !object.parents.length &&
        !!(object as unknown as { program: unknown }).program;
    const at = (o: construction_object | null): number[] =>
        o ? (o as unknown as { coords: number[] }).coords : [0, 0];
    // What a rotation or a dilation does to a vector, read from its image.
    const similarity = (
        object: construction_object,
        center: construction_object | null,
        source: construction_object,
    ): Point => {
        fixed(object, center, source);
        const [u0, u1] = [0, 1].map((i) => at(source)[i] - at(center)[i]);
        const [v0, v1] = [0, 1].map((i) => at(object)[i] - at(center)[i]);
        const n = u0 * u0 + u1 * u1;
        const [cos, sin] = [(u0 * v0 + u1 * v1) / n, (u0 * v1 - u1 * v0) / n];
        const o: Point = center ? point(center) : ["0", "0"];
        const [x, y] = minus(point(source), o);
        return plus(o, [
            `${scalar(cos)}*(${x})-${scalar(sin)}*(${y})`,
            `${scalar(sin)}*(${x})+${scalar(cos)}*(${y})`,
        ]);
    };
    // A still point on an object, brought back exactly on it: along the
    // perpendicular to a line, or the secant from a point of a circle not
    // near it: the one known or its opposite.
    const onto = (
        object: construction_object,
        support: construction_object,
    ): Point => {
        const s = shape(support);
        if (Array.isArray(s)) throw UNREAD;
        const [x, y] = at(object);
        const u = variable();
        if ("d" in s) {
            const m = minus(coords([x, y]), s.p);
            equate(`${u}*(${square(s.d)})-(${dot(m, s.d)})`);
            return plus(s.p, s.d, u);
        }
        const near =
            Math.hypot(x - s.at[0], y - s.at[1]) <
            (support as unknown as { R: number }).R;
        const z = near ? minus(plus(s.c, s.c), s.z) : s.z;
        const d = minus(coords([x, y]), z);
        equate(`${u}*(${square(d)})+2*(${dot(minus(z, s.c), d)})`);
        return plus(z, d, u);
    };

    const build = (object: construction_object): Shape => {
        const [tag, args] = parts(object);
        const [a, b, c, k] = args;
        const ends = () => (b ? [a, b] : parts(a)[1]).map(point);
        switch (tag) {
            case "Pt": {
                // Not the end of an arc, in a macro's body.
                if (!prove || object.parents.length) break;
                const p = fresh(true);
                origin ??= p;
                return p;
            }
            case "Fix": {
                absolute = true;
                const [x, y] = (object as unknown as { coords: number[] })
                    .coords;
                return [scalar(x), scalar(y)];
            }
            // By a parameter, kept by Prove: its position in general.
            case "On": {
                if (part === still) return onto(object, a);
                if (!prove && object !== driver) throw UNREAD;
                const s = shape(a);
                const u = variable(true);
                if ("d" in s) return plus(s.p, s.d, u);
                const { c: center, r } = circle(a);
                const v = variable();
                equate(`${u}^2+${v}^2-(${r})`);
                return plus(center, [u, v]);
            }
            case "Mid": {
                const [p, q] = ends();
                return half(p, q);
            }
            case "Sym":
                return minus(plus(point(a), point(a)), point(b));
            case "Ctr":
                return circle(a).c;
            case "Int": {
                const m = fresh();
                const away = k as unknown as construction_object | undefined;
                const [s, t] = [a, b].map(shape);
                // The second point of a line and a circle, or of two circles,
                // through a point known.
                if (away && through(a, away) && through(b, away)) {
                    const p = point(away);
                    if ("d" in s !== "d" in t) {
                        const { d } = line("d" in s ? a : b);
                        const { c: o } = circle("d" in s ? b : a);
                        on("d" in s ? a : b, m);
                        equate(
                            `${dot(minus(m, p), d)}+2*(${dot(minus(p, o), d)})`,
                        );
                        return m;
                    }
                    if (!("d" in s)) {
                        const [o, q] = [a, b].map((x) => circle(x).c);
                        const d = minus(q, o);
                        distinct(square(d));
                        equate(
                            cross(minus(half(m, p), o), d),
                            dot(minus(m, p), d),
                        );
                        return m;
                    }
                }
                if ("d" in s && "d" in t) distinct(cross(s.d, t.d));
                // Which of its two points is drawn.
                else if (part === still) throw UNREAD;
                else if ("c" in s && "c" in t)
                    distinct(square(minus(s.c, t.c)));
                on(a, m);
                on(b, m);
                return m;
            }
            case "Refl": {
                const m = fresh();
                const { d } = line(a);
                on(a, half(m, point(b)));
                equate(dot(minus(m, point(b)), d));
                return m;
            }
            case "TC": {
                const [p, q, r] = [a, b, c].map(point);
                const sum = plus(plus(p, q), r);
                const kind = k as unknown as number;
                if (kind === 2) return [`(${sum[0]})/3`, `(${sum[1]})/3`];
                if (kind < 3) throw UNREAD;
                const o = circumcenter(p, q, r);
                return kind === 3
                    ? o
                    : kind === 4
                      ? plus(sum, o, "-2")
                      : half(sum, plus(["0", "0"], o, "-1"));
            }
            case "Rot":
            case "Dil":
                return similarity(object, a, b);
            case "Line":
            case "Seg":
            case "Ray": {
                const [p, q] = ends();
                distinct(square(minus(q, p)));
                return { p, d: minus(q, p) };
            }
            case "Par":
                return { p: point(b), d: line(a).d };
            case "Perp":
                return { p: point(b), d: normal(line(a).d) };
            case "Med": {
                const [p, q] = ends();
                distinct(square(minus(q, p)));
                return { p: half(p, q), d: normal(minus(q, p)) };
            }
            case "Cir":
                return {
                    c: point(a),
                    r: square(minus(point(b), point(a))),
                    z: point(b),
                    at: at(b),
                };
            case "C1": {
                fixed(object, a);
                const { R } = object as unknown as { R: number };
                return {
                    c: point(a),
                    r: `(${scalar(R)})^2`,
                    z: plus(point(a), [scalar(R), "0"]),
                    at: [at(a)[0] + R, at(a)[1]],
                };
            }
            case "C3": {
                const o = point(c);
                const v = minus(point(a), point(b));
                const [x, y] = at(c);
                return {
                    c: o,
                    r: square(v),
                    z: plus(o, v),
                    at: [x + at(a)[0] - at(b)[0], y + at(a)[1] - at(b)[1]],
                };
            }
            case "C3p": {
                const [p, q, r] = [a, b, c].map(point);
                const o = circumcenter(p, q, r);
                return { c: o, r: square(minus(o, p)), z: p, at: at(a) };
            }
        }
        throw UNREAD;
    };
    return {
        shapes,
        moving,
        still,
        apart,
        kept,
        // Without fixed points, the first free one, which may be anywhere.
        origin: () => (absolute ? undefined : origin),
        build,
        tag: (object: construction_object) => parts(object)[0],
        shape,
        point,
        line,
        circle,
        variable,
    };
}

const attempt = <T>(request: () => T): T | null => {
    try {
        return request();
    } catch (error) {
        if (error !== UNREAD) throw error;
        return null;
    }
};

// A macro's application or one of its finals.
const isApplied = (object: construction_object) =>
    !!object.output || "macro" in object;

// The request, null for a construction this translation doesn't know.
export function locusRequest(curve: algebraic_object): string | null {
    const { target, driver } = curve;
    return attempt(() => {
        if (curve.C.space) throw UNREAD;
        const { moving, still, apart, shape, line, variable } = system(
            false,
            driver,
        );
        const { equations, variables } = moving;
        // In the figure's order, but for the bodies of macros, of which only
        // what the target reads is built.
        if (![driver, ...curve.dependencyChain].some(isApplied))
            [driver, ...curve.dependencyChain].forEach(shape);
        const s = shape(target);
        if (Array.isArray(s)) equations.push(`x-(${s[0]})`, `y-(${s[1]})`);
        else {
            // An envelope: the line, and its contact with the next ones,
            // where the jacobian of the system vanishes.
            const { p, d } = line(target);
            equations.push(`(x-(${p[0]}))*(${d[1]})-(y-(${p[1]}))*(${d[0]})`);
            equations.push(
                `det(diff([${equations.join(",")}],[${variables.join(",")}]))`,
            );
        }
        apart.forEach((polynomial) =>
            equations.push(`${variable()}*(${polynomial})-1`),
        );
        // Each factor once, so that its sign changes across the curve.
        return `map(eliminate([${[...still.equations, ...equations].join(",")}],[${[...still.variables, ...variables].join(",")}]),p->normal(p/gcd(gcd(p,diff(p,x)),diff(p,y))))`;
    });
}

// Prove(predicate): for each of its polynomials T, the construction's H and
// 1 - t T (Rabinowitsch), of which Giac eliminates all but the free
// variables: [1] or polynomials of them (degenerate cases) when T vanishes
// wherever H does, in general, [] when not.
export function proveRequest(
    fn: string,
    objects: construction_object[],
): string | null {
    return attempt(() => {
        if (objects[0].C.space) throw UNREAD;
        const s = system(true);
        const { point, line, circle } = s;
        const points = () => objects.map(point);
        const lines = () => objects.map(line);
        let theses: string[];
        switch (fn) {
            case "AreCollinear": {
                const [a, b, c] = points();
                theses = [cross(minus(b, a), minus(c, a))];
                break;
            }
            case "AreParallel":
            case "ArePerpendicular": {
                const [d, e] = lines().map((l) => l.d);
                theses = [fn === "AreParallel" ? cross(d, e) : dot(d, e)];
                break;
            }
            case "AreConcyclic": {
                const [a, ...rest] = points();
                const rows = rest.map((p) => {
                    const u = minus(p, a);
                    return `[${square(u)},${u[0]},${u[1]}]`;
                });
                theses = [`det([${rows.join(",")}])`];
                break;
            }
            case "AreConcurrent": {
                const rows = lines().map(
                    ({ p, d }) => `[${d[1]},-(${d[0]}),-(${cross(p, d)})]`,
                );
                theses = [`det([${rows.join(",")}])`];
                break;
            }
            default: {
                // AreEqual: points, circles, lengths of segments, lines.
                const [a] = objects.map(s.shape);
                if (Array.isArray(a)) {
                    const [p, q] = points();
                    theses = [0, 1].map((i) => `${p[i]}-(${q[i]})`);
                } else if ("r" in a) {
                    const [o, q] = objects.map(circle);
                    theses = [0, 1]
                        .map((i) => `${o.c[i]}-(${q.c[i]})`)
                        .concat(`${o.r}-(${q.r})`);
                } else {
                    const [l, m] = lines();
                    theses = objects.every((o) => s.tag(o) === "Seg")
                        ? [`${square(l.d)}-(${square(m.d)})`]
                        : [cross(l.d, m.d), cross(minus(m.p, l.p), l.d)];
                }
            }
        }
        // The first free point at the origin, which the statement doesn't
        // change, as GeoGebra does.
        const { kept } = s;
        const { equations, variables } = s.moving;
        const origin = s.origin();
        if (origin) {
            kept.splice(kept.indexOf(origin[0]), 2);
            variables.push(...origin);
            equations.push(...origin);
        }
        const t = s.variable();
        const all = variables.join(",");
        return `[${theses
            .map(
                (thesis) =>
                    `eliminate([${[...equations, `1-${t}*(${thesis})`].join(",")}],[${all}])`,
            )
            .join(",")}]`;
    });
}

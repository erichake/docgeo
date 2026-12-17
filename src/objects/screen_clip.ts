import { vAdd, vNorm, vScale, vSub, type Vec2 } from "../vec";

// Browsers misdraw far coordinates: Chromium skews a line and Safari drops
// a polygon from about 1e9 pixels. Shapes are cut to this square, which
// holds every view.
const FAR = 1e6;

export const isFar = ([x, y]: Vec2) => Math.abs(x) > FAR || Math.abs(y) > FAR;

// Liang–Barsky: its part in the square, its ends kept when inside.
export function clipSegment(a: Vec2, b: Vec2): [Vec2, Vec2] | null {
    if (!isFar(a) && !isFar(b)) return [a, b];
    const d = vSub(b, a);
    let [from, to] = [0, 1];
    for (const axis of [0, 1])
        for (const sign of [1, -1]) {
            const p = sign * d[axis];
            const q = FAR - sign * a[axis];
            if (p === 0) {
                if (q < 0) return null;
            } else if (p > 0) to = Math.min(to, q / p);
            else from = Math.max(from, q / p);
        }
    if (from > to) return null;
    return [
        from > 0 ? vAdd(a, vScale(d, from)) : a,
        to < 1 ? vAdd(a, vScale(d, to)) : b,
    ];
}

// Its parts in the square.
export function clipPolyline(points: readonly Vec2[]): Vec2[][] {
    if (!points.some(isFar)) return [points as Vec2[]];
    const runs: Vec2[][] = [];
    let run: Vec2[] = [];
    for (let i = 1; i < points.length; i++) {
        const piece = clipSegment(points[i - 1], points[i]);
        if (!piece) continue;
        if (run.at(-1) !== piece[0]) runs.push((run = [piece[0]]));
        run.push(piece[1]);
    }
    return runs;
}

export function lineData(points: readonly Vec2[]): string {
    return clipPolyline(points)
        .map((run) => `M${run.map((point) => point.join(" ")).join(" L")}`)
        .join(" ");
}

// Sutherland–Hodgman, by each side of the square.
export function clipPolygon(points: readonly Vec2[]): readonly Vec2[] {
    if (!points.some(isFar)) return points;
    let result = points;
    for (const axis of [0, 1])
        for (const sign of [1, -1]) {
            const inside = (point: Vec2) => sign * point[axis] <= FAR;
            const cut = (a: Vec2, b: Vec2) =>
                vAdd(
                    a,
                    vScale(
                        vSub(b, a),
                        (sign * FAR - a[axis]) / (b[axis] - a[axis]),
                    ),
                );
            result = result.flatMap((point, i) => {
                const previous = result.at(i - 1)!;
                if (inside(point))
                    return inside(previous)
                        ? [point]
                        : [cut(previous, point), point];
                return inside(previous) ? [cut(previous, point)] : [];
            });
        }
    return result;
}

export function pathData(points: readonly Vec2[]): string {
    const clipped = clipPolygon(points);
    return clipped.length
        ? `M${clipped.map((point) => point.join(" ")).join(" L")} Z`
        : "";
}

// Beyond this radius in pixels, browsers misdraw an arc of an ellipse:
// Chromium from about 1e5, and draws none from 1e7.
export const isHuge = (u: Vec2, v: Vec2) => Math.max(vNorm(u), vNorm(v)) > 5e4;

// The arc of the ellipse center + cos·u + sin·v from `from` over `span`, by
// chords that don't show in the view of that size, longer away from it.
export function ellipsePoints(
    center: Vec2,
    u: Vec2,
    v: Vec2,
    from: number,
    span: number,
    [width, height]: Vec2,
): Vec2[] {
    const at = (alpha: number, scale = 1) =>
        vAdd(
            center,
            vScale(
                vAdd(vScale(u, Math.cos(alpha)), vScale(v, Math.sin(alpha))),
                scale,
            ),
        );
    // Chords whose sagitta stays below a quarter of a pixel.
    const fine = Math.sqrt(2 / Math.max(vNorm(u), vNorm(v)));
    // The arc's piece lies in the triangle of its ends and of the meeting
    // of its tangents there.
    const near = (a: number, b: number) => {
        const corners = [
            at(a),
            at(b),
            at((a + b) / 2, 1 / Math.cos((b - a) / 2)),
        ];
        const margin = 20;
        return [width, height].every(
            (size, axis) =>
                Math.max(...corners.map((point) => point[axis])) > -margin &&
                Math.min(...corners.map((point) => point[axis])) <
                    size + margin,
        );
    };
    const points = [at(from)];
    const add = (a: number, b: number): void => {
        if (b - a > fine && near(a, b)) {
            add(a, (a + b) / 2);
            add((a + b) / 2, b);
        } else points.push(at(b));
    };
    const pieces = Math.ceil(span / (Math.PI / 2));
    for (let k = 0; k < pieces; k++)
        add(from + (span * k) / pieces, from + (span * (k + 1)) / pieces);
    return points;
}

// The cubic Bézier curve from p0 to p3, as ellipsePoints, without p0: split
// in halves while its control points, which bound it, near the view and
// stray from its chord.
export function bezierPoints(
    [p0, p1, p2, p3]: Vec2[],
    [width, height]: Vec2,
): Vec2[] {
    const controls = [p0, p1, p2, p3];
    const margin = 20;
    const near = [width, height].every(
        (size, axis) =>
            Math.max(...controls.map((point) => point[axis])) > -margin &&
            Math.min(...controls.map((point) => point[axis])) < size + margin,
    );
    const chord = vSub(p3, p0);
    const length = vNorm(chord);
    const stray = (point: Vec2) => {
        const [x, y] = vSub(point, p0);
        return length
            ? Math.abs(x * chord[1] - y * chord[0]) / length
            : vNorm([x, y]);
    };
    if (!near || Math.max(stray(p1), stray(p2)) < 0.25) return [p3];
    const mid = (a: Vec2, b: Vec2) => vScale(vAdd(a, b), 0.5);
    const [a, b, c] = [mid(p0, p1), mid(p1, p2), mid(p2, p3)];
    const [d, e] = [mid(a, b), mid(b, c)];
    const m = mid(d, e);
    return [
        ...bezierPoints([p0, a, d, m], [width, height]),
        ...bezierPoints([m, e, c, p3], [width, height]),
    ];
}

// A huge arc of an ellipse in the view (see isHuge), or its sector, in
// pixels.
export function hugeArcData(
    {
        C,
        centerScreen,
        screenU,
        screenV,
    }: {
        C: { width: number; height: number };
        centerScreen: Vec2;
        screenU: Vec2;
        screenV: Vec2;
    },
    from: number,
    span: number,
    sector: boolean,
): string {
    const points = ellipsePoints(centerScreen, screenU, screenV, from, span, [
        C.width,
        C.height,
    ]);
    return sector ? pathData([centerScreen, ...points]) : lineData(points);
}

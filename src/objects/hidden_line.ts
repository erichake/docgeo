import type { construction } from "../construction";
import type { DOMElement } from "../dom";
import {
    projectPointOnLine,
    projectPointOnPlane,
    viewDirection,
} from "../projection";
import {
    GEOMETRY_EPSILON,
    geometryTolerance,
    pointInPolygon,
    segmentIntersectionParameter,
    vAdd,
    vCross,
    vDot,
    vNormalize,
    vScale,
    vSub,
    type Vec2,
    type Vec3,
} from "../vec";
import type { construction_object } from "./construction_object";
import type { point_object } from "./point_object";
import type { polygon_object } from "./polygon_object";
import type { solid_object } from "./solid_object";
import { segment_object } from "./segment_object";
import { lineData } from "./screen_clip";

// A sub-range of a segment's parameter (0 at p1, 1 at p2).
export type Interval = [number, number];

// Where a segment is drawn: solid, dashed behind a transparent polygon, and
// not at all behind an opaque one, as GeoGebra's depth buffer does.
export interface Split {
    visible: Interval[];
    hidden: Interval[];
}

const isOpaque = (polygon: polygon_object): boolean =>
    (polygon.opacity ?? 0) >= 1;

// When polygons and segments share an edge (e.g. adjacent faces of a
// solid), each stroke is painted, a later one hiding an earlier one at most
// as thick. Its hidden part is dashed by a single one of them — otherwise
// each draws its own independently dashed copy, and since they run in
// opposite directions the two dash patterns fall out of phase and their
// gaps fill each other in, making the shared edge look solid. Cached per
// frame like the polygon grid below.
type EdgeStrokes = Map<point_object, Map<point_object, construction_object[]>>;
const edgeStrokeCache = new WeakMap<
    construction,
    { frame: number; strokes: EdgeStrokes }
>();

// The visible objects drawing each edge, in painting order.
function edgeStrokes(c: construction): EdgeStrokes {
    const cached = edgeStrokeCache.get(c);
    if (cached && cached.frame === c.OBJS.frame) return cached.strokes;

    const strokes: EdgeStrokes = new Map();
    const add = (
        object: construction_object,
        p1: point_object,
        p2: point_object,
    ): void => {
        // Private vertices aren't registered and all have sequence 0.
        const objects = strokes.get(p1)?.get(p2) ?? strokes.get(p2)?.get(p1);
        if (objects) objects.push(object);
        else {
            let neighbours = strokes.get(p1);
            if (!neighbours) strokes.set(p1, (neighbours = new Map()));
            neighbours.set(p2, [object]);
        }
    };
    c.OBJS.V.forEach((object) => {
        if (!object.isVisible) return;
        if (object.familytype === "polygon") {
            const { points } = object as polygon_object;
            points.forEach((p1, i) =>
                add(object, p1, points[(i + 1) % points.length]),
            );
        } else if (object instanceof segment_object) {
            add(object, object.P1, object.P2);
        }
    });
    // In painting order: by level, then segments over polygons if so.
    strokes.forEach((neighbours) =>
        neighbours.forEach((objects) =>
            objects.sort(
                (a, b) =>
                    a.level - b.level ||
                    (c.segmentsOverPolygons
                        ? Number(a instanceof segment_object) -
                          Number(b instanceof segment_object)
                        : 0),
            ),
        ),
    );
    edgeStrokeCache.set(c, { frame: c.OBJS.frame, strokes });
    return strokes;
}

// How `object`, a polygon or a segment, draws the edge [p1, p2].
export function edgeStroke(
    c: construction,
    object: construction_object,
    p1: point_object,
    p2: point_object,
): { solid: boolean; dashed: boolean } {
    const strokes = edgeStrokes(c);
    // A twin draws as its object.
    object = object.twinOf ?? object;
    const objects = strokes.get(p1)?.get(p2) ??
        strokes.get(p2)?.get(p1) ?? [object];
    const drawn = objects.filter((stroke, index) =>
        objects.slice(index + 1).every((later) => later.size < stroke.size),
    );
    const dashed = drawn.reduce((thickest, stroke) =>
        stroke.size >= thickest.size ? stroke : thickest,
    );
    return { solid: drawn.includes(object), dashed: dashed === object };
}

// Screen-space bucketing of polygons, so a segment only tests occlusion
// against polygons actually near it instead of every polygon in the scene.
// Rebuilt at most once per projection update (keyed by objects_collector's
// frame counter), then shared by every segment/edge that projects that
// frame.
const GRID_CELL_SIZE = 128;
const MAX_POLYGON_CELLS = 256;
type PolygonGrid = {
    frame: number;
    cells: Map<string, polygon_object[]>;
    large: polygon_object[];
    // Cell range actually populated by a polygon, so a query bbox that is far
    // larger than the scene itself (e.g. a Line/Ray's synthetic far point
    // during a transient near-degenerate drag) can be clamped down instead of
    // walking every empty cell between here and there.
    bounds: {
        minCx: number;
        maxCx: number;
        minCy: number;
        maxCy: number;
    } | null;
};
// By view: each hides only its own objects.
const polygonGridCache = new WeakMap<construction, PolygonGrid[]>();

function forEachCell(
    minX: number,
    maxX: number,
    minY: number,
    maxY: number,
    visit: (key: string) => void,
): void {
    const minCx = Math.floor(minX / GRID_CELL_SIZE);
    const maxCx = Math.floor(maxX / GRID_CELL_SIZE);
    const minCy = Math.floor(minY / GRID_CELL_SIZE);
    const maxCy = Math.floor(maxY / GRID_CELL_SIZE);
    for (let cx = minCx; cx <= maxCx; cx++)
        for (let cy = minCy; cy <= maxCy; cy++) visit(`${cx},${cy}`);
}

function polygonGrid(c: construction): PolygonGrid {
    const grids = polygonGridCache.get(c) ?? [];
    const cached = grids[c.view];
    if (cached && cached.frame === c.OBJS.frame) return cached;

    const cells = new Map<string, polygon_object[]>();
    const large: polygon_object[] = [];
    const bounds = {
        minCx: Infinity,
        maxCx: -Infinity,
        minCy: Infinity,
        maxCy: -Infinity,
    };
    (c.OBJS.polygons as polygon_object[]).forEach((polygon) => {
        if (
            !polygon.isVisible ||
            polygon.points.length < 3 ||
            polygon.view !== c.view
        )
            return;
        if (!polygon.points.every((p) => p.projectionDefined)) return;
        const xs = polygon.points.map((p) => p.screen[0]);
        const ys = polygon.points.map((p) => p.screen[1]);
        const minX = Math.min(...xs);
        const maxX = Math.max(...xs);
        const minY = Math.min(...ys);
        const maxY = Math.max(...ys);
        // An inverted side near its pole can span millions of screen pixels.
        // Keep such polygons as candidates without filling their entire box.
        const columns =
            Math.floor(maxX / GRID_CELL_SIZE) -
            Math.floor(minX / GRID_CELL_SIZE) +
            1;
        const rows =
            Math.floor(maxY / GRID_CELL_SIZE) -
            Math.floor(minY / GRID_CELL_SIZE) +
            1;
        if (columns * rows > MAX_POLYGON_CELLS) {
            large.push(polygon);
            return;
        }
        bounds.minCx = Math.min(
            bounds.minCx,
            Math.floor(minX / GRID_CELL_SIZE),
        );
        bounds.maxCx = Math.max(
            bounds.maxCx,
            Math.floor(maxX / GRID_CELL_SIZE),
        );
        bounds.minCy = Math.min(
            bounds.minCy,
            Math.floor(minY / GRID_CELL_SIZE),
        );
        bounds.maxCy = Math.max(
            bounds.maxCy,
            Math.floor(maxY / GRID_CELL_SIZE),
        );
        forEachCell(minX, maxX, minY, maxY, (key) => {
            const bucket = cells.get(key);
            if (bucket) bucket.push(polygon);
            else cells.set(key, [polygon]);
        });
    });
    const grid: PolygonGrid = {
        frame: c.OBJS.frame,
        cells,
        large,
        bounds: cells.size > 0 ? bounds : null,
    };
    grids[c.view] = grid;
    polygonGridCache.set(c, grids);
    return grid;
}

function nearbyPolygons(
    c: construction,
    minX: number,
    maxX: number,
    minY: number,
    maxY: number,
): polygon_object[] {
    const { cells, bounds, large } = polygonGrid(c);
    if (!bounds) return large;

    // Clamp the query to cells that actually hold a polygon: a Line/Ray's
    // screen segment is synthetically extended far past the viewport (see
    // primitive_line_object.project), and during a fast drag through a
    // near-degenerate construction that extension can briefly span an
    // enormous range — walking every empty cell in between would hang the
    // main thread rather than just return no candidates.
    const minCx = Math.max(Math.floor(minX / GRID_CELL_SIZE), bounds.minCx);
    const maxCx = Math.min(Math.floor(maxX / GRID_CELL_SIZE), bounds.maxCx);
    const minCy = Math.max(Math.floor(minY / GRID_CELL_SIZE), bounds.minCy);
    const maxCy = Math.min(Math.floor(maxY / GRID_CELL_SIZE), bounds.maxCy);
    if (minCx > maxCx || minCy > maxCy) return large;

    const found = new Set<polygon_object>(large);
    for (let cx = minCx; cx <= maxCx; cx++)
        for (let cy = minCy; cy <= maxCy; cy++)
            cells.get(`${cx},${cy}`)?.forEach((polygon) => found.add(polygon));
    return [...found];
}

// Splits [p1, p2] into sub-ranges hidden behind some polygon closer to the
// camera, vs. the rest. A polygon that has both p1 and p2 as vertices is
// skipped, since it is coplanar with [p1, p2] (its own edge, or another
// face's edge sharing it) rather than in front of it. See
// hiddenIntervalsBetween for how the split itself is computed.
export function hiddenIntervals(
    c: construction,
    p1: point_object,
    p2: point_object,
): Split {
    return hiddenIntervalsBetween(
        c,
        p1.screen,
        p2.screen,
        p1.coords,
        p2.coords,
        (polygon) => polygon.points.includes(p1) && polygon.points.includes(p2),
    );
}

// Number of samples used to hunt for depth-difference sign changes under
// perspective (see hiddenIntervalsBetween). The function is a ratio of
// degree-<=3 polynomials in t, so a handful of samples is enough in practice
// without the cost of solving that ratio for its roots exactly.
const DEPTH_SAMPLE_COUNT = 8;
const BISECTION_STEPS = 20;

function bisectZero(
    f: (t: number) => number,
    a: number,
    fa: number,
    b: number,
): number {
    for (let i = 0; i < BISECTION_STEPS; i++) {
        const mid = (a + b) / 2;
        const fm = f(mid);
        if (fm < 0 === fa < 0) {
            a = mid;
            fa = fm;
        } else {
            b = mid;
        }
    }
    return (a + b) / 2;
}

function findDepthCrossings(
    depthDiffAt: (t: number) => number,
    d0: number,
    d1: number,
    samples = DEPTH_SAMPLE_COUNT,
): number[] {
    const crossings: number[] = [];
    let prevT = 0;
    let prevD = d0;
    for (let i = 1; i <= samples; i++) {
        const t = i / samples;
        const d = i === samples ? d1 : depthDiffAt(t);
        if (
            Number.isFinite(prevD) &&
            Number.isFinite(d) &&
            prevD !== 0 &&
            d !== 0 &&
            prevD < 0 !== d < 0
        ) {
            crossings.push(bisectZero(depthDiffAt, prevT, prevD, t));
        }
        prevT = t;
        prevD = d;
    }
    return crossings;
}

// Splits the screen segment [sP1, sP2] — whose 3D positions at t=0 and t=1
// are point3D1/point3D2 — into sub-ranges hidden behind some polygon closer
// to the camera, vs. the rest. A polygon hides a sub-range where it covers
// the segment's screen projection AND its plane is closer to the camera
// there. Both conditions are only evaluated at the midpoint of each
// candidate sub-range, delimited by where the segment crosses the polygon's
// outline or the depth difference changes sign. Under parallel projection
// the depth difference is affine along the segment, so it crosses zero at
// most once per polygon and that crossing is solved for directly; under
// perspective it's a ratio of low-degree polynomials in t (screen position
// and 3D position along the segment no longer move in lockstep) that can
// cross zero more than once, so crossings are instead located by sampling
// and bisection (see findDepthCrossings). `isOwnFace` excludes polygons
// this segment is itself (or coincides with) an edge of.
export function hiddenIntervalsBetween(
    c: construction,
    sP1: Vec2,
    sP2: Vec2,
    point3D1: Vec3,
    point3D2: Vec3,
    isOwnFace: (polygon: polygon_object) => boolean,
    own: readonly solid_object[] = [],
): Split {
    const frame = c.projectionFrame;
    // Normalized so depth differences are in world units: a polygon
    // coplanar with the segment (e.g. a face sharing it as an edge through
    // other, coincident vertices) then stays within geometryTolerance
    // instead of randomly occluding it through rounding noise.
    const dir = vNormalize(viewDirection(frame))!;
    const breakpoints = new Set([0, 1]);
    const candidates: Array<{
        screenPoly: Vec2[];
        depthDiffAt: (t: number) => number;
        opaque: boolean;
    }> = [];

    const segMinX = Math.min(sP1[0], sP2[0]);
    const segMaxX = Math.max(sP1[0], sP2[0]);
    const segMinY = Math.min(sP1[1], sP2[1]);
    const segMaxY = Math.max(sP1[1], sP2[1]);

    nearbyPolygons(c, segMinX, segMaxX, segMinY, segMaxY).forEach((polygon) => {
        if (isOwnFace(polygon)) return;

        const screenPoly = polygon.points.map((p) => p.screen);
        // Exact bounding-box check: the grid only guarantees the polygon
        // shares a cell with the segment, not a true overlap.
        const polyXs = screenPoly.map((p) => p[0]);
        const polyYs = screenPoly.map((p) => p[1]);
        if (
            Math.max(...polyXs) < segMinX ||
            Math.min(...polyXs) > segMaxX ||
            Math.max(...polyYs) < segMinY ||
            Math.min(...polyYs) > segMaxY
        )
            return;

        screenPoly.forEach((a, i) => {
            const b = screenPoly[(i + 1) % screenPoly.length];
            const t = segmentIntersectionParameter(sP1, sP2, a, b);
            if (t !== null) breakpoints.add(t);
        });

        const [v0, v1, v2] = polygon.points.map((p) => p.coords);
        const basis: [Vec3, Vec3] = [vSub(v1, v0), vSub(v2, v0)];
        const segmentDir = vSub(point3D2, point3D1);
        const depthDiffAt = (t: number): number => {
            const screen = vAdd(sP1, vScale(vSub(sP2, sP1), t));
            const point3D =
                frame.focal === undefined
                    ? vAdd(point3D1, vScale(segmentDir, t))
                    : projectPointOnLine(screen, point3D1, segmentDir, frame);
            const planePoint = projectPointOnPlane(screen, v0, basis, frame);
            if (!point3D || !planePoint) return -Infinity;
            return vDot(point3D, dir) - vDot(planePoint, dir);
        };

        const d0 = depthDiffAt(0);
        const d1 = depthDiffAt(1);
        if (frame.focal === undefined) {
            if (Number.isFinite(d0) && Number.isFinite(d1) && d0 !== d1) {
                const tCross = d0 / (d0 - d1);
                if (tCross > 0 && tCross < 1) breakpoints.add(tCross);
            }
        } else {
            findDepthCrossings(depthDiffAt, d0, d1).forEach((t) =>
                breakpoints.add(t),
            );
        }
        candidates.push({ screenPoly, depthDiffAt, opaque: isOpaque(polygon) });
    });

    // Solids, by where the view ray enters them.
    (c.OBJS.solids as solid_object[]).forEach((solid) => {
        const screenPoly = solid.outline;
        if (
            own.includes(solid) ||
            !solid.isVisible ||
            !solid.projectionDefined ||
            solid.view !== c.view ||
            screenPoly.every(([x]) => x < segMinX) ||
            screenPoly.every(([x]) => x > segMaxX) ||
            screenPoly.every(([, y]) => y < segMinY) ||
            screenPoly.every(([, y]) => y > segMaxY)
        )
            return;
        screenPoly.forEach((a, i) => {
            const b = screenPoly[(i + 1) % screenPoly.length];
            const t = segmentIntersectionParameter(sP1, sP2, a, b);
            if (t !== null) breakpoints.add(t);
        });
        const segmentDir = vSub(point3D2, point3D1);
        const depthDiffAt = (t: number): number => {
            const screen = vAdd(sP1, vScale(vSub(sP2, sP1), t));
            const point3D =
                frame.focal === undefined
                    ? vAdd(point3D1, vScale(segmentDir, t))
                    : projectPointOnLine(screen, point3D1, segmentDir, frame);
            if (!point3D) return -Infinity;
            const entry = solid.entryDepth(screen);
            // Finite where the ray misses it, to find where it does.
            return entry === null ? -1 : vDot(point3D, dir) - entry;
        };
        findDepthCrossings(
            depthDiffAt,
            depthDiffAt(0),
            depthDiffAt(1),
            solid.depthSamples,
        ).forEach((t) => breakpoints.add(t));
        candidates.push({
            screenPoly,
            depthDiffAt,
            opaque: (solid.opacity ?? 0) >= 1,
        });
    });

    const sorted = [...breakpoints].sort((a, b) => a - b);
    const visible: Interval[] = [];
    const hidden: Interval[] = [];
    for (let i = 0; i < sorted.length - 1; i++) {
        const [a, b] = [sorted[i], sorted[i + 1]];
        if (b - a <= GEOMETRY_EPSILON) continue;
        const mid = (a + b) / 2;
        const midScreen = vAdd(sP1, vScale(vSub(sP2, sP1), mid));
        const covering = candidates.filter(({ screenPoly, depthDiffAt }) => {
            if (!pointInPolygon(midScreen, screenPoly)) return false;
            const diff = depthDiffAt(mid);
            return diff > geometryTolerance(diff);
        });
        if (covering.length === 0) visible.push([a, b]);
        else if (!covering.some(({ opaque }) => opaque)) hidden.push([a, b]);
    }
    return { visible: mergeIntervals(visible), hidden: mergeIntervals(hidden) };
}

// The depth (see viewDirection) of `polygon`'s plane at `screen`, or null
// if it projects edge-on.
function planeDepth(
    c: construction,
    polygon: polygon_object,
    screen: Vec2,
): number | null {
    const frame = c.projectionFrame;
    const [v0, v1, v2] = polygon.points.map((p) => p.coords);
    const point = projectPointOnPlane(
        screen,
        v0,
        [vSub(v1, v0), vSub(v2, v0)],
        frame,
    );
    return point && vDot(point, vNormalize(viewDirection(frame))!);
}

// Whether an opaque polygon, other than one of its own faces, hides `point`.
export function isOccluded(c: construction, point: point_object): boolean {
    const [x, y] = point.screen;
    const depth = vDot(
        point.coords,
        vNormalize(viewDirection(c.projectionFrame))!,
    );
    return nearbyPolygons(c, x, x, y, y).some((polygon) => {
        if (
            !isOpaque(polygon) ||
            polygon.points.includes(point) ||
            !pointInPolygon(
                point.screen,
                polygon.points.map((p) => p.screen),
            )
        )
            return false;
        const plane = planeDepth(c, polygon, point.screen);
        if (plane === null) return false;
        const diff = depth - plane;
        return diff > geometryTolerance(diff);
    });
}

// The part of the convex polygon `subject` inside the convex polygon
// `clip`.
function clipPolygon(subject: Vec2[], clip: Vec2[]): Vec2[] {
    const orientation = Math.sign(signedArea(clip));
    return clip.reduce((kept, a, index) => {
        const b = clip[(index + 1) % clip.length];
        const side = ([x, y]: Vec2): number =>
            orientation *
            ((b[0] - a[0]) * (y - a[1]) - (b[1] - a[1]) * (x - a[0]));
        return kept.flatMap((current, position) => {
            const previous = kept[(position + kept.length - 1) % kept.length];
            const [sa, sb] = [side(previous), side(current)];
            const crossing: Vec2[] =
                sa >= 0 !== sb >= 0
                    ? [
                          vAdd(
                              previous,
                              vScale(vSub(current, previous), sa / (sa - sb)),
                          ),
                      ]
                    : [];
            return sb >= 0 ? [...crossing, current] : crossing;
        });
    }, subject);
}

function signedArea(polygon: Vec2[]): number {
    return (
        polygon.reduce((sum, [x0, y0], index) => {
            const [x1, y1] = polygon[(index + 1) % polygon.length];
            return sum + x0 * y1 - x1 * y0;
        }, 0) / 2
    );
}

// Whether the floor veils what of `object` lies behind it: not itself, nor
// a DGPad 3D figure's 2D object, in the screen's plane (see GRID.FRAME2D).
// Undefined while the floor itself is being added.
export const veiled = (
    object: construction_object,
    floor: polygon_object | undefined,
): floor is polygon_object =>
    floor !== undefined &&
    object !== floor &&
    floor.isVisible &&
    !(object.C.GRID.FRAME2D && object.flat);

// The part of the convex polygon `vertices` where `side` is non-negative.
export function clipHalfSpace(
    vertices: readonly Vec3[],
    side: (point: Vec3) => number,
): Vec3[] {
    const kept: Vec3[] = [];
    vertices.forEach((current, index) => {
        const previous =
            vertices[(index + vertices.length - 1) % vertices.length];
        const [a, b] = [side(previous), side(current)];
        if (a >= 0 !== b >= 0)
            kept.push(
                vAdd(previous, vScale(vSub(current, previous), a / (a - b))),
            );
        if (b >= 0) kept.push(current);
    });
    return kept;
}

// Overlaps thinner than this (square pixels), e.g. along the edge two
// faces share, don't order them.
const MIN_OVERLAP = 0.5;

// A polygon, or a convex solid painted as a whole: where the view ray
// enters it tells its depth.
type Painted = polygon_object | solid_object;
const isSolid = (object: Painted): object is solid_object =>
    object.familytype === "solid";
const outlineOf = (object: Painted): Vec2[] =>
    isSolid(object)
        ? object.outline
        : object.points.map((point) => point.screen);
const depthAt = (c: construction, object: Painted, screen: Vec2) =>
    isSolid(object) ? object.entryDepth(screen) : planeDepth(c, object, screen);

// Positive if `p` is behind `q` where their projections overlap, negative
// if in front, 0 if they don't overlap or lie in the same plane.
function depthOrder(c: construction, p: Painted, q: Painted): number {
    if (!isSolid(p) && !isSolid(q)) {
        const [v0, v1, v2] = p.points.map((point) => point.coords);
        const normal = vNormalize(vCross(vSub(v1, v0), vSub(v2, v0)));
        if (
            !normal ||
            q.points.every((point) => {
                const offset = vDot(normal, vSub(point.coords, v0));
                return Math.abs(offset) <= geometryTolerance(offset);
            })
        )
            return 0;
    }
    const [sp, sq] = [p, q].map(outlineOf);
    const overlap = clipPolygon(sp, sq);
    if (overlap.length < 3 || Math.abs(signedArea(overlap)) < MIN_OVERLAP)
        return 0;
    const center = vScale(overlap.reduce(vAdd), 1 / overlap.length);
    if (!pointInPolygon(center, sp) || !pointInPolygon(center, sq)) return 0;
    const [dp, dq] = [p, q].map((object) => depthAt(c, object, center));
    if (dp === null || dq === null) return 0;
    const diff = dp - dq;
    return Math.abs(diff) > geometryTolerance(diff) ? Math.sign(diff) : 0;
}

// Paints the polygons and the solids farthest first wherever their
// projections overlap, as GeoGebra's depth buffer does for faces that don't
// cut through each other. Planes keep their own layer, beneath (see
// polygon_object.plane), and each DGPad level its own order, as in DGPad.
export function paintByDepth(c: construction): void {
    const levels = new Map<number, Painted[]>();
    const add = (object: Painted) => {
        const level = levels.get(object.level);
        if (level) level.push(object);
        else levels.set(object.level, [object]);
    };
    (c.OBJS.polygons as polygon_object[]).forEach((polygon) => {
        if (
            polygon.hasView &&
            polygon.isVisible &&
            !polygon.plane &&
            polygon.view === c.view
        )
            add(polygon);
    });
    (c.OBJS.solids as solid_object[]).forEach((solid) => {
        if (
            solid.hasView &&
            solid.isVisible &&
            solid.projectionDefined &&
            solid.view === c.view
        )
            add(solid);
    });
    levels.forEach((polygons, level) =>
        paintLevelByDepth(c, polygons, c.layer(level, c.prefs.polygon.layer)),
    );
}

function paintLevelByDepth(
    c: construction,
    polygons: Painted[],
    layer: DOMElement,
): void {
    const indices = new Map(polygons.map((polygon, index) => [polygon, index]));
    const nearer: number[][] = polygons.map(() => []);
    const farther = polygons.map(() => 0);
    // The few solids are compared with everything.
    const solids = polygons.filter(isSolid);
    polygons.forEach((p, i) => {
        const xs = outlineOf(p).map((screen) => screen[0]);
        const ys = outlineOf(p).map((screen) => screen[1]);
        (isSolid(p)
            ? polygons
            : [
                  ...nearbyPolygons(
                      c,
                      Math.min(...xs),
                      Math.max(...xs),
                      Math.min(...ys),
                      Math.max(...ys),
                  ),
                  ...solids,
              ]
        ).forEach((q) => {
            const j = indices.get(q);
            if (j === undefined || j <= i) return;
            const order = depthOrder(c, p, q);
            if (order === 0) return;
            const [back, front] = order > 0 ? [i, j] : [j, i];
            nearer[back].push(front);
            farther[front]++;
        });
    });
    // Construction order among those not ordered by depth.
    const ready = polygons.flatMap((_, index) =>
        farther[index] === 0 ? [index] : [],
    );
    const order: number[] = [];
    while (ready.length > 0) {
        const index = ready.shift()!;
        order.push(index);
        nearer[index].forEach((front) => {
            if (--farther[front] > 0) return;
            const position = ready.findIndex((other) => other > front);
            ready.splice(position < 0 ? ready.length : position, 0, front);
        });
    }
    // A cycle is left in construction order.
    polygons.forEach((_, index) => {
        if (farther[index] > 0) order.push(index);
    });
    const position = new Map(
        [...layer.dom().children].map((element, index) => [element, index]),
    );
    const painted = order.map((index) => polygons[index].dom);
    if (
        painted.every(
            (dom, index) =>
                index === 0 ||
                position.get(painted[index - 1].dom())! <
                    position.get(dom.dom())!,
        )
    )
        return;
    painted.forEach((dom) => layer.add(dom));
}

function mergeIntervals(intervals: Interval[]): Interval[] {
    const sorted = [...intervals].sort((a, b) => a[0] - b[0]);
    const merged: Interval[] = [];
    sorted.forEach(([start, end]) => {
        const last = merged[merged.length - 1];
        if (last && start <= last[1] + GEOMETRY_EPSILON)
            last[1] = Math.max(last[1], end);
        else merged.push([start, end]);
    });
    return merged;
}

// The visible and the hidden runs of a 3D polyline, as SVG paths, a run
// crossing its vertices drawn in one piece so that its dashes flow along.
// That of a solid's edge, or of a curve on solids, leaves them out (see
// revolution_object and arcs_object).
export function polylineSplit(
    c: construction,
    points: Vec3[],
    own: readonly solid_object[] = [],
): [string, string] {
    const paths = ["", ""];
    const open = [false, false];
    for (let k = 1; k < points.length; k++) {
        const [p1, p2] = [points[k - 1], points[k]];
        const [s1, s2] = [c.pt3D(p1), c.pt3D(p2)];
        const at = (t: number): string => {
            const [x, y] = vAdd(s1, vScale(vSub(s2, s1), t));
            return `${x} ${y}`;
        };
        const { visible, hidden } = hiddenIntervalsBetween(
            c,
            s1,
            s2,
            p1,
            p2,
            () => false,
            own,
        );
        [visible, hidden].forEach((intervals, kind) => {
            intervals.forEach(([a, b], index) => {
                if (!open[kind] || index > 0 || a > GEOMETRY_EPSILON)
                    paths[kind] += `M${at(a)}`;
                paths[kind] += `L${at(b)}`;
            });
            open[kind] =
                intervals.length > 0 &&
                intervals[intervals.length - 1][1] >= 1 - GEOMETRY_EPSILON;
        });
    }
    return [paths[0], paths[1]];
}

// Renders a set of sub-ranges of [sP1, sP2] as disconnected SVG path
// commands, one "M...L..." per range. Each range starts from its leftmost
// end, its topmost when it is closer to vertical, whichever way the segment
// runs, so that coincident strokes (e.g. [G,C] and [C,G'] with G' on G)
// share the same dash phase instead of filling each other's gaps: never
// from the rounding noise of a vertical one's abscissas.
export function intervalsToPath(
    sP1: Vec2,
    sP2: Vec2,
    intervals: Interval[],
): string {
    return intervals
        .map(([a, b]) => {
            let p0 = vAdd(sP1, vScale(vSub(sP2, sP1), a));
            let p1 = vAdd(sP1, vScale(vSub(sP2, sP1), b));
            const [dx, dy] = vSub(p1, p0);
            if (Math.abs(dx) < Math.abs(dy) ? dy < 0 : dx < 0)
                [p0, p1] = [p1, p0];
            return lineData([p0, p1]);
        })
        .join(" ");
}

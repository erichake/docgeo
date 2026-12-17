import { describe, expect, it } from "vitest";
import {
    bezierPoints,
    clipPolygon,
    clipPolyline,
    clipSegment,
    ellipsePoints,
} from "../../src/objects/screen_clip";
import type { Vec2 } from "../../src/vec";

const within = (points: readonly Vec2[], bound: number) =>
    points.every(([x, y]) => Math.abs(x) <= bound && Math.abs(y) <= bound);

describe("far shapes cut to the square around the view", () => {
    it("keeps a near segment and cuts a far one on its line", () => {
        const near: [Vec2, Vec2] = [
            [0, 0],
            [800, 600],
        ];
        expect(clipSegment(...near)).toEqual(near);
        const [a, b] = clipSegment([400, 250], [400 + 1e10, 250 - 2e10])!;
        expect(a).toEqual([400, 250]);
        expect(b[0] - 400).toBeCloseTo((250 - b[1]) / 2, 3);
        expect(within([b], 1e6)).toBe(true);
        expect(clipSegment([2e10, 0], [3e10, 5])).toBeNull();
    });

    it("splits a polyline where it leaves the square", () => {
        const runs = clipPolyline([
            [0, 0],
            [1e10, 0],
            [1e10, 10],
            [0, 10],
            [10, 10],
        ]);
        expect(runs).toHaveLength(2);
        expect(runs[0][0]).toEqual([0, 0]);
        expect(runs[1].at(-1)).toEqual([10, 10]);
        expect(within(runs.flat(), 1e6)).toBe(true);
    });

    it("cuts a polygon to the square, the view left whole", () => {
        const cut = clipPolygon([
            [-1e10, 300],
            [1e10, 300],
            [0, -1e10],
        ]);
        expect(within(cut, 1e6)).toBe(true);
        const ys = cut.map(([, y]) => y);
        expect(Math.max(...ys)).toBe(300);
        expect(Math.min(...ys)).toBe(-1e6);
    });
});

describe("huge arcs", () => {
    const size: Vec2 = [800, 600];

    it("follow the circle near the view, with few points", () => {
        const radius = 1.6e10;
        const center: Vec2 = [400, 300 - radius];
        const points = ellipsePoints(
            center,
            [radius, 0],
            [0, radius],
            0,
            2 * Math.PI,
            size,
        );
        expect(points.length).toBeLessThan(200);
        const visible = points.filter(
            ([x, y]) => x > -100 && x < 900 && y > -100 && y < 700,
        );
        expect(visible.length).toBeGreaterThan(0);
        visible.forEach(([x, y]) =>
            expect(
                Math.hypot(x - center[0], y - center[1]) - radius,
            ).toBeCloseTo(0, 0),
        );
        // A polygon whose chords stay away from the view: the disk above
        // y = 300 is filled, nothing below.
        const disk = clipPolygon(points);
        const xs = disk.map(([x]) => x);
        expect(Math.min(...xs)).toBeLessThan(0);
        expect(Math.max(...xs)).toBeGreaterThan(800);
        expect(Math.max(...disk.map(([, y]) => y))).toBeLessThan(300.5);
    });

    it("cover the view when it lies inside the disk", () => {
        const radius = 1e8;
        const points = ellipsePoints(
            [400, 300],
            [radius, 0],
            [0, radius],
            0,
            2 * Math.PI,
            size,
        );
        expect(points.length).toBeLessThan(10);
        const disk = clipPolygon(points);
        expect(within(disk, 1e6)).toBe(true);
        expect(Math.min(...disk.map(([x]) => x))).toBeLessThan(0);
        expect(Math.max(...disk.map(([, y]) => y))).toBeGreaterThan(600);
    });

    it("flatten a far Bézier curve near the view only", () => {
        const points = bezierPoints(
            [
                [-1e9, 300],
                [-3e8, 300],
                [3e8, 300],
                [1e9, 300 + 1e3],
            ],
            size,
        );
        expect(points.at(-1)).toEqual([1e9, 1300]);
        expect(points.length).toBeLessThan(100);
    });
});

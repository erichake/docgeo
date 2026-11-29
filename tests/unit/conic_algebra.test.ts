import { describe, expect, it } from "vitest";
import {
    conicConicIntersectionsXY,
    lineConicIntersections,
    otherConicIntersectionsXY,
    realCubicRoots,
    realQuarticRoots,
    type ConicCoeffs,
} from "../../src/objects/conic_algebra";

function closeToOneOf(value: number, candidates: number[], tolerance = 1e-5) {
    expect(candidates.some((c) => Math.abs(c - value) <= tolerance)).toBe(true);
}

describe("realCubicRoots", () => {
    it("finds all three real roots of (x+1)(x-2)(x-3)", () => {
        // x^3 -4x^2 +x +6
        const roots = realCubicRoots(1, -4, 1, 6).sort((a, b) => a - b);
        expect(roots.map((r) => Math.round(r * 1e6) / 1e6)).toEqual([-1, 2, 3]);
    });

    it("finds the single real root when the other two are complex", () => {
        // (x-1)(x^2+1) = x^3 - x^2 + x - 1
        const roots = realCubicRoots(1, -1, 1, -1);
        expect(roots).toHaveLength(1);
        expect(roots[0]).toBeCloseTo(1);
    });
});

describe("realQuarticRoots", () => {
    it("finds 4 real roots: (x+2)(x+1)(x-1)(x-3)", () => {
        const roots = realQuarticRoots(1, -1, -7, 1, 6).sort((a, b) => a - b);
        expect(roots.map((r) => Math.round(r * 1e6) / 1e6)).toEqual([
            -2, -1, 1, 3,
        ]);
    });

    it("finds 2 real roots when the other two are complex", () => {
        // (x-1)(x-2)(x^2+1)
        const roots = realQuarticRoots(1, -3, 3, -3, 2).sort((a, b) => a - b);
        expect(roots.map((r) => Math.round(r * 1e6) / 1e6)).toEqual([1, 2]);
    });

    it("finds a double root alongside two simple ones", () => {
        // (x-1)^2 (x-2)(x+2)
        const roots = realQuarticRoots(1, -2, -3, 8, -4).sort((a, b) => a - b);
        expect(roots.map((r) => Math.round(r * 1e6) / 1e6)).toEqual([
            -2, 1, 1, 2,
        ]);
    });

    it("resolves a near-tangent pair of close roots without merging them", () => {
        // Coefficients of (x-1)(x-1.0001)(x+1)(x-5), built by expanding the
        // roots directly to avoid hand-arithmetic mistakes.
        const build = (roots: number[]): number[] => {
            let poly = [1];
            for (const r of roots) {
                const next = new Array(poly.length + 1).fill(0);
                poly.forEach((coefficient, i) => {
                    next[i] += -r * coefficient;
                    next[i + 1] += coefficient;
                });
                poly = next;
            }
            return poly.reverse();
        };
        const [a, b, c, d, e] = build([1, 1.0001, -1, 5]);
        const found = realQuarticRoots(a, b, c, d, e).sort((x, y) => x - y);
        expect(found).toHaveLength(4);
        closeToOneOf(1, found);
        closeToOneOf(1.0001, found);
        closeToOneOf(-1, found);
        closeToOneOf(5, found);
    });

    it("returns no roots for a fully complex quartic", () => {
        expect(realQuarticRoots(1, 0, 0, 0, 1)).toHaveLength(0);
    });

    it("degrades to a cubic solve when the leading coefficient vanishes", () => {
        // 0*x^4 + x^3 -6x^2+11x-6 = (x-1)(x-2)(x-3)
        const roots = realQuarticRoots(0, 1, -6, 11, -6).sort((a, b) => a - b);
        expect(roots.map((r) => Math.round(r * 1e6) / 1e6)).toEqual([1, 2, 3]);
    });
});

describe("lineConicIntersections", () => {
    it("finds both crossings of a line through a circle-shaped conic, sorted by t", () => {
        // x^2+y^2-4=0 (circle radius 2), line y=0 from x=-5 going +x.
        const coeffs: ConicCoeffs = [1, 0, 1, 0, 0, -4];
        const roots = lineConicIntersections([-5, 0, 0], [1, 0, 0], coeffs);
        expect(roots).toHaveLength(2);
        expect(roots[0]).toBeLessThan(roots[1]);
        expect(roots[0]).toBeCloseTo(3); // x=-2
        expect(roots[1]).toBeCloseTo(7); // x=2
    });

    it("returns no roots for a line that misses the conic", () => {
        const coeffs: ConicCoeffs = [1, 0, 1, 0, 0, -4];
        const roots = lineConicIntersections([-5, 10, 0], [1, 0, 0], coeffs);
        expect(roots).toHaveLength(0);
    });
});

describe("conicConicIntersectionsXY", () => {
    it("recovers 4 real intersections including 2 shared construction points", () => {
        // Two conics deliberately fit so their coefficients are unrelated,
        // but both satisfied by (1, 0.5) and (-0.5, 1.2) (verified via the
        // same construction used to validate the algorithm in Python).
        const conic1: ConicCoeffs = [
            0.11671405852770718, -0.048718480886940876, -0.5187291490120317,
            -0.5175725232068022, -0.1787512608082001, 0.6442756227796735,
        ];
        const conic2: ConicCoeffs = [
            0.5569196242176728, -0.06161431081146326, -0.554289228530151,
            -0.5699684839225485, 0.2208077604824313, 0.0720244420019293,
        ];
        const points = conicConicIntersectionsXY(conic1, conic2);
        expect(points.length).toBeGreaterThanOrEqual(2);
        for (const [px, py] of [
            [1, 0.5],
            [-0.5, 1.2],
        ]) {
            expect(
                points.some(([x, y]) => Math.hypot(x - px, y - py) < 1e-4),
            ).toBe(true);
        }
        for (const [x, y] of points) {
            const evaluate = ([a, b, c, d, e, f]: ConicCoeffs) =>
                a * x * x + b * x * y + c * y * y + d * x + e * y + f;
            expect(Math.abs(evaluate(conic1))).toBeLessThan(1e-6);
            expect(Math.abs(evaluate(conic2))).toBeLessThan(1e-6);
        }
    });

    it("returns no points for two conics that don't meet in real space", () => {
        // Two small, far-apart circles.
        const conic1: ConicCoeffs = [1, 0, 1, 0, 0, -1]; // centered origin, r=1
        const conic2: ConicCoeffs = [1, 0, 1, -20, 0, 99]; // centered (10,0), r=1
        expect(conicConicIntersectionsXY(conic1, conic2)).toHaveLength(0);
    });

    it("finds a point of an ellipse among the feet of its normals", () => {
        // A small resolvent root makes Ferrari's formulas imprecise.
        const conic: ConicCoeffs = [
            0.12327122976627725, 0.032738170808239375, 0.12523646746248074,
            -0.6201551109907205, -0.058948003916842365, 0.761564845858753,
        ];
        const [a, b, c, d, e] = conic;
        const [p, q] = [2.1470945055124813, -0.16979899294826103];
        const normals: ConicCoeffs = [
            b,
            2 * (c - a),
            -b,
            e + 2 * a * q - p * b,
            b * q - 2 * p * c - d,
            d * q - p * e,
        ];
        const points = conicConicIntersectionsXY(conic, normals);
        expect(points.some(([x, y]) => Math.hypot(x - p, y - q) < 1e-9)).toBe(
            true,
        );
    });

    it("finds a point once from both conics' equations", () => {
        const conic1: ConicCoeffs = [
            0.08803645335176218, -0.3660364733204855, 0.21892785473942517,
            -0.3400736664536317, 0.768570933833445, 0.3224687559294824,
        ];
        const conic2: ConicCoeffs = [
            0.14107278290763675, -0.07795709683460444, 0.06742340926465305,
            -0.6418788845244988, 0.16217021831071468, 0.7288124331771422,
        ];
        expect(conicConicIntersectionsXY(conic1, conic2)).toHaveLength(4);
    });
});

describe("conicConicIntersectionsXY at a same x", () => {
    // Two crossings at each x: a double root of the resultant, only known
    // to the square root of the rounding errors.
    it("finds the four crossings of an ellipse and a circle of its center", () => {
        const circle: ConicCoeffs = [1, 0, 1, 0, 0, -25];
        const norm = Math.hypot(1 / 36, 1 / 16, 1);
        const ellipse = [1 / 36, 0, 1 / 16, 0, 0, -1].map(
            (value) => -value / norm,
        ) as unknown as ConicCoeffs;
        const points = conicConicIntersectionsXY(circle, ellipse);
        expect(points).toHaveLength(4);
        points.forEach(([x, y]) => {
            expect(Math.abs(x)).toBeCloseTo(Math.sqrt(16.2), 9);
            expect(Math.abs(y)).toBeCloseTo(Math.sqrt(8.8), 9);
        });
    });
});

describe("otherConicIntersectionsXY", () => {
    const circle: ConicCoeffs = [1, 0, 1, 0, 0, -25];
    const ellipse: ConicCoeffs = [1 / 36, 0, 1 / 16, 0, 0, -1];
    const [x, y] = [Math.sqrt(16.2), Math.sqrt(8.8)];

    it("gives the other two, the first one left of i", () => {
        const points = otherConicIntersectionsXY(
            circle,
            ellipse,
            [x, y],
            [-x, y],
        );
        expect(points.map((p) => p.map((v) => +v.toFixed(9)))).toEqual([
            [+(-x).toFixed(9), +(-y).toFixed(9)],
            [+x.toFixed(9), +(-y).toFixed(9)],
        ]);
        // i and j swapped: i still left of the first one to the second.
        const swapped = otherConicIntersectionsXY(
            circle,
            ellipse,
            [-x, y],
            [x, y],
        );
        expect(swapped[0][0]).toBeCloseTo(-x, 9);
    });

    it("gives those the quartic finds, besides i and j", () => {
        const conic1: ConicCoeffs = [
            0.08803645335176218, -0.3660364733204855, 0.21892785473942517,
            -0.3400736664536317, 0.768570933833445, 0.3224687559294824,
        ];
        const conic2: ConicCoeffs = [
            0.14107278290763675, -0.07795709683460444, 0.06742340926465305,
            -0.6418788845244988, 0.16217021831071468, 0.7288124331771422,
        ];
        const all = conicConicIntersectionsXY(conic1, conic2);
        for (const [i, j] of [
            [0, 1],
            [0, 2],
            [1, 3],
            [2, 3],
        ]) {
            const others = otherConicIntersectionsXY(
                conic1,
                conic2,
                all[i],
                all[j],
            );
            const expected = all.filter((_, k) => k !== i && k !== j);
            expect(others).toHaveLength(2);
            others.forEach(([px, py]) =>
                expect(
                    expected.some(
                        ([qx, qy]) => Math.hypot(px - qx, py - qy) < 1e-7,
                    ),
                ).toBe(true),
            );
        }
    });

    it("gives none where i and j are not on both conics", () => {
        expect(
            otherConicIntersectionsXY(circle, ellipse, [5, 0], [0, 5]),
        ).toEqual([]);
    });

    it("gives the double point where the other two meet", () => {
        // y = x² - 1 and the circle of center (0, 0) through (±1, 0):
        // they touch at (0, -1).
        const parabola: ConicCoeffs = [1, 0, 0, 0, -1, -1];
        const unit: ConicCoeffs = [1, 0, 1, 0, 0, -1];
        const points = otherConicIntersectionsXY(
            unit,
            parabola,
            [1, 0],
            [-1, 0],
        );
        expect(points).toHaveLength(1);
        expect(points[0][0]).toBeCloseTo(0, 6);
        expect(points[0][1]).toBeCloseTo(-1, 6);
    });
});

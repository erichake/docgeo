import { describe, expect, it } from "vitest";
import { SPECIAL } from "../../src/special_functions";
import {
    evaluateFormula,
    NO_VIEW,
    parseFormula,
} from "../../src/import/dgp_formula";

const simpson = (f: (t: number) => number, x: number) => {
    const n = 20000;
    const h = x / n;
    let sum = f(0) + f(x);
    for (let i = 1; i < n; i++) sum += f(i * h) * (i % 2 ? 4 : 2);
    return (sum * h) / 3;
};
const GAMMA = 0.5772156649015329;

describe("special functions", () => {
    it.each([0.01, 0.5, 2, 3.99, 4.01, 7, 20])("are exact at ±%f", (x) => {
        const over = (f: (t: number) => number, at0: number) => (t: number) =>
            t ? f(t) / t : at0;
        const log = GAMMA + Math.log(x);
        const si = simpson(over(Math.sin, 1), x);
        expect(SPECIAL.Si(x)).toBeCloseTo(si, 9);
        expect(SPECIAL.Si(-x)).toBeCloseTo(-si, 9);
        expect(SPECIAL.Ci(x)).toBeCloseTo(
            log +
                simpson(
                    over((t) => Math.cos(t) - 1, 0),
                    x,
                ),
            9,
        );
        const ei = (x: number) => log + simpson(over(Math.expm1, 1), x);
        expect(SPECIAL.Ei(x) / ei(x)).toBeCloseTo(1, 8);
        expect(SPECIAL.Ei(-x)).toBeCloseTo(ei(-x), 8);
        expect(SPECIAL.erf(x)).toBeCloseTo(
            (2 / Math.sqrt(Math.PI)) * simpson((t) => Math.exp(-t * t), x),
            9,
        );
    });

    it("have GeoGebra's values at their ends", () => {
        expect(SPECIAL.Si(0)).toBe(0);
        expect(SPECIAL.Ci(0)).toBe(-Infinity);
        expect(SPECIAL.Ci(-2)).toBeNaN();
        expect(SPECIAL.Ei(0)).toBe(-Infinity);
        expect(SPECIAL.Ei(-30)).toBeCloseTo(-3.02155201e-15, 22);
        expect(SPECIAL.erf(10)).toBe(1);
    });

    it("are in radians, and leave their names to functions of the script", () => {
        const value = (source: string) =>
            evaluateFormula(parseFormula(source), {
                resolveIdentifier: () => null,
                view: () => ({ ...NO_VIEW, degrees: true }),
            });
        expect(value("Si(1)")).toBe(SPECIAL.Si(1));
        expect(parseFormula("Si(1, 2)").kind).toBe("userCall");
    });
});

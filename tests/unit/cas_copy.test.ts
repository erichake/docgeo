import { describe, expect, it } from "vitest";
import { casText } from "../../src/editor/cas_copy";
import { parseFormula, withObjects } from "../../src/import/dgp_formula";

const shown = {
    names: ["a"],
    symbols: [
        ["x", "A"],
        ["y", "A"],
        ["k", "M"],
    ] as [string, string][],
    numeric: false,
    digits: 2,
};
const answer = (text: string, name?: string, variables?: string[]) => ({
    node: withObjects(new Set(), () => parseFormula(text)),
    shown,
    name,
    variables,
});

describe("Answers of the computer algebra view copied", () => {
    it("for Maxima and Mathematica", () => {
        const point = answer("[(dgs0 + dgs2*(1 - dgs0))/2, -sqrt(2)*dgs1^2]");
        expect(casText(point, "Maxima")).toBe(
            "[(x_A + k_M*(1 - x_A))/2, -sqrt(2)*y_A^2]",
        );
        expect(casText(point, "Mathematica")).toBe(
            "{(Subscript[x, A] + Subscript[k, M]*(1 - Subscript[x, A]))/2, -Sqrt[2]*Subscript[y, A]^2}",
        );
        const solved = answer("[x == -1/dg0, x == pi + atan(2)]");
        expect(casText(solved, "Maxima")).toBe("[x = -1/a, x = %pi + atan(2)]");
        expect(casText(solved, "Mathematica")).toBe(
            "{x == -1/a, x == Pi + ArcTan[2]}",
        );
        expect(casText(answer("(a - b) - (c - 2^(1/3))"), "Maxima")).toBe(
            "a - b - (c - 2^(1/3))",
        );
        expect(casText(answer("x^2 + dg0", "f", ["x"]), "Mathematica")).toBe(
            "f[x_] := x^2 + a",
        );
        expect(casText(answer("1.5e-7", "k"), "Maxima")).toBe("k : 1.5e-7");
        expect(casText(answer("1.5e-7", "k"), "Mathematica")).toBe(
            "k = 1.5*^-7",
        );
    });
});

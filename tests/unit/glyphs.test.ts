import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { glyphPath, readWoff } from "../../src/editor/glyphs";

const font = (name: string) =>
    readWoff(
        new Uint8Array(
            readFileSync(`node_modules/katex/dist/fonts/KaTeX_${name}.woff`),
        ).buffer,
    );

describe("KaTeX glyphs as paths", () => {
    it("draws a glyph from its origin, on its baseline, at its size", async () => {
        const main = await font("Main-Regular");
        const d = glyphPath(main, "x".codePointAt(0)!, 100, 50, 20)!;
        expect(d).toMatch(/^M[\d. ]+[LQ].*Z$/);
        const numbers = d.match(/-?[\d.]+/g)!.map(Number);
        const xs = numbers.filter((_, i) => i % 2 === 0);
        const ys = numbers.filter((_, i) => i % 2 === 1);
        // An "x" stands on its baseline, half an em high at most.
        expect(Math.min(...xs)).toBeGreaterThanOrEqual(99);
        expect(Math.max(...xs)).toBeLessThan(112);
        expect(Math.max(...ys)).toBeCloseTo(50, 0);
        expect(Math.min(...ys)).toBeGreaterThan(40);
    });

    it("draws nothing for a space", async () => {
        const main = await font("Main-Regular");
        expect(glyphPath(main, 32, 0, 0, 10)).toBe("");
    });

    // Drawn as a text, in the font the browser falls back on.
    it("has no path for a character the font lacks", async () => {
        const main = await font("Main-Regular");
        expect(glyphPath(main, "é".codePointAt(0)!, 0, 0, 10)).toBeNull();
        const size1 = await font("Size1-Regular");
        expect(glyphPath(size1, "∑".codePointAt(0)!, 0, 0, 10)).toMatch(/Z$/);
    });
});

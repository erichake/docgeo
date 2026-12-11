import { describe, expect, it } from "vitest";
import "../../src/construction";
import type { construction } from "../../src/construction";
import { importDgp } from "../../src/dgp_importer";
import { figureObjects } from "../../src/dgo";
import { add, figureIndex, lineOf, resolve } from "../../src/editor/figure";
import { isCommand } from "../../src/editor/catalog";
import { parseLine } from "../../src/editor/text";
import type { fixed_angle_object } from "../../src/objects/fixed_angle_object";
import { createConstruction, disposeFigures, expectClose } from "./figures";

disposeFigures();

const line = (c: construction, name: string) =>
    lineOf(c.getObj(name)!, figureIndex(c), figureObjects(c));
const type = (c: construction, source: string) =>
    add(c, resolve(c, parseLine(source, isCommand)));

function figure(angle: string, trigo: boolean, degrees = true) {
    const c = createConstruction();
    importDgp(
        c,
        `P1=Point("P1",2,0);
P2=Point("P2",0,0);
k=Expression("k","","","","2","0","0");
A1=FixedAngle("A1",P1,P2,"${angle}",${trigo});
STL(A1,"p:0");
SetGeneralStyle("degree:${degrees}");`,
    );
    return c;
}

const direction = (c: construction, name: string) =>
    (c.getObj(name) as fixed_angle_object).VEC;

describe("A fixed angle in the editor", () => {
    it("writes DGPad's fixed angles in a line that gives them back", () => {
        for (const [angle, trigo, degrees, written] of [
            ["48", true, true, "A1 = FixedAngle(P1, P2, 48°)"],
            ["48", false, true, "A1 = FixedAngle(P1, P2, -48°)"],
            ["k*24", true, true, "A1 = FixedAngle(P1, P2, k*24)"],
            ["k*24", false, true, "A1 = FixedAngle(P1, P2, -(k*24))"],
            ["0.5", true, false, "A1 = FixedAngle(P1, P2, 0.5)"],
        ] as const) {
            const c = figure(angle, trigo, degrees);
            const before = [...direction(c, "A1")];
            expect(line(c, "A1")).toBe(written);
            const copy = written.replace("A1", "A2");
            type(c, copy);
            expectClose(direction(c, "A2"), before);
            expect(line(c, "A2")).toBe(copy);
        }
    });

    it("takes a number in the figure's unit, and shows the angle's size", () => {
        const c = figure("48", true, false);
        type(c, "A2 = FixedAngle(P1, P2, -1.5)");
        expect(line(c, "A2")).toBe("A2 = FixedAngle(P1, P2, -1.5)");
        expectClose(direction(c, "A2"), [Math.cos(-1.5), Math.sin(-1.5), 0]);
        expect(c.getObj("A2")!.precision).toBe(0);
    });

    it("shows the size of a negative angle", () => {
        const angle = figure("-48", true).getObj("A1") as fixed_angle_object;
        angle.project();
        angle.render();
        expect(angle.valueText!.text()).toBe("48°");
    });
});

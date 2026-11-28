import { describe, expect, it } from "vitest";
import { userEvent } from "vitest/browser";
import { describeDgo, readDgo } from "../../src/dgo";
import { add, resolve } from "../../src/editor/figure";
import { isCommand } from "../../src/editor/catalog";
import { parseLine } from "../../src/editor/text";
import { createEvent } from "../../src/objects/event_object";
import type { expression_object } from "../../src/objects/expression_object";
import type { point_object } from "../../src/objects/point_object";
import { parseProgram } from "../../src/import/dgp_formula";
import { createConstruction, disposeFigures } from "./figures";

disposeFigures();

function setup(line: string, space = false) {
    const c = createConstruction([800, 600]);
    readDgo(c, {
        dgo: 1,
        v: { o: [400, 300], u: 40, w: 800, h: 600, ...(space && { "3d": 1 }) },
        o: [
            ["Pt", "A", [0, 0]],
            ["Pt", "B", [3, 0]],
            ["Pt", "C", [0, 3]],
            ["Ex", "n", { t: "", v: 0, xy: [20, 20] }],
        ],
    });
    const owner = add(c, resolve(c, parseLine(line, isCommand)));
    c.flush();
    c.reveal();
    const n = c.getObj("n") as expression_object;
    const program = () =>
        createEvent(
            c,
            undefined,
            owner,
            {
                program: parseProgram("n.setExpression(n + 1);"),
                refs: new Map([["n", n]]),
                targets: new Map([["n", n]]),
                vec3: space,
            },
            "down",
        );
    return { c, owner, n, program };
}

describe("Press programs", () => {
    // Clicked away from the points A, B and C, at a fraction of its box.
    const click = (element: Element, at?: [number, number]) => {
        const { width, height } = element.getBoundingClientRect();
        return userEvent.click(
            element,
            at && { position: { x: at[0] * width, y: at[1] * height } },
        );
    };

    it.each([
        ["sector", "q = CenterSector(A, B, C)", false],
        ["angle", "q = Angle(B, A, C)", false],
        ["number", "q = 123", false],
        ["list", "q = Sequence((i, 1), i, 1, 3)", false],
        ["sphere", "q = Sphere(A, B)", true, [0.3, 0.6]],
        ["solid", "q = Cylinder(A, C, 2)", true],
        ["region", "q = x > 0 && y > 0", false, [0.7, 0.3]],
    ] as [string, string, boolean, [number, number]?][])(
        "runs once when a %s is clicked, including after saving",
        async (_, line, space, at) => {
            const { c, owner, n, program } = setup(line, space);
            program();
            c.flush();
            await click(owner.dom.dom(), at);
            await expect.poll(() => n.value).toBe(1);
            const saved = await describeDgo(c);
            c.dispose();
            const restored = createConstruction([800, 600]);
            readDgo(restored, saved);
            restored.reveal();
            await click(restored.getObj("q")!.dom.dom(), at);
            await expect
                .poll(() => (restored.getObj("n") as expression_object).value)
                .toBe(2);
        },
    );

    it("runs an unfilled circle's program from its outline, not from its disk", async () => {
        const { c, owner, n, program } = setup("q = Circle(A, B)");
        program();
        c.flush();
        const disk = owner.dom.dom().getBoundingClientRect();
        const svg = owner.dom.dom().closest("svg:not(svg svg)")!;
        const frame = svg.getBoundingClientRect();
        await userEvent.click(svg, {
            position: {
                x: disk.left + 0.35 * disk.width - frame.left,
                y: disk.top + 0.5 * disk.height - frame.top,
            },
        });
        c.flush();
        expect(n.value).toBe(0);
        await click(owner.dom.dom(), [0.01, 0.5]);
        await expect.poll(() => n.value).toBe(1);
    });

    it("does not trigger a sector's click program during a drag or a cancelled gesture", () => {
        const { c, owner, n, program } = setup("q = CenterSector(A, B, C)");
        program();
        c.flush();
        const target = owner.dom.dom();
        const dispatch = (type: string, clientX: number) =>
            target.dispatchEvent(
                new PointerEvent(type, {
                    isPrimary: true,
                    pointerId: 1,
                    bubbles: true,
                    clientX,
                }),
            );
        dispatch("pointerdown", 430);
        dispatch("pointerup", 460);
        c.flush();
        expect(n.value).toBe(0);
        dispatch("pointerdown", 430);
        dispatch("pointercancel", 430);
        dispatch("pointerup", 430);
        c.flush();
        expect(n.value).toBe(0);
    });

    it("leaves a constructed point transparent until it has a press program, and again after removal", async () => {
        const { c, owner, n, program } = setup("q = Midpoint(A, B)");
        const point = owner as point_object;
        const area = point.dom.find("circle")!.dom();
        expect(getComputedStyle(area).pointerEvents).toBe("none");
        const event = program();
        c.flush();
        expect(getComputedStyle(area).pointerEvents).toBe("all");
        const before = [...point.coords];
        await userEvent.click(area);
        await expect.poll(() => n.value).toBe(1);
        expect(point.coords).toEqual(before);
        c.removeObject(event);
        c.flush();
        expect(getComputedStyle(area).pointerEvents).toBe("none");
    });
});

import { describe, expect, it } from "vitest";
import { userEvent } from "vitest/browser";
import { describeDgo, readDgo } from "../../src/dgo";
import {
    add,
    addEvent,
    redefine,
    resolve,
    setDynamicColors,
} from "../../src/editor/figure";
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
            "click",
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

    it("runs a shape's press and release programs, released anywhere, including after saving", async () => {
        const run = (c: ReturnType<typeof setup>["c"]) => {
            const target = c.getObj("q")!.dom.dom();
            const event = (type: string) =>
                new PointerEvent(type, {
                    isPrimary: true,
                    pointerId: 1,
                    bubbles: true,
                    clientX: 430,
                });
            target.dispatchEvent(event("pointerdown"));
            c.flush();
            const pressed = (c.getObj("n") as expression_object).value;
            document.body.dispatchEvent(event("pointerup"));
            c.flush();
            return [pressed, (c.getObj("n") as expression_object).value];
        };
        const { c, owner, n } = setup("q = CenterSector(A, B, C)");
        [
            ["down", "n.setExpression(n + 1);"],
            ["up", "n.setExpression(n + 10);"],
        ].forEach(([gesture, source]) =>
            createEvent(
                c,
                undefined,
                owner,
                {
                    program: parseProgram(source),
                    refs: new Map([["n", n]]),
                    targets: new Map([["n", n]]),
                    vec3: false,
                },
                gesture as "down" | "up",
            ),
        );
        c.flush();
        expect(run(c)).toEqual([1, 11]);
        const saved = await describeDgo(c);
        expect(
            saved.o.flatMap(([tag, , p]) =>
                tag === "Evt" ? [(p as { e: string }).e] : [],
            ),
        ).toEqual(["press", "up"]);
        c.dispose();
        const restored = createConstruction([800, 600]);
        readDgo(restored, saved);
        restored.reveal();
        expect(run(restored)).toEqual([12, 22]);
    });

    it("leaves clickable only the object pressed, not what its program sets", () => {
        const { c, owner, n, program } = setup("q = Circle(A, B)");
        program();
        c.flush();
        expect(owner.clickable).toBe(true);
        expect(n.clickable).toBe(false);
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

    it.each([
        [
            "sectors",
            "d = Sequence(CenterSector(A, Rotation(A, B, k*360/a), Rotation(A, B, (k+1)*360/a)), k, 0, a-1)",
        ],
        [
            "polygons",
            "d = Sequence(Polygon((k, 0), (k+1, 0), (k+1, 1), (k, 1)), k, 0, a-1)",
        ],
    ])(
        "tells the program of a Sequence of %s which element was pressed, and colors each",
        async (_, sequence) => {
            const c = createConstruction([800, 600]);
            readDgo(c, {
                dgo: 1,
                v: { o: [400, 300], u: 40, w: 800, h: 600 },
                o: [],
            });
            [
                "A = (0, 0)",
                "B = (3, 0)",
                "a = 4",
                "L = [0, 0, 0, 0]",
                sequence,
                "num = Sum(L)",
            ].forEach((line) => add(c, resolve(c, parseLine(line, isCommand))));
            const studio = { prefs: c.prefs, scene: c };
            const event = addEvent(c, c.getObj("d")!, "click");
            await redefine(
                studio,
                event,
                resolve(
                    c,
                    {
                        name: event.name,
                        definition: {
                            kind: "formula",
                            source: "var t = L;\nt[k] = 1 - t[k];\nL.setExpression(t);",
                        },
                    },
                    event,
                ),
            );
            const scene = studio.scene;
            setDynamicColors(
                scene,
                [scene.getObj("d")!],
                'L[k] == 1 ? "orange" : [1, 1, 1]',
            );
            scene.flush();
            scene.reveal();
            const color = scene.getObj("d")!.stroke_color;
            const pressed = async (figure: typeof scene, rank: number) => {
                const part = figure
                    .getObj("d")!
                    .dom.dom()
                    .querySelector(`[data-rank="${rank}"]`)!;
                await userEvent.click(part);
                figure.flush();
            };
            const state = (figure: typeof scene) => [
                (figure.getObj("L") as expression_object).value,
                (figure.getObj("num") as expression_object).value,
                [
                    ...figure
                        .getObj("d")!
                        .dom.dom()
                        .querySelectorAll("[data-rank]"),
                ].map((part) => getComputedStyle(part).stroke),
            ];
            const white = "rgb(255, 255, 255)";
            const orange = "rgb(255, 165, 0)";
            await pressed(scene, 2);
            await expect
                .poll(() => state(scene))
                .toEqual([[0, 0, 1, 0], 1, [white, white, orange, white]]);
            await pressed(scene, 0);
            await pressed(scene, 2);
            await expect
                .poll(() => state(scene))
                .toEqual([[1, 0, 0, 0], 1, [orange, white, white, white]]);
            // Its own color kept, whatever its elements'.
            expect(scene.getObj("d")!.stroke_color).toBe(color);
            const saved = await describeDgo(scene);
            scene.dispose();
            const restored = createConstruction([800, 600]);
            readDgo(restored, saved);
            restored.reveal();
            await pressed(restored, 3);
            await expect
                .poll(() => state(restored))
                .toEqual([[1, 0, 0, 1], 2, [orange, white, white, orange]]);
            restored.dispose();
        },
    );
});

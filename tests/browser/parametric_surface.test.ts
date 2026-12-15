import { describe, expect, it } from "vitest";
import "../../src/construction";
import type { construction } from "../../src/construction";
import { describeDgo, figureObjects, readDgo } from "../../src/dgo";
import { isCommand } from "../../src/editor/catalog";
import {
    add,
    entryOf,
    figureIndex,
    lineOf,
    resolve,
} from "../../src/editor/figure";
import { parseLine, TextError } from "../../src/editor/text";
import { branches, pick } from "../../src/editor/pick";
import type { parametric_surface_object } from "../../src/objects/parametric_surface_object";
import type { point_on_object } from "../../src/objects/point_on_object";
import type { point_object } from "../../src/objects/point_object";
import { viewDirection } from "../../src/projection";
import { vNormalize, vScale, type Vec3 } from "../../src/vec";
import { createConstruction, disposeFigures, expectClose } from "./figures";

disposeFigures();

const expectNear = (actual: readonly number[], expected: readonly number[]) =>
    actual.forEach((x, k) => expect(x).toBeCloseTo(expected[k], 3));

const write = (c: construction, text: string) => {
    const object = add(c, resolve(c, parseLine(text, isCommand)));
    c.flush();
    return object;
};
const lines = (c: construction) => {
    const objects = figureObjects(c);
    const index = figureIndex(c);
    return objects.map((object) => lineOf(object, index, objects));
};

function scene(space = true): construction {
    const c = createConstruction([800, 600]);
    readDgo(c, {
        dgo: 1,
        v: { o: [400, 300], u: 60, w: 800, h: 600, ...(space && { "3d": 1 }) },
        deg: 0,
        o: [],
    } as never);
    c.flush();
    return c;
}

describe("Parametric surfaces", () => {
    it("are written back as typed, and read back from their entry", async () => {
        const c = scene();
        write(c, "r = 2");
        [
            [
                "s = Surface((r cos(u) cos(v), r sin(u) cos(v), r sin(v)), u, 0, 2π, v, -π/2, π/2)",
                "s = Surface((r cos(u) cos(v), r sin(u) cos(v), r sin(v)), u, 0, 2π, v, -π/2, π/2)",
            ],
            [
                "h = Surface(t cos(w), t sin(w), w/3, t, -1, 1, w, 0, r)",
                "h = Surface((t cos(w), t sin(w), w/3), t, -1, 1, w, 0, r)",
            ],
        ].forEach(([typed, written]) => {
            write(c, typed);
            expect(lines(c).at(-1)).toBe(written);
            expect(figureObjects(c).at(-1)!.defined, typed).toBe(true);
        });
        const index = figureIndex(c);
        figureObjects(c).forEach((object) => {
            const line = lineOf(object, index, figureObjects(c))!;
            const { overload, args } = resolve(
                c,
                parseLine(line, isCommand),
                object,
            );
            const [tag, parameters] = entryOf(object, index);
            expect(overload.tag, line).toBe(tag);
            if (tag === "PSurf")
                expect(
                    overload.encode(args, (other) => index.get(other)!),
                ).toEqual(parameters);
        });
        expect(entryOf(c.getObj("h")!, index)[1]).toEqual([
            "[t cos(w), t sin(w), w/3]",
            -1,
            1,
            0,
            ["r", { r: 0 }],
            "t",
            "w",
        ]);
        const copy = scene();
        readDgo(copy, await describeDgo(c));
        copy.flush();
        expect(lines(copy)).toEqual(lines(c));
        const sphere = copy.getObj("s") as parametric_surface_object;
        expect(sphere.at(0, 0)).toEqual([2, 0, 0]);
        // It hides what lies behind it.
        expect(sphere.entryDepth(copy.pt3D([0, 0, 0]))).not.toBeNull();
    });

    it("carry points, set by (u, v), designated and dragged", async () => {
        const c = scene();
        write(
            c,
            "s = Surface((2cos(u) cos(v), 2sin(u) cos(v), 2sin(v)), u, 0, 2π, v, -π/2, π/2)",
        );
        const s = c.getObj("s") as parametric_surface_object;
        const P = write(c, "P = Point(s, 1, 0.5)") as point_on_object;
        expectClose(P.coords, s.at(1, 0.5)!);
        expect(lines(c)[1]).toBe("P = Point(s, 1, 0.5)");
        const copy = scene();
        readDgo(copy, await describeDgo(c));
        copy.flush();
        expect(lines(copy)).toEqual(lines(c));
        // Seen from the camera, on the near side, it isn't hidden; its
        // opposite is.
        const front = vScale(vNormalize(viewDirection(c.projectionFrame))!, -1);
        const near = vScale(
            vNormalize([front[0] + 0.3, front[1], front[2] + 0.2])!,
            2,
        );
        const hit = pick(c, c.pt3D(near)).find(({ object }) => object === s)!;
        const Q = add(c, {
            name: "Q",
            overload: resolve(c, parseLine("Q = Point(s, 0, 0)", isCommand))
                .overload,
            args: [s, 0, 0],
        }) as point_on_object;
        Q.alpha = Q.alphaFor(hit.at)!;
        c.invalidateGeometry(Q);
        c.flush();
        expectNear(Q.coords, near);
        expect(s.hides(Q.coords)).toBe(false);
        expect(s.hides(vScale(near, -1) as Vec3)).toBe(true);
        // Dragged, it follows the pointer on its sheet.
        const target = vScale(
            vNormalize([front[0], front[1] + 0.4, front[2]])!,
            2,
        );
        const [x, y] = c.pt3D(target);
        Q.mousedrag(
            new PointerEvent("pointermove", { clientX: x, clientY: y }),
        );
        c.flush();
        expectNear(Q.coords, target);
        // Beyond its edge, along it.
        const h = write(c, "h = Surface((u, v, 0), u, 0, 1, v, 0, 1)");
        const R = write(c, "R = Point(h, 0.5, 0.5)") as point_on_object;
        const [ex, ey] = c.pt3D([3, 0.5, 0]);
        R.mousedrag(
            new PointerEvent("pointermove", { clientX: ex, clientY: ey }),
        );
        c.flush();
        expectNear(R.coords, [1, 0.5, 0]);
        expect(h.defined).toBe(true);
    });

    it("meet lines, their points sorted along them", async () => {
        const c = scene();
        write(
            c,
            "s = Surface(((2 + cos(v)) cos(u), (2 + cos(v)) sin(u), sin(v)), u, 0, 2π, v, 0, 2π)",
        );
        write(c, "A = (-5, 0, 0)");
        write(c, "B = (5, 0, 0)");
        const d = write(c, "d = Line(A, B)");
        const s = c.getObj("s")!;
        [-3, -1, 1, 3].forEach((x, k) => {
            const I = write(c, `I${k + 1} = Intersection(d, s, ${k + 1})`);
            expectNear((I as point_object).coords, [x, 0, 0]);
        });
        expect(write(c, "J = Intersection(d, s, 5)").defined).toBe(false);
        expect(lines(c)[4]).toBe("I1 = Intersection(d, s, 1)");
        const copy = scene();
        readDgo(copy, await describeDgo(c));
        copy.flush();
        expect(lines(copy)).toEqual(lines(c));
        expectNear((copy.getObj("I3") as point_object).coords, [1, 0, 0]);
        // The intersection tool offers each of them.
        const points = branches(c, d, s);
        expect(points.length).toBe(4);
        points.forEach((point, k) =>
            expectNear(point!, [[-3, -1, 1, 3][k], 0, 0]),
        );
        // And those of a surface z = f(x, y).
        write(c, "g(x, y) = x^2 + y^2 - 4");
        const z = branches(c, d, c.getObj("g")!);
        expectNear(z[0]!, [-2, 0, 0]);
        expectNear(z[1]!, [2, 0, 0]);
    });

    it("are refused in the plane", () => {
        const c = scene(false);
        expect(() =>
            write(c, "s = Surface((a u, v, u v), u, 0, 1, v, 0, 1)"),
        ).toThrow(new TextError("off_plane"));
        // No slider was added for a.
        expect(c.getObj("a")).toBeFalsy();
    });
});

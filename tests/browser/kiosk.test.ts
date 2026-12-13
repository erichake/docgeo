import { describe, expect, it } from "vitest";
import { describeDgo, readDgo } from "../../src/dgo";
import { findCommand, isCommand } from "../../src/editor/catalog";
import { add, resolve } from "../../src/editor/figure";
import {
    figureKiosk,
    hostKiosk,
    kioskEntry,
    leavesAll,
    leavesCommand,
    PRESETS,
    readKiosk,
    readOpened,
    refusedObjects,
    TOOL_IDS,
    wholeKiosk,
} from "../../src/editor/kiosk";
import { parseLine } from "../../src/editor/text";
import { createConstruction, disposeFigures } from "./figures";

disposeFigures();

describe("Kiosk", () => {
    // Saved in figures: an id is never changed nor given to another tool.
    it("names each tool of the palette once, as figures save it", () => {
        expect(TOOL_IDS).toEqual([
            "Point",
            "PointOn",
            "Intersection",
            "Midpoint",
            "Center",
            "OtherIntersection",
            "Incenter",
            "Centroid",
            "Circumcenter",
            "Orthocenter",
            "Segment",
            "Line",
            "Ray",
            "Vector",
            "FixedAngle",
            "Perpendicular",
            "Parallel",
            "PerpendicularBisector",
            "AngleBisector",
            "Tangent",
            "Circle",
            "CircleRadius",
            "Circumcircle",
            "Compass",
            "CircleDirection",
            "CircleAxis",
            "Arc",
            "Sector",
            "CenterArc",
            "CenterSector",
            "Semicircle",
            "Conic",
            "Ellipse",
            "Hyperbola",
            "Parabola",
            "Polygon",
            "Angle",
            "Locus",
            "Curve",
            "RegularPolygon",
            "ReflectPoint",
            "ReflectLine",
            "Rotation",
            "RotationAxis",
            "Translation",
            "Dilation",
            "Inversion",
            "Plane",
            "ParallelPlane",
            "OrthogonalPlane",
            "Sphere",
            "Cylinder",
            "Cone",
            "Tetrahedron",
            "Cube",
            "Octahedron",
            "Dodecahedron",
            "Icosahedron",
            "Prism",
            "Pyramid",
            "SolidIntersection",
            "Section",
            "Part",
            "Net",
            "Slider",
            "Checkbox",
            "Menu",
            "InputField",
            "Text",
            "Image",
            "Turtle",
            "Button",
            "WhenDragged",
            "WhenPressed",
            "WhenReleased",
            "WhenClicked",
            "WhenChanged",
            "NewMacro",
            "NewProgram",
        ]);
    });

    it("reads and writes the tools of a file, in the palette's order", () => {
        const file = {
            ks: {
                t: ["Circle", "Segment", "Unknown", 3],
                m: ["Carré"],
                g: ["input", "other"],
            },
        };
        const kiosk = readKiosk(file)!;
        expect(kioskEntry(kiosk)).toEqual({
            ks: { t: ["Segment", "Circle"], m: ["Carré"], g: ["input"] },
        });
        expect(readKiosk(kioskEntry(kiosk))).toEqual(kiosk);
    });

    it("tells a file without a kiosk from one leaving nothing", () => {
        expect(readKiosk({ dgo: 1 })).toBeNull();
        expect(readKiosk({ ks: 1 })).toBeNull();
        expect(kioskEntry(null)).toBeNull();
        expect(kioskEntry(readKiosk({ ks: {} }))).toEqual({ ks: {} });
    });

    it("keeps the mark of a file saved with its padlock open", () => {
        const kiosk = readKiosk({ ks: { t: ["Segment"] } })!;
        const entry = kioskEntry(kiosk, true);
        expect(entry).toEqual({ ks: { o: 1, t: ["Segment"] } });
        expect(readOpened(entry)).toBe(true);
        expect(readKiosk(entry)).toEqual(kiosk);
        expect(readOpened(kioskEntry(kiosk))).toBe(false);
        expect(readOpened({ dgo: 1 })).toBe(false);
    });

    it("is ignored by the player", async () => {
        const figure = {
            dgo: 1,
            v: { o: [400, 300], u: 40, w: 800, h: 600 },
            o: [["Pt", "A", [1, 2]]],
        };
        const c = createConstruction([800, 600]);
        readDgo(c, { ...figure, ks: { t: ["Segment"] } });
        expect(await describeDgo(c)).toEqual(
            await (async () => {
                const other = createConstruction([800, 600]);
                readDgo(other, figure);
                return describeDgo(other);
            })(),
        );
    });

    function figure(...sources: string[]) {
        const c = createConstruction([800, 600]);
        readDgo(c, {
            dgo: 1,
            v: { o: [400, 300], u: 40, w: 800, h: 600 },
            o: [],
        });
        sources.forEach((source) =>
            add(c, resolve(c, parseLine(source, isCommand))),
        );
        c.flush();
        return c;
    }

    // The objects of these lines it refuses, by name.
    function refused(file: Record<string, unknown>, ...sources: string[]) {
        const c = figure(...sources);
        return [...refusedObjects(c, readKiosk({ ks: file })!)].map(
            (key) => key.split(" ")[0],
        );
    }

    it("leaves the forms its buttons write", () => {
        const points = ["A = (0, 0)", "B = (2, 0)", "C = (1, 2)"];
        expect(
            refused(
                { t: ["Point", "Circle", "Midpoint"] },
                ...points,
                "c = Circle(A, B)",
                "d = Circle(A, 3)",
                "M = Midpoint(A, B)",
                "s = Segment(A, B)",
                "N = Midpoint(s)",
            ),
        ).toEqual(["d", "s"]);
        // A form no button writes follows those of its command; a command
        // without a button, the computations.
        expect(
            refused(
                { t: ["Point", "Sphere"] },
                ...points,
                "S = Sphere(A, 2)",
                "a = 3",
                "D = (x(A) + 1, 2)",
            ),
        ).toEqual(["a", "D"]);
        expect(
            refused(
                { t: ["Point"], g: ["calc"] },
                ...points,
                "a = 3",
                "e = Line(A, B)",
            ),
        ).toEqual(["e"]);
        // Free points are the point's.
        expect(refused({ t: ["Segment"] }, ...points)).toEqual(["A", "B", "C"]);
    });

    it("refuses an object written in a definition", () => {
        expect(
            refused(
                { t: ["Point", "Circle"] },
                "A = (0, 0)",
                "B = (2, 0)",
                "c = Circle(Midpoint(A, B), A)",
            ),
        ).toHaveLength(1);
    });

    it("completes the commands it leaves", () => {
        const kiosk = readKiosk({ ks: { t: ["CircleRadius", "Point"] } })!;
        const leaves = (name: string) =>
            leavesCommand(kiosk, findCommand(name)!);
        expect(leaves("Circle")).toBe(true);
        expect(leaves("Intersection")).toBe(true);
        expect(leaves("Segment")).toBe(false);
        expect(leaves("Vertex")).toBe(false);
        kiosk.switches.add("calc");
        expect(leaves("Vertex")).toBe(true);
    });

    it("leaves a figure's construction to the tools it asks for", () => {
        const c = figure(
            "A = (0, 0)",
            "B = (2, 0)",
            "c = Circle(A, B)",
            "d = Circle(Midpoint(A, B), 1)",
            "a = 3",
        );
        const kiosk = figureKiosk(c);
        expect(kioskEntry(kiosk)).toEqual({
            ks: {
                t: ["Point", "Midpoint", "Circle", "CircleRadius"],
                g: ["calc"],
            },
        });
        expect(refusedObjects(c, kiosk).size).toBe(0);
    });

    it("starts from presets of known tools, and leaving all is no kiosk", () => {
        for (const [, tools] of PRESETS)
            expect(tools.filter((id) => !TOOL_IDS.includes(id))).toEqual([]);
        const all = wholeKiosk(["Carré"]);
        expect(leavesAll(all, ["Carré"])).toBe(true);
        all.switches.delete("library");
        expect(leavesAll(all, ["Carré"])).toBe(false);
        expect(leavesAll(wholeKiosk([]), ["Carré"])).toBe(false);
    });

    it("reads the tools a host page imposes", () => {
        const kiosk = hostKiosk("grade6,Tangent,calc,Carré");
        expect(kiosk.tools.has("ReflectLine")).toBe(true);
        expect(kiosk.tools.has("Tangent")).toBe(true);
        expect(kiosk.tools.has("Rotation")).toBe(false);
        expect([...kiosk.switches]).toEqual(["calc"]);
        expect([...kiosk.macros]).toEqual(["Carré"]);
        expect([...hostKiosk("middle").switches]).toEqual(["input"]);
    });
});

import { describe, expect, it } from "vitest";
import { describeDgo, readDgo } from "../../src/dgo";
import { kioskEntry, readKiosk, TOOL_IDS } from "../../src/editor/kiosk";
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
});

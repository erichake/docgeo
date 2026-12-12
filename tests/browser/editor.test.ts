import { describe, expect, it } from "vitest";
// First, as in main.ts: the object classes import each other.
import "../../src/construction";
import type { tangent_object } from "../../src/objects/tangent_object";
import type { construction } from "../../src/construction";
import { describeDgo, figureObjects, readDgo } from "../../src/dgo";
import {
    add,
    addEvent,
    addFloor,
    addPointOn,
    regularOn,
    entryOf,
    figureIndex,
    figureTurtles,
    floorOf,
    lineOf,
    rebuild,
    redefine,
    FREE_POINT,
    nextName,
    ownPrograms,
    programHat,
    programOwner,
    resolve,
    resolveWithSliders,
    turtleStart,
    valueText,
    type Studio,
} from "../../src/editor/figure";
import { showStep, stepOf } from "../../src/editor/steps";
import {
    accepts,
    COMMANDS,
    cuts,
    findCommand,
    isCommand,
    overloadFor,
    paramAt,
    readable,
    type Arg,
    type Param,
} from "../../src/editor/catalog";
import {
    hideGhosts,
    showGhosts,
    toggleGhost,
    withHidden,
} from "../../src/editor/eraser";
import {
    attracts,
    dropLostMagnets,
    magnetizable,
    reachOf,
    setReach,
    showZone,
} from "../../src/editor/magnets";
import { pinnable, togglePin } from "../../src/editor/pin";
import {
    assign,
    driverOf,
    itemLabel,
    TOOL_FAMILIES,
    toolsFor,
    usable,
} from "../../src/editor/tools";
import { offPlane } from "../../src/editor/space";
import {
    anchorOf,
    ghostAt,
    ghostDrawing,
    handleOf,
    moveGhost,
    pull,
    setAnimation,
    springOf,
    springy,
} from "../../src/editor/spring";
import type { point_on_object } from "../../src/objects/point_on_object";
import type { panel_object } from "../../src/objects/panel_object";
import { labelAt, labelCenter, placeLabel } from "../../src/editor/labels";
import {
    arcAt,
    arcDistance,
    besidesOrder,
    crossing,
    meant,
    pick,
    pointsOnBoth,
    supportsOf,
} from "../../src/editor/pick";
import type { angle_object } from "../../src/objects/angle_object";
import type { fixed_angle_object } from "../../src/objects/fixed_angle_object";
import { parseLine, TextError } from "../../src/editor/text";
import en from "../../src/editor/lang/en";
import type { MessageKey, Texts } from "../../src/editor/messages";
import {
    IDENTIFIER_PART,
    IDENTIFIER_START,
} from "../../src/import/dgp_formula";
import type { locus_object } from "../../src/objects/locus_object";
import type { point_object } from "../../src/objects/point_object";
import { surface_object } from "../../src/objects/surface_object";
import { box_plot_object } from "../../src/objects/box_plot_object";
import type { circle1_object } from "../../src/objects/circle1_object";
import type { equation_circle_object } from "../../src/objects/equation_circle_object";
import type { polyhedron_object } from "../../src/objects/polyhedron_object";
import type { sphere_object } from "../../src/objects/sphere_object";
import type { net_object } from "../../src/objects/net_object";
import type { cylinder_section_object } from "../../src/objects/cylinder_section_object";
import type { solid_curve_object } from "../../src/objects/solid_curve_object";
import type { polygon_object } from "../../src/objects/polygon_object";
import { circle3pts_object } from "../../src/objects/circle3pts_object";
import { two_points_line_object } from "../../src/objects/two_points_line_object";
import {
    setValue,
    type expression_object,
} from "../../src/objects/expression_object";
import type { construction_object } from "../../src/objects/construction_object";
import type { free_vector_object } from "../../src/objects/free_vector_object";
import type { expression_list_object } from "../../src/objects/expression_list_object";
import type { list_object } from "../../src/objects/list_object";
import type { text_object } from "../../src/objects/text_object";
import { importDgp } from "../../src/dgp_importer";
import { importGgb } from "../../src/ggb_importer";
import { createConstruction, disposeFigures, expectClose } from "./figures";
import {
    vAdd,
    vDot,
    vNorm,
    vScale,
    vSub,
    type Vec2,
    type Vec3,
} from "../../src/vec";
import { CAS_ARITY } from "../../src/import/cas_formula";
import { LINE_COMMANDS } from "../../src/import/cas_names";

disposeFigures();

const LANGUAGES = import.meta.glob<Texts>(
    ["../../src/editor/lang/*.ts", "!../../src/editor/lang/en.ts"],
    { import: "default", eager: true },
);

function studio(space = false): Studio {
    const scene = createConstruction([800, 600]);
    readDgo(scene, {
        dgo: 1,
        v: { o: [400, 300], u: 40, w: 800, h: 600, ...(space && { "3d": 1 }) },
        o: [],
    });
    return { prefs: scene.prefs, scene };
}

const type = (c: construction, text: string) =>
    add(c, resolve(c, parseLine(text, isCommand)));

const lines = (c: construction): string[] => {
    const index = figureIndex(c);
    const objects = figureObjects(c);
    return objects.map((object) => lineOf(object, index, objects)!);
};

describe("Editor", () => {
    it("speaks every language of DocTools, with localized command names", () => {
        const placeholders = (text: string) => text.split("%").length;
        const identifier = new RegExp(
            `^${IDENTIFIER_START.source}${IDENTIFIER_PART.source}*$`,
            "u",
        );
        const fold = (name: string) =>
            name.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
        const shared: string[][] = [];
        for (const [path, { messages, commands }] of Object.entries(
            LANGUAGES,
        )) {
            for (const key of Object.keys(en) as MessageKey[]) {
                const text = messages[key];
                expect(text, `${path}: ${key}`).toBeDefined();
                expect(placeholders(text!), `${path}: ${key}`).toBe(
                    placeholders(en[key]),
                );
            }
            // The computer algebra commands of the formulas and of the CAS
            // view's lines too.
            const names = [
                ...new Set([
                    ...COMMANDS.map(({ name }) => name),
                    ...Object.keys(CAS_ARITY),
                    ...LINE_COMMANDS,
                ]),
            ];
            expect(Object.keys(commands!).sort(), path).toEqual(
                [...names].sort(),
            );
            const named = new Map<string, Set<string>>();
            for (const name of names)
                for (const each of [name, commands![name]!]) {
                    expect(each, path).toMatch(identifier);
                    const set = named.get(fold(each)) ?? new Set();
                    named.set(fold(each), set.add(name));
                }
            for (const set of named.values())
                if (set.size > 1) shared.push([...set]);
        }
        // Told apart by their arguments.
        expect(shared).toEqual([["Midpoint", "Center"]]);
    });

    it("writes back the line of each command", async () => {
        const { scene: c } = studio();
        const text = [
            "A = (-2, 0)",
            "B = (3, 1)",
            "C = (1, 4)",
            "D = (-3, 3)",
            "E = (0, -3)",
            "s = Segment(A, B)",
            "d = Line(A, C)",
            "r = Ray(B, C)",
            "u = Vector(C, D)",
            "M = Midpoint(A, B)",
            "m = PerpendicularBisector(B, C)",
            "p = Perpendicular(D, d)",
            "q = Parallel(E, d)",
            "b = AngleBisector(A, B, C)",
            "c = Circle(A, B)",
            "f = Circle(E, 1.5)",
            "g = Circumcircle(A, B, C)",
            "h = Compass(A, B, E)",
            "j = Arc(A, C, D)",
            "n = Sector(B, C, D)",
            "i = CenterArc(A, B, C)",
            "j2 = Tangent(E, c, 2)",
            "W2 = Orthocenter(A, B, C)",
            "W3 = Incenter(A, B, C)",
            "W4 = Centroid(A, B, C)",
            "W5 = Circumcenter(A, B, C)",
            "W8 = NinePointCenter(A, B, C)",
            "W6 = Inversion(c, D)",
            "p3 = RegularPolygon(A, B, 5)",
            "W7 = Vertex(p3, 3)",
            "q2 = CenterSector(A, C, D)",
            "r2 = Semicircle(D, E)",
            "O = Center(g)",
            "F = Intersection(d, q)",
            "G = Intersection(c, d, 2)",
            "H = OtherIntersection(c, d, B)",
            "P = Point(c, 0.5)",
            "Q = Point(s, 0.25)",
            "v = Polygon(A, B, C, D)",
            "R = Point(v, 0.5, 0.5)",
            "w = Angle(A, B, C)",
            "S = Reflect(A, D)",
            "T = Reflect(d, D)",
            "K = Rotation(A, D, 30)",
            "L = Dilation(A, D, 2)",
            "L2 = Dilation(D, 2)",
            "N = Translation(u, D)",
            "v1 = Reflect(d, v)",
            "s1 = Rotation(A, s, 30)",
            "c1 = Dilation(E, c, -0.5)",
            "u1 = Translation(u, u)",
            "q3 = Reflect(D, q2)",
            "a = Conic(A, B, C, D, E)",
            "k = Ellipse(A, B, C)",
            "t = Ellipse(A, B, 4)",
            "e = Hyperbola(A, B, E)",
            "o = Hyperbola(A, B, 1)",
            "z = Parabola(E, d)",
            "V = Point(k, 0.5, 0.5)",
            "k2 = Arc(k, A, C)",
            "k3 = Sector(k, C, A)",
            "k4 = Arc(c, D, E)",
            "U = FixedPoint(1, 1)",
            "M9 = Midpoint(A, P)",
            "l = Locus(M9, P)",
            "a1 = Reflect(d, a)",
            "k5 = Inversion(c, k)",
            "d1 = Inversion(c, d)",
            "l1 = Translation(u, l)",
        ];
        text.forEach((line) => type(c, line));
        c.flush();
        expect(lines(c)).toEqual(text);
        // Saved and read, the same text.
        const other = createConstruction([800, 600]);
        readDgo(other, await describeDgo(c));
        expect(lines(other)).toEqual(text);
    });

    it("names objects, and refuses wrong lines", () => {
        const { scene: c } = studio();
        expect(type(c, "(1, 2)").name).toBe("A");
        expect(type(c, "(2, 2)").name).toBe("B");
        expect(type(c, "Segment(A, B)").name).toBe("a");
        expect(type(c, "Midpoint(A, B)").name).toBe("C");
        expect(type(c, "Circle(A, B)").name).toBe("b");
        expect(type(c, "Rotation(B, A, 90)").name).toBe("D");
        for (const [text, key] of [
            ["Segment(A, Z)", "unknown_object"],
            ["Unknown(A, B)", "unknown_command"],
            ["Circle(A, b)", "arguments"],
            ["Intersection(b, a, 5)", "branch"],
            ["Tangent(A, b, 3)", "tangent_branch"],
            ["RegularPolygon(A, B, 2)", "arguments"],
            ["Intersection(b, a)", "arguments"],
            ["Intersection(a, a, 1)", "arguments"],
            ["A = (3, 3)", "name_taken"],
        ])
            expect(() => resolve(c, parseLine(text, isCommand)), text).toThrow(
                expect.objectContaining({ key }),
            );
        for (const [text, detail] of [
            ["Circle(A, B, C)", "Circumcircle(A, B, C)"],
            ["Intersection(b, a, A)", "OtherIntersection(b, a, A)"],
            ["Point(1, 2)", "FixedPoint(1, 2)"],
        ])
            expect(() => resolve(c, parseLine(text, isCommand)), text).toThrow(
                expect.objectContaining({ key: "instead", detail }),
            );
    });

    // The same kind of object, named and styled as its object.
    it("maps objects by transformations, as their objects", () => {
        const { scene: c } = studio();
        [
            "A = (0, 0)",
            "B = (2, 0)",
            "C = (1, 2)",
            "O = (1, -1)",
            "p = Polygon(A, B, C)",
            "c = Circle(A, B)",
        ].forEach((line) => type(c, line));
        const p = c.getObj("p")!;
        p.fill_color = "#ff0000";
        p.opacity = 0.5;
        const image = type(c, "Reflect(O, p)") as polygon_object;
        expect(image.name).toBe("a");
        expect(image.fill_color).toBe("#ff0000");
        expect(image.opacity).toBe(0.5);
        expect(image.showName).toBe(false);
        expectClose(image.points[1].coords, [0, -2, 0]);
        expect(type(c, "Rotation(O, c, 90)").name).toBe("b");
        expect(type(c, "Reflect(O, A)").name).toBe("D");
        // The ring of a polygon has the transformations, the polygon taking
        // the place of the point.
        expect(toolsFor(p, false).map(({ overload: { tag } }) => tag)).toEqual(
            expect.arrayContaining(["Sym", "Refl"]),
        );
        // Its sides become arcs, drawn by points along them: A and B on
        // the circle stay, the middle of AB goes to (1, 1).
        type(c, "h = Circle(O, A)");
        const inverse = type(c, "Inversion(h, p)") as polygon_object;
        expect(inverse.defined).toBe(true);
        expect(inverse.points.length).toBe(96);
        expectClose(
            [0, 16, 32].map((k) => inverse.points[k].coords),
            [
                [0, 0, 0],
                [1, 1, 0],
                [2, 0, 0],
            ],
        );
        // Through the center, a line, marked.
        type(c, "f = Line(A, C)");
        const line = type(c, "Inversion(c, f)");
        expect(line.name).toBe("g");
        expect(line).toBeInstanceOf(two_points_line_object);
        expect(entryOf(line, figureIndex(c))[1]).toEqual([5, 11, 1]);
        expect(lines(c).at(-1)).toBe("g = Inversion(c, f)");
        type(c, "m = Line(B, C)");
        expect(type(c, "Inversion(c, m)")).toBeInstanceOf(circle3pts_object);
    });

    it("maps planes, spheres and solids in space, and puts points on images", () => {
        const { scene: c } = studio(true);
        [
            "A = (0, 0, 0)",
            "B = (2, 0, 0)",
            "C = (0, 2, 0)",
            "O = (0, 0, 5)",
            "p = Plane(A, B, C)",
            "s = Sphere(A, B)",
            "k = Cube(A, B, C)",
            "c = Circle(O, A)",
        ].forEach((line) => type(c, line));
        const images = ["p", "s", "k"].map((name) =>
            type(c, `Reflect(O, ${name})`),
        );
        expect(images.map((image) => image.constructor.name)).toEqual([
            "plane_object",
            "sphere_object",
            "polyhedron_object",
        ]);
        expect(lines(c).slice(-3)).toEqual(
            images.map(
                (image, index) => `${image.name} = Reflect(O, ${"psk"[index]})`,
            ),
        );
        // Not by an inversion.
        expect(() => type(c, "Inversion(c, s)")).toThrow(
            expect.objectContaining({ key: "arguments" }),
        );
        const point = type(c, `M = Point(${images[1].name}, 1, 0, 0)`);
        expect(point.defined).toBe(true);
        expect(
            vNorm(vSub((point as point_object).coords, [0, 0, 10])),
        ).toBeCloseTo(2);
    });

    it("tells from the arguments designated whether the line goes on", () => {
        const { scene: c } = studio();
        [
            "A = (-2, 0)",
            "B = (3, 1)",
            "C = (1, 4)",
            "D = (-3, 3)",
            "E = (0, -3)",
            "s = Segment(A, B)",
            "d = Line(A, C)",
            "c = Circle(A, B)",
            "v = Polygon(A, B, C)",
            "a = Conic(A, B, C, D, E)",
            "S = Sphere(A, B)",
            "P = Point(c, 0.5)",
            "M = Midpoint(A, P)",
            "l = Locus(M, P)",
            "w = Angle(A, B, C)",
        ].forEach((line) => type(c, line));
        const samples: Arg[] = [...figureObjects(c), 1];
        const overlap = (p: Param, q: Param | null) =>
            q !== null &&
            samples.some((arg) => accepts(arg, p) && accepts(arg, q));
        for (const { name, overloads } of COMMANDS)
            for (const shorter of overloads)
                for (const longer of overloads)
                    if (
                        !shorter.variadic &&
                        !["number", "real"].includes(
                            shorter.params[shorter.params.length - 1],
                        ) &&
                        longer.params.length > shorter.params.length
                    )
                        expect(
                            shorter.params.every((param, position) =>
                                overlap(param, paramAt(longer, position)),
                            ),
                            `${name}: ${shorter.params} begins ${longer.params}`,
                        ).toBe(false);
    });

    it("fixes a typed radius, which the tool's isn't", async () => {
        const c = studio().scene;
        type(c, "A = (0, 0)");
        const typed = type(c, "c = Circle(A, 3)") as circle1_object;
        const drawn = add(c, {
            name: "k",
            overload: findCommand("Circle")!.overloads[1],
            args: [c.getObj("A")!, 2],
        }) as circle1_object;
        c.flush();
        const index = figureIndex(c);
        expect(entryOf(typed, index)).toEqual(["C1", [0, "3"]]);
        expect(entryOf(drawn, index)).toEqual(["C1", [0, 2]]);
        expect(lines(c).slice(1)).toEqual([
            "c = Circle(A, 3)",
            "k = Circle(A, 2)",
        ]);
        // The fixed radius saved and read, no drag changes it.
        const other = createConstruction([800, 600]);
        readDgo(other, await describeDgo(c));
        const read = other.getObj("c") as circle1_object;
        expect(typeof read.radius).not.toBe("number");
        expect(read.R).toBe(3);
        expect(typeof (other.getObj("k") as circle1_object).radius).toBe(
            "number",
        );
    });

    it("redefines an object, after the ones it is built from", async () => {
        const studied = studio();
        const c = studied.scene;
        ["A = (-2, 0)", "B = (3, 1)", "d = Line(A, B)", "O = (0, -1)"].forEach(
            (line) => type(c, line),
        );
        const line = parseLine("A = Midpoint(B, O)", isCommand);
        await redefine(
            studied,
            c.getObj("A")!,
            resolve(c, line, c.getObj("A")),
        );
        const scene = studied.scene;
        expect(lines(scene)).toEqual([
            "B = (3, 1)",
            "O = (0, -1)",
            "A = Midpoint(B, O)",
            "d = Line(A, B)",
        ]);
        expectClose((scene.getObj("A") as point_object).coords, [1.5, 0, 0]);
        // Nor on itself, nor on what is built from it.
        const cycle = parseLine("B = Midpoint(A, O)", isCommand);
        await expect(
            redefine(
                studied,
                scene.getObj("B")!,
                resolve(scene, cycle, scene.getObj("B")),
            ),
        ).rejects.toThrow(TextError);
        // Renamed, and in space.
        const renamed = parseLine("K = (1, 2, 3)", isCommand);
        await redefine(
            studied,
            scene.getObj("O")!,
            resolve(scene, renamed, scene.getObj("O")),
        );
        expect(lines(studied.scene)).toEqual([
            "B = (3, 1)",
            "K = (1, 2, 3)",
            "A = Midpoint(B, K)",
            "d = Line(A, B)",
        ]);
        // Refused where what is built from it can't take it, the figure
        // as it was.
        const number = parseLine("K = 2", isCommand);
        const before = studied.scene;
        await expect(
            redefine(
                studied,
                before.getObj("K")!,
                resolve(before, number, before.getObj("K")),
            ),
        ).rejects.toThrow(TextError);
        expect(lines(studied.scene)).toEqual([
            "B = (3, 1)",
            "K = (1, 2, 3)",
            "A = Midpoint(B, K)",
            "d = Line(A, B)",
        ]);
    });

    it("writes and reads expressions, their nature told by the text", async () => {
        const { scene: c } = studio();
        const text = [
            "A = (0, 0)",
            "B = (3, 4)",
            "a = 3",
            "L = [1, 2, 3]",
            "f = 0.5x^2-4",
            "E = d(A, B)+f(2)",
            "s = Segment(A, B)",
            "c = Circle(A, a)",
            'p = if(a>2){s.setHidden(1)};"Faces"',
            "z = 3i-9",
        ];
        text.forEach((line) => type(c, line));
        c.flush();
        expect(lines(c)).toEqual(text);
        const index = figureIndex(c);
        const entry = (name: string) => entryOf(c.getObj(name)!, index);
        expect(entry("a")).toEqual(["Ex", { t: "", v: 3, xy: [20, 40] }]);
        expect(entry("L")[1]).toMatchObject({ v: [1, 2, 3], xy: [20, 70] });
        expect(entry("z")[1]).toMatchObject({ s: "3i-9" });
        expect((c.getObj("z") as expression_object).value).toEqual([-9, 3]);
        expect(entry("f")[1]).toMatchObject({ f: "0.5x^2-4" });
        expect(entry("E")[1]).toMatchObject({
            s: ["d(A, B)+f(2)", { A: 0, B: 1, f: 4 }],
        });
        expect(entry("c")).toEqual(["C1", [0, ["a", { a: 2 }]]]);
        expect((c.getObj("E") as expression_object).value).toBe(3);
        expect((c.getObj("c") as circle1_object).R).toBe(3);
        expect(c.getObj("s")!.hidden).toBe(1);
        // Saved and read, the same text.
        const other = createConstruction([800, 600]);
        readDgo(other, await describeDgo(c));
        expect(lines(other)).toEqual(text);
        for (const [line, key, detail] of [
            ["E = d(A, Z)", "unknown_object", "Z"],
            ["E = Distance(A, B)", "unknown_command", "Distance"],
            ["E = 1 +", "syntax", "1 +"],
            ["c = Circle(L)", "arguments", "Circle"],
        ])
            expect(() => resolve(c, parseLine(line, isCommand)), line).toThrow(
                expect.objectContaining({ key, detail }),
            );
    });

    it("renames a program's own variable that an object read would hide", () => {
        // As a macro's box opened writes it: named after the body, read
        // through the figure's own objects, one of which is named `a`.
        const c = createConstruction([800, 600]);
        readDgo(c, {
            dgo: 1,
            v: { o: [400, 300], u: 40, w: 800, h: 600 },
            o: [
                ["Pt", "a", [1, 1]],
                ["Fp", "P", [["var a = 2; Hz * a", { Hz: 0 }]]],
            ],
        });
        c.flush();
        const [, line] = lines(c);
        expect(line).toBe("P = Point(var a1 = 2; a * a1)");
        // Read back, the same point.
        const other = createConstruction([800, 600]);
        readDgo(other, {
            dgo: 1,
            v: { o: [400, 300], u: 40, w: 800, h: 600 },
            o: [["Pt", "a", [1, 1]]],
        });
        type(other, line);
        other.flush();
        expect((other.getObj("P") as point_object).coords).toEqual(
            (c.getObj("P") as point_object).coords,
        );
    });

    it("writes and reads equations, a line, a circle or a conic", async () => {
        const { scene: c } = studio();
        const text = [
            "a = 2",
            "d = y = a*x + 1",
            "v = x = a",
            "c = (x - a)^2 + y^2 = 4",
            "e = x^2/9 + y^2/4 = 1",
            "h = x*y = a",
            "p = y = x^2",
            "k = x^3 = y",
            "s = sin(x) = y",
        ];
        text.forEach((line) => type(c, line));
        c.flush();
        expect(lines(c)).toEqual(text);
        const index = figureIndex(c);
        const tag = (name: string) => entryOf(c.getObj(name)!, index)[0];
        expect(["d", "v", "c", "e", "h", "p", "k", "s"].map(tag)).toEqual([
            "EqL",
            "EqL",
            "EqC",
            "EqQ",
            "EqQ",
            "EqQ",
            "EqA",
            "EqA",
        ]);
        expect(entryOf(c.getObj("c")!, index)[1]).toEqual([
            ["(x - a)^2 + y^2", { a: 0 }],
            "4",
        ]);
        expect((c.getObj("c") as equation_circle_object).R).toBeCloseTo(2, 9);
        // As in GeoGebra, without a name.
        expect(tag(type(c, "y = 2x - 1").name)).toBe("EqL");
        // Saved and read, the same text.
        const other = createConstruction([800, 600]);
        readDgo(other, await describeDgo(c));
        expect(lines(other)).toEqual([...text, "b = y = 2x - 1"]);
        for (const [line, key] of [
            ["q = x = x", "degree"],
            ["q = x^2 = r", "unknown_object"],
            ["q = x^2 = ", "syntax"],
        ])
            expect(() => resolve(c, parseLine(line, isCommand)), line).toThrow(
                expect.objectContaining({ key }),
            );
    });

    it("writes and reads inequalities, the regions where they hold", async () => {
        const { scene: c } = studio();
        const text = [
            "A = (1, 0)",
            "r = 2",
            "p(x, y) = (x - x(A))^2 + y^2 ≤ r^2",
            "q(x, y) = y > 0",
            "s(x, y) = p(x, y) ∧ q(x, y)",
        ];
        text.forEach((line) => type(c, line));
        // GeoGebra's signs or the formulas', with or without a name.
        type(c, "u = x <= 2 || y >= 1");
        const named = type(c, "x < -1").name;
        type(c, "E = s(1, 1) + 2*s(1, -1) + 4*u(3, 0)");
        c.flush();
        expect(lines(c)).toEqual([
            ...text,
            "u(x, y) = x ≤ 2 ∨ y ≥ 1",
            `${named}(x, y) = x < -1`,
            "E = s(1, 1) + 2*s(1, -1) + 4*u(3, 0)",
        ]);
        const index = figureIndex(c);
        expect(entryOf(c.getObj("p")!, index)).toEqual([
            "Reg",
            ["(x - x(A))^2 + y^2 <= r^2", { A: 0, r: 1 }],
        ]);
        expect((c.getObj("E") as expression_object).value).toBe(1);
        const other = createConstruction([800, 600]);
        readDgo(other, await describeDgo(c));
        expect(lines(other)).toEqual(lines(c));
        // A comparison of numbers stays an expression.
        expect(entryOf(type(c, "F = r < 3"), figureIndex(c))[0]).toBe("Ex");
    });

    it("writes and reads solids in space, drawn whole", async () => {
        const { scene: c } = studio(true);
        const text = [
            "A = (0, 0, 0)",
            "B = (2, 0, 0)",
            "C = (2, 2, 0)",
            "D = (0, 0, 3)",
            "a = Cube(A, B, C)",
            "b = Cylinder(A, D, 1.5)",
            "d = Cone(B, C, 1)",
            "e = Sphere(C, 0.5)",
            "f = Polygon(A, B, C)",
            "g = Prism(f, D)",
            "h = Pyramid(f, D)",
            "E = Vertex(a, 7)",
        ];
        text.forEach((line) => type(c, line));
        c.flush();
        expect(lines(c)).toEqual(text);
        const other = createConstruction([800, 600]);
        readDgo(other, await describeDgo(c));
        expect(lines(other)).toEqual(text);
        // The cube's G, over C.
        expectClose((c.getObj("E") as point_object).coords, [2, 2, 2]);
        const cube = c.getObj("a") as polyhedron_object;
        // Seen from above.
        expect(cube.hides([1, 1, 5])).toBe(false);
        expect(cube.hides([1, 1, -5])).toBe(true);
        expect(cube.hides([1, 1, 1])).toBe(true);
    });

    it("cuts a solid by a plane, keeping the part on one side", async () => {
        const { scene: c } = studio(true);
        const text = [
            "A = (0, 0, 0)",
            "B = (2, 0, 0)",
            "C = (2, 2, 0)",
            "D = (0, 0, 1)",
            "E = (0, 0, 3)",
            "F = (2, 0, 2)",
            "G = (0, 2, 1)",
            "a = Cube(A, B, C)",
            "p = Plane(D, F, G)",
            "b = Part(a, p, A)",
            "d = Part(a, p, 1)",
            "e = Sphere(A, 1)",
            "f = Part(e, Plane(A, B, C), E)",
            "g = Cylinder(A, E, 1)",
            "h = Part(g, p, 1)",
            "k = Part(f, Plane(A, D, B), C)",
            "M = Point(f, 0, 0, 1)",
            "N = Point(f, 0, 0, -1)",
            "P = Point(f, 1, 0, 0)",
            "Q = Point(b, 0, 0, 1)",
        ];
        text.forEach((line) => type(c, line));
        c.flush();
        expect(lines(c)).toEqual(text);
        const other = createConstruction([800, 600]);
        readDgo(other, await describeDgo(c));
        expect(lines(other)).toEqual(text);
        const part = (name: string) =>
            c.getObj(name) as unknown as {
                defined: boolean;
                points: number[][];
                faces: number[][];
            };
        // The cube's bottom, under the plane z = 1 + x / 2: a prism of 6
        // faces with the section; above it, on the side of its normal, its
        // top part.
        expect(part("b").faces.length).toBe(6);
        expect(part("d").faces.length).toBe(5);
        expect(
            Math.max(...part("b").points.map((point) => point[2])),
        ).toBeCloseTo(2);
        // The upper half ball, then its quarter on the side of C.
        expect(
            Math.min(...part("f").points.map((point) => point[2])),
        ).toBeCloseTo(0);
        expect(part("k").points.every((point) => point[1] >= -1e-9)).toBe(true);
        expect(part("h").defined).toBe(true);
        expect((c.getObj("b") as polyhedron_object).hides([1, 1, -5])).toBe(
            true,
        );
        // On a part, exactly: the half ball's top, the center of its flat
        // face, its sphere; the cube's cut face.
        const at = (name: string) => (c.getObj(name) as point_object).coords;
        expectClose(at("M"), [0, 0, 1]);
        expect(at("N")[2]).toBeCloseTo(0, 12);
        expect(Math.hypot(...at("P"))).toBeCloseTo(1, 12);
        const [x, , z] = at("Q");
        expect(z).toBeCloseTo(1 + x / 2, 12);
        // Dragged, under the pointer (in pixels), on the near side.
        c.GRID.THETA = 0.5;
        c.invalidateProjection();
        c.flush();
        const dragged = c.getObj("P") as point_object;
        for (const target of [
            [0.3, -0.2, 0.9],
            [0.5, 0.4, 0],
        ] as Vec3[]) {
            const screen = c.pt3D(target);
            (dragged as unknown as { alpha: Vec3 }).alpha = (
                dragged as unknown as { draggedAlpha(s: Vec2): Vec3 }
            ).draggedAlpha(screen);
            c.invalidateGeometry(dragged);
            c.flush();
            // Aimed at on its facets, then on its sphere.
            const [x, y] = c.pt3D(dragged.coords);
            expect(Math.hypot(x - screen[0], y - screen[1])).toBeLessThan(0.1);
        }
    });

    it.each([false, true])(
        "dashes only the far half of a cylinder's bottom rim (perspective=%s)",
        async (perspective) => {
            const { scene: c } = studio(true);
            c.GRID.THETA = 0.5;
            c.GRID.PERSPECTIVE = perspective;
            c.invalidateProjection();
            [
                "A = (0, 0, 0.5)",
                "B = (0, 0, 3)",
                "a = Cylinder(A, B, 1.5)",
            ].forEach((line) => type(c, line));
            c.flush();
            await new Promise((resolve) => requestAnimationFrame(resolve));
            const [, edges, hidden] = c
                .getObj("a")!
                .dom.dom()
                .querySelectorAll("path");
            const count = (path: Element) =>
                path.getAttribute("d")!.match(/L/g)?.length;
            // Its outline's generators and the near half of its bottom
            // rim, sampled, cut slightly through it: it doesn't hide them.
            expect(count(edges)).toBeGreaterThanOrEqual(72);
            expect(count(hidden)).toBeLessThanOrEqual(27);
        },
    );

    it("writes and reads surfaces, their points on a line, slider loci and disks", async () => {
        const { scene: c } = studio(true);
        const text = [
            "a = Slider(1, 3, 2)",
            "g(x, y) = x^2 / a^2 - y^2 / a^2",
            "e = Slider(0, 1, 0.25)",
            "P = (0, 8e, 5)",
            "Q = (x(P), y(P), 0)",
            "d = Line(P, Q)",
            "C = Intersection(d, g, 1)",
            "k = Locus(C, e)",
            "A = (0, 0, 0)",
            "D = (0, 0, 3)",
            "b = Cylinder(A, D, 1.5)",
            "f = Bottom(b)",
            "h = Top(b)",
            "R = (-3, 0, 1)",
            "S = (3, 0, 1)",
            "G = meet(R, S, b, 1)",
        ];
        text.forEach((line) => type(c, line));
        c.flush();
        expect(lines(c)).toEqual(text);
        expect(c.getObj("g")).toBeInstanceOf(surface_object);
        expectClose((c.getObj("C") as point_object).coords, [0, 2, -1]);
        expect((c.getObj("k") as locus_object).defined).toBe(true);
        // Where [RS] enters the cylinder.
        expectClose(c.getObj("G")!.scriptValue(true), [-1.5, 0, 1]);
        const other = createConstruction([800, 600]);
        readDgo(other, await describeDgo(c));
        expect(lines(other)).toEqual(text);
        // In the plane, a function of x and y that formulas call.
        const { scene: plane } = studio();
        expect(
            entryOf(type(plane, "g(x, y) = x + y"), figureIndex(plane))[0],
        ).toBe("Ex");
    });

    it("writes and reads box plots and the statistics of a list", async () => {
        const { scene: c } = studio();
        const text = [
            "a = Slider(0, 10, 4)",
            "l = [6, 1, 5, 2, a, 3]",
            "b = BoxPlot(2, 0.5, l)",
            "m = mean(l) + q1(l) + q3(l)",
            "M = (b, 0)",
        ];
        text.forEach((line) => type(c, line));
        c.flush();
        expect(lines(c)).toEqual(text);
        expect(c.getObj("b")).toBeInstanceOf(box_plot_object);
        expectClose(c.getObj("M")!.scriptValue(false), [3.5, 0]);
        expect(c.getObj("m")!.scriptValue(false)).toBeCloseTo(3.5 + 2 + 5, 9);
        const other = createConstruction([800, 600]);
        readDgo(other, await describeDgo(c));
        expect(lines(other)).toEqual(text);
    });

    // As in GeoGebra.
    it("reads a segment as its length and an angle as its value where a number is expected", async () => {
        const { scene: c } = studio();
        const text = [
            "A = (0, 0)",
            "B = (3, 0)",
            "C = (0, 4)",
            "s = Segment(B, C)",
            "α = Angle(B, A, C)",
            "c = Circle(A, s)",
            "e = Ellipse(A, B, s)",
            "D = Rotation(A, B, α)",
            "n = Slider(3, 8, 5)",
            "p = RegularPolygon(A, B, n)",
        ];
        text.forEach((line) => type(c, line));
        c.flush();
        expect(lines(c)).toEqual(text);
        expectClose(c.getObj("D")!.scriptValue(false), [0, 3]);
        const other = createConstruction([800, 600]);
        readDgo(other, await describeDgo(c));
        expect(lines(other)).toEqual(text);
    });

    // GeoGebra's net's, here of the face ABFE of a cube, which turns
    // around AB, away from C, to the plane of the face ABCD.
    it("writes and reads the vertices of a net", async () => {
        const { scene: c } = studio(true);
        const text = [
            "A = (0, 0, 0)",
            "B = (1, 0, 0)",
            "C = (1, 1, 0)",
            "E = (0, 0, 1)",
            "F = (1, 0, 1)",
            "f = Slider(0, 1, 1)",
            "A' = NetVertex(A, f)",
            "E' = NetVertex(E, f, A, B, F, C)",
        ];
        text.forEach((line) => type(c, line));
        c.flush();
        expect(lines(c)).toEqual(text);
        expectClose(c.getObj("E'")!.scriptValue(true), [0, -1, 0]);
        expect(() => type(c, "NetVertex(E, f, A, B, F)")).toThrow(TextError);
        const other = createConstruction([800, 600]);
        readDgo(other, await describeDgo(c));
        expect(lines(other)).toEqual(text);
    });

    // GeoGebra's, of a polygon of a slider's n: the last closes it.
    it("writes and reads the sides of a polygon", async () => {
        const { scene: c } = studio();
        const text = [
            "A = (0, 0)",
            "B = (1, 0)",
            "n = Slider(3, 8, 4)",
            "p = RegularPolygon(A, B, n)",
            "C = Vertex(p, 3)",
            "a = Side(p, 2)",
            "b = Side(p, 4)",
            "M = Midpoint(b)",
        ];
        text.forEach((line) => type(c, line));
        c.flush();
        expect(lines(c)).toEqual(text);
        expectClose(c.getObj("M")!.scriptValue(false), [0, 0.5]);
        const n = c.getObj("n") as expression_object;
        n.value = 3;
        c.invalidateGeometry(n);
        c.flush();
        expect(c.getObj("M")!.defined).toBe(false);
        n.value = 4;
        c.invalidateGeometry(n);
        c.flush();
        const other = createConstruction([800, 600]);
        readDgo(other, await describeDgo(c));
        expect(lines(other)).toEqual(text);
        expect(() => type(c, "Side(p, 0)")).toThrow(TextError);
    });

    // GeoGebra's section of a pyramid, by its edges, in their order.
    it("writes and reads a plane's section by segments", async () => {
        const { scene: c } = studio(true);
        const text = [
            "A = (0, 0, 0)",
            "B = (2, 0, 0)",
            "C = (2, 2, 0)",
            "H = (0, 0, 2)",
            "p = z = 1",
            "s = Section(p, H, A, A, B, H, B, B, C, H, C, C, A)",
            "E = Vertex(s, 3)",
        ];
        text.forEach((line) => type(c, line));
        c.flush();
        expect(lines(c)).toEqual(text);
        expectClose(c.getObj("E")!.scriptValue(true), [1, 0, 1]);
        expect(() => type(c, "Section(p, H, A, A, B, H)")).toThrow(TextError);
        const other = createConstruction([800, 600]);
        readDgo(other, await describeDgo(c));
        expect(lines(other)).toEqual(text);
    });

    // GeoGebra's angle of two lines, at their intersection.
    it("writes and reads direction points", async () => {
        const { scene: c } = studio();
        const text = [
            "A = (0, 0)",
            "B = (4, 0)",
            "C = (0, 3)",
            "d = Line(B, C)",
            "e = Parallel(A, AngleBisector(B, A, C))",
            "U = DirectionPoint(d, A)",
            "α = Angle(DirectionPoint(e, A), A, DirectionPoint(d, A))",
        ];
        text.forEach((line) => type(c, line));
        c.flush();
        expect(lines(c)).toEqual(text);
        expectClose(c.getObj("U")!.scriptValue(false), [-0.8, 0.6]);
        expect(c.getObj("α")!.scriptValue(false)).toBeCloseTo(
            ((Math.atan2(3, -4) - Math.PI / 4) * 180) / Math.PI,
            9,
        );
        const other = createConstruction([800, 600]);
        readDgo(other, await describeDgo(c));
        expect(lines(other)).toEqual(text);
    });

    // GeoGebra's, in its order (see conic_point_object.ts).
    it("writes and reads the center, foci, vertices and directrices of a conic", async () => {
        const { scene: c } = studio();
        const text = [
            "c = x^2 / 25 + y^2 / 9 = 1",
            "O = Center(c)",
            "F = Focus(c, 2)",
            "V = Vertex(c, 3)",
            "d = Directrix(c, 1)",
            "e = eccentricity(c)",
            "M = Intersection(d, Line(O, F))",
        ];
        text.forEach((line) => type(c, line));
        c.flush();
        expect(lines(c)).toEqual(text);
        expectClose(c.getObj("O")!.scriptValue(false), [0, 0]);
        expectClose(c.getObj("F")!.scriptValue(false), [4, 0]);
        expectClose(c.getObj("V")!.scriptValue(false), [0, -3]);
        expectClose(c.getObj("M")!.scriptValue(false), [25 / 4, 0]);
        expect(c.getObj("e")!.scriptValue(false)).toBeCloseTo(0.8, 9);
        for (const line of ["Focus(c, 3)", "Directrix(c, 0)", "Vertex(c, 5)"])
            expect(() => type(c, line)).toThrow(TextError);
        const other = createConstruction([800, 600]);
        readDgo(other, await describeDgo(c));
        expect(lines(other)).toEqual(text);
    });

    // GeoGebra's: s, f(s), f(f(s))…
    it("writes and reads iteration lists", async () => {
        const { scene: c } = studio();
        const text = [
            "n = Slider(1, 10, 3)",
            "f(x) = 2x + 1",
            "L = IterationList(f(t), t, 1, n)",
            "M = IterationList(z^2 + [0, 1], z, (0, 0), 2)",
            "s = L[3] + d(M[2], [0, 0])",
        ];
        text.forEach((line) => type(c, line));
        c.flush();
        expect(lines(c)).toEqual(text);
        expect(c.getObj("L")!.scriptValue(false)).toEqual([1, 3, 7, 15]);
        // z = 0, i, i² + i = -1 + i.
        expectClose(
            (c.getObj("M")!.scriptValue(false) as number[][])[2],
            [-1, 1],
        );
        expect(c.getObj("s")!.scriptValue(false)).toBeCloseTo(
            15 + Math.SQRT2,
            9,
        );
        const other = createConstruction([800, 600]);
        readDgo(other, await describeDgo(c));
        expect(lines(other)).toEqual(text);
    });

    // GeoGebra's, read as their value.
    it("writes and reads integrals and lower and upper sums", async () => {
        const { scene: c } = studio();
        const text = [
            "n = Slider(1, 50, 4)",
            "f(x) = x^2",
            "A = (2, 0)",
            "a = Integral(f, 0, x(A))",
            "s = LowerSum(f, 0, 2, n)",
            "S = UpperSum(f, 0, 2, n)",
            "m = a + s + S",
        ];
        text.forEach((line) => type(c, line));
        c.flush();
        expect(lines(c)).toEqual(text);
        expect(c.getObj("a")!.scriptValue(false)).toBeCloseTo(8 / 3, 9);
        expect(c.getObj("s")!.scriptValue(false)).toBeCloseTo(
            0.5 * (0 + 0.25 + 1 + 2.25),
            9,
        );
        expect(c.getObj("S")!.scriptValue(false)).toBeCloseTo(
            0.5 * (0.25 + 1 + 2.25 + 4),
            9,
        );
        expect(c.getObj("m")!.scriptValue(false)).toBeCloseTo(8 / 3 + 5.5, 9);
        const other = createConstruction([800, 600]);
        readDgo(other, await describeDgo(c));
        expect(lines(other)).toEqual(text);
    });

    // A spherical triangle's medians: arcs of great circles, in the plane
    // of their points, that meet.
    it("writes and reads arcs in space", async () => {
        const { scene: c } = studio(true);
        const text = [
            "O = (0, 0, 0)",
            "A = (2, 0, 0)",
            "B = (0, 2, 0)",
            "C = (0, 0, 2)",
            "a = CenterArc(O, A, B)",
            "b = CenterArc(O, B, C)",
            "c = Arc(A, B, C)",
            "d = CenterSector(O, C, A)",
            "M = Point(a, 0.7854)",
            "N = Point(b, 0.7854)",
            "e = CenterArc(O, M, C)",
            "f = CenterArc(O, N, A)",
            "G = Intersection(e, f, 1)",
        ];
        text.forEach((line) => type(c, line));
        c.flush();
        expect(lines(c)).toEqual(text);
        const other = createConstruction([800, 600]);
        readDgo(other, await describeDgo(c));
        expect(lines(other)).toEqual(text);
        const index = figureIndex(c);
        const tag = (name: string) => entryOf(c.getObj(name)!, index)[0];
        expect(["a", "c", "d", "e"].map(tag)).toEqual([
            "CArcs",
            "Arcs",
            "CSecs",
            "CArcs",
        ]);
        // The middles of AB and BC, to the four decimals of π/4; the
        // medians meet on the sphere, at the center of ABC seen from O.
        const k = 2 / Math.sqrt(3);
        for (const [name, expected] of [
            ["M", [Math.SQRT2, Math.SQRT2, 0]],
            ["G", [k, k, k]],
        ] as const)
            (c.getObj(name) as point_object).coords.forEach((x, axis) =>
                expect(x, name).toBeCloseTo(expected[axis], 5),
            );
    });

    it("builds a cube from two points that give its plane", async () => {
        const { scene: c } = studio(true);
        ["A = (0, 0, 0)", "B = (2, 0, 0)", "p = z = 1", "q = -z = -1"].forEach(
            (line) => type(c, line),
        );
        // Its corners projected as soon as it is built.
        expect(
            pick(c, c.pt3D([1, 1, 1])).map(({ object }) => object.name),
        ).toEqual(["p", "q"]);
        const on = (name: string, plane: string, at: Vec3) =>
            addPointOn(c, name, c.getObj(plane)!, at);
        const [P, Q, R, S] = [
            on("P", "p", [0, 0, 1]),
            on("Q", "p", [2, 0, 1]),
            on("R", "q", [0, 0, 1]),
            on("S", "q", [2, 0, 1]),
        ];
        const [A, B] = ["A", "B"].map((name) => c.getObj(name)!);
        const cube = findCommand("Cube")!.overloads[0];
        const [a, b, d] = [
            [A, B],
            [P, Q],
            [R, S],
        ].map(([first, second], index) =>
            add(c, {
                name: "abd"[index],
                ...regularOn(c, cube, [first, second, undefined])!,
            }),
        ) as polyhedron_object[];
        expect(regularOn(c, cube, [A, P, undefined])).toBe(null);
        expect(regularOn(c, cube, [A, B, P])).toBe(null);
        // Horizontal, above AB.
        expectClose(a.vertices[2].coords, [2, 2, 0]);
        expectClose(a.vertices[4].coords, [0, 0, 2]);
        // On the camera's side, whichever way the plane's normal goes.
        b.vertices.forEach((vertex, index) =>
            expectClose(vertex.coords, d.vertices[index].coords),
        );
        type(c, "D = (2, 0, 1)");
        const e = type(c, "e = Cube(A, D, 1)");
        c.flush();
        expect(e.defined).toBe(false);
        const text = lines(c);
        expect(text.slice(-5)).toEqual([
            "a = Cube(A, B, 1)",
            `b = Cube(P, Q, p, ${(b.definition as { side: number }).side})`,
            `d = Cube(R, S, q, ${(d.definition as { side: number }).side})`,
            "D = (2, 0, 1)",
            "e = Cube(A, D, 1)",
        ]);
        const other = createConstruction([800, 600]);
        readDgo(other, await describeDgo(c));
        expect(lines(other)).toEqual(text);
    });

    it("writes and reads the regular polyhedra, from two points as the cube", async () => {
        const { scene: c } = studio(true);
        const text = [
            "A = (0, 0, 0)",
            "B = (2, 0, 0)",
            "C = (0, 2, 0)",
            "p = z = 1",
            "a = Tetrahedron(A, B, C)",
            "b = Octahedron(A, B, C)",
            "d = Dodecahedron(A, B, p, -1)",
            "e = Icosahedron(A, B, 1)",
        ];
        text.forEach((line) => type(c, line));
        c.flush();
        const solid = (name: string) => c.getObj(name) as polyhedron_object;
        expect(
            ["a", "b", "d", "e"].map((name) => [
                solid(name).vertices.length,
                solid(name).faces.length,
            ]),
        ).toEqual([
            [4, 4],
            [6, 8],
            [20, 12],
            [12, 20],
        ]);
        expectClose(solid("a").vertices[2].coords, [1, Math.sqrt(3), 0]);
        expect(solid("a").vertices[3].coords[2]).toBeCloseTo(
            2 * Math.sqrt(2 / 3),
            9,
        );
        // Under the plane, its normal going up.
        expect(solid("d").vertices[19].coords[2]).toBeLessThan(0);
        expect(lines(c)).toEqual(text);
        const other = createConstruction([800, 600]);
        readDgo(other, await describeDgo(c));
        expect(lines(other)).toEqual(text);
        const [A, B] = ["A", "B"].map((name) => c.getObj(name)!);
        expect(
            regularOn(c, findCommand("Icosahedron")!.overloads[0], [
                A,
                B,
                undefined,
            ]),
        ).toEqual({
            overload: findCommand("Icosahedron")!.overloads[2],
            args: [A, B, 1],
        });
    });

    it("writes and reads planes, sections and nets in space", async () => {
        const { scene: c } = studio(true);
        const text = [
            "A = (0, 0, 0)",
            "B = (2, 0, 0)",
            "C = (2, 2, 0)",
            "D = (0, 0, 3)",
            "E = (1, 1, 1)",
            "a = Cube(A, B, C)",
            "p = x + y + z = 3",
            "q = Plane(A, B, D)",
            "r = ParallelPlane(E, q)",
            "d = Line(A, D)",
            "t = OrthogonalPlane(E, d)",
            "s = Plane(E, d)",
            "F = Intersection(d, p)",
            "g = Intersection(p, q)",
            "h = Perpendicular(E, p)",
            "b = Sphere(E, 1)",
            "S = Sphere(A, B)",
            "k = Intersection(b, S)",
            "G = Intersection(d, S, 1)",
            "H = Intersection(d, S, 2)",
            "I = Intersection(d, p)",
            "l = Section(b, t)",
            "c = Cylinder(A, D, 1)",
            "m = Section(c, t)",
            "e = Cone(A, D, 1)",
            "n = Section(e, t)",
            "K = Focus(n, 1)",
            "L = Vertex(m, 3)",
            "o = Section(a, p)",
            "f = Net(a, 1)",
            "w = Circle(E, 1, d)",
            "v = Circle(E, 2, p)",
            "e1 = Circle(d, E)",
            "e2 = Semicircle(q, A, B)",
        ];
        text.forEach((line) => type(c, line));
        c.flush();
        expect(lines(c)).toEqual(text);
        const other = createConstruction([800, 600]);
        readDgo(other, await describeDgo(c));
        expect(lines(other)).toEqual(text);
        expectClose((c.getObj("F") as point_object).coords, [0, 0, 3]);
        expectClose(
            ["G", "H"]
                .map((name) => (c.getObj(name) as point_object).coords[2])
                .sort(),
            [-2, 2],
        );
        // A line meets a sphere at its first or second point only.
        expect(() =>
            resolve(c, parseLine("J = Intersection(d, S, 3)", isCommand)),
        ).toThrow(expect.objectContaining({ key: "surface_branch" }));
        // Around a line, orthogonal to a plane, of axis d through E.
        const circle = (name: string) => {
            const { CENTER, R, NORMAL } = c.getObj(name) as circle1_object;
            return [...CENTER, R, ...NORMAL.map(Math.abs)];
        };
        const third = 1 / Math.sqrt(3);
        expectClose(circle("w"), [1, 1, 1, 1, 0, 0, 1]);
        expectClose(circle("v"), [1, 1, 1, 2, third, third, third]);
        expectClose(circle("e1"), [0, 0, 1, Math.SQRT2, 0, 0, 1]);
        // The cone's radius at height 1.
        const cone = c.getObj("n") as cylinder_section_object;
        cone.arcs.flat().forEach(([x, y, z]) => {
            expect(z).toBeCloseTo(1, 9);
            expect(Math.hypot(x, y)).toBeCloseTo(2 / 3, 9);
        });
        // A regular hexagon, its vertices in turn.
        const hexagon = (c.getObj("o") as polygon_object).points.map(
            ({ coords }) => coords,
        );
        expect(hexagon).toHaveLength(6);
        hexagon.forEach((vertex, k) => {
            expect(vertex.reduce((sum, value) => sum + value)).toBeCloseTo(
                3,
                9,
            );
            expect(vNorm(vSub(vertex, hexagon[(k + 1) % 6]))).toBeCloseTo(
                Math.SQRT2,
                9,
            );
        });
        // Flat on the cube's base, its six faces apart.
        const net = c.getObj("f") as net_object;
        net.faces.flat().forEach(([, , z]) => expect(z).toBeCloseTo(0, 9));
        const middles = net.faces.map((face) =>
            vScale(face.reduce(vAdd), 1 / face.length)
                .map(Math.round)
                .join(),
        );
        expect(new Set(middles).size).toBe(6);
        // Folded, the cube's faces.
        const cube = c.getObj("a") as polyhedron_object;
        expect((type(c, "j = Net(a, 0)") as net_object).faces).toEqual(
            cube.faces.map((face) => face.map((i) => cube.vertices[i].coords)),
        );
        // The menu's section takes the plane first, then any solid.
        const [section] = TOOL_FAMILIES.flatMap(({ items }) => items).find(
            (item) => itemLabel(item) === "Section",
        )!.tools;
        const args = assign(section, [c.getObj("p")!, c.getObj("a")!]);
        expect(args).toEqual([c.getObj("a"), c.getObj("p")]);
        expect(overloadFor(section.command, args as Arg[], true)!.tag).toBe(
            "PlS",
        );
        expect([false, true].map((space) => usable(section, space))).toEqual([
            false,
            true,
        ]);
        // The solids list the intersection tool, in space only: a section by
        // a plane, where two planes or two solids meet, in either order;
        // not two polyhedra, nor points where a line meets a sphere.
        const [meeting] = TOOL_FAMILIES.find(
            ({ name }) => name === "family_solids",
        )!.items.find((item) => itemLabel(item) === "Intersection (3D)")!.tools;
        expect([false, true].map((space) => usable(meeting, space))).toEqual([
            false,
            true,
        ]);
        for (const pair of [
            ["p", "a"],
            ["p", "q"],
            ["b", "c"],
            ["e", "c"],
            ["a", "b"],
            ["b", "S"],
        ]) {
            const objects = pair.map((name) => c.getObj(name)!);
            for (const order of [objects, [...objects].reverse()]) {
                expect(assign(meeting, order)).toEqual(order);
                expect(cuts(order[0], order[1])).toBe(true);
            }
        }
        expect(assign(meeting, [c.getObj("a")!, c.getObj("a")!])).toBeNull();
        expect(cuts(c.getObj("d")!, c.getObj("b")!)).toBe(false);
        // In space, the menu's perpendicular to a line or a plane.
        const perpendicular = TOOL_FAMILIES.flatMap(({ items }) => items)
            .find((item) => itemLabel(item) === "Perpendicular")!
            .tools.filter((tool) => usable(tool, true));
        expect(perpendicular.map(({ overload }) => overload.tag)).toEqual([""]);
        expect(
            ["p", "d"].map(
                (name) =>
                    overloadFor(
                        perpendicular[0].command,
                        assign(perpendicular[0], [
                            c.getObj(name)!,
                            c.getObj("E")!,
                        ]) as Arg[],
                        true,
                    )!.tag,
            ),
        ).toEqual(["Nrm", "Perp"]);
        // The floor designated, a hidden plane z = 0, made once.
        expect(floorOf(c)).toBeUndefined();
        const floor = addFloor(c);
        expect([
            floorOf(c),
            floor.hidden,
            lineOf(floor, figureIndex(c), figureObjects(c)),
        ]).toEqual([floor, 1, `${floor.name} = z = 0`]);
        // A plane is of degree 1.
        expect(() => resolve(c, parseLine("u = x*z = 1", isCommand))).toThrow(
            expect.objectContaining({ key: "degree" }),
        );
    });

    it("meets two solids along their curve", async () => {
        const { scene: c } = studio(true);
        const text = [
            "O = (0, 0, 0)",
            "b = Sphere(O, 2)",
            "A = (1, 0, -3)",
            "B = (1, 0, 3)",
            "c = Cylinder(A, B, 1)",
            "k = Intersection(c, b)",
            "C = (0, 0, -3)",
            "D = (0, 0, 3)",
            "d = Cylinder(C, D, 1)",
            "l = Intersection(d, b)",
            "E = (-3, 0, 0)",
            "F = (3, 0, 0)",
            "e = Cylinder(E, F, 1)",
            "m = Intersection(d, e)",
            "f = Cone(C, D, 3)",
            "n = Intersection(e, f)",
            "G = (-1, -1, -1)",
            "H = (1, -1, -1)",
            "I = (1, 1, -1)",
            "a = Cube(G, H, I)",
            "g = Sphere(O, 1.2)",
            "o = Intersection(a, g)",
            "h = Cone(C, D, 4)",
            "q = Intersection(a, h)",
        ];
        text.forEach((line) => type(c, line));
        c.flush();
        expect(lines(c)).toEqual(text);
        const other = createConstruction([800, 600]);
        readDgo(other, await describeDgo(c));
        expect(lines(other)).toEqual(text);
        const curve = (name: string) => c.getObj(name) as solid_curve_object;
        // On both, without gaps.
        const check = (
            name: string,
            count: number,
            ...on: ((point: Vec3) => number)[]
        ) => {
            const { arcs } = curve(name);
            expect(arcs, name).toHaveLength(count);
            arcs.forEach((arc) =>
                arc.forEach((point, k) => {
                    // Where it is cut, interpolated.
                    on.forEach((f) => expect(f(point)).toBeCloseTo(0, 4));
                    if (k)
                        expect(vNorm(vSub(point, arc[k - 1]))).toBeLessThan(
                            0.2,
                        );
                }),
            );
        };
        const sphere = (r: number) => (p: Vec3) => vNorm(p) - r;
        const around =
            (i: number, j: number, x = 0) =>
            (p: Vec3) =>
                Math.hypot(p[i] - x, p[j]) - 1;
        // Viviani's curve, two closed loops through its double point.
        check("k", 2, sphere(2), around(0, 1, 1));
        curve("k").arcs.forEach((loop) => {
            expectClose(loop[0], loop.at(-1)!);
            expect(
                Math.min(...loop.map((p) => vNorm(vSub(p, [2, 0, 0])))),
            ).toBeLessThan(1e-6);
        });
        // Two circles, at z = ±√3.
        check("l", 2, sphere(2), around(0, 1));
        curve("l").arcs.forEach((arc) =>
            expect(Math.abs(arc[0][2])).toBeCloseTo(Math.sqrt(3), 6),
        );
        // Steinmetz's two ellipses, crossing.
        check("m", 2, around(0, 1), around(1, 2));
        // Within the cone, its radius 2 at z = -3, 0 at z = 3.
        check(
            "n",
            2,
            around(1, 2),
            (p) => Math.hypot(p[0], p[1]) - (3 - p[2]) / 2,
        );
        // A circle on each face of the cube, of radius √0.44.
        check("o", 6, sphere(1.2));
        curve("o").arcs.forEach((arc) =>
            arc.forEach((p) =>
                expect(Math.max(...p.map(Math.abs))).toBeCloseTo(1, 6),
            ),
        );
        // Four arcs on its top face, two on each side, near its corners.
        check(
            "q",
            12,
            (p) => Math.hypot(p[0], p[1]) - (2 * (3 - p[2])) / 3,
            (p) => Math.max(...p.map(Math.abs)) - 1,
        );
        // As the view turns, its parts that the solids it lies on hide
        // stay whole: its chords cut through them, at depths that flicker.
        for (let i = 0; i <= 40; i++) {
            c.GRID.PHI = 5.6 + i * 0.03;
            c.GRID.THETA = 0.1 + i * 0.005;
            c.invalidateProjection();
            c.flush();
            const { edge, hiddenEdge } = curve("n") as unknown as Record<
                string,
                { getAtt(name: string): string | null }
            >;
            const runs = [edge, hiddenEdge].map(
                (path) => path.getAtt("d")?.split("M").length ?? 0,
            );
            expect(runs[0] + runs[1]).toBeLessThan(12);
        }
        // Hidden, as by the eraser, the solids hide it no more.
        for (const solid of c.OBJS.solids) {
            solid.hidden = 1;
            solid.updateView();
        }
        c.GRID.SHOWFLOOR = false;
        c.invalidateProjection();
        c.flush();
        const { hiddenEdge } = curve("n") as unknown as Record<
            string,
            { getAtt(name: string): string | null }
        >;
        expect(hiddenEdge.getAtt("d")).toBe("");
        // Either order.
        type(c, "r = Intersection(b, c)");
        type(c, "s = Intersection(g, a)");
        expect(lines(c).slice(-2)).toEqual([
            "r = Intersection(c, b)",
            "s = Intersection(a, g)",
        ]);
    });

    it("takes a plane, a curve or a solid in either order, as GeoGebra", () => {
        const { scene: c } = studio(true);
        [
            "A = (0, 0, 0)",
            "B = (2, 0, 0)",
            "C = (2, 2, 0)",
            "D = (0, 0, 3)",
            "E = (1, 1, 1)",
            "a = Cube(A, B, C)",
            "p = x + y + z = 3",
            "d = Line(A, D)",
            "b = Sphere(E, 1)",
            "e = Cone(A, D, 1)",
        ].forEach((line) => type(c, line));
        const reversed = [
            ["F = Intersection(p, d)", "F = Intersection(d, p)"],
            ["G = Intersection(e, d, 1)", "G = Intersection(d, e, 1)"],
            ["l = Section(p, b)", "l = Section(b, p)"],
            ["m = Section(p, e)", "m = Section(e, p)"],
            ["o = Section(p, a)", "o = Section(a, p)"],
        ];
        reversed.forEach(([line]) => type(c, line));
        c.flush();
        expect(lines(c).slice(-reversed.length)).toEqual(
            reversed.map(([, line]) => line),
        );
        expectClose((c.getObj("F") as point_object).coords, [0, 0, 3]);
        const { scene: plane } = studio();
        [
            "A = (0, 0)",
            "P = (3, 0)",
            "B = (0, 3)",
            "c = Circle(A, 2)",
            "q = Polygon(A, P, B)",
        ].forEach((line) => type(plane, line));
        const flat = [
            ["t = Tangent(c, P, 2)", "t = Tangent(P, c, 2)"],
            ["V = Vertex(2, q)", "V = Vertex(q, 2)"],
            ["M = Midpoint(Vertex(3, q), A)", "M = Midpoint(Vertex(q, 3), A)"],
        ];
        flat.forEach(([line]) => type(plane, line));
        plane.flush();
        expect(lines(plane).slice(-flat.length)).toEqual(
            flat.map(([, line]) => line),
        );
        expectClose(
            (plane.getObj("V") as point_object).coords.slice(0, 2),
            [3, 0],
        );
    });

    it("writes DGPad's free texts, expressions whose value is hidden, as texts", () => {
        const { scene: c } = studio();
        importDgp(
            c,
            `E1=Expression("E1","Côté \\"a\\" : 2.25 cm","","","3","0","0");
E2=Expression("E2","Lu","","","1","0","0");
E3=Expression("E3","Valeur : ","","","2","0","0");
E4=Expression("E4","Total","","","E2+1","0","0");
STL(E1,"c:#0000b2;p:-1;f:16");
STL(E2,"p:-1");
STL(E3,"p:2");
STL(E4,"p:-1");`,
        );
        expect(lines(c)).toEqual([
            'E1 = "Côté \\"a\\" : 2.25 cm"',
            "E2 = 1",
            "E3 = 2",
            "E4 = E2+1",
        ]);
        expect(c.getObj("E1")!.precision).toBe(2);
    });

    it("writes GeoGebra's equations, read back as the same objects", () => {
        const { scene: c } = studio();
        importGgb(
            c,
            `<geogebra><construction>
<element type="numeric" label="a"><value val="2"/></element>
<expression label="d" exp="y = (a * x) + 1" type="line"/>
<element type="line" label="d"><coords x="-2" y="1" z="-1"/></element>
<element type="line" label="w"><coords x="1" y="-1" z="-2"/></element>
<expression label="ell" exp="x^(2) / a^(2) + y^(2) = 1" type="conic"/>
<element type="conic" label="ell"><matrix A0="0.25" A1="1" A2="-1" A3="0" A4="0" A5="0"/></element>
<element type="conic" label="f"><matrix A0="0.25" A1="1" A2="-1" A3="0.5" A4="0" A5="-1"/></element>
</construction></geogebra>`,
        );
        const index = figureIndex(c);
        const objects = figureObjects(c);
        const written = objects
            .slice(1)
            .map(
                (object) => [object, lineOf(object, index, objects)!] as const,
            );
        expect(written.map(([, line]) => line)).toEqual([
            "d = y = (a * x) + 1",
            "w = x - y - 2 = 0",
            "ell = x^(2) / a^(2) + y^(2) = 1",
            "f = 0.25x^2 + x*y + y^2 - 2y - 1 = 0",
        ]);
        written.forEach(([object, line]) =>
            expect(
                resolve(c, parseLine(line, isCommand), object).overload.tag,
            ).toBe(entryOf(object, index)[0]),
        );
    });

    it("types GeoGebra's shortcuts: sliders, degrees, polar points, primes", () => {
        const { scene: c } = studio();
        const typed = (text: string, added: construction_object[] = []) =>
            add(
                c,
                resolveWithSliders(
                    c,
                    parseLine(text, isCommand),
                    undefined,
                    added,
                ),
            );
        // A slider for each name no object has, an angle for a Greek one.
        [
            "A = (a, 4)",
            "O = (0, 0)",
            "c = Circle(O, r)",
            "d = y = m x + p",
            "B = Rotation(O, A, α)",
            "f(x) = x^2 + 3x",
            "g = f'(2)",
            "h(x) = f'(x)",
            "k = h'(1)",
            "P = (2; 90°)",
            "w = cos(60°)",
            "Vector(O, A)",
            "Angle(A, O, B)",
        ].forEach((text) => typed(text));
        c.flush();
        expect(lines(c)).toEqual([
            "a = Slider(-5, 5, 1)",
            "A = (a, 4)",
            "O = (0, 0)",
            "r = Slider(-5, 5, 1)",
            "c = Circle(O, r)",
            "m = Slider(-5, 5, 1)",
            "p = Slider(-5, 5, 1)",
            "d = y = m x + p",
            "α = Slider(0, 360, 45)",
            "B = Rotation(O, A, α)",
            "f(x) = x^2 + 3x",
            "g = f'(2)",
            "h(x) = f'(x)",
            "k = h'(1)",
            "P = (2; 90°)",
            "w = cos(60°)",
            "u = Vector(O, A)",
            "β = Angle(A, O, B)",
        ]);
        const value = (name: string) => c.getObj(name)!.scriptValue(false);
        expect(
            ["a", "α"].map(
                (name) => (c.getObj(name) as expression_object).increment,
            ),
        ).toEqual([0.1, 1]);
        expect(value("g")).toBe(7);
        expect(value("k")).toBe(2);
        expectClose(value("w") as number, 0.5);
        expectClose((c.getObj("P") as point_object).coords, [0, 2, 0]);
        // Refused, the line leaves its sliders to undo; the formulas' own
        // names are none, nor are capitalized ones.
        const added: construction_object[] = [];
        expect(() => typed("M = Midpoint(a, q)", added)).toThrow(
            expect.objectContaining({ key: "arguments" }),
        );
        expect(added.map(({ name }) => name)).toEqual(["q"]);
        for (const text of ["e1 = Circle(O, x)", "e1 = Midpoint(A, Q)"])
            expect(() => typed(text), text).toThrow(
                expect.objectContaining({ key: "unknown_object" }),
            );
        // In radians.
        c.degrees = false;
        typed("C = Rotation(O, A, θ)");
        expect(lines(c).slice(-2, -1)).toEqual(["θ = Slider(0, 2π, 0.7854)"]);
    });

    it("intersects curves and loci, as many times as they meet", () => {
        const { scene: c } = studio();
        const text = [
            "O = (0, 0)",
            "A = (2, 0)",
            "c = Circle(O, A)",
            "P = Point(c, 0.25)",
            "M = Midpoint(O, P)",
            "l = Locus(M, P)",
            "d = Line(O, A)",
            "I = Intersection(d, l, 1)",
            "J = Intersection(d, l, 2)",
            "f(x) = x^2, (-2 ≤ x ≤ 2)",
            "g(x) = 2 - x^2, (x <= 3)",
            "K = Intersection(f, g, 1)",
            "L = Intersection(l, f, 1)",
            "h(x) = sin(x)",
            "N = Intersection(d, h, 6)",
        ];
        text.forEach((line) => type(c, line));
        c.flush();
        expect(lines(c)).toEqual([
            ...text.slice(0, 10),
            "g(x) = 2 - x^2, (x ≤ 3)",
            ...text.slice(11),
        ]);
        const at = (name: string) => (c.getObj(name) as point_object).coords;
        const near = (value: number, expected: number) =>
            expect(Math.abs(value - expected)).toBeLessThan(1e-3);
        const [i, j] = ["I", "J"].map((name) => at(name)[0]).sort();
        near(i, -1);
        near(j, 1);
        near(Math.abs(at("K")[0]), 1);
        near(at("K")[1], 1);
        const [x, y] = at("L");
        near(Math.hypot(x, y), 1);
        near(y, x * x);
        near(Math.sin(at("N")[0]), 0);
        near(Math.abs(at("N")[0]) % Math.PI, 0);
        expect(() => type(c, "Intersection(d, c, 5)")).toThrow();
    });

    it("plots f(x) = ax^2 + bx + c, its sliders made", () => {
        const { scene: c } = studio();
        add(
            c,
            resolveWithSliders(
                c,
                parseLine("f(x) = ax^2 + bx + c", isCommand),
                undefined,
                [],
            ),
        );
        type(c, "v = f(2)");
        c.flush();
        expect(lines(c)).toEqual([
            "a = Slider(-5, 5, 1)",
            "b = Slider(-5, 5, 1)",
            "c = Slider(-5, 5, 1)",
            "f(x) = a x^2 + b x + c",
            "v = f(2)",
        ]);
        expect(entryOf(c.getObj("f")!, figureIndex(c))[0]).toBe("Cur");
        expect(c.getObj("v")!.scriptValue(false)).toBe(7);
    });

    it("draws a function's tangent at an abscissa, kept in the file", async () => {
        const { scene: c } = studio();
        const written = [
            "a = Slider(-5, 5, 1)",
            "f(x) = x^2",
            "s = Tangent(2, f)",
            "t = Tangent(a, f)",
            "u = Tangent(a + 2, f)",
        ];
        written.forEach((line) => type(c, line));
        c.flush();
        expect(lines(c)).toEqual(written);
        expect(entryOf(c.getObj("s")!, figureIndex(c))).toEqual([
            "TanX",
            [2, 1],
        ]);
        const slope = (figure: construction, name: string) => {
            const { VEC } = figure.getObj(name) as tangent_object;
            return VEC[1] / VEC[0];
        };
        expect(slope(c, "s")).toBeCloseTo(4, 6);
        expect(slope(c, "t")).toBeCloseTo(2, 6);
        expect(slope(c, "u")).toBeCloseTo(6, 6);
        // It follows what its formula reads.
        const a = c.getObj("a") as expression_object;
        setValue(a, 2);
        c.invalidateGeometry(a);
        c.flush();
        expect(slope(c, "t")).toBeCloseTo(4, 6);
        const other = createConstruction([800, 600]);
        readDgo(other, await describeDgo(c));
        other.flush();
        expect(lines(other).slice(1)).toEqual(written.slice(1));
        expect(slope(other, "u")).toBeCloseTo(8, 6);
        // An abscissa only for a function's curve.
        ["O = (0, 0)", "k = Circle(O, 1)"].forEach((line) => type(c, line));
        expect(() => type(c, "w = Tangent(2, k)")).toThrow();
    });

    it("reads a small letter's coordinates as a free vector", async () => {
        const studied = studio();
        const c = studied.scene;
        [
            "u = (1, 2)",
            "A = (3, 0)",
            "B = Translation(u, A)",
            "p = (1, 1)",
        ].forEach((line) => type(c, line));
        c.flush();
        expect(lines(c)).toEqual([
            "u = (1, 2)",
            "A = (3, 0)",
            "B = Translation(u, A)",
            "p = (1, 1)",
        ]);
        const u = c.getObj("u") as free_vector_object;
        expect(entryOf(u, figureIndex(c))[0]).toBe("VecF");
        expect(entryOf(c.getObj("p")!, figureIndex(c))[0]).toBe("VecF");
        expect(u.scriptValue(false)).toEqual([1, 2]);
        expectClose((c.getObj("B") as point_object).coords, [4, 2, 0]);
        // Its tip dragged, from where the last move left it.
        const unit = c.GRID.UNIT[0];
        u.mousedrag(new PointerEvent("pointermove"), [unit, 0]);
        u.mousedrag(new PointerEvent("pointermove"), [0, -unit]);
        c.flush();
        expectClose(u.scriptValue(false) as number[], [2, 3]);
        expectClose((c.getObj("B") as point_object).coords, [5, 3, 0]);
        // Redefined in place, read back from the .dgo; a free point stays
        // one.
        await redefine(
            studied,
            u,
            resolve(c, parseLine("u = (0, 1)", isCommand), u),
        );
        rebuild(studied, await describeDgo(studied.scene));
        const read = studied.scene;
        expect(lines(read)[0]).toBe("u = (0, 1)");
        expectClose((read.getObj("B") as point_object).coords, [3, 1, 0]);
        const q = add(read, { name: "q", overload: FREE_POINT, args: [1, 1] });
        expect(
            resolve(read, parseLine("q = (2, 1)", isCommand), q).overload.tag,
        ).toBe("Pt");
        expect(nextName(read, "VecF")).toBe("v");
    });

    it("redefines and renames expressions, their targets before them", async () => {
        const studied = studio();
        [
            "A = (0, 0)",
            "B = (3, 4)",
            "a = 3",
            "s = Segment(A, B)",
            "c = Circle(A, a)",
            'p = if(a>2){s.setHidden(1)};"Faces"',
            "E = d(A, B)",
        ].forEach((line) => type(studied.scene, line));
        const redefined = async (text: string, name: string) => {
            const c = studied.scene;
            const target = c.getObj(name)!;
            await redefine(
                studied,
                target,
                resolve(c, parseLine(text, isCommand), target),
            );
        };
        // A program styles an object before it, reordered or not.
        await redefined("s = Segment(B, A)", "s");
        await redefined("a = 1", "a");
        expect((studied.scene.getObj("c") as circle1_object).R).toBe(1);
        // Kept: its place; its slider's bounds only by Slider(…).
        const slider = (c: construction) =>
            entryOf(c.getObj("b")!, figureIndex(c))[1];
        const figure = await describeDgo(studied.scene);
        const position = figure.o.findIndex(
            (entry) => (entry as unknown[])[1] === "a",
        );
        Object.assign((figure.o[position] as unknown[])[2] as object, {
            mn: 0,
            mx: 10,
            xy: [100, 200],
        });
        rebuild(studied, figure);
        expect(lines(studied.scene)[2]).toBe("a = Slider(0, 10, 1)");
        await redefined("b = Slider(0, 10, 4)", "a");
        expect(slider(studied.scene)).toEqual({
            t: "",
            v: 4,
            mn: 0,
            mx: 10,
            xy: [100, 200],
        });
        await redefined("b = 4", "b");
        expect(slider(studied.scene)).toEqual({ t: "", v: 4, xy: [100, 200] });
        await redefined("b = d(A, B)", "b");
        expect(slider(studied.scene)).toEqual({
            t: "",
            s: ["d(A, B)", { A: 0, B: 1 }],
            xy: [100, 200],
        });
        expect(lines(studied.scene)).toEqual([
            "A = (0, 0)",
            "B = (3, 4)",
            "b = d(A, B)",
            "s = Segment(B, A)",
            "c = Circle(A, b)",
            'p = if(b>2){s.setHidden(1)};"Faces"',
            "E = d(A, B)",
        ]);
        // It may read what it styles, not what is built from it.
        await redefined('p = if(s>2){s.setHidden(1)};"Faces"', "p");
        for (const [text, name] of [
            ["b = 2*c", "b"],
            ["s = Circle(A, p)", "s"],
        ])
            await expect(redefined(text, name), text).rejects.toThrow(
                expect.objectContaining({ key: "cycle" }),
            );
        // What it styles comes before it.
        await redefined('p = if(b>2){E.setHidden(1)};"Faces"', "p");
        // Renamed, the formulas that read it write its new name.
        const figure2 = await describeDgo(studied.scene);
        (figure2.o[0] as unknown[])[1] = "A 1";
        rebuild(studied, figure2);
        expect(lines(studied.scene).slice(2)).toEqual([
            "b = d(`A 1`, B)",
            "s = Segment(B, `A 1`)",
            "c = Circle(`A 1`, b)",
            "E = d(`A 1`, B)",
            'p = if(b>2){E.setHidden(1)};"Faces"',
        ]);
        await redefined("E = d(`A 1`, B)/2", "E");
        expect((studied.scene.getObj("E") as expression_object).value).toBe(
            2.5,
        );
    });

    it("reads a formula where a command takes a number", async () => {
        const { scene: c } = studio(true);
        const text = [
            "A = (0, 0, 0)",
            "B = (3, 4, 0)",
            "C = (0, 0, 4)",
            "a = 2",
            "b = Cylinder(A, C, d(A, B))",
            "c = Sphere(B, a/2 + 1)",
            "D = Dilation(A, B, -a)",
            "e = Slider(0, 2*a, 1)",
            "f = Sphere(C, d(A, C)/4)",
            "g = Slider(0, d(A, C), 1)",
        ];
        text.forEach((line) => type(c, line));
        c.flush();
        expect(lines(c)).toEqual(text);
        const index = figureIndex(c);
        expect(entryOf(c.getObj("b")!, index)).toEqual([
            "Cyl",
            [0, 2, ["d(A, B)", { A: 0, B: 1 }]],
        ]);
        expect((c.getObj("c") as sphere_object).R).toBe(2);
        expectClose((c.getObj("D") as point_object).coords, [-6, -8, 0]);
        expect((c.getObj("e") as expression_object).max).toBe(4);
        // In space, a formula reads the points' three coordinates.
        expect((c.getObj("f") as sphere_object).R).toBe(1);
        expect((c.getObj("g") as expression_object).max).toBe(4);
        const other = createConstruction([800, 600]);
        readDgo(other, await describeDgo(c));
        expect(lines(other)).toEqual(text);
        for (const [line, key, detail] of [
            ["h = Cylinder(A, C, d(A, Z))", "unknown_object", "Z"],
            ["h = Cylinder(A, C, 1 +)", "syntax", "1 +"],
            ["F = Midpoint(A, 1 + 2)", "arguments", "Midpoint"],
        ])
            expect(() => resolve(c, parseLine(line, isCommand)), line).toThrow(
                expect.objectContaining({ key, detail }),
            );
    });

    it("makes sliders, read back as such", async () => {
        const studied = studio();
        const c = studied.scene;
        ["a = Slider(0, 10, 3)", "b = Slider(-1, a, 2)", "E = 2*b"].forEach(
            (line) => type(c, line),
        );
        c.flush();
        expect(lines(c)).toEqual([
            "a = Slider(0, 10, 3)",
            "b = Slider(-1, a, 2)",
            "E = 2*b",
        ]);
        const index = figureIndex(c);
        expect(entryOf(c.getObj("a")!, index)[1]).toEqual({
            t: "",
            v: 3,
            mn: 0,
            mx: 10,
            xy: [20, 40],
        });
        // Under the sliders' tracks.
        expect(entryOf(c.getObj("E")!, index)[1]).toMatchObject({
            xy: [20, 160],
        });
        const b = c.getObj("b") as expression_object;
        expect([b.isCursor, b.min, b.max]).toEqual([true, -1, 3]);
        const other = createConstruction([800, 600]);
        readDgo(other, await describeDgo(c));
        expect(lines(other)).toEqual(lines(c));
        expect(() => type(c, "d = Slider(0, 10, a)")).toThrow(
            expect.objectContaining({ key: "arguments" }),
        );
        // A constant again, then a slider again.
        await redefine(
            studied,
            b,
            resolve(c, parseLine("b = 2", isCommand), b),
        );
        expect(lines(studied.scene)[1]).toBe("b = 2");
        expect((studied.scene.getObj("b") as expression_object).isCursor).toBe(
            false,
        );
        const figure = await describeDgo(studied.scene);
        rebuild(studied, figure);
        const constant = studied.scene.getObj("b")!;
        await redefine(
            studied,
            constant,
            resolve(
                studied.scene,
                parseLine("b = Slider(0, 5, 1)", isCommand),
                constant,
            ),
        );
        expect(lines(studied.scene)[1]).toBe("b = Slider(0, 5, 1)");
        // Bounds that are formulas.
        const bounded = await describeDgo(studied.scene);
        Object.assign((bounded.o[1] as unknown[])[2] as object, {
            mx: ["2*a", { a: 0 }],
        });
        rebuild(studied, bounded);
        expect(lines(studied.scene)[1]).toBe("b = Slider(0, 2*a, 1)");
    });

    it("draws the points of an expression's value as a list", async () => {
        const { scene: c } = studio();
        const text = [
            "p = var t=[]; for (var i=0;i<4;i++){t.push([i,0])}; t",
            "L = List(p)",
        ];
        text.forEach((line) => type(c, line));
        c.flush();
        expect(lines(c)).toEqual(text);
        const index = figureIndex(c);
        expect(entryOf(c.getObj("L")!, index)).toEqual(["ELst", [0]]);
        const list = c.getObj("L") as expression_list_object;
        expect(list.points).toEqual([
            [0, 0],
            [1, 0],
            [2, 0],
            [3, 0],
        ]);
        const other = createConstruction([800, 600]);
        readDgo(other, await describeDgo(c));
        expect(lines(other)).toEqual(text);
        type(c, "A = (1, 1)");
        expect(() => type(c, "M = List(A)")).toThrow(
            expect.objectContaining({ key: "arguments" }),
        );
        expect(accepts(c.getObj("p")!, "expression")).toBe(true);
        expect(accepts(1, "expression")).toBe(false);
    });

    it("breaks a list's line at its malformed items", () => {
        const { scene: c } = studio();
        type(c, "p = [[0, 0], 5, [1, 0], [2]]");
        type(c, "L = List(p)");
        c.flush();
        const list = c.getObj("L") as expression_list_object;
        expect(list.defined).toBe(true);
        expect(list.items.map(([p]) => p)).toEqual([
            [0, 0],
            [NaN, NaN],
            [1, 0],
            [NaN, NaN],
        ]);
        expect(list.points).toEqual([
            [0, 0],
            [1, 0],
        ]);
    });

    it("reads a turtle by its name, whatever its list's", async () => {
        const { scene: c } = studio();
        const program = (name: string, source: string) =>
            add(
                c,
                resolve(c, { name, definition: { kind: "formula", source } }),
            );
        type(c, "A = (0, 0)");
        type(c, "B = (5, 0)");
        program(
            "p",
            'TURTLE_INIT("A", A); TURTLE_MV(2, false); return TURTLE_RESULT();',
        );
        type(c, "L = List(p)");
        program("q", 'TURTLE_INIT("B", B); return TURTLE_RESULT();');
        type(c, "M = List(q)");
        expect(
            figureTurtles(c).map(([name, list]) => [name, list.name]),
        ).toEqual([
            ["A", "L"],
            ["B", "M"],
        ]);
        expect(turtleStart(c.getObj("q")!)!.point).toBe(c.getObj("B"));
        const reader = program(
            "r",
            'TURTLE_INIT("B", B); [TURTLE_LENGTH("A"), TURTLE_GET("A", 2)]',
        ) as expression_object;
        c.flush();
        expect(reader.value).toEqual([2, [2, 0]]);
        const other = createConstruction([800, 600]);
        readDgo(other, await describeDgo(c));
        other.flush();
        expect((other.getObj("r") as expression_object).value).toEqual([
            2,
            [2, 0],
        ]);
        expect(() => program("s", 'TURTLE_GET("C", 1)')).toThrow(
            expect.objectContaining({ key: "unknown_object", detail: '"C"' }),
        );
    });

    it("writes Sequences of conics, and takes a point's expression as a point", async () => {
        const { scene: c } = studio();
        const text = [
            "e = Sequence(Conic((k + 2, 0), (k - 2, 0), (k, 1), (k, -1), (k + 1.6, 0.6)), k, 0, 1)",
            "h = Sequence(Conic((1, 1), (2, 0.5), (-1, -1), (-2, -0.5), (0.5, 2)), k, 0, 0)",
            "L = Sequence((2*k, 0), k, 0, 3)",
            "b = L[2]",
            "c = Circle(b, 1)",
        ];
        text.forEach((line) => type(c, line));
        c.flush();
        expect(lines(c).slice(0, 4)).toEqual(text.slice(0, 4));
        expect(lines(c)[4]).toBe("c = Circle(Point(b), 1)");
        const screen = (name: string) =>
            (c.getObj(name) as list_object).screenItems;
        // Ellipses of semi-axes 2 and 1, around (k, 0).
        expect(
            screen("e").map(([o, u, v]) => [
                ...o!.map(Math.round),
                ...[u!, v!].map((w) => Math.round(Math.hypot(...w))).sort(),
            ]),
        ).toEqual([
            [400, 300, 40, 80],
            [440, 300, 40, 80],
        ]);
        // The two branches of xy = 1.
        const [branches] = screen("h");
        expect(branches.filter((point) => !point)).toHaveLength(2);
        expect(
            branches.every(
                (point) =>
                    !point ||
                    Math.abs(((point[0] - 400) * (300 - point[1])) / 1600 - 1) <
                        0.01,
            ),
        ).toBe(true);
        expect(c.getObj("c")!.defined).toBe(true);
        const other = createConstruction([800, 600]);
        readDgo(other, await describeDgo(c));
        expect(lines(other)).toEqual(lines(c));
        expect(() =>
            type(c, "q = Sequence(Conic(b, b, b, b), k, 0, 2)"),
        ).toThrow(expect.objectContaining({ key: "syntax" }));
    });

    it("writes Sequences, nested ones reading the variables around them", async () => {
        const { scene: c } = studio();
        const text = [
            "A = (1, 0)",
            "n = 3",
            "L = Sequence(rotate(A, [0, 0], 90°*i), i, 0, n - 1)",
            "c = Sequence(Sequence(Circle(L[i], 0.5*j), j, 1, i + 1), i, 0, 1)",
            "s = Sequence(Segment(L[k], dilate(L[k], [0, 0], 2)), k, 0, 2, 2)",
            "p = Sequence(Polygon((k, 0), (k + 1, 0), (k, 1)), k, 1, 2)",
            "q = Sequence(Sequence((i, j), j, 1, i), i, 1, 3)",
            "r = Sequence((2; 30°*k), k, 0, 1)",
            "t = Sequence(Segment(A, (1, 2)), k, 0, 1)",
            "a = Sequence(Circle((k, 0), 1, (1, 0)), k, 0, 1)",
        ];
        text.forEach((line) => type(c, line));
        c.flush();
        expect(lines(c)).toEqual(text);
        const round = (values: unknown): unknown =>
            Array.isArray(values)
                ? values.map(round)
                : typeof values === "number"
                  ? Math.round(values * 1e9) / 1e9 || 0
                  : values;
        const items = (name: string) =>
            round((c.getObj(name) as list_object).items);
        expect(round(c.getObj("L")!.scriptValue(false))).toEqual([
            [1, 0],
            [0, 1],
            [-1, 0],
        ]);
        expect(items("c")).toEqual([
            [[1, 0], 0.5],
            [[0, 1], 0.5],
            [[0, 1], 1],
        ]);
        expect(items("s")).toEqual([
            [
                [1, 0],
                [2, 0],
            ],
            [
                [-1, 0],
                [-2, 0],
            ],
        ]);
        expect(items("p")).toEqual([
            [[1, 0]],
            [[2, 0]],
            [[1, 1]],
            [null],
            [[2, 0]],
            [[3, 0]],
            [[2, 1]],
            [null],
        ]);
        expect(round(c.getObj("q")!.scriptValue(false))).toEqual([
            [[1, 1]],
            [
                [2, 1],
                [2, 2],
            ],
            [
                [3, 1],
                [3, 2],
                [3, 3],
            ],
        ]);
        expect(items("r")).toEqual(round([[[2, 0]], [[Math.sqrt(3), 1]]]));
        expect(items("a")).toEqual([
            [[0, 0], 1, [1, 0]],
            [[1, 0], 1, [1, 0]],
        ]);
        // Orthogonal to the x axis, seen edge-on.
        const [[, x, y]] = (c.getObj("a") as list_object).screenItems;
        expect(round([x![0], y![0], y![1]])).toEqual([0, 0, 0]);
        expect(Math.abs(x![1])).toBeGreaterThan(0);
        expect(entryOf(c.getObj("L")!, figureIndex(c))).toEqual([
            "Seq",
            [
                "point",
                [["i", "0", ["n - 1", { n: 1 }]]],
                ["rotate(A, [0, 0], 90°*i)", { A: 0 }],
            ],
        ]);
        const other = createConstruction([800, 600]);
        readDgo(other, await describeDgo(c));
        expect(lines(other)).toEqual(text);
        expect(readable(c.getObj("L")!)).toBe(true);
        expect(readable(c.getObj("s")!)).toBe(false);
        expect(() => type(c, "q = Sequence(A, 1, 0, 2)")).toThrow(
            expect.objectContaining({ key: "arguments" }),
        );
        expect(() =>
            type(c, "q = Sequence(Sequence(A, i, 0, 1), i, 0, 1)"),
        ).toThrow(expect.objectContaining({ key: "arguments" }));
        expect(() => type(c, "q = Sequence(Segment(A), k, 0, 1)")).toThrow(
            expect.objectContaining({ key: "syntax" }),
        );
        expect(() => type(c, "q = Sequence(B, k, 0, 1)")).toThrow(
            expect.objectContaining({ key: "unknown_object", detail: "B" }),
        );
    });

    it("writes texts, panels and images, keeping what their lines don't say", async () => {
        const scene = createConstruction([800, 600]);
        readDgo(scene, {
            dgo: 1,
            v: { o: [400, 300], u: 40, w: 800, h: 600 },
            img: { k: "data:image/png;base64,iVBORw0KGgo=" },
            o: [
                ["Pt", "A", [0, 0]],
                ["Pt", "B", [2, 0]],
                ["Ex", "a", { t: "", v: 2, xy: [20, 20] }],
                ["Txt", "t", [0, [5, -3], ["a = %a%", { a: 2 }]]],
                ["Html", "h", [[10, 20, 100, 50], 8, "<b>x</b>"]],
                ["Img", "p", ["k", 10, 5, 0, 1]],
                ["Img", "q", ["k", 10, 5, [30, 40]]],
            ],
        });
        const studied: Studio = { prefs: scene.prefs, scene };
        let c = scene;
        expect(lines(c).slice(3)).toEqual([
            't = Text("a = %a%", A)',
            'h = Html("<b>x</b>")',
            "p = Image(A, B)",
            "q = Image(30, 40)",
        ]);
        const define = async (text: string) => {
            const line = parseLine(text, isCommand);
            await redefine(
                studied,
                studied.scene.getObj(line.name!)!,
                resolve(studied.scene, line, studied.scene.getObj(line.name!)),
            );
            c = studied.scene;
        };
        await define(String.raw`t = Text("2a = %2*a%, 100 %%\n\"\\o/\"", B)`);
        await define(
            String.raw`h = Html("<b>%a%</b> <input type=\"number\" target=\"a\">")`,
        );
        await define("p = Image(B)");
        await define("q = Image(50, 60)");
        const text = [
            String.raw`t = Text("2a = %2*a%, 100 %%\n\"\\o/\"", B)`,
            String.raw`h = Html("<b>%a%</b> <input type=\"number\" target=\"a\">")`,
            "p = Image(B)",
            "q = Image(50, 60)",
        ];
        expect(lines(c).slice(3)).toEqual(text);
        // DGPad's text shadow kept by a redefinition, not given to a new frame.
        const shadow = (name: string) =>
            (c.getObj(name) as panel_object).shadow;
        expect(shadow("h")).toBe(true);
        add(c, resolve(c, parseLine('k = Html("y")', isCommand)));
        expect(shadow("k")).toBe(false);
        c.flush();
        expect(
            [...c.getObj("k")!.dom.dom().querySelectorAll("div")].map(
                (div) => (div as HTMLElement).style.textShadow,
            ),
        ).toContain("none");
        c.removeObject(c.getObj("k")!);
        const entries = ["t", "h", "p", "q"].map(
            (name) => entryOf(c.getObj(name)!, figureIndex(c))[1],
        );
        expect(entries).toEqual([
            [1, [5, -3], ['2a = %2*a%, 100 %%\n"\\o/"', { a: 2 }]],
            [
                [10, 20, 100, 50],
                8,
                ['<b>%a%</b> <input type="number" target="a">', { a: 2 }],
            ],
            ["data:image/png;base64,iVBORw0KGgo=", 10, 5, 1],
            ["data:image/png;base64,iVBORw0KGgo=", 10, 5, [50, 60]],
        ]);
        expect((c.getObj("t") as text_object).content).toBe(
            '2a = 4, 100 %\n"\\o/"',
        );
        // A name changed, in their formulas and their fields' targets.
        const a = c.getObj("a")!;
        await redefine(
            studied,
            a,
            resolve(c, parseLine("r = 2", isCommand), a),
        );
        c = studied.scene;
        expect(lines(c).slice(3, 5)).toEqual([
            String.raw`t = Text("2a = %2*r%, 100 %%\n\"\\o/\"", B)`,
            String.raw`h = Html("<b>%r%</b> <input type=\"number\" target=\"r\">")`,
        ]);
        const other = createConstruction([800, 600]);
        readDgo(other, await describeDgo(c));
        expect(lines(other)).toEqual(lines(c));
        // New ones: a text at its point, a panel at the window's corner.
        const index = figureIndex(c);
        expect(entryOf(type(c, 'u = Text("%r%", A)'), index)).toEqual([
            "Txt",
            [
                index.get(c.getObj("A")!),
                [0, 0],
                ["%r%", { r: index.get(c.getObj("r")!) }],
            ],
        ]);
        for (const [text, key] of [
            ["v = Image(A)", "image_file"],
            ["p = Image(A, A, B, B)", "arguments"],
            ['v = Text("%a%", A)', "unknown_object"],
            ['v = Text("100 % sûr", A)', "syntax"],
            ['v = Html("<script>alert(1)</script>")', "html"],
            ['v = Html("<b onclick=\\"x\\">a</b>")', "html"],
        ])
            expect(() => type(c, text), text).toThrow(
                expect.objectContaining({ key }),
            );
        expect(entryOf(type(c, 'v = Html("ok")'), figureIndex(c))).toEqual([
            "Html",
            [[20, 20, 300, 150], 15, "ok"],
        ]);
    });

    it("writes buttons, keeping the program and the place their lines don't say", async () => {
        const scene = createConstruction([800, 600]);
        readDgo(scene, {
            dgo: 1,
            v: { o: [400, 300], u: 40, w: 800, h: 600 },
            o: [
                ["Ex", "a", { t: "", v: 2, xy: [20, 20] }],
                [
                    "Btn",
                    "b",
                    {
                        t: "+1",
                        s: ["a.setExpression(a + 1)", { a: 0 }],
                        xy: [100, 50],
                    },
                ],
            ],
        });
        const studied: Studio = { prefs: scene.prefs, scene };
        expect(lines(scene)[1]).toBe('b = Button("+1")');
        const line = parseLine('b = Button("50 % de plus")', isCommand);
        await redefine(
            studied,
            scene.getObj("b")!,
            resolve(scene, line, scene.getObj("b")!),
        );
        const c = studied.scene;
        expect(lines(c)[1]).toBe('b = Button("50 % de plus")');
        expect(entryOf(c.getObj("b")!, figureIndex(c))[1]).toEqual({
            t: "50 % de plus",
            s: ["a.setExpression(a + 1)", { a: 0 }],
            xy: [100, 50],
        });
        // A new one, its arrow at the window's centre.
        expect(entryOf(type(c, 'Button("Go")'), figureIndex(c))).toEqual([
            "Btn",
            { t: "Go", xy: [420, 300] },
        ]);
    });

    it("makes and redefines the programs of a point's gestures, shown with it", async () => {
        const { scene } = studio();
        ["A = (0, 0)", "n = 0"].forEach((line) => type(scene, line));
        const event = addEvent(scene, scene.getObj("A") as point_object, "up");
        expect(event.hidden).toBe(2);
        expect(programOwner(event)).toBe(scene.getObj("A"));
        expect(entryOf(event, figureIndex(scene))).toEqual([
            "Evt",
            { on: 0, e: "up", s: "" },
        ]);
        const studied: Studio = { prefs: scene.prefs, scene };
        await redefine(
            studied,
            event,
            resolve(
                scene,
                {
                    name: event.name,
                    definition: {
                        kind: "formula",
                        source: "n.setExpression(n + 1);",
                    },
                },
                event,
            ),
        );
        const c = studied.scene;
        expect(entryOf(c.getObj(event.name)!, figureIndex(c))).toEqual([
            "Evt",
            { on: 0, e: "up", s: ["n.setExpression(n + 1);", { n: 1 }] },
        ]);
        expect(ownPrograms(c, c.getObj("A")!).map(programHat)).toEqual([
            { key: event.name, kind: "up", object: "A" },
        ]);
        c.gesture(c.getObj("A")!, "up");
        c.flush();
        expect((c.getObj("n") as expression_object).value).toBe(1);
    });

    it("signs the formulas' functions, a real number reading expressions", () => {
        const { scene: c } = studio();
        ["A = (0, 0)", "a = 3", "s = Segment(A, A)", "w = Point(s, 0)"].forEach(
            (line) => type(c, line),
        );
        const [A, a, s] = ["A", "a", "s"].map((name) => c.getObj(name)!);
        expect(accepts(a, "real")).toBe(true);
        expect(accepts(a, "number")).toBe(false);
        expect(accepts(2, "number")).toBe(true);
        expect(findCommand("d")!.overloads[0].params).toEqual([
            "point",
            "point",
        ]);
        expect(findCommand("d")!.formula).toBe(true);
        // A command's name only: no formula's function in the text's head.
        expect(isCommand("d")).toBe(false);
        expect(isCommand("midpoint")).toBe(true);
        expect(findCommand("Sqrt")).toBeUndefined();
        expect([A, a, s].every(readable)).toBe(true);
        expect(readable(c.getObj("w")!)).toBe(true);
        expect(() => type(c, "P = Point(s, a)")).toThrow(
            expect.objectContaining({ key: "arguments" }),
        );
    });

    it("designates the objects under the pointer, points first", () => {
        const { scene: c } = studio();
        [
            "A = (0, 0)",
            "B = (4, 0)",
            "s = Segment(A, B)",
            "c = Circle(A, B)",
        ].forEach((line) => type(c, line));
        c.flush();
        // A at (400, 300), B at (560, 300).
        expect(pick(c, [403, 301]).map(({ object }) => object.name)).toEqual([
            "A",
            "s",
        ]);
        expect(pick(c, [480, 305]).map(({ object }) => object.name)).toEqual([
            "s",
        ]);
        const [hit] = pick(c, [400, 142]);
        expect(hit.object.name).toBe("c");
        const point = addPointOn(c, "P", hit.object, hit.at);
        expectClose(point.coords, [0, 4, 0]);
        expect(pick(c, [400, 200])).toEqual([]);
    });

    it("puts a point on a list's point rather than on the curve under it", () => {
        const c = createConstruction([800, 600]);
        readDgo(c, {
            dgo: 1,
            v: { o: [400, 300], u: 40, w: 800, h: 600 },
            o: [],
        });
        c.degrees = false;
        ["f(x) = sin(x)", "L = Root(f)", "A = (-2, 3)"].forEach((line) =>
            type(c, line),
        );
        c.flush();
        const names = (screen: [number, number]) =>
            supportsOf(pick(c, screen)).map(({ object }) => object.name);
        // Nearer to the curve.
        expect(names([400 + 40 * Math.PI + 4, 304])).toEqual(["L"]);
        expect(names([400 + 20 * Math.PI, 260])).toEqual(["f"]);
        const [{ object, at }] = supportsOf(pick(c, [400 + 40 * Math.PI, 300]));
        const P = addPointOn(c, "P", object, at);
        expect(P.coords[0]).toBeCloseTo(Math.PI, 9);
        type(c, "s = Segment(A, P)");
        c.flush();
        expect(lines(c).at(-2)).toMatch(/^P = Point\(L, \d+\)$/);
        // Moved to the zero before.
        P.alpha = P.alphaFor([0.2, 0, 0])!;
        c.invalidateGeometry(P);
        c.flush();
        expect(P.coords[0]).toBeCloseTo(0, 9);
        expect(c.getObj("s")!.defined).toBe(true);
    });

    it("lets the user choose between objects superposed, not points", () => {
        const { scene: c } = studio();
        [
            "A = (0, 0)",
            "B = (4, 0)",
            "a = Line(A, B)",
            "C = Point(a, -0.5)",
            "D = Point(a, 0.5)",
            "b = Segment(C, D)",
            "c = Segment(A, B)",
        ].forEach((line) => type(c, line));
        c.flush();
        // Between A and D.
        const names = (screen: [number, number]) =>
            meant(pick(c, screen))
                .map(({ object }) => object.name)
                .sort();
        expect(names([440, 300])).toEqual(["a", "b", "c"]);
        expect(names([520, 300])).toEqual(["a", "c"]);
        expect(names([401, 300])).toEqual(["A"]);
    });

    // Yves Martin's proposal: no following of their previous places.
    it("numbers the other two crossings of conics by two of them", async () => {
        const { scene: c } = studio();
        const text = [
            "O = (0, 0)",
            "P = (5, 0)",
            "c = Circle(O, P)",
            "I = (3, 4)",
            "J = (-3, 4)",
            "A = (0, -3)",
            "B = (6, -1)",
            "D = (-5, -2)",
            "k = Conic(I, J, A, B, D)",
            "K = OtherIntersection(k, c, 1, I, J)",
            "L = OtherIntersection(k, c, 2, I, J)",
        ];
        text.forEach((line) => type(c, line));
        c.flush();
        expect(lines(c)).toEqual(text);
        const copy = createConstruction([800, 600]);
        readDgo(copy, await describeDgo(c));
        expect(lines(copy)).toEqual(text);
        const [k, circle, I, J, A, K, L] = [
            "k",
            "c",
            "I",
            "J",
            "A",
            "K",
            "L",
        ].map((name) => c.getObj(name)! as point_object);
        expect(pointsOnBoth(c, k, circle)).toEqual([I, J, K, L]);
        expect(besidesOrder(c, k, circle, I, J, L.coords)).toBe(2);
        // I on the left of K to L.
        const [u, v] = [vSub(L.coords, K.coords), vSub(I.coords, K.coords)];
        expect(u[0] * v[1] - u[1] * v[0]).toBeGreaterThan(0);
        // A turned twice around: each time, everywhere, the same points.
        const places: Vec3[][] = [];
        for (let step = 0; step <= 128; step++) {
            const angle = (2 * Math.PI * (step % 64)) / 64;
            A.coords = [1.5 * Math.sin(angle), -1.5 - 1.5 * Math.cos(angle), 0];
            c.invalidateGeometry(A);
            c.flush();
            expect(K.defined && L.defined).toBe(true);
            places.push([K.coords, L.coords]);
        }
        places
            .slice(64)
            .forEach((place, step) => expect(place).toEqual(places[step]));
        expect(() => type(c, "OtherIntersection(k, c, 3, I, J)")).toThrow(
            expect.objectContaining({ key: "surface_branch" }),
        );
        expect(() => type(c, "OtherIntersection(c, c, 1, I, J)")).toThrow();
    });

    it("finds the intersection a click near two objects makes", () => {
        const { scene: c } = studio();
        [
            "A = (0, 0)",
            "B = (4, 0)",
            "C = (2, -2)",
            "D = (2, 2)",
            "a = Line(A, B)",
            "b = Line(C, D)",
            "c = Segment(A, B)",
            "d = Circle(A, B)",
        ].forEach((line) => type(c, line));
        c.flush();
        const crossed = (screen: [number, number]) => {
            const found = crossing(c, screen, pick(c, screen));
            return found && [found.a.name, found.b.name].sort();
        };
        // Near (2, 0), on a, b and c, a and c superposed.
        expect(crossed([484, 302])).toEqual(["a", "b"]);
        // Near (4, 0), on B.
        expect(crossed([559, 300])).toBeNull();
        // Near (-4, 0), on a and d.
        expect(crossed([243, 304])).toEqual(["a", "d"]);
        expect(crossed([300, 380])).toBeNull();
    });

    it("finds where a line meets a sphere, a click near it making the point", () => {
        const { scene: c } = studio(true);
        [
            "A = (0, 0, 0)",
            "C = (-3, 0, 1)",
            "D = (3, 0, 1)",
            "s = Sphere(A, 2)",
            "d = Line(C, D)",
        ].forEach((line) => type(c, line));
        c.flush();
        const top: Vec3 = [Math.sqrt(3), 0, 1];
        const screen = c.pt3D(top) as [number, number];
        const found = crossing(c, screen, pick(c, screen))!;
        expect([found.a.name, found.b.name].sort()).toEqual(["d", "s"]);
        const args = [found.a, found.b, found.order + 1];
        const point = add(c, {
            name: "E",
            overload: overloadFor(findCommand("Intersection")!, args, true)!,
            args,
        }) as point_object;
        c.flush();
        expectClose(point.coords, top);
        expect(lines(c).at(-1)).toMatch(
            /^E = Intersection\((d, s|s, d), [12]\)$/,
        );
    });

    it("erases as DGPad, its hidden objects shown pale", async () => {
        const { scene: c } = studio();
        ["A = (0, 0)", "B = (4, 0)", "C = (0, 4)"].forEach((line) =>
            type(c, line),
        );
        const [a, b, k] = ["A", "B", "C"].map((name) => c.getObj(name)!);
        b.hidden = 1;
        k.hidden = 2;
        [b, k].forEach((object) => object.updateView());
        c.flush();
        const ghosts = showGhosts(c);
        expect([...ghosts]).toEqual([b]);
        expect(b.hasView && b.dom.dom().classList.contains("dge-ghost")).toBe(
            true,
        );
        expect(pick(c, [560, 300]).map(({ object }) => object)).toEqual([b]);
        expect(pick(c, [400, 140])).toEqual([]);
        toggleGhost(ghosts, a);
        toggleGhost(ghosts, b);
        const { o, st } = await withHidden(ghosts, 1, () => describeDgo(c));
        expect(o.map((entry) => st?.[entry[3] as number]?.h ?? 0)).toEqual([
            1, 0, 2,
        ]);
        expect([a.hidden, b.hidden, a.hasView]).toEqual([0, 0, true]);
        hideGhosts(ghosts);
        expect([a.hidden, a.hasView, b.hidden]).toEqual([1, false, 0]);
    });

    it("shows the construction step by step, the figure saved whole", async () => {
        const { scene: c } = studio();
        [
            "A = (0, 0)",
            "B = (4, 0)",
            "C = (0, 4)",
            "s = Segment(A, B)",
            "M = Midpoint(A, B)",
        ].forEach((line) => type(c, line));
        const [a, b, k, s, m] = ["A", "B", "C", "s", "M"].map((name) =>
            c.getObj(name)!,
        );
        k.hidden = 1;
        k.updateView();
        let stepping = showStep(c, new Set(), 2);
        expect(stepping.at).toBe(2);
        expect([...stepping.later]).toEqual([s, m]);
        expect([a, b, k, s, m].map((object) => object.hidden)).toEqual([
            0, 0, 1, 1, 1,
        ]);
        // A hidden object goes with the step before it.
        expect([a, k, s].map((object) => stepOf(c, stepping, object))).toEqual([
            1, 2, 3,
        ]);
        const { o, st } = await withHidden(stepping.later, 0, () =>
            describeDgo(c),
        );
        expect(o.map((entry) => st?.[entry[3] as number]?.h ?? 0)).toEqual([
            0, 0, 1, 0, 0,
        ]);
        expect([s.hidden, m.hidden]).toEqual([1, 1]);
        stepping = showStep(c, stepping.later, 9);
        expect(stepping.at).toBe(4);
        expect([...stepping.later]).toEqual([]);
        expect([k.hidden, s.hidden, m.hidden, m.hasView]).toEqual([
            1,
            0,
            0,
            true,
        ]);
    });

    it("writes below a line the value a formula reads", () => {
        const { scene: c } = studio();
        [
            "A = (0, 0)",
            "B = (3, 4)",
            "C = (4, 0)",
            "s = Segment(A, B)",
            "M = Midpoint(A, B)",
            "a = Angle(C, A, B)",
            "k = 2",
        ].forEach((line) => type(c, line));
        const index = figureIndex(c);
        const objects = figureObjects(c);
        const value = (name: string) => {
            const object = c.getObj(name)!;
            return valueText(object, lineOf(object, index, objects), false);
        };
        expect(["A", "s", "M", "k"].map(value)).toEqual([
            "",
            "= 5",
            "= (1.5, 2)",
            "",
        ]);
        expect(value("a")).toMatch(/^= 0\.9273$|^= 53\.1301°$/);
    });

    it("sets magnets as DGPad, and drops those of removed targets", async () => {
        const { scene: c } = studio();
        [
            "A = (0, 0)",
            "B = (4, 0)",
            "C = (0, 4)",
            "a = Line(A, B)",
            "c = Circle(C, A)",
            "M = Midpoint(A, B)",
            "P = Point(c, 1)",
        ].forEach((line) => type(c, line));
        const [A, B, C, a, k, M, P] = ["A", "B", "C", "a", "c", "M", "P"].map(
            (name) => c.getObj(name)!,
        );
        expect([A, M, P].map(magnetizable)).toEqual([true, false, true]);
        expect(pinnable(P)).toBe(false);
        const point = B as point_object;
        expect([A, C, k].map((o) => attracts(point, o))).toEqual([
            true,
            true,
            true,
        ]);
        // These move with B.
        expect([point, a, M].map((o) => attracts(point, o))).toEqual([
            false,
            false,
            false,
        ]);
        expect(attracts(A as point_object, a)).toBe(false);
        setReach(point, k as never, 20);
        setReach(point, C as never, 50);
        setReach(point, k as never, 30);
        expect(
            point.magnets.map(({ target, radius }) => [target.name, radius]),
        ).toEqual([
            ["C", 50],
            ["c", 30],
        ]);
        c.flush();
        const zone = showZone(k as never, 30)!;
        expect(zone.dom().nextSibling).toBe(k.dom.dom());
        expect(
            (zone.dom() as SVGElement).style.getPropertyValue("--dge-reach"),
        ).toBe("60px");
        zone.remove();
        setReach(point, k as never, 0);
        expect(reachOf(point, k as never)).toBe(0);
        setReach(point, k as never, 30);
        c.removeObject(C);
        dropLostMagnets(c);
        expect(point.magnets.map(({ target }) => target)).toEqual([]);
        const { st } = await describeDgo(c);
        expect(st?.some((style) => style.mg)).toBe(false);
    });

    it("pins a free point to the window, as DGPad's pushpin", async () => {
        const { scene: c } = studio();
        ["A = (1, 2)", "B = (3, 0)", "M = Midpoint(A, B)"].forEach((line) =>
            type(c, line),
        );
        const [A, M] = ["A", "M"].map((name) => c.getObj(name)!);
        expect([A, M].map(pinnable)).toEqual([true, false]);
        const point = A as point_object;
        togglePin(point);
        c.GRID.ORG = [440, 260];
        c.GRID.UNIT = [80, 80, 80];
        c.invalidateProjection();
        c.flush();
        expectClose(point.coords, [0, 0.5, 0]);
        const figure = await describeDgo(c);
        expect(figure.st?.some((style) => style.fl === 1)).toBe(true);
        togglePin(point);
        c.GRID.ORG = [400, 300];
        c.invalidateProjection();
        c.flush();
        expectClose(point.coords, [0, 0.5, 0]);
        expect((await describeDgo(c)).st?.some((style) => style.fl)).toBe(
            false,
        );
    });

    it("pins a point of space to the window through pans, zooms and turns", async () => {
        const { scene: c } = studio(true);
        type(c, "A = (1, 2, 3)");
        c.flush();
        const point = c.getObj("A") as point_object;
        expect(pinnable(point)).toBe(true);
        const screen = c.pt3D(point.coords);
        togglePin(point);
        c.flush();
        expectClose(point.coords, [1, 2, 3]);
        const turn = (phi: number, theta: number, perspective = false) => {
            c.GRID.PHI += phi;
            c.GRID.THETA += theta;
            c.GRID.PERSPECTIVE = perspective;
            c.GRID.ORG = [c.GRID.ORG[0] + 30, c.GRID.ORG[1] - 20];
            c.GRID.UNIT = c.GRID.UNIT.map((u) => u * 1.3) as never;
            c.invalidateProjection();
            c.flush();
        };
        turn(0.4, -0.3);
        expectClose(c.pt3D(point.coords), screen);
        turn(-1, 0.5, true);
        expectClose(c.pt3D(point.coords), screen);
        const other = createConstruction([800, 600]);
        readDgo(other, await describeDgo(c));
        other.flush();
        const read = other.getObj("A") as point_object;
        expectClose(read.coords, point.coords);
        expectClose(other.pt3D(read.coords), screen);
        togglePin(point);
        const kept = point.coords;
        turn(0.3, 0.2);
        expectClose(point.coords, kept);
    });

    it("finds the objects that keep a figure off the plane z = 0", () => {
        const { scene: c } = studio();
        [
            "A = (1, 2)",
            "B = (3, 0, 0)",
            "M = Midpoint(A, B)",
            "d = Line(A, B)",
            "q = Perpendicular(M, d)",
            "a = [1, 2, 3]",
        ].forEach((line) => type(c, line));
        c.flush();
        expect(offPlane(c)).toBeUndefined();
        type(c, "P = Point([1, 2, 3])");
        c.flush();
        expect(offPlane(c)?.name).toBe("P");
        c.removeObject(c.getObj("P")!);
        type(c, "S = Sphere(A, B)");
        c.flush();
        expect(offPlane(c)?.name).toBe("S");
        c.removeObject(c.getObj("S")!);
        // A circle of axis d, in a vertical plane.
        type(c, "k = Circle(d, M)");
        c.flush();
        expect(offPlane(c)?.name).toBe("k");
        c.removeObject(c.getObj("k")!);
        type(c, "p = [[0, 0, 1], [1, 1, 1]]");
        type(c, "L = List(p)");
        c.flush();
        expect(offPlane(c)?.name).toBe("L");
    });

    it("offers the locus of a point moved by a point on an object, as DGPad", () => {
        const { scene: c } = studio();
        [
            "A = (0, 0)",
            "B = (4, 0)",
            "s = Segment(A, B)",
            "P = Point(s, 0.5)",
            "Q = Point(s, 0.2)",
            "M = Midpoint(A, P)",
            "N = Midpoint(P, Q)",
            "t = Segment(A, M)",
        ].forEach((line) => type(c, line));
        const objects = ["A", "P", "M", "N", "t"].map((name) =>
            c.getObj(name)!,
        );
        const locus = (object: (typeof objects)[number]) =>
            toolsFor(object, false).some(
                ({ overload }) => overload.tag === "Loc",
            );
        // A line moved by it has an envelope.
        expect(objects.map(locus)).toEqual([false, false, true, true, true]);
        // The last built moves it.
        expect([objects[2], objects[3]].map(driverOf)).toEqual([
            c.getObj("P"),
            c.getObj("Q"),
        ]);
    });

    it("traces the envelope of a line, tangent to its positions", async () => {
        const { scene: c } = studio();
        const text = [
            "O = (0, 0)",
            "F = (1, 0)",
            "G = (3, 0)",
            "k = Circle(O, G)",
            "M = Point(k, 0.25)",
            "d = PerpendicularBisector(F, M)",
            "e = Locus(d, M)",
            "s = Line(O, F)",
            "r = Reflect(s, e)",
            "N = Point(e, 10)",
            "I = Intersection(s, e, 1)",
        ];
        text.forEach((line) => type(c, line));
        c.flush();
        const d = c.getObj("d")!;
        const M = c.getObj("M") as point_object;
        expect(driverOf(d)).toBe(M);
        const before = [...M.coords];
        const e = c.getObj("e") as locus_object;
        // The ellipse of foci O and F that GeoGebra's Envelope finds.
        const ellipse = ([x, y]: readonly number[]): number =>
            8 * x * x - 8 * x + 9 * y * y - 16;
        const shown = (locus: locus_object) =>
            locus.points.filter((point) => point !== null);
        expect(e.defined).toBe(true);
        expect(shown(e).length).toBe(1000);
        shown(e).forEach((point) =>
            expect(Math.abs(ellipse(point))).toBeLessThan(1e-3),
        );
        expect(e.points[999]).toEqual(e.points[0]);
        expect(M.coords).toEqual(before);
        // It is a locus for what uses one.
        shown(c.getObj("r") as locus_object).forEach((point) =>
            expect(Math.abs(ellipse(point))).toBeLessThan(1e-3),
        );
        expect((c.getObj("N") as point_object).defined).toBe(true);
        const I = (c.getObj("I") as point_object).coords;
        expect(I[1]).toBeCloseTo(0, 3);
        expect(Math.abs(ellipse(I))).toBeLessThan(1e-2);
        // Saved and read, the same curve.
        expect(lines(c)).toEqual(text);
        const other = createConstruction([800, 600]);
        readDgo(other, await describeDgo(c));
        expect(lines(other)).toEqual(text);
        expect((other.getObj("e") as locus_object).points).toEqual(e.points);
    });

    it("tells that nothing moves what a locus would trace", () => {
        const { scene: c } = studio();
        [
            "O = (0, 0)",
            "A = (2, 0)",
            "c = Circle(O, A)",
            "M = Point(c, 1)",
            "I = Midpoint(M, A)",
            "d = Line(O, A)",
            "e = Slider(0, 2, 1)",
            "C = Circle(O, e)",
        ].forEach((line) => type(c, line));
        for (const [line, name] of [
            ["l = Locus(A, M)", "M"],
            ["l = Locus(d, M)", "M"],
            ["l = LocusEquation(O, M)", "M"],
            ["l = Envelope(d, M)", "M"],
            ["l = Locus(I, e)", "e"],
        ])
            expect(() => type(c, line)).toThrow(
                expect.objectContaining({ key: "locus_still", detail: name }),
            );
        type(c, "l = Locus(I, M)");
        // A polygon's sides and vertices follow it.
        type(c, "p = Polygon(O, A, M)");
        type(c, "J = Midpoint(Side(p, 2))");
        type(c, "h = Locus(J, M)");
        c.flush();
        const [l, h] = ["l", "h"].map((name) => c.getObj(name) as locus_object);
        expect(l.points.length).toBe(1000);
        // But the side of two points one on the other.
        const sides = h.points.filter((point) => point !== null);
        expect(sides.length).toBeGreaterThan(990);
        sides.forEach(([x, y]) => expect(Math.hypot(x - 1, y)).toBeCloseTo(1));
    });

    it("traces an envelope on any path, or none without one", () => {
        const { scene: c } = studio();
        const points = (name: string) =>
            (c.getObj(name) as locus_object).points.filter(
                (point) => point !== null,
            );
        [
            "F = (0, 2)",
            "A = (-2, 0)",
            "B = (2, 0)",
            "s = Segment(A, B)",
            "M = Point(s, 0.5)",
            "d = PerpendicularBisector(F, M)",
            "e = Locus(d, M)",
            "a = Line(A, B)",
            "N = Point(a, 0.5)",
            "g = PerpendicularBisector(F, N)",
            "h = Locus(g, N)",
            "f = Line(F, A)",
            "u = Parallel(M, f)",
            "v = Locus(u, M)",
            "w = Line(F, M)",
            "b = Locus(w, M)",
            "C = (-3, -3)",
            "D = (3, -3)",
            "E = (3, 3)",
            "H = (-3, 3)",
            "p = Polygon(C, D, E, H)",
            "Q = Point(p, 0.5, 0.5)",
            "I = (1, 1)",
            "z = PerpendicularBisector(I, Q)",
            "m = Locus(z, Q)",
        ].forEach((line) => type(c, line));
        c.flush();
        // On a segment, the arc of the parabola that it sweeps.
        const parabola = ([x, y]: readonly number[]) => y - (x * x + 4) / 4;
        expect(points("e").length).toBeGreaterThan(900);
        points("e").forEach((point) => {
            expect(Math.abs(parabola(point))).toBeLessThan(1e-3);
            expect(Math.abs(point[0])).toBeLessThanOrEqual(2);
        });
        // On a line, further, its positions further apart: within a pixel.
        expect(points("h").length).toBeGreaterThan(900);
        points("h").forEach((point) =>
            expect(Math.abs(parabola(point))).toBeLessThan(0.025),
        );
        expect(Math.max(...points("h").map(([x]) => x))).toBeGreaterThan(2);
        // Parallel lines have no envelope; lines through a point, this point.
        expect(c.getObj("v")!.defined).toBe(false);
        points("b").forEach((point) => {
            expect(point[0]).toBeCloseTo(0, 6);
            expect(point[1]).toBeCloseTo(2, 6);
        });
        // On a polygon, an arc by side, and closed.
        const m = c.getObj("m") as locus_object;
        expect(points("m").length).toBeGreaterThan(900);
        expect(m.points[m.points.length - 1]).toEqual(m.points[0]);
    });

    it("offers the ring's tools in a menu, by family, one item per command of a place, and others", () => {
        const items = TOOL_FAMILIES.map(({ items }) =>
            items.map((item) => [
                itemLabel(item),
                ...item.tools.map(({ overload }) => overload.tag),
            ]),
        );
        expect(items).toEqual([
            [
                ["Point", "On"],
                ["Point on object", "On"],
                ["Intersection", "Int"],
                ["Midpoint", "Mid", "Mid"],
                ["Center", "Ctr"],
                ["OtherIntersection", "Int"],
                ["Incenter", "TC"],
                ["Centroid", "TC"],
                ["Circumcenter", "TC"],
                ["Orthocenter", "TC"],
            ],
            [
                ["Segment", "Seg"],
                ["Line", "Line"],
                ["Ray", "Ray"],
                ["Vector", "Vec"],
                ["FixedAngle", "FA"],
            ],
            [
                ["Perpendicular", "Perp", ""],
                ["Parallel", "Par"],
                ["PerpendicularBisector", "Med", "Med"],
                ["AngleBisector", "Bis"],
                ["Tangent", "Tan"],
            ],
            [
                ["Circle (centre and point)", "Cir"],
                ["Circle (centre and radius)", "C1"],
                ["Circumcircle", "C3p", "C3s"],
                ["Compass", "C3"],
                ["Circle (centre, radius and direction)", "C1"],
                ["Circle (axis and point)", "CAx"],
                ["Arc", "Arc", "Arcs", "QArc"],
                ["Sector", "Sec", "Secs", "QSec"],
                ["CenterArc", "CArc", "CArcs"],
                ["CenterSector", "CSec", "CSecs"],
                ["Semicircle", "Semi"],
                ["Conic", "Quad"],
                ["Ellipse", "Ell"],
                ["Hyperbola", "Hyp"],
                ["Parabola", "Prb"],
            ],
            [
                ["Polygon", "Poly"],
                ["Angle", "Ang"],
                ["Locus", "Loc"],
                ["Curve", "PCur"],
                ["RegularPolygon", "RegP"],
            ],
            [
                ["Point reflection", "Sym"],
                ["Line reflection", "Refl"],
                ["Rotation", "Rot"],
                ["Rotation (axis)", "Rot"],
                ["Translation", "Tra"],
                ["Dilation", "Dil"],
                ["Inversion", "Inv"],
            ],
            [
                ["Plane", "Pl", "PlL"],
                ["ParallelPlane", "PlP"],
                ["OrthogonalPlane", "PlO"],
            ],
            [
                ["Sphere", "Sph"],
                ["Cylinder", "Cyl"],
                ["Cone", "Cone"],
                ["Tetrahedron", "Tetr"],
                ["Cube", "Cube"],
                ["Octahedron", "Octa"],
                ["Dodecahedron", "Dode"],
                ["Icosahedron", "Icos"],
                ["Prism", "Prsm"],
                ["Pyramid", "Pyr"],
                ["Intersection (3D)", "Int"],
                ["Section", ""],
                ["Part", "Part"],
                ["Net", "Net"],
            ],
            [
                ["Slider", "Ex"],
                ["Checkbox", "Ex"],
                ["Menu", "Ex"],
                ["InputField", "Ex"],
                ["Text", "Txt"],
                ["Image", "Img"],
            ],
            [
                ["Turtle", "ELst"],
                ["Button", "Btn"],
                ["When the object is dragged", "ELst"],
                ["When the object is pressed", "ELst"],
                ["When the object is released", "ELst"],
                ["When the object is clicked", "ELst"],
                ["When the value changes", "ELst"],
            ],
            [["New macro", "ELst"]],
        ]);
        const sphere = TOOL_FAMILIES[7].items[0].tools[0];
        expect([false, true].map((space) => usable(sphere, space))).toEqual([
            false,
            true,
        ]);
    });

    it("gives the objects selected to the menu's tools, in their order, where their types fit", () => {
        const { scene: c } = studio();
        [
            "A = (0, 0)",
            "B = (4, 0)",
            "C = (1, 3)",
            "D = (5, 2)",
            "d = Line(A, B)",
            "s = Segment(A, C)",
            "k = Circle(A, B)",
        ].forEach((line) => type(c, line));
        const [A, B, C, D, d, s, k] = ["A", "B", "C", "D", "d", "s", "k"].map(
            (name) => c.getObj(name)!,
        );
        const item = (label: string) =>
            TOOL_FAMILIES.flatMap(({ items }) => items).find(
                (item) => itemLabel(item) === label,
            )!.tools;
        const given = (label: string, objects: (typeof A)[]) =>
            item(label)
                .filter((tool) => usable(tool, false))
                .map((tool) => assign(tool, objects, 3.8));
        // Any order of types, points in their order.
        expect(given("Perpendicular", [d, C])).toEqual([[C, d]]);
        expect(given("Segment", [B, A])).toEqual([[B, A]]);
        expect(given("Segment", [A])).toEqual([[A, undefined]]);
        expect(given("Segment", [d])).toEqual([null]);
        expect(given("Midpoint", [s])).toEqual([null, [s]]);
        expect(given("Circle (centre and radius)", [A])).toEqual([[A, 3.8]]);
        expect(given("Rotation", [B, A])).toEqual([[B, A, 3.8]]);
        expect(given("Dilation", [B])).toEqual([[B, undefined, 3.8]]);
        // In space only: the axis, then the object.
        const [axis] = item("Rotation (axis)");
        expect([false, true].map((space) => usable(axis, space))).toEqual([
            false,
            true,
        ]);
        expect(assign(axis, [A, d], 3.8)).toEqual([d, A, 3.8]);
        expect(given("Tangent", [D, k])).toEqual([[D, k]]);
        expect(given("Tangent", [k, D])).toEqual([[D, k]]);
        expect(given("Polygon", [A, B, D, C])).toEqual([[A, B, D, C]]);
        expect(given("Point", [k])).toEqual([[k]]);
        expect(given("Intersection", [d, k])).toEqual([[d, k]]);
        expect(given("Intersection", [d, A])).toEqual([null]);
        expect(given("Locus", [A])).toEqual([null]);
        // A program answers a point that is dragged, any object pressed,
        // released or clicked, or an expression.
        type(c, "a = 3");
        type(c, "M = Midpoint(A, B)");
        const [a, M] = ["a", "M"].map((name) => c.getObj(name)!);
        expect(given("When the object is dragged", [A])).toEqual([[A]]);
        expect(given("When the object is pressed", [M])).toEqual([[M]]);
        expect(given("When the object is released", [A, B])).toEqual([null]);
        expect(given("When the object is released", [M])).toEqual([[M]]);
        expect(given("When the object is clicked", [M])).toEqual([[M]]);
        expect(given("When the object is dragged", [M])).toEqual([null]);
        expect(given("When the value changes", [a])).toEqual([[a]]);
        expect(given("When the value changes", [A])).toEqual([null]);
    });

    it("animates a point on an object as DGPad's spring", async () => {
        const { scene: c } = studio();
        [
            "A = (0, 0)",
            "B = (4, 0)",
            "C = (0, 4)",
            "s = Segment(A, B)",
            "c = Circle(C, A)",
            "M = Midpoint(A, B)",
            "P = Point(s, 0.5)",
            "Q = Point(c, 1)",
        ].forEach((line) => type(c, line));
        c.flush();
        const [A, s, M, P, Q] = ["A", "s", "M", "P", "Q"].map((name) =>
            c.getObj(name)!,
        );
        expect([A, s, M, P, Q].map(springy)).toEqual([
            false,
            false,
            false,
            true,
            true,
        ]);
        const point = P as point_on_object;
        const spring = springOf(point);
        expectClose(spring.forward.map(Math.abs), [1, 0]);
        // Let go like an elastic, the point goes the other way.
        [1, -1].forEach((side) => {
            const { animation, label } = pull(spring, [side * 160, 0]);
            expect(animation).toEqual({
                speed: 50,
                direction: -side * Math.sign(spring.forward[0]),
                ar: false,
            });
            expect(label).toBe("50 px/s");
            setAnimation(point, animation);
            const x = point.sx;
            point.animate(0.1);
            c.flush();
            expect(Math.sign(point.sx - x)).toBe(-side);
        });
        expect(pull(spring, [0, 160])).toEqual({
            animation: { speed: 50, direction: 1, ar: true },
            label: "50 px/s ⇄",
        });
        expect(pull(spring, [10, 0]).animation.speed).toBe(0);
        // Its handle shows its animation, but the direction a back and
        // forth starts in.
        [
            [150, 20],
            [-60, 5],
            [3, -200],
            [400, 0],
        ].forEach((vector) => {
            const { animation } = pull(spring, vector as [number, number]);
            const shown = pull(spring, handleOf(spring, animation)).animation;
            if (animation.ar) shown.direction = animation.direction;
            expect(shown).toEqual(animation);
        });
        const turning = springOf(Q as point_on_object);
        const radius = vSub(
            (Q as point_object).SCREEN,
            (c.getObj("C") as point_object).SCREEN,
        );
        expect(vDot(turning.forward, radius)).toBeCloseTo(0, 1);
        const { animation, label } = pull(
            turning,
            vScale(turning.forward, 130),
        );
        expect(label).toBe("30 °/s");
        expect(animation.speed).toBeCloseTo(Math.PI / 6);
        setAnimation(point, { speed: 0, direction: 1, ar: false });
        expect(
            (await describeDgo(c)).st?.find((style) => style.an)?.an,
        ).toEqual([0, 1, 0]);
    });

    it("animates a slider as DGPad's spring, from its knob", () => {
        const { scene: c } = studio();
        ["b = Slider(0, 10, 2)", "d = 2 * b"].forEach((line) => type(c, line));
        c.flush();
        const [b, d] = ["b", "d"].map(
            (name) => c.getObj(name) as expression_object,
        );
        expect([b, d].map(springy)).toEqual([true, false]);
        const spring = springOf(b);
        expect(spring.forward).toEqual([1, 0]);
        expect(spring.normal.map(Math.abs)).toEqual([0, 1]);
        // Pulled to the left, it goes up.
        const { animation, label } = pull(spring, [-200, 0]);
        expect(animation).toEqual({ speed: 5, direction: 1, ar: false });
        expect(label).toBe("5 %");
        expect(pull(spring, [0, 200])).toEqual({
            animation: { speed: 5, direction: 1, ar: true },
            label: "5 % ⇄",
        });
        // The spring tied to the knob, the ghost along the track.
        const [x] = anchorOf(b);
        const ghost = { at: ghostAt(b), animation };
        const [gx] = moveGhost(b, ghost, 1);
        expect(ghost.at).toBeCloseTo(3);
        expect(b.value).toBe(2);
        expect(gx - x).toBeCloseTo(b.cursorLength / 10);
        setAnimation(b, animation);
        b.animate(1);
        c.flush();
        expect(d.value).toBeCloseTo(6);
    });

    it("animates a number as DGPad's spring, as time going by", () => {
        const { scene: c } = studio();
        ["t = 0", "u = 2 * t"].forEach((line) => type(c, line));
        c.flush();
        const [t, u] = ["t", "u"].map(
            (name) => c.getObj(name) as expression_object,
        );
        expect([t, u].map(springy)).toEqual([true, false]);
        const spring = springOf(t);
        // Pulled to the left, it grows, never back and forth.
        expect(pull(spring, [-200, 0])).toEqual({
            animation: { speed: 5, direction: 1, ar: false },
            label: "5/s",
        });
        const { animation } = pull(spring, [0, 200]);
        expect(animation.ar).toBe(false);
        // The ghost, above the number, shows its value ahead.
        const node = ghostDrawing(t);
        const ghost = { at: ghostAt(t), animation, node };
        expect(moveGhost(t, ghost, 2)).toEqual([0, -1.5 * t.fontSize]);
        expect(ghost.at).toBeCloseTo(10);
        expect(node.dom().textContent).toContain("10");
        expect(t.value).toBe(0);
        setAnimation(t, animation);
        t.animate(3);
        c.flush();
        expect(u.value).toBeCloseTo(30);
    });

    it("animates a point on a conic, which DGPad doesn't", () => {
        const { scene: c } = studio();
        const r = Math.SQRT2;
        [
            "A = (4, 0)",
            "B = (-4, 0)",
            "C = (0, 2)",
            "D = (0, -2)",
            `E = (${2 * r}, ${r})`,
            "e = Conic(A, B, C, D, E)",
            "F = (1, 0)",
            "G = (-1, 0)",
            `H = (${r}, 1)`,
            `I = (${r}, -1)`,
            `J = (${-r}, 1)`,
            "h = Conic(F, G, H, I, J)",
        ].forEach((line) => type(c, line));
        c.flush();
        const P = addPointOn(c, "P", c.getObj("e")!, [4, 0, 0]);
        const Q = addPointOn(c, "Q", c.getObj("h")!, [1, 0, 0]);
        c.flush();
        expect([P, Q].map(springy)).toEqual([true, true]);
        // Round the ellipse, a turn of about 795 px.
        setAnimation(P, { speed: 100, direction: 1, ar: false });
        let turned = 0;
        let last = Math.atan2(P.coords[1] / 2, P.coords[0] / 4);
        for (let step = 0; step < 20; step++) {
            P.animate(0.5);
            c.flush();
            const [x, y] = P.coords;
            expect((x * x) / 16 + (y * y) / 4).toBeCloseTo(1, 6);
            const angle = Math.atan2(y / 2, x / 4);
            turned += ((angle - last + 3 * Math.PI) % (2 * Math.PI)) - Math.PI;
            last = angle;
        }
        expect(Math.abs(turned) / (2 * Math.PI)).toBeCloseTo(1000 / 795, 1);
        // Back and forth on its branch of the hyperbola, in the window.
        setAnimation(Q, { speed: 1500, direction: 1, ar: false });
        const sides = new Set<number>();
        for (let step = 0; step < 60; step++) {
            Q.animate(0.1);
            c.flush();
            const [x, y] = Q.coords;
            expect(x * x - y * y).toBeCloseTo(1, 6);
            expect(x).toBeGreaterThan(0);
            expect(Q.sy).toBeGreaterThan(-5);
            expect(Q.sy).toBeLessThan(c.height + 5);
            sides.add(Q.animation!.direction);
        }
        expect(sides.size).toBe(2);
    });

    it("drags the name of a point around it, as in GeoGebra", async () => {
        const { scene: c } = studio();
        readDgo(c, {
            dgo: 1,
            v: { o: [400, 300], u: 40, w: 800, h: 600 },
            o: [["Pt", "A", [0, 0], 0]],
            st: [{ sn: 1, s: 4 }],
        });
        c.flush();
        const A = c.getObj("A") as point_object;
        const box = () => A.nameText!.dom().getBoundingClientRect();
        const { left, top, width, height } = box();
        expect(labelAt(c, [left + width / 2, top + height / 2])).toBe(A);
        expect(labelAt(c, [left - 20, top - 20])).toBe(null);
        // Its center follows the pointer, the name never covering the point.
        placeLabel(A, [370, 260]);
        const [x, y] = labelCenter(A);
        expect([x, y].map(Math.round)).toEqual([370, 260]);
        expect(A.namePosition).toBeCloseTo((Math.PI * 3) / 4, 0);
        placeLabel(A, [401, 301]);
        expect(A.nameDistance).toBe(0);
        placeLabel(A, [400, 0]);
        expect(A.nameDistance).toBe(80);
        expect(A.namePosition).toBeCloseTo(Math.PI / 2);
        placeLabel(A, [440, 280]);
        const { scene: copy } = studio();
        readDgo(copy, await describeDgo(c));
        const B = copy.getObj("A") as point_object;
        expect(B.nameDistance).toBe(A.nameDistance);
        expect(B.namePosition).toBe(A.namePosition);
    });

    it("drags the name of a segment, which then keeps its place beside it", async () => {
        const { scene: c } = studio();
        readDgo(c, {
            dgo: 1,
            v: { o: [400, 300], u: 40, w: 800, h: 600 },
            o: [
                ["Pt", "A", [0, 0]],
                ["Pt", "B", [4, 0]],
                ["Seg", "s", [0, 1], 0],
            ],
            st: [{ sn: 1 }],
        });
        c.flush();
        const s = c.getObj("s")!;
        const B = c.getObj("B") as point_object;
        const box = () => s.nameLabel!.dom().getBoundingClientRect();
        const before = box();
        expect(
            labelAt(c, [
                before.left + before.width / 2,
                before.top + before.height / 2,
            ]),
        ).toBe(s);
        // A quarter of the way from A, 20 pixels above.
        placeLabel(s, [440, 280]);
        c.flush();
        expect(s.nameOffset).toEqual([0.25, -20]);
        expect(s.nameSpot()).toEqual([440, 280]);
        // B turned a quarter turn about A: the name follows, still a quarter
        // of the way and 20 pixels on the same side.
        B.coords = [0, 4, 0];
        c.invalidateGeometry(B);
        c.flush();
        const [x, y] = s.nameSpot()!;
        expect(x).toBeCloseTo(380);
        expect(y).toBeCloseTo(260);
        const figure = await describeDgo(c);
        expect(figure.st).toContainEqual({ sn: 1, no: [0.25, -20] });
        const { scene: copy } = studio();
        readDgo(copy, figure);
        expect(copy.getObj("s")!.nameOffset).toEqual([0.25, -20]);
    });

    it("picks an angle by its mark, whose radius is then dragged", () => {
        const { scene: c } = studio();
        readDgo(c, {
            dgo: 1,
            v: { o: [400, 300], u: 40, w: 800, h: 600 },
            o: [
                ["Pt", "A", [1, 0]],
                ["Pt", "O", [0, 0]],
                ["Pt", "B", [1, 1]],
                ["Pt", "C", [0, 1]],
                ["Ang", "a", [0, 1, 2]],
                ["Ang", "r", [0, 1, 3]],
                ["FA", "f", [0, 1, 45, 1]],
            ],
        });
        c.flush();
        const a = c.getObj("a") as angle_object;
        const r = c.getObj("r") as angle_object;
        r.hidden = 1;
        const at = (t: number, d: number): [number, number] => [
            400 + d * Math.cos(t),
            300 - d * Math.sin(t),
        ];
        // On its arc, beyond it, or past its sides.
        expect(arcDistance(c, a, at(Math.PI / 8, 30))).toBeCloseTo(0);
        expect(arcDistance(c, a, at(Math.PI / 8, 40))).toBeCloseTo(10);
        expect(arcDistance(c, a, [430, 310])).toBeCloseTo(10);
        // DGPad's square of a right angle.
        expect(arcDistance(c, r, [430, 270])).toBeCloseTo(0);
        expect(arcDistance(c, r, [415, 285])).toBeCloseTo(15);
        const f = c.getObj("f") as fixed_angle_object;
        expect(arcDistance(c, f, at(Math.PI / 8, 30))).toBeCloseTo(0);
        expect(arcDistance(c, f, [430, 310])).toBeCloseTo(10);
        f.hidden = 1;
        r.rightAngleMark = "none";
        expect(arcDistance(c, r, at(Math.PI / 4, 30))).toBeCloseTo(0);
        const hits = pick(c, at(Math.PI / 8, 35));
        expect(hits[0].object).toBe(a);
        expect(arcAt(c, at(Math.PI / 8, 35), hits)).toBe(a);
        // A point rather than a mark.
        const vertex = pick(c, [430, 302]);
        expect(vertex[0].object).toBe(c.getObj("A"));
        expect(arcAt(c, [430, 302], vertex)).toBe(null);
    });
});

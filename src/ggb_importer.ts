import type { construction } from "./construction";
import { executeDgpCommands } from "./import/dgp_commands";
import {
    translateGgb,
    type GgbImage,
    type GgbView3D,
} from "./import/ggb_translate";
import { readZipBlob, readZipEntry } from "./import/ggb_zip";
import { expression_object } from "./objects/expression_object";
import type { formula_point_object } from "./objects/formula_point_object";
import {
    conic_point_object,
    type ConicPoint,
} from "./objects/conic_point_object";
import { cylinder_intersection_object } from "./objects/cylinder_intersection_object";
import { intersection_object } from "./objects/intersection_object";
import { image_object } from "./objects/image_object";
import { locus_object } from "./objects/locus_object";
import { point_object } from "./objects/point_object";
import { point_on_object } from "./objects/point_on_object";
import {
    embed,
    UNEMBEDDED,
    type construction_object,
    type DgoContext,
    type DgoRef,
} from "./objects/construction_object";
import { projectPoint } from "./projection";
import { vAdd, vNorm, vScale, vSub, type Vec3 } from "./vec";
import { bandBackground } from "./background";

// Returns what the figure uses that couldn't be imported.
export function importGgb(
    c: construction,
    xml: string,
    images?: Map<string, GgbImage>,
    macros?: string,
): string[] {
    const {
        calls,
        targets,
        handles,
        follows,
        nameShifts,
        menus,
        animations,
        rates,
        startAnimation,
        unsupported,
        nested,
        is3D,
        view3D,
        cas,
    } = translateGgb(xml, images, macros);
    // First, since sliders are placed with the camera's unit.
    if (view3D) applyView3D(c, view3D);
    c.segmentsOverPolygons = true;
    const executed = executeDgpCommands(c, calls, is3D);
    // The plane view as wide as GeoGebra's graphics view, whose widgets
    // are placed in pixels, but at most half the window.
    if (view3D?.planeWidth) {
        const [width] = c.windowSize;
        const plane = Math.min(view3D.planeWidth, width / 2);
        c.views[0].share = width - plane;
        c.views[1].share = plane;
        c.arrangeViews();
        c.measureViews();
    }
    if (view3D?.planeFirst) c.moveView(1, 0);
    // Its CAS view, as wide as GeoGebra's, but at most half the window.
    if (cas) {
        const [width] = c.windowSize;
        const share = Math.min(cas.width, width / 2);
        const total = c.views.reduce((sum, view) => sum + view.share, 0);
        c.views.forEach((view) => (view.share *= (width - share) / total));
        const index = c.addView(share);
        c.views[index].cas = { lines: cas.lines, requests: [] };
        c.arrangeViews();
        c.measureViews();
        if (cas.first) c.moveView(index, 0);
    }
    const variables = executed.variables;
    // Built without its choices: rebuilt with them.
    menus.forEach((choices, variable) => {
        const expression = variables.get(variable) as expression_object;
        expression.menu = choices;
        if (!expression.isHidden) expression.createSVG();
    });
    handles.forEach((numbers, variable) =>
        (variables.get(variable) as formula_point_object).setHandles(
            numbers.map(
                (number) =>
                    number && (variables.get(number) as expression_object),
            ) as [expression_object | null, expression_object | null],
        ),
    );
    follows.forEach((point, variable) =>
        (variables.get(variable) as formula_point_object).setFollows(
            variables.get(point) as point_object,
        ),
    );
    settleTargets(
        c,
        new Map(
            [...targets].map(([variable, coords]) => [
                variables.get(variable)!,
                coords,
            ]),
        ),
    );
    embedNested(
        c,
        [...nested].flatMap((variable) => {
            const object = variables.get(variable);
            return object && !animations.has(variable) ? [object] : [];
        }),
    );
    c.flush();
    // A point's name in pixels from it, another object's where GeoGebra
    // writes it, kept relative to it.
    nameShifts.forEach((shift, variable) => {
        const object = variables.get(variable);
        const at = object?.nameAt();
        if (
            object instanceof point_object ||
            object instanceof expression_object
        )
            object.nameOffset = [...shift];
        else if (at) object!.nameOffset = object!.anchorName(vAdd(at, shift));
    });
    rates.forEach(
        (rate, variable) =>
            (animations.get(variable)!.rate = variables.get(
                rate,
            ) as expression_object),
    );
    animations.forEach((animation, variable) =>
        c.animations.add(
            variables.get(variable) as point_on_object | expression_object,
            animation,
        ),
    );
    if (!startAnimation) c.animations.paused = true;
    // Also redraws each object whose show condition, defined after it,
    // wasn't evaluated yet when it was first drawn.
    c.invalidateProjection();
    return [...unsupported, ...executed.unsupported];
}

export async function importGgbFromUrl(
    c: construction,
    url: string,
): Promise<string[]> {
    const response = await fetch(url);
    if (!response.ok)
        throw new Error(`Unable to load GGB file: ${response.status}`);
    return importGgbFromBlob(c, await response.blob());
}

export async function importGgbFromBlob(
    c: construction,
    file: Blob,
): Promise<string[]> {
    const data = await file.arrayBuffer();
    const xml = await readZipEntry(data, "geogebra.xml");
    const images = new Map<string, GgbImage>();
    const files = new DOMParser()
        .parseFromString(xml, "application/xml")
        .querySelectorAll("element[type='image'] > file");
    for (const file of files) {
        const name = file.getAttribute("name") ?? "";
        const type = IMAGE_TYPES[name.split(".").pop()!.toLowerCase()];
        if (!type || images.has(name)) continue;
        // A missing or broken image is only left out, as unsupported.
        try {
            const blob = new Blob([await readZipBlob(data, name)], { type });
            const url = await new Promise<string>((resolve, reject) => {
                const reader = new FileReader();
                reader.onload = () => resolve(reader.result as string);
                reader.onerror = reject;
                reader.readAsDataURL(blob);
            });
            const image = new Image();
            image.src = url;
            await image.decode();
            images.set(name, {
                url,
                width: image.naturalWidth,
                height: image.naturalHeight,
            });
        } catch {}
    }
    // The user-defined tools, if the figure has any.
    const macros = await readZipEntry(data, "geogebra_macro.xml").catch(
        () => undefined,
    );
    return importGgb(c, xml, images, macros);
}

const IMAGE_TYPES: Record<string, string> = {
    png: "image/png",
    jpg: "image/jpeg",
    jpeg: "image/jpeg",
    gif: "image/gif",
    webp: "image/webp",
    svg: "image/svg+xml",
};

function applyView3D(c: construction, view: GgbView3D): void {
    const grid = c.GRID;
    grid.PHI = view.phi;
    grid.THETA = view.theta;
    grid.UNIT = [view.unit, view.unit, view.unit];
    grid.pivot = vScale(view.offset, -1);
    if (view.band)
        Object.assign(
            c.prefs.background,
            bandBackground(view.band.color, view.band.inset),
        );
    grid.ORG = projectPoint(view.offset, {
        origin: [c.width / 2 + view.shift[0], c.height / 2 + view.shift[1]],
        unit: grid.UNIT,
        cosPhi: Math.cos(view.phi),
        sinPhi: Math.sin(view.phi),
        cosTheta: Math.cos(view.theta),
        sinTheta: Math.sin(view.theta),
    });
}

// GeoGebra saves where each point on a path or intersection actually is,
// not a DGP-style parameter or branch index: one construction-order pass
// moves each onto its saved position, parents being already settled.
function settleTargets(
    c: construction,
    targets: Map<construction_object, Vec3>,
): void {
    if (targets.size === 0) return;
    // A conic×conic intersection follows its previous position (see
    // intersection_object.groupAssign), so seeding it with the saved one
    // selects the right root.
    targets.forEach((coords, object) => {
        if (object instanceof intersection_object) object.coords = coords;
    });
    c.OBJS.frame++;
    c.OBJS.V.forEach((object) => {
        object.computeGeometry();
        const coords = targets.get(object);
        if (!coords) return;
        if (
            object instanceof point_on_object &&
            object.support.familytype !== "locus"
        ) {
            const alpha = object.alphaFor(coords);
            if (alpha === null) return;
            object.alpha = alpha;
            object.computeGeometry();
        } else if (object instanceof conic_point_object) {
            // Its twin across the center: F1 and F2, V1 and V2, V3 and V4.
            const which = object.WHICH;
            const n = Number(which.slice(1));
            if (!n) return;
            const distance = vNorm(vSub(object.coords, coords));
            object.WHICH = `${which[0]}${n % 2 ? n + 1 : n - 1}` as ConicPoint;
            object.computeGeometry();
            if (vNorm(vSub(object.coords, coords)) >= distance) {
                object.WHICH = which;
                object.computeGeometry();
            }
        } else if (
            object instanceof intersection_object ||
            object instanceof cylinder_intersection_object
        ) {
            const order = object.order;
            const distance = object.defined
                ? vNorm(vSub(object.coords, coords))
                : Infinity;
            object.order = order === 0 ? 1 : 0;
            object.computeGeometry();
            if (
                !object.defined ||
                vNorm(vSub(object.coords, coords)) >= distance
            ) {
                object.order = order;
                object.computeGeometry();
            }
        }
    });
}

// The objects built from nested commands, each written in the line of the
// only object given it, as the editor writes a nested command (see
// embedded), or in the only formula of it that reads it (see unnested): not
// one that the editor writes otherwise than "name = …".
const TRANSFORMATIONS = ["Sym", "Refl", "Rot", "Dil", "Tra", "Inv"];
// Written otherwise than by a command, which a formula wouldn't read; a
// point given by a formula too, when written as its coordinates.
const UNCALLED = ["Fl", "Pts", "EqL", "EqC", "EqQ", "EqA", "PlE"];
// Whose formulas the editor reads otherwise.
const UNREAD = [
    "Txt",
    "Reg",
    "Surf",
    "PSurf",
    "PCur",
    "Seq",
    "ItL",
    "Pts",
    "Fl",
    "EqL",
    "EqC",
    "EqQ",
    "EqA",
    "PlE",
];

// A formula and what its names stand for: [text, {name: reference}].
const isFormula = (
    value: unknown,
): value is [string, Record<string, unknown>] =>
    Array.isArray(value) &&
    value.length === 2 &&
    typeof value[0] === "string" &&
    !!value[1] &&
    typeof value[1] === "object" &&
    !Array.isArray(value[1]);

// A point's formula, as written in a .dgo file.
function pointSource(point: construction_object): string {
    const [formula] = point.dgo({
        index: () => 0,
        image: (url) => url,
        screen: (position) => position,
    })[1] as [string | [string]];
    return (typeof formula === "string" ? formula : formula[0]).trimStart();
}

function embedNested(c: construction, objects: construction_object[]): void {
    const MARK = "\0";
    const context = (index: DgoContext["index"]): DgoContext => ({
        index,
        image: (url) => url,
        screen: (position) => position,
    });
    const order = new Map(c.OBJS.V.map((object, index) => [object, index]));
    [...objects]
        .sort((a, b) => order.get(a)! - order.get(b)!)
        .forEach((object) => {
            const [child, other] = object.children;
            const [tag] = object.dgo(context(() => 0));
            if (
                !child ||
                other ||
                child.condition === object ||
                // What a locus traces, as the editor, nor an image's corner,
                // which a .dgo file would read as its place in the window.
                child instanceof locus_object ||
                child instanceof image_object ||
                UNEMBEDDED.includes(tag) ||
                ["Cur", "Reg", "Surf"].includes(tag)
            )
                return;
            // Where it is written: in the arguments, or in formulas.
            let direct = false;
            let formulas = 0;
            let read = false;
            const visit = (value: unknown, listed: boolean): void => {
                if (value === MARK) {
                    if (listed) direct = true;
                    else read = true;
                } else if (isFormula(value))
                    Object.values(value[1]).forEach((ref) =>
                        ref === MARK ? formulas++ : visit(ref, true),
                    );
                else if (Array.isArray(value))
                    value.forEach((item) => visit(item, true));
                else if (value && typeof value === "object")
                    Object.values(value).forEach((item) => visit(item, false));
            };
            const [image, parameters] = child.dgo(
                context((parent) => (parent === object ? MARK : 0) as DgoRef),
            );
            visit(parameters, true);
            // A point given by a formula, only where the editor writes one:
            // not as what a transformation maps.
            if (
                read ||
                (formulas
                    ? direct ||
                      formulas > 1 ||
                      UNCALLED.includes(tag) ||
                      UNREAD.includes(image) ||
                      (tag === "Fp" && pointSource(object).startsWith("["))
                    : !direct) ||
                (tag === "Fp" && TRANSFORMATIONS.includes(image))
            )
                return;
            c.OBJS.remove(new Set([object]));
            object.removeSVG();
            child.parents = child.parents.filter((parent) => parent !== object);
            embed(object).children = [];
            child.addParents(object);
        });
}

import type { construction } from "../construction";
import type { construction_object } from "../objects/construction_object";
import { event_object } from "../objects/event_object";
import { expression_object } from "../objects/expression_object";
import { COMMANDS, type Command, type Overload } from "./catalog";
import { figureObjects } from "../dgo";
import { decodeObject, entryOf, figureIndex } from "./figure";
import type { MessageKey } from "./messages";
import { TOOL_FAMILIES, type Tool } from "./tools";

// The tools and the commands a teacher leaves to the student: see
// KIOSQUE.md.

// What isn't a tool: the input line, the expressions and computations, the
// library of macros.
export const SWITCHES = ["input", "calc", "library"] as const;
export type Switch = (typeof SWITCHES)[number];

export interface Kiosk {
    tools: Set<string>;
    // The figure's, by name.
    macros: Set<string>;
    switches: Set<Switch>;
}

// Those of the palette's buttons, in its order, the new program's last.
export const TOOL_IDS: string[] = [
    ...TOOL_FAMILIES.flatMap(({ items }) =>
        items.map(({ tools: [tool] }) => tool.id),
    ),
    "NewProgram",
];

const strings = (value: unknown): string[] =>
    Array.isArray(value)
        ? value.filter((item): item is string => typeof item === "string")
        : [];

// The file's, if it has one, without what this editor doesn't know.
export function readKiosk(file: unknown): Kiosk | null {
    const kiosk = (file as { ks?: unknown }).ks;
    if (typeof kiosk !== "object" || kiosk === null) return null;
    const { t, m, g } = kiosk as Record<string, unknown>;
    return {
        tools: new Set(strings(t).filter((id) => TOOL_IDS.includes(id))),
        macros: new Set(strings(m)),
        switches: new Set(
            strings(g).filter((id): id is Switch =>
                SWITCHES.includes(id as Switch),
            ),
        ),
    };
}

// Whether the file was saved with all the tools shown, its padlock open.
export const readOpened = (file: unknown): boolean =>
    (file as { ks?: { o?: unknown } }).ks?.o === 1;

// Its keys in the file, in the palette's order.
export const kioskEntry = (kiosk: Kiosk | null, opened = false) =>
    kiosk && {
        ks: {
            ...(opened && { o: 1 }),
            ...(kiosk.tools.size && {
                t: TOOL_IDS.filter((id) => kiosk.tools.has(id)),
            }),
            ...(kiosk.macros.size && { m: [...kiosk.macros] }),
            ...(kiosk.switches.size && {
                g: SWITCHES.filter((id) => kiosk.switches.has(id)),
            }),
        },
    };

const PALETTE: Tool[] = TOOL_FAMILIES.flatMap(({ items }) =>
    items.flatMap(({ tools }) => tools),
);

// The buttons that write each form of a command: its own, or, for a form
// none writes, those of its command; none for a command without a button,
// which the computations' switch leaves. The point put anywhere is also an
// intersection.
const WRITERS = new Map<Overload, string[]>();
for (const command of COMMANDS)
    for (const overload of command.overloads) {
        const writing = PALETTE.filter(
            ({ mode }) => !["event", "macro", "macros"].includes(mode),
        );
        const own = writing.filter((tool) => tool.overload === overload);
        const writers = (
            own[0] ? own : writing.filter((tool) => tool.command === command)
        ).map(({ id }) => id);
        if (["Point", "Intersection"].includes(command.name))
            writers.push("Point");
        WRITERS.set(overload, writers);
    }

const leaves = (kiosk: Kiosk, overload: Overload) => {
    const writers = WRITERS.get(overload)!;
    return writers[0]
        ? writers.some((id) => kiosk.tools.has(id))
        : kiosk.switches.has("calc");
};

// Whether one of its forms is left, to be completed.
export const leavesCommand = (kiosk: Kiosk, command: Command) =>
    COMMANDS.some(
        (other) =>
            other.name === command.name &&
            other.overloads.some((overload) => leaves(kiosk, overload)),
    );

// What leaves it: one of these buttons, its macro (or the library), the
// computations (null), or anything (an output).
function needs(
    object: construction_object,
    index: ReadonlyMap<construction_object, number>,
    objects: construction_object[],
): string[] | { macro: string } | null | undefined {
    const [tag, parameters] = entryOf(object, index);
    if (tag === "Out") return undefined;
    if (tag === "Mac")
        return { macro: object.C.macros[(parameters as number[])[0]].name };
    if (tag === "Pt") return ["Point"];
    if (tag === "VecF") return ["Vector"];
    if (tag === "PCur") return ["Curve"];
    if (object instanceof event_object)
        return PALETTE.filter(
            ({ gesture }) =>
                gesture === object.gesture && gesture !== undefined,
        ).map(({ id }) => id);
    if (object instanceof expression_object && object.program)
        return ["NewProgram"];
    const decoded = decodeObject(object, index, objects);
    const writers = decoded && WRITERS.get(decoded.overload)!;
    return writers?.[0] ? writers : null;
}

function leavesObject(
    kiosk: Kiosk,
    object: construction_object,
    index: ReadonlyMap<construction_object, number>,
    objects: construction_object[],
): boolean {
    const need = needs(object, index, objects);
    if (need === undefined) return true;
    if (need === null) return kiosk.switches.has("calc");
    if (Array.isArray(need)) return need.some((id) => kiosk.tools.has(id));
    return kiosk.switches.has("library") || kiosk.macros.has(need.macro);
}

const eachObject = (
    c: construction,
    each: (
        object: construction_object,
        index: ReadonlyMap<construction_object, number>,
        objects: construction_object[],
    ) => void,
): void => {
    const index = figureIndex(c);
    const objects = figureObjects(c);
    const visit = (object: construction_object) => {
        each(object, index, objects);
        object.embeds?.forEach(visit);
    };
    objects.forEach(visit);
};

// The objects it doesn't leave, those written in a definition too, by their
// name and their type: a change that adds one is refused, those the teacher
// made are kept.
export function refusedObjects(c: construction, kiosk: Kiosk): Set<string> {
    const refused = new Set<string>();
    eachObject(c, (object, index, objects) => {
        if (!leavesObject(kiosk, object, index, objects))
            refused.add(`${object.name} ${entryOf(object, index)[0]}`);
    });
    return refused;
}

// Those its construction asks for: the first button writing each object, its
// macros, the computations if one needs them.
export function figureKiosk(c: construction): Kiosk {
    const kiosk: Kiosk = {
        tools: new Set(),
        macros: new Set(),
        switches: new Set(),
    };
    eachObject(c, (object, index, objects) => {
        const need = needs(object, index, objects);
        if (need === null) kiosk.switches.add("calc");
        else if (Array.isArray(need)) {
            if (need[0]) kiosk.tools.add(need[0]);
        } else if (need) kiosk.macros.add(need.macro);
    });
    return kiosk;
}

// All, with the figure's macros.
export const wholeKiosk = (macros: string[]): Kiosk => ({
    tools: new Set(TOOL_IDS),
    macros: new Set(macros),
    switches: new Set(SWITCHES),
});

// Whether it leaves everything, which is no kiosk.
export const leavesAll = (kiosk: Kiosk, macros: string[]): boolean =>
    TOOL_IDS.every((id) => kiosk.tools.has(id)) &&
    macros.every((name) => kiosk.macros.has(name)) &&
    SWITCHES.every((id) => kiosk.switches.has(id));

const GRADE6 = [
    "Point",
    "PointOn",
    "Intersection",
    "Midpoint",
    "Segment",
    "Line",
    "Ray",
    "Perpendicular",
    "Parallel",
    "PerpendicularBisector",
    "Circle",
    "CircleRadius",
    "Compass",
    "Polygon",
    "Angle",
    "ReflectLine",
];
const PROGRAMS = TOOL_FAMILIES.find(
    ({ name }) => name === "family_programs",
)!.items.map(({ tools: [tool] }) => tool.id);

// The teacher's starting points, validated by the author.
export const PRESETS: [MessageKey, string[], Switch[]][] = [
    ["kiosk_grade6", GRADE6, []],
    [
        "kiosk_middle",
        [
            ...GRADE6,
            "AngleBisector",
            "FixedAngle",
            "Tangent",
            "Center",
            "Circumcircle",
            "Circumcenter",
            "Centroid",
            "Orthocenter",
            "Incenter",
            "Arc",
            "Semicircle",
            "RegularPolygon",
            "ReflectPoint",
            "Translation",
            "Rotation",
            "Dilation",
            "Sphere",
            "Cylinder",
            "Cone",
            "Cube",
            "Prism",
            "Pyramid",
            "Section",
            "Net",
        ],
        ["input"],
    ],
    [
        "kiosk_high",
        TOOL_IDS.filter(
            (id) => ![...PROGRAMS, "NewProgram", "NewMacro"].includes(id),
        ),
        ["input", "calc"],
    ],
];

// Those a host page imposes (`?tools=`): tool ids, switches, starting points
// by their name (grade6…), the figure's macros by theirs.
export function hostKiosk(list: string): Kiosk {
    const kiosk: Kiosk = {
        tools: new Set(),
        macros: new Set(),
        switches: new Set(),
    };
    for (const item of list.split(",")) {
        const preset = PRESETS.find(([key]) => key === `kiosk_${item}`);
        if (preset) {
            preset[1].forEach((id) => kiosk.tools.add(id));
            preset[2].forEach((id) => kiosk.switches.add(id));
        } else if (TOOL_IDS.includes(item)) kiosk.tools.add(item);
        else if (SWITCHES.includes(item as Switch))
            kiosk.switches.add(item as Switch);
        else kiosk.macros.add(item);
    }
    return kiosk;
}

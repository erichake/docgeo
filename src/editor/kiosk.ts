import type { construction } from "../construction";
import type { construction_object } from "../objects/construction_object";
import { event_object } from "../objects/event_object";
import { expression_object } from "../objects/expression_object";
import { COMMANDS, type Command, type Overload } from "./catalog";
import { figureObjects } from "../dgo";
import { decodeObject, entryOf, figureIndex } from "./figure";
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

// Its keys in the file, in the palette's order.
export const kioskEntry = (kiosk: Kiosk | null) =>
    kiosk && {
        ks: {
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

function leavesObject(
    kiosk: Kiosk,
    object: construction_object,
    index: ReadonlyMap<construction_object, number>,
    objects: construction_object[],
): boolean {
    const keeps = (id: string) => kiosk.tools.has(id);
    const [tag, parameters] = entryOf(object, index);
    if (tag === "Out") return true;
    if (tag === "Mac")
        return (
            kiosk.switches.has("library") ||
            kiosk.macros.has(object.C.macros[(parameters as number[])[0]].name)
        );
    if (tag === "Pt") return keeps("Point");
    if (tag === "VecF") return keeps("Vector");
    if (tag === "PCur") return keeps("Curve");
    if (object instanceof event_object)
        return PALETTE.some(
            ({ gesture, id }) =>
                gesture === object.gesture && gesture !== undefined && keeps(id),
        );
    if (object instanceof expression_object && object.program)
        return keeps("NewProgram");
    const decoded = decodeObject(object, index, objects);
    return decoded
        ? leaves(kiosk, decoded.overload)
        : kiosk.switches.has("calc");
}

// The objects it doesn't leave, those written in a definition too, by their
// name and their type: a change that adds one is refused, those the teacher
// made are kept.
export function refusedObjects(c: construction, kiosk: Kiosk): Set<string> {
    const index = figureIndex(c);
    const objects = figureObjects(c);
    const refused = new Set<string>();
    const visit = (object: construction_object) => {
        if (!leavesObject(kiosk, object, index, objects))
            refused.add(`${object.name} ${entryOf(object, index)[0]}`);
        object.embeds?.forEach(visit);
    };
    objects.forEach(visit);
    return refused;
}

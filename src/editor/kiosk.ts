import { TOOL_FAMILIES } from "./tools";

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

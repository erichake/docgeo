import { $, type DOMElement } from "../dom";
import { DIR } from "../i18n";
import type { Macro } from "../objects/macro_object";
import { myMacros, sectionHue, shownMacros, type Library } from "./library";
import {
    kioskEntry,
    leavesAll,
    PRESETS,
    SWITCHES,
    wholeKiosk,
    type Kiosk,
} from "./kiosk";
import { message, type MessageKey } from "./messages";
import { ACTION_ICONS } from "./icons";
import { FOLDER } from "./my_macros";
import {
    itemLabel,
    macroIcon,
    TOOL_FAMILIES,
    usable,
    type Family,
    type Item,
} from "./tools";
import "./palette.css";

// The tools at hand, by family, in the properties' place: see EDITOR.md,
// « Palette d'outils ».

export type Entry = Item | Macro;

const FOLDED = "docgeo-palette-folded";
const TAB = "docgeo-palette-tab";

const svg = (icon: string) =>
    `<svg viewBox="0 0 24 24" aria-hidden="true">${icon}</svg>`;

export function toolPalette(host: {
    vec3: () => boolean;
    macros: () => Macro[];
    // Out of a frame only, with its tab.
    supplied: (() => Library) | null;
    // Whether it takes the objects chosen.
    takes: (entry: Entry, library?: Library) => boolean;
    inHand: (entry: Entry) => boolean;
    choose: (entry: Entry) => void;
    // Hovered, or left.
    hover: (entry: Entry | null, library?: Library) => void;
    newProgram: DOMElement;
    close: () => void;
    // The tools left to the student (see KIOSQUE.md), applied.
    kiosk: () => Kiosk | null;
    // In a host page: the student's, without padlock nor setting, or the
    // teacher's, without padlock.
    side: "student" | "teacher" | null;
    // Those the file saves, which the teacher sets; null, all.
    saved: () => Kiosk | null;
    // Those its construction asks for.
    figureTools: () => Kiosk;
    // The tools being set, at each change; null, set no more.
    setting: (draft: Kiosk | null) => void;
    prepare: (kiosk: Kiosk | null) => void;
    // All the tools shown, or the student's again.
    lock: () => void;
}) {
    const panel = $.create("aside")
        .cls("dge-palette")
        .att("dir", DIR)
        .att("id", "dge-palette")
        .att("aria-label", message("palette"));
    const close = $.create("button")
        .cls("dge-action")
        .att("type", "button")
        .att("aria-label", message("close_palette"))
        .att("title", message("close_palette"))
        .append(svg('<path d="m6 6 12 12M6 18 18 6"/>'));
    close.on("click", host.close);
    // The tools being set for the student, while the palette is set.
    let draft: Kiosk | null = null;
    const names = () => host.macros().map(({ name }) => name);
    // From the Tools menu, the palette open.
    const prepare = () => {
        if (draft) return;
        const saved = host.saved() ?? wholeKiosk(names());
        draft = {
            tools: new Set(saved.tools),
            macros: new Set(saved.macros),
            switches: new Set(saved.switches),
        };
        panel.dom().scrollTop = 0;
        refresh();
    };
    // In a frame, without menu bar nor tabs, its button in the header.
    const mortarboard = $.create("button")
        .cls("dge-action")
        .att("type", "button")
        .att("aria-label", message("prepare_student"))
        .att("title", message("prepare_student"))
        .append(svg(ACTION_ICONS.prepare_student));
    mortarboard.on("click", prepare);
    const padlock = $.create("button").cls("dge-action").att("type", "button");
    padlock.on("click", host.lock);
    let locked: boolean | null = null;
    const leave = () => {
        draft = null;
        refresh();
    };
    const start = (label: string, kiosk: () => Kiosk) => {
        const button = $.create("button").att("type", "button").text(label);
        button.on("click", () => {
            draft = kiosk();
            refresh();
        });
        return button;
    };
    const switches = SWITCHES.map((key) => {
        const box = $.create("input")
            .att("type", "checkbox")
            .att("role", "switch");
        box.on("change", () => {
            if ((box.dom() as HTMLInputElement).checked)
                draft!.switches.add(key);
            else draft!.switches.delete(key);
            host.setting(draft);
        });
        return [
            key,
            box,
            $.create("label").add(
                box,
                $.create("span").text(message(`kiosk_${key}`)),
            ),
        ] as const;
    });
    const validate = $.create("button")
        .cls("dge-primary")
        .att("type", "button")
        .text(message("kiosk_done"));
    validate.on("click", () => {
        host.prepare(leavesAll(draft!, names()) ? null : draft);
        leave();
    });
    const dismiss = $.create("button")
        .att("type", "button")
        .text(message("dismiss"));
    dismiss.on("click", leave);
    const setup = $.create("div")
        .cls("dge-palette-setup")
        .add(
            $.create("p").text(message("kiosk_hint")),
            $.create("div")
                .cls("dge-palette-starts")
                .add(
                    $.create("div").add(
                        start(message("kiosk_all"), () => wholeKiosk(names())),
                        start(message("kiosk_none"), () => ({
                            tools: new Set(),
                            macros: new Set(),
                            switches: new Set(),
                        })),
                    ),
                    $.create("div").add(
                        ...PRESETS.map(([label, tools, on]) =>
                            start(message(label), () => ({
                                tools: new Set(tools),
                                macros: new Set(),
                                switches: new Set(on),
                            })),
                        ),
                    ),
                    $.create("div").add(
                        start(message("kiosk_figure"), () => {
                            const kiosk = host.figureTools();
                            for (const key of draft!.switches)
                                if (key !== "calc") kiosk.switches.add(key);
                            return kiosk;
                        }),
                    ),
                ),
            $.create("div")
                .cls("dge-palette-switches")
                .add(...switches.map(([, , label]) => label)),
            $.create("div").cls("dge-dialog-actions").add(dismiss, validate),
        );
    const zones = $.create("div");
    let macrosTab = false;
    if (host.supplied)
        try {
            macrosTab = localStorage.getItem(TAB) === "macros";
        } catch {
            // Refused: the tools, for this page.
        }
    const tabs = ([false, true] as const).map((macros) => {
        const tab = $.create("button")
            .att("type", "button")
            .att("role", "tab")
            .att("aria-selected", String(macros === macrosTab))
            .text(message(macros ? "menu_macros" : "menu_tools"));
        tab.on("click", () => {
            macrosTab = macros;
            tabs.forEach((other) =>
                other.att("aria-selected", String(other === tab)),
            );
            try {
                localStorage.setItem(TAB, macros ? "macros" : "tools");
            } catch {
                // Refused: kept for this page.
            }
            panel.dom().scrollTop = 0;
            refresh();
        });
        return tab;
    });
    const tablist = $.create("div")
        .cls("dge-palette-tabs")
        .att("role", "tablist")
        .add(...tabs);
    const heading = $.create("h2").text(message("palette"));
    const header = $.create("div")
        .cls("dge-panel-header")
        .add(
            host.supplied ? tablist : heading,
            padlock,
            ...(host.supplied ? [] : [mortarboard]),
            close,
        );
    panel.add(header, setup, zones);
    let folded: string[] = [];
    try {
        folded = JSON.parse(localStorage.getItem(FOLDED) ?? "[]");
    } catch {
        // Refused: unfolded, for this page.
    }
    const buttons = new Map<DOMElement, [Entry, Library?]>();
    // While set, where each button's tool is kept, and each family's box.
    type Kept = (kiosk: Kiosk) => [Set<string>, string];
    const toggles = new Map<DOMElement, Kept>();
    const families: [DOMElement, Kept[]][] = [];
    const kept = (kiosk: Kiosk, key: Kept) => {
        const [set, id] = key(kiosk);
        return set.has(id);
    };
    // What the zones show: the view and the figure's macros, or the libraries.
    let shown = "";

    function zone(
        key: string,
        name: string,
        { hue, tone }: Pick<Family, "hue" | "tone">,
        entries: [Entry, string, string][],
        library?: Library,
        first?: [DOMElement, Kept?],
    ): void {
        const open = !folded.includes(key);
        const title = $.create("button")
            .cls("dge-palette-title")
            .att("type", "button")
            .att("aria-expanded", String(open))
            .append(svg('<path d="m6 9 6 6 6-6"/>'))
            .add($.create("span").text(name));
        title.on("click", () => {
            const on = title.getAtt("aria-expanded") === "false";
            title.att("aria-expanded", String(on));
            folded = on
                ? folded.filter((other) => other !== key)
                : [...folded, key];
            try {
                localStorage.setItem(FOLDED, JSON.stringify(folded));
            } catch {
                // Refused: kept for this page.
            }
        });
        const grid = $.create("div")
            .cls("dge-palette-grid")
            .att("role", "group")
            .att("aria-label", name);
        const keys: Kept[] = [];
        if (first) {
            grid.add(first[0]);
            if (first[1]) keys.push(first[1]);
        }
        entries.forEach(([entry, icon, label]) => {
            const button = $.create("button")
                .att("type", "button")
                .att("title", label)
                .att("aria-label", label)
                .append(svg(icon));
            button.on("pointerenter", () => host.hover(entry, library), false);
            button.on("pointerleave", () => host.hover(null), false);
            const id: Kept = (kiosk) =>
                "tools" in entry
                    ? [kiosk.tools, entry.tools[0].id]
                    : [kiosk.macros, entry.name];
            button.on("click", () => {
                if (draft) toggle(id);
                else if (!button.dom().classList.contains("dge-off"))
                    host.choose(entry);
            });
            if (draft) {
                toggles.set(button, id);
                keys.push(id);
            }
            buttons.set(button, [entry, library]);
            grid.add(button);
        });
        const section = $.create("section")
            .cls("dge-palette-zone")
            .stl("--dge-hue", `${hue}`)
            .stl("--dge-tone", `${tone}`);
        // Kept or taken out together, the title still folding the zone.
        if (draft) {
            const box = $.create("input")
                .att("type", "checkbox")
                .att("aria-label", name);
            box.on("change", () => {
                const on = (box.dom() as HTMLInputElement).checked;
                for (const key of keys) {
                    const [set, id] = key(draft!);
                    if (on) set.add(id);
                    else set.delete(id);
                }
                refresh();
            });
            families.push([box, keys]);
            section.add(box);
        }
        zones.add(section.add(title, grid));
    }

    function toggle(key: Kept): void {
        const [set, id] = key(draft!);
        if (!set.delete(id)) set.add(id);
        refresh();
    }

    // Those the kiosk leaves, the families left empty taken out.
    function toolZones(
        vec3: boolean,
        macros: Macro[],
        kiosk: Kiosk | null,
    ): void {
        // All of them while set.
        if (draft) kiosk = null;
        const keeps = (id: string) => !kiosk || kiosk.tools.has(id);
        TOOL_FAMILIES.forEach((family) => {
            const entries: [Entry, string, string][] = [
                ...family.items.flatMap((item): [Entry, string, string][] => {
                    const tool = item.tools.find((tool) => usable(tool, vec3));
                    return tool && keeps(tool.id)
                        ? [[item, tool.icon, itemLabel(item)]]
                        : [];
                }),
                ...(family.name === "family_macros" ? macros : [])
                    .filter(({ name }) => !kiosk || kiosk.macros.has(name))
                    .map((macro): [Entry, string, string] => [
                        macro,
                        macroIcon(macro),
                        macro.name,
                    ]),
            ];
            const name: MessageKey =
                family.name === "family_macros" ? "figure_macros" : family.name;
            const first =
                family.name === "family_programs" && keeps("NewProgram")
                    ? draft
                        ? newProgram()
                        : ([host.newProgram] as [DOMElement])
                    : undefined;
            if (entries[0] || first)
                zone(
                    family.name,
                    message(name),
                    family,
                    entries,
                    undefined,
                    first,
                );
        });
    }

    // Its toggle, while set.
    function newProgram(): [DOMElement, Kept] {
        const label = message("new_program");
        const button = $.create("button")
            .att("type", "button")
            .att("title", label)
            .att("aria-label", label)
            .append(host.newProgram.inner());
        const id: Kept = (kiosk) => [kiosk.tools, "NewProgram"];
        button.on("click", () => toggle(id));
        toggles.set(button, id);
        return [button, id];
    }

    // One zone by folder, in the library's order.
    function libraryZones(
        library: Library,
        indices: number[],
        title: (folder: string[]) => string[],
        hue: (folder: string[]) => number,
    ): void {
        const folders = new Map<string, number[]>();
        for (const index of indices) {
            const name = library.folders[index].join(FOLDER);
            folders.set(name, [...(folders.get(name) ?? []), index]);
        }
        folders.forEach((inside) => {
            const folder = library.folders[inside[0]];
            const name = title(folder).join(FOLDER);
            zone(
                `macros${FOLDER}${name}`,
                name,
                { hue: hue(folder), tone: 1 },
                inside.map((index) => {
                    const macro = library.macros[index];
                    return [macro, macroIcon(macro), macro.name];
                }),
                library,
            );
        });
    }

    // Built again when what it shows changes, the states each time.
    function refresh(): void {
        host.setting(draft);
        const vec3 = host.vec3();
        const macros = host.macros();
        const kiosk = host.kiosk();
        // No library left to the student, nor while set.
        const tabbed =
            !!host.supplied &&
            !draft &&
            (!kiosk || kiosk.switches.has("library"));
        heading.text(message(draft ? "prepare_student" : "palette"));
        mortarboard.stl(
            "display",
            kiosk || draft || host.side === "student" ? "none" : "",
        );
        const padlocked = !!host.saved() && !draft && !host.side;
        padlock.stl("display", padlocked ? "" : "none");
        header.toggleClass("dge-crowded", padlocked && tabbed);
        if (locked !== !!kiosk) {
            locked = !!kiosk;
            const key = locked ? "kiosk_unlock" : "kiosk_lock";
            padlock
                .att("aria-label", message(key))
                .att("title", message(key))
                .inner(svg(ACTION_ICONS[key]));
        }
        setup.stl("display", draft ? "" : "none");
        if (host.supplied)
            (tabbed ? heading : tablist)
                .dom()
                .replaceWith((tabbed ? tablist : heading).dom());
        const mine = tabbed && macrosTab ? myMacros() : null;
        const supplied = mine && host.supplied!();
        const now = mine
            ? JSON.stringify([mine, supplied!.macros.length])
            : `${vec3}${!!draft}${JSON.stringify(kioskEntry(kiosk))}${macros.map(({ name, icon }) => `\n${name} ${icon}`)}`;
        if (now !== shown) {
            shown = now;
            buttons.clear();
            toggles.clear();
            families.length = 0;
            zones.inner("");
            if (mine) {
                libraryZones(
                    mine,
                    shownMacros(mine, supplied!),
                    (folder) => [message("my_macros"), ...folder],
                    () => TOOL_FAMILIES.at(-1)!.hue,
                );
                libraryZones(
                    supplied!,
                    supplied!.macros.map((_, index) => index),
                    (folder) => folder,
                    (folder) => sectionHue(supplied!, folder),
                );
            } else toolZones(vec3, macros, kiosk);
        }
        if (draft) {
            for (const [key, box] of switches)
                (box.dom() as HTMLInputElement).checked =
                    draft.switches.has(key);
            toggles.forEach((key, button) => {
                const on = kept(draft!, key);
                button
                    .toggleClass("dge-dropped", !on)
                    .att("aria-pressed", String(on));
            });
            for (const [box, keys] of families) {
                const count = keys.filter((key) => kept(draft!, key)).length;
                const input = box.dom() as HTMLInputElement;
                input.checked = count === keys.length;
                input.indeterminate = count > 0 && count < keys.length;
                box.dom().parentElement!.classList.toggle(
                    "dge-dropped",
                    !count,
                );
            }
            return;
        }
        buttons.forEach(([entry, library], button) => {
            const off = !host.takes(entry, library);
            const on = host.inHand(entry);
            button
                .toggleClass("dge-off", off)
                .toggleClass("dge-armed", on)
                .att("aria-disabled", String(off))
                .att("aria-pressed", String(on));
        });
    }

    // The setting dropped, with the figure it was for.
    const drop = () => host.setting((draft = null));
    return { panel, refresh, drop, prepare };
}

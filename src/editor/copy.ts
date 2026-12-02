import type { construction } from "../construction";
import { cas } from "../cas";
import {
    addDgoEntries,
    describeDgo,
    figureObjects,
    readMacros,
    type DgoFigure,
} from "../dgo";
import type { construction_object } from "../objects/construction_object";
import { expression_object } from "../objects/expression_object";
import { point_object } from "../objects/point_object";
import { point_on_object } from "../objects/point_on_object";

// What its entry names, written before it in the file.
const named = (object: construction_object): construction_object[] => [
    ...object.parents,
    ...(object instanceof expression_object && object.program
        ? object.program.targets.values()
        : []),
    ...(object.condition ? [object.condition] : []),
    ...(object.dynamicColor ? [object.dynamicColor] : []),
    ...((object instanceof point_on_object ||
        object instanceof expression_object) &&
    object.animation?.rate
        ? [object.animation.rate]
        : []),
    ...(object instanceof point_object
        ? object.magnets.map(({ target }) => target)
        : []),
];

// The objects given, or those drawn in the view, with all they are built
// from, as a figure of their own (see "Copier" in EDITOR.md).
export async function copiedFigure(
    c: construction,
    chosen: construction_object[] | null,
    view: number,
): Promise<DgoFigure> {
    const all = figureObjects(c);
    const found = new Set<construction_object>();
    const pending =
        chosen ??
        all.filter(
            (object) => object.view === view || object.alsoIn.includes(view),
        );
    while (pending.length) {
        const next = pending.pop()!;
        if (found.has(next)) continue;
        found.add(next);
        pending.push(...named(next));
    }
    const figure = await describeDgo(
        c,
        undefined,
        all.filter((object) => found.has(object)),
    );
    delete figure.wb;
    return figure;
}

// How the clipboard's text of copied objects begins.
export const COPIED = '{"dgo":';

// Each application of a macro its entries hold, by its parameters, whose
// first is the macro's index.
function applications(json: unknown, visit: (parameters: number[]) => void) {
    if (!json || typeof json !== "object") return;
    if (Array.isArray(json) && json[0] === "Mac") {
        const parameters = json.find(
            (item, index) => index && Array.isArray(item),
        ) as number[] | undefined;
        if (parameters && Number.isInteger(parameters[0])) visit(parameters);
    }
    Object.values(json).forEach((item) => applications(item, visit));
}

// The copied objects added to the figure, in the view, a name taken
// followed by the first number free (A1), the macros they apply joining
// the figure's unless it has one of that name. Returns them.
export function pasteFigure(
    c: construction,
    text: string,
    view: number,
): construction_object[] {
    const figure = JSON.parse(text) as DgoFigure;
    const { o: entries, st: styles = [], img: images = {}, mac = [] } = figure;
    const taken = new Set<string>();
    for (const entry of entries) {
        let name = entry[1] as string;
        const [, stem, primes] = /^(.*?)\d*('*)$/.exec(name)!;
        for (let k = 1; c.getObj(name) || taken.has(name); k++)
            name = `${stem}${k}${primes}`;
        taken.add(name);
        entry[1] = name;
    }
    styles.forEach((style) => {
        delete style.vw;
        delete style.vws;
    });
    const used = new Set<number>();
    const use = ([index]: number[]) => {
        if (used.has(index)) return;
        used.add(index);
        applications(mac[index], use);
    };
    applications(entries, use);
    const kept: typeof mac = [];
    const places = new Map<number, number>();
    [...used]
        .sort((a, b) => a - b)
        .forEach((index) => {
            const known = c.macros.findIndex(
                ({ name }) => name === mac[index].n,
            );
            places.set(
                index,
                known < 0 ? c.macros.length + kept.push(mac[index]) - 1 : known,
            );
        });
    const place = (parameters: number[]) => {
        parameters[0] = places.get(parameters[0])!;
    };
    applications(entries, place);
    applications(kept, place);
    c.macros = [...c.macros, ...readMacros(kept, styles, images)];
    if (figure.cas) cas.keep(figure.cas);
    const added: construction_object[] = [];
    c.beginBatch();
    c.inView(view, () =>
        addDgoEntries(c, entries, styles, images, [0, 0], added),
    );
    c.endBatch();
    return added;
}

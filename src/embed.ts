import { construction, type DgpadLike } from "./construction";
import { describeDgo, readDgo, writeDgo, type DgoFigure } from "./dgo";
import { $ } from "./dom";
import {
    builtView,
    figureState,
    type FigureState,
    figureTargets,
    figureValues,
    hideTarget,
    lockFigure,
    objectValue,
    placeOn,
    restyle,
    stateFigure,
} from "./figure_state";
import { frameRegion, hideFrame, showFrame } from "./frame";
import { restoreSheet, sheetArchive } from "./sheet";
import { importDgoBook, useWorkbook } from "./workbook";

// The embedded mode's postMessage protocol: see EMBED.md.
const PROTOCOL = 1;

export interface Embedder extends DgpadLike {
    scene: construction;
}

type Message = Record<string, unknown>;
type Answer = [unknown, Transferable[]?];
// Objects' new names, by their old ones.
type Names = Map<string, string>;

// `figure` whose objects are renamed: their references are indices.
const renamedFigure = (figure: DgoFigure, names: Names): DgoFigure => ({
    ...figure,
    o: figure.o.map(([tag, name, ...rest]) => [
        tag,
        names.get(name as string) ?? name,
        ...rest,
    ]),
});

export function embed(app: Embedder): void {
    // The figure loaded, which reset and setState start from, and its
    // modifiable objects' values.
    let base: { figure: DgoFigure; values: Map<string, string> } | null = null;
    // The view the figure was built with.
    let view = builtView(app.scene);
    // The state the last change event reported.
    let reported = "{}";
    // What lock leaves manipulable, null when nothing is locked.
    let unlocked: string[] | null = null;
    // What setHidden changed since the figure was loaded.
    const visibility = new Map<string, boolean>();
    // What rebase changed in the base figure since it was loaded.
    let rebased: FigureState = {};
    // The renames since the figure was loaded, in their order.
    const renames: Names[] = [];
    // What view shows of the coordinate systems.
    let shown = { axes: true, grid: true };
    // The figure loaded in a window of no size, an iframe in a hidden
    // element, which is placed once the window has one.
    let unplaced: { blob: Blob; format: string } | null = null;

    const post = (message: Message, transfer: Transferable[] = []): void =>
        window.parent.postMessage(
            { docgeo: PROTOCOL, ...message },
            "*",
            transfer,
        );
    const invalid = (): never => {
        throw new Error("Invalid request");
    };
    const renew = (): void => {
        app.scene.dispose();
        app.scene = construction.create(app);
    };
    // Once the figure is built.
    const settle = (): void => {
        if (unlocked) lockFigure(app.scene, unlocked);
        app.scene.views.forEach(({ grid }) => {
            if (!shown.axes) {
                if (grid.is2D) grid.showOx = grid.showOy = false;
                else grid.hidden = 1;
            }
            if (!shown.grid) grid.showGrid = grid.SHOWFLOOR = false;
            app.scene.invalidateRender(grid);
        });
        app.scene.flush();
        view = builtView(app.scene);
        reported = JSON.stringify(state());
        app.scene.reveal();
    };
    // `values`: the state whose coordinates place points on objects, and
    // whose changes restyle it. The cells as in the base figure too.
    const rebuild = (figure: DgoFigure, values: FigureState = {}): void => {
        renew();
        readDgo(app.scene, figure, true);
        const { workbook } = app.scene;
        if (workbook) void restoreSheet(app.scene, workbook);
        placeOn(app.scene, values);
        restyle(app.scene, values);
        settle();
    };
    const state = () => figureState(app.scene, base!.values, view);
    // Makes the current figure the base one, its view aside, its cells
    // included.
    const rebase = (): void => {
        const figure = stateFigure(app.scene, base!.figure, state());
        if (app.scene.workbook) figure.wb = sheetArchive(app.scene);
        base = {
            figure,
            values: figureValues(app.scene, view),
        };
        reported = "{}";
    };
    const renameBase = (names: Names): void => {
        base = {
            figure: renamedFigure(base!.figure, names),
            values: new Map(
                [...base!.values].map(([name, value]) => [
                    names.get(name) ?? name,
                    value,
                ]),
            ),
        };
    };
    // Makes the figure the base one.
    const open = async (blob: Blob, format: string): Promise<string[]> => {
        base = null;
        renew();
        unplaced =
            app.scene.width > 0 && app.scene.height > 0
                ? null
                : { blob, format };
        let unsupported: string[];
        useWorkbook(null);
        try {
            unsupported =
                format === "dgo"
                    ? (await importDgoBook(app.scene, blob, true), [])
                    : format === "ggb"
                      ? await (
                            await import("./ggb_importer")
                        ).importGgbFromBlob(app.scene, blob)
                      : (await import("./dgp_importer")).importDgp(
                            app.scene,
                            await blob.text(),
                        );
        } catch (error) {
            // Discards what the failed import may have already built.
            renew();
            unplaced = null;
            throw error;
        }
        app.scene.flush();
        base = {
            figure: await describeDgo(app.scene),
            values: figureValues(app.scene, builtView(app.scene)),
        };
        // An import becomes the figure reset and setState rebuild.
        if (format === "dgo") settle();
        else rebuild(base.figure);
        return unsupported;
    };

    const requests: Record<string, (message: Message) => Promise<Answer>> = {
        async load({ data, format }) {
            if (
                !(data instanceof ArrayBuffer) ||
                !["dgo", "dgp", "ggb"].includes(format as string)
            )
                invalid();
            unlocked = null;
            visibility.clear();
            rebased = {};
            renames.length = 0;
            shown = { axes: true, grid: true };
            const unsupported = await open(
                new Blob([data as ArrayBuffer]),
                format as string,
            );
            const grids = app.scene.views.map(({ grid }) => grid);
            return [
                {
                    unsupported,
                    axes: grids.some(
                        (grid) =>
                            grid.isVisible &&
                            (!grid.is2D || grid.showOx || grid.showOy),
                    ),
                    grid: grids.some((grid) =>
                        grid.is2D
                            ? grid.isVisible && grid.showGrid
                            : grid.SHOWFLOOR,
                    ),
                },
            ];
        },
        async save() {
            const data = await (
                await writeDgo(app.scene, frameRegion() ?? undefined)
            ).arrayBuffer();
            return [{ data }, [data]];
        },
        async targets() {
            return [figureTargets(app.scene)];
        },
        async names() {
            return [base!.figure.o.map((entry) => entry[1])];
        },
        async value({ name }) {
            if (typeof name !== "string") invalid();
            return [objectValue(app.scene, name as string)];
        },
        async getState() {
            return [state()];
        },
        async setState({ state: values }) {
            rebuild(
                stateFigure(app.scene, base!.figure, values),
                values as FigureState,
            );
            return [null];
        },
        async reset() {
            rebuild(base!.figure);
            return [null];
        },
        async rebase() {
            rebased = { ...rebased, ...state() };
            rebase();
            return [null];
        },
        // All at once: a name another object keeps, or that another rename
        // takes first, gets the first free "_1", "_2"… suffix.
        async rename({ names }) {
            if (!(
                typeof names === "object" &&
                names !== null &&
                !Array.isArray(names) &&
                Object.values(names).every(
                    (name) => typeof name === "string" && name.trim(),
                )
            ))
                invalid();
            const wanted = Object.entries(names as Record<string, string>);
            const taken = new Set(
                base!.figure.o.map((entry) => entry[1] as string),
            );
            wanted.forEach(([name]) => {
                if (!taken.has(name))
                    throw new Error(`No object named ${name}`);
            });
            wanted.forEach(([name]) => taken.delete(name));
            const applied: Names = new Map(
                wanted.map(([name, wish]) => {
                    const trimmed = wish.trim();
                    let free = trimmed;
                    for (let i = 1; taken.has(free); i++)
                        free = `${trimmed}_${i}`;
                    taken.add(free);
                    return [name, free];
                }),
            );
            const renamed = (name: string) => applied.get(name) ?? name;
            const rekeyed = (values: FigureState): FigureState =>
                Object.fromEntries(
                    Object.entries(values).map(([name, value]) => [
                        renamed(name),
                        value,
                    ]),
                );
            const current = state();
            const figure = renamedFigure(
                stateFigure(app.scene, base!.figure, current),
                applied,
            );
            renameBase(applied);
            renames.push(applied);
            rebased = rekeyed(rebased);
            const hidden = [...visibility];
            visibility.clear();
            hidden.forEach(([name, value]) =>
                visibility.set(renamed(name), value),
            );
            unlocked = unlocked?.map(renamed) ?? null;
            rebuild(figure, rekeyed(current));
            return [Object.fromEntries(applied)];
        },
        async lock({ except }) {
            if (!(
                Array.isArray(except) &&
                except.every((name) => typeof name === "string")
            ))
                invalid();
            lockFigure(app.scene, except as string[]);
            unlocked = except as string[];
            return [null];
        },
        async setHidden({ name, hidden }) {
            if (typeof name !== "string" || typeof hidden !== "boolean")
                invalid();
            base!.figure = hideTarget(
                app.scene,
                base!.figure,
                name as string,
                hidden as boolean,
            );
            visibility.set(name as string, hidden as boolean);
            return [null];
        },
        async view({ axes, grid }) {
            if (typeof axes !== "boolean" || typeof grid !== "boolean")
                invalid();
            shown = { axes: axes as boolean, grid: grid as boolean };
            const current = state();
            rebuild(stateFigure(app.scene, base!.figure, current), current);
            return [null];
        },
        async frame({ show, w, h }) {
            if (!show) {
                hideFrame();
                return [null];
            }
            if (!(
                Number.isInteger(w) &&
                Number.isInteger(h) &&
                (w as number) > 0 &&
                (h as number) > 0
            ))
                invalid();
            showFrame(w as number, h as number, (region) =>
                post({ event: "frame", w: region.w, h: region.h }),
            );
            return [null];
        },
    };

    // One request at a time, in the order they came.
    let queue = Promise.resolve();
    window.addEventListener("message", (event) => {
        const message = event.data as Message;
        if (
            event.source !== window.parent ||
            typeof message !== "object" ||
            message === null ||
            message.docgeo !== PROTOCOL ||
            typeof message.type !== "string"
        )
            return;
        const { id, type } = message;
        queue = queue.then(async () => {
            try {
                if (!Object.prototype.hasOwnProperty.call(requests, type))
                    throw new Error(`Unknown request: ${type}`);
                if (!base && type !== "load" && type !== "frame")
                    throw new Error("No figure loaded");
                if (base) app.scene.flush();
                const [result, transfer] =
                    await requests[type as string](message);
                post({ id, ok: true, result }, transfer);
            } catch (error) {
                post({ id, ok: false, error: (error as Error).message });
            }
        });
    });

    // As if the figure were loaded now, with what the requests since then
    // changed.
    $("body").observeResize(() => {
        queue = queue.then(async () => {
            if (!unplaced || !app.scene.width || !app.scene.height) return;
            const current = state();
            // Names the lock with the renames, settled by the last rebuild.
            const locked = unlocked;
            unlocked = null;
            await open(unplaced.blob, unplaced.format);
            if (renames.length) {
                renames.forEach(renameBase);
                rebuild(base!.figure);
            }
            visibility.forEach((hidden, name) => {
                base!.figure = hideTarget(
                    app.scene,
                    base!.figure,
                    name,
                    hidden,
                );
            });
            if (Object.keys(rebased).length) {
                rebuild(stateFigure(app.scene, base!.figure, rebased), rebased);
                rebase();
            }
            unlocked = locked;
            rebuild(stateFigure(app.scene, base!.figure, current), current);
        });
    });

    // Once a manipulation is over: a drag released, a checkbox ticked, an
    // input box's number typed. After the event's own handlers, which make
    // the change.
    const released = (): void => {
        setTimeout(() => {
            if (!base) return;
            const current = JSON.stringify(state());
            if (current === reported) return;
            reported = current;
            post({ event: "change" });
        });
    };
    const body = $("body");
    const options = { prevent: false, capture: true };
    body.on("pointerup", released, options);
    body.on("pointercancel", released, options);
    body.on("change", released, options);

    post({ event: "ready" });
}

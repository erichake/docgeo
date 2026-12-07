import type { DgoFigure } from "../dgo";
import { $, type DOMElement } from "../dom";
import {
    exportPdf,
    exportPng,
    exportSvg,
    readStyle,
    type BookStyle,
    type ExportOptions,
} from "./export";
import { message } from "./messages";
import { check, select, showWindow } from "./print";
import "./export_window.css";

// The window of the export, the print's with its own settings: see
// EXPORT.md.

const FORMATS = {
    svg: [exportSvg, "image/svg+xml"],
    pdf: [exportPdf, "application/pdf"],
    png: [exportPng, "image/png"],
} as const;

// Kept for the session. A width of 0 is the screen's, in millimeters; the
// unit of the real scale in centimeters.
const options = {
    format: "svg" as keyof typeof FORMATS,
    width: 0,
    real: false,
    unit: 1,
    dpi: 300,
    gray: false,
    background: false,
};

type Numeric = "width" | "unit" | "dpi";

// The book's style, kept by the editor: chosen once for all its figures.
const STYLE = "dge-export-style";
const STYLE_ON = "dge-export-style-on";
const styled = { on: localStorage.getItem(STYLE_ON) === "true" };
let style: BookStyle =
    readStyle(JSON.parse(localStorage.getItem(STYLE) ?? "null")) ?? {};
const styleFile = (): string =>
    JSON.stringify({ docgeo: "style", ...style }, null, 2);
// What the fields show, by default: a figure's own.
const STYLE_FIELDS = [
    ["text", "export_text", "12"],
    ["line", "export_line", "1.5"],
    ["point", "export_point", "9"],
] as const;

const round = (n: number): string => String(Math.round(n * 10) / 10);

// The figure described, `name` its file's, exported in the file `save`
// writes; a real scale only if `flat`, its first view being a plane.
export function showExport(
    figure: DgoFigure,
    name: string,
    flat: boolean,
    save: (
        write: () => Promise<Blob>,
        file: string,
        type: NonNullable<FilePickerOptions["types"]>[number],
    ) => Promise<boolean>,
): void {
    const image = $.create("img").att("alt", "");
    const preview = $.create("div")
        .cls("dge-print-preview dge-export-preview")
        .add(image);
    const info = $.create("span").att("dir", "ltr");
    const exportButton = $.create("button")
        .cls("dge-done")
        .text(message("export_figure"));
    // In millimeters, of the last preview.
    let size = [0, 0];
    let url = "";

    let timer = 0;
    const later = (): void => {
        clearTimeout(timer);
        timer = window.setTimeout(update, 400);
    };
    const field = (option: Numeric, changed: () => void): DOMElement => {
        const input = $.create("input")
            .att("type", "number")
            .att("min", "0")
            .att("step", "any")
            .att("value", option === "width" ? "" : String(options[option]));
        input.on(
            "input",
            () => {
                const { value } = input.dom() as HTMLInputElement;
                // Emptied, the width is the screen's again.
                if (+value > 0 || (option === "width" && !value)) {
                    options[option] = +value;
                    changed();
                }
            },
            false,
        );
        return input;
    };
    const width = field("width", later);
    if (options.width) width.att("value", String(options.width));
    const labelled = (text: string, input: DOMElement): DOMElement =>
        $.create("label")
            .cls("dge-print-field")
            .add($.create("span").text(text), input);
    const dpi = labelled(message("export_dpi"), field("dpi", describe));
    const [before, after] = message("export_scale", "%").split("%");
    const real = check("export_scale", options, "real", update);
    real.find("span")!.text(before);
    real.cls("dge-print-check dge-export-scale").add(
        field("unit", later),
        $.create("span").text(after),
    );

    // The book's style, its fields shown with it.
    const styleBox = $.create("div").cls("dge-export-style");
    const restyled = (): void => {
        localStorage.setItem(STYLE, styleFile());
        later();
    };
    const fileInput = $.create("input")
        .att("type", "file")
        .att("accept", ".json,application/json");
    function showStyle(note = ""): void {
        styleBox.stl("display", styled.on ? "" : "none").inner("");
        const font = $.create("input")
            .att("type", "text")
            .att("placeholder", "Verdana")
            .att("value", style.font ?? "");
        font.on(
            "input",
            () => {
                const { value } = font.dom() as HTMLInputElement;
                const read = readStyle({ docgeo: "style", font: value });
                if (read!.font || !value.trim()) {
                    style.font = read!.font;
                    restyled();
                }
            },
            false,
        );
        styleBox.add(labelled(message("export_font"), font));
        STYLE_FIELDS.forEach(([key, text, initial]) => {
            const input = $.create("input")
                .att("type", "number")
                .att("min", "0")
                .att("step", "any")
                .att("placeholder", initial)
                .att("value", String(style[key] ?? ""));
            input.on(
                "input",
                () => {
                    const { value } = input.dom() as HTMLInputElement;
                    if (+value > 0 || !value) {
                        style[key] = +value || undefined;
                        restyled();
                    }
                },
                false,
            );
            styleBox.add(labelled(message(text), input));
        });
        const palette = (style.palette ??= []);
        const add = $.create("button")
            .cls("dge-secondary")
            .att("title", message("export_add_color"))
            .text("+");
        add.on(
            "click",
            () => {
                palette.push(palette.at(-1) ?? "#0070c0");
                restyled();
                showStyle();
            },
            false,
        );
        styleBox.add(
            $.create("div")
                .cls("dge-print-field")
                .add(
                    $.create("span").text(message("export_palette")),
                    $.create("div")
                        .cls("dge-export-palette")
                        .add(
                            ...palette.map((color, index) => {
                                const swatch = $.create("input")
                                    .att("type", "color")
                                    .att("value", color);
                                swatch.on(
                                    "input",
                                    () => {
                                        palette[index] = (
                                            swatch.dom() as HTMLInputElement
                                        ).value;
                                        restyled();
                                    },
                                    false,
                                );
                                const remove = $.create("button")
                                    .att(
                                        "title",
                                        message("export_remove_color"),
                                    )
                                    .text("×");
                                remove.on(
                                    "click",
                                    () => {
                                        palette.splice(index, 1);
                                        restyled();
                                        showStyle();
                                    },
                                    false,
                                );
                                return $.create("span").add(swatch, remove);
                            }),
                            add,
                        ),
                ),
        );
        const open = $.create("button")
            .cls("dge-secondary")
            .text(message("export_style_open"));
        open.on("click", () => (fileInput.dom() as HTMLElement).click(), false);
        const saveStyle = $.create("button")
            .cls("dge-secondary")
            .text(message("export_style_save"));
        saveStyle.on(
            "click",
            () =>
                void save(
                    () =>
                        Promise.resolve(
                            new Blob([styleFile()], {
                                type: "application/json",
                            }),
                        ),
                    "style.json",
                    {
                        description: message("export_style"),
                        accept: { "application/json": [".json"] },
                    },
                ),
            false,
        );
        styleBox.add(
            $.create("div").cls("dge-export-files").add(open, saveStyle),
        );
        if (note) styleBox.add($.create("p").cls("dge-export-note").text(note));
    }
    fileInput.on(
        "change",
        async () => {
            const input = fileInput.dom() as HTMLInputElement;
            const [file] = input.files!;
            input.value = "";
            const read = readStyle(
                await file
                    .text()
                    .then(JSON.parse)
                    .catch(() => null),
            );
            if (read) {
                style = read;
                restyled();
            }
            showStyle(read ? "" : message("export_no_style"));
        },
        false,
    );
    showStyle();

    // Its size, and the settings of its format.
    function describe(): void {
        const [w, h] = size;
        const png = options.format === "png";
        dpi.stl("display", png ? "" : "none");
        const dots = (side: number) => Math.round((side / 25.4) * options.dpi);
        info.text(
            `${round(w)} × ${round(h)} mm${png ? ` — ${dots(w)} × ${dots(h)} px` : ""}`,
        );
        const fixed = flat && options.real;
        (width.dom() as HTMLInputElement).disabled = fixed;
        width.att("placeholder", round(w));
    }

    const settings = (): ExportOptions => ({
        gray: options.gray,
        background: options.background,
        ...(styled.on && { style }),
        ...(flat && options.real
            ? { unit: options.unit * 10 }
            : options.width && { width: options.width }),
    });

    // Drawn as it is exported, only for the last settings asked.
    let loading = Promise.resolve();
    let asked = 0;
    function update(): void {
        clearTimeout(timer);
        const n = ++asked;
        preview.addClass("dge-busy");
        loading = loading.then(async () => {
            if (n !== asked) return;
            const svg = await exportSvg(figure, settings());
            const start = await svg.slice(0, 1000).text();
            size = / width="([\d.]+)mm" height="([\d.]+)mm"/
                .exec(start)!
                .slice(1)
                .map(Number);
            URL.revokeObjectURL(url);
            url = URL.createObjectURL(svg);
            image.att("src", url);
            describe();
            preview.removeClass("dge-busy");
            // The figures built may have taken it.
            if (!overlay.dom().contains(document.activeElement))
                (overlay.dom() as HTMLElement).focus();
        });
    }

    const { overlay, close } = showWindow(
        message("export_figure"),
        [
            select(
                "export_format",
                options,
                "format",
                [
                    ["svg", "SVG"],
                    ["pdf", "PDF"],
                    ["png", "PNG"],
                ],
                describe,
            ),
            dpi,
            labelled(message("export_width"), width),
            ...(flat ? [real] : []),
            check("print_gray", options, "gray", update),
            check("print_background", options, "background", update),
            check("export_style", styled, "on", () => {
                localStorage.setItem(STYLE_ON, String(styled.on));
                showStyle();
                update();
            }),
            styleBox,
        ],
        [info, exportButton],
        [preview],
        () => loading.then(() => URL.revokeObjectURL(url)),
    );
    exportButton.on(
        "click",
        () => {
            const { format } = options;
            const [write, type] = FORMATS[format];
            void save(
                () => write(figure, { ...settings(), dpi: options.dpi }),
                `${name}.${format}`,
                {
                    description: format.toUpperCase(),
                    accept: { [type]: [`.${format}`] },
                },
            ).then((saved) => saved && close());
        },
        false,
    );
    update();
}

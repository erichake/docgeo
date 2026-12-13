import type { construction } from "./construction";
import { $, type DOMElement } from "./dom";
import { DIR, t } from "./i18n";
import type { ScriptValue } from "./import/dgp_formula";

// The console where the programs' Print and Println write: the window's,
// not the figure's, which the editor rebuilds at each change. Emptied when
// closed.

// What it shows: the last lines and the one being written, each with its
// end.
const LINES = 1000;
const LENGTH = 10000;

$("head").append(
    "<style>.docgeo-console{position:fixed;z-index:9000;inset-inline-end:16px;bottom:16px;display:flex;flex-direction:column;width:min(460px,90vw);height:240px;resize:both;overflow:hidden;border-radius:8px;background:#111827;box-shadow:0 8px 24px #0006;font:600 13px system-ui,sans-serif}.docgeo-console header{display:flex;align-items:center;padding:4px 6px;padding-inline-start:12px;background:#1f2937;color:#d1d5db;cursor:move;user-select:none;touch-action:none}.docgeo-console span{flex:1}.docgeo-console button{display:flex;padding:5px;border:0;border-radius:6px;background:none;color:inherit;cursor:pointer}.docgeo-console button:hover{background:#374151}.docgeo-console svg{width:16px;fill:none;stroke:currentColor;stroke-width:2;stroke-linecap:round}.docgeo-console pre{flex:1;margin:0;padding:8px 12px;overflow:auto;outline:0;color:#e5e7eb;font:13px/1.45 ui-monospace,monospace;white-space:pre-wrap;overflow-wrap:anywhere;user-select:text}</style>",
);

const ICONS = {
    copy: '<rect x="9" y="9" width="11" height="11" rx="2"/><path d="M5 15V5a2 2 0 0 1 2-2h10"/>',
    clear: '<path d="M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3"/>',
    close: '<path d="M6 6l12 12M18 6 6 18"/>',
    copied: '<path d="m5 12 5 5 9-10"/>',
};
const svg = (icon: keyof typeof ICONS) =>
    `<svg viewBox="0 0 24 24">${ICONS[icon]}</svg>`;

// The last one is the line being written.
let lines = [""];
let box: DOMElement | null = null;
let text: DOMElement;
let frame = 0;

// As DocGeo shows numbers, to 15 significant digits: 0.1 + 0.2 is 0,3.
const shown = (value: ScriptValue | null): string =>
    value === null || Number.isNaN(value)
        ? "?"
        : typeof value === "string"
          ? value
          : typeof value === "number"
            ? String(Number(value.toPrecision(15))).replace(".", ",")
            : `[${value.map(shown).join(" ; ")}]`;

// Only by the figure shown, not by a workbook's other page read for it.
export function print(
    c: construction,
    value: ScriptValue | null,
    newline: boolean,
): void {
    if (c.dgpad.scene !== c) return;
    const [first, ...others] = shown(value).split("\n");
    lines[lines.length - 1] += first;
    lines.push(...others);
    if (newline) lines.push("");
    // Cut down once in a while: a program may print thousands of times
    // before the console is drawn.
    if (lines.length > 2 * LINES) lines = lines.slice(-LINES);
    const last = lines.length - 1;
    if (lines[last].length > 2 * LENGTH)
        lines[last] = "…" + lines[last].slice(-LENGTH);
    if (!box) open();
    frame ||= requestAnimationFrame(render);
}

const content = () =>
    lines
        .slice(-LINES - 1)
        .map((line) =>
            line.length > LENGTH + 1 ? "…" + line.slice(-LENGTH) : line,
        )
        .join("\n");

// Scrolled on as it grows, unless scrolled back to read.
function render(): void {
    frame = 0;
    if (!box) return;
    const pre = text.dom();
    const end = pre.scrollHeight - pre.scrollTop - pre.clientHeight < 8;
    text.text(content());
    if (end) pre.scrollTop = pre.scrollHeight;
}

function open(): void {
    const button = (
        label: string,
        icon: keyof typeof ICONS,
        run: (button: DOMElement) => void,
    ) => {
        const element = $.create("button")
            .att("type", "button")
            .att("title", label)
            .att("aria-label", label)
            .inner(svg(icon)) as DOMElement;
        element.on("click", () => run(element));
        return element;
    };
    const selectAll = () => getSelection()!.selectAllChildren(text.dom());
    text = $.create("pre").att("tabindex", "-1");
    const header = $.create("header").add(
        $.create("span").text(t("console")),
        // Selected too, to copy it with the keyboard where the page can't
        // write to the clipboard.
        button(t("copy"), "copy", (copy) => {
            selectAll();
            void navigator.clipboard?.writeText(content()).then(() => {
                copy.inner(svg("copied"));
                setTimeout(() => copy.inner(svg("copy")), 1200);
            });
        }),
        button(t("clear"), "clear", () => {
            lines = [""];
            render();
        }),
        button(t("close"), "close", () => {
            box!.dispose();
            box = null;
            lines = [""];
        }),
    );
    header.drag(
        (_, [dx, dy]) => {
            const { left, top, width, height } = box!
                .dom()
                .getBoundingClientRect();
            const within = (at: number, size: number, room: number) =>
                `${Math.max(0, Math.min(at, room - size))}px`;
            box!.stl("left", within(left + dx, width, innerWidth));
            box!.stl("top", within(top + dy, height, innerHeight));
        },
        (event) => {
            if ((event.target as Element).closest("button")) return false;
            const { left, top } = box!.dom().getBoundingClientRect();
            box!.stl(`inset:auto;left:${left}px;top:${top}px`);
        },
    );
    box = $.create("div").cls("docgeo-console").att("dir", DIR);
    // Typing doesn't reach the figure's keys; Cmd-A selects its text.
    box.on(
        "keydown",
        (event) => {
            const command = event.metaKey || event.ctrlKey;
            if (command && event.key.toLowerCase() === "a") {
                event.preventDefault();
                selectAll();
            }
            if (!command) event.stopPropagation();
        },
        false,
    );
    $("body").add(box.add(header, text));
}

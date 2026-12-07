import type { construction } from "../construction";
import type { construction_object } from "../objects/construction_object";
import { gzipped, type DgoFigure } from "../dgo";
import { $ } from "../dom";
import { loadKaTeX } from "../objects/expression_object";
import { list_object } from "../objects/list_object";
import { point_object } from "../objects/point_object";
import { glyphPath, readWoff, round, type Font } from "./glyphs";
import { grayDrawing, grayed, type Recolor } from "./gray";
import { build, drawn, PX_PER_MM, size } from "./print";

// The figure exported for publishing, as a pure SVG file: see EXPORT.md.

const XLINK = "http://www.w3.org/1999/xlink";
const XML = "http://www.w3.org/XML/1998/namespace";
// The figure's .dgo file, in base 64, in the SVG's metadata.
const DGO = "urn:docgeo:dgo";

const KATEX_FONTS = new Map(
    Object.entries(
        import.meta.glob<string>("../../node_modules/katex/dist/fonts/*.woff", {
            query: "?url",
            import: "default",
            eager: true,
        }),
    ).map(([path, url]) => [path.slice(path.lastIndexOf("/") + 1, -5), url]),
);
const fonts = new Map<string, Promise<Font>>();

// The KaTeX font of a text, chosen as the browser does; null if it is
// another font.
function katexFont({
    fontFamily,
    fontWeight,
    fontStyle,
}: CSSStyleDeclaration): Promise<Font> | null {
    const family = fontFamily.split(",")[0].replace(/["']/g, "").trim();
    const face =
        (+fontWeight >= 600 ? "Bold" : "") +
        (fontStyle === "normal" ? "" : "Italic");
    const name = [
        `${family}-${face || "Regular"}`,
        `${family}-Regular`,
        `${family}-Italic`,
    ].find((name) => KATEX_FONTS.has(name));
    if (!name) return null;
    if (!fonts.has(name))
        fonts.set(
            name,
            fetch(KATEX_FONTS.get(name)!)
                .then((response) => response.arrayBuffer())
                .then(readWoff),
        );
    return fonts.get(name)!;
}

// A computed color as SVG 1.1 writes it, and its opacity; null if it is
// transparent.
export function paint(value: string): [string, number] | null {
    if (value.startsWith("url(")) return [value.replace(/"/g, ""), 1];
    const numbers = value.match(/[\d.]+(?:e-?\d+)?/g)?.map(Number);
    if (!numbers) return null;
    const scale = value.startsWith("color(") ? 255 : 1;
    const [r, g, b, alpha = 1] = numbers;
    if (!alpha) return null;
    return [
        `#${[r, g, b]
            .map((c) =>
                Math.round(c * scale)
                    .toString(16)
                    .padStart(2, "0"),
            )
            .join("")}`,
        alpha,
    ];
}

const NUMBER = /-?(?:\d+\.?\d*|\.\d+)(?:e[-+]?\d+)?/gi;
const rounded = (value: string): string =>
    value.replace(NUMBER, (number) => String(round(+number)));

// A path of lines alone, as loci and curves are drawn, without the points
// that make no visible difference; the others' numbers rounded.
export function lean(d: string): string {
    const tokens = d.match(/[a-z]|-?(?:\d+\.?\d*|\.\d+)(?:e[-+]?\d+)?/gi) ?? [];
    const lines: { points: [number, number][]; closed: boolean }[] = [];
    for (let i = 0; i < tokens.length;) {
        const token = tokens[i];
        if (/[a-z]/i.test(token)) {
            if (
                !"MLZ".includes(token) ||
                (token !== "M" && (!lines.length || lines.at(-1)!.closed))
            )
                return rounded(d);
            if (token === "M") lines.push({ points: [], closed: false });
            if (token === "Z") lines.at(-1)!.closed = true;
            i++;
        } else (lines.at(-1)!.points.push([+token, +tokens[i + 1]]), (i += 2));
    }
    return lines
        .map(({ points, closed }) => {
            const [first, ...rest] = simplify(points, 0.05).map(
                ([x, y]) => `${round(x)} ${round(y)}`,
            );
            return `M${first}${rest.length ? `L${rest.join(" ")}` : ""}${closed ? "Z" : ""}`;
        })
        .join("");
}

// Ramer-Douglas-Peucker.
function simplify(
    points: [number, number][],
    tolerance: number,
): [number, number][] {
    if (points.length < 3) return points;
    const kept = new Uint8Array(points.length);
    kept[0] = kept[points.length - 1] = 1;
    const stack = [[0, points.length - 1]];
    while (stack.length) {
        const [a, b] = stack.pop()!;
        const [[ax, ay], [bx, by]] = [points[a], points[b]];
        const [dx, dy] = [bx - ax, by - ay];
        const length = dx * dx + dy * dy;
        let [farthest, distance] = [-1, tolerance];
        for (let i = a + 1; i < b; i++) {
            const [px, py] = points[i];
            const t = length
                ? Math.max(
                      0,
                      Math.min(1, ((px - ax) * dx + (py - ay) * dy) / length),
                  )
                : 0;
            const d = Math.hypot(px - ax - t * dx, py - ay - t * dy);
            if (d > distance) [farthest, distance] = [i, d];
        }
        if (farthest < 0) continue;
        kept[farthest] = 1;
        stack.push([a, farthest], [farthest, b]);
    }
    return points.filter((_, i) => kept[i]);
}

// An object's name as the id of its group, as Illustrator writes a layer's.
export const idOf = (name: string): string =>
    name
        .replace(
            /[^A-Za-z0-9_-]/gu,
            (c) => `_x${c.codePointAt(0)!.toString(16).toUpperCase()}_`,
        )
        .replace(/^[\d-]/, (c) => `_x${c.charCodeAt(0).toString(16)}_`);

const add = (
    parent: Element,
    tag: keyof SVGElementTagNameMap,
    attributes: Record<string, string | number> = {},
): Element => {
    const shape = $.createShape($(parent), tag);
    Object.entries(attributes).forEach(([name, value]) =>
        shape.att(name, typeof value === "number" ? round(value) : value),
    );
    $(parent).add(shape);
    return shape.dom();
};

const fill = (
    [color, opacity]: [string, number],
    key = "fill",
): Record<string, string | number> =>
    opacity < 1
        ? { [key]: color, [`${key}-opacity`]: opacity }
        : { [key]: color };

const context = ($.create("canvas").dom() as HTMLCanvasElement).getContext(
    "2d",
)!;
// The height of a font above and below its baseline, as a text box spans.
function extent(style: CSSStyleDeclaration): [number, number] {
    context.font = `${style.fontStyle} ${style.fontWeight} ${style.fontSize} ${style.fontFamily}`;
    const { fontBoundingBoxAscent, fontBoundingBoxDescent } =
        context.measureText("");
    return [fontBoundingBoxAscent, fontBoundingBoxDescent];
}

interface Box {
    x: number;
    y: number;
    w: number;
    h: number;
}

const intersection = (a: Box, b: Box): Box => {
    const [x, y] = [Math.max(a.x, b.x), Math.max(a.y, b.y)];
    return {
        x,
        y,
        w: Math.min(a.x + a.w, b.x + b.w) - x,
        h: Math.min(a.y + a.h, b.y + b.h) - y,
    };
};

let clips = 0;

// A foreignObject drawn again in SVG: its texts, their formulas as paths,
// its boxes, its fields as their values. Measured as the browser lays it
// out, without its transforms, written as SVG ones; its group.
function flatten(
    object: SVGForeignObjectElement,
    pending: Promise<void>[],
): Element {
    const group = add(object.parentElement!, "g");
    const transform = object.getAttribute("transform");
    if (transform) group.setAttribute("transform", transform);
    object.removeAttribute("transform");
    const turned = new Map<Element, [DOMMatrix, string]>();
    object.querySelectorAll("*").forEach((element) => {
        const { transform, transformOrigin } = getComputedStyle(element);
        if (transform === "none") return;
        turned.set(element, [new DOMMatrix(transform), transformOrigin]);
        (element as HTMLElement).style.transform = "none";
    });
    const inverse = object.getScreenCTM()!.inverse();
    const box = (rect: DOMRect): Box => {
        const a = new DOMPoint(rect.left, rect.top).matrixTransform(inverse);
        const b = new DOMPoint(rect.right, rect.bottom).matrixTransform(
            inverse,
        );
        return { x: a.x, y: a.y, w: b.x - a.x, h: b.y - a.y };
    };

    const write = (
        out: Element,
        content: string,
        x: number,
        y: number,
        style: CSSStyleDeclaration,
        anchor = "start",
    ): void => {
        const color = paint(style.color);
        if (!color || !content.trim()) return;
        const text = add(out, "text", {
            x,
            y,
            "font-family": style.fontFamily.replace(/"/g, "'"),
            "font-size": parseFloat(style.fontSize),
            ...(style.fontWeight !== "400" && {
                "font-weight": style.fontWeight,
            }),
            ...(style.fontStyle !== "normal" && {
                "font-style": style.fontStyle,
            }),
            ...(anchor !== "start" && { "text-anchor": anchor }),
            ...fill(color),
        });
        if (/^(pre|break)/.test(style.whiteSpace))
            text.setAttributeNS(XML, "xml:space", "preserve");
        text.textContent = content;
    };

    const backgroundAndBorders = (
        element: Element,
        style: CSSStyleDeclaration,
        out: Element,
    ): void => {
        const background = paint(style.backgroundColor);
        const sides = ["top", "right", "bottom", "left"].map(
            (side) =>
                [
                    parseFloat(style.getPropertyValue(`border-${side}-width`)),
                    paint(style.getPropertyValue(`border-${side}-color`)),
                ] as const,
        );
        const radius = parseFloat(style.borderTopLeftRadius) || 0;
        const [[width, color]] = sides;
        const uniform =
            radius &&
            color &&
            sides.every(([w, c]) => w === width && c?.join() === color.join());
        for (const rect of element.getClientRects()) {
            const { x, y, w, h } = box(rect);
            if (background)
                add(out, "rect", {
                    x,
                    y,
                    width: w,
                    height: h,
                    ...(radius && { rx: radius }),
                    ...fill(background),
                });
            if (uniform) {
                add(out, "rect", {
                    x: x + width / 2,
                    y: y + width / 2,
                    width: w - width,
                    height: h - width,
                    rx: Math.max(0, radius - width / 2),
                    fill: "none",
                    "stroke-width": width,
                    ...fill(color, "stroke"),
                });
                continue;
            }
            sides.forEach(([side, color], i) => {
                if (!side || !color) return;
                const [sx, sy, sw, sh] = [
                    [x, y, w, side],
                    [x + w - side, y, side, h],
                    [x, y + h - side, w, side],
                    [x, y, side, h],
                ][i];
                add(out, "rect", {
                    x: sx,
                    y: sy,
                    width: sw,
                    height: sh,
                    ...fill(color),
                });
            });
        }
    };

    // What the user typed or chose, without its box.
    const field = (
        element: HTMLInputElement | HTMLSelectElement,
        style: CSSStyleDeclaration,
        out: Element,
    ): void => {
        const { x, y, w, h } = box(element.getBoundingClientRect());
        if (element.type === "checkbox") {
            const side = Math.min(w, h);
            add(out, "rect", {
                x,
                y: y + (h - side) / 2,
                width: side,
                height: side,
                rx: side / 6,
                fill: "#ffffff",
                stroke: "#767676",
            });
            if ((element as HTMLInputElement).checked)
                add(out, "path", {
                    d: `M${round(x + side * 0.22)} ${round(y + h / 2)}l${round(side * 0.2)} ${round(side * 0.22)} ${round(side * 0.36)} ${round(-side * 0.4)}`,
                    fill: "none",
                    stroke: "#282828",
                    "stroke-width": side / 8,
                });
            return;
        }
        if (element.type === "range") return;
        const [ascent, descent] = extent(style);
        const baseline = y + h / 2 + (ascent - descent) / 2;
        const button = element.type === "button";
        write(
            out,
            element instanceof HTMLSelectElement
                ? (element.selectedOptions[0]?.text ?? "")
                : element.value,
            button
                ? x + w / 2
                : x +
                      parseFloat(style.paddingLeft) +
                      parseFloat(style.borderLeftWidth),
            baseline,
            style,
            button ? "middle" : "start",
        );
    };

    // A KaTeX svg (roots, arrows), as wide as its box shows.
    const inline = (element: SVGSVGElement, out: Element, clip: Box | null) => {
        tidyAll(element.querySelectorAll("*"));
        const own = box(element.getBoundingClientRect());
        const area = clip ? intersection(clip, own) : own;
        if (area.w <= 0 || area.h <= 0) return;
        const id = `clip-${++clips}`;
        add(add(out, "clipPath", { id }), "rect", {
            x: area.x,
            y: area.y,
            width: area.w,
            height: area.h,
        });
        const m = inverse.multiply(element.getScreenCTM()!);
        add(add(out, "g", { "clip-path": `url(#${id})` }), "g", {
            transform: `matrix(${[m.a, m.b, m.c, m.d, m.e, m.f].join(" ")})`,
        }).append(...element.childNodes);
    };

    const text = (node: Text, out: Element): void => {
        const style = getComputedStyle(node.parentElement!);
        const color = paint(style.color);
        if (style.visibility !== "visible" || !color) return;
        const range = document.createRange();
        const lines: {
            top: number;
            chars: { code: number; x: number }[];
            from: number;
            to: number;
        }[] = [];
        for (let i = 0; i < node.length;) {
            const code = node.data.codePointAt(i)!;
            const next = i + (code > 0xffff ? 2 : 1);
            range.setStart(node, i);
            range.setEnd(node, next);
            const rect = range.getClientRects()[0];
            if (rect && !/\s/.test(String.fromCodePoint(code))) {
                const { x, y } = box(rect);
                let line = lines.at(-1);
                if (!line || Math.abs(line.top - y) > 0.5)
                    lines.push((line = { top: y, chars: [], from: i, to: i }));
                line.chars.push({ code, x });
                line.to = next;
            }
            i = next;
        }
        const [ascent] = extent(style);
        const size = parseFloat(style.fontSize);
        const font = katexFont(style);
        lines.forEach(({ top, chars, from, to }) => {
            const baseline = top + ascent;
            const x = Math.min(...chars.map(({ x }) => x));
            if (!font)
                return write(
                    out,
                    node.data.slice(from, to),
                    x,
                    baseline,
                    style,
                );
            const path = add(out, "path", fill(color));
            pending.push(
                font.then((font) => {
                    path.setAttribute(
                        "d",
                        chars
                            .map(
                                ({ code, x }) =>
                                    glyphPath(font, code, x, baseline, size) ??
                                    (write(
                                        out,
                                        String.fromCodePoint(code),
                                        x,
                                        baseline,
                                        style,
                                    ),
                                    ""),
                            )
                            .join(""),
                    );
                }),
            );
        });
    };

    const walk = (node: Node, out: Element, clip: Box | null): void => {
        if (node instanceof Text) return text(node, out);
        if (!(node instanceof Element)) return;
        const style = getComputedStyle(node);
        // Hidden, or KaTeX's MathML, there for screen readers.
        if (
            style.display === "none" ||
            style.clip !== "auto" ||
            node instanceof HTMLIFrameElement
        )
            return;
        if (node instanceof SVGSVGElement) return inline(node, out, clip);
        const turn = turned.get(node);
        if (turn || +style.opacity < 1) {
            const attributes: Record<string, string | number> = {};
            if (+style.opacity < 1) attributes.opacity = +style.opacity;
            if (turn) {
                const [m, origin] = turn;
                const { x, y } = box(node.getBoundingClientRect());
                const [ox, oy] = origin.split(" ").map(parseFloat);
                attributes.transform = `translate(${x + ox} ${y + oy}) matrix(${[m.a, m.b, m.c, m.d, m.e, m.f].join(" ")}) translate(${-x - ox} ${-y - oy})`;
            }
            out = add(out, "g", attributes);
        }
        if (
            node instanceof HTMLInputElement ||
            node instanceof HTMLSelectElement
        )
            return field(node, style, out);
        backgroundAndBorders(node, style, out);
        if (style.overflowX !== "visible" || style.overflowY !== "visible") {
            const own = box(node.getBoundingClientRect());
            clip = clip ? intersection(clip, own) : own;
        }
        [...node.childNodes].forEach((child) => walk(child, out, clip));
    };

    [...object.childNodes].forEach((child) => walk(child, group, null));
    object.replaceWith(group);
    return group;
}

const PAINTED = new Set([
    "path",
    "line",
    "polyline",
    "polygon",
    "circle",
    "ellipse",
    "rect",
    "text",
    "tspan",
    "image",
    "use",
]);
const SHAPE = [
    "fill-rule",
    "stroke-width",
    "stroke-dasharray",
    "stroke-dashoffset",
    "stroke-linecap",
    "stroke-linejoin",
    "stroke-miterlimit",
    "marker-start",
    "marker-mid",
    "marker-end",
];
const FONT = [
    "font-family",
    "font-size",
    "font-weight",
    "font-style",
    "text-anchor",
];
const INITIAL: Record<string, string> = {
    "fill-rule": "nonzero",
    "stroke-width": "1",
    "stroke-dasharray": "none",
    "stroke-dashoffset": "0",
    "stroke-linecap": "butt",
    "stroke-linejoin": "miter",
    "stroke-miterlimit": "4",
    "marker-start": "none",
    "marker-mid": "none",
    "marker-end": "none",
    "font-weight": "400",
    "font-style": "normal",
    "text-anchor": "start",
    opacity: "1",
    "clip-path": "none",
    mask: "none",
};
// Written anew from the computed style, or dropped.
const PRESENTATION = [
    ...SHAPE,
    ...FONT,
    ...Object.keys(INITIAL),
    "fill",
    "fill-opacity",
    "stroke",
    "stroke-opacity",
    "stop-color",
    "stop-opacity",
    "visibility",
    "display",
    "dominant-baseline",
    "paint-order",
    "vector-effect",
    "pointer-events",
    "cursor",
    "shape-rendering",
    "style",
    "class",
];
const NUMERIC = [
    "x",
    "y",
    "x1",
    "y1",
    "x2",
    "y2",
    "cx",
    "cy",
    "r",
    "rx",
    "ry",
    "width",
    "height",
    "points",
];
// Drawn where they are used.
const DEFINITIONS =
    "defs, clipPath, marker, pattern, mask, linearGradient, radialGradient, symbol";

// A circle drawn with a transform, its stroke as wide whatever the
// transform, as a path drawn without one: few applications keep such a
// stroke.
function unscaled(circle: SVGCircleElement): SVGPathElement {
    const m = circle.transform.baseVal.consolidate()!.matrix;
    const [cx, cy, r] = [circle.cx, circle.cy, circle.r].map(
        ({ baseVal }) => baseVal.value,
    );
    const k = 0.5522847498;
    const at = (u: number, v: number) => {
        const [x, y] = [cx + r * u, cy + r * v];
        return `${round(m.a * x + m.c * y + m.e)} ${round(m.b * x + m.d * y + m.f)}`;
    };
    const quarters = [
        [1, 0, 1, k, k, 1, 0, 1],
        [0, 1, -k, 1, -1, k, -1, 0],
        [-1, 0, -1, -k, -k, -1, 0, -1],
        [0, -1, k, -1, 1, -k, 1, 0],
    ];
    const path = $.createShape($(circle), "path").dom() as SVGPathElement;
    [...circle.attributes].forEach(({ name, value }) => {
        if (!["cx", "cy", "r", "transform"].includes(name))
            path.setAttribute(name, value);
    });
    path.setAttribute(
        "d",
        `M${at(1, 0)}${quarters.map((q) => `C${at(q[2], q[3])} ${at(q[4], q[5])} ${at(q[6], q[7])}`).join("")}Z`,
    );
    circle.replaceWith(path);
    return path;
}

// An element alone, its computed style written as SVG 1.1 attributes, its
// numbers rounded; removed if it doesn't show. Read before any is written,
// which would change what the others inherit.
function tidy(element: Element): () => void {
    const defined = !!element.closest(DEFINITIONS);
    const style = getComputedStyle(element);
    const tag = element.tagName;
    const painted = PAINTED.has(tag);
    const fillPaint = paint(style.fill);
    const strokePaint = paint(style.stroke);
    const fillOpacity = (fillPaint?.[1] ?? 0) * +style.fillOpacity;
    const strokeOpacity = (strokePaint?.[1] ?? 0) * +style.strokeOpacity;
    if (
        !defined &&
        (style.display === "none" ||
            +style.opacity === 0 ||
            (painted &&
                (style.visibility !== "visible" ||
                    (!fillOpacity &&
                        !strokeOpacity &&
                        tag !== "image" &&
                        tag !== "use"))))
    )
        return () => element.remove();
    // Moved to the baseline that applications read.
    let shift = 0;
    if (
        tag === "text" &&
        !["auto", "alphabetic"].includes(style.dominantBaseline)
    ) {
        const plain = element.cloneNode(true) as SVGTextElement;
        plain.style.dominantBaseline = "alphabetic";
        element.after(plain);
        shift = (element as SVGTextElement).getBBox().y - plain.getBBox().y;
        plain.remove();
    }
    const attributes: [string, string][] = [];
    [
        "opacity",
        "clip-path",
        "mask",
        ...(painted ? SHAPE : []),
        ...(tag === "text" || tag === "tspan" ? FONT : []),
    ].forEach((name) => {
        const value = style
            .getPropertyValue(name)
            .replace(/px\b/g, "")
            .replace(/"/g, name === "font-family" ? "'" : "");
        if (value !== INITIAL[name]) attributes.push([name, value]);
    });
    if (painted) {
        if (fillPaint?.[0] !== "#000000" || fillOpacity !== 1)
            attributes.push(["fill", fillOpacity ? fillPaint![0] : "none"]);
        if (fillOpacity && fillOpacity < 1)
            attributes.push(["fill-opacity", String(fillOpacity)]);
        if (strokeOpacity) attributes.push(["stroke", strokePaint![0]]);
        if (strokeOpacity && strokeOpacity < 1)
            attributes.push(["stroke-opacity", String(strokeOpacity)]);
    }
    if (tag === "stop") {
        const stop = paint(style.stopColor) ?? ["#000000", 0];
        attributes.push(
            ["stop-color", stop[0]],
            ["stop-opacity", String(stop[1] * +style.stopOpacity)],
        );
    }
    const circle =
        !defined &&
        tag === "circle" &&
        style.vectorEffect === "non-scaling-stroke" &&
        element.hasAttribute("transform");
    const halo =
        painted &&
        style.paintOrder.startsWith("stroke") &&
        fillOpacity &&
        strokeOpacity;

    return () => {
        if (!element.isConnected) return;
        if (circle) element = unscaled(element as SVGCircleElement);
        [...element.attributes].forEach(({ name }) => {
            if (PRESENTATION.includes(name) || name.startsWith("data-"))
                element.removeAttribute(name);
        });
        attributes.forEach(([name, value]) =>
            element.setAttribute(name, value),
        );
        if (shift)
            element.setAttribute(
                "y",
                String(+(element.getAttribute("y") ?? 0) + shift),
            );
        NUMERIC.forEach((name) => {
            const value = element.getAttribute(name);
            if (value !== null) element.setAttribute(name, rounded(value));
        });
        if (element.tagName === "path")
            element.setAttribute("d", lean(element.getAttribute("d") ?? ""));
        if (tag === "image") {
            element.setAttributeNS(
                XLINK,
                "xlink:href",
                element.getAttribute("href") ?? "",
            );
            element.removeAttribute("href");
        }
        // A halo under its text, which few applications draw.
        if (halo) {
            const under = element.cloneNode(true) as Element;
            under.setAttribute("fill", "none");
            under.removeAttribute("fill-opacity");
            element.before(under);
            element.removeAttribute("stroke");
            element.removeAttribute("stroke-opacity");
        }
    };
}

// The elements tidied together.
const tidyAll = (elements: Iterable<Element>): void =>
    [...elements].map(tidy).forEach((apply) => apply());

// What a file holds, in base 64.
const base64 = (blob: Blob): Promise<string> =>
    new Promise((resolve) => {
        const reader = new FileReader();
        reader.onload = () => resolve(reader.result as string);
        reader.readAsDataURL(blob);
    });

const scaled = (pair: unknown, k: number): number[] =>
    (pair as number[]).map((n) => n * k);

// An entry's parameters, an object placed on the screen k times farther
// from the window's corner, as dgo.ts reads them.
function moved(tag: unknown, parameters: unknown, k: number): unknown {
    const record = parameters as Record<string, unknown>;
    const list = parameters as unknown[];
    switch (tag) {
        case "Ex":
            return record.on === undefined
                ? { ...record, xy: scaled(record.xy, k) }
                : record;
        case "Btn":
            return { ...record, xy: scaled(record.xy, k) };
        case "Html": {
            const [[x, y, w, h], ...rest] = list as [number[], ...unknown[]];
            return [[x * k, y * k, w, h], ...rest];
        }
        case "Img":
            return Array.isArray(list[3])
                ? [...list.slice(0, 3), scaled(list[3], k)]
                : list;
    }
    return parameters;
}

// The figure described as zoomed k times: its window, its coordinate
// systems and the places of its objects on the screen, not their drawing.
function zoomed(figure: DgoFigure, k: number): DgoFigure {
    const view = (settings: Record<string, unknown>) =>
        settings.o
            ? {
                  ...settings,
                  o: scaled(settings.o, k),
                  u: (settings.u as number) * k,
                  ...(settings.uy !== undefined && {
                      uy: (settings.uy as number) * k,
                  }),
              }
            : settings;
    const [width, height] = size(figure);
    return {
        ...figure,
        v: { ...view(figure.v), w: width * k, h: height * k },
        ...(figure.vs && { vs: figure.vs.map(view) }),
        o: figure.o.map(([tag, name, parameters, ...style]) => [
            tag,
            name,
            moved(tag, parameters, k),
            ...style,
        ]),
    };
}

// A book's style: the font of its texts and, in points, the size of its
// texts, the thickness of its lines and the diameter of its points; the
// colors that replace its own.
export interface BookStyle {
    font?: string;
    text?: number;
    line?: number;
    point?: number;
    palette?: string[];
}

// The points of a pixel.
const PT = 0.75;

// The book style a style file holds, what it holds rightly; null if it
// holds none.
export function readStyle(json: unknown): BookStyle | null {
    const style = json as Record<string, unknown> | null;
    if (style?.docgeo !== "style") return null;
    const { font, palette } = style;
    const read: BookStyle = {};
    if (typeof font === "string" && /^[\p{L}\p{N} ,'-]+$/u.test(font))
        read.font = font;
    (["text", "line", "point"] as const).forEach((key) => {
        const n = style[key];
        if (typeof n === "number" && n > 0 && n < 1000) read[key] = n;
    });
    if (Array.isArray(palette))
        read.palette = palette.filter(
            (color) =>
                typeof color === "string" && /^#[\da-f]{6}$/i.test(color),
        );
    return read;
}

// The most frequent of the values, the smallest of them if several are;
// `none` if there are none.
function mode(values: number[], none: number): number {
    const counts = new Map<number, number>();
    values.forEach((value) => counts.set(value, (counts.get(value) ?? 0) + 1));
    let [best, most] = [none, 0];
    counts.forEach((count, value) => {
        if (count > most || (count === most && value < best))
            [best, most] = [value, count];
    });
    return best;
}

// The figure's objects as large as the style makes them, in proportion to
// the figure's most frequent text size, line thickness and point size,
// whatever made them: DGPad's, GeoGebra's and DocGeo's own figures look
// alike.
function restyle(c: construction, { text, line, point }: BookStyle): void {
    if (!(text || line || point)) return;
    const shown = c.OBJS.V.filter(
        (object) => object.hasView && object.isVisible,
    );
    const dotted = (object: construction_object): boolean =>
        object instanceof point_object ||
        (object instanceof list_object && object.nature === "point");
    const ratio = (pt: number | undefined, px: number[], none: number) =>
        pt ? pt / PT / mode(px, none) : 1;
    const [dots, lines] = [
        shown.filter(dotted),
        shown.filter((object) => !dotted(object) && object.size > 0),
    ];
    const k = {
        text: ratio(
            text,
            shown.map(({ fontSize }) => fontSize),
            16,
        ),
        line: ratio(
            line,
            lines.map(({ size }) => size),
            2,
        ),
        point: ratio(
            point,
            dots.map(({ size }) => 2 * size),
            12,
        ),
    };
    c.OBJS.V.forEach((object) => {
        if (dotted(object)) {
            object.size *= k.point;
            (object as point_object).border *= k.line;
        } else object.size *= k.line;
        object.fontSize *= k.text;
        if (object.hasView) object.createSVG();
    });
    c.invalidateProjection();
    c.flush();
}

// [hue in sixths of a turn, chroma, lightness], from 0 to 255.
function hsl([r, g, b]: number[]): number[] {
    const [max, min] = [Math.max(r, g, b), Math.min(r, g, b)];
    const c = max - min;
    const hue = !c
        ? 0
        : max === r
          ? ((g - b) / c + 6) % 6
          : max === g
            ? (b - r) / c + 2
            : (r - g) / c + 4;
    return [hue, c, (max + min) / 2];
}

// Of a pale color, a fill's, kept as pale.
const PALE = 191;

// A color as the palette's nearest in hue, a pale one mixed with white to
// stay as light; a gray kept.
export function paletted(palette: string[]): Recolor {
    const colors = palette.map((hex) =>
        [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)),
    );
    const hued = colors.filter((color) => hsl(color)[1] >= 32);
    const candidates = hued.length ? hued : colors;
    return (rgb) => {
        const [hue, chroma, lightness] = hsl(rgb);
        if (chroma < 32) return rgb;
        const distance = (color: number[]): number => {
            const d = Math.abs(hsl(color)[0] - hue);
            return Math.min(d, 6 - d);
        };
        const color = candidates.reduce((a, b) =>
            distance(b) < distance(a) ? b : a,
        );
        const own = hsl(color)[2];
        const t =
            lightness > PALE && lightness > own
                ? (lightness - own) / (255 - own)
                : 0;
        return color.map((v) => Math.round(v + (255 - v) * t));
    };
}

// In millimeters, the width of the figure's drawing, or the length of a
// unit of its coordinate system, which sets it; by default, as large as
// the screen shows it. Its colors, or their grays; its book's style; the
// color of its views' backgrounds, else none.
export interface ExportOptions {
    width?: number;
    unit?: number;
    gray?: boolean;
    background?: boolean;
    style?: BookStyle;
}

// The figure described, drawn anew, as an SVG file: only what shows of it,
// its .dgo file in its metadata to open it again. Its lines and texts are
// as thick and as large as on the screen, a pixel being 0.75 pt, whatever
// its size: the figure is zoomed to it, not its drawing.
export async function exportSvg(
    figure: DgoFigure,
    options: ExportOptions = {},
): Promise<Blob> {
    const { root, w, h, mm, dispose } = await drawing(figure, options);
    root.setAttribute("width", `${round(w * mm)}mm`);
    root.setAttribute("height", `${round(h * mm)}mm`);
    const metadata = $.createShape($(root), "metadata").dom();
    const dgo = document.createElementNS(DGO, "docgeo:dgo");
    const url = await base64(await gzipped(figure));
    dgo.textContent = url.slice(url.indexOf(",") + 1);
    metadata.append(dgo);
    root.prepend(metadata);
    root.setAttributeNS("http://www.w3.org/2000/xmlns/", "xmlns:xlink", XLINK);
    const file = new XMLSerializer().serializeToString(root);
    dispose();
    return new Blob([`<?xml version="1.0" encoding="UTF-8"?>\n${file}\n`], {
        type: "image/svg+xml",
    });
}

// The same drawing as a vector PDF file, its .dgo file attached.
export async function exportPdf(
    figure: DgoFigure,
    options: ExportOptions = {},
): Promise<Blob> {
    const [{ writePdf }, shown, dgo] = await Promise.all([
        import("./pdf"),
        drawing(figure, options),
        gzipped(figure),
    ]);
    const pdf = await writePdf(shown.root, shown.mm, dgo);
    shown.dispose();
    return pdf;
}

// The same drawing as a PNG image, of dpi dots per inch, which it
// declares, on a transparent background unless asked, its .dgo file in a text chunk.
export async function exportPng(
    figure: DgoFigure,
    { dpi = 300, ...options }: ExportOptions & { dpi?: number } = {},
): Promise<Blob> {
    const [shown, dgo] = await Promise.all([
        drawing(figure, options),
        gzipped(figure).then(base64),
    ]);
    const scale = (shown.mm * dpi) / 25.4;
    const width = Math.round(shown.w * scale);
    const height = Math.round(shown.h * scale);
    shown.root.setAttribute("width", `${width}`);
    shown.root.setAttribute("height", `${height}`);
    shown.root.setAttribute("preserveAspectRatio", "none");
    const image = new Image();
    image.src = await base64(
        new Blob([new XMLSerializer().serializeToString(shown.root)], {
            type: "image/svg+xml",
        }),
    );
    shown.dispose();
    await image.decode();
    const canvas = new OffscreenCanvas(width, height);
    canvas.getContext("2d")!.drawImage(image, 0, 0, width, height);
    const png = new Uint8Array(
        await (await canvas.convertToBlob()).arrayBuffer(),
    );
    const meter = Math.round(dpi / 0.0254);
    const phys = new Uint8Array(9);
    new DataView(phys.buffer).setUint32(0, meter);
    new DataView(phys.buffer).setUint32(4, meter);
    phys[8] = 1;
    const text = `${DGO_KEYWORD}\0${dgo.slice(dgo.indexOf(",") + 1)}`;
    // After its header, its own resolution in place of any other.
    const parts: Uint8Array<ArrayBuffer>[] = [
        png.subarray(0, 33),
        chunk("pHYs", phys),
        chunk(
            "tEXt",
            Uint8Array.from(text, (c) => c.charCodeAt(0)),
        ),
    ];
    const view = new DataView(png.buffer);
    for (let at = 33, end; at < png.length; at = end) {
        end = at + 12 + view.getUint32(at);
        if (view.getUint32(at + 4) !== PHYS) parts.push(png.subarray(at, end));
    }
    return new Blob(parts, { type: "image/png" });
}

const DGO_KEYWORD = "docgeo:dgo";
const PHYS = 0x70485973;
const CRC = Array.from({ length: 256 }, (_, n) => {
    for (let k = 0; k < 8; k++) n = n & 1 ? 0xedb88320 ^ (n >>> 1) : n >>> 1;
    return n;
});

// A PNG chunk of that type, holding these bytes.
function chunk(type: string, data: Uint8Array): Uint8Array<ArrayBuffer> {
    const bytes = new Uint8Array(data.length + 12);
    const view = new DataView(bytes.buffer);
    view.setUint32(0, data.length);
    bytes.set(
        Uint8Array.from(type, (c) => c.charCodeAt(0)),
        4,
    );
    bytes.set(data, 8);
    let crc = -1;
    for (const byte of bytes.subarray(4, -4))
        crc = CRC[(crc ^ byte) & 255] ^ (crc >>> 8);
    view.setUint32(data.length + 8, ~crc >>> 0);
    return bytes;
}

// The figure's pure SVG drawing, in pixels, and the millimeters of a pixel.
async function drawing(figure: DgoFigure, options: ExportOptions) {
    const { width, unit } = options;
    let k = unit ? (unit * PX_PER_MM) / (figure.v.u as number) : 1;
    let shown = await render(figure, k, options);
    if (width) {
        // Its margins, labels and points don't grow with it, its texts
        // not at all: if they make it, it is drawn as it was before the
        // useless zoom, scaled to the width.
        const target = width * PX_PER_MM;
        let last: { k: number; shown: typeof shown } | null = null;
        for (let i = 0; i < 4 && Math.abs(shown.w - target) > 0.5; i++) {
            const slope = last
                ? (shown.w - last.shown.w) / (k - last.k)
                : shown.w / k;
            if (!(slope > (0.1 * shown.w) / k)) {
                if (last) [shown, last.shown] = [last.shown, shown];
                break;
            }
            last?.shown.dispose();
            last = { k, shown };
            k = Math.min(
                Math.max(k + (target - shown.w) / slope, k / 4),
                k * 4,
            );
            shown = await render(figure, k, options);
        }
        last?.shown.dispose();
    }
    return { ...shown, mm: width ? width / shown.w : 1 / PX_PER_MM };
}

// The figure described, zoomed k times, drawn anew in SVG alone, framed on
// what shows of it, its texts whole, in pixels, in grays if asked, in its
// book's style.
async function render(
    described: DgoFigure,
    k: number,
    { gray, style = {}, background }: ExportOptions,
) {
    const figure = zoomed(described, k);
    const [width, height] = size(figure);
    const c = build(figure, [width, height]);
    restyle(c, style);
    const room = $.create("div")
        .att("data-export", "")
        .stl(`position:relative;width:${width}px;height:${height}px`);
    const measure = $.create("div")
        .att("dir", "ltr")
        .stl("position:fixed;top:0;left:0;width:0;height:0;overflow:hidden")
        .add(room);
    // Laid out in it, but not formulas.
    if (style.font)
        measure.add(
            $.create("style").text(
                `[data-export] text,[data-export] foreignObject :not(.katex,.katex *){font-family:${style.font}!important}`,
            ),
        );
    $("body").add(measure);
    const svgs = c.views.map(({ svg }) => {
        room.add(svg.stl("visibility", "visible"));
        return svg.dom() as SVGSVGElement;
    });
    // Their colors alone, not their images, nor the book's palette.
    const backgrounds = svgs.map((svg) => {
        const { backgroundColor } = getComputedStyle(svg);
        return background
            ? paint((gray && grayed(backgroundColor)) || backgroundColor)
            : null;
    });
    const paintBackground = (
        view: Element,
        index: number,
        box: Record<string, number>,
    ): void => {
        const color = backgrounds[index];
        if (color) view.prepend(add(view, "rect", { ...box, ...fill(color) }));
    };
    // Its formulas drawn, in their fonts, which a layout loads.
    await loadKaTeX();
    room.height();
    await document.fonts.ready;
    if (style.palette?.length) {
        const change = paletted(style.palette);
        await Promise.all(svgs.map((svg) => grayDrawing(svg, change)));
    }
    if (gray) await Promise.all(svgs.map((svg) => grayDrawing(svg)));

    const ids = new Set(
        svgs.flatMap((svg) =>
            [...svg.querySelectorAll("[id]")].map(({ id }) => id),
        ),
    );
    c.OBJS.V.forEach((object) =>
        [object, ...object.twins].forEach(({ hasView, dom, name }) => {
            if (!hasView || !name) return;
            let id = idOf(name);
            for (let n = 2; ids.has(id); n++) id = `${idOf(name)}-${n}`;
            ids.add(id);
            dom.att("id", id);
        }),
    );
    clips = 0;
    const pending: Promise<void>[] = [];
    const texts = svgs.flatMap((svg) =>
        [...svg.querySelectorAll("foreignObject")].map((object) =>
            flatten(object as SVGForeignObjectElement, pending),
        ),
    );
    await Promise.all(pending);
    tidyAll(svgs.flatMap((svg) => [...svg.querySelectorAll("*")]));
    await Promise.all(
        svgs.flatMap((svg) =>
            [...svg.querySelectorAll("image")].map(async (image) => {
                const url = image.getAttributeNS(XLINK, "href")!;
                if (url.startsWith("data:")) return;
                const blob = await fetch(url)
                    .then((response) => response.blob())
                    .catch(() => null);
                if (blob)
                    image.setAttributeNS(
                        XLINK,
                        "xlink:href",
                        await base64(blob),
                    );
            }),
        ),
    );

    let root: SVGSVGElement;
    let frame = { x: 0, y: 0, w: width, h: height };
    if (svgs.length === 1) {
        [root] = svgs;
        frame = drawn(root, width, height, [
            ...texts,
            ...root.querySelectorAll("text"),
        ]);
        [...root.attributes].forEach(({ name }) => root.removeAttribute(name));
        paintBackground(root, 0, {
            x: frame.x,
            y: frame.y,
            width: frame.w,
            height: frame.h,
        });
    } else {
        root = $.createSVG().dom() as SVGSVGElement;
        c.views.forEach(({ rect: [left, , share] }, index) => {
            const id = `clip-${++clips}`;
            add(add(root, "clipPath", { id }), "rect", {
                width: share * width,
                height,
            });
            const view = add(
                add(root, "g", {
                    transform: `translate(${round(left * width)} 0)`,
                }),
                "g",
                { "clip-path": `url(#${id})` },
            );
            view.append(...svgs[index].childNodes);
            paintBackground(view, index, { width: share * width, height });
        });
    }
    [...root.querySelectorAll("g, defs")].reverse().forEach((group) => {
        if (!group.childElementCount) group.remove();
    });
    const { x, y, w, h } = frame;
    root.setAttribute("viewBox", `${x} ${y} ${w} ${h}`);
    return {
        root,
        w,
        h,
        dispose: () => {
            c.dispose();
            measure.dispose();
        },
    };
}

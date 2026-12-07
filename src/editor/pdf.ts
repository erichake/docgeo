// The pure SVG of an export written as a vector PDF file, the figure's .dgo
// file attached: see EXPORT.md. It reads attributes alone, as the export
// writes them, and the browser's layout of its texts. Without dom.ts:
// loaded on demand, it would split the player's chunk that holds it.

const XML = "http://www.w3.org/XML/1998/namespace";
const num = (n: number): string => String(Math.round(n * 1000) / 1000);
const matrix = ({ a, b, c, d, e, f }: DOMMatrix): string =>
    [a, b, c, d, e, f].map(num).join(" ");
type Attributes = (name: string) => string | null;
const numeric = (get: Attributes, name: string, initial = 0): number => {
    const value = get(name);
    return value === null ? initial : parseFloat(value);
};
const attribute = (element: Element, name: string, initial = 0): number =>
    numeric((name) => element.getAttribute(name), name, initial);

// The ends of an arc, its center parameterization drawn as cubic Béziers
// (SVG's implementation notes, F.6).
function arc(
    [x1, y1, rx, ry, phi, large, sweep, x2, y2]: number[],
    curve: (...points: number[]) => void,
): void {
    [rx, ry] = [Math.abs(rx), Math.abs(ry)];
    if (!rx || !ry) return curve(x1, y1, x2, y2, x2, y2);
    const [cos, sin] = [Math.cos, Math.sin].map((f) =>
        f((phi * Math.PI) / 180),
    );
    const [dx, dy] = [(x1 - x2) / 2, (y1 - y2) / 2];
    const [x, y] = [cos * dx + sin * dy, -sin * dx + cos * dy];
    const excess = (x * x) / (rx * rx) + (y * y) / (ry * ry);
    if (excess > 1) [rx, ry] = [rx * Math.sqrt(excess), ry * Math.sqrt(excess)];
    const [a, b] = [rx * rx * y * y, ry * ry * x * x];
    const k =
        (large === sweep ? -1 : 1) *
        Math.sqrt(Math.max(0, (rx * rx * ry * ry - a - b) / (a + b)));
    const [cx, cy] = [(k * rx * y) / ry, (-k * ry * x) / rx];
    const angle = (ux: number, uy: number, vx: number, vy: number) =>
        Math.atan2(ux * vy - uy * vx, ux * vx + uy * vy);
    const [ux, uy, vx, vy] = [
        (x - cx) / rx,
        (y - cy) / ry,
        (-x - cx) / rx,
        (-y - cy) / ry,
    ];
    const start = angle(1, 0, ux, uy);
    let turn = angle(ux, uy, vx, vy);
    if (!sweep && turn > 0) turn -= 2 * Math.PI;
    if (sweep && turn < 0) turn += 2 * Math.PI;
    const n = Math.ceil(Math.abs(turn) / (Math.PI / 2) - 1e-9);
    const step = turn / n;
    const t = (4 / 3) * Math.tan(step / 4);
    const [ox, oy] = [
        cos * cx - sin * cy + (x1 + x2) / 2,
        sin * cx + cos * cy + (y1 + y2) / 2,
    ];
    const at = (u: number, du = 0) => {
        const [c, s] = [Math.cos(u), Math.sin(u)];
        const [px, py] = [rx * (c - du * s), ry * (s + du * c)];
        return [ox + cos * px - sin * py, oy + sin * px + cos * py];
    };
    for (let i = 0; i < n; i++) {
        const [u, v] = [start + i * step, start + (i + 1) * step];
        curve(...at(u, t), ...at(v, -t), ...(i < n - 1 ? at(v) : [x2, y2]));
    }
}

const NUMBER = /\s*,?\s*([-+]?(?:\d+\.?\d*|\.\d+)(?:e[-+]?\d+)?)/iy;
const FLAG = /\s*,?\s*([01])/y;
const ARGUMENTS: Record<string, number> = {
    m: 2,
    l: 2,
    h: 1,
    v: 1,
    c: 6,
    s: 4,
    q: 4,
    t: 2,
    a: 7,
    z: 0,
};

// A path's data as PDF's operators, its points through m.
export function pathOps(d: string, m?: DOMMatrix): string {
    const out: string[] = [];
    const point = (x: number, y: number) => {
        const p = m ? m.transformPoint({ x, y }) : { x, y };
        return `${num(p.x)} ${num(p.y)}`;
    };
    const curve = (...p: number[]) =>
        out.push(
            `${point(p[0], p[1])} ${point(p[2], p[3])} ${point(p[4], p[5])} c`,
        );
    let [x, y, startX, startY, controlX, controlY] = [0, 0, 0, 0, 0, 0];
    let command = "";
    let previous = "";
    for (let i = 0; ;) {
        const letter = /\s*([a-z])/iy;
        letter.lastIndex = i;
        const found = letter.exec(d);
        if (found) [command, i] = [found[1], letter.lastIndex];
        const lower = command.toLowerCase();
        const values: number[] = [];
        for (let j = 0; j < ARGUMENTS[lower]; j++) {
            const pattern =
                lower === "a" && (j === 3 || j === 4) ? FLAG : NUMBER;
            pattern.lastIndex = i;
            const value = pattern.exec(d);
            if (!value) return out.join("\n");
            values.push(+value[1]);
            i = pattern.lastIndex;
        }
        if (!found && !values.length) return out.join("\n");
        const [ox, oy] = command === lower ? [x, y] : [0, 0];
        const pairs = values.map((value, j) =>
            lower !== "a"
                ? value + (j % 2 ? oy : ox)
                : j < 5
                  ? value
                  : value + (j === 5 ? ox : oy),
        );
        const smooth = (kinds: string) =>
            kinds.includes(previous)
                ? [2 * x - controlX, 2 * y - controlY]
                : [x, y];
        let control = [x, y];
        switch (lower) {
            case "m":
                [x, y, startX, startY] = [...pairs, ...pairs];
                out.push(`${point(x, y)} m`);
                command = command === "m" ? "l" : "L";
                break;
            case "l":
            case "t":
            case "h":
            case "v": {
                const [nx, ny] =
                    lower === "h"
                        ? [values[0] + ox, y]
                        : lower === "v"
                          ? [x, values[0] + oy]
                          : pairs;
                if (lower === "t") {
                    control = smooth("qt");
                    curve(
                        x + ((control[0] - x) * 2) / 3,
                        y + ((control[1] - y) * 2) / 3,
                        nx + ((control[0] - nx) * 2) / 3,
                        ny + ((control[1] - ny) * 2) / 3,
                        nx,
                        ny,
                    );
                } else out.push(`${point(nx, ny)} l`);
                [x, y] = [nx, ny];
                break;
            }
            case "c":
            case "s": {
                const p = lower === "s" ? [...smooth("cs"), ...pairs] : pairs;
                curve(...p);
                control = [p[2], p[3]];
                [x, y] = [p[4], p[5]];
                break;
            }
            case "q": {
                const [qx, qy, nx, ny] = pairs;
                curve(
                    x + ((qx - x) * 2) / 3,
                    y + ((qy - y) * 2) / 3,
                    nx + ((qx - nx) * 2) / 3,
                    ny + ((qy - ny) * 2) / 3,
                    nx,
                    ny,
                );
                control = [qx, qy];
                [x, y] = [nx, ny];
                break;
            }
            case "a":
                arc([x, y, ...pairs], curve);
                [x, y] = pairs.slice(5);
                break;
            case "z":
                out.push("h");
                [x, y] = [startX, startY];
        }
        [controlX, controlY] = control;
        previous = lower;
    }
}

// A shape's outline as a path's data.
function outline(element: Element): string {
    const n = (name: string, initial = 0) => attribute(element, name, initial);
    switch (element.tagName) {
        case "path":
            return element.getAttribute("d") ?? "";
        case "rect": {
            const [x, y, w, h] = [n("x"), n("y"), n("width"), n("height")];
            const rx = Math.min(n("rx", n("ry")), w / 2);
            const ry = Math.min(n("ry", n("rx")), h / 2);
            if (!rx || !ry) return `M${x} ${y}H${x + w}V${y + h}H${x}Z`;
            const a = (px: number, py: number) =>
                `A${rx} ${ry} 0 0 1 ${px} ${py}`;
            return `M${x + rx} ${y}H${x + w - rx}${a(x + w, y + ry)}V${y + h - ry}${a(x + w - rx, y + h)}H${x + rx}${a(x, y + h - ry)}V${y + ry}${a(x + rx, y)}Z`;
        }
        case "circle":
        case "ellipse": {
            const [cx, cy] = [n("cx"), n("cy")];
            const rx = n(element.tagName === "circle" ? "r" : "rx");
            const ry = n(element.tagName === "circle" ? "r" : "ry");
            const a = `A${rx} ${ry} 0 1 0`;
            return `M${cx - rx} ${cy}${a} ${cx + rx} ${cy}${a} ${cx - rx} ${cy}Z`;
        }
        case "line":
            return `M${n("x1")} ${n("y1")}L${n("x2")} ${n("y2")}`;
    }
    return `M${element.getAttribute("points")}${element.tagName === "polygon" ? "Z" : ""}`;
}

const DRAWN = new Set([
    "g",
    "path",
    "rect",
    "circle",
    "ellipse",
    "line",
    "polyline",
    "polygon",
    "text",
    "image",
]);
// The codes of WinAnsiEncoding from 128 to 159; those left free, and those
// below 32, are given to the other characters of a font (see "Polices"
// in EXPORT.md).
const WIN = "€\0‚ƒ„…†‡ˆ‰Š‹Œ\0Ž\0\0‘’“”•–—˜™š›œ\0žŸ";
const FREE = [
    ...Array.from({ length: 31 }, (_, i) => i + 1),
    127,
    129,
    141,
    143,
    144,
    157,
];
const winAnsi = (char: string): number => {
    const code = char.codePointAt(0)!;
    if ((code >= 32 && code < 127) || (code >= 160 && code < 256)) return code;
    const index = WIN.indexOf(char);
    return index < 0 ? 0 : 128 + index;
};
// A name as PDF writes it.
const pdfName = (name: string): string =>
    [...new TextEncoder().encode(name)]
        .map((byte) =>
            /[A-Za-z0-9,+\-_.]/.test(String.fromCharCode(byte))
                ? String.fromCharCode(byte)
                : `#${byte.toString(16).padStart(2, "0")}`,
        )
        .join("");
const hex = (codes: number[], digits = 2): string =>
    codes.map((code) => code.toString(16).padStart(digits, "0")).join("");
const GENERIC: Record<string, string> = {
    "sans-serif": "Arial",
    "system-ui": "Arial",
    serif: "TimesNewRoman",
    monospace: "CourierNew",
};

interface Font {
    id: number;
    name: string;
    base: string;
    css: string;
    italic: boolean;
    codes: Map<string, number>;
    free: number[];
}

const zlib = async (data: string | Uint8Array<ArrayBuffer>) =>
    new Uint8Array(
        await new Response(
            new Blob([data])
                .stream()
                .pipeThrough(new CompressionStream("deflate")),
        ).arrayBuffer(),
    );

// The export's drawing, `mm` millimeters a pixel, as a PDF file, `dgo`
// attached to it.
export async function writePdf(
    root: SVGSVGElement,
    mm: number,
    dgo: Blob,
): Promise<Blob> {
    const objects: Promise<(string | Uint8Array<ArrayBuffer>)[]>[] = [];
    const add = (...parts: (string | Uint8Array<ArrayBuffer>)[]) =>
        objects.push(Promise.resolve(parts));
    const stream = (
        dictionary: string,
        data: string | Uint8Array<ArrayBuffer>,
        compress = true,
    ) =>
        objects.push(
            (compress
                ? zlib(data)
                : Promise.resolve(data as Uint8Array<ArrayBuffer>)
            ).then((bytes) => [
                `<<${dictionary}/Length ${bytes.length}${compress ? "/Filter/FlateDecode" : ""}>>stream\n`,
                bytes,
                "\nendstream",
            ]),
        );
    // An object written once all the others are known.
    const resolvers: ((parts: string[]) => void)[] = [];
    const later = () => {
        const id = objects.length + 1;
        objects.push(new Promise((resolve) => (resolvers[id] = resolve)));
        return id;
    };

    const [catalog, pages, page, resourcesId] = [
        later(),
        later(),
        later(),
        later(),
    ];
    const resources: Record<string, Map<string, [string, number]>> = {
        ExtGState: new Map(),
        Pattern: new Map(),
        Font: new Map(),
        XObject: new Map(),
    };
    // A resource's name, the object made once per key.
    const resource = (kind: string, key: string, make: () => number) => {
        const known = resources[kind];
        if (!known.has(key))
            known.set(key, [`${kind[0]}${known.size}`, make()]);
        return known.get(key)![0];
    };
    const byId = (url: string) =>
        root.querySelector(`[id="${url.slice(5, -1)}"]`);

    const shadings = new Map<string, [number, number | null] | null>();
    // A gradient as shadings, of its colors and of their opacities.
    const gradient = (url: string) => {
        if (shadings.has(url)) return shadings.get(url)!;
        const element = byId(url);
        const stops: [number, number[], number][] = [];
        element?.querySelectorAll("stop").forEach((stop) => {
            const offset = stop.getAttribute("offset") ?? "0";
            const color = stop.getAttribute("stop-color") ?? "#000000";
            stops.push([
                Math.min(
                    1,
                    Math.max(
                        stops.at(-1)?.[0] ?? 0,
                        parseFloat(offset) / (offset.endsWith("%") ? 100 : 1),
                    ),
                ),
                [1, 3, 5].map((i) => parseInt(color.slice(i, i + 2), 16) / 255),
                attribute(stop, "stop-opacity", 1),
            ]);
        });
        if (!element || !stops.length) {
            shadings.set(url, null);
            return null;
        }
        if (stops[0][0] > 0) stops.unshift([0, ...stops[0].slice(1)] as never);
        if (stops.at(-1)![0] < 1)
            stops.push([1, ...stops.at(-1)!.slice(1)] as never);
        const n = (name: string, initial = 0) =>
            attribute(element, name, initial);
        const [type, coords] =
            element.tagName === "linearGradient"
                ? [2, [n("x1"), n("y1"), n("x2", 1), n("y2")]]
                : [
                      3,
                      [
                          n("fx", n("cx", 0.5)),
                          n("fy", n("cy", 0.5)),
                          0,
                          n("cx", 0.5),
                          n("cy", 0.5),
                          n("r", 0.5),
                      ],
                  ];
        const shading = (
            space: string,
            values: (stop: (typeof stops)[number]) => number[],
        ) => {
            const pieces = stops
                .slice(1)
                .map(
                    (stop, i) =>
                        `<</FunctionType 2/Domain[0 1]/C0[${values(stops[i]).map(num).join(" ")}]/C1[${values(stop).map(num).join(" ")}]/N 1>>`,
                );
            const fn =
                pieces.length === 1
                    ? pieces[0]
                    : `<</FunctionType 3/Domain[0 1]/Functions[${pieces.join("")}]/Bounds[${stops
                          .slice(1, -1)
                          .map(([offset]) => num(offset))
                          .join(
                              " ",
                          )}]/Encode[${pieces.map(() => "0 1").join(" ")}]>>`;
            return add(
                `<</ShadingType ${type}/ColorSpace/${space}/Coords[${coords.map(num).join(" ")}]/Function${fn}/Extend[true true]>>`,
            );
        };
        const made: [number, number | null] = [
            shading("DeviceRGB", ([, color]) => color),
            stops.some(([, , opacity]) => opacity < 1)
                ? shading("DeviceGray", ([, , opacity]) => [opacity])
                : null,
        ];
        shadings.set(url, made);
        return made;
    };
    const HUGE = "[-99999 -99999 99999 99999]";
    // The graphics state of these opacities, and of a gradient's opacities
    // as a soft mask, in the user space where it is set.
    const state = (fill: number, stroke: number, mask: number | null) =>
        fill === 1 && stroke === 1 && mask === null
            ? ""
            : `/${resource("ExtGState", `${fill} ${stroke} ${mask}`, () =>
                  add(
                      `<</Type/ExtGState/ca ${num(fill)}/CA ${num(stroke)}${
                          mask === null
                              ? ""
                              : `/SMask<</Type/Mask/S/Luminosity/G ${stream(
                                    `/Type/XObject/Subtype/Form/BBox${HUGE}/Group<</S/Transparency/CS/DeviceGray>>/Resources<</Shading<</S ${mask} 0 R>>>>`,
                                    "/S sh",
                                )} 0 R>>`
                      }>>`,
                  ),
              )} gs`;

    // A paint's operators, fill's or stroke's; with the opacities of its
    // gradient, null if it paints nothing.
    const paint = (
        value: string | null,
        stroke: boolean,
        ctm: DOMMatrix,
    ): [string, number | null] | null => {
        if (!value || value === "none") return null;
        if (value.startsWith("#")) {
            const rgb = [1, 3, 5].map((i) =>
                num(parseInt(value.slice(i, i + 2), 16) / 255),
            );
            return [`${rgb.join(" ")} ${stroke ? "RG" : "rg"}`, null];
        }
        const shading = gradient(value);
        if (!shading) return null;
        const name = resource("Pattern", `${value} ${matrix(ctm)}`, () =>
            add(
                `<</Type/Pattern/PatternType 2/Shading ${shading[0]} 0 R/Matrix[${matrix(ctm)}]>>`,
            ),
        );
        return [
            stroke ? `/Pattern CS/${name} SCN` : `/Pattern cs/${name} scn`,
            shading[1],
        ];
    };

    // The state of what its attributes paint: colors, opacities, stroke;
    // whether it is filled and stroked, null if it paints nothing.
    const painted = (get: Attributes, ctm: DOMMatrix, out: string[]) => {
        const n = (name: string, initial = 0) => numeric(get, name, initial);
        const opacity = n("opacity", 1);
        const fill = paint(get("fill") ?? "#000000", false, ctm);
        // A stroke PDF would draw as thin as it can.
        const stroke =
            n("stroke-width", 1) < 0.001
                ? null
                : paint(get("stroke"), true, ctm);
        if (!fill && !stroke) return null;
        out.push(
            state(
                n("fill-opacity", 1) * opacity,
                n("stroke-opacity", 1) * opacity,
                fill?.[1] ?? stroke?.[1] ?? null,
            ),
        );
        if (fill) out.push(fill[0]);
        if (stroke) {
            const dashes = get("stroke-dasharray");
            out.push(
                stroke[0],
                `${num(n("stroke-width", 1))} w`,
                `${["butt", "round", "square"].indexOf(get("stroke-linecap") ?? "butt")} J`,
                `${["miter", "round", "bevel"].indexOf(get("stroke-linejoin") ?? "miter")} j`,
                `${num(n("stroke-miterlimit", 4))} M`,
            );
            if (dashes)
                out.push(
                    `[${dashes
                        .split(/[\s,]+/)
                        .map((dash) => num(+dash))
                        .join(" ")}] ${num(n("stroke-dashoffset"))} d`,
                );
        }
        return [!!fill, !!stroke] as const;
    };

    const fonts = new Map<string, Font[]>();
    const context = document.createElement("canvas").getContext("2d")!;
    // A character's font and code, in the family, weight and style of a
    // text, which the PDF names without embedding it.
    const encoded = (
        family: string,
        weight: string,
        style: string,
        char: string,
    ): [Font, number] => {
        const css = `${style} ${weight} 1000px ${family}`;
        const list = fonts.get(css) ?? [];
        fonts.set(css, list);
        for (const font of list) {
            const code = font.codes.get(char);
            if (code) return [font, code];
        }
        const code = winAnsi(char);
        let font = list.find((font) => code || font.free.length);
        if (!font) {
            const first = family.split(",")[0].replace(/["']/g, "").trim();
            const bold = +weight >= 600;
            const italic = style !== "normal";
            const id = later();
            const face = (bold ? "Bold" : "") + (italic ? "Italic" : "");
            font = {
                id,
                name: resource("Font", `${css} ${list.length}`, () => id),
                base: pdfName(
                    (GENERIC[first] ?? first).replace(/\s/g, "") +
                        (face ? `,${face}` : ""),
                ),
                css,
                italic,
                codes: new Map(),
                free: [...FREE],
            };
            list.push(font);
        }
        font.codes.set(char, code || font.free.shift()!);
        return [font, font.codes.get(char)!];
    };

    // A text, run by run, each at the place the browser lays it out.
    const text = (element: SVGTextElement, ctm: DOMMatrix, out: string[]) => {
        if (element.children.length)
            [...element.childNodes].forEach((node) => {
                if (node.nodeType === Node.TEXT_NODE)
                    node.replaceWith(
                        Object.assign(
                            document.createElementNS(
                                element.namespaceURI,
                                "tspan",
                            ),
                            { textContent: node.textContent },
                        ),
                    );
            });
        const preserve = element.getAttributeNS(XML, "space") === "preserve";
        const owners: SVGTextContentElement[] = element.children.length
            ? [...element.querySelectorAll("tspan")]
            : [element];
        for (const owner of owners) {
            const count = owner.getNumberOfChars();
            if (!count) continue;
            let content = owner.textContent!;
            if (!preserve) content = content.replace(/\s+/g, " ");
            while (content.length > count)
                content = content.startsWith(" ")
                    ? content.slice(1)
                    : content.slice(0, -1);
            const get = (name: string) =>
                owner.getAttribute(name) ?? element.getAttribute(name);
            const ops: string[] = [];
            const modes = painted(get, ctm, ops);
            if (!modes) continue;
            const { x, y } = owner.getStartPositionOfChar(0);
            const size = num(parseFloat(get("font-size") ?? "16"));
            const family = get("font-family") ?? "sans-serif";
            const weight = get("font-weight") ?? "400";
            const style = get("font-style") ?? "normal";
            let current: Font | null = null;
            let codes: number[] = [];
            const show = () => {
                if (codes.length) ops.push(`<${hex(codes)}> Tj`);
                codes = [];
            };
            ops.push(
                `BT ${modes[1] ? (modes[0] ? 2 : 1) : 0} Tr ${size} 0 0 -${size} ${num(x)} ${num(y)} Tm`,
            );
            for (const char of content) {
                const [font, code] = encoded(family, weight, style, char);
                if (font !== current) {
                    show();
                    ops.push(`/${font.name} 1 Tf`);
                    current = font;
                }
                codes.push(code);
            }
            show();
            out.push("q", ...ops, "ET", "Q");
        }
    };

    const pictures = new Map<string, [number, number, number]>();
    // An image as an image XObject, its transparency as a soft mask.
    const picture = async (url: string) => {
        const image = new Image();
        image.src = url;
        await image.decode().catch(() => {});
        const [w, h] = [image.naturalWidth, image.naturalHeight];
        if (!w || !h) return;
        const canvas = Object.assign(document.createElement("canvas"), {
            width: w,
            height: h,
        });
        const context = canvas.getContext("2d")!;
        context.drawImage(image, 0, 0);
        const { data } = context.getImageData(0, 0, w, h);
        const rgb = new Uint8Array(w * h * 3);
        const alpha = new Uint8Array(w * h);
        for (let i = 0; i < w * h; i++) {
            rgb.set(data.subarray(4 * i, 4 * i + 3), 3 * i);
            alpha[i] = data[4 * i + 3];
        }
        const image8 = `/Type/XObject/Subtype/Image/Width ${w}/Height ${h}/BitsPerComponent 8`;
        const mask = alpha.every((a) => a === 255)
            ? ""
            : `/SMask ${stream(`${image8}/ColorSpace/DeviceGray`, alpha)} 0 R`;
        pictures.set(url, [
            stream(`${image8}/ColorSpace/DeviceRGB${mask}`, rgb),
            w,
            h,
        ]);
    };
    for (const image of root.querySelectorAll("image")) {
        const url = image.getAttribute("xlink:href") ?? "";
        if (!pictures.has(url)) await picture(url);
    }

    const image = (element: Element, out: string[]) => {
        const known = pictures.get(element.getAttribute("xlink:href") ?? "");
        if (!known) return;
        const [id, iw, ih] = known;
        const [x, y, w, h] = ["x", "y", "width", "height"].map((name) =>
            attribute(element, name),
        );
        const [align, mode] = (
            element.getAttribute("preserveAspectRatio") ?? "xMidYMid meet"
        ).split(" ");
        let [dw, dh] = [w, h];
        if (align !== "none") {
            const scale = (mode === "slice" ? Math.max : Math.min)(
                w / iw,
                h / ih,
            );
            [dw, dh] = [iw * scale, ih * scale];
            if (mode === "slice")
                out.push(`${num(x)} ${num(y)} ${num(w)} ${num(h)} re W n`);
        }
        const share = (axis: string) =>
            align.includes(`${axis}Mid`)
                ? 0.5
                : align.includes(`${axis}Max`)
                  ? 1
                  : 0;
        const [dx, dy] = [x + (w - dw) * share("x"), y + (h - dh) * share("Y")];
        const opacity = attribute(element, "opacity", 1);
        out.push(
            state(opacity, opacity, null),
            `${num(dw)} 0 0 ${num(-dh)} ${num(dx)} ${num(dy + dh)} cm`,
            `/${resource("XObject", `image ${id}`, () => id)} Do`,
        );
    };

    const walk = (element: Element, ctm: DOMMatrix, out: string[]): void => {
        if (!DRAWN.has(element.tagName)) return;
        out.push("q");
        const local = (
            element as SVGGraphicsElement
        ).transform.baseVal.consolidate()?.matrix;
        if (local) {
            out.push(`${matrix(local)} cm`);
            ctm = ctm.multiply(local);
        }
        const clip = element.getAttribute("clip-path");
        const shapes = clip ? [...(byId(clip)?.children ?? [])] : [];
        if (shapes.length)
            out.push(
                ...shapes.map((shape) =>
                    pathOps(
                        outline(shape),
                        (
                            shape as SVGGraphicsElement
                        ).transform.baseVal.consolidate()?.matrix,
                    ),
                ),
                `${shapes[0].getAttribute("clip-rule") === "evenodd" ? "W*" : "W"} n`,
            );
        const opacity = attribute(element, "opacity", 1);
        if (element.tagName === "g" && opacity < 1) {
            const inside: string[] = [];
            [...element.children].forEach((child) =>
                walk(child, new DOMMatrix(), inside),
            );
            const form = stream(
                `/Type/XObject/Subtype/Form/BBox${HUGE}/Group<</S/Transparency>>/Resources ${resourcesId} 0 R`,
                inside.join("\n"),
            );
            out.push(
                state(opacity, opacity, null),
                `/${resource("XObject", `form ${form}`, () => form)} Do`,
            );
        } else if (element.tagName === "g")
            [...element.children].forEach((child) => walk(child, ctm, out));
        else if (element.tagName === "text")
            text(element as SVGTextElement, ctm, out);
        else if (element.tagName === "image") image(element, out);
        else {
            const ops: string[] = [];
            const modes = painted(
                (name) => element.getAttribute(name),
                ctm,
                ops,
            );
            if (modes) {
                const evenodd =
                    element.getAttribute("fill-rule") === "evenodd" ? "*" : "";
                out.push(
                    ...ops,
                    pathOps(outline(element)),
                    modes[0] ? (modes[1] ? `B${evenodd}` : `f${evenodd}`) : "S",
                );
            }
        }
        out.push("Q");
    };

    const connected = root.isConnected;
    if (!connected) document.body.append(root);
    const [vx, vy, vw, vh] = root
        .getAttribute("viewBox")!
        .split(" ")
        .map(Number);
    const pt = (mm * 72) / 25.4;
    const base = new DOMMatrix([pt, 0, 0, -pt, -vx * pt, (vy + vh) * pt]);
    const content = [`${matrix(base)} cm`];
    [...root.children].forEach((child) => walk(child, base, content));
    if (!connected) root.remove();
    const contents = stream("", content.join("\n"));

    for (const list of fonts.values())
        for (const font of list) {
            context.font = font.css;
            const widths = Array.from({ length: 255 }, () => 0);
            const differences: string[] = [];
            const unicode: string[] = [];
            font.codes.forEach((code, char) => {
                widths[code - 1] = Math.round(context.measureText(char).width);
                const point = char.codePointAt(0)!;
                if (code !== winAnsi(char))
                    differences.push(
                        `${code}/${point > 0xffff ? "u" : "uni"}${hex([point], point > 0xffff ? 5 : 4).toUpperCase()}`,
                    );
                unicode.push(
                    `<${hex([code])}><${hex(
                        [...Array(char.length)].map((_, i) =>
                            char.charCodeAt(i),
                        ),
                        4,
                    )}>`,
                );
            });
            const { fontBoundingBoxAscent, fontBoundingBoxDescent } =
                context.measureText("");
            const { base } = font;
            const descriptor = add(
                `<</Type/FontDescriptor/FontName/${base}/Flags ${font.italic ? 96 : 32}/FontBBox[-500 -300 1500 1100]/ItalicAngle ${font.italic ? -12 : 0}/Ascent ${Math.round(fontBoundingBoxAscent)}/Descent ${-Math.round(fontBoundingBoxDescent)}/CapHeight 700/StemV 80>>`,
            );
            const blocks: string[] = [];
            for (let i = 0; i < unicode.length; i += 100)
                blocks.push(
                    `${unicode.slice(i, i + 100).length} beginbfchar\n${unicode.slice(i, i + 100).join("\n")}\nendbfchar`,
                );
            const toUnicode = stream(
                "",
                `/CIDInit/ProcSet findresource begin 12 dict begin begincmap/CIDSystemInfo<</Registry(Adobe)/Ordering(UCS)/Supplement 0>>def/CMapName/Adobe-Identity-UCS def/CMapType 2 def\n1 begincodespacerange <00><FF> endcodespacerange\n${blocks.join("\n")}\nendcmap CMapName currentdict/CMap defineresource pop end end`,
            );
            resolvers[font.id]([
                `<</Type/Font/Subtype/TrueType/BaseFont/${base}/FirstChar 1/LastChar 255/Widths[${widths.join(" ")}]/Encoding<</Type/Encoding/BaseEncoding/WinAnsiEncoding/Differences[${differences.join(" ")}]>>/FontDescriptor ${descriptor} 0 R/ToUnicode ${toUnicode} 0 R>>`,
            ]);
        }

    const bytes = new Uint8Array(await dgo.arrayBuffer());
    const file = stream(
        `/Type/EmbeddedFile/Subtype/application#2Fgzip/Params<</Size ${bytes.length}>>`,
        bytes,
        false,
    );
    const spec = add(
        `<</Type/Filespec/F(figure.dgo)/UF(figure.dgo)/AFRelationship/Source/EF<</F ${file} 0 R>>>>`,
    );
    const info = add("<</Producer(DocGeo)>>");
    resolvers[catalog]([
        `<</Type/Catalog/Pages ${pages} 0 R/Names<</EmbeddedFiles<</Names[(figure.dgo)${spec} 0 R]>>>>/AF[${spec} 0 R]>>`,
    ]);
    resolvers[pages]([`<</Type/Pages/Kids[${page} 0 R]/Count 1>>`]);
    resolvers[page]([
        `<</Type/Page/Parent ${pages} 0 R/MediaBox[0 0 ${num(vw * pt)} ${num(vh * pt)}]/Resources ${resourcesId} 0 R/Contents ${contents} 0 R/Group<</S/Transparency/CS/DeviceRGB>>>>`,
    ]);
    resolvers[resourcesId]([
        `<<${Object.entries(resources)
            .map(
                ([kind, known]) =>
                    `/${kind}<<${[...known.values()].map(([name, id]) => `/${name} ${id} 0 R`).join("")}>>`,
            )
            .join("")}>>`,
    ]);

    const parts: (string | Uint8Array<ArrayBuffer>)[] = [
        "%PDF-1.7\n",
        new Uint8Array([37, 226, 227, 207, 211, 10]),
    ];
    let offset = 15;
    const offsets: number[] = [];
    for (const [index, body] of (await Promise.all(objects)).entries()) {
        offsets.push(offset);
        for (const part of [`${index + 1} 0 obj\n`, ...body, "\nendobj\n"]) {
            parts.push(part);
            offset += part.length;
        }
    }
    parts.push(
        `xref\n0 ${offsets.length + 1}\n0000000000 65535 f \n${offsets.map((o) => `${String(o).padStart(10, "0")} 00000 n \n`).join("")}trailer\n<</Size ${offsets.length + 1}/Root ${catalog} 0 R/Info ${info} 0 R>>\nstartxref\n${offset}\n%%EOF\n`,
    );
    return new Blob(parts, { type: "application/pdf" });
}

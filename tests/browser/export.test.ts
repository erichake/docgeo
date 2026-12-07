import { describe, expect, it } from "vitest";
import { importDgpFromUrl } from "../../src/dgp_importer";
import { describeDgo, dgoJson } from "../../src/dgo";
import {
    exportPdf,
    exportPng,
    exportSvg,
    idOf,
    lean,
    paint,
    paletted,
    readStyle,
    type ExportOptions,
} from "../../src/editor/export";
import { exportedFigure } from "../../src/editor/exported";
import { grayDrawing, grayed, luminance } from "../../src/editor/gray";
import { pathOps } from "../../src/editor/pdf";
import { PX_PER_MM } from "../../src/editor/print";
import { importGgbFromUrl } from "../../src/ggb_importer";
import { createConstruction, disposeFigures, figure } from "./figures";

disposeFigures();

// The SVG file of a figure, parsed.
const parsed = async (blob: Blob): Promise<Element> =>
    new DOMParser().parseFromString(await blob.text(), "image/svg+xml")
        .documentElement;

// A test figure, described.
async function describedFigure(name: string) {
    const c = createConstruction([800, 600]);
    await (name.endsWith(".ggb") ? importGgbFromUrl : importDgpFromUrl)(
        c,
        figure(name),
    );
    return describeDgo(c);
}

// The SVG file of a test figure, parsed, and the figure it was made of.
async function exported(name: string, options?: ExportOptions) {
    const described = await describedFigure(name);
    return {
        described,
        svg: await parsed(await exportSvg(described, options)),
    };
}

const viewBox = (svg: Element): number[] =>
    svg.getAttribute("viewBox")!.split(" ").map(Number);
// The thicknesses of its lines and the sizes of its texts.
const looks = (svg: Element): string[] =>
    [...svg.querySelectorAll("[stroke-width], [font-size]")]
        .map(
            (element) =>
                `${element.getAttribute("stroke-width")} ${element.getAttribute("font-size")}`,
        )
        .sort();

describe("SVG export for publishing", () => {
    it("draws texts, formulas and fields in SVG alone", async () => {
        const { svg } = await exported("panel.dgp");
        expect(svg.querySelector("parsererror")).toBeNull();
        expect(svg.querySelectorAll("foreignObject")).toHaveLength(0);
        expect(svg.querySelectorAll("[style], [class]")).toHaveLength(0);
        const texts = [...svg.querySelectorAll("text")].map(
            ({ textContent }) => textContent,
        );
        // Its panel's text, its field's value, its menu's choice.
        expect(texts).toContain("Rayon : 2,69 ;");
        expect(texts).toContain("45");
        expect(texts).toContain("Deux");
        // The formulas' glyphs, as paths.
        expect(
            [...svg.querySelectorAll("text")].some((text) =>
                text.getAttribute("font-family")?.includes("KaTeX"),
            ),
        ).toBe(false);
    });

    it("names each object's group after it, and keeps the figure", async () => {
        const { svg, described } = await exported("somme_geometrique.ggb");
        for (const name of ["poly1", "Ω"])
            expect(svg.querySelector(`g#${idOf(name)}`)).not.toBeNull();
        const dgo = svg.querySelector("metadata")!.firstElementChild!;
        expect(dgo.namespaceURI).toBe("urn:docgeo:dgo");
        const bytes = Uint8Array.from(atob(dgo.textContent!), (c) =>
            c.charCodeAt(0),
        );
        expect(await dgoJson(new Blob([bytes]))).toEqual(
            JSON.parse(JSON.stringify(described)),
        );
    });

    it("is framed on what the figure shows", async () => {
        const { svg } = await exported("texts.dgp");
        const [, , width, height] = svg
            .getAttribute("viewBox")!
            .split(" ")
            .map(Number);
        expect(width).toBeLessThan(800);
        expect(height).toBeLessThan(200);
    });

    it("paints its views' background colors only if asked", async () => {
        const described = {
            ...(await describedFigure("texts.dgp")),
            bg: "#c6e6f2",
        };
        const first = async (options: ExportOptions) =>
            (await parsed(await exportSvg(described, options))).querySelector(
                "metadata + *",
            )!;
        expect((await first({})).tagName).not.toBe("rect");
        const rect = await first({ background: true });
        expect(rect.tagName).toBe("rect");
        expect(rect.getAttribute("fill")).toBe("#c6e6f2");
        const svg = rect.parentElement!;
        expect(
            ["x", "y", "width", "height"].map((key) =>
                Number(rect.getAttribute(key)),
            ),
        ).toEqual(viewBox(svg));
        expect(
            (await first({ background: true, gray: true })).getAttribute(
                "fill",
            ),
        ).toBe("#e1e1e1");

        const two = await parsed(
            await exportSvg(
                {
                    ...described,
                    v: { ...described.v, cw: 0.5 },
                    vs: [{ o: [0, 0], u: 40, cw: 0.5, bg: "#ff0000" }],
                },
                { background: true },
            ),
        );
        expect(
            [...two.querySelectorAll("[clip-path] > rect:first-child")].map(
                (view) => view.getAttribute("fill"),
            ),
        ).toEqual(["#c6e6f2", "#ff0000"]);
    });
});

describe("SVG export's dimensions", () => {
    it("is as large as the screen shows it, a pixel being 0.75 pt", async () => {
        const { svg } = await exported("texts.dgp");
        const [, , width, height] = viewBox(svg);
        expect(svg.getAttribute("width")).toBe(
            `${Math.round((width / PX_PER_MM) * 100) / 100}mm`,
        );
        expect(svg.getAttribute("height")).toBe(
            `${Math.round((height / PX_PER_MM) * 100) / 100}mm`,
        );
    });

    it("zooms the figure to its width, its lines and texts as thick and large", async () => {
        const [small, large] = await Promise.all(
            [60, 150].map((width) => exported("3D/_Cube.dgp", { width })),
        );
        expect(small.svg.getAttribute("width")).toBe("60mm");
        expect(large.svg.getAttribute("width")).toBe("150mm");
        expect(viewBox(small.svg)[2]).toBeCloseTo(60 * PX_PER_MM, -0.5);
        expect(viewBox(large.svg)[2]).toBeCloseTo(150 * PX_PER_MM, -0.5);
        expect(looks(large.svg)).toEqual(looks(small.svg));
        expect(looks(small.svg).length).toBeGreaterThan(10);
    });

    it("keeps its texts whole, scaled with it when they make its width", async () => {
        const { svg } = await exported("texts.dgp", { width: 60 });
        expect(svg.getAttribute("width")).toBe("60mm");
        expect(viewBox(svg)[2]).toBeGreaterThan(690);
    });

    it("draws a unit of its coordinate system as long as asked", async () => {
        const svg = await parsed(
            await exportSvg(
                {
                    dgo: 1,
                    v: { o: [400, 300], u: 40, w: 800, h: 600, ax: 0 },
                    o: [
                        ["Pt", "A", [-1, 0]],
                        ["Pt", "B", [2, 0]],
                        ["Seg", "s", [0, 1]],
                    ],
                },
                { unit: 10 },
            ),
        );
        const [x1, , x2] = svg
            .querySelector("#s path")!
            .getAttribute("d")!
            .match(/-?[\d.]+/g)!
            .map(Number);
        const [, , width] = viewBox(svg);
        const mm = parseFloat(svg.getAttribute("width")!) / width;
        expect(Math.abs(x2 - x1) * mm).toBeCloseTo(30, 1);
    });
});

describe("SVG export's writing", () => {
    it("writes an object's name as Illustrator writes a layer's", () => {
        expect(idOf("A'")).toBe("A_x27_");
        expect(idOf("1a")).toBe("_x31_a");
        expect(idOf("P_1")).toBe("P_1");
        expect(idOf("Ω")).toBe("_x3A9_");
    });

    it("writes colors as SVG 1.1 reads them", () => {
        expect(paint("rgb(255, 0, 10)")).toEqual(["#ff000a", 1]);
        expect(paint("rgba(0, 0, 0, 0.5)")).toEqual(["#000000", 0.5]);
        expect(paint("color(srgb 1 0.5 0 / 0.25)")).toEqual(["#ff8000", 0.25]);
        expect(paint("rgba(0, 0, 0, 0)")).toBeNull();
        expect(paint("none")).toBeNull();
        expect(paint('url("#g")')).toEqual(["url(#g)", 1]);
    });

    it("keeps the points of a locus that make a visible difference", () => {
        const points = Array.from(
            { length: 1001 },
            (_, i) => `${i / 10} ${100 + 50 * Math.sin(i / 100)}`,
        );
        const d = lean(`M${points[0]}L${points.slice(1).join(" ")}`);
        const kept = d.match(/-?[\d.]+/g)!.length / 2;
        expect(kept).toBeLessThan(100);
        expect(kept).toBeGreaterThan(5);
        expect(lean("M0 0L1 0L2 0ZM5 5L5 6")).toBe("M0 0L2 0ZM5 5L5 6");
        expect(lean("M0.123456 0A1 1 0 0 1 2 2")).toBe("M0.12 0A1 1 0 0 1 2 2");
    });
});

// The colors an SVG file writes.
const colors = (svg: Element): string[] =>
    [...svg.querySelectorAll("[fill], [stroke], [stop-color]")].flatMap(
        (element) =>
            ["fill", "stroke", "stop-color"]
                .map((name) => element.getAttribute(name) ?? "")
                .filter((value) => value.startsWith("#")),
    );

describe("Grays", () => {
    it("are those of the colors' luminance", () => {
        expect(luminance(0, 0, 0)).toBe(0);
        expect(luminance(255, 255, 255)).toBe(255);
        expect(luminance(128, 128, 128)).toBe(128);
        expect(luminance(255, 0, 0)).toBe(127);
        expect(luminance(0, 0, 255)).toBe(76);
        expect(grayed("rgb(0, 255, 0)")).toBe("rgba(220, 220, 220, 1)");
        expect(grayed("rgba(255, 0, 0, 0.5)")).toBe("rgba(127, 127, 127, 0.5)");
        expect(grayed("color(srgb 0 0 1 / 0.25)")).toBe(
            "rgba(76, 76, 76, 0.25)",
        );
        expect(grayed("rgba(0, 0, 0, 0)")).toBeNull();
        expect(grayed('url("#g")')).toBeNull();
    });

    it("are written in the exported file, without any filter", async () => {
        const [color, gray] = await Promise.all(
            [false, true].map((gray) =>
                exported("somme_geometrique.ggb", { gray }),
            ),
        );
        const grays = colors(gray.svg);
        expect(grays.length).toBe(colors(color.svg).length);
        expect(colors(color.svg).some((c) => c[1] + c[2] !== c[3] + c[4])).toBe(
            true,
        );
        for (const c of grays) expect(c.slice(1, 3).repeat(3)).toBe(c.slice(1));
        expect(gray.svg.querySelectorAll("[filter]")).toHaveLength(0);
        expect(
            gray.svg.querySelectorAll("[fill-opacity], [stroke-opacity]")
                .length,
        ).toBe(
            color.svg.querySelectorAll("[fill-opacity], [stroke-opacity]")
                .length,
        );
    });

    it("are those of an image's pixels", async () => {
        const canvas = document.createElement("canvas");
        [canvas.width, canvas.height] = [2, 1];
        const context = canvas.getContext("2d")!;
        context.fillStyle = "#ff0000";
        context.fillRect(0, 0, 1, 1);
        context.fillStyle = "#0000ff";
        context.fillRect(1, 0, 1, 1);
        const svg = document.createElementNS(
            "http://www.w3.org/2000/svg",
            "svg",
        );
        const image = document.createElementNS(
            "http://www.w3.org/2000/svg",
            "image",
        );
        image.setAttribute("href", canvas.toDataURL());
        svg.append(image);
        document.body.append(svg);
        await grayDrawing(svg);
        svg.remove();
        const read = new Image();
        read.src = image.getAttribute("href")!;
        await read.decode();
        context.clearRect(0, 0, 2, 1);
        context.drawImage(read, 0, 0);
        const pixels = context.getImageData(0, 0, 2, 1).data;
        expect([...pixels]).toEqual([127, 127, 127, 255, 76, 76, 76, 255]);
    });
});

describe("Book style", () => {
    it("is read from a style file, what it holds rightly", () => {
        expect(readStyle({ font: "Georgia" })).toBeNull();
        expect(readStyle(null)).toBeNull();
        expect(
            readStyle({
                docgeo: "style",
                font: "Times New Roman, serif",
                text: 9,
                line: -1,
                point: "4",
                palette: ["#0070c0", "red", "#C00000"],
            }),
        ).toEqual({
            font: "Times New Roman, serif",
            text: 9,
            palette: ["#0070c0", "#C00000"],
        });
        expect(readStyle({ docgeo: "style", font: "a}b{" })).toEqual({});
    });

    it("replaces a color with the palette's nearest in hue", () => {
        const change = paletted(["#0070c0", "#c00000", "#000000"]);
        expect(change([35, 141, 227])).toEqual([0, 112, 192]);
        expect(change([180, 80, 80])).toEqual([192, 0, 0]);
        // A gray kept, a light color as light.
        expect(change([80, 80, 80])).toEqual([80, 80, 80]);
        const [r, g, b] = change([200, 220, 255]);
        expect(r).toBeGreaterThan(150);
        expect(b).toBeGreaterThan(g);
        expect(paletted(["#000000"])([255, 0, 0])).toEqual([0, 0, 0]);
    });

    it("draws the figure's usual texts, lines and points as large as it says", async () => {
        const figure = {
            dgo: 1 as const,
            v: { o: [400, 300], u: 40, w: 800, h: 600, ax: 0 },
            st: [{ sn: 1 }, { s: 8 }],
            o: [
                ["Pt", "A", [-1, 0], 0],
                ["Pt", "B", [2, 0]],
                ["Pt", "C", [0, 3]],
                ["Seg", "s", [0, 1]],
                ["Seg", "u", [1, 2]],
                ["Line", "d", [1, 2]],
                ["Seg", "t", [0, 2], 1],
            ],
        };
        const svg = await parsed(
            await exportSvg(figure, {
                style: {
                    font: "Georgia",
                    text: 9,
                    line: 0.75,
                    point: 3,
                    palette: ["#c00000"],
                },
            }),
        );
        const width = (name: string) =>
            +(
                svg
                    .querySelector(`#${name} path`)!
                    .getAttribute("stroke-width") ?? 1
            );
        expect(svg.querySelector("#s path")!.getAttribute("d")).toMatch(/^M/);
        expect(width("s")).toBe(1);
        // The figure's most frequent thickness, a segment's, as asked.
        expect(width("d")).toBe(0.5);
        expect(width("t")).toBe(2);
        expect(+svg.querySelector("#B circle")!.getAttribute("r")!).toBe(2);
        const name = svg.querySelector("#A text")!;
        expect(name.getAttribute("font-family")).toBe("Georgia");
        expect(+name.getAttribute("font-size")!).toBe(12);
        expect(svg.querySelector("#s [stroke]")!.getAttribute("stroke")).toBe(
            "#c00000",
        );
    });
});

// A PDF file's bytes as characters, and its streams' contents.
async function pdfFile(blob: Blob) {
    const bytes = new Uint8Array(await blob.arrayBuffer());
    const file = String.fromCharCode(...bytes);
    const streams = [
        ...file.matchAll(/<<([^\n]*)\/Length (\d+)([^\n]*)>>stream\n/g),
    ].map((match) => {
        const data = bytes
            .slice(match.index + match[0].length)
            .slice(0, +match[2]);
        return { dictionary: match[1] + match[3], data };
    });
    const inflated = await Promise.all(
        streams
            .filter(({ dictionary }) => dictionary.includes("/FlateDecode"))
            .map(async ({ data }) =>
                new Response(
                    new Blob([data])
                        .stream()
                        .pipeThrough(new DecompressionStream("deflate")),
                ).text(),
            ),
    );
    return { file, streams, inflated };
}

describe("PDF export", () => {
    it("writes a path's commands as PDF's", () => {
        expect(pathOps("M0 0h10v5H0z")).toBe("0 0 m\n10 0 l\n10 5 l\n0 5 l\nh");
        expect(pathOps("M0 0Q3 3 6 0")).toBe("0 0 m\n2 2 4 2 6 0 c");
        expect(pathOps("M0 0C0 1 1 1 1 0s1 -1 1 0")).toBe(
            "0 0 m\n0 1 1 1 1 0 c\n1 -1 2 -1 2 0 c",
        );
        // A half circle, its flags written without spaces, from its end.
        const arc = pathOps("M2 0m-2 0a5 5 0 0110 0").split("\n");
        expect(arc).toHaveLength(4);
        expect(arc[2]).toMatch(/ 5 -5 c$/);
        expect(arc[3]).toMatch(/ 10 0 c$/);
        expect(pathOps("M0 0L1 0", new DOMMatrix([2, 0, 0, 2, 5, 5]))).toBe(
            "5 5 m\n7 5 l",
        );
    });

    it("draws the figure, its texts in the fonts they name, its .dgo attached", async () => {
        const described = await describedFigure("somme_geometrique.ggb");
        const { file, streams, inflated } = await pdfFile(
            await exportPdf(described),
        );
        expect(file.startsWith("%PDF-1.7\n")).toBe(true);
        const xref = file.lastIndexOf("\nxref\n") + 1;
        expect(parseInt(file.slice(file.lastIndexOf("startxref") + 10))).toBe(
            xref,
        );
        const offsets = [...file.slice(xref).matchAll(/(\d{10}) 00000 n/g)];
        expect(offsets.length).toBeGreaterThan(10);
        offsets.forEach(([, offset], i) =>
            expect(file.startsWith(`${i + 1} 0 obj\n`, +offset)).toBe(true),
        );
        // Its labels in Verdana, Ω beyond WinAnsiEncoding named in it.
        expect(file).toMatch(/\/BaseFont\/Verdana\//);
        expect(file).toMatch(/\/Differences\[\d+\/uni03A9\]/);
        expect(inflated.some((content) => content.includes("> Tj"))).toBe(true);
        const dgo = streams.find(({ dictionary }) =>
            dictionary.startsWith("/Type/EmbeddedFile"),
        )!;
        expect(await dgoJson(new Blob([dgo.data]))).toEqual(
            JSON.parse(JSON.stringify(described)),
        );
    });

    it("paints gradients as shadings, their opacities as soft masks", async () => {
        const { file } = await pdfFile(
            await exportPdf(await describedFigure("_Cube7.dgp")),
        );
        expect(file).toMatch(/\/ShadingType 2\/ColorSpace\/DeviceRGB/);
        expect(file).toMatch(/\/SMask<<\/Type\/Mask\/S\/Luminosity/);
    });
});

// The chunks of a PNG file, by type.
async function pngChunks(blob: Blob) {
    const bytes = new Uint8Array(await blob.arrayBuffer());
    const view = new DataView(bytes.buffer);
    const chunks = new Map<string, Uint8Array[]>();
    for (let at = 8, end; at < bytes.length; at = end) {
        end = at + 12 + view.getUint32(at);
        const type = String.fromCharCode(...bytes.subarray(at + 4, at + 8));
        chunks.set(type, [
            ...(chunks.get(type) ?? []),
            bytes.subarray(at + 8, end - 4),
        ]);
    }
    return chunks;
}

describe("PNG export", () => {
    it("draws the figure at its resolution, its .dgo in a text chunk", async () => {
        const described = await describedFigure("panel.dgp");
        const svg = await parsed(await exportSvg(described, { width: 80 }));
        const png = await exportPng(described, { width: 80, dpi: 150 });
        const chunks = await pngChunks(png);
        const ihdr = new DataView(chunks.get("IHDR")![0].slice().buffer);
        const pixels = Math.round((80 / 25.4) * 150);
        expect(ihdr.getUint32(0)).toBe(pixels);
        const [, , w, h] = viewBox(svg);
        expect(ihdr.getUint32(4)).toBeCloseTo((pixels * h) / w, -0.5);
        const phys = new DataView(chunks.get("pHYs")![0].slice().buffer);
        expect(chunks.get("pHYs")).toHaveLength(1);
        expect(phys.getUint32(0)).toBe(Math.round(150 / 0.0254));
        expect(phys.getUint8(8)).toBe(1);
        const text = String.fromCharCode(...chunks.get("tEXt")![0]);
        expect(text.startsWith("docgeo:dgo\0")).toBe(true);
        const bytes = Uint8Array.from(atob(text.slice(11)), (c) =>
            c.charCodeAt(0),
        );
        expect(await dgoJson(new Blob([bytes]))).toEqual(
            JSON.parse(JSON.stringify(described)),
        );
        // Decoded, its chunks sound, drawn on a transparent background.
        const image = await createImageBitmap(png);
        const canvas = new OffscreenCanvas(image.width, image.height);
        const context = canvas.getContext("2d")!;
        context.drawImage(image, 0, 0);
        const { data } = context.getImageData(0, 0, image.width, image.height);
        const opaque = data.filter((_, i) => i % 4 === 3 && data[i] > 0);
        expect(opaque.length).toBeGreaterThan(1000);
        expect(opaque.length).toBeLessThan(data.length / 4);
    });
});

describe("Exported files opened", () => {
    it("give back the figure they were made of", async () => {
        const described = await describedFigure("somme_geometrique.ggb");
        const json = JSON.parse(JSON.stringify(described));
        for (const [write, name] of [
            [exportSvg, "figure.svg"],
            [exportPdf, "figure.pdf"],
            [exportPng, "figure.png"],
        ] as const) {
            const file = (await exportedFigure(
                new File([await write(described)], name),
            ))!;
            expect(file.name).toBe("figure.dgo");
            expect(await dgoJson(file)).toEqual(json);
        }
    });

    it("are refused if they hold no figure", async () => {
        expect(
            await exportedFigure(new File(["<svg/>"], "image.svg")),
        ).toBeNull();
    });
});

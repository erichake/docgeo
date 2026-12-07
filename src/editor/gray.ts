// A drawing in grays, for the print and the export, or in a book's palette:
// see EXPORT.md. Without dom.ts: loaded on demand, it would split the
// player's chunk that holds it.

const COLORS = [
    "fill",
    "stroke",
    "stop-color",
    "color",
    "background-color",
    ...["top", "right", "bottom", "left"].map((side) => `border-${side}-color`),
];
const NUMBER = /-?(?:\d+\.?\d*|\.\d+)(?:e[-+]?\d+)?/gi;

const LINEAR = Float64Array.from({ length: 256 }, (_, c) =>
    (c /= 255) <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4,
);

// The sRGB gray of the color's relative luminance.
export function luminance(r: number, g: number, b: number): number {
    const y =
        0.2126 * LINEAR[Math.round(r)] +
        0.7152 * LINEAR[Math.round(g)] +
        0.0722 * LINEAR[Math.round(b)];
    return Math.round(
        255 * (y <= 0.0031308 ? 12.92 * y : 1.055 * y ** (1 / 2.4) - 0.055),
    );
}

// A color's channels, from 0 to 255, changed.
export type Recolor = (rgb: number[]) => number[];

const toGray: Recolor = ([r, g, b]) => Array(3).fill(luminance(r, g, b));

// A computed color changed, as its gray by default, its opacity kept; null
// if it is no color or transparent.
export function grayed(value: string, change = toGray): string | null {
    if (!/^(rgb|color)/.test(value)) return null;
    const scale = value.startsWith("color(") ? 255 : 1;
    const [r, g, b, alpha = 1] = value.match(NUMBER)!.map(Number);
    if (!alpha) return null;
    return `rgba(${change([r * scale, g * scale, b * scale]).join(", ")}, ${alpha})`;
}

// An image's pixels as their grays, in a PNG; null if it can't be read.
async function grayImage(url: string): Promise<string | null> {
    const blob = await fetch(url)
        .then((response) => response.blob())
        .catch(() => null);
    if (!blob) return null;
    const image = new Image();
    image.src = URL.createObjectURL(blob);
    const loaded = await image.decode().then(
        () => true,
        () => false,
    );
    URL.revokeObjectURL(image.src);
    if (!loaded) return null;
    const canvas = document.createElement("canvas");
    canvas.width = image.naturalWidth || 300;
    canvas.height = image.naturalHeight || 150;
    const context = canvas.getContext("2d")!;
    context.drawImage(image, 0, 0, canvas.width, canvas.height);
    const pixels = context.getImageData(0, 0, canvas.width, canvas.height);
    const { data } = pixels;
    for (let i = 0; i < data.length; i += 4)
        data[i] =
            data[i + 1] =
            data[i + 2] =
                luminance(data[i], data[i + 1], data[i + 2]);
    context.putImageData(pixels, 0, 0);
    return canvas.toDataURL("image/png");
}

// The drawing shown, its colors and those of its images written as their
// grays of the same luminance, without any filter, its opacities kept; or
// its colors alone changed.
export async function grayDrawing(
    svg: SVGSVGElement,
    change = toGray,
): Promise<void> {
    const elements = [svg, ...svg.querySelectorAll("*")];
    // All read before any is written, which would change what the others
    // inherit.
    elements
        .map((element) => {
            const style = getComputedStyle(element);
            return COLORS.flatMap((name) => {
                const gray = grayed(style.getPropertyValue(name), change);
                return gray
                    ? [
                          () =>
                              (element as SVGElement).style.setProperty(
                                  name,
                                  gray,
                              ),
                      ]
                    : [];
            });
        })
        .flat()
        .forEach((write) => write());
    if (change !== toGray) return;
    await Promise.all(
        [...svg.querySelectorAll("image")].map(async (image) => {
            const url = await grayImage(image.getAttribute("href") ?? "");
            if (url) image.setAttribute("href", url);
        }),
    );
}

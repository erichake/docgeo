// A woff font's TrueType outlines, to write the formulas of an export as
// paths (see EXPORT.md).

export interface Font {
    unitsPerEm: number;
    // The glyph of a character, 0 if the font has none.
    glyph(codePoint: number): number;
    // Its contours, in the font's units, y upwards.
    contours(glyph: number): Point[][];
}

interface Point {
    x: number;
    y: number;
    on: boolean;
}

const inflate = async (data: Uint8Array<ArrayBuffer>): Promise<DataView> =>
    new DataView(
        await new Response(
            new Blob([data])
                .stream()
                .pipeThrough(new DecompressionStream("deflate")),
        ).arrayBuffer(),
    );

export async function readWoff(buffer: ArrayBuffer): Promise<Font> {
    const file = new DataView(buffer);
    const tables: Record<string, DataView> = {};
    for (let i = 0; i < file.getUint16(12); i++) {
        const entry = 44 + 20 * i;
        const tag = String.fromCharCode(...new Uint8Array(buffer, entry, 4));
        if (!["head", "cmap", "loca", "glyf"].includes(tag)) continue;
        const offset = file.getUint32(entry + 4);
        const length = file.getUint32(entry + 8);
        tables[tag] =
            length < file.getUint32(entry + 12)
                ? await inflate(new Uint8Array(buffer, offset, length))
                : new DataView(buffer, offset, length);
    }
    const { head, cmap, loca, glyf } = tables;
    const offset = head.getInt16(50)
        ? (glyph: number) => loca.getUint32(4 * glyph)
        : (glyph: number) => 2 * loca.getUint16(2 * glyph);

    // KaTeX's have a table of format 4 alone, and simple glyphs only.
    let format4 = 0;
    for (let i = 0; i < cmap.getUint16(2); i++) {
        const table = cmap.getUint32(8 + 8 * i);
        if (cmap.getUint16(table) === 4) format4 = table;
    }
    const glyph = (code: number): number => {
        const segments = cmap.getUint16(format4 + 6);
        const ends = format4 + 14;
        for (let i = 0; i < segments; i += 2) {
            if (code > cmap.getUint16(ends + i)) continue;
            const start = cmap.getUint16(ends + segments + 2 + i);
            if (code < start) return 0;
            const delta = cmap.getInt16(ends + 2 * segments + 2 + i);
            const range = ends + 3 * segments + 2 + i;
            const shift = cmap.getUint16(range);
            if (!shift) return (code + delta) & 0xffff;
            const index = cmap.getUint16(range + shift + 2 * (code - start));
            return index && (index + delta) & 0xffff;
        }
        return 0;
    };

    const contours = (index: number): Point[][] => {
        let p = offset(index);
        if (p === offset(index + 1)) return [];
        const count = glyf.getInt16(p);
        p += 10;
        const ends: number[] = [];
        for (let i = 0; i < count; i++, p += 2) ends.push(glyf.getUint16(p));
        p += 2 + glyf.getUint16(p);
        const flags: number[] = [];
        const points = count ? ends[count - 1] + 1 : 0;
        while (flags.length < points) {
            const flag = glyf.getUint8(p++);
            flags.push(flag);
            if (flag & 8)
                for (let repeat = glyf.getUint8(p++); repeat > 0; repeat--)
                    flags.push(flag);
        }
        // Each coordinate a byte, signed by the flag, or the same as the
        // previous one, or a word.
        const read = (byte: number, same: number): number[] => {
            let value = 0;
            return flags.map((flag) => {
                if (flag & byte) {
                    const delta = glyf.getUint8(p++);
                    value += flag & same ? delta : -delta;
                } else if (!(flag & same)) {
                    value += glyf.getInt16(p);
                    p += 2;
                }
                return value;
            });
        };
        const xs = read(2, 16);
        const ys = read(4, 32);
        return ends.map((end, k) => {
            const contour: Point[] = [];
            for (let i = k ? ends[k - 1] + 1 : 0; i <= end; i++)
                contour.push({ x: xs[i], y: ys[i], on: !!(flags[i] & 1) });
            return contour;
        });
    };

    return { unitsPerEm: head.getUint16(18), glyph, contours };
}

// The glyph of a character drawn from (x, y), on its baseline, at this size;
// null if the font has none.
export function glyphPath(
    font: Font,
    codePoint: number,
    x: number,
    y: number,
    size: number,
): string | null {
    const index = font.glyph(codePoint);
    if (!index) return null;
    const scale = size / font.unitsPerEm;
    const at = ({ x: u, y: v }: { x: number; y: number }): string =>
        `${round(x + u * scale)} ${round(y - v * scale)}`;
    const middle = (a: Point, b: Point): Point => ({
        x: (a.x + b.x) / 2,
        y: (a.y + b.y) / 2,
        on: true,
    });
    return font
        .contours(index)
        .filter((contour) => contour.length)
        .map((contour) => {
            const first = contour.findIndex(({ on }) => on);
            const start =
                first < 0
                    ? middle(contour.at(-1)!, contour[0])
                    : contour[first];
            const rest =
                first < 0
                    ? contour
                    : [...contour.slice(first + 1), ...contour.slice(0, first)];
            let d = `M${at(start)}`;
            let control: Point | null = null;
            for (const point of [...rest, start]) {
                if (!point.on) {
                    if (control)
                        d += `Q${at(control)} ${at(middle(control, point))}`;
                    control = point;
                } else {
                    d += control
                        ? `Q${at(control)} ${at(point)}`
                        : `L${at(point)}`;
                    control = null;
                }
            }
            return `${d}Z`;
        })
        .join("");
}

export const round = (value: number): number => Math.round(value * 100) / 100;

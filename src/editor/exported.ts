const PDF_DGO =
    /\/Type\/EmbeddedFile\/Subtype\/application#2Fgzip\/Params<<\/Size \d+>>\/Length (\d+)>>stream\n/;
const PNG_DGO = "tEXtdocgeo:dgo\0";

const decoded = (base64: string): Uint8Array<ArrayBuffer> =>
    Uint8Array.from(atob(base64.replace(/\s/g, "")), (c) => c.charCodeAt(0));

// The .dgo file of a figure exported in SVG, PDF or PNG, where the export
// writes it (see EXPORT.md, decisions 5, 9 and 11), if it holds one.
export async function exportedFigure(file: File): Promise<File | null> {
    const bytes = new Uint8Array(await file.arrayBuffer());
    // A character a byte.
    const text = new TextDecoder("latin1").decode(bytes);
    let dgo: Uint8Array<ArrayBuffer> | undefined;
    const svg = /<docgeo:dgo[^>]*>([^<]*)</.exec(text);
    const pdf = PDF_DGO.exec(text);
    const png = text.indexOf(PNG_DGO);
    if (svg) dgo = decoded(svg[1]);
    else if (pdf) {
        const start = pdf.index + pdf[0].length;
        dgo = bytes.slice(start, start + +pdf[1]);
    } else if (png > 4) {
        const length = new DataView(bytes.buffer).getUint32(png - 4);
        dgo = decoded(text.slice(png + PNG_DGO.length, png + 4 + length));
    }
    return dgo ? new File([dgo], file.name.replace(/\.[^.]*$/, ".dgo")) : null;
}

import { $, type DOMElement } from "../dom";

export type Picture = { url: string; image: HTMLImageElement };

const decoded = async (url: string): Promise<Picture | null> => {
    const image = new Image();
    image.src = url;
    const valid = await image.decode().then(
        () => /^data:image\/(?:png|jpeg|gif|webp|svg\+xml);base64,/.test(url),
        () => false,
    );
    return valid ? { url, image } : null;
};

const dataUrl = (file: Blob): Promise<string> =>
    new Promise((resolve) => {
        const reader = new FileReader();
        reader.onload = () => resolve(reader.result as string);
        reader.readAsDataURL(file);
    });

// A file input for the images a figure saves (see IMAGE_URL in dgo.ts):
// `read` gets the chosen one as a data URL with its picture, or null for
// any other file, which can still be chosen.
export function imageFileInput(
    read: (picture: Picture | null) => void,
): DOMElement {
    const input = $.create("input")
        .att("type", "file")
        .att(
            "accept",
            "image/png,image/jpeg,image/gif,image/webp,image/svg+xml",
        );
    input.on(
        "change",
        async () => {
            const field = input.dom() as HTMLInputElement;
            const file = field.files![0];
            field.value = "";
            read(await decoded(await dataUrl(file)));
        },
        false,
    );
    return input;
}

// A pasted image, a screen capture often, which the figure's file keeps:
// at most this many pixels wide or high, in the lightest of PNG, JPEG if
// it is opaque, and its own file if not reduced; a drawing (SVG) as it is.
const PASTED_SIDE = 1600;
export async function pastedImage(file: Blob): Promise<Picture | null> {
    const picture = await decoded(await dataUrl(file));
    if (!picture || file.type === "image/svg+xml") return picture;
    const { url, image } = picture;
    const scale = Math.min(
        1,
        PASTED_SIDE / Math.max(image.naturalWidth, image.naturalHeight),
    );
    const [width, height] = [image.naturalWidth, image.naturalHeight].map(
        (side) => Math.max(1, Math.round(side * scale)),
    );
    const canvas = $.create("canvas")
        .att("width", width)
        .att("height", height)
        .dom() as HTMLCanvasElement;
    const context = canvas.getContext("2d")!;
    context.drawImage(image, 0, 0, width, height);
    const opaque = context
        .getImageData(0, 0, width, height)
        .data.every((value, index) => index % 4 < 3 || value === 255);
    const lightest = [
        canvas.toDataURL("image/png"),
        ...(opaque ? [canvas.toDataURL("image/jpeg", 0.9)] : []),
        ...(scale === 1 ? [url] : []),
    ].reduce((best, other) => (other.length < best.length ? other : best));
    return lightest === url ? picture : decoded(lightest);
}

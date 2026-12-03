import { fetchFigure } from "../figure_url";
import type { Vec2 } from "../vec";

// What the clipboard holds that a frame of the figure shows (see the
// closed list of panel_object.ts): a DocGeo figure, by the code "Embed in
// a web page…" copies or its link, its reader's parameters before `url=`
// kept, or a YouTube, Vimeo, apps.education.fr PeerTube or Canal-U video, by its link or its site's code, its
// address rebuilt from what it shows. Its size is its frame's.
export type Pasted =
    | { figure: true; query: string; url: string; size: Vec2 }
    | { figure: false; src: string; size: Vec2 };

const READER = /\/(?:index|editor)\.html\?(.*)$/;
const YOUTUBE =
    /^https:\/\/(?:(?:www\.|m\.)?youtube(?:-nocookie)?\.com\/(?:embed\/|shorts\/|live\/|watch\?(?:.*&)?v=)|youtu\.be\/)([\w-]{11})(.*)$/;
const START = /[?&](?:t|start)=(\d+h)?(\d+m)?(\d+)?s?(?:&|$)/;
const VIMEO =
    /^https:\/\/(?:player\.)?vimeo\.com\/(?:video\/)?(\d+)(?:\/(\w+))?(?:.*[?&]h=(\w+))?/;
const TUBE =
    /^(https:\/\/tube-[a-z\d-]+\.apps\.education\.fr)\/(?:w|videos\/(?:watch|embed))\/([\w-]{20,36})(.*)$/;
// Canal-U's pages don't name their video's number: only its player does.
const CANAL =
    /^https:\/\/(?:www\.)?canal-u\.tv\/(?:chaines\/[^/?#]+\/)?embed\/(\d+)(.*)$/;
const VIDEO: Vec2 = [560, 315];

export function pastedFrame(text: string): Pasted | null {
    const frame = new DOMParser()
        .parseFromString(text, "text/html")
        .querySelector("iframe");
    const address = (frame?.getAttribute("src") ?? text).trim();
    const sized = [frame?.getAttribute("width"), frame?.getAttribute("height")]
        .map(Number)
        .every((side) => side > 0);
    const reader = READER.exec(address)?.[1];
    if (reader !== undefined) {
        const at = /(?:^|&)url=/.exec(reader);
        if (!at) return null;
        const kept = reader
            .slice(0, at.index)
            .split("&")
            .filter((parameter) =>
                /^(?:fit(?:=.*)?|nobar|noedit)$/.test(parameter),
            );
        const fit = kept.find((parameter) => parameter.startsWith("fit"));
        const [w, h] = (fit?.slice(4).split(",") ?? []).map(Number);
        return {
            figure: true,
            query: `index.html?${(fit ? kept : ["fit", ...kept]).join("&")}`,
            url: reader.slice(at.index + at[0].length),
            size: w > 0 && h > 0 ? [w, h] : [400, 300],
        };
    }
    const size: Vec2 = sized
        ? [
              Number(frame!.getAttribute("width")),
              Number(frame!.getAttribute("height")),
          ]
        : VIDEO;
    const seconds = (query: string): number => {
        const [, h, m, s] = START.exec(query) ?? [];
        return (
            (parseInt(h ?? "0") * 60 + parseInt(m ?? "0")) * 60 + Number(s ?? 0)
        );
    };
    const youtube = YOUTUBE.exec(address);
    if (youtube) {
        const start = seconds(youtube[2]);
        return {
            figure: false,
            src: `https://www.youtube-nocookie.com/embed/${youtube[1]}${start ? `?start=${start}` : ""}`,
            size,
        };
    }
    const tube = TUBE.exec(address);
    if (tube) {
        const start = seconds(tube[3]);
        return {
            figure: false,
            src: `${tube[1]}/videos/embed/${tube[2]}?${start ? `start=${start}&` : ""}p2p=0`,
            size,
        };
    }
    const canal = CANAL.exec(address);
    if (canal) {
        const start = seconds(canal[2]);
        return {
            figure: false,
            src: `https://www.canal-u.tv/embed/${canal[1]}${start ? `?t=${start}` : ""}`,
            size,
        };
    }
    const vimeo = VIMEO.exec(address);
    if (vimeo) {
        const hash = vimeo[2] ?? vimeo[3];
        return {
            figure: false,
            src: `https://player.vimeo.com/video/${vimeo[1]}?${hash ? `h=${hash}&` : ""}dnt=1`,
            size,
        };
    }
    return null;
}

const escaped = (text: string): string =>
    text.replace(/&/g, "&amp;").replace(/"/g, "&quot;");

// The panel's HTML: the frame, linked to the figure's file or holding it,
// fetched now, in base 64.
export async function frameHtml(
    pasted: Pasted,
    embedded: boolean,
): Promise<string> {
    if (!pasted.figure) return `<iframe src="${escaped(pasted.src)}"></iframe>`;
    if (!embedded)
        return `<iframe src="${escaped(`${pasted.query}&url=${pasted.url}`)}"></iframe>`;
    const file = await fetchFigure(pasted.url);
    let binary = "";
    new Uint8Array(await file.arrayBuffer()).forEach(
        (byte) => (binary += String.fromCharCode(byte)),
    );
    return `<iframe src="${escaped(pasted.query)}" data-figure="${btoa(binary)}"></iframe>`;
}

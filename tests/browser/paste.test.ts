import { describe, expect, it } from "vitest";
import { frameHtml, pastedFrame } from "../../src/editor/paste";

describe("Pasted frames", () => {
    it("read DocGeo's code and links, keeping the reader's parameters", async () => {
        const code =
            '<center><iframe src="https://x.org/docgeo/index.html?fit=548,470,88,72,729.43,97.24,37.4&amp;nobar&amp;url=https://y.org/a.dgo?dl=1&amp;b=2" style="width:548px;aspect-ratio:548/470" allow="fullscreen"></iframe></center>';
        const pasted = pastedFrame(code)!;
        expect(pasted).toEqual({
            figure: true,
            query: "index.html?fit=548,470,88,72,729.43,97.24,37.4&nobar",
            url: "https://y.org/a.dgo?dl=1&b=2",
            size: [548, 470],
        });
        expect(await frameHtml(pasted, false)).toBe(
            '<iframe src="index.html?fit=548,470,88,72,729.43,97.24,37.4&amp;nobar&amp;url=https://y.org/a.dgo?dl=1&amp;b=2"></iframe>',
        );
        expect(
            pastedFrame(
                "https://x.org/editor.html?embed&url=https://y.org/a.dgo",
            ),
        ).toEqual({
            figure: true,
            query: "index.html?fit",
            url: "https://y.org/a.dgo",
            size: [400, 300],
        });
        expect(pastedFrame("https://x.org/index.html?fit")).toBeNull();
    });

    it("rebuild YouTube's and Vimeo's addresses", () => {
        const src = (text: string) =>
            (pastedFrame(text) as { src: string } | null)?.src;
        expect(src("https://youtu.be/dQw4w9WgXcQ?si=abc&t=1m30s")).toBe(
            "https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ?start=90",
        );
        expect(
            src("https://www.youtube.com/watch?app=desktop&v=dQw4w9WgXcQ"),
        ).toBe("https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ");
        expect(
            pastedFrame(
                '<iframe width="640" height="360" src="https://www.youtube.com/embed/dQw4w9WgXcQ?si=x" allowfullscreen></iframe>',
            ),
        ).toEqual({
            figure: false,
            src: "https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ",
            size: [640, 360],
        });
        expect(src("https://vimeo.com/76979871")).toBe(
            "https://player.vimeo.com/video/76979871?dnt=1",
        );
        expect(src("https://vimeo.com/76979871/8272103f6e")).toBe(
            "https://player.vimeo.com/video/76979871?h=8272103f6e&dnt=1",
        );
        expect(
            src(
                '<iframe src="https://player.vimeo.com/video/76979871?h=8272103f6e&amp;badge=0"></iframe>',
            ),
        ).toBe("https://player.vimeo.com/video/76979871?h=8272103f6e&dnt=1");
        expect(pastedFrame("https://example.org/video")).toBeNull();
        expect(
            pastedFrame('<iframe src="https://evil.org/x"></iframe>'),
        ).toBeNull();
    });
});

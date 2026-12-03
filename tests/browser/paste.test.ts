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

    it("rebuild YouTube's, Vimeo's, PeerTube's and Canal-U's addresses", () => {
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
        expect(
            src(
                "https://tube-sciences-technologies.apps.education.fr/w/6h4hQ9qNCgAuo7v1Vruc8a?start=1m30s",
            ),
        ).toBe(
            "https://tube-sciences-technologies.apps.education.fr/videos/embed/6h4hQ9qNCgAuo7v1Vruc8a?start=90&p2p=0",
        );
        expect(
            pastedFrame(
                '<iframe title="x" width="560" height="315" src="https://tube-cycle-3.apps.education.fr/videos/embed/1b1c4f2e-1c9e-4f7c-9d3e-2a7f0c1d5e6b" frameborder="0" allowfullscreen="" sandbox="allow-same-origin allow-scripts allow-popups"></iframe>',
            ),
        ).toEqual({
            figure: false,
            src: "https://tube-cycle-3.apps.education.fr/videos/embed/1b1c4f2e-1c9e-4f7c-9d3e-2a7f0c1d5e6b?p2p=0",
            size: [560, 315],
        });
        expect(
            src(
                '<iframe width="640" height="360" src="https://www.canal-u.tv/chaines/fmsh/embed/177362?t=120" allowfullscreen></iframe>',
            ),
        ).toBe("https://www.canal-u.tv/embed/177362?t=120");
        expect(src("https://www.canal-u.tv/embed/79251")).toBe(
            "https://www.canal-u.tv/embed/79251",
        );
        expect(
            pastedFrame("https://www.canal-u.tv/chaines/fmsh/une-video"),
        ).toBeNull();
        expect(
            pastedFrame("https://tube.evil.org/w/6h4hQ9qNCgAuo7v1Vruc8a"),
        ).toBeNull();
        expect(pastedFrame("https://example.org/video")).toBeNull();
        expect(
            pastedFrame('<iframe src="https://evil.org/x"></iframe>'),
        ).toBeNull();
    });
});

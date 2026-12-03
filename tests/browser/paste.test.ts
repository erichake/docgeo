import { describe, expect, it } from "vitest";
import { pastedImage } from "../../src/editor/image_file";
import {
    frameHtml,
    imageText,
    pastedFrame,
    pastedText,
    textSize,
} from "../../src/editor/paste";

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

    it("keep a text's safe HTML and TeX, else show it as written", () => {
        expect(pastedText(" <b>50 %</b> of $\\sqrt{2}$\n")).toBe(
            "<b>50 %%</b> of $\\sqrt{2}$",
        );
        expect(pastedText("Amusant : <b>x<y</b>, a < b && c > d")).toBe(
            "Amusant : <b>x&lt;y</b>, a < b && c > d",
        );
        expect(
            pastedText(
                '<span style="color:red;width:50%" onclick="f()">a</span><script>alert(1)</script>',
            ),
        ).toBe(
            '&lt;span style="color:red;width:50%%" onclick="f()">a</span>&lt;script>alert(1)&lt;/script>',
        );
        expect(pastedText('<span style="color:red">50%</span>')).toBe(
            '<span style="color:red">50%%</span>',
        );
        const [width, height] = textSize("a<br>b", 480);
        expect(width).toBeGreaterThan(0);
        expect(width).toBeLessThan(40);
        expect(height).toBeGreaterThan(0);
        expect(textSize("word ".repeat(200), 480)[0]).toBeLessThanOrEqual(481);
    });

    it("prefer an image to its link or its file's name only", () => {
        expect(imageText("")).toBe(true);
        expect(imageText("https://x.org/a.png?b=1")).toBe(true);
        expect(imageText("Capture d’écran 2026.png")).toBe(true);
        expect(imageText("Bonjour")).toBe(false);
        expect(imageText("see https://x.org")).toBe(false);
    });

    it("reduce a pasted capture, the lighter the better", async () => {
        const canvas = document.createElement("canvas");
        [canvas.width, canvas.height] = [3200, 400];
        const context = canvas.getContext("2d")!;
        context.fillStyle = "#fff";
        context.fillRect(0, 0, 3200, 400);
        context.fillStyle = "#c00";
        context.fillRect(100, 100, 1000, 200);
        const blob = await new Promise<Blob>((resolve) =>
            canvas.toBlob((file) => resolve(file!)),
        );
        const { url, image } = (await pastedImage(blob))!;
        expect([image.naturalWidth, image.naturalHeight]).toEqual([1600, 200]);
        expect(url).toMatch(/^data:image\/(?:png|jpeg);base64,/);
        const small = await pastedImage(
            new Blob([await (await fetch(url)).arrayBuffer()], {
                type: "image/png",
            }),
        );
        expect(small!.image.naturalWidth).toBe(1600);
        expect(await pastedImage(new Blob(["x"], { type: "image/png" }))).toBe(
            null,
        );
    });
});

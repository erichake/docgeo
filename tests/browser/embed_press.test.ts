import { afterEach, expect, it } from "vitest";
import { commands } from "vitest/browser";

declare module "vitest/browser" {
    interface BrowserCommands {
        drag(
            selector: string,
            from: [number, number],
            to: [number, number],
            touch: boolean,
        ): Promise<void>;
    }
}

type Message = Record<string, any>;

afterEach(() =>
    document.querySelectorAll("iframe").forEach((iframe) => iframe.remove()),
);

// Run in WebKit too: Safari runs a timeout set during a click before the
// next animation frame, where the click's programs run.
it("reports the change a click program makes, at once", async () => {
    const iframe = document.createElement("iframe");
    iframe.setAttribute(
        "style",
        "display: block; border: 0; width: 400px; height: 300px",
    );
    iframe.src = "/index.html?embed";
    const events: Message[] = [];
    const answers = new Map<number, (message: Message) => void>();
    const ready = new Promise<void>((resolve) =>
        window.addEventListener("message", ({ source, data }) => {
            if (source !== iframe.contentWindow || data?.docgeo !== 1) return;
            if (data.event === "ready") resolve();
            else if (data.event) events.push(data);
            else answers.get(data.id)!(data);
        }),
    );
    document.body.append(iframe);
    await ready;
    let id = 0;
    const request = (type: string, parameters: Message = {}) =>
        new Promise<Message>((resolve) => {
            answers.set(++id, resolve);
            iframe.contentWindow!.postMessage(
                { docgeo: 1, id, type, ...parameters },
                "*",
            );
        });
    const figure = {
        dgo: 1,
        v: { o: [200, 150], u: 40, w: 400, h: 300 },
        st: [{ fc: "#ffb10a", o: 0.6 }],
        o: [
            ["Ex", "n", { t: "", v: 0, xy: [10, 20] }],
            ["Pt", "A", [0, 0]],
            ["Pt", "B", [3, 0]],
            ["Pt", "C", [0, 3]],
            ["Poly", "p", [1, 2, 3], 0],
            [
                "Evt",
                "e",
                { on: 4, e: "click", s: ["n.setExpression(n + 1);", { n: 0 }] },
            ],
        ],
    };
    await request("load", {
        data: new TextEncoder().encode(JSON.stringify(figure)).buffer,
        format: "dgo",
    });

    await commands.drag("iframe", [240, 110], [240, 110], false);
    await expect.poll(() => events).toEqual([{ docgeo: 1, event: "change" }]);
    expect((await request("getState")).result).toEqual({ n: 1 });

    await commands.drag("iframe", [240, 110], [240, 110], false);
    await expect.poll(() => events).toHaveLength(2);
    expect((await request("getState")).result).toEqual({ n: 2 });
});

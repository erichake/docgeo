import * as Blockly from "blockly/core";
import { userEvent } from "vitest/browser";
import { describe, expect, it, vi } from "vitest";
import { blocksEditor } from "../../src/editor/blocks/workspace";
import { parseProgram } from "../../src/import/dgp_formula";

describe("the pen colour number's swatch, as in DGPad", async () => {
    const host = document.createElement("div");
    host.style.cssText = "width:800px;height:600px";
    document.body.append(host);
    const changed = vi.fn();
    const editor = await blocksEditor(
        host,
        {
            lang: "en",
            format: (name) => name,
            objects: () => ["A", "a"],
            turtles: () => ["A"],
            globals: () => [],
            dialog: () => {},
        },
        { changed, open: vi.fn(), start: vi.fn(), removed: vi.fn() },
    );
    const workspace = Blockly.getMainWorkspace() as Blockly.WorkspaceSvg;
    const load = (colour: string) =>
        editor.load(
            [
                {
                    hat: { key: "A", kind: "turtle", object: "A" },
                    program: parseProgram(
                        `TURTLE_INIT("A", A);\nTURTLE_COLOUR(${colour});\nreturn TURTLE_RESULT();`,
                    ),
                },
            ],
            "A",
            true,
            "A",
            [],
        );
    const swatch = () =>
        workspace
            .getAllBlocks(true)
            .find((block) => block.type === "turtle_colour")!
            .inputList.at(-1)!.fieldRow[0];

    it("shows the colour of the number, and its palette types one", async () => {
        load("18");
        const rect = swatch().getSvgRoot()!.querySelector("rect")!;
        expect(rect.style.fill).toBe("rgb(255, 102, 0)");
        changed.mockClear();
        await userEvent.click(rect);
        const cells = document.querySelectorAll(".dge-pen-colours button");
        expect(cells.length).toBe(70);
        await userEvent.click(cells[9]);
        await expect.poll(() => changed.mock.calls.length).toBe(1);
        expect(changed.mock.calls[0][0][0][1]).toContain("TURTLE_COLOUR(10)");
        expect(rect.style.fill).toBe("rgb(255, 0, 0)");
    });

    it("hides beside what is not a number", () => {
        load("a + 1");
        expect(swatch().isVisible()).toBe(false);
    });
});

import * as Blockly from "blockly/core";
import { expect, it, vi } from "vitest";
import { blocksEditor } from "../../src/editor/blocks/workspace";
import { parseProgram } from "../../src/import/dgp_formula";

it("shows each object's programs at the same place, however often or far scrolled", async () => {
    const host = document.createElement("div");
    host.style.cssText = "width:800px;height:600px";
    document.body.append(host);
    const editor = await blocksEditor(
        host,
        {
            lang: "en",
            format: (name) => name,
            objects: () => ["a", "b", "c"],
            turtles: () => [],
            globals: () => [],
            dialog: () => {},
        },
        { changed: vi.fn(), open: vi.fn(), start: vi.fn(), removed: vi.fn() },
    );
    const workspace = Blockly.getMainWorkspace() as Blockly.WorkspaceSvg;
    const shown = (object: string) => {
        editor.load(
            [
                {
                    hat: { key: object, kind: "down", object },
                    program: parseProgram("c.setExpression(c + 1);"),
                },
            ],
            object,
            true,
            object,
            [],
        );
        const block = workspace.getTopBlocks(false)[0].getSvgRoot();
        const { left, top } = block.getBoundingClientRect();
        return [Math.round(left), Math.round(top)];
    };
    const first = shown("b");
    expect(shown("a")).toEqual(first);
    expect(shown("b")).toEqual(first);
    workspace.scroll(workspace.scrollX + 200, workspace.scrollY + 150);
    expect(shown("a")).toEqual(first);
    host.remove();
});

import { mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { listFigures, readArgs } from "../../tools/export/plan.mjs";

describe("Batch export", () => {
    it("reads the window's settings from the command line", () => {
        expect(
            readArgs([
                "chapitre1",
                "--format",
                "png",
                "--width",
                "80",
                "--scale",
                "0.5",
                "--dpi",
                "600",
                "--gray",
                "--background",
                "--style",
                "livre.json",
                "--out",
                "images",
                "chapitre2",
            ]),
        ).toEqual({
            format: "png",
            width: 80,
            scale: 0.5,
            dpi: 600,
            gray: true,
            background: true,
            style: "livre.json",
            out: "images",
            paths: ["chapitre1", "chapitre2"],
        });
        expect(readArgs(["a.dgo"])).toEqual({
            format: "svg",
            dpi: 300,
            gray: false,
            background: false,
            paths: ["a.dgo"],
        });
    });

    it("refuses wrong arguments", () => {
        expect(() => readArgs([])).toThrow("No figure");
        expect(() => readArgs(["a", "--format", "jpg"])).toThrow("jpg");
        expect(() => readArgs(["a", "--width", "-3"])).toThrow("not a size");
        expect(() => readArgs(["a", "--width"])).toThrow("needs a value");
        expect(() => readArgs(["a", "--colour", "red"])).toThrow("unknown");
    });

    it("lists a folder's figures, its tree kept", () => {
        const root = mkdtempSync(join(tmpdir(), "docgeo-batch-"));
        mkdirSync(join(root, "livre/ch2"), { recursive: true });
        ["livre/b.dgo", "livre/a.DGO", "livre/notes.txt", "livre/ch2/c.dgo"]
            .concat("seule.dgo")
            .forEach((file) => writeFileSync(join(root, file), ""));
        const livre = join(root, "livre");
        const seule = join(root, "seule.dgo");
        expect(listFigures([livre, seule])).toEqual([
            { input: join(livre, "a.DGO"), output: join(livre, "a") },
            { input: join(livre, "b.dgo"), output: join(livre, "b") },
            { input: join(livre, "ch2/c.dgo"), output: join(livre, "ch2/c") },
            { input: seule, output: join(root, "seule") },
        ]);
        expect(listFigures([livre], "out").map(({ output }) => output)).toEqual(
            ["out/a", "out/b", "out/ch2/c"],
        );
    });
});

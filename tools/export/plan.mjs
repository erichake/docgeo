// The batch export's command line read (see export.mjs).

import { readdirSync, statSync } from "node:fs";
import { basename, dirname, extname, join, relative } from "node:path";

export const USAGE = `Usage: npm run export -- <folders or .dgo files…> [options]
  --format svg|pdf|png   file format (svg)
  --width <mm>           width of each figure
  --scale <cm>           real scale, a unit of the coordinate system being
                         that many centimeters (figures whose first view is a
                         plane; --width or the screen's size for the others)
  --dpi <n>              resolution of the PNG files (300)
  --gray                 shades of gray
  --background           the views' background colors (none by default)
  --style <file.json>    the book's style, saved by the export window
  --out <folder>         where to write the files (by default, beside each
                         figure; a folder's tree kept)`;

const NUMBERS = ["width", "scale", "dpi"];

// The options the arguments give; throws if one is wrong.
export function readArgs(args) {
    const options = {
        format: "svg",
        dpi: 300,
        gray: false,
        background: false,
        paths: [],
    };
    for (let i = 0; i < args.length; i++) {
        const arg = args[i];
        if (!arg.startsWith("--")) {
            options.paths.push(arg);
            continue;
        }
        const key = arg.slice(2);
        if (key === "gray" || key === "background") {
            options[key] = true;
            continue;
        }
        const value = args[++i];
        if (value === undefined) throw new Error(`${arg} needs a value`);
        if (NUMBERS.includes(key)) {
            if (!(+value > 0)) throw new Error(`${arg} ${value}: not a size`);
            options[key] = +value;
        } else if (key === "format") {
            if (!["svg", "pdf", "png"].includes(value))
                throw new Error(`${arg} ${value}: svg, pdf or png`);
            options.format = value;
        } else if (key === "style" || key === "out") options[key] = value;
        else throw new Error(`${arg}: unknown option`);
    }
    if (!options.paths.length) throw new Error("No figure to export");
    return options;
}

// The .dgo files the paths name, each with the path of its exported file,
// without its extension: those of a folder and its subfolders, in order.
export function listFigures(paths, out) {
    return paths.flatMap((path) => {
        if (!statSync(path).isDirectory())
            return [
                {
                    input: path,
                    output: join(
                        out ?? dirname(path),
                        basename(path, extname(path)),
                    ),
                },
            ];
        return readdirSync(path, { recursive: true })
            .filter((file) => extname(file).toLowerCase() === ".dgo")
            .sort()
            .map((file) => {
                const input = join(path, file);
                return {
                    input,
                    output: join(
                        out ?? path,
                        relative(path, dirname(input)),
                        basename(file, extname(file)),
                    ),
                };
            });
    });
}

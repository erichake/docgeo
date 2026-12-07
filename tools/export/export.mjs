// Exports a book's figures, folders of .dgo files, in SVG, PDF or PNG, with
// the settings of the export window (see EXPORT.md and plan.mjs):
//
//   npm run export -- chapitre1 chapitre2 --format pdf --width 80 --gray
//
// The export lays out the figures' texts and formulas as the browser does:
// the editor is served by Vite and driven by Playwright, its modules read in
// the page itself. Each page of a workbook gives a file, numbered.

import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright";
import { createServer } from "vite";
import { listFigures, readArgs, USAGE } from "./plan.mjs";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "../..");

// The paths are those of the folder where npm was run.
process.chdir(process.env.INIT_CWD ?? ".");
let options, figures, style;
try {
    options = readArgs(process.argv.slice(2));
    figures = listFigures(options.paths, options.out);
    style = options.style && JSON.parse(readFileSync(options.style, "utf8"));
} catch (error) {
    console.error(`${error.message}\n\n${USAGE}`);
    process.exit(1);
}
const { format, width, scale, dpi, gray, background } = options;

const server = await createServer({
    root: ROOT,
    logLevel: "error",
    server: { port: 5191, strictPort: false, host: "127.0.0.1" },
});
await server.listen();
const browser = await chromium.launch();
let failed = 0;
try {
    const page = await browser.newPage();
    await page.goto(`${server.resolvedUrls.local[0]}editor.html`);
    await page.waitForLoadState("networkidle");
    const styled =
        !style ||
        (await page.evaluate(
            async (style) =>
                !!(await import("/src/editor/export.ts")).readStyle(style),
            style,
        ));
    if (!styled) {
        failed = figures.length;
        console.error(`${options.style}: not a style file`);
    }
    for (const [index, { input, output }] of styled ? figures.entries() : []) {
        const name = `${index + 1}/${figures.length} ${input}`;
        try {
            const files = await page.evaluate(exportFigure, {
                dgo: readFileSync(input).toString("base64"),
                settings: {
                    format,
                    width,
                    scale,
                    dpi,
                    gray,
                    background,
                    style,
                },
            });
            mkdirSync(dirname(output), { recursive: true });
            files.forEach((file, n) =>
                writeFileSync(
                    `${output}${files.length > 1 ? `-${n + 1}` : ""}.${format}`,
                    Buffer.from(file, "base64"),
                ),
            );
            console.log(name);
        } catch (error) {
            failed++;
            console.error(
                `${name}: ${error.message.replace("page.evaluate: ", "").split("\n")[0]}`,
            );
        }
    }
} finally {
    await browser.close();
    await server.close();
}
if (failed) console.error(`${failed} figure(s) not exported`);
process.exitCode = failed ? 1 : 0;

// In the page: each page of the .dgo file, in base 64, exported, in base 64.
async function exportFigure({ dgo, settings }) {
    const { readDgoFile } = await import("/src/dgo.ts");
    const { exportPdf, exportPng, exportSvg, readStyle } =
        await import("/src/editor/export.ts");
    const { format, width, scale, dpi, gray, background, style } = settings;
    const write = { svg: exportSvg, pdf: exportPdf, png: exportPng }[format];
    const bytes = Uint8Array.from(atob(dgo), (c) => c.charCodeAt(0));
    const { book, figure } = await readDgoFile(new Blob([bytes]));
    const files = [];
    for (const shown of book
        ? book.pages.map((page) => page.figure)
        : [figure]) {
        // A real scale, as the window offers it, if its first view is a
        // plane.
        const flat = !shown.v.t && !shown.v["3d"];
        const blob = await write(shown, {
            gray,
            background,
            dpi,
            ...(style && { style: readStyle(style) }),
            ...(flat && scale ? { unit: scale * 10 } : width && { width }),
        });
        const url = await new Promise((resolve) => {
            const reader = new FileReader();
            reader.onload = () => resolve(reader.result);
            reader.readAsDataURL(blob);
        });
        files.push(url.slice(url.indexOf(",") + 1));
    }
    return files;
}

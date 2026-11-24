import { afterEach, describe, expect, it } from "vitest";
import { commands } from "vitest/browser";
import { renameFormula } from "../../src/editor/text";

const cleanup: (() => void)[] = [];
afterEach(() => cleanup.splice(0).forEach((dispose) => dispose()));

const until = async <T>(
    read: () => T | Promise<T>,
): Promise<NonNullable<T>> => {
    for (let wait = 0; wait < 300; wait++) {
        const value = await read();
        if (value) return value;
        await new Promise((resolve) => setTimeout(resolve, 50));
    }
    throw new Error("Timed out");
};

// The editor in French, of the figure with a computer algebra view and a
// computer algebra tab (see CAS.md, step 6), Giac served under /giac/.
async function editor(): Promise<Document> {
    const popup = window.open(
        `/editor.html?lang=fr&url=${location.origin}/tests/dgo/calcul_formel.dgo`,
        "_blank",
        "width=1200,height=700",
    ) as typeof window;
    cleanup.push(() => popup.close());
    const page = await until(() =>
        popup.document?.querySelectorAll(".dge-cas-line").length === 12
            ? popup.document
            : null,
    );
    const palette = page.querySelector("#dge-palette")!;
    if (palette.getClientRects().length)
        page.querySelector<HTMLElement>(
            ".dge-bar .dge-palette-button",
        )!.click();
    return page;
}

const fields = (page: Document) => [
    ...page.querySelectorAll<HTMLInputElement>(".dge-cas-line"),
];
const values = (page: Document) => fields(page).map(({ value }) => value);
// The TeX each line shows.
const answers = (page: Document) =>
    [...page.querySelectorAll(".docgeo-cas > div > div:last-child")].map(
        (output) =>
            output
                .querySelector("annotation")
                ?.textContent?.replace("\\displaystyle ", "") ??
            output.textContent,
    );
const rows = (page: Document) =>
    [...page.querySelectorAll<HTMLInputElement>(".dge-row")].map(
        ({ value }) => value,
    );

const click = async (x: number, y: number) => {
    await commands.mouse("move", x, y);
    await commands.mouse("down");
    await commands.mouse("up");
};
const center = (element: Element) => {
    const { left, top, width, height } = element.getBoundingClientRect();
    return [left + width / 2, top + height / 2] as const;
};

// A menu's item, in a submenu if several labels.
function choose(page: Document, ...labels: string[]): void {
    const roots = [
        ...page.querySelectorAll<HTMLElement>(".dge-menubar > div > button"),
    ];
    roots.find(({ textContent }) => textContent === "Fichier")!.click();
    labels.forEach((label) =>
        [...page.querySelectorAll<HTMLElement>(".dge-menu-popup > button")]
            .find(({ firstChild }) => firstChild?.textContent === label)!
            .click(),
    );
}

describe("Computer algebra view in the editor", () => {
    it("types, deletes and defines lines, objects and lines picked", async () => {
        const page = await editor();
        expect(values(page).slice(0, 2)).toEqual([
            "Factoriser(x^2 - a^2)",
            "Dérivée(f)",
        ]);
        expect(values(page)[11]).toBe("");

        // A line added, in French, computed; the field after it focused.
        fields(page)[11].focus();
        await commands.keyboard("type", "Développer((x + 1)^2)");
        await commands.keyboard("press", "Enter");
        await until(() => fields(page).length === 13);
        expect(values(page)[11]).toBe("Développer((x + 1)^2)");
        expect(page.activeElement).toBe(fields(page)[12]);
        await until(() => answers(page)[11] === "x^{2} + 2 x + 1");

        // While a line is typed, an object pressed gives its name, another
        // line's answer `$n`; nothing selected, the focus kept.
        const objects = rows(page).length;
        await commands.keyboard("type", "2*");
        const svg = page
            .querySelector("body > svg:has([data-layer])")!
            .getBoundingClientRect();
        await click(svg.left + 300 + 50, svg.top + 400 - 100);
        await until(() => values(page)[12] === "2*A");
        await commands.keyboard("type", " + ");
        const outputs = page.querySelectorAll(
            ".docgeo-cas > div > div:last-child",
        );
        await click(...center(outputs[11]));
        await until(() => values(page)[12] === "2*A + $12");
        expect(page.activeElement).toBe(fields(page)[12]);
        expect(page.querySelector(".dge-picked")).toBe(null);
        expect(rows(page).length).toBe(objects);
        await commands.keyboard("press", "Escape");
        expect(values(page)[12]).toBe("");

        // Unreadable, refused.
        fields(page)[12].focus();
        await commands.keyboard("type", "2*(");
        await commands.keyboard("press", "Enter");
        await until(() => fields(page)[12].classList.contains("dge-error"));
        expect(fields(page).length).toBe(13);
        await commands.keyboard("press", "Escape");

        // A definition of objects of the figure defines its object.
        fields(page)[12].focus();
        await commands.keyboard("type", "m(x) := x^2 + a");
        await commands.keyboard("press", "Enter");
        await until(() => rows(page).includes("m(x) = x^2 + a"));
        await until(() => fields(page).length === 14);
        // A command of a function alone, its function.
        fields(page)[13].focus();
        await commands.keyboard("type", "q := Dérivée(m)");
        await commands.keyboard("press", "Enter");
        await until(() => rows(page).includes("q(x) = Dérivée(m)"));
        expect(values(page)[13]).toBe("q(x) := Dérivée(m)");
        await until(() => fields(page).length === 15);
        fields(page)[13].focus();
        fields(page)[13].select();
        await commands.keyboard("press", "Backspace");
        await commands.keyboard("press", "Enter");
        await until(() => fields(page).length === 14);
        // Of a free variable, the view's only.
        fields(page)[13].focus();
        await commands.keyboard("type", "n := b^2");
        await commands.keyboard("press", "Enter");
        await until(() => fields(page).length === 15);
        expect(rows(page).some((row) => row.startsWith("n ="))).toBe(false);
        expect(rows(page).some((row) => row.startsWith("b ="))).toBe(false);

        // The first line emptied, deleted: `$1` reads its formula.
        fields(page)[0].focus();
        fields(page)[0].select();
        await commands.keyboard("press", "Backspace");
        await commands.keyboard("press", "Enter");
        await until(() => fields(page).length === 14);
        expect(values(page)[0]).toBe("Dérivée(f)");
        expect(values(page)[9]).toBe(
            "Simplifier((Factoriser(x^2 - a^2)) / (x - a))",
        );
        await until(() => answers(page)[9] === "a + x");

        // Undone, the line is back.
        (page.activeElement as HTMLElement).blur();
        page.body.dispatchEvent(
            new KeyboardEvent("keydown", {
                key: "z",
                metaKey: true,
                bubbles: true,
            }),
        );
        await until(() => fields(page).length === 15);
        expect(values(page)[0]).toBe("Factoriser(x^2 - a^2)");
    }, 40000);

    it("recalls the lines typed and completes the word", async () => {
        const page = await editor();
        const last = () => fields(page)[11];
        last().focus();
        await commands.keyboard("type", "2+");
        await commands.keyboard("press", "ArrowUp");
        expect(last().value).toBe(values(page)[10]);
        await commands.keyboard("press", "ArrowUp");
        expect(last().value).toBe(values(page)[9]);
        await commands.keyboard("press", "ArrowDown");
        await commands.keyboard("press", "ArrowDown");
        expect(last().value).toBe("2+");
        // Elsewhere, ↑ goes to the line above.
        fields(page)[3].focus();
        await commands.keyboard("press", "ArrowUp");
        expect(page.activeElement).toBe(fields(page)[2]);

        last().focus();
        await commands.keyboard("type", "Fac");
        const items = () =>
            [...page.querySelectorAll(".dge-complete div")].map(
                ({ textContent }) => textContent,
            );
        expect(items()).toContain("Factoriser( )");
        await commands.keyboard("press", "Tab");
        expect(last().value).toBe("2+Factoriser(");
        expect(items()).toEqual([]);
        await commands.keyboard("type", "x^2 - 1) + ");
        expect(items()).toEqual([]);
    });

    it("defines the list of a function's zeros", async () => {
        const page = await editor();
        const typed = fields(page).length;
        fields(page)[typed - 1].focus();
        await commands.keyboard("type", "Z := Racine(x^2 - 4)");
        await commands.keyboard("press", "Enter");
        await until(() => fields(page).length === typed + 1);
        await until(() => rows(page).includes("Z = Racine(x^2 - 4)") || null);
        await until(
            () =>
                answers(page)[typed - 1] ===
                    "Z := \\left\\{\\left(-2, 0\\right), \\left(2, 0\\right)\\right\\}" ||
                null,
        );
    });

    it("defines the objects of a system's solutions, its lines written in", async () => {
        const page = await editor();
        for (const line of [
            "p*x(A)+q=y(A)",
            "p-q=1",
            "S := Solutions({$12, $13})",
            "m(x) := S(1,1)x+S(1,2)",
        ]) {
            const typed = fields(page).length;
            fields(page)[typed - 1].focus();
            await commands.keyboard("type", line);
            await commands.keyboard("press", "Enter");
            await until(() => fields(page).length === typed + 1);
        }
        await until(() =>
            rows(page).includes("m(x) = S(1,1)x+S(1,2)") ? true : null,
        );
        expect(rows(page)).toContain(
            "S = Solutions({p*x(A)+q=y(A), p-q=1}, {p, q})",
        );
        // A line it reads changed: the object defined again.
        fields(page)[12].focus();
        fields(page)[12].select();
        await commands.keyboard("type", "p-q=2");
        await commands.keyboard("press", "Enter");
        await until(() =>
            rows(page).includes("S = Solutions({p*x(A)+q=y(A), p-q=2}, {p, q})")
                ? true
                : null,
        );
        expect(rows(page)).toContain("m(x) = S(1,1)x+S(1,2)");
        await until(
            () =>
                answers(page)[13] ===
                "S := \\left\\{\\left\\{\\frac{y_{A} + 2}{x_{A} + 1}, \\frac{-2 x_{A} + y_{A}}{x_{A} + 1}\\right\\}\\right\\}",
        );
    });

    it("switches the view, and a line by its arrow, between exact and numeric", async () => {
        const page = await editor();
        const modes = () => [
            ...page.querySelectorAll<HTMLElement>(".dge-cas-mode button"),
        ];
        const numeric = () =>
            [...page.querySelectorAll(".docgeo-cas > div")].map(
                ({ classList }) => classList.contains("n"),
            );
        expect(
            modes().map(({ classList }) => classList.contains("dge-on")),
        ).toEqual([true, false]);
        await until(() => answers(page)[6] === "x_{A} + \\frac{1}{3} y_{A}");
        modes()[1].click();
        await until(() => numeric().filter(Boolean).length === 11);
        await until(() => !answers(page)[6].includes("x_{A}"));
        expect(modes()[1].classList.contains("dge-on")).toBe(true);
        page.querySelectorAll(
            ".docgeo-cas > div > div:last-child > i",
        )[6].dispatchEvent(new PointerEvent("pointerdown", { bubbles: true }));
        await until(() => answers(page)[6] === "x_{A} + \\frac{1}{3} y_{A}");
        expect(numeric().slice(5, 8)).toEqual([true, false, true]);
        // Back to exact, the line no longer flipped.
        modes()[0].click();
        await until(() => numeric().every((on) => !on));
    }, 40000);

    it("copies a line's answer in TeX, for Maxima or Mathematica", async () => {
        const page = await editor();
        const copied: string[] = [];
        Object.defineProperty(page.defaultView!.navigator, "clipboard", {
            value: {
                writeText: async (text: string) => void copied.push(text),
            },
        });
        await until(() => answers(page)[6] === "x_{A} + \\frac{1}{3} y_{A}");
        const items = () => [
            ...page.querySelectorAll<HTMLElement>(".dge-context-menu button"),
        ];
        for (const [k, format] of [
            "LaTeX",
            "Maxima",
            "Mathematica",
        ].entries()) {
            page.querySelectorAll<HTMLElement>(".dge-cas-copy")[6].click();
            await until(() => items().length === 3);
            expect(items().map(({ textContent }) => textContent)).toEqual([
                "Copier au format LaTeX",
                "Copier au format Maxima",
                "Copier au format Mathematica",
            ]);
            items()
                .find(({ textContent }) => textContent!.endsWith(format))!
                .click();
            await until(() => copied.length === k + 1);
        }
        expect(copied.splice(0)).toEqual([
            "x_{A} + \\frac{1}{3} y_{A}",
            "x_A + 1/3*y_A",
            "Subscript[x, A] + 1/3*Subscript[y, A]",
        ]);
    });

    it("renames an object in the lines that read it", () => {
        const renamed = (line: string) =>
            renameFormula(line, (name) => (name === "A" ? "P" : undefined));
        expect(renamed("x(A) + y(A)/3")).toBe("x(P) + y(P)/3");
        expect(renamed("u(x) := A + $1 * x")).toBe("u(x) := P + $1 * x");
    });

    it("adds and deletes the view, and adds a tab", async () => {
        const page = await editor();
        choose(page, "Vue", "Supprimer la vue calcul formel");
        await until(() => !page.querySelector(".docgeo-cas"));
        choose(page, "Vue", "Nouvelle vue calcul formel");
        await until(() => fields(page).length === 1);
        fields(page)[0].focus();
        await commands.keyboard("type", "Factoriser(x^2 - 4)");
        await commands.keyboard("press", "Enter");
        await until(
            () =>
                answers(page)[0] ===
                "\\left(x - 2\\right) \\left(x + 2\\right)",
        );
        // Kept as typed, numerically: its object defined by its formula.
        fields(page)[1].focus();
        await commands.keyboard("type", "w(x) := ConserverSaisie(x^2 + a)");
        await commands.keyboard("press", "Enter");
        await until(() => rows(page).includes("w(x) = x^2 + a"));
        await until(() => answers(page)[1] === "w(x) := x^{2} + a");
        fields(page)[2].focus();
        await commands.keyboard("type", "Numérique(sqrt(2))");
        await commands.keyboard("press", "Enter");
        await until(() => answers(page)[2] === "1.41421356237");
        expect(values(page).slice(1, 3)).toEqual([
            "w(x) := ConserverSaisie(x^2 + a)",
            "Numérique(sqrt(2))",
        ]);
        choose(page, "Onglet", "Nouvel onglet calcul formel");
        await until(
            () =>
                [...page.querySelectorAll(".docgeo-tabs > button")].some(
                    ({ textContent }) => textContent?.includes("CAS1"),
                ) && fields(page).length === 1,
        );
    });
});

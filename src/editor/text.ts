import { FUNCTION_VARIABLES } from "../import/dgp_expression";
import { FormulaLexer, METHOD_ARITY, type Token } from "../import/dgp_formula";
import { casArity } from "../import/cas_formula";

// Set by the catalog: a computer algebra command's name in the formulas,
// of its name in any language (see CAS.md).
export const casNames = {
    canonical: (_name: string): string | undefined => undefined,
};

// The text of a construction, one line per object: `name = Command(args)`,
// `A = (x, y)` for a free point, `M = (x(A) + 1, y(B))` or
// `M = Point(2*B - A)` for a point computed by a formula, or
// `name = formula` for an expression, `name = left = right` for a line, a
// circle or a conic of its equation. A closed grammar, the formulas' own,
// never evaluated.

type Operand =
    { kind: "name"; name: string } | { kind: "number"; value: number };

export type ArgText =
    | Operand
    | { kind: "formula"; source: string }
    | { kind: "string"; value: string };

export type Definition =
    | { kind: "point"; coords: number[] }
    | { kind: "call"; command: string; args: ArgText[] }
    | { kind: "formula"; source: string }
    // `f(x) = …`.
    | { kind: "curve"; source: string }
    | { kind: "pointFormula"; source: string }
    | { kind: "equation"; sides: [string, string] }
    // `x < 2`, `a(x, y) = x^2 + y^2 ≤ r^2`: where it holds.
    | { kind: "region"; source: string }
    // `g(x, y) = x^2 - y^2`: in space, the surface z = g(x, y); in the
    // plane, a function of x and y that formulas call.
    | { kind: "surface"; source: string }
    // `{A, (1, 2)}`, GeoGebra's list of points.
    | { kind: "list"; items: string[] };

export interface Line {
    name: string | null;
    // `O, c = Circumscribed(A, B, C)`: a macro's finals, in order, "_" for
    // one not wanted.
    names?: string[];
    // Null for `name =`, which deletes the object.
    definition: Definition | null;
}

export class TextError extends Error {
    constructor(
        readonly key: string,
        readonly detail = "",
    ) {
        super(key);
    }
}

const SPACE = /\s*/y;
const COMPARISONS = new Set(["<", "<=", ">", ">=", "&&", "||"]);

// Its tokens up to where the grammar stops reading it, each with where it
// starts and ends, the last one "eof" when it reads it all; else, where it
// stops.
function lex(text: string): {
    tokens: Token[];
    starts: number[];
    ends: number[];
    stop: number | null;
} {
    const lexer = new FormulaLexer(text);
    const tokens: Token[] = [];
    const starts: number[] = [];
    const ends: number[] = [];
    while (tokens[tokens.length - 1]?.type !== "eof") {
        SPACE.lastIndex = lexer.index;
        SPACE.exec(text);
        try {
            tokens.push(lexer.next());
        } catch {
            return { tokens, starts, ends, stop: SPACE.lastIndex };
        }
        starts.push(SPACE.lastIndex);
        ends.push(lexer.index);
    }
    return { tokens, starts, ends, stop: null };
}

// `-2`, read as one number.
function signed(tokens: Token[]): number | null {
    const [first, second] = tokens;
    if (tokens.length === 1 && first.type === "number")
        return first.value as number;
    return tokens.length === 2 && first.type === "-" && second.type === "number"
        ? -second.value
        : null;
}

// The bracket opened by the token at `at`: where it closes, and the commas
// and semicolons between its own items.
function group(
    tokens: Token[],
    at: number,
): { end: number; commas: number[]; semicolons: number[] } | null {
    const commas: number[] = [];
    const semicolons: number[] = [];
    let depth = 0;
    for (let index = at; index < tokens.length; index++) {
        const { type } = tokens[index];
        if (type === "(" || type === "[" || type === "{") depth++;
        else if (type === ")" || type === "]" || type === "}") {
            if (!--depth) return { end: index, commas, semicolons };
        } else if (depth === 1 && type === ",") commas.push(index);
        else if (depth === 1 && type === ";") semicolons.push(index);
    }
    return null;
}

// Where the calls of these commands start and end in a formula, the
// outermost ones: `Vector(A, B)` in `C + Vector(A, B)/2`.
export function commandCalls(
    source: string,
    called: (name: string) => boolean,
): [number, number][] {
    const { tokens, starts, ends } = lex(source);
    const calls: [number, number][] = [];
    for (let index = 0; index < tokens.length; index++) {
        const { type, value } = tokens[index];
        const call =
            type === "identifier" &&
            tokens[index + 1]?.type === "(" &&
            called(value as string) &&
            group(tokens, index + 1);
        if (!call) continue;
        calls.push([starts[index], ends[call.end]]);
        index = call.end;
    }
    return calls;
}

// Coordinates in a formula, `A + (0, 0, 4)`, as the formulas write them:
// `A + [0, 0, 4]`. A call's brackets are kept, and what is between them,
// read again as its arguments: `SolveODE(y' = y, (0, 1))`.
function tuples(source: string): string {
    const { tokens, starts } = lex(source);
    const text = source.split("");
    for (let index = 0; index < tokens.length; index++) {
        if (tokens[index].type !== "(") continue;
        const found = group(tokens, index);
        if (!found) break;
        if (["identifier", ")", "]"].includes(tokens[index - 1]?.type))
            index = found.end;
        else if (found.commas.length && !found.semicolons.length) {
            text[starts[index]] = "[";
            text[starts[found.end]] = "]";
        }
    }
    return text.join("");
}

// Brackets or braces, whose values may be lists, not points.
export const hasBrackets = (text: string): boolean =>
    lex(text).tokens.some(({ type }) => type === "[" || type === "{");

// The source of a point of polar coordinates, which its line reads back.
const polar = (radius: string, angle: string) =>
    `[(${radius})*cos(${angle}), (${radius})*sin(${angle})]`;
const POLAR = /^\[\((.*)\)\*cos\((.*)\), \(\1\)\*sin\(\2\)\]$/;

// GeoGebra's signs, as the formulas write them, but in strings.
const SIGNS: Record<string, string> = {
    "≤": "<=",
    "≥": ">=",
    "≠": "!=",
    "∧": "&&",
    "∨": "||",
};
const SIGN = /"(?:[^"\\]|\\.)*"|[≤≥≠∧∨]/g;
const formulaSigns = (text: string): string =>
    text.replace(SIGN, (sign) => SIGNS[sign] ?? sign);
// And back, for an inequality's line.
const WRITTEN: Record<string, string> = Object.fromEntries(
    Object.entries(SIGNS).map(([sign, written]) => [written, sign]),
);
export const inequalitySigns = (source: string): string =>
    source.replace(
        /"(?:[^"\\]|\\.)*"|<=|>=|!=|&&|\|\|/g,
        (sign) => WRITTEN[sign] ?? sign,
    );

// A command's line when the catalog has the name before "(".
export function parseLine(
    written: string,
    isCommand: (name: string) => boolean,
): Line {
    const text = renameFormula(formulaSigns(written), (name, called) =>
        called ? casNames.canonical(name) : undefined,
    );
    const { tokens, starts, ends } = lex(text);
    let position = 0;
    const peek = (offset = 0): Token | undefined => tokens[position + offset];
    let name: string | null = null;
    const names = finals();
    if (names) {
        position = 2 * names.length;
        const head = peek()!;
        if (head.type !== "identifier" || peek(1)?.type !== "(")
            throw new TextError("syntax", text.slice(starts[position]));
        return { name: null, names, definition: call(head.value as string) };
    }
    // `y = 2x + 1` is an equation, as in GeoGebra; `f(x) = x^2` a function
    // named with its variables, the curve of a function of x.
    const declared = declaration();
    const curve = declared === 5 && tokens[2].value === "x";
    const surface =
        declared === 7 && tokens[2].value === "x" && tokens[4].value === "y";
    if (
        peek()?.type === "identifier" &&
        !["x", "y"].includes(peek()!.value as string) &&
        (peek(1)?.type === "=" || declared)
    ) {
        name = peek()!.value as string;
        position = declared || 2;
    }
    const source = text.slice(position && ends[position - 1]).trim();
    if (!source) {
        if (name === null) throw new TextError("expected", "");
        return { name, definition: null };
    }
    if (inequality()) return { name, definition: { kind: "region", source } };
    if (curve) return { name, definition: { kind: "curve", source } };
    if (surface) return { name, definition: { kind: "surface", source } };
    const braces = peek()?.type === "{" ? whole(position) : null;
    if (braces && !braces.semicolons.length) {
        const bounds = [position, ...braces.commas, braces.end];
        const items = bounds
            .slice(1)
            .map((end, index) => between(bounds[index], end));
        if (items.includes("")) throw new TextError("syntax", source);
        return { name, definition: { kind: "list", items } };
    }
    // One "=" outside brackets, and no statement.
    let depth = 0;
    const equals = tokens.flatMap(({ type }, index) => {
        if (type === "(" || type === "[") depth++;
        else if (type === ")" || type === "]") depth--;
        return index >= position && !depth && type === "=" ? [index] : [];
    });
    if (
        equals.length === 1 &&
        !tokens.some(({ type }) => type === ";" || type === "{")
    ) {
        const sides = [
            text.slice(position && ends[position - 1], starts[equals[0]]),
            text.slice(ends[equals[0]]),
        ].map((side) => side.trim());
        if (sides.includes("")) throw new TextError("syntax", source);
        return {
            name,
            definition: { kind: "equation", sides: sides as [string, string] },
        };
    }
    const head = peek()!;
    // `Integral(f, a, b)`, f named, is the catalog's command, its other
    // forms (`Integral(f)`, `Integral(x^2, 0, 1)`, `Integral(f, x, a, b)`)
    // the computer algebra command.
    const commas = whole(position + 1)?.commas;
    // Followed by an operation, a call is read in a formula:
    // `Vector(A, B)/2`.
    const closed = peek(1)?.type === "(" && group(tokens, position + 1);
    if (
        head.type === "identifier" &&
        peek(1)?.type === "(" &&
        isCommand(head.value as string) &&
        !(
            closed &&
            ["+", "-", "*", "/", "^"].includes(
                tokens[closed.end + 1]?.type ?? "eof",
            )
        ) &&
        !(
            casArity(head.value as string) &&
            (commas?.length !== 2 || commas[0] !== position + 3)
        )
    ) {
        // `Point(2*B - A)`: one argument, which no point on an object takes.
        const inner = whole(position + 1);
        if (
            /^point$/i.test(head.value as string) &&
            inner &&
            !inner.commas.length &&
            inner.end > position + 2
        )
            return {
                name,
                definition: {
                    kind: "pointFormula",
                    source: tuples(between(position + 1, inner.end)),
                },
            };
        return { name, definition: call(head.value as string) };
    }
    const coords = point();
    if (coords) return { name, definition: { kind: "point", coords } };
    // Coordinates that aren't all numbers, or polar ones: `(3; 60°)`.
    const pair = head.type === "(" ? whole(position) : null;
    if (pair?.semicolons.length === 1 && !pair.commas.length) {
        const [semicolon] = pair.semicolons;
        return {
            name,
            definition: {
                kind: "pointFormula",
                source: polar(
                    between(position, semicolon),
                    between(semicolon, pair.end),
                ),
            },
        };
    }
    if (pair?.commas.length) {
        if (pair.commas.length > 2) throw new TextError("coordinates");
        return {
            name,
            definition: {
                kind: "pointFormula",
                source: tuples(`[${between(position, pair.end)}]`),
            },
        };
    }
    return { name, definition: { kind: "formula", source: tuples(source) } };

    // `O, c =`: two names or more, separated by commas, before "=".
    function finals(): string[] | null {
        const found: string[] = [];
        let at = 0;
        while (tokens[at]?.type === "identifier") {
            found.push(tokens[at].value as string);
            if (tokens[at + 1]?.type === "=")
                return found.length > 1 ? found : null;
            if (tokens[at + 1]?.type !== ",") return null;
            at += 2;
        }
        return null;
    }

    // After the "=" of `f(x) =` or `f(x, y) =`, the variables being those
    // of functions; else 0.
    function declaration(): number {
        if (peek()?.type !== "identifier" || peek(1)?.type !== "(") return 0;
        let at = 2;
        do {
            const variable = tokens[at];
            if (
                variable?.type !== "identifier" ||
                !FUNCTION_VARIABLES.includes(variable.value as string)
            )
                return 0;
            at++;
        } while (tokens[at++]?.type === ",");
        return tokens[at - 1].type === ")" && tokens[at]?.type === "="
            ? at + 1
            : 0;
    }

    // A comparison outside brackets, of a formula reading x or y, which
    // isn't a statement nor a choice.
    function inequality(): boolean {
        let depth = 0;
        let compares = false;
        let reads = false;
        for (let index = position; index < tokens.length; index++) {
            const { type, value } = tokens[index];
            if (type === "(" || type === "[") depth++;
            else if (type === ")" || type === "]") depth--;
            else if (["=", "?", ";", "{"].includes(type)) return false;
            else if (!depth && COMPARISONS.has(type)) compares = true;
            else if (
                type === "identifier" &&
                (value === "x" || value === "y") &&
                tokens[index + 1]?.type !== "("
            )
                reads = true;
        }
        return compares && reads;
    }

    // The bracket opened at `at`, closed at the end of the line.
    function whole(at: number) {
        const found = group(tokens, at);
        return found && tokens[found.end + 1]?.type === "eof" ? found : null;
    }

    function between(open: number, close: number): string {
        return text.slice(ends[open], starts[close]).trim();
    }

    function next(): Token {
        const token = tokens[position++];
        if (!token)
            throw new TextError(
                "syntax",
                text.slice(ends[position - 2] ?? 0).trim(),
            );
        return token;
    }

    function expect(type: Token["type"]): void {
        const token = next();
        if (token.type !== type)
            throw new TextError(
                "expected",
                type === "eof" ? describe(token) : type,
            );
    }

    function call(command: string): Definition {
        position += 2;
        const args: ArgText[] = [];
        if (peek()?.type !== ")") {
            args.push(argument());
            while (peek()?.type === ",") {
                position++;
                args.push(argument());
            }
        }
        expect(")");
        expect("eof");
        return { kind: "call", command, args };
    }

    // Up to a comma or the call's ")".
    function argument(): ArgText {
        const start = position;
        let depth = 0;
        for (
            let type = peek()?.type;
            type && type !== "eof" && (depth || (type !== "," && type !== ")"));
            type = peek()?.type
        ) {
            if (type === "(" || type === "[" || type === "{") depth++;
            else if (type === ")" || type === "]" || type === "}") depth--;
            position++;
        }
        const arg = tokens.slice(start, position);
        if (!arg.length) throw new TextError("expected", describe(next()));
        if (arg.length === 1 && arg[0].type === "identifier")
            return { kind: "name", name: arg[0].value as string };
        if (arg.length === 1 && arg[0].type === "string")
            return {
                kind: "string",
                value: text
                    .slice(starts[start] + 1, ends[start] - 1)
                    .replace(/\\(.)/g, (_, escaped: string) =>
                        escaped === "n" ? "\n" : escaped,
                    ),
            };
        const value = signed(arg);
        return value === null
            ? // Read again as a line, which writes its coordinates.
              { kind: "formula", source: between(start - 1, position) }
            : { kind: "number", value };
    }

    // Two or three numbers between brackets, and nothing after.
    function point(): number[] | null {
        const coords: number[] = [];
        let at = position;
        if (tokens[at]?.type !== "(") return null;
        do {
            const length = tokens[at + 1]?.type === "-" ? 2 : 1;
            const value = signed(tokens.slice(at + 1, at + 1 + length));
            if (value === null) return null;
            coords.push(value);
            at += length + 1;
        } while (tokens[at]?.type === ",");
        if (
            tokens[at]?.type !== ")" ||
            tokens[at + 1]?.type !== "eof" ||
            coords.length < 2
        )
            return null;
        if (coords.length > 3) throw new TextError("coordinates");
        return coords;
    }
}

function describe(token: Token): string {
    if (token.type === "identifier") return token.value as string;
    if (token.type === "number") return String(token.value);
    return token.type === "eof" ? "" : token.type;
}

const PLAIN = /^[\p{L}_][\p{L}\p{N}_']*$/u;

export const formatName = (name: string): string =>
    PLAIN.test(name) ? name : `\`${name}\``;

// "'Page 1'!c", as a formula reads an object of another page, or cells
// (see TABLEUR.md): "!B3" of the page's sheet view, "Tableur2!B2:B21" of a
// sheet tab, "'Page 1'!!B3" of another page's sheet view.
export const externalSource = (page: string, name: string): string =>
    `${!page || /^[\p{L}_][\p{L}\p{N}_]*$/u.test(page) ? page : `'${page.replace(/[\\']/g, "\\$&")}'`}!${/^!?[A-Z]+\d+(:[A-Z]+\d+)?$/i.test(name) ? name : formatName(name)}`;

// A formula point's definition: its coordinates between brackets, unless
// they are numbers only, which a free point's are.
export const pointFormulaText = (source: string): string =>
    coordinatesText(source) ?? `Point(${source})`;

// The coordinates a point's formula gives, `(x, y)` or `(r; θ)`, else null;
// all numbers only if `numeric`, a line reading them as a free point.
export function coordinatesText(
    source: string,
    numeric = false,
): string | null {
    const coordinates = POLAR.exec(source);
    if (coordinates) return `(${coordinates[1]}; ${coordinates[2]})`;
    const { tokens, starts, ends } = lex(source);
    const items = tokens[0]?.type === "[" ? group(tokens, 0) : null;
    return items &&
        tokens[items.end + 1]?.type === "eof" &&
        items.commas.length &&
        items.commas.length <= 2 &&
        (numeric ||
            [0, ...items.commas].some(
                (comma, index) =>
                    signed(
                        tokens.slice(
                            comma + 1,
                            items.commas[index] ?? items.end,
                        ),
                    ) === null,
            ))
        ? `(${source.slice(ends[0], starts[items.end]).trim()})`
        : null;
}

// Between quotes, on one line: `\\`, `\"` and `\n` stand for a backslash,
// a quote and a line break.
export const quoteText = (text: string): string =>
    `"${text.replace(/[\\"]/g, "\\$&").replace(/\n/g, "\\n")}"`;

// Rounded as shown, the object keeping its own value.
export function formatNumber(value: number): string {
    if (!Number.isFinite(value)) return "NaN";
    return String(Math.round(value * 1e4) / 1e4 || 0);
}

// The text of a formula whose names are written anew, from the formula's
// own to the objects' (see Ex in DGO.md): names after "." are methods.
export function renameFormula(
    source: string,
    rename: (name: string, called: boolean) => string | undefined,
): string {
    const { tokens, starts, ends } = lex(source);
    let text = "";
    let end = 0;
    tokens.forEach((token, index) => {
        const name = token.value as string;
        // `f'(x)`, f's derivative.
        const primes = /'*$/.exec(name)![0];
        const called = tokens[index + 1]?.type === "(";
        const renamed =
            token.type === "identifier" &&
            tokens[index - 1]?.type !== "." &&
            (rename(name, called) ??
                (primes &&
                    rename(name.slice(0, -primes.length), called)?.concat(
                        primes,
                    )));
        if (!renamed) return;
        text += source.slice(end, starts[index]) + renamed;
        end = ends[index];
    });
    return text + source.slice(end);
}

// The source whose references to objects of other pages are written anew,
// if `rename` gives the page's and the object's new names.
export function renameExternals(
    source: string,
    rename: (page: string, name: string) => [string, string] | undefined,
): string {
    const { tokens, starts, ends } = lex(source);
    let text = "";
    let end = 0;
    tokens.forEach(({ type, page, value }, index) => {
        const renamed = type === "external" && rename(page!, value as string);
        if (!renamed) return;
        text += source.slice(end, starts[index]) + externalSource(...renamed);
        end = ends[index];
    });
    return text + source.slice(end);
}

// Read, as in GeoGebra, as the product of its letters, written apart: a
// name of letters that no object has, ending with a function's variable
// (`ax^2 + bx`), outside a call, a method or a program's own variables.
export function splitProducts(
    source: string,
    known: (name: string) => boolean,
): string {
    const { tokens, starts, ends, stop } = lex(source);
    if (
        stop !== null ||
        tokens.some(
            ({ type, value }) =>
                type === ";" ||
                type === "{" ||
                (type === "identifier" && value === "var"),
        )
    )
        return source;
    let text = "";
    let end = 0;
    tokens.forEach(({ type, value }, index) => {
        const name = value as string;
        if (
            type !== "identifier" ||
            !/^\p{L}+[xyzt]$/u.test(source.slice(starts[index], ends[index])) ||
            known(name) ||
            ["(", "."].includes(tokens[index + 1].type) ||
            tokens[index - 1]?.type === "."
        )
            return;
        text += source.slice(end, starts[index]) + [...name].join(" ");
        end = ends[index];
    });
    return text + source.slice(end);
}

const isElse = (token: Token | undefined) =>
    token?.type === "identifier" && token.value === "else";

// A program laid out one statement a line, indented by its braces: only
// the spaces and line breaks between its tokens change.
export function formatProgram(source: string): string {
    const { tokens, starts, ends, stop } = lex(source);
    if (stop !== null) return source;
    const lines: string[] = [];
    let line = "";
    let depth = 0;
    // A loop's header keeps its semicolons.
    let parens = 0;
    const flush = () => {
        if (line) lines.push(line);
        line = "";
    };
    tokens.slice(0, -1).forEach((token, index) => {
        const raw = source.slice(starts[index], ends[index]);
        const next = tokens[index + 1];
        if (token.type === "}") {
            flush();
            depth = Math.max(depth - 1, 0);
        }
        if (!line) line = "    ".repeat(depth) + raw;
        else
            line +=
                (starts[index] > ends[index - 1] ||
                token.type === "{" ||
                isElse(token)
                    ? " "
                    : "") + raw;
        if (token.type === "(") parens++;
        else if (token.type === ")") parens--;
        else if (token.type === "{") {
            depth++;
            flush();
        } else if (
            (token.type === ";" && parens <= 0) ||
            (token.type === "}" && next.type !== ";" && !isElse(next))
        )
            flush();
    });
    flush();
    return lines.join("\n");
}

// A command's line laid out within `width` characters: a call or a tuple
// too long for it gives each argument a line, indented, the short ones
// that follow each other sharing one; a formula stays whole.
export function formatCall(source: string, width: number): string {
    const { tokens, starts, ends, stop } = lex(source);
    if (stop !== null) return source;
    const flat = (from: number, to: number): string =>
        tokens
            .slice(from, to)
            .map(
                (_, index) =>
                    (index && starts[from + index] > ends[from + index - 1]
                        ? " "
                        : "") +
                    source.slice(starts[from + index], ends[from + index]),
            )
            .join("");
    const lay = (from: number, to: number, indent: string): string => {
        const text = flat(from, to);
        if (indent.length + text.length <= width || to - from < 2) return text;
        let open = to - 1;
        for (let depth = 0; open >= from; open--) {
            const { type } = tokens[open];
            if (type === ")" || type === "]") depth++;
            else if ((type === "(" || type === "[") && !--depth) break;
        }
        const found = open >= from ? group(tokens, open) : null;
        if (
            !found?.commas.length ||
            open - from > 1 ||
            (open > from && tokens[from].type !== "identifier")
        )
            return text;
        const inner = indent + "    ";
        const bounds = [open, ...found.commas, to - 1];
        const lines: string[] = [];
        let shared = false;
        bounds.slice(1).forEach((end, index) => {
            const arg = lay(bounds[index] + 1, end, inner);
            const last = lines.length - 1;
            const single = !arg.includes("\n");
            if (
                shared &&
                single &&
                lines[last].length + arg.length + 2 <= width
            )
                lines[last] += `, ${arg}`;
            else lines.push(inner + arg);
            shared = single;
        });
        return `${flat(from, open + 1)}\n${lines.join(",\n")}${flat(to - 1, to)}`;
    };
    return lay(0, tokens.length - 1, "");
}

// A line laid out on several, back on one: a line break and its
// indentation read as a space, and as nothing inside a bracket.
export const joinLines = (text: string): string =>
    text
        .replace(/([([{])\s*\n\s*/g, "$1")
        .replace(/\s*\n\s*(?=[)\]}])/g, "")
        .replace(/\s*\n\s*/g, " ")
        .trim();

// A method the grammar doesn't know, called on an object: `s.setColor(`.
export function unknownMethod(source: string): string | null {
    const { tokens } = lex(source);
    for (const [index, token] of tokens.entries()) {
        const [object, name] = [tokens[index - 1], tokens[index + 1]];
        if (
            token.type === "." &&
            object?.type === "identifier" &&
            object.value !== "Math" &&
            name?.type === "identifier" &&
            tokens[index + 2]?.type === "(" &&
            !/^(?:d[xyzt]|join)$/.test(name.value as string) &&
            !((name.value as string) in METHOD_ARITY)
        )
            return name.value as string;
    }
    return null;
}

const OPENING: Partial<Record<Token["type"], Token["type"]>> = {
    ")": "(",
    "]": "[",
    "}": "{",
};

// The line where the grammar stops reading the program, or where one of its
// brackets doesn't match: null when it reads them all.
export function syntaxLine(source: string): number | null {
    const { tokens, starts, stop } = lex(source);
    const open: number[] = [];
    let at = stop;
    for (const [index, { type }] of tokens.entries()) {
        if (type === "(" || type === "[" || type === "{") open.push(index);
        else if (
            OPENING[type] &&
            tokens[open.pop() ?? -1]?.type !== OPENING[type]
        ) {
            at = starts[index];
            break;
        }
    }
    if (at === null && open.length) at = starts[open.pop()!];
    return at === null ? null : source.slice(0, at).split("\n").length;
}

// What is being typed at the end of `text`: a command, or a formula's name
// or function, at the start of the line (after `name =` in a formula);
// an argument of a call, with the arguments before it (a hole where one
// isn't a name or a number); a name or a function after an operator (free);
// and the start of the word typed.
export type ArgumentCompletion = {
    kind: "argument";
    command: string;
    position: number;
    args: (Operand | { kind: "formula"; source: string } | undefined)[];
    prefix: string;
};

export type Completion =
    | { kind: "command"; prefix: string; formula: boolean }
    | { kind: "free"; prefix: string }
    | ArgumentCompletion;

const OPERANDS = new Set<Token["type"]>([
    "identifier",
    "number",
    "string",
    "imaginary",
    ")",
    "]",
    ".",
    "++",
    "--",
]);

export function completionAt(text: string): Completion | null {
    const prefix = /[\p{L}_$][\p{L}\p{M}\p{N}_$']*$/u.exec(text)?.[0] ?? "";
    const { tokens, starts, ends } = lex(
        text.slice(0, text.length - prefix.length),
    );
    if (tokens.pop()?.type !== "eof") return null;
    type Call = Omit<ArgumentCompletion, "kind" | "prefix"> & {
        start: number;
    };
    // Null for a bracket that isn't a call's.
    const brackets: (Call | null)[] = [];
    tokens.forEach((token, index) => {
        const previous = tokens[index - 1];
        const call = brackets[brackets.length - 1];
        if (token.type === "(" || token.type === "[" || token.type === "{")
            brackets.push(
                token.type === "(" &&
                    previous?.type === "identifier" &&
                    tokens[index - 2]?.type !== "."
                    ? {
                          command: previous.value as string,
                          position: 0,
                          args: [],
                          start: index + 1,
                      }
                    : null,
            );
        else if (token.type === "," && call) {
            const arg = tokens.slice(call.start, index);
            const value = signed(arg);
            if (arg.length === 1 && arg[0].type === "identifier")
                call.args[call.position] = {
                    kind: "name",
                    name: arg[0].value as string,
                };
            else if (value !== null)
                call.args[call.position] = { kind: "number", value };
            else if (
                arg[0]?.type === "identifier" &&
                arg[1]?.type === "(" &&
                arg.at(-1)?.type === ")"
            )
                call.args[call.position] = {
                    kind: "formula",
                    source: text.slice(starts[call.start], ends[index - 1]),
                };
            call.position++;
            call.start = index + 1;
        } else if (
            token.type === ")" ||
            token.type === "]" ||
            token.type === "}"
        )
            brackets.pop();
    });
    const last = tokens[tokens.length - 1];
    const call = brackets[brackets.length - 1];
    if (call && (last.type === "(" || last.type === ",")) {
        const { command, position, args } = call;
        return { kind: "argument", command, position, args, prefix };
    }
    if (!last) return { kind: "command", prefix, formula: false };
    if (
        tokens.length === 2 &&
        tokens[0].type === "identifier" &&
        last.type === "="
    )
        return { kind: "command", prefix, formula: true };
    return OPERANDS.has(last.type) ? null : { kind: "free", prefix };
}

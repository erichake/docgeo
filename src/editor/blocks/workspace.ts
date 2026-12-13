import * as Blockly from "blockly/core";
import "blockly/blocks";
import { $ } from "../../dom";
import type { Program } from "../../import/dgp_formula";
import { PALETTE } from "../../objects/expression_list_object";
import { BLOCK_MESSAGES, type BlockMessage } from "./messages";
import {
    blocksProgram,
    EVENT_HATS,
    FONT_ALIGNS,
    FONT_STYLES,
    isProcedure,
    programBlocks,
    stackState,
    STYLE_METHODS,
    TURTLE_FONTS,
    type BlockState,
    type WorkspaceState,
} from "./program_blocks";
import type { ProgramHat } from "./view";

// The figure the blocks name objects of, in the editor's language.
export interface BlocksFigure {
    lang: string;
    // A name as a program writes it.
    format(name: string): string;
    objects(): string[];
    // The names the turtles are known by (see TURTLE_GET).
    turtles(): string[];
    // DGPad's Blockly globals, which the figure's programs share.
    globals(): string[];
    // Asks a text to type (`value`), or a confirmation, null when
    // cancelled.
    dialog(
        question: { text: string; value?: string; ok: string; cancel?: string },
        done: (answer: string | null) => void,
    ): void;
}

// Blockly's texts, by DocGeo's language.
const LOCALES: Record<string, () => Promise<object>> = {
    ar: () => import("blockly/msg/ar"),
    de: () => import("blockly/msg/de"),
    el: () => import("blockly/msg/el"),
    en: () => import("blockly/msg/en"),
    es: () => import("blockly/msg/es"),
    fr: () => import("blockly/msg/fr"),
    hi: () => import("blockly/msg/hi"),
    it: () => import("blockly/msg/it"),
    nl: () => import("blockly/msg/nl"),
    pt: () => import("blockly/msg/pt"),
    zh: () => import("blockly/msg/zh-hans"),
    "zh-TW": () => import("blockly/msg/zh-hant"),
};

// As Scratch's: the block, its menus a little darker, its outline darker
// still, which sets apart the blocks of a stack.
const TURTLE = ["#0d9488", "#0b8277", "#086b62"];
const FIGURE = ["#b45309", "#9e4808", "#813b06"];
const PROGRAM = ["#2563eb", "#1f55cf", "#1a46ab"];
// DGPad's, for its globals.
const GLOBAL = ["#4f7fa0", "#456f8c", "#3a5e77"];
// Where a program starts: Scratch's "when the green flag is clicked".
const START = ["#ffbf00", "#e6ac00", "#cc9900"];
const SENSING = ["#5cb1d6", "#47a8d1", "#2e8eb8"];

let figure: BlocksFigure;
// The globals created in the blocks, the figure's once a program sets them.
const created = new Set<string>();
const globals = () => [...new Set([...figure.globals(), ...created])];
// The objects the programs shown name, the figure's or not (DGPad sets
// nothing of an object it lacks): their dropdowns keep them.
const named = new Set<string>();
const objects = () => [...new Set([...figure.objects(), ...named])];

function nameObjects(block: BlockState | undefined): void {
    if (!block) return;
    const { NAME, OBJECT } = block.fields ?? {};
    if (block.type.startsWith("dg_global_")) created.add(String(NAME));
    else if (block.type === "dg_object") named.add(String(NAME));
    else if (OBJECT !== undefined) named.add(String(OBJECT));
    Object.values(block.inputs ?? {}).forEach((input) =>
        nameObjects(input.block),
    );
    nameObjects(block.next?.block);
}

const options = (names: string[]): Blockly.MenuOption[] =>
    names.length ? names.map((name) => [name, name]) : [["?", ""]];

// The objects of the figure a dropdown chooses among.
function objectField(list: () => string[]): () => Blockly.MenuOption[] {
    return () => options(list());
}

const msg = (key: BlockMessage) => `%{BKY_DG_${key}}`;

const EVENT_MESSAGES: Record<string, BlockMessage> = {
    drag: "WHEN_DRAGGED",
    down: "WHEN_PRESSED",
    up: "WHEN_RELEASED",
    click: "WHEN_CLICKED",
    change: "WHEN_CHANGED",
    init: "WHEN_OPENED",
};

const statement = { previousStatement: null, nextStatement: null };

const number = (name: string) => ({
    type: "input_value",
    name,
    check: ["Number", "String", "Array"],
});

const choice = (name: string, keys: [BlockMessage, string][]) => ({
    type: "field_dropdown",
    name,
    options: keys.map(([key, value]) => [msg(key), value]),
});

// DocGeo's blocks: the turtle's DGPad had, and what reads the figure.
function defineBlocks(): void {
    const turtle = { ...statement, style: "turtle_blocks" };
    Blockly.common.defineBlocksWithJsonArray([
        {
            type: "dg_turtle",
            message0: msg("TURTLE"),
            args0: [{ type: "field_label_serializable", name: "POINT" }],
            nextStatement: null,
            style: "start_blocks",
        },
        {
            type: "dg_program",
            message0: msg("PROGRAM"),
            nextStatement: null,
            style: "start_blocks",
        },
        // Of the object whose programs show, said in one label.
        ...Object.values(EVENT_HATS).map((type) => ({
            type,
            message0: "%1",
            args0: [{ type: "field_label_serializable", name: "TEXT" }],
            nextStatement: null,
            style: "start_blocks",
        })),
        {
            type: "dg_return",
            message0: msg("RETURN"),
            args0: [{ type: "input_value", name: "VALUE" }],
            previousStatement: null,
            style: "program_blocks",
        },
        {
            type: "turtle_move",
            message0: msg("MOVE"),
            args0: [
                choice("DIR", [
                    ["FORWARD", "forward"],
                    ["BACKWARD", "backward"],
                ]),
                number("VALUE"),
                choice("UNITS", [
                    ["PIXELS", "px"],
                    ["UNITS", "un"],
                ]),
            ],
            inputsInline: true,
            ...turtle,
        },
        {
            type: "turtle_turn",
            message0: msg("TURN"),
            args0: [
                choice("DIR", [
                    ["LEFT", "left"],
                    ["RIGHT", "right"],
                ]),
                number("VALUE"),
            ],
            inputsInline: true,
            ...turtle,
        },
        {
            type: "turtle_rotate",
            message0: msg("ROTATE"),
            args0: [
                choice("DIR", [
                    ["UP", "up"],
                    ["DOWN", "down"],
                    ["LEFT", "left"],
                    ["RIGHT", "right"],
                ]),
                number("VALUE"),
            ],
            inputsInline: true,
            ...turtle,
        },
        {
            type: "turtle_pen",
            message0: "%1",
            args0: [
                choice("PEN", [
                    ["PEN_UP", "up"],
                    ["PEN_DOWN", "down"],
                ]),
            ],
            ...turtle,
        },
        {
            type: "turtle_colour",
            message0: msg("COLOUR"),
            args0: [{ type: "input_value", name: "N" }],
            inputsInline: true,
            ...turtle,
            extensions: ["dg_pen_colour"],
        },
        ...(
            [
                ["turtle_colour_rgb", "COLOUR_RGB", "RGB"],
                ["turtle_colour_increment", "COLOUR_INCREMENT", "COL"],
                ["turtle_fill", "FILL", "OP"],
                ["turtle_print", "PRINT", "TEXT"],
                ["turtle_turn_pt", "TURN_PT", "VALUE"],
                ["turtle_join_pt", "JOIN_PT", "VALUE"],
                ["turtle_precision", "PRECISION", "N"],
            ] as [string, BlockMessage, string][]
        ).map(([type, key, input]) => ({
            type,
            message0: msg(key),
            args0: [{ type: "input_value", name: input }],
            inputsInline: true,
            ...turtle,
        })),
        ...(
            [
                ["turtle_width", "WIDTH"],
                ["turtle_width_increment", "WIDTH_INCREMENT"],
            ] as [string, BlockMessage][]
        ).map(([type, key]) => ({
            type,
            message0: msg(key),
            args0: [
                choice("WHAT", [
                    ["PEN_WIDTH", "pen"],
                    ["POINT_SIZE", "points"],
                ]),
                number("WIDTH"),
            ],
            inputsInline: true,
            ...turtle,
        })),
        {
            type: "turtle_font",
            message0: msg("FONT"),
            args0: [
                {
                    type: "field_dropdown",
                    name: "FONT",
                    options: TURTLE_FONTS.map((font) => [font, font]),
                },
                { type: "field_number", name: "SIZE", value: 20, min: 1 },
                choice(
                    "STYLE",
                    FONT_STYLES.map((style) => [
                        style.toUpperCase() as BlockMessage,
                        style,
                    ]),
                ),
                choice("ALIGN", [
                    ["CENTER", "center"],
                    ["LEFT", "left"],
                    ["RIGHT", "right"],
                ] satisfies [BlockMessage, (typeof FONT_ALIGNS)[number]][]),
            ],
            ...turtle,
        },
        {
            type: "turtle_image",
            message0: msg("IMAGE"),
            args0: ["URL", "W", "H", "Z", "O"].map((name) => ({
                type: "input_value",
                name,
            })),
            ...turtle,
        },
        { type: "turtle_reset", message0: msg("RESET"), ...turtle },
        {
            type: "turtle_position",
            message0: msg("POSITION"),
            output: "Array",
            style: "turtle_blocks",
        },
        {
            type: "turtle_get",
            message0: msg("GET"),
            args0: [number("NUM"), { type: "input_dummy", name: "NAME" }],
            inputsInline: true,
            output: "Array",
            style: "turtle_blocks",
            extensions: ["dg_turtle_name"],
        },
        {
            type: "turtle_length",
            message0: msg("LENGTH"),
            args0: [{ type: "input_dummy", name: "NAME" }],
            output: "Number",
            style: "turtle_blocks",
            extensions: ["dg_turtle_name"],
        },
        {
            type: "dg_object",
            message0: "%1",
            args0: [{ type: "input_dummy", name: "NAME" }],
            output: null,
            style: "figure_blocks",
            extensions: ["dg_object_name"],
        },
        {
            type: "dg_point",
            message0: msg("POINT"),
            args0: [number("X"), number("Y")],
            inputsInline: true,
            output: "Array",
            style: "figure_blocks",
        },
        {
            type: "dg_point3",
            message0: msg("POINT3"),
            args0: [number("X"), number("Y"), number("Z")],
            inputsInline: true,
            output: "Array",
            style: "figure_blocks",
        },
        {
            type: "dg_coordinate",
            message0: msg("COORDINATE"),
            args0: [
                choice("AXIS", [
                    ["ABSCISSA", "x"],
                    ["ORDINATE", "y"],
                    ["APPLICATE", "z"],
                ]),
                { type: "input_value", name: "POINT" },
            ],
            inputsInline: true,
            output: "Number",
            style: "figure_blocks",
        },
        {
            type: "dg_distance",
            message0: msg("DISTANCE"),
            args0: [
                { type: "input_value", name: "A" },
                { type: "input_value", name: "B" },
            ],
            inputsInline: true,
            output: "Number",
            style: "figure_blocks",
        },
        {
            type: "dg_angle",
            message0: msg("ANGLE"),
            args0: [
                {
                    type: "field_dropdown",
                    name: "TYPE",
                    options: [
                        ["180°", "Angle180"],
                        ["360°", "Angle360"],
                    ],
                },
                { type: "input_value", name: "A" },
                { type: "input_value", name: "B" },
                { type: "input_value", name: "C" },
            ],
            inputsInline: true,
            output: "Number",
            style: "figure_blocks",
        },
        {
            type: "dg_view",
            message0: "%1",
            args0: [
                choice("NAME", [
                    ["VIEW_WIDTH", "windoww"],
                    ["VIEW_HEIGHT", "windowh"],
                    ["VIEW_CX", "windowcx"],
                    ["VIEW_CY", "windowcy"],
                    ["VIEW_LEFT", "windowL"],
                    ["VIEW_RIGHT", "windowR"],
                    ["VIEW_TOP", "windowT"],
                    ["VIEW_BOTTOM", "windowB"],
                    ["VIEW_PIXEL", "pixel"],
                    ["VIEW_PHI", "phi"],
                    ["VIEW_THETA", "theta"],
                ]),
            ],
            output: "Number",
            style: "figure_blocks",
        },
        {
            type: "dg_expression",
            message0: msg("EXPRESSION"),
            args0: [{ type: "field_input", name: "TEXT", text: "f(x)" }],
            output: null,
            style: "figure_blocks",
        },
        {
            type: "dg_degrees",
            message0: msg("DEGREES"),
            args0: [number("VALUE")],
            inputsInline: true,
            output: "Number",
            style: "math_blocks",
        },
        {
            type: "dg_style",
            message0: msg("STYLE"),
            args0: [
                choice(
                    "METHOD",
                    STYLE_METHODS.map((method) => [
                        STYLE_LABELS[method],
                        method,
                    ]),
                ),
                { type: "input_dummy", name: "OBJECT" },
                number("VALUE"),
            ],
            inputsInline: true,
            ...statement,
            style: "figure_blocks",
            extensions: ["dg_style_object"],
        },
        {
            type: "dg_view_direction",
            message0: msg("VIEW_DIRECTION"),
            args0: [{ type: "input_value", name: "VECTOR" }],
            inputsInline: true,
            ...statement,
            style: "figure_blocks",
        },
        {
            type: "dg_show_grid",
            message0: msg("SHOW_GRID"),
            args0: [{ type: "input_value", name: "SHOWN" }],
            inputsInline: true,
            ...statement,
            style: "figure_blocks",
        },
        {
            type: "dg_center_view",
            message0: msg("CENTER_VIEW"),
            args0: [{ type: "input_value", name: "POINT" }],
            inputsInline: true,
            ...statement,
            style: "figure_blocks",
        },
        {
            type: "dg_clear_traces",
            message0: msg("CLEAR_TRACES"),
            ...statement,
            style: "figure_blocks",
        },
        {
            type: "dg_background",
            message0: msg("BACKGROUND"),
            args0: [number("R"), number("G"), number("B")],
            inputsInline: true,
            ...statement,
            style: "figure_blocks",
        },
        {
            type: "dg_show_axis",
            message0: msg("SHOW_AXIS"),
            args0: [
                {
                    type: "field_dropdown",
                    name: "AXIS",
                    options: ["x", "y", "z"].map((name, axis) => [
                        name,
                        String(axis),
                    ]),
                },
                { type: "input_value", name: "SHOWN" },
            ],
            inputsInline: true,
            ...statement,
            style: "figure_blocks",
        },
        {
            type: "dg_set_value",
            message0: msg("SET_VALUE"),
            args0: [
                { type: "input_dummy", name: "OBJECT" },
                { type: "input_value", name: "VALUE" },
            ],
            inputsInline: true,
            ...statement,
            style: "figure_blocks",
            extensions: ["dg_style_object"],
        },
        {
            type: "dg_global_get",
            message0: msg("GLOBAL_GET"),
            args0: [{ type: "input_dummy", name: "NAME" }],
            output: null,
            style: "global_blocks",
            extensions: ["dg_global_name"],
        },
        ...(
            [
                ["dg_global_set", "GLOBAL_SET", "VALUE"],
                ["dg_global_inc", "GLOBAL_INC", "DELTA"],
            ] as [string, BlockMessage, string][]
        ).map(([type, key, input]) => ({
            type,
            message0: msg(key),
            args0: [
                { type: "input_dummy", name: "NAME" },
                { type: "input_value", name: input },
            ],
            inputsInline: true,
            ...statement,
            style: "global_blocks",
            extensions: ["dg_global_name"],
        })),
        // DGPad's, of an item counted from 1.
        {
            type: "dg_list_get",
            message0: "%1 [ %2 ]",
            args0: [{ type: "input_value", name: "LIST" }, number("INDEX")],
            inputsInline: true,
            output: null,
            style: "list_blocks",
        },
        {
            type: "dg_list_last",
            message0: msg("LIST_LAST"),
            args0: [{ type: "input_value", name: "LIST" }],
            inputsInline: true,
            output: null,
            style: "list_blocks",
        },
        {
            type: "dg_list_set",
            message0: "%1 [ %2 ] = %3",
            args0: [
                { type: "input_value", name: "LIST" },
                number("INDEX"),
                { type: "input_value", name: "VALUE" },
            ],
            inputsInline: true,
            ...statement,
            style: "list_blocks",
        },
        {
            type: "dg_list_push",
            message0: msg("LIST_PUSH"),
            args0: [
                { type: "input_value", name: "VALUE" },
                { type: "input_value", name: "LIST" },
            ],
            inputsInline: true,
            ...statement,
            style: "list_blocks",
        },
        {
            type: "dg_list_break",
            message0: msg("LIST_BREAK"),
            args0: [{ type: "input_value", name: "LIST" }],
            inputsInline: true,
            ...statement,
            style: "list_blocks",
        },
        {
            type: "dg_list_remove",
            message0: msg("LIST_REMOVE"),
            args0: [
                choice("WHERE", [
                    ["ITEM_FIRST", "shift"],
                    ["ITEM_LAST", "pop"],
                ]),
                { type: "input_value", name: "LIST" },
            ],
            inputsInline: true,
            ...statement,
            style: "list_blocks",
        },
        {
            type: "dg_alert",
            message0: msg("ALERT"),
            args0: [{ type: "input_value", name: "TEXT" }],
            inputsInline: true,
            ...statement,
            style: "text_blocks",
        },
        {
            type: "dg_print",
            message0: msg("CONSOLE"),
            args0: [
                { type: "input_value", name: "VALUE" },
                choice("NEWLINE", [
                    ["CONSOLE_LF", "Println"],
                    ["CONSOLE_NO_LF", "Print"],
                ]),
            ],
            inputsInline: true,
            ...statement,
            style: "text_blocks",
        },
        {
            type: "dg_ask",
            message0: msg("ASK"),
            args0: [{ type: "input_value", name: "TEXT" }],
            inputsInline: true,
            ...statement,
            style: "sensing_blocks",
        },
        {
            type: "dg_answer",
            message0: msg("ANSWER"),
            output: null,
            style: "sensing_blocks",
        },
        {
            type: "dg_wait",
            message0: msg("WAIT"),
            args0: [{ type: "input_value", name: "MS", check: "Number" }],
            inputsInline: true,
            ...statement,
            style: "loop_blocks",
        },
        {
            type: "dg_style_arrow",
            message0: msg("STYLE_ARROW"),
            args0: [
                { type: "input_dummy", name: "OBJECT" },
                number("W"),
                number("H"),
            ],
            inputsInline: true,
            ...statement,
            style: "figure_blocks",
            extensions: ["dg_style_object"],
        },
        {
            type: "dg_style_rgb",
            message0: msg("STYLE_RGB"),
            args0: [
                { type: "input_dummy", name: "OBJECT" },
                number("R"),
                number("G"),
                number("B"),
            ],
            inputsInline: true,
            ...statement,
            style: "figure_blocks",
            extensions: ["dg_style_object"],
        },
    ]);
}

const STYLE_LABELS: Record<string, BlockMessage> = {
    setHidden: "HIDDEN",
    setShowName: "SHOW_NAME",
    setAnimated: "ANIMATED",
    setTrace: "TRACE",
    setCaption: "CAPTION",
    setOpacity: "OPACITY",
    setSize: "SIZE",
    setPrecision: "DECIMALS",
    setIncrement: "INCREMENT",
    setLayer: "LAYER",
    setDash: "DASH",
};

// As DGPad's, beside the pen colour number: the colour of the number typed,
// which its palette types (see the turtle's PALETTE).
class PenColour extends Blockly.Field<string> {
    constructor() {
        super("#000");
    }

    override isSerializable(): boolean {
        return false;
    }

    protected override initView(): void {
        this.createBorderRect_();
        this.getBorderRect().style.fillOpacity = "1";
        this.getBorderRect().setAttribute("stroke", "#fff");
        this.update();
    }

    protected override updateSize_(): void {
        const constants = this.getConstants()!;
        this.size_.width = constants.FIELD_COLOUR_DEFAULT_WIDTH;
        this.size_.height = constants.FIELD_COLOUR_DEFAULT_HEIGHT;
        this.positionBorderRect_();
    }

    private number(): Blockly.Block | null {
        const target = this.getSourceBlock()!.getInputTargetBlock("N");
        return target?.type === "math_number" ? target : null;
    }

    // Only beside a number, as the engine colours it.
    update(): void {
        const number = this.number();
        if (number) {
            const n = Number(number.getFieldValue("NUM"));
            this.getBorderRect().style.fill = `#${PALETTE[(n - 1) % 70] ?? "000000"}`;
        }
        if (this.isVisible() !== !!number) this.setVisible(!!number);
    }

    protected override showEditor_(): void {
        const grid = $.create("div").cls("dge-pen-colours");
        PALETTE.forEach((hex, i) =>
            grid.add(
                $.create("button")
                    .stl("background", `#${hex}`)
                    .tap(() => {
                        this.number()?.setFieldValue(i + 1, "NUM");
                        Blockly.DropDownDiv.hideIfOwner(this);
                    }),
            ),
        );
        Blockly.DropDownDiv.getContentDiv().appendChild(grid.dom());
        Blockly.DropDownDiv.setColour("#fff", "#cbd5e1");
        Blockly.DropDownDiv.showPositionedByField(this, () => grid.dispose());
    }
}

// A dropdown of the figure's objects, appended to the input named as its
// field.
function registerObjectFields(): void {
    Blockly.Extensions.register(
        "dg_pen_colour",
        function (this: Blockly.Block) {
            const swatch = new PenColour();
            this.appendDummyInput().appendField(swatch);
            this.setOnChange(() => swatch.getSvgRoot() && swatch.update());
        },
    );
    const field = (name: string, list: () => string[]) =>
        function (this: Blockly.Block) {
            this.getInput(name)!.appendField(
                new Blockly.FieldDropdown(objectField(list)),
                name,
            );
        };
    Blockly.Extensions.register("dg_object_name", field("NAME", objects));
    Blockly.Extensions.register("dg_style_object", field("OBJECT", objects));
    Blockly.Extensions.register(
        "dg_turtle_name",
        field("NAME", () => figure.turtles()),
    );
    Blockly.Extensions.register("dg_global_name", field("NAME", globals));
}

// The first block of one of the programs shown together.
function hatBlock({ kind, object }: ProgramHat): BlockState {
    if (kind === "turtle")
        return { type: "dg_turtle", fields: { POINT: object } };
    if (kind === "program") return { type: "dg_program" };
    return {
        type: EVENT_HATS[kind],
        fields: {
            TEXT: Blockly.Msg[`DG_${EVENT_MESSAGES[kind]}`].replace(
                "%1",
                object,
            ),
        },
    };
}

// The first block of the program `key` has this id, or, folded by the
// user, this one.
const ROOT = "dge:";
const FOLDED = "dgf:";

// The blocks of a stack but its first one.
function blockCount(state: BlockState): number {
    const inner = (block: BlockState | undefined): number =>
        block
            ? 1 +
              Object.values(block.inputs ?? {}).reduce(
                  (sum, input) => sum + inner(input.block),
                  0,
              ) +
              inner(block.next?.block)
            : 0;
    return inner(state) - 1;
}

// A pill with the number of blocks a folded stack holds.
function pill(count: number): [string, number] {
    const text = String(count);
    const width = 12 + 7 * text.length;
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="18"><rect width="${width}" height="18" rx="9" fill="#fff"/><text x="${width / 2}" y="13" text-anchor="middle" font-family="system-ui,sans-serif" font-size="12" font-weight="700" fill="#996600">${text}</text></svg>`;
    return [`data:image/svg+xml,${encodeURIComponent(svg)}`, width];
}

// What a first block dropped from the toolbox starts.
const STARTS: Record<string, string> = {
    dg_turtle: "turtle",
    dg_program: "program",
    ...Object.fromEntries(
        Object.entries(EVENT_HATS).map(([gesture, type]) => [type, gesture]),
    ),
};

// The blocks copied, kept in the browser as in DGPad, for another object or
// another figure, or for this page where storage is refused.
const CLIPBOARD = "docgeo-blocks-clipboard";
let clipboard: string | null = null;

function storedClipboard(): string | null {
    try {
        return localStorage.getItem(CLIPBOARD) ?? clipboard;
    } catch {
        return clipboard;
    }
}

const shadow = (type: string, fields: Record<string, unknown>) => ({
    shadow: { type, fields },
});
const num = (value: number) => shadow("math_number", { NUM: value });
const block = (type: string, inputs?: Record<string, unknown>) => ({
    kind: "block",
    type,
    ...(inputs && { inputs }),
});

// The blocks of the programs `kinds` (a turtle's, an event's, another's,
// which returns a value), and the first blocks of the programs `starts` the
// object `owner` can still have.
function toolbox(kinds: string[], owner: string, starts: string[]) {
    const turtle = kinds.includes("turtle");
    const text = (key: BlockMessage) => Blockly.Msg[`DG_${key}`];
    return {
        kind: "categoryToolbox",
        contents: [
            ...(starts.length
                ? [
                      {
                          kind: "category",
                          name: text("CAT_EVENTS"),
                          categorystyle: "event_category",
                          contents: starts.map((start) => ({
                              kind: "block",
                              ...hatBlock({
                                  key: "",
                                  kind: start,
                                  object: owner,
                              }),
                          })),
                      },
                  ]
                : []),
            ...(turtle
                ? [
                      {
                          kind: "category",
                          name: text("CAT_TURTLE"),
                          categorystyle: "turtle_category",
                          contents: [
                              block("turtle_move", { VALUE: num(50) }),
                              block("turtle_turn", { VALUE: num(90) }),
                              block("turtle_pen"),
                              block("turtle_colour", { N: num(1) }),
                              block("turtle_colour_increment", {
                                  COL: num(1),
                              }),
                              block("turtle_width", { WIDTH: num(3) }),
                              block("turtle_width_increment", {
                                  WIDTH: num(1),
                              }),
                              block("turtle_fill", { OP: num(50) }),
                              block("turtle_print", {
                                  TEXT: shadow("text", { TEXT: "" }),
                              }),
                              block("turtle_font"),
                              block("turtle_image", {
                                  URL: shadow("text", { TEXT: "" }),
                                  W: num(-1),
                                  H: num(-1),
                                  Z: num(1),
                                  O: num(1),
                              }),
                              block("turtle_turn_pt"),
                              block("turtle_join_pt"),
                              block("turtle_reset"),
                              block("turtle_position"),
                              block("turtle_get", { NUM: num(1) }),
                              block("turtle_length"),
                              block("turtle_rotate", { VALUE: num(90) }),
                              block("turtle_precision", { N: num(2) }),
                          ],
                      },
                  ]
                : []),
            {
                kind: "category",
                name: text("CAT_LOOPS"),
                categorystyle: "loop_category",
                contents: [
                    block("controls_repeat_ext", { TIMES: num(4) }),
                    block("controls_for", {
                        FROM: num(1),
                        TO: num(10),
                        BY: num(1),
                    }),
                    block("controls_whileUntil"),
                    block("controls_flow_statements"),
                    block("dg_wait", { MS: num(500) }),
                ],
            },
            {
                kind: "category",
                name: text("CAT_LOGIC"),
                categorystyle: "logic_category",
                contents: [
                    block("controls_if"),
                    {
                        ...block("controls_if"),
                        extraState: { hasElse: true },
                    },
                    block("logic_compare"),
                    block("logic_operation"),
                    block("logic_negate"),
                    block("logic_boolean"),
                    block("logic_ternary"),
                ],
            },
            {
                kind: "category",
                name: text("CAT_MATH"),
                categorystyle: "math_category",
                contents: [
                    block("math_number"),
                    block("math_arithmetic", { A: num(1), B: num(1) }),
                    block("math_single", { NUM: num(9) }),
                    block("math_trig", { NUM: num(45) }),
                    block("math_constant"),
                    block("math_round", { NUM: num(3.1) }),
                    block("math_random_float"),
                    block("math_random_int", { FROM: num(1), TO: num(6) }),
                    block("math_modulo", {
                        DIVIDEND: num(64),
                        DIVISOR: num(10),
                    }),
                    block("dg_degrees", { VALUE: num(90) }),
                    block("math_on_list", {
                        LIST: {
                            block: {
                                type: "lists_create_with",
                                extraState: { itemCount: 2 },
                            },
                        },
                    }),
                ],
            },
            {
                kind: "category",
                name: text("CAT_TEXT"),
                categorystyle: "text_category",
                contents: [
                    block("text"),
                    block("text_join"),
                    block("dg_alert", {
                        TEXT: shadow("text", { TEXT: "" }),
                    }),
                    block("dg_print", {
                        VALUE: shadow("text", { TEXT: "" }),
                    }),
                ],
            },
            {
                kind: "category",
                name: text("CAT_SENSING"),
                categorystyle: "sensing_category",
                contents: [
                    block("dg_ask", {
                        TEXT: shadow("text", { TEXT: "" }),
                    }),
                    block("dg_answer"),
                ],
            },
            {
                kind: "category",
                name: text("CAT_LISTS"),
                categorystyle: "list_category",
                contents: [
                    {
                        ...block("lists_create_with"),
                        extraState: { itemCount: 0 },
                    },
                    block("lists_create_with"),
                    block("lists_repeat", { ITEM: num(0), NUM: num(5) }),
                    block("lists_length"),
                    block("dg_list_get", { INDEX: num(1) }),
                    block("dg_list_last"),
                    block("dg_list_set", { INDEX: num(1) }),
                    block("dg_list_push"),
                    block("dg_list_break"),
                    block("dg_list_remove"),
                ],
            },
            {
                kind: "category",
                name: text("CAT_VARIABLES"),
                categorystyle: "variable_category",
                custom: "VARIABLE",
            },
            {
                kind: "category",
                name: text("CAT_GLOBALS"),
                categorystyle: "global_category",
                custom: "DG_GLOBALS",
            },
            {
                kind: "category",
                name: text("CAT_FUNCTIONS"),
                categorystyle: "procedure_category",
                custom: "PROCEDURE",
            },
            {
                kind: "category",
                name: text("CAT_FIGURE"),
                categorystyle: "figure_category",
                contents: [
                    block("dg_object"),
                    block("dg_coordinate"),
                    block("dg_distance"),
                    block("dg_angle"),
                    block("dg_view"),
                    block("dg_expression"),
                    block("dg_point", { X: num(0), Y: num(0) }),
                    block("dg_point3", { X: num(0), Y: num(0), Z: num(0) }),
                    block("dg_set_value", { VALUE: num(0) }),
                    block("dg_style", { VALUE: num(1) }),
                    block("dg_style_rgb", {
                        R: num(0),
                        G: num(0),
                        B: num(255),
                    }),
                    block("dg_style_arrow", { W: num(16), H: num(5) }),
                    block("dg_show_axis", {
                        SHOWN: shadow("logic_boolean", { BOOL: "TRUE" }),
                    }),
                    block("dg_show_grid", {
                        SHOWN: shadow("logic_boolean", { BOOL: "TRUE" }),
                    }),
                    block("dg_center_view", {
                        POINT: {
                            block: {
                                type: "dg_point",
                                inputs: { X: num(0), Y: num(0) },
                            },
                        },
                    }),
                    block("dg_clear_traces"),
                    block("dg_background", {
                        R: num(255),
                        G: num(255),
                        B: num(255),
                    }),
                    block("dg_view_direction", {
                        VECTOR: {
                            block: {
                                type: "dg_point3",
                                inputs: { X: num(0), Y: num(0), Z: num(-1) },
                            },
                        },
                    }),
                    ...(kinds.includes("program")
                        ? [block("dg_return", { VALUE: num(0) })]
                        : []),
                ],
            },
        ],
    };
}

const style = ([primary, secondary, tertiary]: string[]) => ({
    colourPrimary: primary,
    colourSecondary: secondary,
    colourTertiary: tertiary,
    hat: "",
});

function theme(): Blockly.Theme {
    return Blockly.Theme.defineTheme("docgeo", {
        name: "docgeo",
        base: Blockly.Themes.Zelos,
        blockStyles: {
            turtle_blocks: style(TURTLE),
            figure_blocks: style(FIGURE),
            program_blocks: style(PROGRAM),
            start_blocks: style(START),
            global_blocks: style(GLOBAL),
            sensing_blocks: style(SENSING),
        },
        categoryStyles: {
            turtle_category: { colour: TURTLE[0] },
            figure_category: { colour: FIGURE[0] },
            global_category: { colour: GLOBAL[0] },
            event_category: { colour: START[0] },
            sensing_category: { colour: SENSING[0] },
        },
        componentStyles: {
            // Enlarged, the blocks let the figure show through.
            workspaceBackgroundColour: "transparent",
            toolboxBackgroundColour: "#f8fafc",
            toolboxForegroundColour: "#334155",
            flyoutBackgroundColour: "#f1f5f9",
            flyoutForegroundColour: "#334155",
            flyoutOpacity: 0.96,
            scrollbarColour: "#cbd5e1",
            scrollbarOpacity: 0.8,
        },
        fontStyle: {
            family: 'system-ui, -apple-system, "Segoe UI", sans-serif',
            weight: "600",
            size: 11,
        },
        startHats: true,
    });
}

// One of the programs shown, null for one without blocks.
export interface ShownStack {
    hat: ProgramHat;
    program: Program | null;
}

export interface BlocksEditor {
    // Shows the programs of `owner`, `starts` those it can still have, each
    // with its blocks but those that have none, folded: false when the
    // program `current` has none.
    load(
        programs: ShownStack[],
        current: string,
        degrees: boolean,
        owner: string,
        starts: string[],
    ): boolean;
    // The programs the blocks write, by key, null for those shown as text.
    readonly written: ReadonlyMap<string, string | null>;
    // The field being typed in, its editor closed by the panel built again,
    // edited again as it was.
    resume(): void;
    // As in DGPad, an object clicked in the figure names the selected block's
    // object, or that of the one block of the figure plugged into it: false
    // when it has none, the click then left to the figure.
    take(name: string): boolean;
}

// What the workspace tells: the programs its blocks write after each change,
// once the user is no longer dragging or typing; a program clicked; a
// program to start, from a first block dropped from the toolbox; a program
// taken out, its first block deleted.
export interface BlocksActions {
    changed(changes: [string, string][]): void;
    open(key: string): void;
    start(kind: string): void;
    removed(key: string): void;
}

// The workspace, in `host`.
export async function blocksEditor(
    host: HTMLElement,
    owner: BlocksFigure,
    actions: BlocksActions,
): Promise<BlocksEditor> {
    figure = owner;
    const { lang, format } = owner;
    const texts = await (LOCALES[lang] ?? LOCALES.en)();
    Blockly.setLocale(
        Object.fromEntries(
            Object.entries(texts).filter(
                ([, text]) => typeof text === "string",
            ),
        ),
    );
    const own = BLOCK_MESSAGES[lang] ?? BLOCK_MESSAGES.en;
    Object.entries(own).forEach(([key, text]) => {
        Blockly.Msg[`DG_${key}`] = text;
    });
    registerObjectFields();
    defineBlocks();
    // In the editor's own dialogs.
    const ok = () => Blockly.Msg.DIALOG_OK;
    const cancel = () => Blockly.Msg.DIALOG_CANCEL;
    Blockly.dialog.setPrompt((text, value, done) =>
        owner.dialog({ text, value, ok: ok(), cancel: cancel() }, done),
    );
    Blockly.dialog.setConfirm((text, done) =>
        owner.dialog({ text, ok: ok(), cancel: cancel() }, (answer) =>
            done(answer !== null),
        ),
    );
    Blockly.dialog.setAlert((text, done) =>
        owner.dialog({ text, ok: ok() }, () => done?.()),
    );
    // DGPad's operations, on points and complex numbers too: "P1 + [1, 0]".
    const arithmetic = Blockly.Blocks.math_arithmetic;
    const init = arithmetic.init!;
    arithmetic.init = function (this: Blockly.Block) {
        init.call(this);
        const types = ["Number", "Array"];
        this.setOutput(true, types);
        this.getInput("A")!.setCheck(types);
        this.getInput("B")!.setCheck(types);
    };
    // A procedure returns the value of its last statement only.
    delete Blockly.Blocks.procedures_ifreturn;
    // Inline, as every block: Blockly puts a call's arguments in a column.
    ["procedures_callnoreturn", "procedures_callreturn"].forEach((type) => {
        const call = Blockly.Blocks[type];
        const init = call.init!;
        call.init = function (this: Blockly.Block) {
            init.call(this);
            this.setInputsInline(true);
        };
    });
    const workspace = Blockly.inject(host, {
        renderer: "zelos",
        theme: theme(),
        toolbox: toolbox(["turtle"], "", []),
        trashcan: false,
        sounds: false,
        media: "./",
        rtl: lang === "ar",
        zoom: { controls: false, wheel: true, startScale: 0.7 },
        move: { scrollbars: true, drag: true, wheel: false },
    });
    // A button creating a global, then its blocks once there is one.
    workspace.registerToolboxCategoryCallback(
        "DG_GLOBALS",
        () =>
            [
                {
                    kind: "button",
                    text: Blockly.Msg.DG_NEW_GLOBAL,
                    callbackkey: "DG_NEW_GLOBAL",
                },
                ...(globals().length
                    ? [
                          block("dg_global_set", { VALUE: num(0) }),
                          block("dg_global_inc", { DELTA: num(1) }),
                          block("dg_global_get"),
                      ]
                    : []),
            ] as Blockly.utils.toolbox.FlyoutItemInfoArray,
    );
    workspace.registerButtonCallback("DG_NEW_GLOBAL", () =>
        Blockly.dialog.prompt(Blockly.Msg.NEW_VARIABLE_TITLE, "", (name) => {
            if (!name?.trim()) return;
            created.add(name.trim());
            workspace.refreshToolboxSelection();
        }),
    );
    // Moved from panel to panel, or the panel resized.
    new ResizeObserver(() => Blockly.svgResize(workspace)).observe(host);
    let written = new Map<string, string | null>();
    let current = "";
    // The stacks the user folded, by key, and their blocks meanwhile.
    const folds = new Map<string, BlockState>();
    const saved = (block: Blockly.BlockSvg) =>
        block.id.startsWith(FOLDED)
            ? folds.get(block.id.slice(FOLDED.length))!
            : (Blockly.serialization.blocks.save(block) as BlockState);
    // A folded stack: its first block alone, which takes no block under
    // it, the number of blocks it holds in a pill unfolding it.
    const fold = (
        key: string,
        state: BlockState,
        at: Blockly.utils.Coordinate,
    ) => {
        folds.set(key, state);
        const { type, fields, data } = state;
        const block = Blockly.serialization.blocks.append(
            { type, fields, data, id: FOLDED + key, x: at.x, y: at.y },
            workspace,
        ) as Blockly.BlockSvg;
        const [src, width] = pill(blockCount(state));
        block.setNextStatement(false);
        block.setInputsInline(true);
        block
            .appendDummyInput()
            .appendField(
                new Blockly.FieldImage(
                    src,
                    width,
                    18,
                    Blockly.Msg.DG_FOLDED_BLOCKS.replace(
                        "%1",
                        String(blockCount(state)),
                    ),
                    () => toggle(block),
                ),
            );
        return block;
    };
    // Folds or unfolds the stack of its first block, which the program
    // ignores: it keeps its text meanwhile.
    const toggle = (block: Blockly.BlockSvg) => {
        const at = block.getRelativeToSurfaceXY();
        const folded = block.id.startsWith(FOLDED);
        const key = block.id.slice(folded ? FOLDED.length : ROOT.length);
        Blockly.Events.disable();
        const state = saved(block);
        block.dispose(false);
        if (folded) {
            folds.delete(key);
            Blockly.serialization.blocks.append(
                { ...state, x: at.x, y: at.y },
                workspace,
            );
        } else fold(key, state, at);
        Blockly.Events.enable();
    };
    // In the context menu of a first block, in place of Blockly's folding of
    // a block alone.
    const first = (block: Blockly.BlockSvg | undefined) =>
        !!block && (block.id.startsWith(ROOT) || block.id.startsWith(FOLDED));
    const collapse = Blockly.ContextMenuRegistry.registry.getItem(
        "blockCollapseExpand",
    );
    if (collapse && "preconditionFn" in collapse) {
        const precondition = collapse.preconditionFn!;
        collapse.preconditionFn = (scope, event) =>
            first(scope.block as Blockly.BlockSvg)
                ? "hidden"
                : precondition(scope, event);
    }
    Blockly.ContextMenuRegistry.registry.register({
        id: "dg_fold_stack",
        scopeType: Blockly.ContextMenuRegistry.ScopeType.BLOCK,
        weight: 4,
        displayText: (scope) =>
            scope.block!.id.startsWith(FOLDED)
                ? Blockly.Msg.DG_UNFOLD_STACK
                : Blockly.Msg.DG_FOLD_STACK,
        preconditionFn: (scope) => {
            const block = scope.block as Blockly.BlockSvg | undefined;
            return first(block) && !block!.isCollapsed() ? "enabled" : "hidden";
        },
        callback: (scope) => toggle(scope.block as Blockly.BlockSvg),
    });
    const remember = (blocks: BlockState[]) => {
        // Variables by name: their ids are this workspace's.
        clipboard = JSON.stringify(blocks, (key, value) =>
            key === "VAR" && value.id
                ? {
                      name:
                          value.name ??
                          workspace
                              .getVariableMap()
                              .getVariableById(value.id)!
                              .getName(),
                  }
                : value,
        );
        try {
            localStorage.setItem(CLIPBOARD, clipboard);
        } catch {
            // Storage refused: kept for this page.
        }
    };
    const copyAll = () => remember(workspace.getTopBlocks(true).map(saved));
    // With the procedures it calls, which another object may not have.
    const copyStack = (state: BlockState) =>
        remember(
            stackState(
                {
                    blocks: {
                        languageVersion: 0,
                        blocks: workspace.getTopBlocks(true).map(saved),
                    },
                },
                state,
            ).blocks!.blocks,
        );
    // The blocks under a first block go under the same first block here if
    // it has none, the others at `at`; a procedure the object has stays its
    // own.
    const place = (blocks: BlockState[], start: Blockly.utils.Coordinate) => {
        const at = start.clone();
        const tops = () => workspace.getTopBlocks(false);
        Blockly.Events.setGroup(true);
        blocks.forEach((state) => {
            if (
                isProcedure(state) &&
                tops().some(
                    (block) =>
                        block.type.startsWith("procedures_def") &&
                        block.getFieldValue("NAME") === state.fields?.NAME,
                )
            )
                return;
            const hat = state.type in STARTS;
            const body = hat ? state.next?.block : state;
            if (!body) return;
            nameObjects(body);
            const under =
                hat &&
                tops().find(
                    (block) =>
                        first(block) &&
                        block.type === state.type &&
                        !block.isCollapsed() &&
                        block.nextConnection?.targetBlock() === null,
                );
            const block = Blockly.serialization.blocks.append(body, workspace, {
                recordUndo: true,
            }) as Blockly.BlockSvg;
            if (under) {
                under.nextConnection!.connect(block.previousConnection!);
                return;
            }
            // Pasted twice at the same place, the blocks would hide each other.
            while (
                tops().some(
                    (other) =>
                        other !== block &&
                        Blockly.utils.Coordinate.distance(
                            other.getRelativeToSurfaceXY(),
                            at,
                        ) < 1,
                )
            )
                at.translate(24, 24);
            block.moveTo(at);
            at.translate(0, block.getHeightWidth().height + 24);
        });
        Blockly.Events.setGroup(false);
    };
    // The kinds of program the object can still start, and the blocks being
    // pasted while it starts those they belong to, each one loading the
    // workspace again.
    let startable: string[] = [];
    let pasting: { blocks: BlockState[]; at: Blockly.utils.Coordinate } | null =
        null;
    const pursuePaste = () => {
        if (!pasting) return;
        const missing = pasting.blocks.find(
            ({ type, next }) => next && startable.includes(STARTS[type]),
        );
        if (missing) return actions.start(STARTS[missing.type]);
        place(pasting.blocks, pasting.at);
        pasting = null;
    };
    const paste = (at: Blockly.utils.Coordinate) => {
        pasting = { blocks: JSON.parse(storedClipboard()!), at };
        pursuePaste();
    };
    const { BLOCK, WORKSPACE } = Blockly.ContextMenuRegistry.ScopeType;
    const here = ({
        block,
        workspace: shown,
    }: Blockly.ContextMenuRegistry.Scope) =>
        (block?.workspace ?? shown) === workspace;
    const menu = Blockly.ContextMenuRegistry.registry;
    // Only a statement or a program's first block is disabled, which the
    // program keeps as "/*off … */": not a value, nor a procedure.
    const disable = menu.getItem("blockDisable")!;
    const disabling = disable.preconditionFn!;
    disable.preconditionFn = (scope, event) =>
        scope.block!.previousConnection || scope.block!.id.startsWith(ROOT)
            ? disabling(scope, event)
            : "hidden";
    // The program's text alone is kept, not the shape of its blocks.
    menu.getItem("blockInline")!.preconditionFn = () => "hidden";
    menu.register({
        id: "dg_copy_all",
        scopeType: WORKSPACE,
        weight: -2,
        displayText: () => Blockly.Msg.DG_COPY_ALL,
        preconditionFn: (scope) =>
            !here(scope)
                ? "hidden"
                : workspace.getTopBlocks(false).length
                  ? "enabled"
                  : "disabled",
        callback: copyAll,
    });
    menu.register({
        id: "dg_copy_selected",
        scopeType: BLOCK,
        weight: -2,
        displayText: () => Blockly.Msg.DG_COPY_SELECTED,
        preconditionFn: (scope) => (here(scope) ? "enabled" : "hidden"),
        callback: (scope) => copyStack(saved(scope.block!)),
    });
    [BLOCK, WORKSPACE].forEach((scopeType) =>
        menu.register({
            id: `dg_paste_${scopeType}`,
            scopeType,
            weight: -1,
            displayText: () => Blockly.Msg.DG_PASTE_BLOCKS,
            preconditionFn: (scope) =>
                !here(scope)
                    ? "hidden"
                    : storedClipboard()
                      ? "enabled"
                      : "disabled",
            callback: (_scope, _open, _select, location) =>
                paste(
                    Blockly.utils.svgMath.screenToWsCoordinates(
                        workspace,
                        location,
                    ),
                ),
        }),
    );
    // The keyboard's copy and paste are those of the menus, and only with the
    // focus in the blocks: Blockly listens to the whole page.
    const shortcuts = Blockly.ShortcutRegistry.registry;
    const { COPY, CUT, PASTE } = Blockly.ShortcutItems.names;
    const inBlocks = () => host.contains(document.activeElement);
    const replaceShortcut = (
        name: string,
        change: (
            shortcut: Blockly.ShortcutRegistry.KeyboardShortcut,
        ) => Partial<Blockly.ShortcutRegistry.KeyboardShortcut>,
    ) => {
        const shortcut = shortcuts.getRegistry()[name];
        const keyCodes = shortcuts.getKeyCodesByShortcutName(name);
        shortcuts.unregister(name);
        shortcuts.register({ ...shortcut, keyCodes, ...change(shortcut) });
    };
    replaceShortcut(COPY, ({ preconditionFn }) => ({
        preconditionFn: (shown, scope) =>
            inBlocks() && preconditionFn!(shown, scope),
        callback: (_shown, event, _shortcut, { focusedNode }) => {
            if (!(focusedNode instanceof Blockly.BlockSvg)) return false;
            event.preventDefault();
            copyStack(saved(focusedNode));
            return true;
        },
    }));
    // Blockly's cut takes the block alone, the blocks under it staying.
    replaceShortcut(CUT, ({ callback }) => ({
        callback: (shown, event, shortcut, scope) => {
            const { focusedNode } = scope;
            if (focusedNode instanceof Blockly.BlockSvg)
                copyStack(
                    Blockly.serialization.blocks.save(focusedNode, {
                        addNextBlocks: false,
                    }) as BlockState,
                );
            return callback!(shown, event, shortcut, scope);
        },
    }));
    replaceShortcut(PASTE, () => ({
        preconditionFn: (shown) =>
            inBlocks() &&
            !shown.isDragging() &&
            !Blockly.getFocusManager().ephemeralFocusTaken() &&
            !!storedClipboard(),
        callback: (_shown, event) => {
            event.preventDefault();
            const { left, top, width, height } = workspace
                .getMetricsManager()
                .getViewMetrics(true);
            paste(
                new Blockly.utils.Coordinate(
                    left + width / 2,
                    top + height / 3,
                ),
            );
            return true;
        },
    }));
    // The programs the blocks write, by key, null for one that shows as
    // text. An object's block left alone (DGPad's "Z;") belongs to the
    // program being edited.
    const stacks = (): Map<string, string | null> => {
        const state = Blockly.serialization.workspaces.save(
            workspace,
        ) as WorkspaceState;
        const tops = state.blocks?.blocks ?? [];
        // The values' blocks left alone, which the program writes "Z;".
        const values = new Set(
            workspace
                .getTopBlocks(false)
                .filter((block) => block.outputConnection)
                .map((block) => block.id),
        );
        const alone = tops.filter((block) => values.has(block.id!));
        return new Map(
            tops.flatMap((root) => {
                if (root.id?.startsWith(FOLDED))
                    return [[root.id.slice(FOLDED.length), null]];
                if (!root.id?.startsWith(ROOT)) return [];
                const key = root.id.slice(ROOT.length);
                if (root.collapsed) return [[key, null]];
                const stack = stackState(state, root);
                if (key === current) stack.blocks!.blocks.push(...alone);
                return [[key, blocksProgram(stack, format)]];
            }),
        );
    };
    let timer = 0;
    // Plugging a block in, choosing in a dropdown or typing a number all
    // end in a change of the programs the blocks write: a number or a text
    // as it is typed, as in DGPad.
    const settle = () => {
        clearTimeout(timer);
        timer = window.setTimeout(() => {
            if (workspace.isDragging() || Blockly.DropDownDiv.isVisible())
                return settle();
            const dropped = workspace
                .getTopBlocks(false)
                .find((block) => block.type in STARTS && !first(block));
            if (dropped) {
                dropped.dispose();
                return actions.start(STARTS[dropped.type]);
            }
            const now = stacks();
            const gone = [...written.keys()].find((key) => !now.has(key));
            if (gone !== undefined) {
                written.delete(gone);
                folds.delete(gone);
                return actions.removed(gone);
            }
            const changes: [string, string][] = [];
            now.forEach((program, key) => {
                if (program === null || program === written.get(key)) return;
                written.set(key, program);
                changes.push([key, program]);
            });
            if (!changes.length) return;
            const input = Blockly.WidgetDiv.getDiv()?.querySelector("input");
            typing = input && edited ? { field: edited, input } : null;
            actions.changed(changes);
        }, 250);
    };
    // The field being typed in when its program was applied: the panel, built
    // again, takes the workspace out of the page, which closes its editor.
    let edited: Blockly.Field | null = null;
    let typing: { field: Blockly.Field; input: HTMLInputElement } | null = null;
    // The block selected, still once Blockly has unselected it as the focus
    // left the blocks for the figure, which names its object (see take): it
    // shows so until another is, or the workspace's void clicked.
    let chosen: Blockly.BlockSvg | null = null;
    workspace.addChangeListener((event) => {
        // The program of the block clicked becomes the one edited.
        if (event.type === Blockly.Events.SELECTED) {
            const selected = workspace.getBlockById(
                (event as Blockly.Events.Selected).newElementId ?? "",
            );
            if (!selected) chosen?.addSelect();
            else if (selected !== chosen) {
                chosen?.removeSelect();
                chosen = selected;
            }
            const id = selected?.getRootBlock().id;
            if (id?.startsWith(ROOT) && id.slice(ROOT.length) !== current) {
                current = id.slice(ROOT.length);
                actions.open(current);
            }
        }
        // Its void clicked, none is.
        if (
            event.type === Blockly.Events.CLICK &&
            (event as Blockly.Events.Click).targetType === "workspace"
        ) {
            chosen?.removeSelect();
            chosen = null;
        }
        if (event.type === Blockly.Events.BLOCK_FIELD_INTERMEDIATE_CHANGE) {
            const { blockId, name } =
                event as Blockly.Events.BlockFieldIntermediateChange;
            edited = workspace.getBlockById(blockId!)!.getField(name!);
        }
        if (!event.isUiEvent) settle();
    });
    return {
        load(programs, key, degrees, owner, starts) {
            const blocks: BlockState[] = [];
            const variables = new Map<string, { name: string; id: string }>();
            const shown = programs.map(({ hat, program }) => {
                const state =
                    program && programBlocks(program, degrees, figure.format);
                const [root, ...rest] = state?.blocks!.blocks ?? [
                    { ...hatBlock(hat), collapsed: true },
                ];
                // An event's first block says when it runs.
                const first: BlockState = {
                    ...root,
                    ...(root.type === "dg_program" && hat.kind !== "program"
                        ? hatBlock(hat)
                        : {}),
                    id: ROOT + hat.key,
                };
                // Its procedures, but those of the same name another
                // program has already.
                rest.forEach((block) => {
                    if (
                        !blocks.some(
                            (other) =>
                                other.type === block.type &&
                                other.fields?.NAME === block.fields?.NAME,
                        )
                    )
                        blocks.push(block);
                });
                state?.variables?.forEach((variable) =>
                    variables.set(variable.id, variable),
                );
                return { hat, first, state };
            });
            if (
                !shown.find(({ hat }) => hat.key === key)?.state &&
                programs.length
            ) {
                pasting = null;
                return false;
            }
            // In the figure's order, procedures under them.
            const state: WorkspaceState = {
                blocks: {
                    languageVersion: 0,
                    blocks: [...shown.map(({ first }) => first), ...blocks].map(
                        (block, i) => ({ ...block, x: 16, y: 16 + i }),
                    ),
                },
                variables: [...variables.values()],
            };
            named.clear();
            state.blocks!.blocks.forEach(nameObjects);
            Blockly.Events.disable();
            Blockly.serialization.workspaces.load(state, workspace);
            // Those the user folded stay so, with their blocks of now.
            shown.forEach(({ hat, first, state }) => {
                const block = workspace.getBlockById(first.id!);
                if (!state || !folds.has(hat.key) || !block) return;
                const at = block.getRelativeToSurfaceXY();
                block.dispose(false);
                fold(hat.key, first, at);
            });
            if (state.blocks!.blocks.length > 1) workspace.cleanUp();
            // Those without blocks, which show as text.
            workspace.getTopBlocks(false).forEach((block) => {
                if (!block.isCollapsed()) return;
                block.setMovable(false);
                block.setDeletable(false);
                block.setEditable(false);
                block.contextMenu = false;
            });
            Blockly.Events.enable();
            current = key;
            written = stacks();
            workspace.updateToolbox(
                toolbox(
                    programs.map(({ hat }) => hat.kind),
                    owner,
                    starts,
                ),
            );
            // Its first blocks offered, without a program yet; the flyout
            // left open would still show another object's, over its blocks.
            workspace.getToolbox()?.clearSelection();
            if (!programs.length)
                workspace.getToolbox()?.selectItemByPosition(0);
            // Its first block clear of the edge, its top rounded as a hat,
            // wherever the previous object's were scrolled to.
            workspace.scroll(12, 16);
            startable = starts;
            pursuePaste();
            return true;
        },
        get written() {
            return written;
        },
        resume() {
            if (!typing || Blockly.WidgetDiv.isVisible()) return;
            const { field, input } = typing;
            typing = null;
            field.showEditor();
            Blockly.WidgetDiv.getDiv()!
                .querySelector("input")!
                .setSelectionRange(input.selectionStart, input.selectionEnd);
        },
        take(name) {
            const block = chosen?.isDisposed() ? null : chosen;
            if (!block) return false;
            const plugged = block.inputList
                .map((input) => input.connection?.targetBlock())
                .filter((target) => target?.type === "dg_object");
            const field =
                namingField(block) ??
                (plugged.length === 1 ? namingField(plugged[0]!) : null);
            // A turtle's menu refuses an object without one.
            field?.setValue(name);
            return field !== null;
        },
    };
}

// The menu of the figure's objects or turtles of a block.
const namingField = (block: Blockly.Block): Blockly.Field | null =>
    block.getField("OBJECT") ??
    (["dg_object", "turtle_get", "turtle_length"].includes(block.type)
        ? block.getField("NAME")
        : null);

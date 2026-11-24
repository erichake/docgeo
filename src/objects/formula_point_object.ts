import type { construction } from "../construction";
import {
    evaluateProgram,
    formulaSource,
    formulaValue,
    programNodes,
    usesCoords2D,
    usesView,
    type Program,
    type ScriptValue,
} from "../import/dgp_formula";
import {
    dgoFormula,
    embed,
    type construction_object,
    type DgoContext,
} from "./construction_object";
import { callFunction, type expression_object } from "./expression_object";
import { point_object } from "./point_object";
import { scriptCenter } from "./primitive_quadric_object";

export class formula_point_object extends point_object {
    moveable = false;
    // A formula, or a script whose last statement gives the coordinates
    // (e.g. "var u=A[0]-B[0];[u,0]").
    formula: Program;
    refs: Map<string, construction_object>;
    // True in a 3D figure (DGPad's legacy SetCoords is3D flag): a
    // referenced point then resolves to its full 3D coordinates (e.g.
    // "P1+[-1,-1,1]", a cube vertex) instead of the 2D/complex-number
    // projection plain point-arithmetic formulas rely on.
    private vec3: boolean;
    // Whether it reads the window or where points are drawn.
    private readsWindow: boolean;
    // The free numbers a drag shifts, one per coordinate (a GeoGebra point
    // like "(a + x(F), b)", see changeableNumber in ggb_translate.ts):
    // DGPad itself never lets a formula point move.
    handles: [expression_object | null, expression_object | null] = [
        null,
        null,
    ];
    // Or the free point a drag moves where it is dragged (GeoGebra's
    // DynamicCoordinates).
    follows: point_object | null = null;

    constructor(
        c: construction,
        name: string | null | undefined,
        formula: Program,
        refs: Map<string, construction_object>,
        vec3 = false,
    ) {
        super(c, name, [0, 0, 0], "intersection");
        this.formula = formula;
        const nodes = programNodes(formula);
        this.readsWindow = nodes.some(usesView) || nodes.some(usesCoords2D);
        this.readsView = this.readsWindow;
        this.refs = refs;
        this.vec3 = vec3;
        this.addParents(...refs.values());
    }

    computeGeometry(): void {
        const value = formulaValue(
            evaluateProgram(this.formula, {
                resolveIdentifier: (n) =>
                    this.refs.get(n)?.scriptValue(this.vec3) ?? null,
                view: () => this.C.formulaView(),
                coords2D: (n) => {
                    const ref = this.refs.get(n)!;
                    return ref instanceof point_object ? ref.coords2D() : null;
                },
                center: (n) => scriptCenter(this.refs.get(n)!, this.vec3),
                // An expression_list_object's, which this file can't import.
                turtlePoints: (n) =>
                    (this.refs.get(n) as { points?: ScriptValue[] }).points ??
                    null,
                callFunction: (name, args, derivatives) =>
                    callFunction(
                        this.refs,
                        name,
                        args,
                        () => this.C.formulaView(),
                        derivatives,
                    ),
            }),
        );
        if (value === null) {
            this.defined = false;
            return;
        }
        this.flatValue = typeof value !== "number" && value.length === 2;
        // A DGPad 3D figure's 2D point (see GRID.FRAME2D).
        const plane =
            this.vec3 && this.C.GRID.FRAME2D !== null && this.flatValue;
        this.readsView = plane || this.readsWindow;
        this.coords =
            typeof value === "number"
                ? [value, 0, 0]
                : value.length === 3
                  ? value
                  : plane
                    ? this.C.screenPlanePoint(value)
                    : [value[0], value[1], 0];
        super.computeGeometry();
    }

    private flatValue = false;
    get flat(): boolean {
        return this.flatValue;
    }

    dgo(context: DgoContext): [string, unknown] {
        const formula = dgoFormula(
            formulaSource(this.formula),
            this.refs,
            context,
        );
        return [
            "Fp",
            this.follows
                ? [formula, context.index(this.follows)]
                : this.moveable
                  ? [formula, ...this.handles.map((h) => h && context.index(h))]
                  : [formula],
        ];
    }

    setFollows(point: point_object): void {
        this.follows = point;
        this.moveable = true;
        if (this.hasView) this.createSVG();
    }

    setHandles(
        handles: [expression_object | null, expression_object | null],
    ): void {
        this.handles = handles;
        this.moveable = true;
        if (this.hasView) this.createSVG();
    }

    mousedrag(ev: PointerEvent): void {
        const coords = this.C.unprojectToZPlane(
            this.C.pointerPosition(ev),
            this.z,
        );
        if (!coords) return;
        if (this.follows) {
            this.follows.coords = coords;
            return void this.C.invalidateGeometry(this.follows);
        }
        this.handles.forEach((handle, index) => {
            if (!handle) return;
            const value =
                (handle.value as number) + coords[index] - this.coords[index];
            handle.value = Math.min(
                Math.max(value, handle.min ?? -Infinity),
                handle.max ?? Infinity,
            );
            this.C.invalidateGeometry(handle);
        });
    }
}

export function createFormulaPoint(
    c: construction,
    name: string | null | undefined,
    formula: Program,
    refs: Map<string, construction_object>,
    vec3 = false,
): formula_point_object {
    return c.add(new formula_point_object(c, name, formula, refs, vec3));
}

// A point written in an object's definition (see construction_object.ts):
// its readers don't know it, the object reading them in its place.
export function embeddedPoint(
    c: construction,
    formula: Program,
    refs: Map<string, construction_object>,
    vec3: boolean,
): formula_point_object {
    return embed(new formula_point_object(c, null, formula, refs, vec3));
}

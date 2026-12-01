import type { construction } from "../construction";
import type { FormulaValue } from "../import/dgp_formula";
import { vNorm, vSub, type Vec3 } from "../vec";
import type { DgoContext } from "./construction_object";
import type { point_object } from "./point_object";
import { plotted_object, type CurveBound } from "./curve_object";
import type { ExpressionFormula } from "./expression_object";

const SAMPLES = 1000;

// A curve t ↦ (x(t), y(t)), or (x(t), y(t), z(t)), t from a bound to another.
export class parametric_curve_object extends plotted_object {
    declare min: number;
    declare max: number;

    dgo(context: DgoContext): [string, unknown] {
        const [variable] = this.formula.variables;
        return [
            "PCur",
            [
                ...this.parameters(context),
                ...(variable === "t" ? [] : [variable]),
            ],
        ];
    }

    computeGeometry(): void {
        super.computeGeometry();
        this.defined = this.max > this.min;
    }

    domain(): [number, number] {
        return [this.min, this.max];
    }

    protected count(): number {
        return SAMPLES;
    }

    // A number is a point of the x axis, as a formula point's.
    protected vector(_: number, value: FormulaValue | null): Vec3 | null {
        if (value === null) return null;
        if (typeof value === "number") return [value, 0, 0];
        return value.length === 3 ? value : [value[0], value[1], 0];
    }

    // The parameter at this fractional index of its points.
    sampleParameter(index: number): number {
        return this.min + (index * (this.max - this.min)) / (SAMPLES - 1);
    }

    // Its points at regular parameters.
    get points(): (Vec3 | null)[] {
        const step = (this.max - this.min) / (SAMPLES - 1);
        return Array.from({ length: SAMPLES }, (_, i) =>
            this.pointAt(i < SAMPLES - 1 ? this.min + i * step : this.max),
        );
    }

    alphaOf(target: Vec3): number | null {
        const gap = (point: Vec3 | null) =>
            point ? vNorm(vSub(point, target)) : Infinity;
        const gaps = this.points.map(gap);
        const least = Math.min(...gaps);
        if (least === Infinity) return null;
        const step = (this.max - this.min) / (SAMPLES - 1);
        const t = this.min + gaps.indexOf(least) * step;
        let low = Math.max(this.min, t - step);
        let high = Math.min(this.max, t + step);
        for (let i = 0; i < 100; i++) {
            const third = (high - low) / 3;
            if (
                gap(this.pointAt(low + third)) <=
                gap(this.pointAt(high - third))
            )
                high -= third;
            else low += third;
        }
        return (low + high) / 2;
    }
}

// The image of a parametric curve by a map of points, `image` being that of
// `driver`, which runs along it.
export class image_curve_object extends parametric_curve_object {
    constructor(
        c: construction,
        name: string | null | undefined,
        private readonly source: parametric_curve_object,
        private readonly driver: point_object,
        private readonly image: point_object,
    ) {
        // Without a formula of its own.
        super(c, name, null as never, 0, 0);
    }

    computeGeometry(): void {
        this.min = this.source.min;
        this.max = this.source.max;
        this.defined = this.source.defined;
    }

    at(t: number): Vec3 | null {
        const point = this.source.at(t);
        if (!point) return null;
        this.driver.coords = point;
        // Macro intersections cache their solutions per frame.
        this.C.OBJS.frame++;
        this.image.computeGeometry();
        return this.image.defined ? this.image.coords : null;
    }
}

export function createParametricCurve(
    c: construction,
    name: string | null | undefined,
    formula: ExpressionFormula,
    min: CurveBound,
    max: CurveBound,
): parametric_curve_object {
    return c.add(new parametric_curve_object(c, name, formula, min, max));
}

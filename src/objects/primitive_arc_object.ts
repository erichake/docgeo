import type { construction } from "../construction";
import {
    geometryTolerance,
    vAdd,
    vCross,
    vScale,
    vSub,
    type Vec2,
    type Vec3,
} from "../vec";
import type { construction_object } from "./construction_object";
import { primitive_circle_object } from "./primitive_circle_object";
import { pointsDrag } from "./drag_points";
import { hugeArcData, isHuge } from "./screen_clip";

const TWO_PI = 2 * Math.PI;

export function normalizeAngle(alpha: number): number {
    return ((alpha % TWO_PI) + TWO_PI) % TWO_PI;
}

// An arc of its circle, or its sector.
export abstract class primitive_arc_object extends primitive_circle_object {
    startAlpha = 0;
    endAlpha = 0;
    largeArcFlag: 0 | 1 = 0;
    sweepFlag: 0 | 1 = 0;
    sector: boolean;
    protected readonly veilable = false;

    constructor(
        c: construction,
        name: string | null | undefined,
        sector: boolean,
    ) {
        super(c, name);
        this.sector = sector;
    }

    // From the angle of `from` to that of `to`, counterclockwise or not.
    protected setArc(from: Vec3, to: Vec3, ccw: boolean): void {
        this.startAlpha = normalizeAngle(this.alphaOf(from));
        this.endAlpha = normalizeAngle(this.alphaOf(to));
        const span = normalizeAngle(this.endAlpha - this.startAlpha);
        this.sweepFlag = ccw ? 1 : 0;
        this.largeArcFlag = (ccw ? span : TWO_PI - span) > Math.PI ? 1 : 0;
    }

    // Beyond the arc, the nearest of its ends, as in DGPad.
    pointAt(alpha: number): Vec3 {
        const from = this.sweepFlag ? this.startAlpha : this.endAlpha;
        const to = this.sweepFlag ? this.endAlpha : this.startAlpha;
        const span = normalizeAngle(to - from);
        const beyond = normalizeAngle(alpha - from) - span;
        if (beyond > 0) alpha = beyond < (TWO_PI - span) / 2 ? to : from;
        return super.pointAt(alpha);
    }

    // A point of its circle, on the arc up to rounding errors at its ends.
    insideBounds(point: Vec3): boolean {
        const from = this.sweepFlag ? this.startAlpha : this.endAlpha;
        const to = this.sweepFlag ? this.endAlpha : this.startAlpha;
        const tolerance = geometryTolerance(this.R) / this.R;
        const alpha = normalizeAngle(this.alphaOf(point) - from + tolerance);
        return alpha <= normalizeAngle(to - from) + 2 * tolerance;
    }

    // Béziers' points along it, two at least, whose ends are on its circle,
    // then its sector's center.
    bezier(): Vec3[] {
        const from = this.sweepFlag ? this.startAlpha : this.endAlpha;
        const to = this.sweepFlag ? this.endAlpha : this.startAlpha;
        const span = normalizeAngle(to - from);
        const count = Math.max(2, Math.ceil((span * 4) / Math.PI));
        const step = span / count;
        const pull = (4 / 3) * Math.tan(step / 4);
        const at = (alpha: number, along: number) => {
            const radius = vSub(super.pointAt(alpha), this.CENTER);
            return vAdd(
                this.CENTER,
                vAdd(radius, vScale(vCross(this.NORMAL, radius), along)),
            );
        };
        return [
            at(from, 0),
            ...Array.from({ length: count }, (_, k) => k * step + from).flatMap(
                (alpha) => [
                    at(alpha, pull),
                    at(alpha + step, -pull),
                    at(alpha + step, 0),
                ],
            ),
            ...(this.sector ? [this.CENTER] : []),
        ];
    }

    // GeoGebra's DrawConicPart: beside its middle.
    nameAt(): Vec2 | null {
        const from = this.sweepFlag ? this.startAlpha : this.endAlpha;
        const to = this.sweepFlag ? this.endAlpha : this.startAlpha;
        const alpha = from + normalizeAngle(to - from) / 2;
        const [x, y] = vAdd(
            this.centerScreen,
            vAdd(
                vScale(this.screenU, Math.cos(alpha)),
                vScale(this.screenV, Math.sin(alpha)),
            ),
        );
        return [x + 6, y - 6];
    }

    private arcData(): string {
        const start = `${Math.cos(this.startAlpha)} ${Math.sin(this.startAlpha)}`;
        const end = `${Math.cos(this.endAlpha)} ${Math.sin(this.endAlpha)}`;
        const arc = `A1 1 0 ${this.largeArcFlag} ${this.sweepFlag} ${end}`;
        return this.sector ? `M0 0 L${start} ${arc} Z` : `M${start} ${arc}`;
    }

    render(): void {
        this.dom.stl(
            "display",
            this.isVisible && this.projectionDefined ? "block" : "none",
        );
        if (!this.defined || !this.projectionDefined) return;
        const from = this.sweepFlag ? this.startAlpha : this.endAlpha;
        const to = this.sweepFlag ? this.endAlpha : this.startAlpha;
        const huge = !this.C.space && isHuge(this.screenU, this.screenV);
        const transform = huge
            ? ""
            : `matrix(${this.screenU[0]} ${this.screenU[1]} ${this.screenV[0]} ${this.screenV[1]} ${this.centerScreen[0]} ${this.centerScreen[1]})`;
        const d = huge
            ? hugeArcData(this, from, normalizeAngle(to - from), this.sector)
            : this.arcData();
        this.path.att("d", d).att("transform", transform);
        this.hitArea.att("d", d).att("transform", transform);
        this.drawStroke(() => {
            const points = this.strokePoints(from, normalizeAngle(to - from));
            return this.sector ? [this.CENTER, ...points, this.CENTER] : points;
        });
    }

    static createSVG(_this: construction_object) {
        const t = _this as primitive_arc_object;
        const dom = t.svg.shape("g").drag(...pointsDrag(t));
        t.hitArea = t.svg
            .shape("path")
            .stl(
                `fill:transparent;stroke:transparent;pointer-events:${t.sector ? "all" : "stroke"};cursor:pointer;vector-effect:non-scaling-stroke`,
            )
            .stl("stroke-width", t.prefs.circle.touchsize);
        return primitive_circle_object.addStroke(t, dom, t.svg.shape("path"));
    }
}

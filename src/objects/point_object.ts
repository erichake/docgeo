import type { construction } from "../construction";
import type { DOMElement } from "../dom";
import type { ScriptValue } from "../import/dgp_formula";
import type { PrefKey } from "../preferences";
import {
    vAdd,
    vCross,
    vDot,
    vIsFinite,
    vNorm,
    vScale,
    vSub,
    type Vec2,
    type Vec3,
} from "../vec";
import { projectPoint, projectPointOnPlane } from "../projection";
import { isOccluded } from "./hidden_line";
import {
    construction_object,
    type DgoContext,
    GROUND,
    writeName,
} from "./construction_object";
import type { plotted_object } from "./curve_object";
import type { grid_object } from "./grid_object";
import type { list_object } from "./list_object";
import { primitive_circle_object } from "./primitive_circle_object";
import { primitive_line_object } from "./primitive_line_object";
import { primitive_quadric_object } from "./primitive_quadric_object";
import { ray_line_object } from "./ray_line_object";
import { segment_object } from "./segment_object";
import { two_points_line_object } from "./two_points_line_object";
import { isFar, lineData } from "./screen_clip";

export type magnet_target =
    | primitive_line_object
    | primitive_circle_object
    | primitive_quadric_object
    | list_object
    | plotted_object
    | point_object;

// A margin (screen pixels) a competing magnet must beat the currently
// active one by before the point switches to it. Without this, right at
// the boundary between two magnets (equally close), the tiniest pointer
// jitter flips which one is "closest" every single frame, dragging the
// point back and forth between them instead of following either one.
const MAGNET_HYSTERESIS = 15;
// Beyond any magnet radius (DGPad's largest is 5000 pixels).
const LINE_MAGNET_RANK = 1e5;
// Far beyond any window, yet within the single precision SVG parses its
// numbers in: a point further away (e.g. a diverging sequence's term) isn't
// drawn, rather than rejected by the SVG.
export const MAX_SCREEN = 1e7;

type magnet_alpha = number | readonly [number, number] | null;

// Where `point` is on `target`, as a point on it keeps it when it moves
// (segment/ray bounds respected, same convention as point_on_object's
// alphaFor). A point target has no parameter.
function magnetAlpha(target: magnet_target, point: Vec3): magnet_alpha {
    if (target instanceof point_object) return null;
    if (target.familytype === "list")
        return (target as list_object).nearestIndex(point);
    if (target.familytype === "curve")
        return (target as plotted_object).alphaOf(point);
    if (
        target instanceof primitive_circle_object ||
        target instanceof primitive_quadric_object
    )
        return target.alphaOf(point);
    if (target instanceof two_points_line_object) {
        const direction = vSub(target.P2.coords, target.P1.coords);
        const alpha =
            vDot(vSub(point, target.P1.coords), direction) /
            vDot(direction, direction);
        if (target instanceof segment_object)
            return Math.max(0, Math.min(1, alpha));
        return target instanceof ray_line_object ? Math.max(0, alpha) : alpha;
    }
    const support = target as primitive_line_object;
    return vDot(vSub(point, support.P1.coords), support.VEC);
}

function magnetPoint(target: magnet_target, alpha: magnet_alpha): Vec3 | null {
    if (target instanceof point_object) return target.coords;
    if (alpha === null) return null;
    if (target.familytype === "list")
        return (target as list_object).pointAt(alpha as number);
    if (target.familytype === "curve")
        return (target as plotted_object).pointAt(alpha as number);
    if (target instanceof primitive_circle_object)
        return target.pointAt(alpha as number);
    if (target instanceof primitive_quadric_object)
        return target.pointAt(alpha as readonly [number, number]);
    if (target instanceof two_points_line_object)
        return vAdd(
            target.P1.coords,
            vScale(vSub(target.P2.coords, target.P1.coords), alpha as number),
        );
    const support = target as primitive_line_object;
    return vAdd(support.P1.coords, vScale(support.VEC, alpha as number));
}

// The closest point to `point` lying on `target`. A point target has no
// projection: it's a plain snap onto that point's own coords.
function projectOntoMagnet(target: magnet_target, point: Vec3): Vec3 {
    if (target.familytype === "curve")
        return (target as plotted_object).nearestPoint(point) ?? point;
    if (target instanceof primitive_quadric_object)
        return target.projectPoint(point);
    return magnetPoint(target, magnetAlpha(target, point)) ?? point;
}

export class point_object extends construction_object {
    COORDS: Vec3;
    SCREEN: Vec2;
    projectionDefined: boolean;
    shape: string;
    border = 1;
    // GeoGebra's empty circle or diamond: no fill.
    hollow = false;
    namePosition = 0;
    // Its name's distance in pixels, twice its size if null.
    nameDistance: number | null = null;
    nameText?: DOMElement;
    trace = false;
    // GeoGebra's trace: a copy of the point at each of its positions, not
    // a line through them.
    traceDots = false;
    tracePath?: DOMElement;
    private touchArea!: DOMElement;
    // False for every subclass that overrides mousedrag as a no-op (it's
    // driven entirely by its parents' geometry, e.g. an intersection or
    // midpoint): without a press program it must not claim hit-testing, or it
    // permanently shadows whatever's underneath once another point is
    // magnetized onto its exact position (see createSVG).
    moveable = true;
    private traceCoords: Vec3;
    private traceFrom: Vec3 | null = null;
    private traceData = "";
    // traceData's subpaths in space, to draw it again when the view changes.
    private traceSegs: Vec3[][] = [];
    private traceOpen = false;
    private traceBreak = false;
    private traceEpoch = 0;
    private traceView = 0;
    // Its trace before it changed color or stopped, kept as it was drawn.
    private traceKept: { path: DOMElement; segs: Vec3[][] }[] = [];
    // DGPad's magnetism ("mg" style): while dragging, the point snaps onto
    // whichever of these is both within `radius` screen pixels and closest,
    // instead of following the pointer directly.
    magnets: { target: magnet_target; radius: number }[] = [];
    // DGPad's "i" style (and GeoGebra's grid capturing): a dragged point
    // snaps its x and y onto multiples of these steps.
    increment: [number, number] = [0, 0];
    // DGPad's "fl" style (pushpin): the window position the point keeps,
    // rather than its coordinates, through zooms, pans and turns.
    pinned: Vec2 | null = null;
    // In a 3D view, a pinned point's distance from the plane of the screen
    // through the origin, which it stays parallel to.
    private depth = 0;
    // The magnet currently holding this point, if any — see
    // MAGNET_HYSTERESIS.
    private activeMagnet: magnet_target | null = null;
    // The magnet target it lies on, and where on it: it follows it as a
    // point on it when it moves (see objects_collector.update); not read
    // yet if undefined.
    held?: { target: magnet_target; alpha: magnet_alpha } | null;

    constructor(
        c: construction,
        name: string | null | undefined,
        pt: Vec3,
        type?: PrefKey,
    ) {
        super(c, name, type ? type : "point");
        this.COORDS = [pt[0], pt[1], pt[2]];
        this.traceCoords = this.COORDS;
        this.SCREEN = [0, 0];
        this.projectionDefined = true;

        this.shape = this.prefs.point.shape.current;
    }

    get coords(): Vec3 {
        return this.COORDS;
    }
    set coords(v: Vec3) {
        this.COORDS = [v[0], v[1], v[2]];
    }
    // Where it is drawn in the current view: a child drawn in another view
    // than its own sees it there (see VUES.md).
    get screen(): Vec2 {
        return this.view === this.C.view
            ? this.SCREEN
            : this.C.pt3D(this.COORDS);
    }
    set screen(v: Vec2) {
        this.SCREEN = [v[0], v[1]];
    }
    get sx(): number {
        return this.screen[0];
    }
    get sy(): number {
        return this.screen[1];
    }
    get x(): number {
        return this.COORDS[0];
    }
    get y(): number {
        return this.COORDS[1];
    }
    get z(): number {
        return this.COORDS[2];
    }

    computeGeometry(): void {
        if (this.pinned) {
            const { FRAME2D, is2D } = this.C.GRID;
            this.coords = FRAME2D
                ? this.C.screenPlanePoint(this.pinned)
                : is2D
                  ? this.pinnedIn(this.C.GRID)
                  : this.pinnedInSpace(this.pinned);
        }
        this.defined = vIsFinite(this.COORDS);
    }

    // A pinned point's coordinates in the given view.
    pinnedIn({ ORG, UNIT }: Pick<grid_object, "ORG" | "UNIT">): Vec3 {
        return [
            (this.pinned![0] - ORG[0]) / UNIT[0],
            (ORG[1] - this.pinned![1]) / UNIT[1],
            0,
        ];
    }

    private pinnedInSpace(pinned: Vec2): Vec3 {
        const basis = this.C.screenPlaneBasis;
        return (
            projectPointOnPlane(
                pinned,
                vScale(vCross(...basis), this.depth),
                basis,
                this.C.cameraFrame,
            ) ?? this.COORDS
        );
    }

    scriptValue(vec3: boolean): ScriptValue | null {
        if (!this.defined) return null;
        if (!vec3) return [this.x, this.y];
        return this.C.GRID.FRAME2D && this.flat
            ? this.C.screenPlaneCoords(this.coords)
            : [...this.coords];
    }

    // DGPad's coords2D: where it is drawn, in the window's coordinate system
    // (see GRID.FRAME2D).
    coords2D(): Vec2 | null {
        if (!this.defined) return null;
        const { ORG, UNIT, FRAME2D } = this.C.GRID;
        if (FRAME2D && this.flat) return this.C.screenPlaneCoords(this.coords);
        const screen = projectPoint(this.coords, this.C.cameraFrame);
        if (!vIsFinite(screen)) return null;
        const [u0, v0] = FRAME2D ?? [0, 0];
        return [
            u0 + (screen[0] - ORG[0]) / UNIT[0],
            v0 + (ORG[1] - screen[1]) / UNIT[1],
        ];
    }

    dgo(_context: DgoContext): [string, unknown] {
        if (this.pinned && this.C.GRID.FRAME2D) return ["Pt", [...this.pinned]];
        return ["Pt", this.z ? this.coords : [this.x, this.y]];
    }

    // In a DGPad 3D figure, the point is in the screen plane, its coordinates
    // being its plane ones (see GRID.FRAME2D), which `pinned` then holds.
    pin(): void {
        const { ORG, UNIT, FRAME2D, is2D } = this.C.GRID;
        this.pinned = FRAME2D
            ? [this.x, this.y]
            : is2D
              ? [ORG[0] + this.x * UNIT[0], ORG[1] - this.y * UNIT[1]]
              : projectPoint(this.coords, this.C.cameraFrame);
        this.depth = vDot(this.coords, vCross(...this.C.screenPlaneBasis));
        this.readsView = true;
    }

    inGround(): boolean {
        return Math.abs(this.z) < GROUND;
    }

    // Its screen position is that of its view: drawn from another one, its
    // children see it there (see screen).
    project(): void {
        if (this.view !== this.C.view) return;
        this.projectionDefined = false;
        if (!this.defined) return;
        const screen = this.C.pt3D(this.COORDS);
        this.projectionDefined = vIsFinite(screen);
        if (this.projectionDefined) this.screen = screen;
    }

    mousedrag(ev: PointerEvent): void {
        const screen = this.C.pointerPosition(ev);
        const { ORG, UNIT, FRAME2D } = this.C.GRID;
        if (this.pinned && FRAME2D) {
            this.pinned = [
                FRAME2D[0] + (screen[0] - ORG[0]) / UNIT[0],
                FRAME2D[1] + (ORG[1] - screen[1]) / UNIT[1],
            ];
            this.C.invalidateGeometry(this);
            return;
        }
        const coords = this.C.unprojectToZPlane(screen, this.z);
        if (!coords) return;
        // Without steps, in a plane view, as GeoGebra: rounded to a power of
        // ten finer than a pixel, (2.64, 4.31) at 50 pixels a unit, so that
        // a computer algebra view reads short fractions.
        const decimals = Math.max(0, Math.ceil(Math.log10(UNIT[0])));
        const snapped =
            this.increment[0] ||
            this.increment[1] ||
            this.magnets.length ||
            !this.C.GRID.is2D
                ? this.snapToIncrement(coords)
                : ([
                      +coords[0].toFixed(decimals),
                      +coords[1].toFixed(decimals),
                      coords[2],
                  ] as Vec3);
        this.coords = this.magnets.length
            ? this.snapToMagnets(snapped, screen)
            : snapped;
        if (this.pinned) this.pin();
        this.C.invalidateGeometry(this);
    }

    snapToIncrement(coords: Vec3): Vec3 {
        const [dx, dy] = this.increment;
        return [
            dx ? dx * Math.round(coords[0] / dx) : coords[0],
            dy ? dy * Math.round(coords[1] / dy) : coords[1],
            coords[2],
        ];
    }

    protected snapToMagnets(coords: Vec3, screen: Vec2): Vec3 {
        let magnet = this.nearestMagnet(coords, screen);
        // As DGPad, which computes the magnets twice: once held by a line or
        // a curve, the point is caught by a point magnet near its new
        // position, however far the pointer is.
        if (magnet && !(magnet.target instanceof point_object))
            magnet = this.nearestMagnet(magnet.point, magnet.screen) ?? magnet;
        if (!magnet) {
            if (this.activeMagnet) this.breakTraces();
            this.activeMagnet = null;
            return coords;
        }
        // A magnet switch starts a new trace subpath for this point and its
        // dependent points instead of drawing a line between both targets.
        if (this.activeMagnet !== magnet.target) this.breakTraces();
        this.activeMagnet = magnet.target;
        return magnet.point;
    }

    // The magnet target it lies on, and where on it, read once the figure
    // is up to date: the one that held it when dragged first, then a point.
    hold(): void {
        const screen = this.C.pt3D(this.coords);
        let rank = 3;
        this.held = null;
        for (const { target } of this.magnets) {
            if (!target.defined) continue;
            const alpha = magnetAlpha(target, this.coords);
            const on = magnetPoint(target, alpha);
            if (!on || !(vNorm(vSub(this.C.pt3D(on), screen)) < 0.01)) continue;
            const r =
                target === this.activeMagnet
                    ? 0
                    : target instanceof point_object
                      ? 1
                      : 2;
            if (r >= rank) continue;
            rank = r;
            this.held = { target, alpha };
        }
    }

    // Where it was on the target holding it, now moved.
    follow(): void {
        const { target, alpha } = this.held!;
        const coords = target.defined && magnetPoint(target, alpha);
        if (coords) this.place(coords);
    }

    protected place(coords: Vec3): void {
        this.coords = coords;
    }

    private nearestMagnet(
        coords: Vec3,
        screen: Vec2,
    ): { target: magnet_target; point: Vec3; screen: Vec2 } | null {
        type candidate = {
            target: magnet_target;
            point: Vec3;
            screen: Vec2;
            rank: number;
        };
        let closest: candidate | null = null;
        let active: candidate | null = null;
        for (const { target, radius } of this.magnets) {
            if (!target.defined) continue;
            const point = projectOntoMagnet(target, coords);
            const candidateScreen = this.C.pt3D(point);
            if (!vIsFinite(candidateScreen)) continue;
            const distance = vNorm(vSub(candidateScreen, screen));
            if (distance > radius) continue;
            // As DGPad, a point within reach beats any line or curve, such
            // as the ones through it, always at least as close.
            const rank =
                target instanceof point_object
                    ? distance
                    : distance + LINE_MAGNET_RANK;
            const candidate = { target, point, screen: candidateScreen, rank };
            if (target === this.activeMagnet) active = candidate;
            if (!closest || rank < closest.rank) closest = candidate;
        }
        if (active && active.rank <= closest!.rank + MAGNET_HYSTERESIS)
            return active;
        return closest;
    }

    private breakTraces(): void {
        this.traceBreak = true;
        this.children.forEach((child) => {
            if (child instanceof point_object) child.traceBreak = true;
        });
    }

    // *************************************************
    // ****************** SVG PART **********************
    // *************************************************

    render(): void {
        this.touchArea.stl(
            "pointer-events",
            (this.moveable || this.clickable) && !this.locked ? "all" : "none",
        );
        const drawn =
            this.defined &&
            this.projectionDefined &&
            Math.abs(this.sx) < MAX_SCREEN &&
            Math.abs(this.sy) < MAX_SCREEN;
        this.dom.stl(
            "display",
            this.isVisible && drawn && !isOccluded(this.C, this)
                ? "block"
                : "none",
        );
        this.renderTrace();
        if (!drawn) return;
        this.dom.att("transform", `translate(${this.sx} ${this.sy})`);
        // GeoGebra's caption "%v": its coordinates, rounded.
        if (this.nameText && this.caption?.includes("%v")) {
            const digits = 10 ** Math.max(this.precision, 0);
            const value = `(${this.coords
                .slice(0, this.C.space ? 3 : 2)
                .map((c) => String(Math.round(c * digits) / digits || 0))
                .join(", ")})`;
            const text = this.caption.replace(/%v/g, value);
            if (text !== this.nameText.text())
                writeName(this.nameText.text(""), text);
        }
        if (this.nameText && this.nameOffset)
            this.nameText
                .att("x", this.nameOffset[0])
                .att("y", this.nameOffset[1]);
        else if (this.nameText) {
            const cos = Math.cos(this.namePosition);
            const sin = Math.sin(this.namePosition);
            const size = this.nameDistance ?? 2 * this.size;
            this.nameText
                .att("x", size * cos + (this.nameText.width() * (cos - 1)) / 2)
                .att("y", -size * sin - (this.fontSize * (sin - 1)) / 2);
        }
    }

    private renderTrace(): void {
        const moved = this.traceCoords !== this.coords;
        this.traceCoords = this.coords;
        if (this.traceEpoch !== this.C.traceEpoch) {
            this.traceEpoch = this.C.traceEpoch;
            this.traceData = "";
            this.traceSegs = [];
            this.tracePath?.att("d", "");
            this.traceOpen = false;
            this.traceKept.forEach(({ path }) => path.dispose());
            this.traceKept = [];
        }
        if (this.traceView !== this.C.viewEpoch) {
            this.traceView = this.C.viewEpoch;
            this.traceKept.forEach(({ path, segs }) =>
                path.att("d", this.traceD(segs)),
            );
            if (this.traceData) {
                this.traceData = this.traceD(this.traceSegs);
                this.tracePath?.att("d", this.traceData);
            }
            this.traceOpen = false;
        }
        if (!this.defined || !this.projectionDefined) {
            this.traceFrom = null;
            this.traceOpen = false;
            this.traceBreak = false;
            return;
        }
        const from = this.traceFrom;
        this.traceFrom = this.coords;
        if (!moved) return;
        if (this.traceDots && this.tracePath) {
            this.traceSegs.push([this.coords]);
            this.traceData += `M${this.sx} ${this.sy}h0`;
            this.tracePath.att("d", this.traceData);
        } else if (this.tracePath && from && !this.traceBreak) {
            const start = this.C.pt3D(from);
            const end: Vec2 = [this.sx, this.sy];
            if (this.traceOpen) {
                this.traceSegs[this.traceSegs.length - 1].push(this.coords);
                this.traceData +=
                    isFar(start) || isFar(end)
                        ? lineData([start, end])
                        : ` L${this.sx} ${this.sy}`;
            } else if (start[0] !== this.sx || start[1] !== this.sy) {
                this.traceSegs.push([from, this.coords]);
                this.traceData += lineData([start, end]);
                this.traceOpen = true;
            }
            this.tracePath.att("d", this.traceData);
        } else if (this.traceBreak) {
            this.traceOpen = false;
        }
        this.traceBreak = false;
    }

    private traceD(segs: Vec3[][]): string {
        let d = "";
        for (const seg of segs) {
            let run: Vec2[] = [];
            for (const p of [...seg, null]) {
                const point = p && this.C.pt3D(p);
                if (point && vIsFinite(point)) {
                    if (this.traceDots) d += `M${point[0]} ${point[1]}h0`;
                    else run.push(point);
                } else {
                    d += lineData(run);
                    run = [];
                }
            }
        }
        return d;
    }

    removeSVG(): void {
        super.removeSVG();
        this.tracePath?.dispose();
        this.tracePath = undefined;
        this.traceKept.forEach(({ path }) => path.dispose());
        this.traceKept = [];
        this.traceData = "";
        this.traceSegs = [];
        this.traceOpen = false;
    }

    static override pressedOn = "drag" as const;

    static createSVG(_this: construction_object): DOMElement {
        const t = _this as point_object;
        const p = t.prefs.point.shape;
        const s1 = t.size;
        const s2 = 2 * s1;

        const dom = t.svg
            .shape("g")
            .att("transform", `translate(${t.sx} ${t.sy})`)
            .stl("pointer-events", "none")
            .drag(
                (event) => {
                    t.mousedrag(event);
                    t.C.gesture(t, "drag");
                },
                () => t.C.gesture(t, "down"),
                () => t.C.gesture(t, "up"),
            )
            .tap(() => t.C.gesture(t, "click"));

        if (t.tracePath) {
            if (t.traceData)
                t.traceKept.push({ path: t.tracePath, segs: t.traceSegs });
            else t.tracePath.dispose();
            t.tracePath = undefined;
            t.traceData = "";
            t.traceSegs = [];
            t.traceOpen = false;
        }
        if (t.trace) {
            t.tracePath = t.svg
                .shape("path")
                .att("data-trace", t.name)
                .stl("fill", "none")
                .stl("stroke", t.stroke_color)
                .stl(
                    "stroke-width",
                    t.traceDots ? 2 * t.size + t.border : t.size,
                )
                .stl("stroke-linecap", "round")
                .stl("pointer-events", "none");
            t.C.traceLayer.add(t.tracePath);
        }

        t.touchArea = t.svg
            .shape("circle")
            .att("r", t.prefs[t.type].touchsize)
            .att("cx", 0)
            .att("cy", 0)
            .stl("fill:transparent;stroke:none;cursor:pointer");
        dom.add(t.touchArea);

        const fillColor = t.hollow
            ? "none"
            : t.opacity
              ? t.fill_color
              : t.auto_fill_color;
        const fillOpacity = t.opacity ? t.opacity : 1;

        switch (t.shape) {
            case p.rect:
                dom.add(
                    t.svg
                        .shape(p.rect)
                        .att("width", s2)
                        .att("height", s2)
                        .att("x", -s1)
                        .att("y", -s1)
                        .stl("fill", fillColor)
                        .stl("fill-opacity", fillOpacity)
                        .stl("stroke", t.stroke_color)
                        .stl("stroke-width", t.border)
                        .stl("cursor:pointer"),
                );
                break;
            case p.circle:
                dom.add(
                    t.svg
                        .shape(p.circle)
                        .att("r", s1)
                        .att("cx", 0)
                        .att("cy", 0)
                        .stl("fill", fillColor)
                        .stl("fill-opacity", fillOpacity)
                        .stl("stroke", t.stroke_color)
                        .stl("stroke-width", t.border)
                        .stl("cursor:pointer"),
                );
                break;
            case p.cross: {
                dom.add(
                    t.svg
                        .shape("rect")
                        .att("width", s2)
                        .att("height", s2)
                        .att("x", -s1)
                        .att("y", -s1)
                        .stl(
                            "stroke-width:0;cursor:pointer;fill:rgba(255,255,255,0)",
                        ),
                );
                let d = `M${-s1} ${-s1}`;
                d += ` L${s1} ${s1}`;
                d += ` M${-s1} ${s1}`;
                d += ` L${s1} ${-s1}`;
                dom.add(
                    t.svg
                        .shape("path")
                        .att("d", d)
                        .stl("stroke", t.stroke_color)
                        .stl("stroke-width", 2 * t.border)
                        .stl("cursor:pointer"),
                );
                break;
            }
            case p.diamond: {
                let d = `M0 ${-s1}`;
                d += ` L${s1} 0`;
                d += ` L0 ${s1}`;
                d += ` L${-s1} 0`;
                d += " Z";
                dom.add(
                    t.svg
                        .shape("path")
                        .att("d", d)
                        .stl("fill", fillColor)
                        .stl("fill-opacity", fillOpacity)
                        .stl("stroke", t.stroke_color)
                        .stl("stroke-width", t.border)
                        .stl("cursor:pointer"),
                );
                break;
            }
        }

        // A script may hide it again (see setShowName).
        t.nameText = undefined;
        if (t.showName) {
            t.nameText = writeName(
                t.svg
                    .shape("text")
                    .att("x", s2)
                    .att("y", t.fontSize / 2)
                    .stl(
                        `fill:${t.stroke_color};font-family:Verdana;font-size:${t.fontSize}px;pointer-events:none`,
                    ),
                t.caption ?? t.name,
            );
            dom.add(t.nameText);
        }

        return dom;
    }
}

export function createPoint(
    c: construction,
    name: string | null | undefined,
    pt: Vec3,
): point_object {
    return c.add(new point_object(c, name, pt));
}

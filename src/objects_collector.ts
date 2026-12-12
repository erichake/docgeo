import type { construction } from "./construction";
import type { construction_object } from "./objects/construction_object";
import { expression_object } from "./objects/expression_object";
import { grid_object } from "./objects/grid_object";
import { paintByDepth } from "./objects/hidden_line";
import { point_object } from "./objects/point_object";
import { polygon_object } from "./objects/polygon_object";
import { provide, reading } from "./sheet";

export class objects_collector {
    // All construction objects, in construction order :
    V: construction_object[] = [];
    // Associative objects array (O[name] = <object>) :
    O: Record<string, construction_object> = {};
    // Polygons, tracked separately so segments can test occlusion against
    // them without scanning every object on each projection update :
    polygons: construction_object[] = [];
    // Spheres, whose part in front of the floor clips it, and whose part
    // behind it is drawn by it (see grid_object.renderFloor) :
    spheres: construction_object[] = [];
    // Cylinders and cones, which hide segments as polygons do (see
    // hidden_line.ts).
    solids: construction_object[] = [];
    // Objects with at least one dirty flag, processed by update() :
    private dirty = new Set<construction_object>();
    private nextSequence = 0;
    // Bumped on every update() pass, and when objects are added or removed,
    // so per-frame caches (e.g. a polygon spatial index) know when they need
    // rebuilding :
    frame = 0;
    // Bumped on every update() pass only.
    pass = 0;
    updating = false;

    constructor(private c: construction) {}

    add<T extends construction_object>(o: T): T {
        o.sequence = this.nextSequence++;
        this.frame++;
        this.V.push(o);
        this.O[o.name] = o;
        if (o.familytype === "polygon") this.polygons.push(o);
        if (o.familytype === "sphere") this.spheres.push(o);
        if (o.familytype === "solid") this.solids.push(o);
        return o;
    }

    remove(objects: ReadonlySet<construction_object>): void {
        this.frame++;
        // Most often the last ones added, as the editor's previews.
        let end = this.V.length;
        while (end && objects.has(this.V[end - 1])) end--;
        this.V =
            this.V.length - end === objects.size
                ? this.V.slice(0, end)
                : this.V.filter((object) => !objects.has(object));
        this.polygons = this.polygons.filter((object) => !objects.has(object));
        this.spheres = this.spheres.filter((object) => !objects.has(object));
        this.solids = this.solids.filter((object) => !objects.has(object));
        objects.forEach((object) => {
            delete this.O[object.name];
            this.dirty.delete(object);
        });
    }

    getObj(n: string): construction_object | undefined {
        return this.O[n];
    }

    markGeometryDirty(root: construction_object): void {
        // A moved macro final also feeds its private body, whose order can
        // differ from the order of the finals adopted in the figure.
        const descendants = [root.output?.node ?? root];
        let touchesPolygon = false;
        let touchesSphere = false;
        while (descendants.length) {
            const object = descendants.pop()!;
            if (object.geometryDirty) continue;
            object.geometryDirty = true;
            object.projectionDirty = true;
            object.renderDirty = true;
            this.dirty.add(object);
            // A cylinder or a cone hides segments as a polygon does.
            if (
                object.familytype === "polygon" ||
                object.familytype === "solid"
            )
                touchesPolygon = true;
            if (object.familytype === "sphere") touchesSphere = true;
            descendants.push(...object.children);
        }
        // A polygon that moved (even one outside a segment's own dependency
        // subtree above) can newly occlude, or stop occluding, that
        // segment's hidden-line dashing (see primitive_line_object's
        // updateHiddenSplit/hiddenIntervalsBetween): a spatial relationship
        // the construction DAG doesn't capture, unlike markProjectionDirty
        // below, which already (if bluntly) covers it by reprojecting
        // everything.
        if (touchesPolygon) this.markProjectionDirty();
        else if (touchesSphere) this.markRenderDirty(this.c.views[0].grid);
    }

    markProjectionDirty(): void {
        this.V.forEach((object) => {
            object.projectionDirty = true;
            object.renderDirty = true;
            this.dirty.add(object);
        });
    }

    markRenderDirty(object: construction_object): void {
        object.renderDirty = true;
        this.dirty.add(object);
    }

    update(): void {
        const { c } = this;
        const current = c.view;
        this.frame++;
        this.pass++;
        this.updating = true;
        // Sorted by construction order so a parent is always recomputed
        // before the children marked dirty alongside it. Each step runs to
        // completion over every dirty object before the next one starts
        // (rather than one object's full geometry+project+render before the
        // next object's): a line's project() can read a *descendant*
        // point's coords (e.g. an intersection lying on it) even though
        // that point is necessarily later in construction order and would
        // otherwise still hold last frame's position.
        // What computing marks dirty, as a script turning the view, is
        // updated in this same pass, once a few times over: a view kept
        // turning would otherwise never end it.
        const updated = new Set<construction_object>();
        const magnetized = this.V.filter(
            (object) => object instanceof point_object && object.magnets.length,
        ) as point_object[];
        let following = new Set<construction_object>();
        for (let round = 0; this.dirty.size && round < 3; round++) {
            const marked = [...this.dirty].sort(
                (a, b) => a.sequence - b.sequence,
            );
            this.dirty.clear();
            // A point lying on a magnet target about to move follows it as
            // a point on it, unless it moved itself: it is placed at the
            // next round where it was on it (see hold below).
            const moving = new Set(marked);
            const held = magnetized.filter(
                (point) =>
                    !moving.has(point) &&
                    !updated.has(point) &&
                    !!point.held &&
                    moving.has(point.held.target),
            );
            marked.forEach((object) => {
                updated.add(object);
                c.view = object.view;
                if (object.geometryDirty) {
                    reading.object = object;
                    if (following.has(object))
                        (object as point_object).follow();
                    object.embeds?.forEach((point) => point.computeGeometry());
                    object.computeGeometry();
                    object.virtualParts?.forEach((part) =>
                        part.computeGeometry(),
                    );
                    object.geometryDirty = false;
                }
            });
            // The cells that read them, and the objects that read these.
            provide(c, marked);
            following = new Set(held);
            held.forEach((object) => this.markGeometryDirty(object));
        }
        magnetized.forEach((point) => {
            if (
                point.held === undefined ||
                updated.has(point) ||
                point.magnets.some(({ target }) => updated.has(target))
            ) {
                c.view = point.view;
                point.hold();
            }
        });
        reading.object = null;
        const objects = [...updated].sort((a, b) => a.sequence - b.sequence);
        // The grid (its projectionFrame's cached rotation trig) and points
        // (their screen position) project first, within this same step: a
        // line/segment's project() tests hidden-line occlusion against any
        // polygon that happens to be screen-near it (see
        // primitive_line_object.updateHiddenSplit), not just its own
        // construction parents, so — unlike the descendant-coords case
        // above — construction order alone doesn't guarantee a referenced
        // polygon's points already hold this frame's screen position (or
        // the grid its current rotation) by the time that happens. The
        // grid is normally first in construction order anyway (sequence 0),
        // but a point moved via an Expression/slider dirties only its own
        // dependency subtree (see markGeometryDirty), which never includes
        // the grid. Expressions follow, since they may read where points
        // are drawn, and their scripts may set other objects' visibility
        // or opacity.
        // Its nested objects and its parts but points, whose hidden parts
        // read every solid, once all are projected.
        const later = new Set<construction_object>();
        const points = (parts: Iterable<construction_object> = []) => {
            for (const part of parts)
                if (part instanceof point_object) part.project();
                else later.add(part);
        };
        objects.forEach((object) => {
            c.view = object.view;
            if (!object.projectionDirty) return;
            points(object.embeds);
            if (
                object instanceof point_object ||
                object instanceof grid_object ||
                object instanceof expression_object ||
                // Its outline hides segments, as a polygon's points.
                object.familytype === "solid"
            ) {
                object.project();
                object.projectionDirty = false;
            } else if (object instanceof polygon_object)
                object.ownVertices.forEach((vertex) => vertex.project());
            // A solid's too: Vertex(a, 8) on a cube.
            points(object.virtualParts?.values());
        });
        const project = (parts: Iterable<construction_object> = []) => {
            for (const part of parts) if (later.has(part)) part.project();
        };
        let polygonsProjected = false;
        // A curve samples its function as it projects.
        objects.forEach((object) => {
            c.view = object.view;
            project(object.embeds);
            if (object.projectionDirty) {
                reading.object = object;
                object.project();
                reading.object = null;
                object.projectionDirty = false;
                if (
                    object.familytype === "polygon" ||
                    object.familytype === "solid"
                )
                    polygonsProjected = true;
            }
            project(object.virtualParts?.values());
        });
        objects.forEach((object) => {
            c.view = object.view;
            if (object.renderDirty) {
                if (object.dynamicColor) object.paint();
                if (object.hasView) object.draw();
                object.renderDirty = false;
            }
        });
        if (polygonsProjected)
            c.views.forEach((_, index) => {
                c.view = index;
                paintByDepth(c);
            });
        c.view = current;
        this.updating = false;
    }
}

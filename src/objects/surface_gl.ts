import { $, type DOMElement } from "../dom";
import { NEAR, type ProjectionFrame } from "../projection";
import { vDot, type Vec3 } from "../vec";
import { AMBIENT, LIGHT } from "./polygon_object";

// Surfaces drawn by the graphics card, as GeoGebra's: lit for each pixel
// from their normals, which smooths their mesh, hidden by themselves and by
// each other through the depth buffer, cut by their box, their grid lines
// every `grid` along their parameters (x and y of a surface z = f(x, y)),
// dashed and their faces tinted behind the floor. `copy`: the surface's own image, drawn alone,
// where it lies.
const VERTEX = `attribute vec3 p;attribute vec3 n;attribute vec2 q;uniform mat4 m;varying vec3 vp;varying vec3 vn;varying vec2 vq;
void main(){vp=p;vn=n;vq=q;gl_Position=m*vec4(p,1.0);}`;
const FRAGMENT = `#extension GL_OES_standard_derivatives:enable
precision highp float;varying vec3 vp;varying vec3 vn;varying vec2 vq;
uniform vec3 u,v,w,light,color,mesh,tint,lo,hi;uniform vec2 grid;uniform float ambient,veil,above,width,opacity,alpha;
uniform bool copy;uniform sampler2D front;uniform vec2 size;
void main(){
if(any(lessThan(vp,lo))||any(greaterThan(vp,hi)))discard;
if(copy){gl_FragColor=texture2D(front,gl_FragCoord.xy/size);return;}
vec3 e=normalize(vn);e=vec3(dot(e,u),dot(e,v),dot(e,w));if(e.z>0.0)e=-e;
vec3 c=color*(ambient+(1.0-ambient)*max(0.0,dot(e,light)));
vec2 g=vq/grid;vec2 d=abs(fract(g-0.5)-0.5)/fwidth(g);
float k=clamp(width*0.5+0.5-min(d.x,d.y),0.0,1.0)*opacity;
bool under=above*vp.z<0.0;
if(under)k*=step(0.5,fract(8.0*(d.x<d.y?g.y:g.x)));
c=mix(c,mesh,k);
if(under)c=mix(c,tint,veil);
gl_FragColor=vec4(c*alpha,alpha);}`;

export interface SurfaceLook {
    frame: ProjectionFrame;
    size: [number, number];
    // Its box, from and to.
    lo: Vec3;
    hi: Vec3;
    // Colors, from 0 to 1.
    color: number[];
    mesh: number[];
    tint: number[];
    // The floor's opacity, 0 if it veils nothing.
    veil: number;
    // 1 if the camera looks down at the floor, -1 if up.
    above: number;
    // Along each parameter.
    grid: [number, number];
    // Its grid lines' width in pixels, none if negative, and opacity.
    width: number;
    opacity: number;
    // Its own opacity, seen through as a whole: what the depth buffer
    // hides of it doesn't show.
    alpha: number;
}

export interface SurfaceGL {
    // Its triangles, by their corners' positions, normals and parameters.
    load(data: Float32Array): void;
    // Null: not drawn.
    show(look: SurfaceLook | null): void;
}

interface Layer {
    // Its object's group, where the canvas lies under the first's, in
    // construction order, and its place in it.
    host: DOMElement;
    order: number;
    buffer: WebGLBuffer;
    count: number;
    look: SurfaceLook | null;
}

// One canvas a view, for the browsers' few WebGL contexts.
interface Scene {
    gl: WebGLRenderingContext;
    element: HTMLCanvasElement;
    dom: DOMElement;
    at: (name: string) => WebGLUniformLocation | null;
    layers: Set<Layer>;
    // Where each surface is drawn alone, when there are several.
    frame: WebGLFramebuffer;
    texture: WebGLTexture;
    depth: WebGLRenderbuffer;
    allocated: string;
    pending: boolean;
}

const scenes = new WeakMap<DOMElement, Scene | null>();

function createScene(svg: DOMElement): Scene | null {
    const canvas = $.create("canvas").stl(
        "display:block;width:100%;height:100%",
    );
    const element = canvas.dom() as HTMLCanvasElement;
    const gl = element.getContext("webgl", {
        premultipliedAlpha: true,
        stencil: true,
    });
    if (!gl?.getExtension("OES_standard_derivatives")) return null;
    const program = gl.createProgram()!;
    for (const [type, source] of [
        [gl.VERTEX_SHADER, VERTEX],
        [gl.FRAGMENT_SHADER, FRAGMENT],
    ] as const) {
        const shader = gl.createShader(type)!;
        gl.shaderSource(shader, source);
        gl.compileShader(shader);
        gl.attachShader(program, shader);
    }
    ["p", "n", "q"].forEach((name, k) =>
        gl.bindAttribLocation(program, k, name),
    );
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) return null;
    gl.useProgram(program);
    [0, 1, 2].forEach((k) => gl.enableVertexAttribArray(k));
    const texture = gl.createTexture()!;
    gl.bindTexture(gl.TEXTURE_2D, texture);
    for (const [key, value] of [
        [gl.TEXTURE_MIN_FILTER, gl.NEAREST],
        [gl.TEXTURE_MAG_FILTER, gl.NEAREST],
        [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE],
        [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE],
    ])
        gl.texParameteri(gl.TEXTURE_2D, key, value);
    return {
        gl,
        element,
        dom: svg
            .shape("foreignObject")
            .stl("pointer-events", "none")
            .add(canvas),
        at: (name) => gl.getUniformLocation(program, name),
        layers: new Set(),
        frame: gl.createFramebuffer()!,
        texture,
        depth: gl.createRenderbuffer()!,
        allocated: "",
        pending: false,
    };
}

// Null where the browser has no WebGL.
export function surfaceGL(
    svg: DOMElement,
    host: DOMElement,
    order: number,
): SurfaceGL | null {
    if (!scenes.has(svg)) scenes.set(svg, createScene(svg));
    const scene = scenes.get(svg);
    if (!scene) return null;
    const layer: Layer = {
        host,
        order,
        buffer: scene.gl.createBuffer()!,
        count: 0,
        look: null,
    };
    return {
        load(data) {
            const { gl } = scene;
            gl.bindBuffer(gl.ARRAY_BUFFER, layer.buffer);
            gl.bufferData(gl.ARRAY_BUFFER, data, gl.STATIC_DRAW);
            layer.count = data.length / 8;
        },
        show(look) {
            layer.look = look;
            if (look) scene.layers.add(layer);
            else scene.layers.delete(layer);
            if (scene.pending) return;
            scene.pending = true;
            // Once the update has shown every surface.
            queueMicrotask(() => paint(scene));
        },
    };
}

function paint(scene: Scene): void {
    scene.pending = false;
    const { gl, element, dom, at } = scene;
    // Those whose object was removed or hidden, its group with it.
    for (const layer of scene.layers)
        if (!layer.host.dom().isConnected) {
            scene.layers.delete(layer);
            gl.deleteBuffer(layer.buffer);
        }
    const layers = [...scene.layers];
    if (!layers.length) return;
    const host = layers.reduce((a, b) => (b.order < a.order ? b : a)).host;
    if (dom.dom().parentNode !== host.dom()) host.add(dom);
    const { frame, size } = layers[0].look!;
    const [width, height] = size;
    const dir = frame.dir!;
    // From the farthest, whose image the nearer cover.
    const depth = ({ look }: Layer) =>
        vDot(
            look!.lo.map((lo, k) => (lo + look!.hi[k]) / 2),
            dir,
        );
    layers.sort((a, b) => depth(b) - depth(a));
    dom.att("width", width).att("height", height);
    const ratio = devicePixelRatio;
    [element.width, element.height] = [
        Math.round(width * ratio),
        Math.round(height * ratio),
    ];
    gl.viewport(0, 0, element.width, element.height);
    gl.uniformMatrix4fv(
        at("m"),
        false,
        matrix(
            frame,
            width,
            height,
            [0, 1, 2].map((k) =>
                Math.min(...layers.map(({ look }) => look!.lo[k])),
            ),
            [0, 1, 2].map((k) =>
                Math.max(...layers.map(({ look }) => look!.hi[k])),
            ),
        ),
    );
    gl.uniform2f(at("size"), element.width, element.height);
    gl.clearColor(0, 0, 0, 0);
    gl.enable(gl.DEPTH_TEST);
    gl.depthFunc(gl.LESS);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    if (layers.length === 1) {
        draw(scene, layers[0], false);
        return;
    }
    const allocated = `${element.width}x${element.height}`;
    if (scene.allocated !== allocated) {
        scene.allocated = allocated;
        gl.bindTexture(gl.TEXTURE_2D, scene.texture);
        gl.texImage2D(
            gl.TEXTURE_2D,
            0,
            gl.RGBA,
            element.width,
            element.height,
            0,
            gl.RGBA,
            gl.UNSIGNED_BYTE,
            null,
        );
        gl.bindRenderbuffer(gl.RENDERBUFFER, scene.depth);
        gl.renderbufferStorage(
            gl.RENDERBUFFER,
            gl.DEPTH_STENCIL,
            element.width,
            element.height,
        );
        gl.bindFramebuffer(gl.FRAMEBUFFER, scene.frame);
        gl.framebufferTexture2D(
            gl.FRAMEBUFFER,
            gl.COLOR_ATTACHMENT0,
            gl.TEXTURE_2D,
            scene.texture,
            0,
        );
        gl.framebufferRenderbuffer(
            gl.FRAMEBUFFER,
            gl.DEPTH_STENCIL_ATTACHMENT,
            gl.RENDERBUFFER,
            scene.depth,
        );
    }
    gl.stencilOp(gl.KEEP, gl.KEEP, gl.INCR);
    gl.stencilFunc(gl.EQUAL, 0, 255);
    for (const layer of layers) {
        // Alone, as a single surface: what it hides of itself doesn't show.
        gl.bindTexture(gl.TEXTURE_2D, null);
        gl.bindFramebuffer(gl.FRAMEBUFFER, scene.frame);
        gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
        draw(scene, layer, false);
        // Its image, once a pixel, over what it lies in front of, under
        // what lies in front of it: exact for two surfaces, for more
        // where they come from the farthest.
        gl.bindFramebuffer(gl.FRAMEBUFFER, null);
        gl.bindTexture(gl.TEXTURE_2D, scene.texture);
        gl.clear(gl.STENCIL_BUFFER_BIT);
        gl.enable(gl.STENCIL_TEST);
        gl.enable(gl.BLEND);
        gl.depthMask(false);
        gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
        draw(scene, layer, true);
        gl.depthFunc(gl.ALWAYS);
        gl.blendFunc(gl.ONE_MINUS_DST_ALPHA, gl.ONE);
        draw(scene, layer, true);
        gl.disable(gl.STENCIL_TEST);
        gl.disable(gl.BLEND);
        gl.depthMask(true);
        gl.depthFunc(gl.LESS);
        gl.colorMask(false, false, false, false);
        draw(scene, layer, true);
        gl.colorMask(true, true, true, true);
    }
}

function draw(
    { gl, at }: Scene,
    { buffer, count, look }: Layer,
    copy: boolean,
): void {
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
    [0, 1, 2].forEach((k) =>
        gl.vertexAttribPointer(k, k > 1 ? 2 : 3, gl.FLOAT, false, 32, k * 12),
    );
    const { frame, lo, hi } = look!;
    const { sinPhi, cosPhi, sinTheta, cosTheta } = frame;
    const vectors: Record<string, readonly number[]> = {
        u: [sinPhi, cosPhi, 0],
        v: [cosPhi * sinTheta, -sinPhi * sinTheta, -cosTheta],
        w: frame.dir!,
        light: LIGHT,
        color: look!.color,
        mesh: look!.mesh,
        tint: look!.tint,
        lo,
        hi,
    };
    for (const name in vectors) gl.uniform3fv(at(name), vectors[name]);
    const numbers: Record<string, number> = {
        ambient: AMBIENT,
        veil: look!.veil,
        above: look!.above,
        width: look!.width * devicePixelRatio,
        opacity: look!.opacity,
        alpha: look!.alpha,
    };
    for (const name in numbers) gl.uniform1f(at(name), numbers[name]);
    gl.uniform2fv(at("grid"), look!.grid);
    gl.uniform1i(at("copy"), +copy);
    gl.drawArrays(gl.TRIANGLES, 0, count);
}

// From space to the clip space, by columns: the screen's x and y as
// projectPoint gives them, the depth along the view direction from the
// box's nearest to its farthest, in front of the camera.
function matrix(
    frame: ProjectionFrame,
    width: number,
    height: number,
    lo: number[],
    hi: number[],
): Float32Array {
    const { unit, sinPhi, cosPhi, sinTheta, cosTheta, focal } = frame;
    const dir = frame.dir!;
    const [ox, oy] = frame.origin;
    const a = [unit[0] * sinPhi, unit[1] * cosPhi, 0, 0];
    const b = [
        unit[0] * cosPhi * sinTheta,
        -unit[1] * sinPhi * sinTheta,
        -unit[2] * cosTheta,
        0,
    ];
    const w =
        focal === undefined
            ? [0, 0, 0, 1]
            : [dir[0] / focal, dir[1] / focal, dir[2] / focal, 1];
    const depths = [0, 1, 2, 3, 4, 5, 6, 7].map((k) =>
        vDot(
            [
                k & 1 ? hi[0] : lo[0],
                k & 2 ? hi[1] : lo[1],
                k & 4 ? hi[2] : lo[2],
            ],
            dir,
        ),
    );
    const near = Math.max(
        Math.min(...depths),
        focal === undefined ? -Infinity : -NEAR * focal,
    );
    const far = Math.max(...depths);
    const mid = (near + far) / 2;
    const ndc = (depth: number) =>
        (depth - mid) / (focal === undefined ? 1 : 1 + depth / focal);
    const k = 1 / Math.max(Math.abs(ndc(near)), Math.abs(ndc(far)), 1e-9);
    const rows = [
        a.map((x, i) => (2 / width) * x + ((2 * ox) / width - 1) * w[i]),
        b.map((y, i) => (-2 / height) * y + (1 - (2 * oy) / height) * w[i]),
        [...dir, -mid].map((d) => k * d),
        w,
    ];
    return new Float32Array(
        [0, 1, 2, 3].flatMap((i) => rows.map((row) => row[i])),
    );
}

import { $, type DOMElement } from "../dom";
import { NEAR, type ProjectionFrame } from "../projection";
import { vDot, type Vec3 } from "../vec";
import { AMBIENT, LIGHT } from "./polygon_object";

// A surface z = f(x, y) drawn by the graphics card, as GeoGebra's: lit for
// each pixel from its normals, which smooths its mesh, hidden by itself
// through the depth buffer, cut by its box, its grid lines every `grid`
// along x and y, dashed and its faces tinted behind the floor.
const VERTEX = `attribute vec3 p;attribute vec3 n;uniform mat4 m;varying vec3 vp;varying vec3 vn;
void main(){vp=p;vn=n;gl_Position=m*vec4(p,1.0);}`;
const FRAGMENT = `#extension GL_OES_standard_derivatives:enable
precision highp float;varying vec3 vp;varying vec3 vn;
uniform vec3 u,v,w,light,color,mesh,tint,lo,hi;uniform float ambient,veil,above,grid,width,dash,opacity,alpha;
void main(){
if(any(lessThan(vp,lo))||any(greaterThan(vp,hi)))discard;
vec3 e=normalize(vn);e=vec3(dot(e,u),dot(e,v),dot(e,w));if(e.z>0.0)e=-e;
vec3 c=color*(ambient+(1.0-ambient)*max(0.0,dot(e,light)));
vec2 g=vp.xy/grid;vec2 d=abs(fract(g-0.5)-0.5)/fwidth(g);
float k=clamp(width*0.5+0.5-min(d.x,d.y),0.0,1.0)*opacity;
bool under=above*vp.z<0.0;
if(under)k*=step(0.5,fract((d.x<d.y?vp.y:vp.x)/dash));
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
    grid: number;
    // Its grid lines' width in pixels, none if negative, and opacity.
    width: number;
    opacity: number;
    // Its own opacity, seen through as a whole: what the depth buffer
    // hides of it doesn't show.
    alpha: number;
}

export interface SurfaceGL {
    dom: DOMElement;
    // Its triangles, by their corners' positions and normals.
    load(data: Float32Array): void;
    draw(look: SurfaceLook): void;
}

// Null where the browser has no WebGL.
export function surfaceGL(svg: DOMElement): SurfaceGL | null {
    const canvas = $.create("canvas").stl(
        "display:block;width:100%;height:100%",
    );
    const element = canvas.dom() as HTMLCanvasElement;
    const gl = element.getContext("webgl", { premultipliedAlpha: true });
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
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) return null;
    gl.useProgram(program);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    ["p", "n"].forEach((name, k) => {
        const at = gl.getAttribLocation(program, name);
        gl.enableVertexAttribArray(at);
        gl.vertexAttribPointer(at, 3, gl.FLOAT, false, 24, k * 12);
    });
    gl.enable(gl.DEPTH_TEST);
    const at = (name: string) => gl.getUniformLocation(program, name);
    let count = 0;
    const dom = svg
        .shape("foreignObject")
        .stl("pointer-events", "none")
        .add(canvas);
    return {
        dom,
        load(data) {
            gl.bufferData(gl.ARRAY_BUFFER, data, gl.STATIC_DRAW);
            count = data.length / 6;
        },
        draw({ frame, size: [width, height], lo, hi, ...look }) {
            dom.att("width", width).att("height", height);
            const ratio = devicePixelRatio;
            [element.width, element.height] = [
                Math.round(width * ratio),
                Math.round(height * ratio),
            ];
            gl.viewport(0, 0, element.width, element.height);
            gl.clearColor(0, 0, 0, 0);
            gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
            gl.uniformMatrix4fv(
                at("m"),
                false,
                matrix(frame, width, height, lo, hi),
            );
            const { sinPhi, cosPhi, sinTheta, cosTheta } = frame;
            const vectors: Record<string, readonly number[]> = {
                u: [sinPhi, cosPhi, 0],
                v: [cosPhi * sinTheta, -sinPhi * sinTheta, -cosTheta],
                w: frame.dir!,
                light: LIGHT,
                color: look.color,
                mesh: look.mesh,
                tint: look.tint,
                lo,
                hi,
            };
            for (const name in vectors) gl.uniform3fv(at(name), vectors[name]);
            const numbers: Record<string, number> = {
                ambient: AMBIENT,
                veil: look.veil,
                above: look.above,
                grid: look.grid,
                width: look.width * ratio,
                dash: look.grid / 8,
                opacity: look.opacity,
                alpha: look.alpha,
            };
            for (const name in numbers) gl.uniform1f(at(name), numbers[name]);
            gl.drawArrays(gl.TRIANGLES, 0, count);
        },
    };
}

// From space to the clip space, by columns: the screen's x and y as
// projectPoint gives them, the depth along the view direction from the
// box's nearest to its farthest, in front of the camera.
function matrix(
    frame: ProjectionFrame,
    width: number,
    height: number,
    lo: Vec3,
    hi: Vec3,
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

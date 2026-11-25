import type { Vec2 } from "./vec";

// γ + ln|x| + Σ z^k/(k·k!): Ei(x) when z is x, Ci(x) + i Si(x) when it is ix.
// Far from 0, where the series loses its digits, the continued fraction of
// -E1(-z); Ei's terms are all positive for x > 0.
function integral(x: number, imaginary: boolean): Vec2 {
    const z = ([a, b]: Vec2): Vec2 =>
        imaginary ? [-x * b, x * a] : [x * a, x * b];
    if (Math.abs(x) > 4 && (imaginary || x < 0)) {
        let [a, b] = [0, 0];
        for (let n = 80; n >= 0; n--) {
            const [c, d] = [
                (imaginary ? 0 : -x) + 2 * n + 1 - a,
                (imaginary ? -x : 0) - b,
            ];
            const scale = (n * n || 1) / (c * c + d * d);
            [a, b] = [c * scale, -d * scale];
        }
        if (!imaginary) return [-a * Math.exp(x), 0];
        const [cos, sin] = [Math.cos(x), Math.sin(x)];
        return [b * sin - a * cos, Math.PI / 2 - a * sin - b * cos];
    }
    let term: Vec2 = [1, 0];
    let [re, im] = [0.5772156649015329 + Math.log(Math.abs(x)), 0];
    let k = 0;
    do {
        const [a, b] = z(term);
        term = [a / ++k, b / k];
        re += term[0] / k;
        im += term[1] / k;
    } while (
        Math.abs(term[0]) + Math.abs(term[1]) >
        1e-17 * Math.abs(imaginary ? im : re)
    );
    return [re, im];
}

// As GeoGebra's sinIntegral, cosIntegral, expIntegral and erf, of a real
// number, always in radians.
export const SPECIAL = {
    Si: (x: number) => Math.sign(x) * integral(Math.abs(x), true)[1],
    Ci: (x: number) => (x < 0 ? NaN : integral(x, true)[0]),
    Ei: (x: number) => integral(x, false)[0],
    erf: (x: number) => {
        if (Math.abs(x) > 6) return Math.sign(x);
        let term = (2 / Math.sqrt(Math.PI)) * Math.exp(-x * x) * x;
        let sum = 0;
        for (let k = 1; k < 200; k++) {
            sum += term;
            term *= (2 * x * x) / (2 * k + 1);
        }
        return sum;
    },
};

// [AGENT-EXP] 2026-12-08: iSTFT dla Vocos (vocos-22khz-univ.onnx z sherpa-onnx: wyjścia mag, x=cos, y=sin, każde [1,513,T]).
// = torch.istft(n_fft 1024, hop 256, okno Hanna, center=True), jak w matcha pl/ab_vocos.py (test: _test_vocos_istft.mjs.js).
const N = 1024, HOP = 256, BINS = N / 2 + 1;
const WIN = Float32Array.from({ length: N }, (_, i) => 0.5 - 0.5 * Math.cos((2 * Math.PI * i) / N));   // okresowe, jak torch.hann_window
const REV = new Uint16Array(N);
for (let i = 0, j = 0; i < N; i++) {
    REV[i] = j;
    let b = N >> 1;
    while (j & b) { j ^= b; b >>= 1; }
    j |= b;
}
const COS = Float64Array.from({ length: N / 2 }, (_, k) => Math.cos((2 * Math.PI * k) / N));
const SIN = Float64Array.from({ length: N / 2 }, (_, k) => Math.sin((2 * Math.PI * k) / N));

// odwrotna FFT (radix 2) w miejscu; wynik bez dzielenia przez N
function ifft(re, im) {
    for (let i = 0; i < N; i++) {
        const j = REV[i];
        if (j > i) { let t = re[i]; re[i] = re[j]; re[j] = t; t = im[i]; im[i] = im[j]; im[j] = t; }
    }
    for (let size = 2; size <= N; size <<= 1) {
        const half = size >> 1, step = N / size;
        for (let s = 0; s < N; s += size) {
            for (let k = 0; k < half; k++) {
                const wr = COS[k * step], wi = SIN[k * step], a = s + k, b = a + half;
                const tr = re[b] * wr - im[b] * wi, ti = re[b] * wi + im[b] * wr;
                re[b] = re[a] - tr; im[b] = im[a] - ti; re[a] += tr; im[a] += ti;
            }
        }
    }
}

// mag, cos, sin: Float32Array [513*T] (układ [kanał][klatka]) → fala (T-1)*256 próbek
export function vocosIstft(mag, cos, sin, T) {
    const len = N + HOP * (T - 1), y = new Float32Array(len), env = new Float32Array(len);
    const re = new Float64Array(N), im = new Float64Array(N);
    for (let t = 0; t < T; t++) {
        for (let k = 0; k < BINS; k++) {
            const m = mag[k * T + t];
            re[k] = m * cos[k * T + t]; im[k] = m * sin[k * T + t];
        }
        im[0] = 0; im[N / 2] = 0;   // irfft pomija część urojoną skrajnych prążków
        for (let k = 1; k < N / 2; k++) { re[N - k] = re[k]; im[N - k] = -im[k]; }
        ifft(re, im);
        const o = t * HOP;
        for (let i = 0; i < N; i++) { y[o + i] += (re[i] / N) * WIN[i]; env[o + i] += WIN[i] * WIN[i]; }
    }
    const out = new Float32Array(HOP * (T - 1));
    for (let i = 0; i < out.length; i++) out[i] = y[i + N / 2] / Math.max(env[i + N / 2], 1e-11);
    return out;
}

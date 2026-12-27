// [AGENT-EXP] 2026-12-26: Kokoro-82M i Kitten TTS 2 w przeglądarce (ONNX Runtime Web, procesor). Pliki modeli pobiera offscreen.js.
// Wiadomości: { id, text, voice } → { id, wav, ms, sek } | { id, blad }.  Kwestie liczone po kolei, w pamięci jeden model.
import { glosWeb, pliki } from './glosy.js';
import { zZip } from './zip.js';
export { zZip };
import { fonemy, podziel, numery, znane, MAKS } from './fonemy.js';
import { japonski as jaGloski, chinski } from './azja.js';
import { wczytajJaponski } from './japonski.js';
import { CACHE_NAME } from '../phonon_web/fetch.js';
import { encodeWav } from '../phonon_web/wav.js';
import { meloWejscie } from './melo.js';
import { Africa } from './africa.js';
import { czytajSymbole, czytajSlownik } from '../matcha_web/jezyki.js';

const HZ = 24000, KONIEC_KITTEN = 10;
let ort = null, sesja = null, sesjaUrl = '';
const style = new Map();   // głos → Float32Array 510 × 256

const zCache = async (url) => {
    const r = await (await caches.open(CACHE_NAME)).match(url);
    if (!r) throw new Error('brak pobranego pliku ' + url.split('/').pop());
    return new Uint8Array(await r.arrayBuffer());
};
// Jeden model w pamięci. wczytaj(url) → obiekt z release(); domyślnie zwykła sesja ONNX.
async function model(url, wczytaj = async () => ort.InferenceSession.create(await zCache(url), { executionProviders: ['wasm'], graphOptimizationLevel: 'all', logSeverityLevel: 3 })) {
    if (sesjaUrl === url) return sesja;
    if (!ort) {
        ort = await import('../supertonic/lib/ort.wasm.min.mjs');
        ort.env.wasm.wasmPaths = new URL('../supertonic/lib/', import.meta.url).href;
        ort.env.wasm.numThreads = self.crossOriginIsolated ? Math.max(1, Math.min(6, navigator.hardwareConcurrency || 1)) : 1;   // pomiar na 6 rdzeniach: 4 wątki RTF 1,1, 6 — 0,85, 8 — 0,75 (kosztem filmu)
        ort.env.logLevel = 'error';
    }
    if (sesja) { const s = sesja; sesja = null; sesjaUrl = ''; await s.release(); }
    sesja = await wczytaj(url);
    sesjaUrl = url;
    return sesja;
}
const zNpz = async (b, nazwa) => new Float32Array((await zZip(b, nazwa + '.npy')).slice(-510 * 256 * 4).buffer);
async function styl(id, g) {
    if (!style.has(id)) { const b = await zCache(g.styl[0]); style.set(id, g.kitten ? await zNpz(b, g.klucz) : new Float32Array(b.buffer)); }
    return style.get(id);
}

// --- MeloTTS: słowniki wymowy tekstem w pamięci (hasło → „głoski tony”), japońskie czytania z kuromoji ---
const teksty = new Map();
const tekstRaz = (url, f) => { if (!teksty.has(url)) teksty.set(url, zCache(url).then((b) => f(new TextDecoder().decode(b))).catch((e) => { teksty.delete(url); throw e; })); return teksty.get(url); };
const czytajLexicon = (t) => new Map(t.split('\n').filter(Boolean).map((w) => { const i = w.indexOf(' '); return [w.slice(0, i), w.slice(i + 1).trim()]; }));
const japonski = () => wczytajJaponski(zCache);
async function melo(text, g) {
    const url = (n) => (g.pliki.find(([u]) => u.endsWith('/' + n)) || [])[0], lex = url('lexicon.txt');
    const [symbole, slownik, tokenizuj] = await Promise.all([tekstRaz(url('tokens.txt'), czytajSymbole), lex && tekstRaz(lex, czytajLexicon), g.lang === 'ja' ? japonski() : null]);
    const s = await model(url('model.onnx')), t0 = performance.now(), out = [], f32 = (x) => new ort.Tensor('float32', Float32Array.of(x), [1]), i64 = (x, d) => new ort.Tensor('int64', BigInt64Array.from(x, BigInt), d);
    for (const kaw of podziel(text, 250)) {
        const { x, tones } = await meloWejscie(kaw, g.lang, { symbole, slownik, tokenizuj });
        if (!x.length) continue;
        const o = await s.run({ x: i64(x, [1, x.length]), x_lengths: i64([x.length], [1]), tones: i64(tones, [1, x.length]), sid: i64([g.sid], [1]), noise_scale: f32(0.6), length_scale: f32(1), noise_scale_w: f32(0.8) });
        out.push(Float32Array.from(o.y.data));
    }
    return wynik(out, 44100, t0);
}
async function africa(text, g) {
    const [zip] = g.pliki.at(-1);
    const m = await model(zip, async () => { const b = await zCache(zip); return Africa.wczytaj(ort, (n) => zZip(b, 'sherpa-onnx/' + n)); });
    const t0 = performance.now();
    return wynik(await m.mow(text, g.jez, () => zCache(g.pliki[0][0])), HZ, t0, 0);
}

async function mow(text, voice) {
    const g = glosWeb(voice);
    if (!g) throw new Error('nieznany głos ' + voice);
    if (g.silnik) return g.silnik === 'melo' ? melo(text, g) : africa(text, g);
    const ps = g.lang === 'ja' ? znane(jaGloski(text, await japonski()), g.kitten)
        : g.lang === 'zh' ? znane(await chinski(text, await tekstRaz(pliki(voice)[0][0], czytajSlownik), (s) => fonemy(s, 'en-us'))) : await fonemy(text, g.espeak, g.kitten);
    if (!/[^\s\p{P}]/u.test(ps)) throw new Error('Pusty tekst');
    const s = await model(g.model[0]), st = await styl(voice, g), t0 = performance.now(), czesci = [];
    for (const kaw of podziel(ps, g.kitten ? 350 : MAKS)) {   // Kitten uczony na zdaniach do 350 głosek
        const n = numery(kaw, g.kitten), tok = g.kitten ? [0, ...n, KONIEC_KITTEN, 0] : [0, ...n, 0];
        const w = Math.min(509, g.kitten ? tok.length - 1 : n.length - 1);
        const o = await s.run({ [s.inputNames.includes('input_ids') ? 'input_ids' : 'tokens']: new ort.Tensor('int64', BigInt64Array.from(tok, BigInt), [1, tok.length]),
            style: new ort.Tensor('float32', st.slice(w * 256, w * 256 + 256), [1, 256]), speed: new ort.Tensor('float32', Float32Array.of(1), [1]) });
        let a = (o.waveform || o[s.outputNames[0]]).data;   // własny model bywa z innego eksportu: 'tokens' → 'audio'
        if (g.kitten) {   // jak w kittenml: bez dźwięku znaku końca, krótkie wejście i wyjście
            const d = Array.from(o.durations.data, Number), ramka = Math.max(1, Math.round(a.length / Math.max(1, d.reduce((x, y) => x + y, 0))));
            const od = czesci.length ? Math.max(0, d[0] - 1) * ramka : 0, doo = a.length - Math.max(0, d.at(-1) - 1) * ramka;
            if (doo - od > ramka) a = a.slice(od, doo);
            const f = Math.min(120, a.length >> 3);
            for (let i = 0; i < f; i++) { a[i] *= i / f; a[a.length - 1 - i] *= i / f; }
        }
        czesci.push(a);
    }
    return wynik(czesci, HZ, t0);
}
function wynik(czesci, hz, t0, cisza = Math.round(hz * 0.15)) {
    if (!czesci.length) throw new Error('Pusty tekst');
    const out = new Float32Array(czesci.reduce((x, a) => x + a.length, 0) + cisza * (czesci.length - 1));
    let i = 0, szczyt = 0;
    for (const a of czesci) { out.set(a, i); i += a.length + cisza; }
    for (const x of out) szczyt = Math.max(szczyt, Math.abs(x));
    // Głosy różnią się głośnością nawet 10× — każda kwestia do −1 dB (jak Matcha), najwyżej ×8, żeby nie podbijać samego szumu.
    const wzm = szczyt > 0 ? Math.min(8, 0.89 / szczyt) : 1;
    for (let j = 0; j < out.length; j++) out[j] *= wzm;
    return { wav: encodeWav(out, hz), ms: Math.round(performance.now() - t0), sek: out.length / hz };
}

if (typeof self !== 'undefined') {
    let kolejka = Promise.resolve();
    self.onmessage = ({ data }) => {
        kolejka = kolejka.then(() => mow(data.text, data.voice)).then(
            (w) => self.postMessage({ id: data.id, ...w }),
            (e) => self.postMessage({ id: data.id, blad: String(e && e.message || e) }));
    };
}

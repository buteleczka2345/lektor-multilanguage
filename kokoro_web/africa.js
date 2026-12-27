// [AGENT-EXP] 2026-12-26: Africa TTS Turbo (AfriSpeech, CC-BY-NC-4.0, oparty na Kyutai Pocket TTS) — 92 języki Afryki i angielski, 24 kHz.
// Przebieg jak w sherpa-onnx (offline-tts-pocket-impl.h): głoski → tokeny → model języka klatka po klatce → dekoder Mimi.
// Tekst na głoski zamienia oryginalna biblioteka africa-g2p skompilowana do afrig2p.wasm (źródło i licencja: ATTRIBUTION.md).
import { ipaZLaczeniem } from '../matcha_web/cleaner.js';

const TEMPERATURA = 0.3, KLATEK = 500, PO_KONCU = 3, PACZKA = 15;   // ustawienia autorów (mobile/README.md)
// kraje francuskojęzyczne: liczby czytane po francusku, reszta po angielsku (africa_tts/frontend.py)
const FRANCUSKIE = new Set('ajg bas bci bum daf dua dyu ewo fon guw gxx kbp kin lin lub mlg mos ngb nnb run sag shr sop tll tui wol'.split(' '));
const PODOBNE = { 'ͻ': 'ɔ', 'Ͻ': 'Ɔ', 'ԑ': 'ɛ', 'Ԑ': 'Ɛ', 'ε': 'ɛ', 'Ε': 'Ɛ', 'Γ': 'Ɣ', 'γ': 'ɣ', 'ῖ': 'ĩ' };
const enc = new TextEncoder(), dec = new TextDecoder();

let g2p = null;
const tabele = new Map();   // język → wskaźnik w afrig2p.wasm
async function naIpa(tekst, jez, tabela) {
    if (!g2p) { g2p = (await WebAssembly.instantiate(await (await fetch(new URL('./afrig2p.wasm', import.meta.url))).arrayBuffer(), {})).instance.exports; g2p._initialize(); }
    const wpisz = (b) => { const p = g2p.malloc(b.length + 1), m = new Uint8Array(g2p.memory.buffer); m.set(b, p); m[p + b.length] = 0; return p; };
    if (!tabele.has(jez)) { const b = await tabela(), p = wpisz(b), g = g2p.afrig2p_create_from_memory(p, b.length, 0); g2p.free(p); if (!g) throw new Error('zła tabela głosek ' + jez); tabele.set(jez, g); }
    const t = wpisz(enc.encode(tekst)), s = wpisz(new Uint8Array(0)), w = g2p.afrig2p_to_ipa(tabele.get(jez), t, s);
    g2p.free(t); g2p.free(s);
    if (!w) throw new Error('africa-g2p: zły tekst');
    const m = new Uint8Array(g2p.memory.buffer), ipa = dec.decode(m.slice(w, m.indexOf(0, w)));
    g2p.afrig2p_free(w);
    return ipa;
}
// espeak tak, jak przy uczeniu: słowo po słowie, bez akcentów
const zEspeaka = async (slowa, glos) => (await ipaZLaczeniem(slowa, glos)).map((x) => x.replace(/\([a-z-]+\)/g, '').replace(/t\^ʃ/g, 't͡ʃ').replace(/d\^ʒ/g, 'd͡ʒ').replace(/[ˈˌ^\-_' ]/g, '').replace(/g/g, 'ɡ'));
export async function gloski(tekst, jez, tabela) {
    let t = String(tekst || '').normalize('NFC').replace(/[ͻϽԑԐεΕΓγῖ]/g, (c) => PODOBNE[c]).replace(/\s+/g, ' ').trim();
    const RE = jez === 'eng' ? /([\p{L}\p{M}\d]+(?:[.,:'’][\p{L}\p{M}\d]+)*%?)/u : /(\d+(?:[.,:]\d+)*%?)/;   // angielski cały z espeaka, w innych językach tylko liczby
    const cz = t.split(RE), ob = cz.filter((_, i) => i % 2), ipa = ob.length ? await zEspeaka(ob, FRANCUSKIE.has(jez) ? 'fr' : 'en-us') : [];
    let w = '';
    for (let i = 0; i < cz.length; i++) w += i % 2 ? ipa[i >> 1] : jez === 'eng' || !cz[i].trim() ? cz[i] : /^\s/.test(cz[i]) ? ' ' + (await naIpa(cz[i].trim(), jez, tabela)) + (/\s$/.test(cz[i]) ? ' ' : '') : (await naIpa(cz[i].trim(), jez, tabela)) + (/\s$/.test(cz[i]) ? ' ' : '');
    return w.trim();
}

// SentencePiece (unigram): najlepszy podział od końca, nieznane znaki bajtami
export function tokeny(tekst, slownik, punkty) {
    const t = [...(' ' + tekst.trimStart()).replaceAll(' ', '▁')], n = t.length, dp = new Float64Array(n + 1).fill(-1e30), dalej = new Int32Array(n), id = new Array(n);
    dp[n] = 0;
    for (let i = n - 1; i >= 0; i--) {
        for (let j = i + 1, s = ''; j <= n && j - i <= 24; j++) { s += t[j - 1]; const v = slownik[s]; if (v !== undefined && punkty[s] + dp[j] > dp[i]) { dp[i] = punkty[s] + dp[j]; dalej[i] = j; id[i] = [v]; } }
        if (!id[i]) { dp[i] = dp[i + 1]; dalej[i] = i + 1; id[i] = [...enc.encode(t[i])].map((b) => slownik['<0x' + b.toString(16).toUpperCase().padStart(2, '0') + '>']); }
    }
    const w = [];
    for (let i = 0; i < n; i = dalej[i]) w.push(...id[i]);
    return w;
}
// Zdania, krótkie doklejone do sąsiada (model uczony na dłuższych), najwyżej 200 znaków; bez wielkiej litery — zapis IPA jej nie zna.
export function kawalki(ipa) {
    const w = [];
    for (const z of ipa.match(/[^.!?…]+[.!?…]*\s*/g) || []) { const s = z.trim(); if (!s) continue; if (w.length && (w.at(-1).length < 30 || s.length < 30) && w.at(-1).length + s.length < 200) w[w.length - 1] += ' ' + s; else w.push(s); }
    return w.flatMap((s) => { const o = []; while (s.length > 200) { const k = Math.max(s.lastIndexOf(', ', 200) + 1, 0) || s.lastIndexOf(' ', 200); const i = k > 50 ? k : 200; o.push(s.slice(0, i).trim()); s = s.slice(i).trim(); } return o.concat(s); }).filter(Boolean).map((s) => (/[.!?…,;:]$/.test(s) ? s : s + '.'));
}
function wavNaPcm(b) {   // głosy wzorcowe: 24 kHz, mono, 16 bitów
    const v = new DataView(b.buffer, b.byteOffset, b.length); let o = 12;
    while (v.getUint32(o, false) !== 0x64617461) o += 8 + v.getUint32(o + 4, true) + (v.getUint32(o + 4, true) & 1);
    const n = Math.min(v.getUint32(o + 4, true), b.length - o - 8) >> 1;
    return Float32Array.from({ length: n }, (_, i) => v.getInt16(o + 8 + 2 * i, true) / 32768);
}
const gauss = () => Math.sqrt(-2 * Math.log(1 - Math.random())) * Math.cos(2 * Math.PI * Math.random()) * Math.sqrt(TEMPERATURA);

// plik(nazwa) → bajty z pobranej paczki; tabela(jęz) → plik .afg2p
export class Africa {
    static async wczytaj(ort, plik) {
        const a = new Africa(); a.ort = ort; a.plik = plik; a.glosy = new Map();
        const json = async (n) => JSON.parse(dec.decode(await plik(n)));
        [a.slownik, a.punkty] = await Promise.all([json('vocab.json'), json('token_scores.json')]);
        const sesja = async (n) => ort.InferenceSession.create(await plik(n), { executionProviders: ['wasm'], graphOptimizationLevel: 'all', logSeverityLevel: 3 });
        a.sesja = sesja; a.tekst = await sesja('text_conditioner.onnx'); a.lm = await sesja('lm_main.int8.onnx'); a.flow = await sesja('lm_flow.int8.onnx'); a.mimi = await sesja('decoder.int8.onnx');
        return a;
    }
    async release() { for (const s of [this.tekst, this.lm, this.flow, this.mimi]) await s.release(); }
    f32(d, dims) { return new this.ort.Tensor('float32', d, dims); }
    zera(s, ile) {   // stan początkowy modelu: same zera o kształcie z opisu wejść
        return Object.fromEntries(s.inputMetadata.slice(ile).map((m) => { const d = m.shape.map((x) => (typeof x === 'number' ? x : 0)), n = d.reduce((x, y) => x * y, 1); return [m.name, m.type === 'int64' ? new this.ort.Tensor('int64', new BigInt64Array(n), d) : this.f32(new Float32Array(n), d)]; }));
    }
    async krok(seq, emb, stan) {
        const o = await this.lm.run({ sequence: seq, text_embeddings: emb, ...stan });
        for (const k in stan) stan[k] = o['out_' + k];
        return o;
    }
    async glos(jez) {
        if (!this.glosy.has(jez)) {
            const pcm = wavNaPcm(await this.plik('voices/' + jez + '.wav')).slice(0, 240000), s = await this.sesja('encoder.onnx');
            this.glosy.set(jez, (await s.run({ audio: this.f32(pcm, [1, 1, pcm.length]) })).latents);
            await s.release();
        }
        return this.glosy.get(jez);
    }
    async zdanie(ipa, jez) {
        const { ort } = this, t = tokeny(ipa, this.slownik, this.punkty), stan = this.zera(this.lm, 2), pusteS = this.f32(new Float32Array(0), [1, 0, 32]), pusteT = this.f32(new Float32Array(0), [1, 0, 1024]);
        const emb = (await this.tekst.run({ token_ids: new ort.Tensor('int64', BigInt64Array.from(t, BigInt), [1, t.length]) })).embeddings;
        await this.krok(pusteS, await this.glos(jez), stan);
        await this.krok(pusteS, emb, stan);
        const lat = []; let cur = new Float32Array(32).fill(NaN), koniec = -1;
        for (let i = 0; i < KLATEK; i++) {
            const o = await this.krok(this.f32(cur, [1, 1, 32]), pusteT, stan);
            if (koniec < 0 && o.eos_logit.data[0] > -4) koniec = i;
            if (koniec > 0 && i >= koniec + PO_KONCU) break;
            const x = Float32Array.from({ length: 32 }, gauss), d = (await this.flow.run({ c: o.conditioning, s: this.f32(new Float32Array([0]), [1, 1]), t: this.f32(new Float32Array([1]), [1, 1]), x: this.f32(x, [1, 32]) })).flow_dir.data;
            cur = x.map((v, j) => v + d[j]);
            lat.push(cur);
        }
        const st = this.zera(this.mimi, 1), out = [];
        for (let i = 0; i < lat.length; i += PACZKA) {
            const cz = lat.slice(i, i + PACZKA), l = new Float32Array(cz.length * 32);
            cz.forEach((c, j) => l.set(c, j * 32));
            const o = await this.mimi.run({ latent: this.f32(l, [1, cz.length, 32]), ...st });
            for (const k in st) st[k] = o['out_' + k];
            out.push(Float32Array.from(o.audio_frame.data));
        }
        return out;
    }
    async mow(tekst, jez, tabela) {
        const ipa = await gloski(tekst, jez, tabela), out = [];
        if (!/\p{L}/u.test(ipa)) return out;
        for (const k of kawalki(ipa)) out.push(...await this.zdanie(k, jez));
        return out;
    }
}

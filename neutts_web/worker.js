// NeuTTS Mini 1 PL w przeglądarce (WASM, bez serwera). Źródła i kompilacja: E:\tts maja\neutts-wasm.
// Wiadomości: { watki } → { gotowe } | { blad };  { id, text, voice } → { id, wav } | { id, blad }
import create from './neutts-pl.mjs';
import { MODEL, DEKODER } from './pliki.js';   // [AGENT-EXP] 2026-12-26: model z pamięci rozszerzenia (pobiera go offscreen.js)
import { CACHE_NAME } from '../phonon_web/fetch.js';
import { liczbySlownie } from '../src/offscreen/liczby_pl.js';

const RATE = 24000, CISZA = Math.round(RATE * 0.15);
const plik = (p) => fetch(new URL(p, import.meta.url)).then((r) => {
    if (!r.ok) throw new Error('brak pliku ' + p);
    return r.arrayBuffer();
}).then((b) => new Uint8Array(b));
const zCache = async (url) => {
    const r = await (await caches.open(CACHE_NAME)).match(url);
    if (!r) throw new Error('brak pobranego modelu ' + url.split('/').pop());
    return new Uint8Array(await r.arrayBuffer());
};
let start = null;
const glosy = new Map();   // id głosu → wskaźnik w silniku

async function wczytaj(watki) {
    const [m, spis, b, d] = await Promise.all([
        create({ watki: 3 * watki + 4 }),   // ggml trzyma osobne pule na etapy pracy; muszą powstać z góry
        plik('glosy/glosy.json'), zCache(MODEL), zCache(DEKODER)]);
    m.FS.writeFile('/b.gguf', b);
    m.FS.writeFile('/d.gguf', d);
    if (m.ccall('nt_open', 'number', ['string', 'string', 'number'], ['/b.gguf', '/d.gguf', watki])) throw blad(m);
    m.FS.unlink('/b.gguf');
    m.FS.unlink('/d.gguf');
    return { m, spis: JSON.parse(new TextDecoder().decode(spis)) };
}
const blad = (m) => new Error(m.ccall('nt_error', 'string', [], []));

// [AGENT-EXP] 2026-12-26: głos dodany w popupie z folderu: IndexedDB 'lektorVoices'/'files', klucz 'neutts/<id>' → { tekst, mtv }
const zPamieci = (id) => new Promise((ok, zle) => {
    const rq = indexedDB.open('lektorVoices', 1);
    rq.onupgradeneeded = () => rq.result.createObjectStore('files');
    rq.onerror = () => zle(rq.error);
    rq.onsuccess = () => {
        const db = rq.result, get = db.transaction('files').objectStore('files').get('neutts/' + id);
        get.onsuccess = () => { db.close(); ok(get.result && { id, tekst: get.result.tekst, mtv: get.result.mtv }); };
        get.onerror = () => { db.close(); zle(get.error); };
    };
});

async function glos({ m, spis }, id) {
    if (glosy.has(id)) return glosy.get(id);
    const g = spis.find((x) => x.id === id) || await zPamieci(id) || spis.find((x) => x.id === 'moj_glos') || spis[0];
    if (!glosy.has(g.id)) {
        m.FS.writeFile('/v.mtv', g.mtv || await plik('glosy/' + g.plik));
        const v = m.ccall('nt_voice', 'number', ['string', 'string'], ['/v.mtv', g.tekst]);
        m.FS.unlink('/v.mtv');
        if (!v) throw blad(m);
        glosy.set(g.id, v);
    }
    return glosy.get(g.id);
}

// Jak podziel() w lektor_gui.py: zdania, a dłuższe niż 220 znaków cięte przy przecinku albo spacji.
export function podziel(text) {
    const out = [];
    for (const linia of liczbySlownie(text).split(/[\r\n]+/)) {
        for (let z of linia.match(/[^.!?…]+(?:[.!?…]+["'”»)]*|$)/g) || []) {
            z = z.replace(/\s+/g, ' ').trim();
            if (!/[\p{L}\p{N}]/u.test(z)) continue;
            while (z.length > 220) {
                let c = z.lastIndexOf(', ', 218);
                if (c < 80) c = z.lastIndexOf(' ', 219);
                if (c < 40) c = 219;
                out.push(z.slice(0, c + 1).trim());
                z = z.slice(c + 1).trim();
            }
            if (z) out.push(z);
        }
    }
    return out;
}

function wav(kawalki) {
    const n = kawalki.reduce((s, k) => s + k.length, 0) + CISZA * (kawalki.length - 1);
    const pcm = new Int16Array(22 + n);
    const h = new DataView(pcm.buffer), napis = (o, s) => { for (let i = 0; i < 4; i++) h.setUint8(o + i, s.charCodeAt(i)); };
    napis(0, 'RIFF'); h.setUint32(4, 36 + n * 2, true); napis(8, 'WAVE'); napis(12, 'fmt ');
    h.setUint32(16, 16, true); h.setUint16(20, 1, true); h.setUint16(22, 1, true);
    h.setUint32(24, RATE, true); h.setUint32(28, RATE * 2, true); h.setUint16(32, 2, true); h.setUint16(34, 16, true);
    napis(36, 'data'); h.setUint32(40, n * 2, true);
    let o = 22;
    for (const k of kawalki) {
        for (let i = 0; i < k.length; i++) pcm[o + i] = Math.max(-1, Math.min(1, k[i])) * 32767;
        o += k.length + CISZA;
    }
    return new Blob([pcm], { type: 'audio/wav' });
}

async function mow(text, voice) {
    const s = await start, { m } = s, v = await glos(s, voice);
    const zdania = podziel(text);
    if (!zdania.length) throw new Error('Pusty tekst');
    return wav(zdania.map((z) => {
        const p = m.ccall('nt_say', 'number', ['number', 'string', 'number'], [v, z.toLocaleLowerCase('pl'), Math.random() * 2 ** 31]);
        if (!p) throw blad(m);
        return m.HEAPF32.slice(p / 4, p / 4 + m._nt_len());
    }));
}

if (typeof self !== 'undefined') {
    let kolejka = Promise.resolve();
    self.onmessage = ({ data }) => {
        if (data.watki) {
            start = wczytaj(data.watki);
            start.then(() => self.postMessage({ gotowe: true }), (e) => self.postMessage({ blad: String(e && e.message || e) }));
            return;
        }
        kolejka = kolejka.then(() => mow(data.text, data.voice)).then(
            (w) => self.postMessage({ id: data.id, wav: w }),
            (e) => self.postMessage({ id: data.id, blad: String(e && e.message || e) }));
    };
}

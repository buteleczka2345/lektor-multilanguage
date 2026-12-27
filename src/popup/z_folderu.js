// [AGENT-EXP] 2026-12-26: 📂 jeden folder dla wszystkich silników. Pliki modeli znanych z internetu rozpoznajemy po nazwie, rozmiarze i folderze,
// i wkładamy tam, gdzie silnik szuka pobranych. Reszta (własne głosy Piper, Matcha, NeuTTS) idzie dalej do importOneVoice w popup.js.
import { zZip } from '../../kokoro_web/zip.js';
import { GLOSY as KOKORO, pliki as plikiKokoro } from '../../kokoro_web/glosy.js';
import { JEZYKI, GLOSY as G_PHONON, pliki as plikiPhonon, glosUrl } from '../../phonon_web/jezyki.js';
import { NEUTTS_PLIKI } from '../../neutts_web/pliki.js';
import { GLOSY_JEZYKOW, adresPliku } from '../../matcha_web/jezyki.js';

// adres → { bajty (undefined = nieznane), cele: [{ mv, f }] = głos Matchy (IndexedDB); bez celów = Cache Storage }
export const ZNANE = new Map();
const znany = (url, bajty) => { const z = ZNANE.get(url) || { cele: [], pamiec: false }; if (bajty) z.bajty = bajty; ZNANE.set(url, z); return z; };
for (const id of Object.keys(KOKORO)) for (const [u, b] of plikiKokoro('web:' + id)) znany(u, b).pamiec = true;
for (const [u, b] of NEUTTS_PLIKI) znany(u, b).pamiec = true;
for (const j of Object.keys(JEZYKI)) for (const [u, b] of plikiPhonon(j)) znany(u, b).pamiec = true;
for (const g of Object.values(G_PHONON).flat()) znany(glosUrl(g[0])).pamiec = true;
for (const [mv, g] of Object.entries(GLOSY_JEZYKOW)) for (const f of Object.keys(g.pliki)) znany(adresPliku(g, f)).cele.push({ mv, f });

// nazwy, które ma wiele różnych modeli — same z siebie nic nie znaczą
const POSPOLITE = /^(model.*\.(onnx|gguf)|.*tokens.*\.txt|lexicon\.txt|config\.json|tokenizer\.json|vocab\.json|matcha_tts\.onnx|default-voice\.safetensors)$/;
const nazwaPliku = (s) => s.toLowerCase().replace(/ ?\(\d+\)(?=\.[^.]+$)/, '');   // „model (1).onnx” = drugi raz pobrany „model.onnx”
const baza = (u) => u.slice(0, u.lastIndexOf('/') + 1);
const PO_NAZWIE = new Map();
for (const u of ZNANE.keys()) { const n = nazwaPliku(decodeURIComponent(u.slice(u.lastIndexOf('/') + 1))); PO_NAZWIE.set(n, (PO_NAZWIE.get(n) || []).concat(u)); }
const slowaAdresu = (u) => baza(u).toLowerCase().split('/').slice(3).filter((x) => x && x !== 'resolve' && !/^[0-9a-f]{40}$/.test(x)).concat(ZNANE.get(u).cele.map((c) => c.mv.toLowerCase()));

// Supertonic: osobna pamięć i ogólne nazwy (vocoder.onnx ma też Matcha) — rozpoznawany po folderze z vector_estimator.onnx
const ST = ['tts.json', 'unicode_indexer.json', 'duration_predictor.onnx', 'text_encoder.onnx', 'vocoder.onnx', 'vector_estimator.onnx'];

// Własny (przerobiony) głos poznajemy po treści: Kokoro = 510 × 256 liczb (.bin albo .pt), Phonon = mały .safetensors, Supertonic = JSON ze stylem.
async function wlasny(p) {
    const n = p.name.toLowerCase();
    if (/\.bin$/.test(n) && p.size === 522240) return { silnik: 'kokoro', plik: p, dane: p };
    if (/\.pt$/.test(n) && p.size > 522240 && p.size < 600000) {
        try { const d = await zZip(new Uint8Array(await p.arrayBuffer()), '/data/0'); if (d.length === 522240) return { silnik: 'kokoro', plik: p, dane: new Blob([d]) }; } catch (e) { /* inny plik .pt */ }
    }
    if (/\.safetensors$/.test(n) && p.size > 1e5 && p.size < 5e6) {
        try { const v = new DataView(await p.slice(0, 8).arrayBuffer()), dl = v.getUint32(0, true); JSON.parse(await p.slice(8, 8 + dl).text()); return { silnik: 'phonon', plik: p, dane: p }; } catch (e) { /* uszkodzony */ }
    }
    if (/\.json$/.test(n) && p.size < 5e6) {
        try { const j = JSON.parse(await p.text()); if (j.style_ttl && j.style_dp) return { silnik: 'supertonic', plik: p, dane: p }; } catch (e) { /* nie JSON */ }
    }
    return null;
}
// pliki z <input webkitdirectory> → { znane: [{ url, plik }], supertonic: [{ sciezka, plik }], niejasne: [plik], wlasne: [{ silnik, plik, dane, model }], reszta: [[pliki jednego głosu], …] }
export async function rozpoznaj(files) {
    const foldery = new Map();
    for (const p of files) { const k = String(p.webkitRelativePath || '').split('/').slice(0, -1).join('/'); foldery.set(k, (foldery.get(k) || []).concat(p)); }
    const w = { znane: [], supertonic: [], niejasne: [], wlasne: [], reszta: [] };
    const maST = files.some((p) => nazwaPliku(p.name) === 'vector_estimator.onnx');
    for (const [folder, pliki] of foldery) {
        const czesci = folder.toLowerCase().split('/'), tuST = pliki.some((p) => nazwaPliku(p.name) === 'vector_estimator.onnx');
        const kand = new Map(), trafienia = {};   // plik → pasujące adresy;  adres folderu w internecie → ile plików stąd do niego pasuje
        for (const p of pliki) {
            const c = (PO_NAZWIE.get(nazwaPliku(p.name)) || []).filter((u) => !ZNANE.get(u).bajty || ZNANE.get(u).bajty === p.size);
            kand.set(p, c);
            for (const b of new Set(c.map(baza))) trafienia[b] = (trafienia[b] || 0) + 1;
        }
        let zostaly = [];
        for (const p of pliki) {
            const n = nazwaPliku(p.name);
            if (tuST && ST.includes(n)) { w.supertonic.push({ sciezka: 'onnx/' + n, plik: p }); continue; }
            if (maST && /^[mf][1-5]\.json$/.test(n)) { w.supertonic.push({ sciezka: 'voice_styles/' + n[0].toUpperCase() + n.slice(1), plik: p }); continue; }
            const oceny = kand.get(p).map((u) => ({ u, slad: slowaAdresu(u).filter((x) => czesci.includes(x)).length }))
                .map((o) => ({ ...o, ile: o.slad * 100 + trafienia[baza(o.u)] })).sort((a, b) => b.ile - a.ile);
            const o = oceny[0], z = o && ZNANE.get(o.u);
            const pewny = o && (!POSPOLITE.test(n) || o.slad || (z.bajty && (z.bajty > 1e5 || trafienia[baza(o.u)] > 1)));
            if (!pewny) { zostaly.push(p); continue; }
            if (oceny[1] && oceny[1].ile === o.ile) w.niejasne.push(p);   // np. ten sam rozmiar i nazwa w dwóch językach, a folder nic nie mówi
            else w.znane.push({ url: o.u, plik: p });
        }
        const moje = [];
        for (const p of zostaly.slice()) { const x = await wlasny(p); if (x) { moje.push(x); zostaly = zostaly.filter((y) => y !== p); } }
        // Obok głosu Kokoro leży model .onnx bez plików Pipera = własny (douczony) model tego głosu
        const duze = zostaly.filter((p) => /\.onnx$/i.test(p.name) && p.size > 5e7);
        if (duze.length === 1 && moje.some((x) => x.silnik === 'kokoro') && !zostaly.some((p) => /tokens.*\.txt$|\.onnx\.json$|^voices\.json$/i.test(p.name))) {
            for (const x of moje) if (x.silnik === 'kokoro') x.model = duze[0];
            zostaly = zostaly.filter((p) => p !== duze[0]);
        }
        w.wlasne.push(...moje);
        // Kilka Piperów luzem w jednym folderze: model + pliki o tej samej nazwie. Matcha i Vocos mają swoje nazwy — zostają razem.
        const modele = zostaly.filter((p) => /\.onnx$/i.test(p.name));
        if (modele.length < 2 || zostaly.some((p) => /^(encoder|decoder_t4|matcha_pl_t|vocos)/i.test(p.name))) { if (zostaly.length) w.reszta.push(zostaly); continue; }
        const glosy = zostaly.filter((p) => /\.glos$/i.test(p.name));
        if (glosy.length) w.reszta.push(glosy);
        for (const m of modele) {
            const rdzen = m.name.replace(/\.onnx$/i, '').toLowerCase();
            w.reszta.push([m, ...zostaly.filter((p) => p !== m && !modele.includes(p) && (p.name.toLowerCase().startsWith(rdzen + '.') || /^tokens\.txt$/i.test(p.name)))]);
        }
    }
    return w;
}

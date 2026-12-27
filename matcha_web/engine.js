// [AGENT-EXP] 2026-10-24: Matcha-TTS-PL-Edge-v2 w przeglądarce — strona offscreenu. Workery (matcha.worker.js)
// z kolejką tutaj, żeby kwestia czytana TERAZ (pilne) szła przed nagrywaniem do przodu.
// synthesizeWav(text, opts) → Promise<Blob audio/wav>, tak jak matchaSynthesize przez WebSocket.
// [AGENT-EXP] 2026-10-24: PULA 2 workerów (przeniesione z kopii „TEST Matcha warianty”: 1,9× szybciej na procesorze).
// Dokument lektora nie jest cross-origin isolated → ONNX w workerze ma 1 wątek, więc 2 workery = 2 rdzenie naraz:
// kwestia czytana teraz i nagrywanie do przodu liczą się równolegle, a długa kwestia (kilka zdań) jest dzielona na zdania
// (splitSentences z zdania.js, jak w workerze), każde na innym workerze; sklejenie z 0,2 s ciszy i −1 dBFS.
// Karta / procesor: na karcie liczy JEDEN worker (test: dwa naraz na jednej karcie przeszkadzały sobie — 4,7 s na kwestię
// zamiast 0,6 s, i oba schodziły na procesor). Gdy worker przejdzie na procesor (log z cpu: true) → forceCpu: pula rośnie
// do 2 workerów (oba na procesorze), drugi od razu wczytuje model.
import { splitSentences } from './zdania.js';
import { GLOSY_JEZYKOW, adresPliku } from './jezyki.js';   // [AGENT-EXP] 2026-12-26

const WORKER_TIMEOUT_MS = 180000;   // pierwsza synteza wczytuje model (~30–90 MB) i espeak
const POOL_SIZE = 2;   // na procesorze; na karcie 1 (poolSize())
const GAP_S = 0.2;
let pool = [];                      // { nr, worker, running: { id, job, timer } | null }
let slotNr = 0;
let seq = 0;
let forceCpu = false;
export let naKarcie = false;   // [AGENT-EXP] 2026-12-27: ostatnia kwestia miała wokoder na karcie (PHONON_STAN)
// [AGENT-EXP] 2026-10-24: dwa warianty (matcha.worker.js): 'kombi' — na karcie tylko wokoder, więc 2 workery naraz nie
// przeszkadzają sobie (test: 2 workery, RTF 0,23); 'cpu_fp32' — wszystko na procesorze. Pula zawsze 2 workery.
let tryb = 'kombi';
let wokoder = 'vocos';   // [AGENT-EXP] 2026-12-09: 'vocos' (gdy wgrany) | 'hifigan' — Ustawienia
let poolMax = POOL_SIZE;   // [AGENT-EXP] 2026-12-18: wybór w Ustawieniach (matchaWorkery 1–4)
const poolSize = () => poolMax;
export function setPoolSize(n) {   // [AGENT-EXP] 2026-12-18
    n = Math.max(1, Math.min(4, Math.round(Number(n)) || POOL_SIZE));
    if (n === poolMax) return;
    poolMax = n;
    for (const s of pool.slice()) if (pool.length > poolMax && !s.running) killSlot(s);   // nadmiar wolnych od razu, zajęte po skończeniu kwestii
    log('matcha-web', 'workery: ' + n);
    pump();
}
function setTryb(t, w) {   // zmiana wariantu → nowe workery (worker wczytuje ort i pliki pod swój wariant)
    t = t === 'cpu_fp32' ? 'cpu_fp32' : 'kombi';
    w = w === 'hifigan' ? 'hifigan' : 'vocos';
    if (t === tryb && w === wokoder) return;
    tryb = t;
    wokoder = w;
    reset('zmiana wariantu');
}
let lastWarm = null;   // opcje ostatniego warmUp — do wczytania drugiego workera po przejściu na procesor
const queue = { urgent: [], normal: [] };
let log = () => {};

// [AGENT-EXP] 2026-11-02: modeli nie ma w paczce. Zanim workery zaczną liczyć, głos musi mieć w pamięci rozszerzenia
// (IndexedDB 'lektorVoices'/'files', klucze 'matcha/<głos>/<plik>' jak popup „Języki świata”) komplet INT8 albo F32;
// gdy nie ma żadnego, brakujące pliki INT8 (~27 MB) pobieramy RAZ z HuggingFace i stawiamy znacznik '_ok' (popup: 🗑).
const REPO = 'https://huggingface.co/machinekind/Matcha-TTS-PL-Edge-v2/resolve/main/';
const INT8_FILES = ['voices.json', 'encoder_sdp_int8.onnx', 'decoder_t4_int8.onnx', 'vocoder.onnx'];
const F32_FILES = ['voices.json', 'vocoder.onnx', 'encoder_sdp.onnx', 'decoder_t4.onnx'];
// [AGENT-EXP] 2026-11-25: głosy ze zwykłym koderem (bez stochastycznego rytmu) — wczytane z folderu albo _3 z repo
// Matcha-TTS-PL-Edge (v1). Komplet = ten sam układ, tylko encoder_int8.onnx / encoder.onnx.
const DET_INT8_FILES = ['voices.json', 'encoder_int8.onnx', 'decoder_t4_int8.onnx', 'vocoder.onnx'];
const DET_F32_FILES = ['voices.json', 'vocoder.onnx', 'encoder.onnx', 'decoder_t4.onnx'];
const REPO_V1 = 'https://huggingface.co/machinekind/Matcha-TTS-PL-Edge/resolve/main/';
const V1_VOICES = ['male_voxcpm_4', 'male_voxcpm_3']; // [AGENT-EXP] 2026-11-29: female_voxcpm_3 przemianowany w repo na male_voxcpm_4
// [AGENT-EXP] 2026-11-25: głosy z jednego pliku (repo Matcha-TTS-PL, folder onnx/) — koder, dekoder i wokoder w jednym grafie
const FULL_FILES = ['voices.json', 'matcha_pl_t4.onnx'];
const FULL_VOICES = {
    male_voxcpm_1: 'https://huggingface.co/machinekind/Matcha-TTS-PL/resolve/main/onnx/',
    female_voxcpm_1: 'https://huggingface.co/machinekind/Matcha-TTS-PL/resolve/main/onnx/female_voxcpm_1/',
    male_voxcpm_3_pelny: 'https://huggingface.co/machinekind/Matcha-TTS-PL/resolve/main/onnx/male_voxcpm_3/',     // [AGENT-EXP] 2026-11-25: ~88 MB
    male_voxcpm_4_pelny: 'https://huggingface.co/machinekind/Matcha-TTS-PL/resolve/main/onnx/male_voxcpm_4/', // [AGENT-EXP] 2026-11-29: female_voxcpm_3 przemianowany w repo na male_voxcpm_4
};
// [AGENT-EXP] 2026-12-13: głosy z repo użytkownika (buteleczka23/glosy-lektorow) — tylko F32, zwykły koder
const OWN_F32_VOICES = { michalmatcha2: 'https://huggingface.co/buteleczka23/glosy-lektorow/resolve/main/michalmatcha2/' }; // [AGENT-EXP] 2026-12-16: + michalmatcha2; 2026-12-18: bez michalmatcha (usunięty z HF)
const ready = new Map();   // głos → true (komplet jest) | Promise (sprawdzanie / pobieranie w toku)
function idb(mode, fn) {   // fn(store) → wynik po zakończeniu transakcji
    return new Promise((resolve, reject) => {
        const req = indexedDB.open('lektorVoices', 1);
        req.onupgradeneeded = () => { if (!req.result.objectStoreNames.contains('files')) req.result.createObjectStore('files'); };
        req.onerror = () => reject(req.error || new Error('IndexedDB niedostępna'));
        req.onsuccess = () => {
            const db = req.result;
            try {
                const tx = db.transaction('files', mode);
                const out = fn(tx.objectStore('files'));
                tx.oncomplete = () => { db.close(); resolve(out); };
                tx.onerror = tx.onabort = () => { db.close(); reject(tx.error || new Error('IndexedDB: zapis nieudany')); };
            } catch (e) { db.close(); reject(e); }
        };
    });
}
async function ensureModel(voice) {
    const key = (f) => 'matcha/' + voice + '/' + f;
    const keys = (await idb('readonly', (st) => st.getAllKeys(IDBKeyRange.bound(key(''), key('￿'))))).result.map(String);
    const has = (f) => keys.includes(key(f));
    if ([INT8_FILES, F32_FILES, DET_INT8_FILES, DET_F32_FILES, FULL_FILES, ['voices.json', 'matcha_pl_t2.onnx']].some((l) => l.every(has))) return;
    const g = GLOSY_JEZYKOW[voice];   // [AGENT-EXP] 2026-12-26: inny język — jeden plik ONNX + symbole; HiFi-GAN-a w nim nie ma, więc bez Vocosa ani rusz
    if (g && g.vocos) await pobierzVocos();
    if (g && g.tekst === 'japonski') {
        const [{ pobierzWszystkie }, { SLOWNIK_JA }] = await Promise.all([import('../src/offscreen/pobierz_model.js'), import('../kokoro_web/glosy.js')]);
        await pobierzWszystkie(SLOWNIK_JA);
    }
    if (g && Object.keys(g.pliki).every(has)) return;
    const v1 = V1_VOICES.includes(voice);   // [AGENT-EXP] 2026-11-25: _3 tylko w starym repo, ze zwykłym koderem
    const own = OWN_F32_VOICES[voice];      // [AGENT-EXP] 2026-12-13: własny głos F32
    const full = FULL_VOICES[voice] || own; // [AGENT-EXP] 2026-11-25: _1 — jeden plik ~140 MB
    const missing = (g ? Object.keys(g.pliki) : own ? DET_F32_FILES : full ? FULL_FILES : v1 ? DET_INT8_FILES : INT8_FILES).filter((f) => !has(f));
    for (let i = 0; i < missing.length; i++) {
        const f = missing[i];
        log('matcha-web-pobieranie', voice + '/' + f + ' (' + (i + 1) + '/' + missing.length + ') z HuggingFace…');
        const r = await fetch(g ? adresPliku(g, f) : full ? full + f : (v1 ? REPO_V1 : REPO) + voice + '/' + f);
        if (!r.ok) throw new Error(f + ': HTTP ' + r.status);
        const data = new Uint8Array(await r.arrayBuffer());
        if (/\.onnx$/.test(f) && !(data.length > 1024 * 1024 && data[0] === 0x08)) throw new Error(f + ' nie wygląda na model ONNX');
        await idb('readwrite', (st) => st.put(data.length > 1e8 ? new Blob([data]) : data, key(f)));   // [AGENT-EXP] 2026-12-26: tablica może mieć w IndexedDB najwyżej 127 MB, Blob — dowolnie
    }
    await idb('readwrite', (st) => st.put(Date.now(), key(own ? '_ok32' : '_ok')));   // [AGENT-EXP] 2026-12-13: popup widzi F32
    log('matcha-web-pobieranie', 'głos ' + voice + ' pobrany — następnym razem z pamięci, także bez internetu');
}
// [AGENT-EXP] 2026-12-26: wspólny wokoder Vocos (54 MB) nie siedzi już w paczce — pobierany raz z wydania sherpa-onnx (k2-fsa) pod ten sam klucz,
// pod którym zapisuje go popup. Bez niego (np. brak internetu) worker używa HiFi-GAN z głosu, a pobranie próbuje się znowu po restarcie lektora.
// shortcut: pobiera się też dla głosów, które mają własny wokoder (24 kHz, „pełne”); warunek po voices.json, gdyby to przeszkadzało.
const VOCOS_URL = 'https://github.com/k2-fsa/sherpa-onnx/releases/download/vocoder-models/vocos-22khz-univ.onnx', VOCOS_BAJTY = 53884024;
let vocosStan = null;   // null | 'trwa' | 'koniec'
let vocosP = null;      // trwające pobieranie — wspólne dla polskich głosów i innych języków
function pobierzVocos() {
    return vocosP || (vocosP = (async () => {
        if ((await idb('readonly', (st) => st.getKey('matcha/vocos.onnx'))).result !== undefined) return;
        log('matcha-web-pobieranie', 'Vocos (54 MB)…');
        const r = await fetch(VOCOS_URL);
        if (!r.ok) throw new Error('HTTP ' + r.status);
        const b = await r.blob();
        if (b.size !== VOCOS_BAJTY) throw new Error('niepełny plik');
        await idb('readwrite', (st) => st.put(b, 'matcha/vocos.onnx'));
        log('matcha-web-pobieranie', 'Vocos pobrany — następnym razem z pamięci');
    })().finally(() => { vocosP = null; }));
}
function vocosReady() {
    if (wokoder !== 'vocos' || vocosStan === 'koniec') return true;
    if (!vocosStan) {
        vocosStan = 'trwa';
        pobierzVocos().catch((e) => log('matcha-web-pobieranie-fail', 'Vocos: ' + ((e && e.message) || e) + ' — na razie HiFi-GAN'))
            .then(() => { vocosStan = 'koniec'; pump(); });
    }
    return false;
}
// true = można liczyć; false = sprawdzanie / pobieranie w toku (potem pump() sam ruszy kolejkę)
function modelReady(voice) {
    const r = ready.get(voice);
    if (r === true) return true;
    if (!r) ready.set(voice, ensureModel(voice).then(() => { ready.set(voice, true); pump(); }, (err) => {
        ready.delete(voice);   // następna kwestia spróbuje jeszcze raz
        const m = 'nie ma głosu ' + voice + ' i nie udało się go pobrać (' + ((err && err.message) || err) + ') — sprawdź internet albo pobierz go w popupie („Języki świata”)';
        log('matcha-web-pobieranie-fail', m);
        cancelQueued(m);
    }));
    return false;
}

export function setLogger(fn) { if (typeof fn === 'function') log = fn; }

function makeSlot() {
    const slot = { nr: ++slotNr, worker: new Worker(new URL('./matcha.worker.js', import.meta.url), { type: 'module' }), running: null, cpuOrt: forceCpu };   // cpuOrt: od startu na procesorze (lżejszy ort.wasm)
    slot.worker.onmessage = (e) => {
        const d = e.data || {};
        if (d.type === 'log') {   // karta / procesor
            log('matcha-web', 'worker ' + slot.nr + ': ' + d.text);
            if (d.cpu) goCpu();
            return;
        }
        if (d.type === 'result' && d.info) naKarcie = d.info.karta;
        if (d.type === 'result' && d.info) slot.cpuOrt = !d.info.ortAll;   // lżejszy ort.wasm — nie trzeba wymieniać
        if (d.type === 'result' && d.info && d.info.gdzie === 'procesor') goCpu();   // też gdy karty nie było od początku (bez logu)
        if (!slot.running || d.id !== slot.running.id) return;
        const { job, timer } = slot.running;
        clearTimeout(timer);
        slot.running = null;
        if (d.type === 'result') job.resolve({ samples: d.samples, sampleRate: d.sampleRate, info: d.info, nr: slot.nr });
        else job.reject(new Error('Matcha w przeglądarce: ' + (d.message || 'błąd syntezy')));
        if (pool.length > poolSize()) killSlot(slot);   // [AGENT-EXP] 2026-12-18: zmniejszona liczba workerów
        pump();
    };
    slot.worker.onerror = (e) => {
        const err = new Error('Matcha w przeglądarce: worker padł (' + ((e && e.message) || 'nieznany błąd') + ')');
        log('matcha-web-worker-fail', err.message);
        killSlot(slot, err);
        pump();
    };
    pool.push(slot);
    return slot;
}

// Worker liczy na procesorze → pula 2 workerów; drugi od razu wczytuje model.
function goCpu() {
    if (forceCpu) return;
    forceCpu = true;
    enqueue({ voice: (lastWarm && lastWarm.voice) || 'male_voxcpm_4', steps: 4, text: 'Dzień dobry.', nowy: true }, false).catch(() => {});
}

function killSlot(slot, err) {
    try { slot.worker.terminate(); } catch (e) {}
    pool = pool.filter((s) => s !== slot);
    if (!pool.length) warmKey = '';
    if (slot.running) { clearTimeout(slot.running.timer); slot.running.job.reject(err || new Error('Matcha w przeglądarce: worker zamknięty')); slot.running = null; }
}

function pump() {
    for (;;) {
        const list = queue.urgent.length ? queue.urgent : queue.normal;
        if (!list.length) return;
        if (!modelReady(list[0].msg.voice) || (!GLOSY_JEZYKOW[list[0].msg.voice] && !vocosReady())) return;   // [AGENT-EXP] 2026-11-02: głos się pobiera — kolejka czeka
        // po przejściu na procesor: wolne workery zaczęte z kartą (ort.all — wolniejszy na procesorze) wymieniamy na nowe
        if (forceCpu) for (const s of pool.slice()) if (!s.running && !s.cpuOrt) killSlot(s);
        let slot = list[0].msg.nowy && pool.length < poolSize() ? null : pool.find((s) => !s.running);   // nowy: wczytanie modelu w NOWYM workerze
        if (!slot) {
            if (pool.length >= poolSize()) return;   // wszystkie zajęte — czekamy
            slot = makeSlot();
        }
        const job = list.shift();
        const id = ++seq;
        const timer = setTimeout(() => {
            killSlot(slot, new Error('Matcha w przeglądarce nie odpowiedział w ' + Math.round(WORKER_TIMEOUT_MS / 1000) + ' s.'));
            pump();
        }, WORKER_TIMEOUT_MS);
        slot.running = { id, job, timer };
        slot.worker.postMessage({ type: 'synth', id, forceCpu, tryb, wokoder, ...job.msg });
    }
}

function enqueue(msg, pilne, ticket) {
    return new Promise((resolve, reject) => {
        (pilne ? queue.urgent : queue.normal).push({ msg, resolve, reject, ticket: ticket || null });
        pump();
    });
}

// [FIX 2026-11-02] Awans: kwestia nagrywana do przodu właśnie ma być czytana — jej czekające części (ticket z opts.ticket)
// przechodzą z kolejki zwykłej do pilnej (w tej samej kolejności). Części już liczone kończą się normalnie.
export function promote(ticket) {
    if (!ticket) return 0;
    let n = 0;
    for (let i = 0; i < queue.normal.length;) {
        if (queue.normal[i].ticket === ticket) { queue.urgent.push(queue.normal.splice(i, 1)[0]); n++; }
        else i++;
    }
    if (n) pump();
    return n;
}

// opts: { voice: 'male_voxcpm_2' | 'female_voxcpm_2', steps: 2|4, temperature, lengthScale, style, pilne }
export function synthesizeWav(text, opts = {}) {
    setTryb(opts.tryb, opts.wokoder);   // [AGENT-EXP] 2026-10-24
    const base = { voice: opts.voice || 'male_voxcpm_4', steps: opts.steps === 2 ? 2 : 4,
        temperature: opts.temperature, lengthScale: opts.lengthScale, style: opts.style, mowca: opts.mowca };
    const t0 = performance.now();
    const parts = poolSize() > 1 ? splitSentences(String(text || '')) : [String(text || '')];   // na karcie 1 worker — bez dzielenia
    const jobs = parts.length > 1
        ? parts.map((p) => enqueue({ ...base, text: p, split: false, bezNormy: true }, opts.pilne, opts.ticket))
        : [enqueue({ ...base, text: String(text || '') }, opts.pilne, opts.ticket)];
    return Promise.all(jobs).then((res) => {
        const sr = res[0].sampleRate;
        let out = res[0].samples;
        if (res.length > 1) {
            const gap = Math.round(GAP_S * sr);
            const n = res.reduce((a, r) => a + r.samples.length, 0) + gap * (res.length - 1);
            out = new Float32Array(n);
            let o = 0, peak = 0;
            res.forEach((r, i) => { out.set(r.samples, o); o += r.samples.length + (i < res.length - 1 ? gap : 0); });
            for (let i = 0; i < n; i++) peak = Math.max(peak, Math.abs(out[i]));
            if (peak > 0) { const g = Math.pow(10, -1 / 20) / peak; for (let i = 0; i < n; i++) out[i] *= g; }   // −1 dBFS jak worker
        }
        const gdzie = [...new Set(res.map((r) => r.info && r.info.gdzie).filter(Boolean))].join(' + ');
        log('matcha-web-czas', Math.round(performance.now() - t0) + ' ms → ' + (out.length / sr).toFixed(2) + ' s mowy · ' + gdzie
            + ' · części: ' + res.length + ' · workery: ' + [...new Set(res.map((r) => r.nr))].join('+'));
        return wavBlob(out, sr);
    });
}

// Zmiana głosu / silnika / pauza: porzuca czekające zadania (bieżące kończą się same).
// which: 'urgent' (czytane teraz — jak zamknięcie matchaSockets), 'normal' (do przodu — matchaPreloadSockets), 'all'.
export function cancelQueued(reason = 'anulowano', which = 'all') {
    const lists = which === 'urgent' ? [queue.urgent] : which === 'normal' ? [queue.normal] : [queue.urgent, queue.normal];
    for (const list of lists) {
        while (list.length) list.shift().reject(new Error('Matcha w przeglądarce: ' + reason));
    }
}

// Bezczynność lektora: zwalnia workery (pamięć modelu); następna synteza wczyta je od nowa (i znów spróbuje karty).
export function reset(reason = 'zresetowany') {
    cancelQueued(reason);
    for (const s of pool.slice()) killSlot(s, new Error('Matcha w przeglądarce: ' + reason));
    forceCpu = false;
    for (const [v, r] of ready) if (r === true) ready.delete(v);   // [AGENT-EXP] 2026-11-02: głos mógł zostać skasowany w popupie
}

// [AGENT-EXP] 2026-10-24: wczytanie modelu zawczasu (start lektora) — we wszystkich workerach puli naraz, żeby pierwsza
// długa kwestia (dzielona na zdania) nie czekała 5–10 s na wczytanie drugiego.
let warmKey = '';
export function warmUp(opts = {}) {
    setTryb(opts.tryb, opts.wokoder);   // [AGENT-EXP] 2026-10-24
    const key = (opts.voice || 'male_voxcpm_4') + '|' + tryb;
    if (warmKey === key) return;
    warmKey = key;
    lastWarm = opts;
    for (let i = 0; i < poolSize(); i++) synthesizeWav('Dzień dobry.', opts).catch(() => { warmKey = ''; });
}

export function isBusy() { return pool.some((s) => s.running) || queue.urgent.length > 0 || queue.normal.length > 0; }

function wavBlob(samples, sampleRate) {
    const input = samples instanceof Float32Array ? samples : new Float32Array(samples);
    const n = input.length;
    const buf = new ArrayBuffer(44 + n * 2);
    const v = new DataView(buf);
    const str = (o, s) => { for (let i = 0; i < s.length; i++) v.setUint8(o + i, s.charCodeAt(i)); };
    str(0, 'RIFF'); v.setUint32(4, 36 + n * 2, true); str(8, 'WAVE');
    str(12, 'fmt '); v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true);
    v.setUint32(24, sampleRate, true); v.setUint32(28, sampleRate * 2, true); v.setUint16(32, 2, true); v.setUint16(34, 16, true);
    str(36, 'data'); v.setUint32(40, n * 2, true);
    for (let i = 0, o = 44; i < n; i++, o += 2) {
        const s = Math.max(-1, Math.min(1, input[i]));
        v.setInt16(o, s < 0 ? s * 32768 : s * 32767, true);
    }
    return new Blob([buf], { type: 'audio/wav' });
}

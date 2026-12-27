// [AGENT-EXP] 2026-10-24: Matcha-TTS-PL-Edge-v2 w przeglądarce — worker (ONNX Runtime Web, WASM/CPU).
// Synteza 1:1 jak w Space machinekind/matcha-tts-pl-v2 (silnik „edge”) i tts.py z Matcha-TTS-PL-Edge-v2:
// tekst → (angielskie słowa w {…}) → IPA espeak-ng → id symboli → enkoder (stochastyczny rytm, z_dur) →
// dekoder (2/4 kroki ODE) → wokoder HiFi-GAN V2. Całe zdania naraz (bez strumieniowania), 0,2 s ciszy między zdaniami.
//
// Wiadomości do workera:  { type: 'synth', id, voice, steps, text, temperature, lengthScale, style }
// Odpowiedzi:             { type: 'result', id, samples (Float32Array, przekazany), sampleRate } | { type: 'error', id, message }

// [AGENT-EXP] 2026-10-24: ONNX Runtime ładowany przy pierwszej syntezie: ort.all (WebGPU + WASM), gdy próbujemy karty,
// albo lżejszy ort.wasm, gdy liczymy od razu na procesorze (test: ort.all na procesorze ~1,4× wolniej). Worker, który
// zaczął z kartą i zszedł na procesor, zostaje na ort.all — engine.js wymienia go na nowy, gdy jest wolny.
let InferenceSession, Tensor, env, ortAll = false;
async function loadOrt(procesor) {   // [AGENT-EXP] 2026-12-26: procesor = głos innego języka, bez karty
    if (InferenceSession) return;
    const cpu = procesor || gpuBroken || tryb === 'cpu_fp32';   // [AGENT-EXP] 2026-10-24: wariant „wszystko na procesorze” — lżejszy ort.wasm
    const m = await import(cpu ? '../supertonic/lib/ort.wasm.min.mjs' : '../supertonic/lib/ort.all.min.mjs');
    ({ InferenceSession, Tensor, env } = m);
    ortAll = !cpu;
    env.wasm.wasmPaths = new URL('../supertonic/lib/', import.meta.url).href;
    env.wasm.numThreads = Math.max(1, Math.min(4, (self.navigator && navigator.hardwareConcurrency) || 1));
    env.logLevel = 'error';
}
import { splitSentences } from './zdania.js';   // [AGENT-EXP] 2026-10-24: wspólny z engine.js (dzielenie między workery)
import { textToIpa, ipaToIds, initPhonemizer, ipaJezyka } from './cleaner.js';
import { GLOSY_JEZYKOW, SYMBOLE, SYMBOLE_VI, czytajSymbole, czytajSlownik, naNumery } from './jezyki.js';   // [AGENT-EXP] 2026-12-26
import { initEnglish, markEnglish } from './english.js';
import { vocosIstft } from './vocos_istft.js';   // [AGENT-EXP] 2026-12-08: test Vocos

const HOP = 256, GAP_S = 0.2;
// [AGENT-EXP] 2026-12-19: częstotliwość i liczba pasm z voices.json bieżącego głosu (audio.sample_rate / n_mels); stare głosy 22 kHz, 80 pasm
let SR = 22050, NM = 80;

let S = null, SKey = '';   // sesje bieżącego głosu: { vj, enc, dec, voc, gdzie, karta }
// [AGENT-EXP] 2026-10-24: DWA warianty (test _test_matcha_cpu_gpu w kopii „TEST Matcha warianty”: cała karta fp32 była
// 2–3× wolniejsza od procesora, koder i dekoder na karcie szkodziły; pomagał tylko wokoder na karcie, ~25% szybciej):
//   'kombi'    — koder sdp int8 i dekoder 4 kroki int8 na procesorze, wokoder fp32 na karcie (domyślny);
//               zapas: te same pliki, wokoder też na procesorze, gdy karty nie ma albo jest wolna (WebGPU nie liczy int8);
//   'cpu_fp32' — wszystko fp32 na procesorze (koder sdp, dekoder 4 kroki, wokoder), naturalny rytm.
let gpuBroken = !(self.navigator && navigator.gpu);
let wokoder = 'vocos';   // [AGENT-EXP] 2026-12-09: 'vocos' | 'hifigan' — z wiadomości; zmiana = nowe workery (engine.js)
let tryb = 'kombi';   // z wiadomości (msg.tryb); zmianę wariantu obsługuje engine.js (nowe workery)
const CPU_FILES = ['encoder_sdp_int8.onnx', 'decoder_t4_int8.onnx', 'vocoder.onnx'];
const FP32_FILES = ['encoder_sdp.onnx', 'decoder_t4.onnx', 'vocoder.onnx'];
// [AGENT-EXP] 2026-11-25: głosy bez stochastycznego rytmu (np. male_voxcpm_4 / male_voxcpm_3 z Matcha-TTS-PL-Edge) mają
// zwykły koder: encoder_int8.onnx / encoder.onnx. Najpierw sdp (jak dotąd — głosy _2 bez zmian), potem zwykły.
const FULL_FILES = ['matcha_pl_t4.onnx', 'matcha_pl_t2.onnx'];   // [AGENT-EXP] 2026-11-25: model z jednego pliku
const ENC_ALT = { 'encoder_sdp_int8.onnx': 'encoder_int8.onnx', 'encoder_sdp.onnx': 'encoder.onnx' };
// [AGENT-EXP] 2026-10-24: karta wolniejsza niż procesor → procesor. Chrome hamuje WebGPU w ukrytych stronach (a dokument
// lektora jest zawsze ukryty): w teście każde zdanie trwało wtedy stałe ~2,8 s, procesor liczy ~0,35 s na 1 s mowy.
// „Wolno” = dłużej niż procesor: 0,4 s na sekundę mowy + 0,1 s. Sprawdzane próbą po wczytaniu i potem przy każdej kwestii
// (2 wolne z rzędu → procesor do końca życia workera; engine.js tworzy nowy po bezczynności lektora).
const PROBE_TEXT = 'Dzień dobry, jak się masz?';
let slowRuns = 0, lastSynthMs = 0;
const gpuSlow = (ms, samples) => ms > (0.4 * samples / SR) * 1000 + 100;

async function releaseVoice() {
    if (!S) return;
    for (const k of ['enc', 'dec', 'voc', 'full']) try { if (S[k]) await S[k].release(); } catch (e) {}
    S = null; SKey = '';
}

// [AGENT-EXP] 2026-10-24: plik modelu z pamięci rozszerzenia (IndexedDB 'lektorVoices'/'files', klucz 'matcha/<głos>/<plik>';
// popup pobiera go z HuggingFace w „Języki świata”). 2026-11-02: modeli nie ma już w paczce — brakujący głos pobiera engine.js.
function idbGet(key) {
    return new Promise((resolve) => {
        let req;
        try { req = indexedDB.open('lektorVoices', 1); } catch (e) { resolve(null); return; }
        req.onupgradeneeded = () => { if (!req.result.objectStoreNames.contains('files')) req.result.createObjectStore('files'); };
        req.onerror = () => resolve(null);
        req.onsuccess = () => {
            const db = req.result;
            try {
                const get = db.transaction('files', 'readonly').objectStore('files').get(key);
                get.onsuccess = () => { resolve(get.result || null); db.close(); };
                get.onerror = () => { resolve(null); db.close(); };
            } catch (e) { resolve(null); db.close(); }
        };
    });
}
async function modelBytes(voice, f) {
    let v = await idbGet('matcha/' + voice + '/' + f);
    if (!v && ENC_ALT[f]) v = await idbGet('matcha/' + voice + '/' + ENC_ALT[f]);   // [AGENT-EXP] 2026-11-25: zwykły koder
    if (!v) throw new Error('brak modelu ' + voice + '/' + f + ' — pobierz głos Matcha w popupie („Języki świata”)');
    return v instanceof Blob ? new Uint8Array(await v.arrayBuffer()) : new Uint8Array(v.buffer ? v.buffer.slice(0) : v);
}

// [AGENT-EXP] 2026-12-08: Vocos — wgrany w popupie („Wskaż pliki własnego głosu”, klucz matcha/vocos.onnx) zastępuje
// HiFi-GAN głosu; brak pliku albo błąd wczytania = HiFi-GAN jak dotąd. 2026-12-09: wybór w Ustawieniach (matchaWokoder).
let wokKarta = false;   // [AGENT-EXP] 2026-12-27: wokoder naprawdę na karcie (Vocos zawsze liczy procesor, także w „kombi”) — karta „Status” w popupie
async function vocoderSession(bytes, opt) {
    wokKarta = false;
    if (NM !== 80) {   // [AGENT-EXP] 2026-12-19: głos 24 kHz (100 pasm) ma własny Vocos w vocoder.onnx — wspólny Vocos 22 kHz ani HiFi-GAN nie pasują
        const s = await InferenceSession.create(await bytes(CPU_FILES[2]), { executionProviders: ['wasm'], graphOptimizationLevel: 'all', logSeverityLevel: 3 });
        self.postMessage({ type: 'log', text: 'wokoder: Vocos głosu ' + SR + ' Hz (procesor)' });
        return s;
    }
    const v = wokoder === 'hifigan' ? null : await idbGet('matcha/vocos.onnx');   // [AGENT-EXP] 2026-12-26: pobiera go engine.js (vocosReady)
    if (v) {
        try {
            const b = v instanceof Blob ? new Uint8Array(await v.arrayBuffer()) : new Uint8Array(v.buffer ? v.buffer.slice(0) : v);
            // zawsze procesor (wasm), także w trybie „kombi”: na karcie nie był sprawdzany
            const s = await InferenceSession.create(b, { executionProviders: ['wasm'], graphOptimizationLevel: 'all', logSeverityLevel: 3 });
            self.postMessage({ type: 'log', text: 'wokoder: Vocos (procesor)' });
            return s;
        } catch (e) { self.postMessage({ type: 'log', text: 'Vocos nie wczytał się (' + String(e && e.message || e).slice(0, 120) + ') — HiFi-GAN' }); }
    }
    const s = await InferenceSession.create(await bytes(CPU_FILES[2]), opt);
    wokKarta = opt.executionProviders[0].name === 'webgpu';
    return s;
}

async function loadVoice(voice) {
    const key = voice + '|' + tryb + '|' + (gpuBroken || tryb !== 'kombi' ? 'cpu' : 'gpu');   // [AGENT-EXP] 2026-10-24: cpu_fp32 = zawsze 'cpu' (inaczej wczytywał modele przy każdej kwestii)
    if (S && SKey === key) return S;
    if (S && SKey === voice + '|full') return S;   // [AGENT-EXP] 2026-11-25: model z jednego pliku — wariant bez znaczenia
    await releaseVoice();
    const bytes = (f) => modelBytes(voice, f);   // [AGENT-EXP] 2026-10-24: pamięć rozszerzenia (pobrany z internetu)
    const vj = JSON.parse(new TextDecoder().decode(await bytes('voices.json')));
    SR = Number(vj.audio && vj.audio.sample_rate) || 22050; NM = Number(vj.audio && vj.audio.n_mels) || 80;   // [AGENT-EXP] 2026-12-19
    // [AGENT-EXP] 2026-11-25: model z jednego pliku (Matcha-TTS-PL: matcha_pl_t4.onnx = koder + dekoder + wokoder w jednym
    // grafie, np. male_voxcpm_1 / female_voxcpm_1) — jedna sesja na procesorze, bez podziału na kartę.
    let fullB = null;
    for (const f of FULL_FILES) { try { fullB = await bytes(f); break; } catch (e) {} }
    if (fullB) {
        const optF = { executionProviders: ['wasm'], graphOptimizationLevel: 'all', logSeverityLevel: 3 };
        S = { vj, gdzie: 'procesor (jeden plik)', karta: false, full: await InferenceSession.create(fullB, optF) };
        fullB = null;
        SKey = voice + '|full';
        return S;
    }
    if (!gpuBroken && tryb === 'kombi') {
        try {
            const opt = { executionProviders: [{ name: 'webgpu', preferredLayout: 'NCHW' }], graphOptimizationLevel: 'all', logSeverityLevel: 3 };
            const optCpu = { executionProviders: ['wasm'], graphOptimizationLevel: 'all', logSeverityLevel: 3 };
            const [e, d, v] = CPU_FILES;   // [AGENT-EXP] 2026-10-24: kombinacja — tylko wokoder na karcie
            S = { vj, gdzie: 'koder i dekoder: procesor, wokoder: karta', karta: true, enc: await InferenceSession.create(await bytes(e), optCpu),
                dec: await InferenceSession.create(await bytes(d), optCpu), voc: await vocoderSession(bytes, opt) };
            // próba: pierwsze liczenie kompiluje shadery, mierzone jest drugie
            const spk = speakerEmb(vj, null);
            await sentence(S, PROBE_TEXT, spk, 0.6, 0.92);
            const t0 = performance.now();
            const probe = await sentence(S, PROBE_TEXT, spk, 0.6, 0.92);
            const ms = Math.round(performance.now() - t0);
            if (!gpuSlow(ms, probe.length)) {
                slowRuns = 0;
                SKey = key;
                self.postMessage({ type: 'log', text: 'kombinacja (wokoder na karcie): próba ' + ms + ' ms na ' + (probe.length / SR).toFixed(2) + ' s mowy — liczę z kartą' });
                return S;
            }
            gpuBroken = true;
            await releaseVoice();
            self.postMessage({ type: 'log', cpu: true, text: 'karta graficzna wolniejsza niż procesor (próba ' + ms + ' ms na ' + (probe.length / SR).toFixed(2) + ' s mowy) — liczę na procesorze' });
        } catch (err) {
            gpuBroken = true;
            await releaseVoice();
            self.postMessage({ type: 'log', cpu: true, text: 'karta graficzna niedostępna, liczę na procesorze: ' + String(err && err.message || err).slice(0, 120) });
        }
    }
    const opt = { executionProviders: ['wasm'], graphOptimizationLevel: 'all', logSeverityLevel: 3 };
    // [AGENT-EXP] 2026-10-24: najpierw wybrany wariant, a gdy jego plików nie ma (Języki świata: INT8 i F32 osobno), drugi
    // (INT8 / F32), zamiast przerywać lektora; błąd dopiero, gdy nie ma żadnego.
    const pref = tryb === 'cpu_fp32';
    let fp32 = pref, encB = null, decB = null, err0 = null;
    for (const f32 of [pref, !pref]) {
        try {
            const [e, d] = f32 ? FP32_FILES : CPU_FILES;
            encB = await bytes(e);
            decB = await bytes(d);
            fp32 = f32;
            err0 = null;
            break;
        } catch (err) { if (!err0) err0 = err; }
    }
    if (err0) throw err0;
    if (fp32 !== pref) self.postMessage({ type: 'log', text: 'brak plików ' + (pref ? 'F32' : 'INT8') + ' Matchy — liczę ' + (fp32 ? 'F32' : 'INT8') + '; pobierz je w popupie („Języki świata”)' });
    S = { vj, gdzie: fp32 ? 'procesor (fp32)' : 'procesor', karta: false, enc: await InferenceSession.create(encB, opt),
        dec: await InferenceSession.create(decB, opt), voc: await vocoderSession(bytes, opt) };
    SKey = voice + '|' + tryb + '|cpu';
    return S;
}

function gauss(n) {
    const a = new Float32Array(n);
    for (let i = 0; i < n; i += 2) {
        const u = 1 - Math.random(), v = Math.random(), r = Math.sqrt(-2 * Math.log(u));
        a[i] = r * Math.cos(2 * Math.PI * v);
        if (i + 1 < n) a[i + 1] = r * Math.sin(2 * Math.PI * v);
    }
    return a;
}
// [NM,T] klatki a..b → [NM,L] (dopełnione zerami); [AGENT-EXP] 2026-12-19: NM pasm zamiast stałych 80
function sliceT(src, T, a, b, L) {
    const out = new Float32Array(NM * L);
    for (let c = 0; c < NM; c++) out.set(src.subarray(c * T + a, c * T + b), c * L);
    return out;
}

function speakerEmb(vj, style) {
    const s = style == null ? vj.defaults.style : style;
    const spk = Float32Array.from(vj.speakers['0'].emb);
    const st = vj.styles[String(s)];
    if (st) for (let i = 0; i < spk.length; i++) spk[i] += st.emb[i];
    return new Tensor('float32', spk, [1, spk.length]);
}

// [AGENT-EXP] 2026-11-25: filtr górnoprzepustowy zerowej fazy (Butterworth 2. rzędu, w przód i wstecz) — female_voxcpm_1
// ma w voices.json highpass_hz 90 (usuwa nauczone „pyknięcia” na „p”; tak robi Space autora).
function highpass(x, hz) {
    if (!(hz > 0) || x.length < 8) return x;
    const w0 = 2 * Math.PI * hz / SR, c = Math.cos(w0), al = Math.sin(w0) / Math.SQRT2, a0 = 1 + al;
    const b0 = (1 + c) / 2 / a0, b1 = -(1 + c) / a0, b2 = b0, a1 = -2 * c / a0, a2 = (1 - al) / a0;
    const pass = (s) => {
        const y = new Float32Array(s.length);
        let x1 = 0, x2 = 0, y1 = 0, y2 = 0;
        for (let i = 0; i < s.length; i++) {
            const v = b0 * s[i] + b1 * x1 + b2 * x2 - a1 * y1 - a2 * y2;
            x2 = x1; x1 = s[i]; y2 = y1; y1 = v; y[i] = v;
        }
        return y;
    };
    return pass(pass(x).reverse()).reverse();
}
async function sentenceFull(S, seq, spk, temperature, tempo) {   // [AGENT-EXP] 2026-11-25: jak przykład z README Matcha-TTS-PL
    const o = await S.full.run({
        x: new Tensor('int64', BigInt64Array.from(seq.map(BigInt)), [1, seq.length]),
        x_lengths: new Tensor('int64', BigInt64Array.from([BigInt(seq.length)]), [1]),
        scales: new Tensor('float32', Float32Array.from([temperature, tempo]), [2]),
        spk_emb: spk,
    });
    const on = S.full.outputNames || [];
    const wav = o.wav || o[on[0]], wl = o.wav_lengths || o[on[1]];
    const n = wl ? Math.min(Number(wl.data[0]), wav.data.length) : wav.data.length;
    let out = Float32Array.from(wav.data.subarray(0, n));
    out = highpass(out, Number(S.vj.defaults && S.vj.defaults.highpass_hz) || 0);
    for (let i = 0; i < out.length; i++) out[i] = Math.max(-1, Math.min(1, out[i]));
    return out;
}

// [AGENT-EXP] 2026-12-26: głos innego języka (jezyki.js) — jeden plik: tekst → mel → wspólny Vocos, albo od razu dźwięk (kataloński, galicyjski)
// Zapis głosek dla trybów spoza espeaka; moduły Kokoro wczytywane dopiero, gdy potrzebne
async function gloskiJezyka(t, v) {
    if (v === 'misaki') return (await import('../kokoro_web/fonemy.js')).fonemy(t, 'en-us');
    if (v !== 'japonski') return ipaJezyka(t, v);
    const [{ wczytajJaponski }, { naJtalk }, { CACHE_NAME }] = await Promise.all([import('../kokoro_web/japonski.js'), import('../kokoro_web/melo.js'), import('../phonon_web/fetch.js')]);
    return naJtalk(t, await wczytajJaponski(async (u) => new Uint8Array(await (await (await caches.open(CACHE_NAME)).match(u)).arrayBuffer())));
}
async function wczytajJezyk(voice, g) {
    const key = voice + '|jezyk';
    if (S && SKey === key) return;
    await releaseVoice();
    const opt = { executionProviders: ['wasm'], graphOptimizationLevel: 'all', logSeverityLevel: 3 };
    const tekst = async (f) => new TextDecoder().decode(await modelBytes(voice, f));
    const symbole = g.pliki['tokens.txt'] ? czytajSymbole(await tekst('tokens.txt')) : g.wietnamski ? SYMBOLE_VI : SYMBOLE, slownik = g.pliki['lexicon.txt'] ? czytajSlownik(await tekst('lexicon.txt')) : null;
    const full = await InferenceSession.create(await modelBytes(voice, 'model.onnx'), opt);
    const v = g.vocos ? await idbGet('matcha/vocos.onnx') : null;
    if (g.vocos && !v) throw new Error('brak wokodera Vocos');
    const sesja = async (f) => (g.pliki[f] ? InferenceSession.create(await modelBytes(voice, f), opt) : null);
    S = { g, symbole, slownik, full, gdzie: 'procesor', karta: false, dec: await sesja('decoder.onnx'), voc: v ? await InferenceSession.create(new Uint8Array(await new Blob([v]).arrayBuffer()), opt) : await sesja('vocos16.onnx') };
    SR = g.hz || 22050; NM = 80;
    SKey = key;
}
// Wietnamska Matcha ma koder i dekoder osobno, a kroki całkowania są po naszej stronie (jak w tts_engine.cpp autora).
// Vocos autora nie działa w ONNX Runtime Web — wspólny Vocos 22 kHz ma ten sam układ mel.
const VI_SREDNIA = -5.205414772033691, VI_ODCH = 2.5967071056365967, VI_KROKI = 10;
async function melVi(S, feeds) {
    const { mu_y: mu, y_mask: mask } = await S.full.run(feeds);
    const x = gauss(mu.data.length).map((v) => v * 0.667);
    for (let i = 0; i < VI_KROKI; i++) {
        const d = (await S.dec.run({ x: new Tensor('float32', x, mu.dims), mask, mu, t: new Tensor('float32', Float32Array.of(i / VI_KROKI), [1]) })).dphi_dt.data;
        for (let j = 0; j < x.length; j++) x[j] += d[j] / VI_KROKI;
    }
    return new Tensor('float32', x.map((v) => v * VI_ODCH + VI_SREDNIA), mu.dims);
}
async function sentenceJezyk(S, text, mowca) {
    const ids = await naNumery(text, S.g, S.symbole, S.slownik, gloskiJezyka);
    if (ids.length < 3) return new Float32Array(0);
    const wejscia = S.full.inputNames, f32 = (...x) => new Tensor('float32', Float32Array.from(x), [x.length]), i64 = (x) => new Tensor('int64', BigInt64Array.from([BigInt(x)]), [1]);
    const feeds = { x: new Tensor('int64', BigInt64Array.from(ids, BigInt), [1, ids.length]), [wejscia.includes('x_length') ? 'x_length' : 'x_lengths']: i64(ids.length) };
    // temperatura 0.667 i tempo 1 = ustawienia autorów; polskie 0.8 / 0.8 z msg nie pasują do tych głosów
    if (S.g.wietnamski) feeds.length_scale = new Tensor('float32', Float32Array.of(1), []); else if (wejscia.includes('scales')) feeds.scales = f32(0.667, 1); else { feeds.noise_scale = f32(0.667); feeds.length_scale = f32(1); }
    if (wejscia.includes('spks')) feeds.spks = i64(S.g.mowcy[mowca] ? mowca : Object.keys(S.g.mowcy)[0]);
    const o = S.g.wietnamski ? { mel: await melVi(S, feeds) } : await S.full.run(feeds);
    if (!S.voc) return Float32Array.from((o.waveform || o.hfwaveform || o.wav).data);
    const T = o.mel.dims[2], w = await S.voc.run({ mels: o.mel });
    return Float32Array.from(vocosIstft(w.mag.data, w.x.data, w.y.data, T));
}

async function sentence(S, text, spk, temperature, tempo) {
    const ipa = await textToIpa(markEnglish(text));
    const { seq } = ipaToIds(ipa);
    if (seq.length < 3) return new Float32Array(0);
    if (S.full) return sentenceFull(S, seq, spk, temperature, tempo);
    const sdp = S.vj.durations && S.vj.durations.sdp;
    // [AGENT-EXP] 2026-11-25: koder ze stochastycznym rytmem (wejście z_dur) dostaje to co dotąd; zwykły koder (głosy _3)
    // — tylko scales [temperatura, tempo] i bez z_dur (jak tts.py z Matcha-TTS-PL-Edge).
    const stoch = !S.enc.inputNames || S.enc.inputNames.includes('z_dur');
    const feeds = {
        x: new Tensor('int64', BigInt64Array.from(seq.map(BigInt)), [1, seq.length]),
        x_lengths: new Tensor('int64', BigInt64Array.from([BigInt(seq.length)]), [1]),
        scales: stoch ? new Tensor('float32', Float32Array.from([temperature, tempo, sdp ? sdp.dur_temperature : 0.667]), [3])
            : new Tensor('float32', Float32Array.from([temperature, tempo]), [2]),
        spk_emb: spk,
    };
    if (stoch) feeds.z_dur = new Tensor('float32', gauss(seq.length), [1, 1, seq.length]);
    const eo = await S.enc.run(feeds);
    const eon = S.enc.outputNames || [];
    const mu = eo.mu || eo[eon[0]], melLen = eo.mel_lengths || eo[eon[1]];   // [AGENT-EXP] 2026-11-25: nazwy wyjść mogą być inne
    const T = Number(melLen.data[0]), Tf = mu.dims[2];
    if (!T) return new Float32Array(0);
    const L = Math.ceil(T / 4) * 4;   // dekoder: długość wielokrotnością 4, nadmiar zamaskowany
    const mask = new Float32Array(L); mask.fill(1, 0, T);
    const d = await S.dec.run({
        mu: new Tensor('float32', sliceT(mu.data, Tf, 0, T, L), [1, NM, L]),
        mask: new Tensor('float32', mask, [1, 1, L]),
        z: new Tensor('float32', sliceT(gauss(NM * T), T, 0, T, L), [1, NM, L]),
        spk_emb: spk,
        temperature: new Tensor('float32', Float32Array.from([temperature]), []),
    });
    const mel = d.mel || d[(S.dec.outputNames || [])[0]];
    const melT = new Tensor('float32', sliceT(mel.data, L, 0, T, T), [1, NM, T]);
    if ((S.voc.inputNames || []).includes('mels')) {   // [AGENT-EXP] 2026-12-08: Vocos — widmo (mag, cos, sin) → iSTFT
        const o = await S.voc.run({ mels: melT });
        const wav = vocosIstft(o.mag.data, o.x.data, o.y.data, T);
        return Float32Array.from(wav, (x) => Math.max(-1, Math.min(1, x)));
    }
    const w0 = await S.voc.run({ mel: melT });
    const w = { wav: w0.wav || w0[(S.voc.outputNames || [])[0]] };
    return Float32Array.from(w.wav.data.subarray(0, T * HOP), (x) => Math.max(-1, Math.min(1, x)));
}

async function synth(msg) {
    const g = GLOSY_JEZYKOW[msg.voice];   // [AGENT-EXP] 2026-12-26
    await Promise.all([initPhonemizer(), g ? null : initEnglish()]);
    if (!InferenceSession) wokoder = msg.wokoder === 'hifigan' ? 'hifigan' : 'vocos';
    if (!InferenceSession) tryb = msg.tryb === 'cpu_fp32' ? 'cpu_fp32' : 'kombi';   // [AGENT-EXP] 2026-10-24: wariant ustalany przy starcie workera
    if (msg.forceCpu && !gpuBroken) gpuBroken = true;   // [AGENT-EXP] 2026-10-24: inny worker już ustalił, że karta jest wolna / niedostępna
    await loadOrt(!!g);
    let mow;
    if (g) { await wczytajJezyk(msg.voice, g); mow = (t) => sentenceJezyk(S, t, msg.mowca); }
    else {
        const S = await loadVoice(msg.voice);
        const spk = speakerEmb(S.vj, msg.style);
        const temperature = Number.isFinite(msg.temperature) ? msg.temperature : S.vj.defaults.temperature;
        const tempo = Number.isFinite(msg.lengthScale) ? msg.lengthScale : S.vj.defaults.length_scale;
        mow = (t) => sentence(S, t, spk, temperature, tempo);
    }
    const pieces = [];
    const sents = msg.split === false ? [String(msg.text || '').trim()] : splitSentences(String(msg.text || ''));   // [AGENT-EXP] 2026-10-24: część od engine.js — bez dzielenia
    const t0 = performance.now();   // [AGENT-EXP] 2026-10-24: samo liczenie (bez wczytania modelu) — do oceny karty
    for (let i = 0; i < sents.length; i++) {
        pieces.push(await mow(sents[i]));
        if (i < sents.length - 1) pieces.push(new Float32Array(Math.round(GAP_S * SR)));
    }
    lastSynthMs = Math.round(performance.now() - t0);
    const n = pieces.reduce((a, p) => a + p.length, 0);
    const out = new Float32Array(n);
    let o = 0, peak = 0;
    for (const p of pieces) { out.set(p, o); o += p.length; }
    for (let i = 0; i < n; i++) peak = Math.max(peak, Math.abs(out[i]));
    if (peak > 0 && !msg.bezNormy) { const g = Math.pow(10, -1 / 20) / peak; for (let i = 0; i < n; i++) out[i] *= g; }   // −1 dBFS jak serwer Matcha; bezNormy: normalizuje engine.js po sklejeniu
    return out;
}

self.onmessage = async (e) => {
    const msg = e.data || {};
    if (msg.type !== 'synth') return;
    try {
        const t0 = performance.now();
        let samples;
        try { samples = await synth(msg); }
        catch (err) {   // [AGENT-EXP] 2026-10-24: błąd na karcie w trakcie liczenia → jeszcze raz na procesorze
            if (!S || !S.karta) throw err;
            gpuBroken = true;
            await releaseVoice();
            self.postMessage({ type: 'log', cpu: true, text: 'błąd karty graficznej, przechodzę na procesor: ' + String(err && err.message || err).slice(0, 120) });
            samples = await synth(msg);
        }
        const info = { ms: Math.round(performance.now() - t0), gdzie: S ? S.gdzie : '', karta: !!(S && S.karta && wokKarta), ortAll: ortAll };   // ortAll: worker ma ort.all (engine.js wymienia go na procesorze)
        if (S && S.karta) {   // [AGENT-EXP] 2026-10-24: karta zwolniła w trakcie (np. hamowanie ukrytej strony)
            if (gpuSlow(lastSynthMs, samples.length)) slowRuns++; else slowRuns = 0;
            if (slowRuns >= 2) {
                gpuBroken = true;
                await releaseVoice();
                self.postMessage({ type: 'log', cpu: true, text: 'karta graficzna zwolniła (' + lastSynthMs + ' ms na ' + (samples.length / SR).toFixed(2) + ' s mowy, 2× z rzędu) — następne kwestie na procesorze' });
            }
        }
        self.postMessage({ type: 'result', id: msg.id, samples, sampleRate: SR, info }, [samples.buffer]);
    } catch (err) {
        self.postMessage({ type: 'error', id: msg.id, message: (err && (err.message || err.stack)) || String(err) });
    }
};

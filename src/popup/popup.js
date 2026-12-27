// [AGENT-EXP] 2026-12-26: modele z Hugging Face (język Phonona, NeuTTS)
import { SERWERY, KLUCZE_SILNIKA, testLektora, pokazLinie, naCzymDziala } from './test_lektora.js';   // [AGENT-EXP] 2026-12-27: test wspólny z Ustawieniami
import { parseSubsFile, tekstPliku } from './plik_napisow.js';   // [AGENT-EXP] 2026-12-27
import { JEZYKI, GLOSY, pliki, strona, jezykGlosu } from '../../phonon_web/jezyki.js';
import { NEUTTS_PLIKI } from '../../neutts_web/pliki.js';
import { GLOSY_JEZYKOW, adresPliku, listaJezyka } from '../../matcha_web/jezyki.js';   // [AGENT-EXP] 2026-12-26
import { piperDlaSherpy } from './piper_sherpa.js';
import { GLOSY as GLOSY_KOKORO, glosWeb as glosKokoro, pliki as plikiKokoro, glosyJezyka, kokoroBezSerwera, WLASNE } from '../../kokoro_web/glosy.js';
import { rozpoznaj, ZNANE } from './z_folderu.js';   // [AGENT-EXP] 2026-12-26
import { JEZYKI_LEKTORA, SUPERTONIC, listaJezykow, baza, tenSam } from '../lang/jezyki.js';
import { silnikUmie } from '../lang/ustaw.js';
import { pobierzWszystkie, saWszystkie, usunWszystkie, CACHE_NAME } from '../offscreen/pobierz_model.js';
// popup.js — GUI dla Piper Lektor (Live-Dubbing).
// Klucze storage zgodne z silnikiem: enabled, engine, offlineVoice,
// piperSpeed, duckLevel.
// TYLKO Piper (offline) — bez chrome.tts / lektora systemowego.

// W paczce jest DOKŁADNIE JEDEN głos: model Sherpa VITS pl_PL-meski_wg_glos-medium.
// Dawna lista głosów Pipera (Gosia/Jarvis/Renata/Michał/Justyna) została usunięta —
// te modele nie istnieją w rozszerzeniu, a popup pokazywał 6 pozycji do wyboru.
const SHERPA_VOICE = 'pl_PL-meski_wg_glos-medium';

const DEFAULTS = {
    enabled: true,
    engine: 'offline',
    offlineVoice: SHERPA_VOICE,
    piperSpeed: 1.0,
    duckLevel: 20,
    ttsVolume: 100,
    lookaheadMin: 3,           // zapas syntezy do przodu (minuty) — Netflix
    primeSubtitleSource: 'both', // Prime Video: 'both' | 'immersive' | 'native'
    ytAuto: true,              // [AGENT-EXP] 2026-10-17: YouTube: automat pobierania całych napisów — domyślnie WŁ. (prośba użytkownika)
    ytAutoV2: false,           // [AGENT-EXP] znacznik jednorazowej migracji automatu YouTube (opcja usunięta z popupu 2026-11-14)
    ytSource: 'imt',           // YouTube: 'imt' (Immersive Translate) | 'auto' (własne SRT + Translator Chrome)
    subtitleOffsetMs: 0,       // przesunięcie lektora względem wideo (ms); ujemne = wcześniej
    censorEnabled: true,       // cenzura przekleństw (wszystkie języki naraz)
    censorMode: 'remove',      // 'remove' | 'beep' | 'replace' | 'dashes'
    censorCustomWords: '',       // własne słowa po przecinku
    builtinVoiceRemoved: false   // wbudowany głos męski wyłączony przez użytkownika (🗑)
};

// --- Wbudowany głos męski (plik w paczce rozszerzenia) ---
// Model męski leży w paczce jako plik .onnx. Chrome NIE daje rozszerzeniu
// prawa kasowania własnych plików z dysku (katalog paczki jest tylko do
// odczytu, brak API), więc dwie drogi dają pełną kontrolę:
//   📥 PRZENIESIENIE (bez internetu) — kopiujemy te same 3 pliki, które silnik
//      i tak czyta z paczki, do pamięci głosów (IndexedDB 'lektorVoices'), pod
//      standardowymi nazwami model.onnx / tokens.txt / model.onnx.json. Głos
//      staje się ZWYKŁYM wpisem listy „Własny głos” — z ▶ i 🗑 — i można go
//      skasować jednym kliknięciem, jak każdy pobrany głos.
//   🗑 WYŁĄCZENIE — wyłącza wbudowany głos bez kopiowania (flaga
//      builtinVoiceRemoved); silnik odmawia wtedy startu z modelu w paczce.
// W obu przypadkach 60 MB w paczce zwolnisz tylko ręcznie (kasując plik .onnx
// na dysku) — stąd podpowiedź ze ścieżką; folder z espeak-ng-data MUSI zostać.
// Folder modelu w paczce to 'vits-piper-<nazwa głosu>' (tak samo czyta go worker).
const BUILTIN_PKG_DIR = 'sherpa/vits-piper-' + SHERPA_VOICE;
const BUILTIN_MODEL_REL = BUILTIN_PKG_DIR + '/' + SHERPA_VOICE + '.onnx';
const BUILTIN_MODEL_PATH = BUILTIN_MODEL_REL.replace(/\//g, '\\');
// Wpis, pod którym przeniesiony (skopiowany) model męski zamieszka na liście
// własnych głosów — DOKŁADNIE tam, gdzie trafiają głosy z „Języków świata”.
const BUILTIN_VOICE_ID = 'builtin-pl-meski';
const BUILTIN_VOICE_NAME = 'Męski — Sherpa VITS (PL)';
let builtinRemoved = false;   // stan z storage (odświeżany razem z listą głosów)
let builtinConfirmTs = 0;     // 1. kliknięcie 🗑 bez innego głosu → prosi o potwierdzenie
const BUILTIN_CONFIRM_MS = 10000;

const OFFLINE_VOICES = [
    { value: SHERPA_VOICE, label: 'Męski — Sherpa VITS (PL)' }
];

// ===== Własny głos (Sherpa/Piper z plików użytkownika) =====
// Pliki modelu trzymamy w IndexedDB ('lektorVoices'/'files') — to samo pochodzenie
// co offscreen/worker, więc silnik czyta model stamtąd przy każdym starcie.
const VOICE_DB = 'lektorVoices';
const VOICE_STORE = 'files';
function voiceDb() {
    return new Promise((resolve, reject) => {
        const req = indexedDB.open(VOICE_DB, 1);
        req.onupgradeneeded = () => {
            if (!req.result.objectStoreNames.contains(VOICE_STORE)) req.result.createObjectStore(VOICE_STORE);
        };
        req.onerror = () => reject(req.error || new Error('IndexedDB niedostępna'));
        req.onsuccess = () => resolve(req.result);
    });
}
function voicePut(key, blob) {
    return voiceDb().then((db) => new Promise((res, rej) => {
        const tx = db.transaction(VOICE_STORE, 'readwrite');
        tx.objectStore(VOICE_STORE).put(blob, key);
        tx.oncomplete = () => res();
        tx.onerror = () => rej(tx.error);
    }));
}
function voiceDel(key) {
    return voiceDb().then((db) => new Promise((res) => {
        try {
            const tx = db.transaction(VOICE_STORE, 'readwrite');
            tx.objectStore(VOICE_STORE).delete(key);
            tx.oncomplete = () => res();
            tx.onerror = () => res();
        } catch (e) { res(); }
    }));
}
function voiceGet(key) {
    return voiceDb().then((db) => new Promise((res, rej) => {
        try {
            const get = db.transaction(VOICE_STORE, 'readonly').objectStore(VOICE_STORE).get(key);
            get.onsuccess = () => res(get.result || null);
            get.onerror = () => rej(get.error);
        } catch (e) { rej(e); }
    }));
}
// Klucze per-głos: '<id>/model.onnx'. 'default' / brak id = stare klucze bez
// prefiksu (kompatybilność z pierwszą wersją — jeden głos w pamięci).
function voiceIdKey(id, file) { return (id && id !== 'default' ? id + '/' : '') + file; }
function loadVoiceState() {
    return new Promise((resolve) => chrome.storage.local.get(['customVoice', 'customVoiceList'], (d) => resolve({
        active: (d && d.customVoice) || null,
        list: (d && Array.isArray(d.customVoiceList)) ? d.customVoiceList : []
    })));
}
function saveList(list) { chrome.storage.local.set({ customVoiceList: list }); }
// Klasyfikacja wskazanych plików: model (.onnx), tokens.txt (dowolny .txt), *.onnx.json
function classifyVoiceFiles(files) {
    const out = { onnx: null, tokens: null, json: null };
    for (const f of Array.from(files || [])) {
        const n = String(f.name || '').toLowerCase();
        if (n.endsWith('.onnx') && !out.onnx) out.onnx = f;
        else if (n.endsWith('.txt') && !out.tokens) out.tokens = f;
        else if (n.endsWith('.json') && !out.json) out.json = f;
    }
    return out;
}
function fmtBytes(n) {
    n = Number(n) || 0;
    return n > 1024 * 1024 ? (n / (1024 * 1024)).toFixed(0) + ' MB' : (n / 1024).toFixed(0) + ' kB';
}
// Kosz 🗑 przy wbudowanym głosie męskim: Chrome nie pozwala rozszerzeniu
// kasować własnych plików, więc kosz WYŁĄCZA ten głos w aplikacji (flaga
// builtinVoiceRemoved — silnik odmawia startu z wbudowanego modelu) i pokazuje
// ścieżkę pliku do ręcznego skasowania, jeśli chcesz zwolnić 60 MB na dysku.
function syncBuiltinVoiceUi(removed, otherName, onList) {
    builtinRemoved = !!removed;
    const sel = $('offlineVoiceSelect');
    const delBtn = $('builtinVoiceDeleteBtn');
    const restoreBtn = $('builtinVoiceRestoreBtn');
    const hint = $('builtinVoiceHint');
    const pathEl = $('builtinVoicePath');
    const status = $('builtinVoiceStatus');
    const migrateBtn = $('builtinVoiceMigrateBtn');
    if (sel) sel.disabled = builtinRemoved;
    if (delBtn) delBtn.style.display = builtinRemoved ? 'none' : '';
    if (restoreBtn) restoreBtn.style.display = builtinRemoved ? '' : 'none';
    if (hint) hint.style.display = (builtinRemoved || onList) ? '' : 'none';
    if (pathEl) pathEl.textContent = BUILTIN_MODEL_PATH;
    // Przycisk „przenieś na listę” znika, gdy głos już tam jest — wtedy
    // wystarczy ▶ (aktywuj) i 🗑 (skasuj) na liście własnych głosów.
    if (migrateBtn) {
        // Pokazujemy go tylko, gdy głosu NIE ma jeszcze na liście i nie jest
        // wyłączony — inaczej zastępuje go wpis na liście (▶ / 🗑) albo ↺.
        migrateBtn.style.display = (!onList && !builtinRemoved) ? '' : 'none';
        chrome.storage.local.get(['builtinVoiceMigratedOnce'], (d) => {
            migrateBtn.textContent = (d && d.builtinVoiceMigratedOnce)
                ? '↺ Przywróć wbudowany głos męski na listę głosów (bez pobierania)'
                : '⤵ Przenieś wbudowany głos męski na listę głosów (bez pobierania)';
        });
    }
    if (status) {
        status.style.display = '';
        status.textContent = builtinRemoved
            ? ('🗑 Wbudowany głos męski wyłączony'
                + (otherName ? ' — lektor używa teraz „' + otherName + '”.' : ' — lektor milczy do czasu dodania innego głosu.'))
            : (onList
                ? 'Wbudowany głos męski: na liście głosów poniżej (▶ aktywuj / 🗑 skasuj).'
                : 'Wbudowany głos męski: aktywny (awaryjny, w paczce rozszerzenia).');
    }
}

// Przeniesienie wbudowanego głosu męskiego DO PAMIĘCI GŁOSÓW (IndexedDB) —
// dokładnie tam, gdzie trafiają głosy z „Języków świata”. Pliki czytamy
// LOKALNIE z paczki rozszerzenia (chrome.runtime.getURL + fetch), więc to
// kopiowanie, nie pobieranie z internetu. Efekt: głos pojawia się na liście
// własnych głosów, gdzie ▶ go aktywuje, a zwykły 🗑 kasuje — a wróci zawsze
// tym samym przyciskiem (źródło w paczce zostaje nietknięte).
async function migrateBuiltinVoice(silent) {
    const st = $('customVoiceStatus');
    const say = (t) => { if (!silent && st) st.textContent = t; };
    try {
        const cur = await loadVoiceState();
        if (cur.list.some((v) => v.id === BUILTIN_VOICE_ID)) return true; // już przeniesiony
        say('⤵ Kopiuję wbudowany głos męski do pamięci głosów (lokalnie, bez internetu)…');
        const getBlob = async (rel) => {
            const r = await fetch(chrome.runtime.getURL(rel));
            if (!r.ok) throw new Error('brak pliku w paczce: ' + rel);
            return await r.blob();
        };
        const onnx = await getBlob(BUILTIN_PKG_DIR + '/' + SHERPA_VOICE + '.onnx');
        if (!(onnx && onnx.size > 1024 * 1024)) throw new Error('plik modelu wygląda na uszkodzony');
        const tokens = await getBlob(BUILTIN_PKG_DIR + '/tokens.txt');
        if (!(tokens && tokens.size > 0)) throw new Error('brak tokens.txt w paczce');
        let json = null;
        try { json = await getBlob(BUILTIN_PKG_DIR + '/' + SHERPA_VOICE + '.onnx.json'); } catch (e2) { /* opcjonalny */ }
        await voicePut(voiceIdKey(BUILTIN_VOICE_ID, 'model.onnx'), onnx);
        await voicePut(voiceIdKey(BUILTIN_VOICE_ID, 'tokens.txt'), tokens);
        if (json) await voicePut(voiceIdKey(BUILTIN_VOICE_ID, 'model.onnx.json'), json);
        else await voiceDel(voiceIdKey(BUILTIN_VOICE_ID, 'model.onnx.json'));
        const fresh = await loadVoiceState();
        saveList(fresh.list.filter((v) => v.id !== BUILTIN_VOICE_ID).concat([{
            id: BUILTIN_VOICE_ID, name: BUILTIN_VOICE_NAME, sizeOnnx: onnx.size,
            savedAt: Date.now(), type: 'piper', lang: 'pl'
        }]));
        // Od tej pory wiemy, że użytkownik miał ten głos na liście — po 🗑 nie
        // dodajemy go już sami (żeby nie „wracał” wbrew woli), tylko przycisk ↺.
        chrome.storage.local.set({ builtinVoiceMigratedOnce: true });
        say('✓ Wbudowany głos męski jest teraz na liście głosów — ▶ aktywuje, 🗑 kasuje. Wróci jednym kliknięciem, bez pobierania.');
        refreshCustomVoiceUi();
        return true;
    } catch (e) {
        say('⛔ Nie udało się przenieść wbudowanego głosu: ' + ((e && e.message) || e));
        return false;
    }
}

function updateCustomVoiceUi(cv) {
    const btn = $('customVoiceBtn');
    const disableBtn = $('customVoiceDisable');
    const detail = $('customVoiceDetail');
    const voiceSelect = $('offlineVoiceSelect');
    const foot = $('voiceOfflineFootnote');
    const enabled = !!(cv && cv.enabled);
    if (disableBtn) disableBtn.style.display = enabled ? '' : 'none';
    if (voiceSelect) voiceSelect.disabled = enabled;
    if (foot) foot.textContent = enabled
        ? 'Wbudowany głos wstrzymany — aktywny jest własny (poniżej).'
        : 'Sherpa nie ma wbudowanego głosu — aktywuj głos z listy poniżej.';   // [AGENT-EXP] 2026-10-24
    if (!detail) return;
    if (enabled) {
        detail.textContent = '✓ Aktywny własny głos: „' + (cv.name || 'model') + '” (' + fmtBytes(cv.sizeOnnx) + ').';
        detail.className = 'footnote ok';   // [VOX] kolory z popup.css
        if (btn) btn.textContent = '📂 Wskaż folder z głosami';
    } else {
        detail.textContent = (cv && cv._failed)
            ? '⛔ Własny głos „' + (cv.name || '') + '” nie wystartował. Przyczyna: log silnika w sekcji „Test lektora”. Możesz wczytać pliki ponownie.'   // [AGENT-EXP] 2026-10-24
            : 'Wskaż jeden folder ze wszystkimi głosami (mogą być podfoldery). Lektor sam rozpozna Kokoro, Kitten, MeloTTS, Africa TTS, Phonon, NeuTTS, Supertonic, Matchę oraz własne głosy Piper, Matcha i NeuTTS.';
        detail.className = (cv && cv._failed) ? 'footnote err' : 'footnote';
        if (btn) btn.textContent = '📂 Wskaż folder z głosami';
    }
}

// ===== Lista własnych głosów w pamięci (aktywuj / usuń) =====
function renderVoiceList(list, active) {
    const el = $('customVoiceList');
    if (!el) return;
    el.innerHTML = '';
    if (!list.length) {
        const empty = document.createElement('div');
        empty.className = 'footnote';
        empty.textContent = 'Brak zapisanych własnych głosów — dodaj pierwszy przyciskiem powyżej.';
        el.appendChild(empty);
        return;
    }
    const actId = active && active.enabled ? active.id : null;
    list.forEach((v) => {
        const row = document.createElement('div');
        row.className = 'list-row';   // [VOX] wygląd w popup.css
        const isAct = v.id === actId;
        const label = document.createElement('span');
        label.className = 'name' + (isAct ? ' active' : '');
        label.textContent = (isAct ? '● ' : '○ ') + (v.name || v.id) + ' (' + fmtBytes(v.sizeOnnx) + ')';
        row.appendChild(label);
        if (!isAct) {
            const act = document.createElement('button');
            act.textContent = '▶';
            act.title = 'Aktywuj ten głos';
            act.className = 'mini ok';
            act.addEventListener('click', () => activateVoice(v));
            row.appendChild(act);
        }
        const del = document.createElement('button');
        del.textContent = '🗑';
        del.title = 'Usuń ten głos z pamięci';
        del.className = 'mini danger';
        del.addEventListener('click', () => deleteVoice(v));
        row.appendChild(del);
        el.appendChild(row);
    });
}
function activateVoice(v) {
    const meta = { enabled: true, id: v.id, name: v.name, sizeOnnx: v.sizeOnnx, savedAt: v.savedAt || Date.now(), type: v.type || '', lang: v.lang || '' };
    chrome.storage.local.set({ customVoice: meta, ttsEngine: 'sherpa' }, () => {   // [AGENT-EXP] 2026-11-29: + silnik Sherpa (włączony tu = włączony w „Silnik mowy”)
        try { chrome.runtime.sendMessage({ action: 'TTS_RESTART_OFFSCREEN' }); } catch (e) {}
        refreshCustomVoiceUi();
        const st = $('customVoiceStatus');
        if (st) st.textContent = '✓ Aktywuję „' + (v.name || v.id) + '” — silnik przeładowuje się (kilka–kilkanaście s).';
    });
}
async function deleteVoice(v) {
    const st = $('customVoiceStatus');
    const isBuiltin = v.id === BUILTIN_VOICE_ID;
    try {
        await voiceDel(voiceIdKey(v.id, 'model.onnx'));
        await voiceDel(voiceIdKey(v.id, 'tokens.txt'));
        await voiceDel(voiceIdKey(v.id, 'model.onnx.json'));
        await voiceDel(voiceIdKey(v.id, 'lexicon.txt'));
        await voiceDel(voiceIdKey(v.id, 'rule.fst'));
    } catch (e) { /* kluczy może nie być — trudno */ }
    const { active, list } = await loadVoiceState();
    saveList(list.filter((x) => x.id !== v.id));
    const wasActive = !!(active && active.enabled && active.id === v.id);
    // Wbudowany głos męski: skasowanie kopii z pamięci to za mało — gdyby włączył
    // się awaryjny głos z paczki, brzmiałby dokładnie tak samo (użytkownik
    // „skasował, a mówi dalej”). Dlatego wyłączamy też wbudowany męski (flaga
    // builtinVoiceRemoved) i — jeśli jest inny głos — od razu go aktywujemy.
    if (isBuiltin) {
        const others = list.filter((x) => x.id !== BUILTIN_VOICE_ID);
        const nextV = others[0];
        const hasActiveCustom = !!(active && active.enabled && !wasActive && (active.sizeOnnx || 0) > 0);
        if (!nextV && !hasActiveCustom) {
            const now = Date.now();
            if (now - builtinConfirmTs > BUILTIN_CONFIRM_MS) {
                builtinConfirmTs = now;
                if (st) st.textContent = '⚠ To jedyny głos, jaki masz. Kliknij 🗑 ponownie w ciągu 10 s, żeby skasować — lektor będzie milczał, dopóki nie dodasz innego głosu. „↺ Przywróć” zawsze wróci jednym kliknięciem.';
                return;
            }
        }
        builtinConfirmTs = 0;
        chrome.storage.local.set({ builtinVoiceRemoved: true }, () => {
            if (nextV) activateVoice(nextV);
            else refreshCustomVoiceUi();
            if (st) st.textContent = '🗑 Wbudowany głos męski skasowany'
                + (nextV ? ' — aktywuję „' + (nextV.name || nextV.id) + '” (silnik przeładowuje się, kilka–kilkanaście s).'
                         : ' — lektor milczy do czasu dodania innego głosu.')
                + ' Wróci przyciskiem ↺ (kopiowanie z paczki, bez internetu).';
        });
        return;
    }
    if (wasActive) {
        chrome.storage.local.set({ customVoice: { enabled: false, id: '', name: '', sizeOnnx: 0, savedAt: Date.now() } }, () => {
            try { chrome.runtime.sendMessage({ action: 'TTS_RESTART_OFFSCREEN' }); } catch (e2) {}
        });
    }
    refreshCustomVoiceUi();
    if (st) st.textContent = '🗑 Usunięto „' + (v.name || v.id) + '”' + (wasActive ? ' (był aktywny — Sherpa nie ma teraz głosu).' : '.')   // [AGENT-EXP] 2026-10-24;
}
let customUiNo = 0;
async function refreshCustomVoiceUi() {
    const my = ++customUiNo;
    const { active, list } = await loadVoiceState();
    const mrows = (await wlasneRows()).concat(await neuttsRows(), await matchaDownloadedRows());   // [AGENT-EXP] 2026-11-29: pobrane Matchy też na tej liście; 2026-12-26: + NeuTTS z folderu
    if (my !== customUiNo) return;   // nowsze odświeżenie w toku — nie dubluj wierszy
    const eng = await new Promise((res) => chrome.storage.local.get('ttsEngine', (d) => res((d && d.ttsEngine) || 'matcha')));
    if (my !== customUiNo) return;
    updateCustomVoiceUi(active);
    renderVoiceList(list, eng === 'sherpa' ? active : null);   // [AGENT-EXP] 2026-11-29: ● tylko gdy Sherpa jest silnikiem mowy (jak w „Silnik mowy”)
    const el = $('customVoiceList');
    if (el && mrows.length) {
        if (!list.length) el.innerHTML = '';
        mrows.forEach((r) => el.appendChild(r));
    }
    // Stan kosza/przenoszenia przy wbudowanym głosie (🗑 / ⤵) — zawsze zgodny ze storage.
    try {
        const items = await new Promise((res) => chrome.storage.local.get(['builtinVoiceRemoved'], res));
        const others = list.filter((v) => v.id !== SHERPA_VOICE && v.id !== BUILTIN_VOICE_ID);
        const name = (active && active.enabled && active.name) || (others[0] && others[0].name) || '';
        const onList = list.some((v) => v.id === BUILTIN_VOICE_ID);
        syncBuiltinVoiceUi(!!items.builtinVoiceRemoved, name, onList);
    } catch (e) { /* brak storage — zostaw stan jak jest */ }
}

const $ = (id) => document.getElementById(id);

function clamp(v, min, max) {
    return Math.min(max, Math.max(min, v));
}

function loadSettings() {
    return new Promise((resolve) => {
        chrome.storage.local.get(Object.keys(DEFAULTS), (items) => {
            resolve(Object.assign({}, DEFAULTS, items));
        });
    });
}

function saveSettings(patch) {
    chrome.storage.local.set(patch);
}

// --- Głosy Piper (offline) ---
function populateOfflineVoices(selectedVoice) {
    const select = $('offlineVoiceSelect');
    if (!select) return;
    select.innerHTML = '';
    OFFLINE_VOICES.forEach((v) => {
        const opt = document.createElement('option');
        opt.value = v.value;
        opt.textContent = v.label;
        select.appendChild(opt);
    });
    select.value = selectedVoice || OFFLINE_VOICES[0].value;
}

function debounce(fn, ms) {
    let t = null;
    return function (...args) {
        if (t) clearTimeout(t);
        t = setTimeout(() => fn.apply(this, args), ms || 200);
    };
}

async function init() {
    const s = await loadSettings();

    // Wyczyść stare wpisy diagnostyczne service workera (błędy silnika OFFSCREEN
    // zostają — są teraz wyświetlane w popupie przy „Ostatnie kwestie”).
    try { chrome.storage.local.remove(['__svcError', '__contentError']); } catch (e) {}

    // Jedyny wspierany silnik to Sherpa VITS (offline).
    saveSettings({ engine: 'offline' });

    // Głos lektora — TYLKO oryginalny, wbudowany głos Sherpa (lista ma jedną pozycję).
    // Sanityzacja: w storage mogła zostać nazwa głosu, którego nie ma w paczce
    // (stara lista Pipera) — silnik i tak grał oryginalny głos Sherpa, więc wracamy
    // do niego również w ustawieniach.
    if (s.offlineVoice !== SHERPA_VOICE) {
        saveSettings({ offlineVoice: SHERPA_VOICE, engine: 'offline' });
    }
    populateOfflineVoices(SHERPA_VOICE);
    const voiceSelect = $('offlineVoiceSelect');
    if (voiceSelect) {
        voiceSelect.addEventListener('change', () => {
            chrome.storage.local.set({ offlineVoice: SHERPA_VOICE, engine: 'offline' }, function () {
                try { chrome.runtime.sendMessage({ action: 'INIT_TTS' }); } catch (err) {}
            });
        });
    }

    // ===== Własne głosy (Sherpa/Piper z plików) — lista w pamięci =====
    const customInput = $('customVoiceInput');
    const customBtn = $('customVoiceBtn');
    const customDisable = $('customVoiceDisable');
    const customStatus = $('customVoiceStatus');
    // Migracja starego zapisu (jeden głos bez id) → wpis 'default' na liście.
    try {
        const legacy = await voiceGet('model.onnx');
        if (legacy) {
            const { active, list } = await loadVoiceState();
            if (!list.some((x) => x.id === 'default')) {
                saveList(list.concat([{ id: 'default', name: (active && active.name) || 'własny (wcześniejszy)', sizeOnnx: (active && active.sizeOnnx) || 0, savedAt: Date.now() }]));
                if (active && active.enabled && !active.id) {
                    chrome.storage.local.set({ customVoice: Object.assign({}, active, { id: 'default' }) });
                }
            }
        }
    } catch (e) { /* brak starych danych — nic nie rób */ }
    refreshCustomVoiceUi();
    if (customBtn && customInput) {
        customBtn.addEventListener('click', () => customInput.click());
        customInput.addEventListener('change', async () => {
            // [AGENT-EXP] 2026-11-02: folder Matchy rozpoznany sam (matchaImportFiles), reszta jak dotąd = Sherpa/Piper
            if (customStatus) customStatus.textContent = 'Sprawdzam pliki…';
            // [AGENT-EXP] 2026-11-29: folder z kilkoma głosami — każdy podfolder osobno (wcześniej pliki o tych samych nazwach nadpisywały się i zostawał jeden głos)
            // [AGENT-EXP] 2026-12-26: najpierw znane modele wszystkich silników (z_folderu.js), potem własne głosy
            const w = await rozpoznaj(Array.from(customInput.files || []));
            const msgs = [];
            try { msgs.push(...await importWlasne(w)); } catch (e) { msgs.push('⛔ Nie udało się zapisać głosu: ' + ((e && e.message) || e)); }
            for (const files of w.reszta) {
                const m = await importOneVoice(files, msgs.length);
                if (m) msgs.push(m);
            }
            try { msgs.push(...await importZnane(w, msgs.some((m) => /[✓✅]/.test(m)))); } catch (e) { msgs.push('⛔ Nie udało się zapisać modeli: ' + ((e && e.message) || e)); }
            if (customStatus) { customStatus.style.whiteSpace = 'pre-line'; customStatus.textContent = msgs.join('\n') || '⛔ W tym folderze nie ma głosu, który lektor rozpoznaje'; }
            customInput.value = '';
        });
    }
    // [AGENT-EXP] 2026-12-26: przerobiony głos → zapis pod silnikiem, do którego pasuje, lista w storage 'wlasneGlosy' [{ id, nazwa, silnik, lang, set, pliki: [[pamięć, adres]] }]
    async function importWlasne(w) {
        const skrot = async (b) => new Uint32Array(await crypto.subtle.digest('SHA-256', await b.arrayBuffer())).join();
        const zapis = async (pamiec, url, b) => { await (await caches.open(pamiec)).put(url, new Response(b, { headers: { 'content-length': String(b.size) } })); return [pamiec, url]; };
        // Plik o nazwie głosu z internetu, ale z inną treścią niż pobrany = też przerobiony
        const c = await caches.open(CACHE_NAME), modele = new Map();
        const inny = async (x) => { const r = await c.match(x.url); return !!r && await skrot(await r.blob()) !== await skrot(x.plik); };
        for (const x of w.znane.slice()) {
            if (x.plik.size !== 522240 || !/\.bin$/i.test(x.plik.name) || !(await inny(x))) continue;
            const folder = x.plik.webkitRelativePath.split('/').slice(0, -1).join('/'), m = w.znane.find((y) => /kokoro.*\.onnx$|\/onnx\/model/.test(y.url) && y.plik.webkitRelativePath.startsWith(folder));
            w.wlasne.push({ silnik: 'kokoro', plik: x.plik, dane: x.plik, model: m && await inny(m) ? m.plik : undefined });
            w.znane.splice(w.znane.indexOf(x), 1);
        }
        const { wlasneGlosy: lista = [] } = await chrome.storage.local.get('wlasneGlosy');
        const out = [], jl = baza(MLi18n.tgt());
        for (const { silnik, plik, dane, model } of w.wlasne) {
            const nazwa = plik.name.replace(/\.[^.]+$/, '').slice(0, 60), h = await skrot(dane) + (model ? '|' + model.size + '|' + model.lastModified : '');
            const jest = lista.find((g) => g.silnik === silnik && g.h === h);
            if (jest) { out.push('• „' + nazwa + '” już jest na liście (jako „' + jest.nazwa + '”).'); continue; }
            const klucz = (nazwa.replace(/[^\p{L}\p{N}_]+/gu, '_') || 'glos') + '-' + (Date.now() * 100 + lista.length).toString(36), zapisane = [];
            let set, lang = jl;
            if (silnik === 'kokoro') {
                zapisane.push(await zapis(CACHE_NAME, WLASNE + klucz + '.bin', dane));
                if (model && !modele.has(model)) { modele.set(model, 'm' + klucz.split('-').at(-1)); await zapis(CACHE_NAME, WLASNE + modele.get(model) + '.onnx', model); }
                if (model) zapisane.push([CACHE_NAME, WLASNE + modele.get(model) + '.onnx']);
                set = { ttsEngine: 'kokoro', kokoroVoice: 'web:moj/' + lang + '/' + (model ? modele.get(model) : 's') + '/' + klucz };
            } else if (silnik === 'phonon') {
                if (!(jl in JEZYKI)) lang = 'pl';
                zapisane.push(await zapis(CACHE_NAME, WLASNE + klucz + '.safetensors', dane));
                set = { ttsEngine: 'phonon', phononVoice: 'web:' + (lang === 'pl' ? '' : lang + '/') + 'moj~' + klucz };
            } else {
                zapisane.push(await zapis(SUPERTONIC_CACHE, supertonicUrl('voice_styles/moj~' + klucz + '.json'), dane));
                set = { ttsEngine: 'supertonic', supertonicVoice: 'Supertonic moj~' + klucz };
            }
            lista.push({ id: klucz, nazwa, silnik, lang, set, h, pliki: zapisane });
            await chrome.storage.local.set({ wlasneGlosy: lista, ...set });
            out.push('✓ Własny głos „' + nazwa + '” → silnik ' + WLASNE_SILNIK[silnik] + (model ? ' (z własnym modelem)' : '') + ', włączony.');
        }
        if (out.some((t) => t[0] === '✓')) setTimeout(() => window.mlAutoPobierz && window.mlAutoPobierz(), 300);   // brakujący model silnika pobierze się sam
        return out;
    }
    // [AGENT-EXP] 2026-12-26: znane modele z folderu → tam, gdzie silnik trzyma pobrane. Zwraca wiersze statusu; samo włącza głos w języku lektora, gdy nic innego nie włączono.
    async function importZnane(w, juzWlaczono) {
        const out = [], cache = w.znane.some((x) => ZNANE.get(x.url).pamiec) ? await caches.open(CACHE_NAME) : null;
        const adresy = new Set(), matcha = {};
        let nr = 0;
        const zapis = (c, url, plik) => c.put(url, new Response(plik, { headers: { 'content-length': String(plik.size), 'Content-Type': /\.json$/i.test(plik.name) ? 'application/json' : 'application/octet-stream' } }));
        for (const { url, plik } of w.znane) {
            if (customStatus) customStatus.textContent = 'Zapisuję ' + (++nr) + '/' + w.znane.length + ': ' + plik.name;
            const z = ZNANE.get(url);
            if (z.pamiec) { if (!(await cache.match(url))) await zapis(cache, url, plik); adresy.add(url); }
            for (const { mv, f } of z.cele) { await voicePut('matcha/' + mv + '/' + f, plik); matcha[mv] = 1; }
        }
        const gotowe = [];   // [nazwa, język, ustawienia włączające głos]
        const niepelne = new Set();
        const sprawdz = async (lista, nazwa, lang, set) => {
            if (!lista.some(([u]) => adresy.has(u))) return;
            const model = lista.at(-1)[0];
            if (await saWszystkie(lista)) gotowe.push([nazwa, lang, set]); else if (adresy.has(model)) niepelne.add(nazwa.split(' — ')[0]);
        };
        for (const [id, g] of Object.entries(GLOSY_KOKORO)) await sprawdz(plikiKokoro('web:' + id), g.nazwa, g.lang, { ttsEngine: 'kokoro', kokoroVoice: 'web:' + id });
        for (const j of Object.keys(JEZYKI)) await sprawdz(pliki(j), 'Phonon — ' + (langPl(j) || j), j, { ttsEngine: 'phonon', phononVoice: j === 'pl' ? 'web:default' : 'web:' + j + '/default' });
        await sprawdz(NEUTTS_PLIKI, 'NeuTTS', 'pl', { ttsEngine: 'neutts', neuttsVoice: 'web:moj_glos' });
        for (const mv of Object.keys(matcha)) {
            const g = GLOSY_JEZYKOW[mv], braki = [];
            for (const f of Object.keys(g.pliki)) if (!(await voiceGet('matcha/' + mv + '/' + f))) braki.push(f);
            if (braki.length) { out.push('⛔ Matcha „' + g.nazwa + '”: brak ' + braki.join(', ')); continue; }
            await voicePut('matcha/' + mv + '/_ok', Date.now());
            gotowe.push(['Matcha — ' + g.nazwa, g.lang, { ttsEngine: 'matcha', matchaVoice: 'web:' + mv }]);
        }
        if (w.supertonic.length) {
            const c = await caches.open(SUPERTONIC_CACHE);
            for (const { sciezka, plik } of w.supertonic) if (!(await c.match(supertonicUrl(sciezka)))) await zapis(c, supertonicUrl(sciezka), plik);
            await supertonicRefreshState();
            if (LANG_STORE.supertonic === 'ok') { const l = baza(MLi18n.tgt()); gotowe.push(['Supertonic', SUPERTONIC.includes(l) ? l : 'en', { ttsEngine: 'supertonic' }]); }
            else niepelne.add('Supertonic');
        }
        if (gotowe.length) {
            const wlacz = !juzWlaczono && gotowe.find((g) => tenSam(g[1], MLi18n.tgt()));
            if (wlacz) await chrome.storage.local.set(wlacz[2]);
            out.push('✓ Wczytane z folderu (' + gotowe.length + '): ' + gotowe.slice(0, 12).map((g) => g[0]).join(', ') + (gotowe.length > 12 ? '…' : '') + (wlacz ? '\n✓ Włączono: ' + wlacz[0] : ''));
            try { chrome.runtime.sendMessage({ action: 'TTS_RESTART_OFFSCREEN' }); } catch (e) {}
        }
        if (niepelne.size) out.push('⚠ Niepełne: ' + [...niepelne].join(', ') + ' — brakujące małe pliki lektor pobierze sam przy wyborze głosu.');
        if (w.niejasne.length) out.push('⚠ Nie wiadomo, który to język: ' + w.niejasne.map((p) => p.name).join(', ') + '. Włóż pliki do podfolderu z kodem języka (np. „es”) albo nazwą modelu.');
        try { await matchaRefreshState(); langRender(); } catch (e) {}
        return out;
    }
    // Jeden folder głosu: Matcha albo Sherpa/Piper. Zwraca status (null = folder bez modelu, pomiń).
    async function importOneVoice(files, nr) {
            // [AGENT-EXP] 2026-12-26: głosy NeuTTS (.glos) — cały folder „gotowe do rozszerzenia” naraz
            const glosy = files.filter((f) => /\.glos$/i.test(f.name));
            if (glosy.length) {
                const wynik = [];
                for (const f of glosy) {
                    try { wynik.push('✅ NeuTTS: dodany głos „' + await neuttsDodajGlos(f) + '”.'); } catch (e) { wynik.push('⛔ ' + f.name + ': ' + ((e && e.message) || e)); }
                }
                return wynik.join('\n');
            }
            // [AGENT-EXP] 2026-12-08: Vocos — vocos-22khz-univ.onnx (sherpa-onnx) = wspólny wokoder wszystkich głosów Matchy
            // (sam albo w folderze głosu, np. male_voxcpm_3 — wtedy wgrywa się i Vocos, i głos)
            const voc = files.find((f) => /^vocos.*\.onnx$/i.test(f.name));
            let vm = '';
            if (voc) {
                if (voc.size < 1024 * 1024) return '⛔ ' + voc.name + ' wygląda na zbyt mały.';
                await voicePut('matcha/vocos.onnx', voc);
                vm = '✅ Vocos wgrany — głosy Matcha (oprócz „pełnych”) używają go zamiast HiFi-GAN. Wybór: Ustawienia → Silnik mowy.';
                files = files.filter((f) => f !== voc);
            }
            let mt = null;
            try { mt = await matchaImportFiles(files); } catch (e) { mt = '⛔ Nie udało się zapisać Matchy: ' + ((e && e.message) || e); }
            // [AGENT-EXP] 2026-12-09: działający worker trzyma stary wokoder — nowy dokument lektora wczyta Vocos
            if (vm) try { chrome.runtime.sendMessage({ action: 'TTS_RESTART_OFFSCREEN' }); } catch (e) {}
            if (vm) return mt ? vm + '\n' + mt : vm;
            if (mt) return mt;
            let { onnx, tokens, json } = classifyVoiceFiles(files);
            // [AGENT-EXP] 2026-12-26: Piper prosto od autora (model.onnx + model.onnx.json, bez tokens.txt) — przerobiony na miejscu
            let opis = null;
            if (onnx && json) try { opis = JSON.parse(await json.text()); } catch (e) {}
            const plikOnnx = onnx;
            if (onnx && !tokens && opis && opis.phoneme_id_map && onnx.size > 1024 * 1024) {
                const p = piperDlaSherpy(new Uint8Array(await onnx.arrayBuffer()), { language: { name_english: '' }, num_speakers: 1, ...opis });
                onnx = new Blob([p.onnx]); tokens = p.tokens;
            }
            if (!onnx) return null;   // [AGENT-EXP] 2026-11-29: np. pusty folder nadrzędny
            const err = !onnx ? 'Brak pliku .onnx (model głosu)'
                : !tokens ? 'Brak pliku tokens.txt — wybrałeś tylko model.onnx? Wybierz cały folder lub wskaż też tokens.txt.'
                : (onnx.size < 1024 * 1024) ? 'Plik .onnx wygląda na zbyt mały — to nie jest model głosu'
                : null;
            if (err) return '⛔ ' + err;
            let base = String(plikOnnx.name || 'wlasny-glos').replace(/\.onnx$/i, '');
            if (/^model$/i.test(base)) base = String(plikOnnx.webkitRelativePath || '').split('/').at(-2) || base;   // „model.onnx” ma co drugi głos — nazwa folderu
            const lang = baza((opis && ((opis.language && opis.language.code) || (opis.espeak && opis.espeak.voice))) || '');
            const id = 'v' + Date.now() + (nr ? '_' + nr : '');
            if (customStatus) customStatus.textContent = 'Zapisuję model „' + base + '” (' + fmtBytes(onnx.size) + ')…';
            try {
                const { list } = await loadVoiceState();
                // [AGENT-EXP] 2026-12-26: ten sam folder wskazany drugi raz nie robi kopii (ten sam rozmiar i treść)
                const skrot = async (b) => new Uint32Array(await crypto.subtle.digest('SHA-256', b instanceof Blob ? await b.arrayBuffer() : b)).join();
                for (const v of list.filter((x) => x.sizeOnnx === onnx.size)) {
                    const stary = await voiceGet(voiceIdKey(v.id, 'model.onnx'));
                    if (stary && await skrot(stary) === await skrot(onnx)) return '• „' + base + '” już jest na liście (jako „' + v.name + '”).';
                }
                await voicePut(voiceIdKey(id, 'model.onnx'), onnx);
                await voicePut(voiceIdKey(id, 'tokens.txt'), tokens);
                if (json) await voicePut(voiceIdKey(id, 'model.onnx.json'), json); else await voiceDel(voiceIdKey(id, 'model.onnx.json'));
                const meta = { enabled: true, id, name: base, sizeOnnx: onnx.size, savedAt: Date.now(), lang };
                saveList(list.concat([{ id, name: base, sizeOnnx: onnx.size, savedAt: meta.savedAt, lang }]));
                await new Promise((res) => chrome.storage.local.set({ customVoice: meta, ttsEngine: 'sherpa' }, res));   // [AGENT-EXP] 2026-11-29: + silnik
                try { chrome.runtime.sendMessage({ action: 'TTS_RESTART_OFFSCREEN' }); } catch (e2) {}
                refreshCustomVoiceUi();
                return '✓ Dodano i aktywuję „' + base + '” (silnik przeładowuje się, kilka–kilkanaście s).';
            } catch (e) {
                return '⛔ Nie udało się zapisać „' + base + '”: ' + ((e && e.message) || e);
            }
    }
    if (customDisable) {
        customDisable.addEventListener('click', () => {
            chrome.storage.local.set({ customVoice: { enabled: false, id: '', name: '', sizeOnnx: 0, savedAt: Date.now() } }, () => {
                try { chrome.runtime.sendMessage({ action: 'TTS_RESTART_OFFSCREEN' }); } catch (e) {}
                refreshCustomVoiceUi();
                if (customStatus) customStatus.textContent = 'Własny głos wyłączony (głosy zostały w pamięci).'   // [AGENT-EXP] 2026-10-24;
            });
        });
    }
    // ===== Kosz 🗑 przy wbudowanym głosie męskim ==========================
    // Chrome nie daje rozszerzeniu kasować własnych plików z dysku (katalog
    // paczki jest tylko do odczytu, brak API), więc 🗑 robi wszystko, co jest
    // możliwe AUTOMATYCZNIE: wyłącza wbudowany głos w aplikacji i — jeśli masz
    // inny zapisany głos — od razu go aktywuje. 60 MB na dysku zwolnisz
    // kasując wskazany plik ręcznie (ścieżka pokazuje się pod spodem).
    const builtinDelBtn = $('builtinVoiceDeleteBtn');
    const builtinRestoreBtn = $('builtinVoiceRestoreBtn');
    const builtinPathBtn = $('builtinVoicePathBtn');

    // Czy plik modelu leży jeszcze w paczce? (po ręcznym skasowaniu → nie)
    // HEAD, żeby nie ciągnąć 60 MB; fallback na GET z natychmiastowym cancel.
    function builtinFileExists() {
        const url = chrome.runtime.getURL(BUILTIN_MODEL_REL);
        return fetch(url, { method: 'HEAD' })
            .then((r) => !!r.ok)
            .catch(() => fetch(url)
                .then((r) => {
                    try { if (r.body && r.body.cancel) r.body.cancel(); } catch (e) {}
                    return !!r.ok;
                })
                .catch(() => false));
    }

    function setBuiltinStatus(text) {
        const st = $('builtinVoiceStatus');
        if (st) { st.style.display = ''; st.textContent = text; }
    }

    if (builtinDelBtn) {
        builtinDelBtn.addEventListener('click', async () => {
            const { active, list } = await loadVoiceState();
            const others = list.filter((v) => v.id !== SHERPA_VOICE);
            const nextV = others[0];
            const hasActiveCustom = !!(active && active.enabled && (active.sizeOnnx || 0) > 0);
            // Gdy to JEDYNY głos, lektor zostałby niemy → wymagamy drugiego
            // kliknięcia (10 s). Gdy jest inny głos, działamy od razu.
            if (!nextV && !hasActiveCustom) {
                const now = Date.now();
                if (now - builtinConfirmTs > BUILTIN_CONFIRM_MS) {
                    builtinConfirmTs = now;
                    setBuiltinStatus('⚠ To jedyny głos, jaki masz. Kliknij 🗑 ponownie w ciągu 10 s, żeby go wyłączyć — lektor będzie milczał, dopóki nie dodasz innego głosu. „Przywróć” zawsze wróci jednym kliknięciem.');
                    return;
                }
            }
            builtinConfirmTs = 0;
            chrome.storage.local.set({ builtinVoiceRemoved: true }, async () => {
                try { chrome.runtime.sendMessage({ action: 'TTS_RESTART_OFFSCREEN' }); } catch (e) {}
                if (nextV) {
                    activateVoice(nextV); // automatyczne przełączenie na inny głos
                } else {
                    refreshCustomVoiceUi();
                }
                const st = $('customVoiceStatus');
                if (st) st.textContent = nextV
                    ? ('🗑 Wbudowany głos męski wyłączony. Aktywuję „' + (nextV.name || nextV.id) + '” — silnik przeładowuje się (kilka–kilkanaście s).')
                    : '🗑 Wbudowany głos męski wyłączony. Aby zwolnić 60 MB na dysku, skasuj plik podany niżej.';
            });
        });
    }

    if (builtinRestoreBtn) {
        builtinRestoreBtn.addEventListener('click', async () => {
            setBuiltinStatus('⏳ Sprawdzam, czy plik modelu jest w paczce…');
            const ok = await builtinFileExists();
            if (!ok) {
                setBuiltinStatus('⛔ Pliku modelu nie ma już w folderze rozszerzenia — nie ma czego przywracać. Wgraj go z powrotem (ten sam plik .onnx) albo dodaj inny głos własny.');
                return;
            }
            chrome.storage.local.set({ builtinVoiceRemoved: false }, () => {
                try { chrome.runtime.sendMessage({ action: 'TTS_RESTART_OFFSCREEN' }); } catch (e) {}
                refreshCustomVoiceUi();
                const st = $('customVoiceStatus');
                if (st) st.textContent = '↺ Wbudowany głos męski przywrócony — silnik przeładowuje się (kilka–kilkanaście s).';
            });
        });
    }

    if (builtinPathBtn) {
        builtinPathBtn.addEventListener('click', async () => {
            try {
                await navigator.clipboard.writeText(BUILTIN_MODEL_PATH);
                builtinPathBtn.textContent = '✓ Skopiowano ścieżkę';
            } catch (e) {
                builtinPathBtn.textContent = '⛔ Skopiuj ścieżkę ręcznie (Ctrl+C)';
            }
            setTimeout(() => { builtinPathBtn.textContent = '📋 Kopiuj ścieżkę'; }, 2000);
        });
    }

    // ⤵ Przeniesienie wbudowanego głosu męskiego NA LISTĘ własnych głosów.
    // Kopiuje pliki LOKALNIE z paczki rozszerzenia (bez internetu) do pamięci
    // głosów — głos staje się zwykłym wpisem z ▶ (aktywuj) i 🗑 (skasuj),
    // dokładnie tam, gdzie trafiają głosy pobrane z „Języków świata”.
    const builtinMigrateBtn = $('builtinVoiceMigrateBtn');
    if (builtinMigrateBtn) {
        builtinMigrateBtn.addEventListener('click', async () => {
            builtinMigrateBtn.disabled = true;
            const oldLabel = builtinMigrateBtn.textContent;
            builtinMigrateBtn.textContent = '⏳ Kopiuję model (60 MB) do pamięci głosów…';
            try { await migrateBuiltinVoice(false); }
            finally {
                builtinMigrateBtn.disabled = false;
                // syncBuiltinVoiceUi ustawia właściwy tekst; gdyby coś poszło nie
                // tak, wracamy do poprzedniej etykiety, żeby przycisk nie zniknął.
                if (!builtinMigrateBtn.textContent || builtinMigrateBtn.textContent === oldLabel) {
                    builtinMigrateBtn.textContent = oldLabel;
                }
                refreshCustomVoiceUi();
            }
        });
    }

    // Kontrola spójności przy otwarciu popupu: jeśli plik modelu zniknął
    // z paczki (skasowany ręcznie na dysku), a flaga mówi „aktywny” — włączamy
    // ją automatycznie i mówimy wprost, co się stało (zamiast cichego HTTP 404).
    (async () => {
        try {
            const items = await new Promise((res) => chrome.storage.local.get(['builtinVoiceRemoved'], res));
            if (items.builtinVoiceRemoved) return;
            if (await builtinFileExists()) return;
            chrome.storage.local.set({ builtinVoiceRemoved: true }, () => {
                refreshCustomVoiceUi();
                setBuiltinStatus('⚠ Pliku wbudowanego modelu męskiego nie ma w folderze rozszerzenia, więc wbudowany głos został wyłączony automatycznie. Dodaj głos własny albo wgraj plik .onnx z powrotem i kliknij „Przywróć wbudowany głos męski”.');
            });
        } catch (e) { /* brak API — nic nie rób */ }
    })();
    // [DIAG 2026-11-26] dziennik wyciszeń cenzora (zapisuje cenzor_bridge.js) — najnowsze na górze
    (() => {
        const box = $('cenzorDiagLog'), clr = $('cenzorDiagClear');
        if (!box) return;
        const fmt = (s) => { s = Math.max(0, Math.floor(s || 0)); return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0'); };
        const render = (log) => {
            if (!Array.isArray(log) || !log.length) { box.textContent = 'Brak wyciszeń.'; return; }
            box.textContent = log.slice().reverse().map((e) => {
                const why = (e.why || []).map((x) => '„' + x.w + '” [' + x.src + ']  ←  ' + x.t).join('\n   ');
                return fmt(e.at) + (e.len ? '  (cisza ' + String(e.len).replace('.', ',') + ' s)' : '') + '  ' + (why || '(brak danych o słowie)');
            }).join('\n');
        };
        chrome.storage.local.get('cenzorDiagLog', (r) => render(r && r.cenzorDiagLog));
        chrome.storage.onChanged.addListener((ch, area) => { if (area === 'local' && ch.cenzorDiagLog) render(ch.cenzorDiagLog.newValue); });
        if (clr) clr.addEventListener('click', () => chrome.storage.local.set({ cenzorDiagLog: [] }));
    })();
    // ===== Cenzura przekleństw — wszystkie języki naraz =====
    const censorSpeech = $('censorSpeechCheck');
    const censorModeSel = $('censorModeSelect');
    const censorWords = $('censorCustomWords');
    if (censorSpeech && censorModeSel && censorWords) {
        const censorStatus = $('censorStatus');
        const CENSOR_STATUS_FALLBACK = '✓ Cenzor wycina przekleństwa w języku lektora + Twoje własne słowa.';
        let censorInfo = null; // { languages, words } — dociągane z censor.js (silnik)
        const censorActiveText = () => (censorInfo && censorInfo.languages)
            ? ('✓ Cenzor dla języka lektora: ' + censorInfo.words + ' słów z listy + Twoje własne.')
            : CENSOR_STATUS_FALLBACK;
        const syncCensorUi = (on) => {
            censorSpeech.checked = !!on;
            censorModeSel.disabled = !on;   // tryb (usuń / beep / gwiazdki / kreski ----------) ma sens tylko przy włączonej cenzurze mowy
            if (censorStatus) {
                censorStatus.textContent = on
                    ? censorActiveText()
                    : 'W mowie lektora wyłączony — lektor czyta wszystko (wyciszanie dźwięku filmu działa osobno).';
            }
        };
        syncCensorUi(!!s.censorEnabled);
        censorModeSel.value = ['remove', 'beep', 'replace', 'dashes'].indexOf(s.censorMode) >= 0 ? s.censorMode : 'remove';   // [AGENT-EXP] 2026-11-17: + 'dashes'
        censorWords.value = s.censorCustomWords || '';
        // Faktyczny zasięg cenzury liczy silnik (censor.js) — popup tylko pyta.
        try {
            chrome.runtime.sendMessage({ action: 'CENSOR_STATS' }, (resp) => {
                if (chrome.runtime.lastError) return;
                if (!resp || !resp.ok) return;
                if (!resp.languages) {   // [AGENT-EXP] 2026-12-26: brak gotowej listy
                    if (censorStatus) censorStatus.textContent = 'Dla tego języka nie ma jeszcze gotowej listy przekleństw — wpisz własne słowa po przecinku.';
                    return;
                }
                censorInfo = { languages: resp.languages, words: resp.words || 0 };
                if (censorSpeech.checked
                    && (!censorStatus || censorStatus.textContent === CENSOR_STATUS_FALLBACK
                        || (self.MLi18n && censorStatus.textContent === self.MLi18n.t(CENSOR_STATUS_FALLBACK)))) {   // [AGENT-EXP] 2026-10-21: tekst bywa już po angielsku
                    syncCensorUi(true);
                }
            });
        } catch (e) { /* brak silnika — zostaje tekst ogólny */ }
        censorSpeech.addEventListener('change', () => {
            const next = censorSpeech.checked;
            saveSettings({ censorEnabled: next });
            syncCensorUi(next);
        });
        censorModeSel.addEventListener('change', () => {
            saveSettings({ censorMode: censorModeSel.value });
            if (censorStatus) censorStatus.textContent = '✓ Tryb cenzury zapisany: ' + censorModeSel.options[censorModeSel.selectedIndex].text;
        });
        censorWords.addEventListener('input', () => {   // zapis od razu: popup może się zamknąć zaraz po wpisaniu
            saveSettings({ censorCustomWords: censorWords.value });
            if (censorStatus) censorStatus.textContent = '✓ Własne słowa zapisane (lektor: od następnej kwestii, dźwięk filmu: od razu).';
        });
        // [FIX 2026-11-02] JEDEN cenzor: wyciszanie oryginalnego dźwięku filmu (dawniej osobny cenzor w Ustawieniach)
        [['cenzorOnCheck', 'cenzorOn'], ['cenzorLiveCheck', 'cenzorLive']].forEach(([id, key]) => {
            const box = $(id);
            if (!box) return;
            // [AGENT-EXP] 2026-11-16: brak wpisu = domyślnie WŁ. (tak jak silnik); wcześniej pusty storage = odhaczone.
            chrome.storage.local.get(key, (r) => { box.checked = !(r && r[key] === false); });
            box.addEventListener('change', () => {
                saveSettings({ [key]: box.checked });
                if (censorStatus) censorStatus.textContent = box.checked
                    ? '✓ Wyciszanie dźwięku filmu włączone (ta sama lista słów co lektor).'
                    : 'Wyciszanie dźwięku filmu wyłączone.';
            });
            chrome.storage.onChanged.addListener((ch, area) => { if (area === 'local' && ch[key]) box.checked = !!ch[key].newValue; });
        });

        // [FIX 2026-11-16] priorytet źródeł cenzora: pobrane napisy / plik+live / live (ekran)
        (function () {
            const prio = $('cenzorPriority');
            if (!prio) return;
            const norm = (v) => (v === 'live' || v === 'hybrid') ? v : 'file';
            chrome.storage.local.get('cenzorPriority', (r) => { prio.value = norm(r && r.cenzorPriority); });
            prio.addEventListener('change', () => saveSettings({ cenzorPriority: norm(prio.value) }));
            chrome.storage.onChanged.addListener((ch, area) => { if (area === 'local' && ch.cenzorPriority) prio.value = norm(ch.cenzorPriority.newValue); });
        })();
    }

    // ===== [AGENT-EXP] 2026-11-28: cisza na całe zdanie (Wstecz/Przód = dodatkowo przed/po zdaniu) =====
    (function () {
        const box = $('czSentence');
        if (!box) return;
        try {
            chrome.storage.local.get('cenzorSentence', (r) => { box.checked = !!(r && r.cenzorSentence); });
            chrome.storage.onChanged.addListener((ch, area) => { if (area === 'local' && ch.cenzorSentence) box.checked = !!ch.cenzorSentence.newValue; });
        } catch (e) {}
        box.addEventListener('change', () => saveSettings({ cenzorSentence: box.checked }));
    })();

    // ===== [AGENT-EXP] 2026-11-14: czasy ciszy cenzora (same suwaki) =====
    (function () {
        const pairs = [
            { id: 'czBuffer', out: 'czBufferVal', key: 'cenzorBufferMs', def: 400, fmt: (v) => Math.round(v) + ' ms' },
            { id: 'czHold', out: 'czHoldVal', key: 'cenzorHoldMs', def: 200, fmt: (v) => Math.round(v) + ' ms' },
            { id: 'czRate', out: 'czRateVal', key: 'cenzorTextRate', def: 0.6, fmt: (v) => Number(v).toFixed(2).replace('.', ',') + '×' }
        ];
        pairs.forEach((p) => {
            const sl = $(p.id), out = $(p.out);
            if (!sl) return;
            const show = (v) => { if (out) out.textContent = p.fmt(Number(v)); };
            try {
                chrome.storage.local.get(p.key, (r) => {
                    const v = r && r[p.key] != null ? Number(r[p.key]) : p.def;
                    sl.value = v; show(v);
                });
                chrome.storage.onChanged.addListener((ch, area) => {
                    if (area !== 'local' || !ch[p.key]) return;
                    const v = Number(ch[p.key].newValue);
                    if (!isNaN(v)) { sl.value = v; show(v); }
                });
            } catch (e) {}
            const save = debounce(() => {
                const v = Number(sl.value);
                const patch = { [p.key]: v };
                if (p.key === 'cenzorBufferMs') patch.cenzorPrerollMs = v;
                if (p.key === 'cenzorHoldMs') patch.cenzorPostrollMs = v;
                if (p.key === 'cenzorTextRate') patch.cenzorTextAuto = false;   // suwak ma działać od razu
                saveSettings(patch);
            }, 120);
            sl.addEventListener('input', () => { show(sl.value); save(); });
        });
    })();


    // ===== [AGENT-EXP] 2026-11-14: pasek postępu — widoczny albo schowany (czytanie i pobieranie działa dalej) =====
    (function () {
        const box = $('lektorBarCheck');
        if (!box) return;
        try {
            chrome.storage.local.get('lektorBar', (r) => { box.checked = !r || r.lektorBar !== false; });
            chrome.storage.onChanged.addListener((ch, area) => { if (area === 'local' && ch.lektorBar) box.checked = ch.lektorBar.newValue !== false; });
        } catch (e) {}
        box.addEventListener('change', () => saveSettings({ lektorBar: box.checked }));
    })();
    // [AGENT-EXP] 2026-11-26: panel „🎤 Lektor — co mówię” widoczny albo niewidoczny (lektor czyta dalej) — ta sama opcja co w Ustawieniach
    (function () {
        const box = $('lektorPanelCheck');
        if (!box) return;
        try {
            chrome.storage.local.get('lektorPanelOn', (r) => { box.checked = !r || r.lektorPanelOn !== false; });
            chrome.storage.onChanged.addListener((ch, area) => { if (area === 'local' && ch.lektorPanelOn) box.checked = ch.lektorPanelOn.newValue !== false; });
        } catch (e) {}
        box.addEventListener('change', () => saveSettings({ lektorPanelOn: box.checked }));
    })();

    // [AGENT-EXP] 2026-12-27: odstępy paska lektora od brzegów filmu — osobno dla serwisu z otwartej karty (assets/lektor_bar.js, ODST)
    chrome.tabs.query({ active: true, currentWindow: true }, (tabs) => {
        let host = '';
        try { host = new URL(tabs[0].url).hostname; } catch (e) {}
        const serwis = /(^|\.)(primevideo|amazon)\.com$/.test(host) ? 'Prime' : /(^|\.)netflix\.com$/.test(host) ? 'Nf' : '';
        if (!serwis || !$('barOdstepy')) return;
        $('barOdstepy').style.display = '';
        [['barLewy', 'L'], ['barPrawy', 'R']].forEach(([id, strona]) => {
            const sl = $(id), key = 'lektorBar' + serwis + strona;
            const show = () => { $(id + 'Val').textContent = sl.value + ' px'; };
            chrome.storage.local.get(key, (r) => { sl.value = Number(r && r[key]) || 0; show(); });
            sl.addEventListener('input', () => { show(); saveSettings({ [key]: Number(sl.value) }); });
        });
    });

    // Sklep głosów: katalog 1100+ języków (MMS + Piper) z pobieraniem w aplikacji.
    initLangStore();

    // [AGENT-EXP] 2026-11-21: karta „Napisy z ekranu” usunięta — źródło napisów lektora wynika z listy „Priorytet” w karcie cenzora
    // (cenzorPriority 'live' → primeSubtitleSource 'immersive', inaczej 'both'; synchronizuje background.js).

    // [AGENT-EXP] 2026-11-21: usunięto „Czytaj napisy na żywo z Immersive Translate” (imtrans_texttrack_reader.js) — tor martwy (MAIN world bez chrome.*), dublował dom_content/content/cenzor_main.

    // NA ŻĄDANIE: pobierz całe napisy filmu w BIEŻĄCEJ karcie — dowolna strona z filmem.
    // 1) strona ze wsparciem (YouTube, iQIYI, WeTV, Viki, Bilibili) odpowiada na LOAD_FULL_SUBS;
    // 2) inaczej wstrzykujemy uniwersalny pobieracz (ścieżki napisów odtwarzacza HTML5) — tylko po kliknięciu.
    // [FIX 2026-11-02] 💾 napisy PL → .srt (lektor_bar.js w ramce z filmem składa plik i go pobiera)
    const srtBtn = $('exportSrtBtn');
    // [FIX 2026-11-22] karta bez strony www: przyciski tej karty i tak nic nie zrobią — wyłączamy je z wyjaśnieniem
    function tabCanSubs(t) { return !!(t && t.id != null && /^https?:/.test(t.url || '')); }
    if (srtBtn) chrome.tabs.query({ active: true, currentWindow: true }, (tabs) => {
        if (!tabCanSubs(tabs && tabs[0])) { srtBtn.disabled = true; const st = $('exportSrtStatus'); if (st) st.textContent = 'Otwórz stronę z filmem.'; }
    });
    if (srtBtn) srtBtn.addEventListener('click', () => {
        const st = $('exportSrtStatus');
        chrome.tabs.query({ active: true, currentWindow: true }, (tabs) => {
            const tab = tabs && tabs[0];
            if (!tab || tab.id == null) return;
            // [FIX 2026-11-22] ramki najpierw tylko liczą kwestie, plik pobiera JEDNA (najwięcej gotowych, remis → główna).
            // Nazwa pliku = tytuł karty (ramka z filmem ma zwykle tytuł „YouTube” itp.).
            const done = (r) => {
                if (!st) return;
                if (!(r && r.ok)) { st.textContent = '⛔ Brak całych napisów na tej karcie — najpierw „⬇ Pobierz całe napisy”, plik albo bazy napisów.'; return; }
                // [FIX 2026-11-22] tłumaczenie w toku: plik ma tylko gotowe kwestie — mówimy to wprost
                st.textContent = (r.total && r.total > r.count)
                    ? '⚠ Zapisano ' + r.count + ' z ' + r.total + ' kwestii — reszta jeszcze się tłumaczy. Kliknij ponownie, gdy tłumaczenie się skończy.'
                    : '✓ Zapisano ' + r.count + ' kwestii do pliku .srt (Pobrane).';
            };
            const viaMessage = () => chrome.tabs.sendMessage(tab.id, { action: 'LEKTOR_EXPORT_SRT', title: tab.title || '' }, { frameId: 0 }, (r) => {
                void chrome.runtime.lastError;
                done(r);
            });
            chrome.scripting.executeScript({
                target: { tabId: tab.id, allFrames: true },
                func: () => (window.__lektorBarSrtInfo ? window.__lektorBarSrtInfo() : null)
            }).then((res) => {
                let best = null;
                (res || []).forEach((x) => {
                    const r = x && x.result;
                    if (!r || !r.count) return;
                    if (!best || r.count > best.r.count || (r.count === best.r.count && r.top)) best = { r, frameId: x.frameId };
                });
                if (!best) { done(null); return; }
                return chrome.scripting.executeScript({
                    target: { tabId: tab.id, frameIds: [best.frameId] },
                    func: (title) => (window.__lektorBarSrtExport ? window.__lektorBarSrtExport(title) : null),
                    args: [tab.title || '']
                }).then((res2) => done(res2 && res2[0] && res2[0].result));
            }).catch(() => viaMessage());   // brak dostępu do ramek → stara droga (tylko główna ramka)
        });
    });
    const fullBtn = $('fullSubsBtn');
    const fullStatus = $('fullSubsStatus');
    function fullSet(t) { if (fullStatus) fullStatus.textContent = t; }
    function fullPollMsg(tabId, left) {
        chrome.tabs.sendMessage(tabId, { action: 'FULL_SUBS_STATUS' }, { frameId: 0 }, (r) => {
            if (chrome.runtime.lastError || !r) return;
            if (r.onDemand || r.cues) fullSet(r.status || ('Napisy: ' + r.cues + ' kwestii'));
            if (left > 0 && (r.busy || (r.onDemand && !r.cues))) setTimeout(() => fullPollMsg(tabId, left - 1), 1000);
        });
    }
    function fullPollGeneric(tabId, left) {
        chrome.scripting.executeScript({
            target: { tabId, allFrames: true },
            func: () => (window.__lektorFullSubs ? window.__lektorFullSubs.status() : null)
        }).then((res) => {
            const r = (res || []).map((x) => x && x.result).find((x) => x && x.found);
            if (!r) return;
            fullSet(r.status);
            if (left > 0 && r.busy) setTimeout(() => fullPollGeneric(tabId, left - 1), 1000);
        }).catch(() => {});
    }
    // [AGENT-EXP] 2026-11-06: 🤐 cenzor na dowolnej stronie z filmem — „całe napisy na żądanie” ma od razu
    // wyciszać przekleństwa w dźwięku filmu (wcześniej cenzora na takiej stronie w ogóle nie było).
    // Dokładamy go tylko do ramek, w których jeszcze go nie ma (bez drugiego wczytywania list słów).
    async function ensureCenzor(tabId) {
        const res = await chrome.scripting.executeScript({
            target: { tabId, allFrames: true }, world: 'MAIN', func: () => !!window.__lektorCenzor
        }).catch(() => []);
        const need = (res || []).filter((r) => r && r.result === false).map((r) => r.frameId);
        if (!need.length) return;
        await chrome.scripting.executeScript({ target: { tabId, frameIds: need }, world: 'MAIN', files: ['assets/censor.js', 'assets/pmt_mute_timer.js', 'assets/cenzor_main.js'] }).catch(() => {});   // [FIX 2026-11-21] + model PMT (kolejność jak w manifeście)
        await chrome.scripting.executeScript({ target: { tabId, frameIds: need }, files: ['assets/cenzor_bridge.js'] }).catch(() => {});
    }
    // [FIX 2026-11-22] gotowe pełne napisy z Łowcy (dawniej pytał o nie tylko przycisk 🔍, a „⬇ Pobierz” wcale).
    // Łowca odpowiada, gdy jest na karcie (do 3 s); brak Łowcy → od razu dalej.
    function fullFromLowca(tab) {
        return new Promise((res) => {
            chrome.tabs.sendMessage(tab.id, { action: 'LOWCA_TAKE_BEST' }, (r) => { void chrome.runtime.lastError; res(r && r.found ? r : null); });
        });
    }
    async function fullGeneric(tab) {
        fullSet('Szukam napisów w odtwarzaczu…');
        try {
            await ensureCenzor(tab.id);   // [AGENT-EXP] 2026-11-06
            await chrome.scripting.executeScript({ target: { tabId: tab.id, allFrames: true }, files: ['assets/lektor_bar.js', 'assets/lektor_scheduler.js', 'assets/full_subs_ondemand.js'] });   // [FIX 2026-11-02] + wspólny harmonogram   // [AGENT-EXP] lektor_bar: 📊 pasek
            const res = await chrome.scripting.executeScript({
                target: { tabId: tab.id, allFrames: true },
                func: () => (window.__lektorFullSubs ? window.__lektorFullSubs.start() : { found: false, reason: 'noscript' })
            });
            const results = (res || []).map((x) => x && x.result).filter(Boolean);
            const ok = results.find((x) => x.found);
            if (ok) {
                fullSet(ok.fromMemory
                    ? ('Z pamięci: ' + ok.cues + ' kwestii' + (ok.translating ? ' — tłumaczę na polski…' : ', lektor czyta, 🤐 cenzor wycisza przekleństwa.'))
                    : (ok.translating ? ('Pobrano ' + ok.cues + ' kwestii (' + ok.lang + ') — tłumaczę na polski…') : ('Gotowe — ' + ok.cues + ' kwestii: lektor czyta, 🤐 cenzor wycisza przekleństwa w filmie.')));   // [AGENT-EXP] 2026-11-06: fromMemory — wczytane z pamięci, bez pobierania
                if (ok.translating) fullPollGeneric(tab.id, 600);
                return;
            }
            const anyVideo = results.some((x) => x.reason === 'notracks');
            fullSet(anyVideo
                ? 'Ten odtwarzacz nie udostępnia pliku napisów — lektor czyta w locie (Immersive Translate).'
                : 'Nie widzę filmu na tej stronie. Włącz odtwarzanie i kliknij jeszcze raz.');
        } catch (e) {
            fullSet('Na tej stronie nie da się pobrać napisów (' + ((e && e.message) || e) + ').');
        }
    }
    if (fullBtn) {
        chrome.tabs.query({ active: true, currentWindow: true }, (tabs) => {
            const t = tabs && tabs[0];
            if (!t || !/^https?:/.test(t.url || '')) { fullBtn.disabled = true; fullSet('Otwórz stronę z filmem.'); return; }
            if (/^https?:\/\/([^/]*\.)?netflix\.com\//.test(t.url)) { fullBtn.disabled = true; fullSet('Netflix: lektor bierze napisy z odtwarzacza Netflix — nic dodatkowo nie pobiera.'); return; }
            fullPollMsg(t.id, 0);
        });
        fullBtn.addEventListener('click', () => {
            chrome.tabs.query({ active: true, currentWindow: true }, (tabs) => {
                const t = tabs && tabs[0];
                if (!t) return;
                chrome.storage.local.get(['enabled', 'cenzorOn'], (st) => {
                    // lektor i cenzor wyłączone = nic nie pobieramy (jakby rozszerzenia nie było); [AGENT-EXP] 2026-12-21: + cenzor
                    if (st && st.enabled === false && st.cenzorOn === false) { fullSet('Lektor jest wyłączony — włącz go, żeby pobrać napisy.'); return; }
                    fullSet('Pobieram napisy…');
                    chrome.tabs.sendMessage(t.id, { action: 'LOAD_FULL_SUBS' }, { frameId: 0 }, (r) => {
                        if (chrome.runtime.lastError || !r) {   // brak obsługi na tej stronie → Łowca, potem uniwersalnie
                            fullSet('Sprawdzam napisy złapane przez Łowcę…');
                            fullFromLowca(t).then((b) => {
                                if (b) { fullSet('✓ Z Łowcy: ' + b.cues + ' kwestii' + (b.lang ? ' [' + b.lang + ']' : '') + ' — lektor czyta, 🤐 cenzor wycisza przekleństwa.'); return; }
                                fullGeneric(t);
                            });
                            return;
                        }
                        if (!r.ok) { fullSet(r.error || 'Nie udało się.'); return; }
                        fullPollMsg(t.id, 600);
                    });
                });
            });
        });
    }

    // [FIX 2026-11-22] ↺ Szukaj miejsca napisów od nowa. Lektor (dom_content.js) szuka miejsca napisów SAM przy grającym
    // filmie — Immersive Translate / Kreator, potem wbudowane napisy serwisu. Przycisk zapomina zapamiętane miejsce
    // (mogło być złe albo nieaktualne po zmianie strony) i szuka od razu. Pytanie o Łowcę przeniesione do „⬇ Pobierz”.
    // YouTube i Netflix mają własne skrypty lektora (bez szukania na ekranie) — tam przycisk jest wyłączony.
    const findBtn = $('findSubsBtn');
    const findStatus = $('findSubsStatus');
    const NO_SCREEN_SEARCH = /^https?:\/\/([^/]*\.)?(youtube\.com|netflix\.com)\//;
    if (findBtn) {
        chrome.tabs.query({ active: true, currentWindow: true }, (tabs) => {
            const t = tabs && tabs[0];
            if (!tabCanSubs(t)) { findBtn.disabled = true; if (findStatus) findStatus.textContent = 'Otwórz stronę z filmem.'; return; }
            if (NO_SCREEN_SEARCH.test(t.url)) { findBtn.disabled = true; if (findStatus) findStatus.textContent = 'Ten serwis ma własne źródło napisów lektora — szukanie na ekranie nie jest potrzebne.'; return; }
            if (findStatus) findStatus.textContent = 'Lektor sam szuka napisów na ekranie, gdy film gra. Kliknij, jeśli czyta nie to, co trzeba, albo milczy.';
        });
        findBtn.addEventListener('click', () => {
            chrome.tabs.query({ active: true, currentWindow: true }, (tabs) => {
                const t = tabs && tabs[0];
                if (!tabCanSubs(t)) return;
                if (findStatus) findStatus.textContent = '↺ Zapominam stare miejsce i szukam napisów…';
                chrome.tabs.sendMessage(t.id, { action: 'FIND_SUB_CONTAINER', reset: true }, (r) => {
                    const err = chrome.runtime.lastError;
                    if (!findStatus) return;
                    if (r && r.found) { findStatus.textContent = '✓ Znaleziono (' + (r.where || '') + '). Lektor czyta z tego miejsca.'; return; }
                    if (err && /Receiving end/i.test(err.message || '')) {
                        findStatus.textContent = 'Na tej stronie lektor nie czyta napisów z ekranu — użyj „⬇ Pobierz całe napisy” albo 🎯 w Kreatorze napisów.';
                        return;
                    }
                    findStatus.textContent = 'Stare miejsce zapomniane, napisów teraz nie widać. Włącz film z widocznymi napisami — lektor znajdzie je sam (albo wskaż je 🎯 w Kreatorze).';
                });
            });
        });
    }

    // === AI Subtitle Translator: otwiera sekcję na stronie ustawień ===
    const aitOpenBtn = $('aitOpenBtn');
    if (aitOpenBtn) {
        aitOpenBtn.addEventListener('click', () => {
            chrome.tabs.create({ url: chrome.runtime.getURL('src/options/options.html#ait') });
        });
    }

    // === Test lektora (test_lektora.js) ===
    const testBtn = $('testBtn');
    const testStatus = $('testStatus');
    const testDetail = $('testDetail');
    if (testBtn) {
        testBtn.addEventListener('click', async () => {
            testBtn.disabled = true; testStatus.textContent = '…uruchamiam silnik…'; testDetail.style.display = 'block';
            const w = await testLektora((l) => pokazLinie(testDetail, 'footnote', l));
            testStatus.textContent = { ok: 'działa', warn: 'działa, ale…', err: 'nie działa' }[w.cls];
            pokazLinie(testDetail, 'footnote ' + (w.cls === 'ok' ? 'ok' : 'err'), w.linie);
            testBtn.disabled = false;
        });
    }

    // Stop lektora — przycisk usunięty z popupu (zbitka: suwak + włącz/wyłącz na ekranie)

    // Przełącznik główny
    const toggle = $('enableToggle');
    toggle.checked = !!s.enabled;
    toggle.addEventListener('change', (e) => {
        saveSettings({ enabled: e.target.checked });
        if (!e.target.checked) {
            try { chrome.runtime.sendMessage({ action: 'TTS_CLEAR_BUFFER' }); } catch (err) {}
        }
    });

    // Prędkość (Piper)
    const speedRange = $('speedRange');
    const speedVal = $('speedVal');
    speedRange.value = s.piperSpeed;
    speedVal.textContent = s.piperSpeed.toFixed(1) + 'x';
    speedRange.addEventListener('input', (e) => {
        const v = parseFloat(e.target.value);
        speedVal.textContent = v.toFixed(1) + 'x';
        debouncedSaveSpeed(v);
    });
    const debouncedSaveSpeed = debounce((v) => {
        saveSettings({ piperSpeed: v });
    }, 150);

    // Ducking
    const duckRange = $('duckRange');
    const duckVal = $('duckVal');
    duckRange.value = s.duckLevel;
    duckVal.textContent = s.duckLevel + '%';
    duckRange.addEventListener('input', (e) => {
        const v = parseInt(e.target.value, 10);
        duckVal.textContent = v + '%';
        debouncedSaveDuck(v);
    });
    const debouncedSaveDuck = debounce((v) => {
        saveSettings({ duckLevel: v });
    }, 150);

    // Głośność lektora (natywna — player.volume w offscreen)
    const volumeRange = $('volumeRange');
    const volumeVal = $('volumeVal');
    if (volumeRange && volumeVal) {
        volumeRange.value = s.ttsVolume;
        volumeVal.textContent = s.ttsVolume + '%';
        volumeRange.addEventListener('input', (e) => {
            const v = parseInt(e.target.value, 10);
            volumeVal.textContent = v + '%';
            debouncedSaveVolume(v);
        });
    }
    const debouncedSaveVolume = debounce((v) => {
        saveSettings({ ttsVolume: v });
    }, 150);

    // Przesunięcie lektora względem wideo (subtitleOffsetMs — wspólny klucz z panelem ⚙ na stronie)
    const offsetRange = $('offsetRange');
    const offsetVal = $('offsetVal');
    const showOffset = (v) => {
        offsetVal.textContent = v === 0 ? '0 s' : (v < 0 ? '−' : '+') + (Math.abs(v) / 1000).toFixed(1) + ' s';
    };
    if (offsetRange && offsetVal) {
        offsetRange.value = typeof s.subtitleOffsetMs === 'number' ? s.subtitleOffsetMs : 0;
        showOffset(offsetRange.value);
        offsetRange.addEventListener('input', (e) => {
            const v = parseInt(e.target.value, 10);
            showOffset(v);
            debouncedSaveOffset(v);
        });
    }
    const debouncedSaveOffset = debounce((v) => {
        saveSettings({ subtitleOffsetMs: v });
    }, 150);
    // [FIX 2026-11-21] podgląd napisów cenzora na filmie (cenzor_main.js → previewTick) — do ustawiania przesunięcia
    const offsetPreview = $('offsetPreviewCheck');
    if (offsetPreview) {
        chrome.storage.local.get('cenzorPreview', (r) => { offsetPreview.checked = !!(r && r.cenzorPreview); });
        offsetPreview.addEventListener('change', () => saveSettings({ cenzorPreview: offsetPreview.checked }));
    }

    // Suwak „Nagrywanie / zapas do przodu": 0 = na bieżąco (bez nagrywania),
    // >0 = nagrywanie czystego lektora włączone + zapas syntezy N minut do przodu.
    // Powrót suwaka na 0 kończy nagranie i AUTOMATYCZNIE zapisuje WAV.
    const lookaheadRange = $('lookaheadRange');
    const lookaheadVal = $('lookaheadVal');
    const recDetail = $('recDetail');
    const recLog = $('recLog');
    let recLastView = null;   // [AGENT-EXP] 2026-11-16: ostatni odczyt karty — przeliczamy po ruchu suwaka
    const debouncedSaveLookahead = debounce((v) => {
        saveSettings({ lookaheadMin: v });
    }, 150);
    const showLookahead = (m) => {
        lookaheadVal.textContent = m > 0
            ? (m >= 60 ? (m / 60).toFixed(m % 60 ? 1 : 0) + ' h' : m + ' min') + ' · REC'
            : 'na bieżąco';
    };
    function recControl(m) {
        if (m > 0) {
            chrome.runtime.sendMessage({ action: 'REC_STATUS' }, (st) => {
                // Wykrywanie starego silnika (offscreen z przed wersji z licznikiem wyrazów).
                if (st && st.recording && st.words === undefined) {
                    if (recDetail) recDetail.textContent = '⚠ Nieaktualna wersja silnika — kliknij ⟳ przy „Polski Lektor” w chrome://extensions, potem odśwież strony z filmami.';
                    return;
                }
                if (st && st.recording) {
                    if (recDetail) recDetail.textContent = '● Nagrywanie trwa (' + st.count + ' kwestii, ' + (st.words || 0) + ' wyrazów). Wróć suwakiem na 0, aby zatrzymać (nagranie zostanie zbuforowane).';
                    return;
                }
                chrome.runtime.sendMessage({
                    action: 'REC_START',
                    sessionId: 'rec_' + Date.now(),
                    title: document.title || '',
                    url: 'popup'
                }, (r) => {
                    if (recDetail) {
                        recDetail.textContent = (r && r.ok)
                            ? '● Nagrywam w locie (zapas ' + m + ' min). Wróć suwakiem na 0, aby zatrzymać nagrywanie.'
                            : '✕ Nie udało się rozpocząć nagrywania: ' + ((r && r.error) || 'brak odpowiedzi');
                    }
                });
            });
        } else {
            chrome.runtime.sendMessage({ action: 'REC_STOP' }, (r) => {
                const cnt = (r && r.count) || 0;
                if (!cnt) {
                    if (recDetail) recDetail.textContent = 'Na bieżąco (bez nagrywania).';
                    return;
                }
                // Zatrzymanie NIE eksportuje (koniec z okienkiem „Zapisz plik") — nagranie
                // zostaje zbuforowane w IndexedDB. Zapis: przycisk „⬇ Zapisz nagranie" na
                // stronie. Bufor czyści się sam: nowe nagrywanie go zastępuje, a nagrania
                // starsze niż czas z Ustawień (domyślnie 72 h) są usuwane automatycznie.
                if (recDetail) recDetail.textContent = 'Nagranie (' + cnt + ' kwestii) zbuforowane — zapisz przyciskiem ⬇ na stronie.';
            });
        }
    }
    if (lookaheadRange && lookaheadVal) {
        lookaheadRange.value = s.lookaheadMin;
        showLookahead(s.lookaheadMin);
        lookaheadRange.addEventListener('input', (e) => {
            const m = parseInt(e.target.value, 10);
            showLookahead(m);
            debouncedSaveLookahead(m);
            recRender(recLastView);   // [AGENT-EXP] 2026-11-16: nowy limit od razu na pasku zapasu (bez czekania 2 s)
        });
        // Nagrywanie startuje/kończy się na „puścieniu" suwaka (change), nie na każdym pikselu.
        lookaheadRange.addEventListener('change', (e) => recControl(parseInt(e.target.value, 10)));
        // Auto-wznowienie: suwak stoi w prawo, a nagrywanie nie trwa (np. po restarcie przeglądarki).
        if (s.lookaheadMin > 0) recControl(s.lookaheadMin);
        else recControl(0);
    }

    // === Napisy z pliku (SRT / WebVTT / SBV / ASS / SSA) ===
    const fileSubsInput = $('fileSubsInput');
    const fileSubsBtn = $('fileSubsBtn');
    const fileSubsClear = $('fileSubsClear');
    const fileSubsStatus = $('fileSubsStatus');
    const fileSubsDetail = $('fileSubsDetail');
    const FILE_DETAIL_DEFAULT = 'Napisy z pliku należą do filmu w tej karcie (inne strony ich nie czytają; po powrocie do filmu wracają). Odtwórz film — lektor czyta wg czasu z pliku, suwak nagrywa jak zawsze.';
    const readSubsFile = async (file) => parseSubsFile(await tekstPliku(file));
    // [AGENT-EXP] 2026-10-17: plik należy do filmu w aktywnej karcie (page) — na innej stronie lektor go nie czyta,
    // po powrocie do filmu wraca (pamięć fileSubsMem w background).
    function fileSubsSet(data, cb) {
        chrome.tabs.query({ active: true, currentWindow: true }, (tabs) => {
            const t = tabs && tabs[0];
            chrome.storage.local.set({ fileSubs: Object.assign({}, data, { tabId: t ? t.id : null, page: t ? t.url || '' : '' }) }, cb);
        });
    }
    function refreshFileSubsStatus() {
        chrome.tabs.query({ active: true, currentWindow: true }, (tabs) => { const t = tabs && tabs[0];
          chrome.runtime.sendMessage({ action: 'LEKTOR_FILE_FOR_TAB', tabId: t ? t.id : -1 }, (r) => { void chrome.runtime.lastError;
            const f = r && r.file;
            if (fileSubsStatus && fileSubsDetail) {
                if (f && Array.isArray(f.cues) && f.cues.length) {
                    fileSubsStatus.textContent = f.cues.length + ' kwestii';
                    fileSubsDetail.textContent = '📂 ' + f.name + ' — wczytane dla tego filmu (wrócą, gdy tu wrócisz). Odtwórz film: lektor czyta wg czasu z pliku.';
                } else {
                    fileSubsStatus.textContent = 'brak';
                    fileSubsDetail.textContent = FILE_DETAIL_DEFAULT;
                }
            }
          });
        });
    }
    if (fileSubsBtn && fileSubsInput) {
        fileSubsBtn.addEventListener('click', () => fileSubsInput.click());
        fileSubsInput.addEventListener('change', async (e) => {
            const file = e.target.files && e.target.files[0];
            if (!file || !fileSubsDetail) return;
            try {
                const cues = await readSubsFile(file);
                if (!cues.length) {
                    fileSubsDetail.textContent = '✕ Nie znaleziono kwestii w pliku „' + file.name + '”. Wspierane: SRT, VTT, SBV, ASS/SSA, SUB, SMI, LRC, TTML/DFXP, TXT (linia = kwestia).';
                    return;
                }
                fileSubsSet({ name: file.name, cues: cues, loadedAt: Date.now() }, () => refreshFileSubsStatus());   // [AGENT-EXP] karta
            } catch (err) {
                fileSubsDetail.textContent = '✕ Błąd czytania pliku: ' + ((err && err.message) || err);
            }
            fileSubsInput.value = '';
        });
    }
    // Wczytywanie całego folderu: lista plików z napisami → select → klik wczytuje wybrany.
    const fileSubsFolderInput = $('fileSubsFolderInput');
    const fileSubsFolderBtn = $('fileSubsFolderBtn');
    const fileSubsFileSelect = $('fileSubsFileSelect');
    const SUBS_EXT = /\.(srt|vtt|sbv|ass|ssa|sub|smi|lrc|dfxp|ttml|txt)$/i;
    let folderFiles = [];
    if (fileSubsFolderBtn && fileSubsFolderInput) {
        fileSubsFolderBtn.addEventListener('click', () => fileSubsFolderInput.click());
        fileSubsFolderInput.addEventListener('change', (e) => {
            folderFiles = Array.from(e.target.files || []).filter((f) => SUBS_EXT.test(f.name || ''));
            folderFiles.sort((a, b) => String(a.name).localeCompare(String(b.name)));
            if (!folderFiles.length) {
                if (fileSubsDetail) fileSubsDetail.textContent = '✕ W folderze nie ma plików napisów (SRT/VTT/ASS/SUB/TXT…).';
                if (fileSubsFileSelect) fileSubsFileSelect.style.display = 'none';
                return;
            }
            if (fileSubsFileSelect) {
                fileSubsFileSelect.textContent = '';
                folderFiles.forEach((f, i) => {
                    const o = document.createElement('option');
                    o.value = String(i);
                    o.textContent = (f.webkitRelativePath || f.name) + ' (' + (f.size / 1024).toFixed(1) + ' kB)';
                    fileSubsFileSelect.appendChild(o);
                });
                fileSubsFileSelect.style.display = '';
            }
            if (fileSubsDetail) fileSubsDetail.textContent = '📁 Folder: ' + folderFiles.length + ' plików z napisami — wybierz z listy, kliknij, a lektor wczyta.';
            fileSubsFolderInput.value = '';
        });
    }
    if (fileSubsFileSelect) {
        fileSubsFileSelect.addEventListener('change', async () => {
            const f = folderFiles[+fileSubsFileSelect.value];
            if (!f || !fileSubsDetail) return;
            try {
                fileSubsDetail.textContent = '⏳ Czytam „' + f.name + '”…';
                const cues = await readSubsFile(f);
                if (!cues.length) {
                    fileSubsDetail.textContent = '✕ Nie znaleziono kwestii w pliku „' + f.name + '”.';
                    return;
                }
                fileSubsSet({ name: f.name, cues: cues, loadedAt: Date.now() }, () => refreshFileSubsStatus());   // [AGENT-EXP] karta
            } catch (err) {
                fileSubsDetail.textContent = '✕ Błąd czytania pliku: ' + ((err && err.message) || err);
            }
        });
    }
    if (fileSubsClear) {
        fileSubsClear.addEventListener('click', () => {   // [AGENT-EXP] plik + jego pamięć dla tego filmu
            chrome.tabs.query({ active: true, currentWindow: true }, (tabs) => {
                const t = tabs && tabs[0];
                chrome.runtime.sendMessage({ action: 'LEKTOR_FILE_CLEAR', tabId: t ? t.id : null }, () => { void chrome.runtime.lastError; refreshFileSubsStatus(); });
            });
        });
    }
    refreshFileSubsStatus();

    // === 🌐 Bazy napisów (OpenSubtitles.org/.com, SubDL — src/background/subs_db.js) ===
    // Tytuł zgadywany z karty (og:title / h1 / tytuł strony, SxxEyy). Klik w wynik: polskie → fileSubs od razu,
    // inne → background tłumaczy w tle (od miejsca filmu) i sam wpisuje fileSubs.
    const dbQuery = $('dbQuery'), dbSeason = $('dbSeason'), dbEpisode = $('dbEpisode'), dbLang = $('dbLang');
    const dbSearchBtn = $('dbSearchBtn'), dbResults = $('dbResults'), dbDetail = $('dbDetail'), dbStatus = $('dbStatus');
    let dbTabId = null;
    let dbSearchJob = 0;
    const dbVerifiedCues = new WeakMap();
    function dbGuessTitle(info, url) {
        const raw = [info.og, info.h1, info.title].map((s) => String(s || '').replace(/\s+/g, ' ').trim()).filter(Boolean);
        let all = raw.join(' | ');
        try { all += ' ' + decodeURIComponent(String(url || '')); } catch (e) { /* zły URL */ }
        let season = 0, episode = 0, m;
        if ((m = /\bS(\d{1,2})\s*[ .-]?\s*E(\d{1,3})\b/i.exec(all))) { season = +m[1]; episode = +m[2]; }
        else if ((m = /(?:season|sezon|сезон)\s*(\d{1,2})[^0-9]{1,25}?(?:episode|odcinek|ep\.?|серия)\s*(\d{1,3})/i.exec(all))) { season = +m[1]; episode = +m[2]; }
        else if ((m = /(\d{1,2})\s*(?:season|sezon|сезон)[^0-9]{1,25}?(\d{1,3})\s*(?:episode|odcinek|серия)/i.exec(all))) { season = +m[1]; episode = +m[2]; }
        let t = (raw[0] || '').split(/\s+[|•·]\s+/)[0].split(/\s+[-–—]\s+/)[0];
        t = t.replace(/\bS\d{1,2}\s*E\d{1,3}\b.*$/i, '').replace(/(?:season|sezon|сезон)\s*\d+.*$/i, '')
            .replace(/\((?:19|20)\d{2}\)|\b(?:19|20)\d{2}\b/g, '')
            .replace(/\b(?:watch|online|free|full movie|hd|1080p|720p|oglądaj|ogladaj|za darmo|lektor|napisy|cda)\b/gi, '')
            .replace(/смотреть|онлайн|бесплатно|в хорошем качестве/gi, '')
            .replace(/[[\]()]/g, ' ').replace(/\s+/g, ' ').replace(/^[\s:–-]+|[\s:–-]+$/g, '').trim();
        return { title: t.slice(0, 80), season, episode };
    }
    function dbGuessFromTab() {
        chrome.tabs.query({ active: true, currentWindow: true }, async (tabs) => {
            const tab = tabs && tabs[0];
            if (!tab || !dbQuery) return;
            dbTabId = tab.id;
            if (dbQuery.value) return;
            let info = { title: tab.title || '', og: '', h1: '' };
            try {
                const [r] = await chrome.scripting.executeScript({
                    target: { tabId: tab.id },
                    func: () => {
                        const m = document.querySelector('meta[property="og:title"]');
                        const h = document.querySelector('h1');
                        return { title: document.title, og: m ? m.content : '', h1: h ? h.textContent : '' };
                    }
                });
                if (r && r.result) info = r.result;
            } catch (e) { /* strona systemowa — zostaje tytuł karty */ }
            const g = dbGuessTitle(info, tab.url);
            dbQuery.value = g.title;
            if (g.season) dbSeason.value = g.season;
            if (g.episode) dbEpisode.value = g.episode;
        });
    }
    function dbUseCues(it, cues) {
        const name = (it.title || it.release) + ' [' + (it.lang || '?') + ']';
        chrome.runtime.sendMessage({ action: 'SUBSDB_PREPARE', tabId: dbTabId }, () => { void chrome.runtime.lastError; });
        if (MLi18n.isTgt(it.lang)) {
            fileSubsSet({ name: '🌐 ' + name, cues, loadedAt: Date.now() }, () => refreshFileSubsStatus());   // [AGENT-EXP] karta
            dbDetail.textContent = '✅ Wczytano ' + cues.length + ' kwestii (' + it.providerName + '). Gdy lektor się spieszy lub spóźnia — użyj „Przesunięcie napisów”, albo wybierz inne wydanie.';
        } else {
            chrome.runtime.sendMessage({ action: 'SUBSDB_TRANSLATE', tabId: dbTabId, name, lang: it.lang || 'auto', cues }, () => { void chrome.runtime.lastError; });
            dbDetail.textContent = '🌐 Tłumaczę ' + cues.length + ' kwestii na polski (od miejsca filmu) — lektor zacznie czytać po pierwszej paczce. Popup można zamknąć.';
        }
    }
    function dbLoad(it) {
        const verified = dbVerifiedCues.get(it);
        if (verified) { dbUseCues(it, verified); return; }
        dbDetail.textContent = '⏳ Pobieram: ' + (it.release || it.title);
        chrome.runtime.sendMessage({ action: 'SUBSDB_GET', item: it }, (r) => {
            const runtimeError = chrome.runtime.lastError;
            if (runtimeError || !r || !r.ok) { dbDetail.textContent = '✕ ' + ((r && r.error) || (runtimeError && runtimeError.message) || 'błąd pobierania'); return; }
            const cues = parseSubsFile(r.text);
            if (!cues.length) { dbDetail.textContent = '✕ Nie odczytałem kwestii z tego pliku — wybierz inny wynik.'; return; }
            dbUseCues(it, cues);
        });
    }
    function dbRender(r) {
        dbResults.textContent = '';
        r.items.forEach((it) => {
            const row = document.createElement('div');
            row.className = 'db-row';   // [VOX] wygląd i podświetlenie w popup.css
            const lang = document.createElement('b');
            lang.textContent = '[' + (it.lang || '?').toUpperCase() + '] ';
            lang.className = MLi18n.isTgt(it.lang) ? 'lang-pl' : 'lang-x';
            row.appendChild(lang);
            row.appendChild(document.createTextNode(it.title || '?'));
            const sub = document.createElement('div');
            sub.className = 'meta';
            sub.textContent = it.providerName + (it.downloads ? ' · ⬇ ' + it.downloads : '') + (it.hi ? ' · dla niesłyszących' : '') + ' · ' + (it.release || '');
            row.appendChild(sub);
            row.title = it.release || '';
            row.addEventListener('click', () => dbLoad(it));
            dbResults.appendChild(row);
        });
        dbResults.style.display = r.items.length ? '' : 'none';
    }
    function dbSearch() {
        const job = ++dbSearchJob;
        const query = dbQuery.value.trim();
        if (!query) { dbDetail.textContent = 'Wpisz tytuł filmu lub serialu.'; return; }
        dbDetail.textContent = '⏳ Szukam w bazach…';
        dbStatus.textContent = '';
        dbResults.style.display = 'none';
        chrome.runtime.sendMessage({
            action: 'SUBSDB_SEARCH',
            query: { query, season: +dbSeason.value || 0, episode: +dbEpisode.value || 0, langs: dbLang.value.split(',') }
        }, (r) => {
            const runtimeError = chrome.runtime.lastError;
            if (job !== dbSearchJob) return;
            if (runtimeError || !r || !r.ok) { dbDetail.textContent = '✕ ' + ((r && r.error) || (runtimeError && runtimeError.message) || 'brak odpowiedzi'); return; }
            const err = r.errors && r.errors.length ? ' Błędy: ' + r.errors.join('; ') + '.' : '';
            if (!r.items.length) { dbDetail.textContent = 'Nic nie znaleziono. Spróbuj tytułu oryginalnego (angielskiego) albo bez sezonu/odcinka.' + err; return; }
            const bestByProvider = new Map();
            r.items.forEach((it) => { if (!bestByProvider.has(it.provider)) bestByProvider.set(it.provider, it); });
            const candidates = Array.from(bestByProvider.values());
            dbStatus.textContent = 'sprawdzam 0/' + candidates.length;
            dbDetail.textContent = '⏳ Sprawdzam pliki napisów — wyniki pojawią się dopiero po odczytaniu kwestii…';
            let checkedCount = 0;
            Promise.all(candidates.map((it) => new Promise((resolve) => {
                const finish = (result) => {
                    checkedCount++;
                    if (job === dbSearchJob) dbStatus.textContent = 'sprawdzam ' + checkedCount + '/' + candidates.length;
                    resolve(result);
                };
                chrome.runtime.sendMessage({ action: 'SUBSDB_GET', item: it }, (result) => {
                    const getError = chrome.runtime.lastError;
                    if (getError || !result || !result.ok) {
                        finish({ item: it, error: (result && result.error) || (getError && getError.message) || 'błąd pobierania' });
                        return;
                    }
                    try {
                        const cues = parseSubsFile(result.text);
                        if (!cues.length) { finish({ item: it, error: 'nie znaleziono czytelnych kwestii' }); return; }
                        dbVerifiedCues.set(it, cues);
                        finish({ item: it, cues });
                    } catch (e) {
                        finish({ item: it, error: (e && e.message) || 'nie udało się odczytać pliku' });
                    }
                });
            }))).then((checked) => {
                if (job !== dbSearchJob) return;
                const found = checked.filter((x) => x.cues);
                const failed = checked.length - found.length;
                dbStatus.textContent = found.length ? found.length + ' odnalezion.' : 'brak czytelnych napisów';
                if (found.length) dbRender({ items: found.map((x) => x.item) });
                dbDetail.textContent = found.length
                    ? 'Odnaleziono ' + found.length + ' działając' + (found.length === 1 ? 'y plik napisów' : 'e pliki napisów') + ' (sprawdzono po jednym najlepszym wyniku z ' + candidates.length + ' baz)' + (failed ? '; pominięto ' + failed + ' niedziałając' + (failed === 1 ? 'y plik' : 'e pliki') : '') + '. Kliknij wynik, żeby wczytać napisy do lektora.' + err
                    : 'Nie znaleziono czytelnego pliku napisów w sprawdzonych bazach (' + candidates.length + ').' + (failed ? ' Pliki pobrane, ale niedostępne lub bez rozpoznawalnych kwestii: ' + checked.map((x) => x.error).join('; ') + '.' : '') + err;
            }).catch((e) => {
                if (job !== dbSearchJob) return;
                dbStatus.textContent = 'błąd sprawdzania';
                dbDetail.textContent = '✕ Nie udało się sprawdzić plików napisów: ' + ((e && e.message) || e);
            });
        });
    }
    if (dbSearchBtn && dbQuery) {
        dbSearchBtn.addEventListener('click', dbSearch);
        dbQuery.addEventListener('keydown', (e) => { if (e.key === 'Enter') dbSearch(); });
        dbGuessFromTab();
        // Postęp tłumaczenia w tle
        const dbShowState = (s) => { if (s && s.total && dbStatus) dbStatus.textContent = s.done >= s.total ? '✅ przetłumaczone' : 'tłumaczę ' + Math.round((s.done / s.total) * 100) + '%'; };
        chrome.storage.session.get('subsDbState').then((r) => dbShowState(r && r.subsDbState)).catch(() => {});
        chrome.storage.onChanged.addListener((ch, area) => {
            if (area === 'session' && ch.subsDbState) dbShowState(ch.subsDbState.newValue);
            if (area === 'local' && ch.fileSubs) refreshFileSubsStatus();
        });
    }

    // Żywy wskaźnik statystyk — czyta telemetrię TEJ platformy, na której jest aktywna karta.
    // Netflix: pełne statystyki od aktualnej klatki. YouTube/Prime/iQ: na ile się da (bez „do przodu").
    const recPlatFromUrl = (url) => {
        if (!url) return null;
        if (/netflix\.com/i.test(url)) return 'netflix';
        if (/youtube\.com|youtu\.be/i.test(url)) return 'youtube';
        if (/primevideo\.com|amazon\.com|iqiyi?\.com|iq\.com|dailymotion\.com|dai\.ly|rumble\.com|viki\.com|wetv\.vip|bilibili\.(?:com|tv)|hbomax\.com|max\.com/i.test(url)) return 'dom';
        return null;
    };
    // [AGENT-EXP] 2026-11-16: karta „Nagrywanie / zapas do przodu” — TRZY liczby zamiast ściany tekstu:
    //   GDZIE JESTEM (07:54) · ILE MAM ZAPASU (2:31 z 7:00) · ILE BRAKUJE (4:29), pod spodem same zdania z bufora.
    // Dane: pasek lektora na stronie (`LEKTOR_BAR_SNAP` — klucze NAGRANEGO dźwięku z pamięci lektora), a gdy
    // strona nie odpowiada (brak paska / brak kwestii) — telemetria `__recTelemetry_*` (co lektor zamówił do przodu).
    const recPos = document.getElementById('recPos');
    const recPosCap = document.getElementById('recPosCap');
    const recBuf = document.getElementById('recBuf');
    const recBufCap = document.getElementById('recBufCap');
    const recMeter = document.getElementById('recMeter');
    const recMeterFill = document.getElementById('recMeterFill');
    const recGap = document.getElementById('recGap');
    const recListCap = document.getElementById('recListCap');
    const recAhead = document.getElementById('recAhead');
    const recDiag = document.getElementById('recDiag');
    const recClock = (ms) => {
        const s = Math.max(0, Math.round((Number(ms) || 0) / 1000));
        const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), q = s % 60;
        const p = (n) => String(n).padStart(2, '0');
        return (h ? h + ':' + p(m) : String(m)) + ':' + p(q);
    };
    const recText = (el, txt) => { if (el && el.textContent !== txt) el.textContent = txt; };
    const recEscape = (t) => String(t == null ? '' : t).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
    // [FIX 2026-11-22] najpierw główna ramka; gdy milczy — każda ramka z listą kwestii (film w iframe)
    const recAskFrame = (tabId, msg, opts) => new Promise((resolve) => {
        try {
            const cb = (r) => { void chrome.runtime.lastError; resolve(r && r.nowMs != null ? r : null); };
            if (opts) chrome.tabs.sendMessage(tabId, msg, opts, cb); else chrome.tabs.sendMessage(tabId, msg, cb);
        } catch (e) { resolve(null); }
    });
    const recAskPage = async (tabId) => (await recAskFrame(tabId, { action: 'LEKTOR_BAR_SNAP' }, { frameId: 0 }))
        || recAskFrame(tabId, { action: 'LEKTOR_BAR_SNAP', anyFrame: true });
    const recReadSession = (key) => new Promise((resolve) => {
        try { chrome.storage.session.get(key, (x) => resolve((x && x[key]) || null)); } catch (e) { resolve(null); }
    });
    const recReadStatus = () => new Promise((resolve) => {
        try { chrome.runtime.sendMessage({ action: 'REC_STATUS' }, (r) => { void chrome.runtime.lastError; resolve(r || null); }); } catch (e) { resolve(null); }
    });

    // Jedno miejsce rysowania karty. view = {nowMs, durMs, bufMs, aheadN, ready, total, noTranslate, live, source, cues[]}
    function recRender(view) {
        const limitMin = lookaheadRange ? (parseInt(lookaheadRange.value, 10) || 0) : 0;
        const limitMs = limitMin * 60000;
        const now = view ? Math.max(0, Number(view.nowMs) || 0) : 0;
        const dur = view ? Math.max(0, Number(view.durMs) || 0) : 0;
        const buf = view ? Math.max(0, Number(view.bufMs) || 0) : 0;
        recText(recPos, view && view.nowMs != null ? recClock(now) : '—');
        recText(recPosCap, dur > 0 ? 'z ' + recClock(dur) : 'pozycja w filmie');
        if (limitMin > 0) {
            recText(recBuf, view ? recClock(Math.min(buf, limitMs)) : '—');
            recText(recBufCap, 'zapas · limit ' + limitMin + ' min');
            const pct = Math.round(Math.min(1, buf / limitMs) * 100);
            if (recMeterFill) recMeterFill.style.width = pct + '%';
            if (recMeter) recMeter.className = 'rec-meter' + (pct >= 90 ? '' : (pct >= 40 ? ' low' : ' empty'));
            if (!view) recText(recGap, '—');
            else {
                const b = [buf >= limitMs - 1000 ? 'zapas pełny ✓' : 'brakuje ' + recClock(limitMs - buf) + ' do pełnego zapasu'];
                if (dur > 0) b.push('do końca ' + recClock(Math.max(0, dur - now)));
                recText(recGap, b.join(' · '));
            }
        } else {
            recText(recBuf, '—');
            recText(recBufCap, 'na bieżąco');
            if (recMeterFill) recMeterFill.style.width = '0%';
            if (recMeter) recMeter.className = 'rec-meter empty';
            recText(recGap, 'Na bieżąco — bez zapasu. Suwak w prawo = nagrywanie do przodu.');
        }
        // Same zdania z bufora — bez „⚙ matcha-web-czas”, bez liczenia wyrazów.
        const cues = (view && Array.isArray(view.cues)) ? view.cues : [];
        recText(recListCap, view && view.noTranslate ? 'W buforze — napisy gotowe' : 'W buforze — przetłumaczone zdania');
        if (recAhead) {
            if (!cues.length) {
                recAhead.innerHTML = '<li class="rec-empty">'
                    + (view && view.live ? 'czytam z ekranu — dalszych zdań nie znam'
                        : (limitMin > 0 ? 'silnik nie ma jeszcze nic do przodu' : 'brak zapasu'))
                    + '</li>';
            } else {
                recAhead.innerHTML = cues.map((c) => '<li><time>' + recClock(c.atMs) + '</time><span>' + recEscape(c.text) + '</span></li>').join('');
            }
        }
    }

    let recBusy = false;
    setInterval(async () => {
        const tEl = document.getElementById('recTelemetry');
        const logEl = document.getElementById('recLog');
        if ((!recPos && !tEl && !logEl) || recBusy) return;
        recBusy = true;
        try {
            const tabs = await chrome.tabs.query({ active: true, currentWindow: true });
            const tab = tabs && tabs[0];
            const plat = recPlatFromUrl(tab && tab.url);
            if (!plat) {
                recLastView = null;
                recRender(null);
                recText(tEl, 'Otwórz film na Netflix / YouTube / Prime…, aby zobaczyć zapas.');
                recText(logEl, '—');
                return;
            }
            let view = await recAskPage(tab.id);
            let tel = null;
            if (!view) {   // strona nie ma paska (albo nie zna jeszcze kwestii) — bierzemy telemetrię
                tel = await recReadSession('__recTelemetry_' + plat);
                if (tel && Date.now() - (tel.ts || 0) > 10000) tel = null;
                if (tel && tel.nowMs != null) {
                    view = {
                        nowMs: tel.nowMs, durMs: tel.durMs, bufMs: tel.aheadMs, aheadN: 0,
                        ready: tel.aheadWords, total: tel.total, noTranslate: false,
                        live: !!tel.live, source: tel.activeSource || '', cues: Array.isArray(tel.ahead) ? tel.ahead : []
                    };
                }
            }
            recLastView = view;
            recRender(view);
            if (tEl) {
                if (!view) recText(tEl, 'Odtwórz film — wtedy policzę pozycję i zapas.');
                else {
                    const b = [];
                    b.push(view.live ? 'czytam z ekranu (na żywo)' : 'źródło: ' + (view.source || '—'));
                    b.push('kwestie: ' + (view.total || 0));
                    if (view.total) b.push('z tekstem: ' + (view.ready || 0));
                    if (tel && tel.onScreen) b.push('na ekranie: „' + String(tel.onScreen).slice(0, 40) + '”');
                    recText(tEl, b.join(' · '));
                }
            }
            // Logi silnika tylko po rozwinięciu „Diagnostyka” — wcześniej zaśmiecały kartę.
            if (logEl && recDiag && recDiag.open) {
                const rec = Array.isArray(tel && tel.recent) ? tel.recent : [];
                const base = rec.length ? rec.map((r) => '• „' + String(r.t || '').slice(0, 40) + '” — ' + (r.w || 0) + ' wyrazów').join('\n') : '';
                let extra = '';
                try {
                    const [d1, d2] = await Promise.all([chrome.storage.local.get('__offscreenError'), chrome.storage.session.get('__offscreenLog')]);
                    const d = Object.assign({}, d1, d2);
                    const lg = [];
                    if (d && d.__offscreenError) lg.push('⛔ SILNIK: ' + String(d.__offscreenError.msg || '').slice(0, 140));
                    for (const e of ((d && Array.isArray(d.__offscreenLog)) ? d.__offscreenLog.slice(-4) : [])) lg.push('⚙ ' + (e.tag || '?') + ': ' + String(e.msg || '').slice(0, 90));
                    extra = lg.join('\n');
                } catch (e) {}
                recText(logEl, [base, extra].filter(Boolean).join('\n') || '—');
            }
            // Stan nagrywania — jedna krótka linia (szczegóły i błędy silnika siedzą wyżej).
            const st = await recReadStatus();
            if (recDetail && st && st.recording) {
                recText(recDetail, st.words === undefined
                    ? '⚠ Nieaktualna wersja silnika nagrywania — ⟳ przy „Polski Lektor” w chrome://extensions i odśwież stronę.'
                    : '● nagrywam · ' + (st.words || 0) + ' wyrazów · ' + (st.count || 0) + ' kwestii');
            }
        } catch (e) {
        } finally {
            recBusy = false;
        }
    }, 2000);
}

// ===== 🌐 Języki świata — katalog + pobieranie głosów (MMS + Piper) =====
// Katalog: sherpa/merged_models.json (w paczce rozszerzenia). Pobieranie z
// HuggingFace (host_permissions w manifest.json):
//  - MMS (Meta MMS-TTS, ~1100 języków): <url>/model.onnx + <url>/tokens.txt,
//  - Piper: lustrzane repo https://huggingface.co/csukuangfj/<id> →
//    <skrót>.onnx + tokens.txt + .onnx.json (bez rozpakowywania tar.bz2).
// Pliki trafiają do IndexedDB ('lektorVoices') pod kluczami '<id>/…' — ten sam
// format co mechanizm „Własny głos”, więc worker czyta je bez zmian.
const LANG_STORE = {
    catalogPath: 'sherpa/merged_models.json',
    piperMirror: 'https://huggingface.co/csukuangfj/',
    catalog: null,
    customList: [],            // głosy już zapisane w IndexedDB (lista „Własny głos”)
    filter: { q: '', region: 'all', type: 'all' },
    busy: {}
};

// Normalizacja merged_models.json → lista { id, type, name, iso, country, region, sizeMb, url }
function langNormalizeCatalog(json) {
    const out = [];
    for (const key of Object.keys(json || {})) {
        const m = json[key] || {};
        const lang = (Array.isArray(m.language) && m.language[0]) || {};
        const id = String(m.id || key);
        const url = String(m.url || '');
        const isMms = /huggingface\.co/.test(url) && /mms/i.test(key);
        const isPiper = /\/vits-piper-/.test(url) || /^piper-/.test(id) || /^vits-piper-/.test(id);
        // Coqui (sherpa: model.onnx + tokens.txt + config.json = *.onnx.json) i
        // kantoński (vits-cantonese-hf-…): lustra csukuangfj z luźnymi plikami.
        // Pozostałe VITS (mimic3/melo/icefall/zh-fs/ljs/vctk) — repo gated (401).
        const isCoqui = /^coqui-/.test(id);
        const isCantonese = id === 'cantonese-fs-xiaomaiiwn';
        let type = String(m.model_type || 'vits');
        let dl = false;
        if (isMms) { type = 'mms'; dl = true; }
        else if (isPiper) { type = 'piper'; dl = true; }
        else if (isCoqui) { type = 'coqui'; dl = true; }
        else if (isCantonese) { type = 'cantonese'; dl = true; }
        const entry = {
            id: id,
            type: type,
            dl: dl,
            voice: langVoiceName(m, url, type),   // [AGENT-EXP] 2026-10-24: nazwa lektora (np. meski_wg_glos, mai_female)
            name: String(lang['Language Name'] || lang.language_name || key),
            iso: String(lang['Iso Code'] || lang.lang_code || ''),
            country: String(lang['Country'] || lang.country || ''),
            region: String(m.Region || '—'),
            sizeMb: Number(m.filesize_mb) || 0,
            url: url
        };
        if (entry.dl) out.push(entry);
    }
    out.sort((a, b) => a.name.localeCompare(b.name, 'pl'));
    return out;
}
// [AGENT-EXP] 2026-10-24: nazwa lektora z katalogu. Piper: z nazwy paczki (vits-piper-pl_PL-meski_wg_glos-medium →
// „meski_wg_glos (medium)”), bo pole name bywa samą jakością („medium”). Coqui: name (mai_female). MMS: brak.
function langVoiceName(m, url, type) {
    const q = String(m.quality || '');
    if (type === 'piper') {
        const r = /\/vits-piper-[a-z]{2,3}(?:_[A-Za-z]{2})?-(.+?)\.tar\.bz2$/.exec(url);
        let v = r ? r[1] : String(m.name || '');
        if (q && v.endsWith('-' + q)) v = v.slice(0, -q.length - 1);
        return v + (q && q !== 'unknown' ? ' (' + q + ')' : '');
    }
    if (type === 'mms') return '';
    const n = String(m.name || '');
    return n && n !== q ? n : '';
}
// [AGENT-EXP] 2026-10-24: 🌐 Matcha-TTS-PL-Edge-v2 (liczony w przeglądarce, matcha_web/) — pobieranie z HuggingFace do
// pamięci rozszerzenia (klucze 'matcha/<głos>/<plik>'); worker czyta stamtąd, gdy modelu nie ma w paczce.
const MATCHA_REPO = 'https://huggingface.co/machinekind/Matcha-TTS-PL-Edge-v2/resolve/main/';
const MATCHA_REPO_V1 = 'https://huggingface.co/machinekind/Matcha-TTS-PL-Edge/resolve/main/';   // [AGENT-EXP] 2026-11-25: głosy _3
const MATCHA_REPO_PL = 'https://huggingface.co/machinekind/Matcha-TTS-PL/resolve/main/';   // [AGENT-EXP] 2026-11-25: głosy _1 (jeden plik)
const matchaRepoName = (e) => e.pliki ? e.url.split('/').slice(3, 5).join('/') : 'machinekind/' + (e.full ? 'Matcha-TTS-PL' : e.det ? 'Matcha-TTS-PL-Edge' : 'Matcha-TTS-PL-Edge-v2');
const MATCHA_FILES = ['voices.json', 'encoder_sdp_int8.onnx', 'decoder_t4_int8.onnx', 'vocoder.onnx'];   // [AGENT-EXP] 2026-10-24: INT8 osobno od F32 (~27 MB)
const MATCHA_STORE = [   // [AGENT-EXP] 2026-12-06: bez starszych głosów _1 i _2
    // [AGENT-EXP] 2026-11-25: głosy _3 (repo Matcha-TTS-PL-Edge, 2026-11-23) — zwykły koder (det), bez stochastycznego rytmu
    { id: 'matcha-male_voxcpm_4', mv: 'male_voxcpm_4', voice: 'Matcha 🌐 męski 4 — INT8 (male_voxcpm_4)', det: true, sizeMb: 28, url: MATCHA_REPO_V1 + 'male_voxcpm_4/' }, // [AGENT-EXP] 2026-11-29: female_voxcpm_3 przemianowany w repo na male_voxcpm_4
    { id: 'matcha-male_voxcpm_3', mv: 'male_voxcpm_3', voice: 'Matcha 🌐 męski 3 — INT8 (male_voxcpm_3)', det: true, sizeMb: 28, url: MATCHA_REPO_V1 + 'male_voxcpm_3/' },
    // [AGENT-EXP] 2026-11-25: głosy _1 (repo Matcha-TTS-PL, onnx/) — jeden plik matcha_pl_t4.onnx (koder + dekoder + duży wokoder
    // HiFi-GAN V1), ~140 MB, liczony na procesorze; bez wariantów INT8/F32
    // [AGENT-EXP] 2026-11-25: _3 w pełnej wersji z Matcha-TTS-PL (jeden plik, ~88 MB) — osobna pamięć '<głos>_pelny', obok lekkiej Edge
    { id: 'matcha-male_voxcpm_3_pelny', mv: 'male_voxcpm_3_pelny', voice: 'Matcha 🌐 męski 3 pełny — jeden plik (male_voxcpm_3, Matcha-TTS-PL)', full: true, sizeMb: 88, url: MATCHA_REPO_PL + 'onnx/male_voxcpm_3/' },
    { id: 'matcha-male_voxcpm_4_pelny', mv: 'male_voxcpm_4_pelny', voice: 'Matcha 🌐 męski 4 pełny — jeden plik (male_voxcpm_4, Matcha-TTS-PL)', full: true, sizeMb: 88, url: MATCHA_REPO_PL + 'onnx/male_voxcpm_4/' } // [AGENT-EXP] 2026-11-29: female_voxcpm_3 przemianowany w repo na male_voxcpm_4
    // [AGENT-EXP] 2026-12-18: usunięty z „Języków świata” wpis 'michalmatcha PL' (na prośbę użytkownika); michalmatcha 2 zostaje
    , { id: 'matcha-michalmatcha2', mv: 'michalmatcha2', voice: 'Matcha 🌐 michalmatcha2 PL — INT8 (michalmatcha2, buteleczka23)', lbl: 'michalmatcha 2 PL', det: true, noInt8: true, sizeMb: 88, url: 'https://huggingface.co/buteleczka23/glosy-lektorow/resolve/main/michalmatcha2/' } // [AGENT-EXP] 2026-12-16: tylko F32
].map((e) => Object.assign({ type: 'matcha', dl: true, name: 'Polish', iso: 'pl', country: 'PL', region: 'Europe', sizeMb: 27, url: MATCHA_REPO + e.mv + '/' }, e))
    // [AGENT-EXP] 2026-12-26: inne języki (matcha_web/jezyki.js) — układ „jeden plik”; wokoder Vocos dociąga engine.js przy pierwszym czytaniu
    .concat(Object.entries(GLOSY_JEZYKOW).map(([mv, g]) => ({ type: 'matcha', dl: true, full: true, name: g.name, iso: g.lang, country: '', region: ['zh', 'fa', 'ur', 'ja', 'vi'].includes(g.lang) ? 'Asia' : g.lang === 'ak' ? 'Africa' : 'Europe',
        id: 'matcha-' + mv, mv, lbl: g.name + ' — ' + g.nazwa, voice: 'Matcha 🌐 ' + g.nazwa, sizeMb: g.mb, url: g.url, pliki: g.pliki })));
// [AGENT-EXP] 2026-10-24: w „Językach świata” dwie pozycje na głos: INT8 (wariant 'kombi') i F32 (wariant 'cpu_fp32',
// wszystko na procesorze), ok. 85 MB. Pliki obok INT8 ('matcha/<głos>/encoder_sdp.onnx' itd.), znacznik '_ok32'.
// voices.json i wokoder są wspólne: F32 dociąga je, gdy ich brak (działa bez INT8), kasowanie zostawia je drugiemu.
// Pobranie wariantu od razu go włącza; przy dwóch dostępnych przełącza „Włącz” (lista w popupie usunięta 2026-11-02).
// [AGENT-EXP] 2026-12-26: Kokoro, Kitten, MeloTTS i Africa TTS — jeden wiersz na model i język; ⬇ pobiera i od razu włącza pierwszy głos, resztę wybiera się z listy głosów
const JEZ_EN = new Intl.DisplayNames(['en'], { type: 'language' });
const KOKORO_STORE = Object.entries(GLOSY_KOKORO).filter(([id, g], i, w) => w.findIndex(([x, y]) => y.lang === g.lang && plikiKokoro('web:' + x).at(-1)[0] === plikiKokoro('web:' + id).at(-1)[0] && x.split('/')[0] === id.split('/')[0] && (g.silnik !== 'africa' || y.jez === g.jez)) === i)
    .map(([id, g]) => ({ type: 'kokoro', dl: true, id: 'kokoro-' + id, glos: 'web:' + id, voice: g.nazwa.split(' — ')[0] + ' 🌐', name: g.silnik === 'africa' ? g.nazwa.split(' — ')[1] : JEZ_EN.of(g.lang), iso: g.lang, country: '',
        region: g.silnik === 'africa' || g.lang === 'sw' ? 'Africa' : ['zh', 'ja', 'ko', 'hi'].includes(g.lang) ? 'Asia' : 'Europe', sizeMb: Math.round(plikiKokoro('web:' + id).reduce((s, x) => s + x[1], 0) / 1e6) }));
async function kokoroWlacz(entry) {
    LANG_STORE.busy[entry.id] = true;
    langRender();
    let t = '';
    try {
        await pobierzWszystkie(plikiKokoro(entry.glos), { onProg: (n, razem) => { const s = '⬇ „' + entry.voice + '”: ' + fmtBytes(n) + ' / ' + fmtBytes(razem) + '…'; if (s !== t) langStatus(t = s); } });
        await chrome.storage.local.set({ ttsEngine: 'kokoro', kokoroVoice: entry.glos });
        t = '✓ „' + entry.voice + '” pobrany i włączony. Inne głosy tego modelu są na liście głosów wyżej.';
    } catch (e) { t = '⛔ Pobieranie nieudane: ' + ((e && e.message) || e); }
    delete LANG_STORE.busy[entry.id];
    langRender();
    langStatus(t);
}
const MATCHA_SHARED = ['voices.json', 'vocoder.onnx'];
const MATCHA_F32_FILES = ['voices.json', 'vocoder.onnx', 'encoder_sdp.onnx', 'decoder_t4.onnx'];
const MATCHA_F32_STORE = MATCHA_STORE.filter((e) => !e.full).map((e) => Object.assign({}, e, { id: e.id + '-f32', f32: true, sizeMb: e.det ? 88 : 89,
    voice: e.voice.replace(' — INT8 (', ' — F32 (') }));
// [AGENT-EXP] 2026-11-25: zwykły koder (det) — ten sam układ plików, encoder_int8.onnx / encoder.onnx zamiast encoder_sdp*
const MATCHA_DET_FILES = ['voices.json', 'encoder_int8.onnx', 'decoder_t4_int8.onnx', 'vocoder.onnx'];
const MATCHA_DET_F32_FILES = ['voices.json', 'vocoder.onnx', 'encoder.onnx', 'decoder_t4.onnx'];
const MATCHA_FULL_FILES = ['voices.json', 'matcha_pl_t4.onnx'];   // [AGENT-EXP] 2026-11-25
const matchaFiles = (entry) => entry.pliki ? Object.keys(entry.pliki) : entry.full ? MATCHA_FULL_FILES : entry.det ? (entry.f32 ? MATCHA_DET_F32_FILES : MATCHA_DET_FILES) : (entry.f32 ? MATCHA_F32_FILES : MATCHA_FILES);
// [AGENT-EXP] 2026-11-25: głosy Matcha spoza katalogu, wczytane z folderu — zapamiętane w 'matchaImported' [{ mv, det }],
// dopisywane do katalogu (🗑 / Włącz w „Języki świata”) i do listy głosów lektora.
function matchaAddExtra(mv, det, full) {
    if (!mv || MATCHA_STORE.some((e) => e.mv === mv)) return;
    const e = { type: 'matcha', dl: true, name: 'Polish', iso: 'pl', country: 'PL', region: 'Europe', sizeMb: full ? 140 : 28, url: (det ? MATCHA_REPO_V1 : MATCHA_REPO) + mv + '/',
        id: 'matcha-' + mv, mv, det: !!det, full: !!full, extra: true, voice: 'Matcha 🌐 ' + mv + (full ? ' — jeden plik (z folderu)' : ' — INT8 (z folderu)') };
    MATCHA_STORE.push(e);
    if (!full) MATCHA_F32_STORE.push(Object.assign({}, e, { id: e.id + '-f32', f32: true, sizeMb: 88, voice: e.voice.replace(' — INT8 (', ' — F32 (') }));
}
try { chrome.storage.local.get('matchaImported', (r) => { for (const x of (r && r.matchaImported) || []) matchaAddExtra(x.mv, x.det, x.full); }); } catch (e) {}
const matchaOkKey = (entry) => 'matcha/' + entry.mv + '/' + (entry.f32 ? '_ok32' : '_ok');
const matchaOtherOkKey = (entry) => 'matcha/' + entry.mv + '/' + (entry.f32 ? '_ok' : '_ok32');
function matchaSetTryb(t) {
    LANG_STORE.matchaTryb = t;
    return new Promise((res) => chrome.storage.local.set({ matchaWebTryb: t }, () => res()));
}
// stan głosu Matcha: 'idb' (pobrany), '' (brak). [AGENT-EXP] 2026-11-02: modeli nie ma już w paczce (bez stanu 'pkg')
async function matchaStoreState(mv) {
    try { if (await voiceGet('matcha/' + mv + '/_ok')) return 'idb'; } catch (e) {}
    return '';
}
async function matchaRefreshState() {
    LANG_STORE.matchaTryb = await new Promise((res) => chrome.storage.local.get('matchaWebTryb', (d) => res(d && d.matchaWebTryb === 'cpu_fp32' ? 'cpu_fp32' : 'kombi')));
    LANG_STORE.matchaMv = await matchaActiveMv();   // [AGENT-EXP] 2026-11-29
    LANG_STORE.matcha = {};
    for (const e of MATCHA_STORE) LANG_STORE.matcha[e.mv] = await matchaStoreState(e.mv);
    for (const e of MATCHA_F32_STORE) {   // [AGENT-EXP] 2026-10-24: stan F32 (klucz = id wpisu): pobrany / brak
        let st = '';
        try {   // bez voices.json/wokodera — ⬇ dociąga brakujące
            if (await voiceGet(matchaOkKey(e)) && await voiceGet('matcha/' + e.mv + '/voices.json') && await voiceGet('matcha/' + e.mv + '/vocoder.onnx')) st = 'idb';
        } catch (err) {}
        LANG_STORE.matcha[e.id] = st;
    }
}
async function matchaDownload(entry, bezWlaczania) {   // [AGENT-EXP] 2026-12-26: bezWlaczania = głos już wybrany na liście
    LANG_STORE.busy[entry.id] = true;
    langRender();
    try {
        const got = [];
        const files = [];   // [AGENT-EXP] 2026-10-24: INT8 albo F32; wspólnych plików, które już są, nie ciągnie drugi raz
        for (const f of matchaFiles(entry)) {
            let have = false;
            if (MATCHA_SHARED.includes(f)) try { have = !!(await voiceGet('matcha/' + entry.mv + '/' + f)); } catch (err) {}
            if (!have) files.push(f);
        }
        for (const f of files) {
            const data = await langFetchProgress((entry.pliki ? adresPliku(entry, f) : entry.url + f), (n, total) => {
                langStatus('⬇ „' + entry.voice + '”: ' + f + ' ' + fmtBytes(n) + (total ? ' / ' + fmtBytes(total) : '') + ' (' + (got.length + 1) + '/' + files.length + ')…');
            });
            if (/\.onnx$/.test(f) && !(data && data.length > 1024 * 1024 && data[0] === 0x08)) throw new Error(f + ' nie wygląda na model ONNX');
            got.push([f, data]);
        }
        langStatus('💾 Zapisuję „' + entry.voice + '” w pamięci rozszerzenia…');
        for (const [f, data] of got) await voicePut('matcha/' + entry.mv + '/' + f, data.length > 1e8 ? new Blob([data]) : data);   // [AGENT-EXP] 2026-12-26: limit 127 MB na tablicę w IndexedDB
        await voicePut(matchaOkKey(entry), Date.now());
        if (!entry.full) await matchaSetTryb(entry.f32 ? 'cpu_fp32' : 'kombi');   // [AGENT-EXP] 2026-10-24: pobrany wariant od razu w użyciu (2026-11-25: nie dla jednego pliku)
        if (!bezWlaczania) await new Promise((res) => chrome.storage.local.set({ ttsEngine: 'matcha', matchaVoice: 'web:' + entry.mv }, res));   // [AGENT-EXP] 2026-11-29: od razu silnik + głos
        langStatus('✓ „' + entry.voice + '” pobrany i włączony (' + (entry.full ? 'jeden plik, na procesorze' : entry.f32 ? 'F32, wszystko na procesorze' : 'INT8') + '). Silnik mowy: Matcha, głos 🌐 ' + entry.mv + '.');
    } catch (e) {
        langStatus('⛔ Pobieranie nieudane: ' + ((e && e.message) || e));
    } finally {
        delete LANG_STORE.busy[entry.id];
        await matchaRefreshState();
        langRender();
    }
}
// [AGENT-EXP] 2026-11-02: 📂 „Wskaż pliki własnego głosu” przyjmuje też folder Matchy (encoder_sdp*/decoder_t4*).
// Głos = "default" z voices.json, wariant INT8/F32 = po nazwach plików; zapis jak przy pobieraniu z serwera.
// Zwraca tekst statusu albo null, gdy to nie Matcha (wtedy folder idzie jako Sherpa/Piper).
async function matchaImportFiles(files) {
    const byName = {};
    for (const f of Array.from(files || [])) byName[String(f.name || '').toLowerCase()] = f;
    if (!Object.keys(byName).some((n) => /^(encoder_sdp|encoder|decoder_t4|matcha_pl_t[24])/.test(n) && /\.onnx$/.test(n))) return null;   // [AGENT-EXP] 2026-11-25: + zwykły koder
    if (!byName['voices.json']) return '⛔ Folder Matchy bez voices.json — nie wiem, który to głos.';
    let mv = '';
    try { mv = String(JSON.parse(await byName['voices.json'].text()).default || ''); } catch (e) {}
    if (!mv) {   // [AGENT-EXP] 2026-11-25: bez „default” w voices.json — nazwa folderu
        const rel = String(byName['voices.json'].webkitRelativePath || '').split('/');
        mv = rel.length > 1 ? rel[rel.length - 2] : '';
    }
    if (byName['matcha_pl_t4.onnx'] && !byName['decoder_t4_int8.onnx'] && !byName['decoder_t4.onnx']) {   // [AGENT-EXP] 2026-11-25
        const e0 = MATCHA_STORE.find((e) => e.mv === mv);
        if (e0 && !e0.full && MATCHA_STORE.some((e) => e.mv === mv + '_pelny')) mv = mv + '_pelny';   // pełna wersja _3 obok lekkiej
    }
    if (!/^[A-Za-z0-9_-]{1,64}$/.test(mv)) return '⛔ Matcha: nie rozpoznaję nazwy głosu („' + (mv || '?') + '”). Wskaż folder głosu, np. male_voxcpm_4.';
    // [AGENT-EXP] 2026-11-25: głos spoza katalogu — dopisz (rodzaj kodera po plikach), zapamiętaj na później
    if (!MATCHA_STORE.some((e) => e.mv === mv)) {
        const full = !!byName['matcha_pl_t4.onnx'] && !byName['decoder_t4_int8.onnx'] && !byName['decoder_t4.onnx'];   // [AGENT-EXP] 2026-11-25
        const det = !full && !byName['encoder_sdp_int8.onnx'] && !byName['encoder_sdp.onnx'];
        matchaAddExtra(mv, det, full);
        await new Promise((res) => chrome.storage.local.get('matchaImported', (r) => {
            const list = ((r && r.matchaImported) || []).filter((x) => x && x.mv !== mv).concat([{ mv, det, full }]);
            chrome.storage.local.set({ matchaImported: list }, () => res());
        }));
    }
    const entries = MATCHA_STORE.concat(MATCHA_F32_STORE).filter((e) => e.mv === mv && matchaFiles(e).every((f) => byName[f]));
    if (!entries.length) {
        const e0 = MATCHA_STORE.find((e) => e.mv === mv);
        if (e0 && e0.full) return '⛔ Matcha „' + mv + '”: brak kompletu plików. Potrzebne: voices.json i matcha_pl_t4.onnx.';   // [AGENT-EXP] 2026-11-25
        return '⛔ Matcha „' + mv + '”: brak kompletu plików. Potrzebne: voices.json, vocoder.onnx, decoder_t4_int8.onnx (albo decoder_t4.onnx) i '
            + (e0 && e0.det ? 'encoder_int8.onnx (albo encoder.onnx)' : 'encoder_sdp_int8.onnx (albo encoder_sdp.onnx)') + '.';
    }
    for (const e of entries) for (const f of matchaFiles(e)) {
        const head = new Uint8Array(await byName[f].slice(0, 1).arrayBuffer());
        if (/\.onnx$/.test(f) && !(byName[f].size > 1024 * 1024 && head[0] === 0x08)) return '⛔ ' + f + ' nie wygląda na model ONNX.';
    }
    for (const e of entries) {
        for (const f of matchaFiles(e)) await voicePut('matcha/' + e.mv + '/' + f, byName[f]);
        await voicePut(matchaOkKey(e), Date.now());
    }
    if (!entries.some((e) => e.full)) await matchaSetTryb(entries.some((e) => !e.f32) ? 'kombi' : 'cpu_fp32');   // [AGENT-EXP] 2026-11-25: jeden plik — wariant bez zmian
    await new Promise((res) => chrome.storage.local.set({ ttsEngine: 'matcha', matchaVoice: 'web:' + mv }, res));   // [AGENT-EXP] 2026-11-29: od razu silnik + głos
    try { await matchaRefreshState(); langRender(); } catch (e) {}
    return '✓ Matcha „' + mv + '” wczytana z folderu (' + entries.map((e) => e.full ? 'jeden plik' : e.f32 ? 'F32' : 'INT8').join(' + ')
        + '). Silnik mowy: Matcha, głos 🌐 ' + mv + '.';
}
async function matchaDelete(entry) {
    let other = false;   // [AGENT-EXP] 2026-10-24: INT8 i F32 osobno; wspólne pliki zostają, gdy drugi wariant jest pobrany
    try { other = !!(await voiceGet(matchaOtherOkKey(entry))); } catch (err) {}
    if (entry.full) {   // [AGENT-EXP] 2026-11-25: jeden plik — skasuj wszystko głosu
        for (const f of matchaFiles(entry).concat(['matcha_pl_t2.onnx'])) await voiceDel('matcha/' + entry.mv + '/' + f);
        await voiceDel(matchaOkKey(entry));
        await matchaRefreshState();
        langRender();
        return;
    }
    const files = matchaFiles(entry).concat(entry.f32 || other ? [] : entry.det ? ['encoder.onnx', 'decoder_t4.onnx'] : ['encoder_sdp.onnx', 'decoder_t4.onnx']);   // + F32 ze starego pobierania „wszystko naraz”
    for (const f of files) if (!(other && MATCHA_SHARED.includes(f))) await voiceDel('matcha/' + entry.mv + '/' + f);
    await voiceDel(matchaOkKey(entry));
    await matchaRefreshState();
    const M = LANG_STORE.matcha || {};   // skasowany wariant był w użyciu → włącz pozostały
    const hasF32 = MATCHA_F32_STORE.some((x) => M[x.id]), hasInt8 = MATCHA_STORE.some((x) => M[x.mv]);
    if (entry.f32 && LANG_STORE.matchaTryb === 'cpu_fp32' && !hasF32 && hasInt8) await matchaSetTryb('kombi');
    if (!entry.f32 && LANG_STORE.matchaTryb === 'kombi' && !hasInt8 && hasF32) await matchaSetTryb('cpu_fp32');
    langRender();
}
// [AGENT-EXP] 2026-11-29: pobrane głosy Matcha (Języki świata / z folderu) jako wiersze listy „Własny głos”.
// ▶ = silnik Matcha + ten głos (te same klucze co lista w „Silnik mowy”, więc obie pokazują to samo), 🗑 = skasuj z pamięci.
// Głos Matcha włączony w silniku mowy ('' = silnik inny niż Matcha albo głos spoza przeglądarki).
function matchaActiveMv() {
    return new Promise((res) => chrome.storage.local.get(['ttsEngine', 'matchaVoice'], (d) => {
        const v = String((d && d.matchaVoice) || 'web:male_voxcpm_4:elegancki');
        res(d && (d.ttsEngine || 'matcha') === 'matcha' && /^web:/.test(v) ? v.split(':')[1] : '');
    }));
}
// Włączenie w jednym miejscu = włączone wszędzie: każda zmiana silnika/głosu odświeża „Własny głos” i „Języki świata”.
try {
    chrome.storage.onChanged.addListener((ch, area) => {
        if (area !== 'local' || !(ch.ttsEngine || ch.matchaVoice || ch.customVoice || ch.customVoiceList || ch.matchaWebTryb)) return;
        matchaActiveMv().then((mv) => { LANG_STORE.matchaMv = mv; if (ch.matchaWebTryb) LANG_STORE.matchaTryb = ch.matchaWebTryb.newValue === 'cpu_fp32' ? 'cpu_fp32' : 'kombi'; langRender(); });
    });
} catch (e) {}
async function matchaDownloadedRows() {
    const actMv = await matchaActiveMv();
    const rows = [];
    for (const e of MATCHA_STORE) {
        const variants = [];
        for (const x of [e].concat(MATCHA_F32_STORE.filter((f) => f.mv === e.mv))) {
            try { if (await voiceGet(matchaOkKey(x))) variants.push(x); } catch (err) {}
        }
        if (!variants.length) continue;
        const isAct = e.mv === actMv;
        const row = document.createElement('div');
        row.className = 'list-row';
        const label = document.createElement('span');
        label.className = 'name' + (isAct ? ' active' : '');
        label.textContent = (isAct ? '● ' : '○ ') + '🌐 ' + (e.lbl || e.mv) + ' (Matcha, ' + variants.map((x) => x.full ? 'jeden plik' : x.f32 ? 'F32' : 'INT8').join(' + ') + ')';
        row.appendChild(label);
        if (!isAct) {
            const act = document.createElement('button');
            act.textContent = '▶';
            act.title = 'Włącz ten głos (silnik Matcha)';
            act.className = 'mini ok';
            act.addEventListener('click', () => chrome.storage.local.set({ ttsEngine: 'matcha', matchaVoice: 'web:' + e.mv }, () => {
                const s = $('customVoiceStatus');
                if (s) s.textContent = '✓ Włączono Matchę „' + e.mv + '” (silnik mowy: Matcha).';
                refreshCustomVoiceUi();
            }));
            row.appendChild(act);
        }
        const del = document.createElement('button');
        del.textContent = '🗑';
        del.title = 'Usuń ten głos z pamięci';
        del.className = 'mini danger';
        del.addEventListener('click', async () => { for (const x of variants) await matchaDelete(x); });
        row.appendChild(del);
        rows.push(row);
    }
    return rows;
}

// [AGENT-EXP] 2026-10-24: 🌐 Supertonic 3 (liczony w przeglądarce, supertonic/) — silnik sam pobiera model przy pierwszym
// użyciu do Cache Storage; tu pobieramy zawczasu DOKŁADNIE te same adresy do tej samej pamięci podręcznej (muszą się
// zgadzać z supertonic/engine.js: CACHE_NAME, MODEL_PATHS, downloadUrl, voice_styles/<głos>.json).
const SUPERTONIC_CACHE = 'supertonic-assets-supertonic-3';
const SUPERTONIC_BASE = 'https://huggingface.co/Supertone/supertonic-3/resolve/main/';
const SUPERTONIC_FILES = ['onnx/tts.json', 'onnx/unicode_indexer.json', 'onnx/duration_predictor.onnx', 'onnx/text_encoder.onnx',
    'onnx/vocoder.onnx', 'onnx/vector_estimator.onnx', 'voice_styles/M1.json', 'voice_styles/M2.json', 'voice_styles/F1.json', 'voice_styles/F2.json'];
const SUPERTONIC_STORE = [{ id: 'supertonic-3', type: 'supertonic', dl: true, voice: 'Supertonic 3 🌐 (męski 1–5 · żeński 1–5)',
    name: 'Polish', iso: 'pl', country: 'PL', region: 'Europe', sizeMb: 380, url: SUPERTONIC_BASE }];
const supertonicUrl = (f) => SUPERTONIC_BASE + f + '?download=1';
// stan: 'ok' (wszystkie pliki w pamięci), 'part' (część), '' (brak)
async function supertonicRefreshState() {
    let n = 0;
    try {
        if (!(await caches.has(SUPERTONIC_CACHE))) throw 0;   // [AGENT-EXP] 2026-10-24: samo sprawdzanie nie zakłada pustej pamięci
        const cache = await caches.open(SUPERTONIC_CACHE);
        for (const f of SUPERTONIC_FILES) if (await cache.match(supertonicUrl(f))) n++;
    } catch (e) { /* brak Cache Storage */ }
    LANG_STORE.supertonic = n === SUPERTONIC_FILES.length ? 'ok' : (n ? 'part' : '');
    LANG_STORE.supertonicN = n;
}
async function supertonicDownload(entry) {
    LANG_STORE.busy[entry.id] = true;
    langRender();
    try {
        const cache = await caches.open(SUPERTONIC_CACHE);
        let i = 0;
        for (const f of SUPERTONIC_FILES) {
            i++;
            const url = supertonicUrl(f);
            if (await cache.match(url)) continue;   // już jest (np. przerwane wcześniej pobieranie) — dokańczamy resztę
            const resp = await fetch(url);
            if (!resp.ok) throw new Error('HTTP ' + resp.status + ' — ' + f);
            const total = Number(resp.headers.get('content-length')) || 0;
            const chunks = [];
            let got = 0;
            const reader = resp.body.getReader();
            for (;;) {
                const c = await reader.read();
                if (c.done) break;
                chunks.push(c.value);
                got += c.value.length;
                langStatus('⬇ Supertonic 3: ' + f.replace(/^.*\//, '') + ' ' + fmtBytes(got) + (total ? ' / ' + fmtBytes(total) : '') + ' (' + i + '/' + SUPERTONIC_FILES.length + ')…');
            }
            const type = /\.json$/.test(f) ? 'application/json' : 'application/octet-stream';
            await cache.put(url, new Response(new Blob(chunks, { type }), { headers: { 'Content-Type': type } }));
        }
        langStatus('✓ Supertonic 3 pobrany (działa bez internetu). Wybierz silnik Supertonic w ustawieniach lektora.');
    } catch (e) {
        langStatus('⛔ Pobieranie nieudane: ' + ((e && e.message) || e) + ' — kliknij ⬇ jeszcze raz, pobrane pliki zostają.');
    } finally {
        delete LANG_STORE.busy[entry.id];
        await supertonicRefreshState();
        langRender();
    }
}
async function supertonicDelete() {
    try { const c = await caches.open(SUPERTONIC_CACHE); for (const r of await c.keys()) if (!/moj(~|%7E)/i.test(r.url)) await c.delete(r); } catch (e) {}   // [AGENT-EXP] 2026-12-26: własne głosy z folderu zostają
    await supertonicRefreshState();
    langRender();
}

// Adresy plików w lustrze csukuangfj dla głosu Piper. Nazwę repo bierzemy z URL
// tarballa (…/vits-piper-<język>-<głos>.tar.bz2 → repo csukuangfj/vits-piper-…),
// więc mapa działa niezależnie od formatu id w katalogu (piper-… / vits-piper-…).
function langPiperUrl(entry) {
    if (/\.onnx$/.test(entry.url)) return { onnx: entry.url, tokens: entry.url + '.json', surowy: true };
    const m = /\/([^\/]+)\.tar\.bz2$/.exec(String(entry.url || ''));
    const repo = m ? m[1] : String(entry.id);
    const short = repo.replace(/^vits-piper-/, '');
    const base = LANG_STORE.piperMirror + repo + '/resolve/main/';
    return { base: base, onnx: base + short + '.onnx', json: base + short + '.onnx.json', tokens: base + 'tokens.txt' };
}
// Adresy plików dla Coqui i kantońskiego (lustro csukuangfj, pliki luźno — bez tar.bz2).
// Coqui: model.onnx + tokens.txt + config.json (config.json = treść *.onnx.json —
// eksporter sherpa-onnx kopiuje config do metadanych, format zgodny). Kantoński:
// vits-cantonese-hf-xiaomaiiwn.onnx + tokens.txt + lexicon.txt + rule.fst (BEZ .json).
// [AGENT-EXP] 2026-12-13: VITS (coqui, znaki) z repo użytkownika — pliki pod własnymi nazwami
const OWN_VITS_STORE = [{ id: 'buteleczka23-michalvits', type: 'coqui', dl: true, voice: 'michalvits PL', label: 'michalvits PL', name: 'Polish', iso: 'pl', country: 'PL', region: 'Europe', sizeMb: 70,
    url: '', files: { onnx: 'https://huggingface.co/buteleczka23/glosy-lektorow/resolve/main/michalvits/michalvits.onnx', tokens: 'https://huggingface.co/buteleczka23/glosy-lektorow/resolve/main/michalvits/tokens.txt' } }];
function langVitsUrl(entry) {
    // Nazwę repo bierzemy z URL tarballa (…/vits-coqui-bg-cv.tar.bz2 → repo
    // csukuangfj/vits-coqui-bg-cv), bo id w katalogu bywa inny (np. kantoński
    // 'cantonese-fs-xiaomaiiwn' → repo 'vits-cantonese-hf-xiaomaiiwn').
    const m = /\/([^\/]+)\.tar\.bz2$/.exec(String(entry.url || ''));
    const repo = m ? m[1] : ('vits-' + String(entry.id).replace(/^vits-/, ''));
    const base = LANG_STORE.piperMirror + repo + '/resolve/main/';
    const out = { base: base, onnx: base + 'model.onnx', tokens: base + 'tokens.txt', json: base + 'config.json' };
    if (entry.type === 'cantonese') {
        out.onnx = base + repo + '.onnx';
        out.json = null;
    }
    return out;
}
function langStatus(msg) {
    const el = $('langStoreStatus');
    if (el) el.textContent = msg;
    if (window.mlPostep) window.mlPostep(msg);   // [AGENT-EXP] 2026-12-26: postęp także przy liście głosów
}
// [AGENT-EXP] 2026-12-26: polskie nazwy języków z przeglądarki (Intl), z kodu ISO w katalogu — „niemiecki” znajduje „German”
let LANG_PL = new Intl.DisplayNames(['pl'], { type: 'language' });
MLi18n.ready.then((l) => { if (l !== 'pl') LANG_PL = new Intl.DisplayNames([l, 'en'], { type: 'language' }); });   // [AGENT-EXP] 2026-12-26: nazwy w języku menu
function langPl(iso) {
    try { const n = LANG_PL.of(iso); return n === iso ? '' : n; } catch (e) { return ''; }   // kod nieznany / zły format
}
// [AGENT-EXP] 2026-12-26: puste szukanie = tylko głosy w języku lektora (MMS w innym alfabecie niż tłumaczenie odpada)
const ZLY_ALFABET = /-script_(cyrillic|devanagari)$|^mms_(kmr|tuk)-script_arabic$|^mms_urd-script_latin$/;
function wJezykuLektora(e) {
    if (e.type === 'supertonic') return SUPERTONIC.includes(baza(MLi18n.tgt()));
    return tenSam(e.iso, MLi18n.tgt()) && !ZLY_ALFABET.test(e.id);
}
function langRender() {
    try { refreshCustomVoiceUi(); if (window.mlVoiceRender) window.mlVoiceRender(); } catch (e) {}   // [AGENT-EXP] 2026-11-29: pobrane/skasowane Matchy od razu w pozostałych listach
    const listEl = $('langStoreList');
    if (!listEl || !LANG_STORE.catalog) return;
    const f = LANG_STORE.filter;
    const q = f.q.trim().toLowerCase();
    const items = LANG_STORE.catalog.filter((e) => {
        if (f.type !== 'all' && e.type !== f.type) return false;
        if (f.region !== 'all' && e.region !== f.region) return false;
        if (!q) return f.region !== 'all' || wJezykuLektora(e);
        return (e.name + ' ' + langPl(e.iso) + ' ' + e.iso + ' ' + e.country + ' ' + e.id + ' ' + (e.voice || '')).toLowerCase().indexOf(q) >= 0;
    });
    // [AGENT-EXP] 2026-12-26: dokładny język na górze („EN” jest też w środku wielu nazw, a lista pokazuje 80 pozycji)
    const trafiony = (e) => [e.iso.toLowerCase(), e.name.toLowerCase(), langPl(e.iso).toLowerCase()].includes(q);
    if (q) items.sort((a, b) => trafiony(b) - trafiony(a));
    // Jednorazowe uzupełnienie listy regionów w filtrze.
    const regionSel = $('langRegionFilter');
    if (regionSel && regionSel.options.length <= 1) {
        const regions = Array.from(new Set(LANG_STORE.catalog.map((e) => e.region)))
            .filter((r) => r && r !== '—').sort();
        for (const r of regions) {
            const opt = document.createElement('option');
            opt.value = r;
            opt.textContent = r;
            regionSel.appendChild(opt);
        }
    }
    listEl.innerHTML = '';
    const MAX = 80;
    for (const e of items.slice(0, MAX)) {
        const row = document.createElement('div');
        row.className = 'list-row';   // [VOX] wygląd w popup.css
        const label = document.createElement('span');
        label.className = 'name';
        const tagMap = { mms: 'MMS', piper: 'PIPER', coqui: 'COQUI', cantonese: 'YUE', vits: 'VITS', matcha: 'MATCHA 🌐', supertonic: 'SUPERTONIC 🌐', kokoro: '🌐' };
        const tag = tagMap[e.type] || 'VITS';
        // [AGENT-EXP] 2026-10-24: najpierw nazwa lektora, potem język (wcześniej same „Polish — PL [pl] · PIPER”)
        label.textContent = e.type === 'supertonic' ? MLi18n.t(e.voice) + ' · ' + tagMap.supertonic : (e.voice ? e.voice + ' · ' : '') + (langPl(e.iso) ? langPl(e.iso) + ' / ' : '') + e.name + (e.country ? ' — ' + e.country : '') + (e.iso ? ' [' + e.iso + ']' : '') + ' · ' + tag;
        label.title = e.id + ' · ' + (e.sizeMb ? 'rozmiar spakowany: ' + e.sizeMb + ' MB' : '≈114 MB');
        row.appendChild(label);
        const btn = document.createElement('button');
        if (e.type === 'supertonic') {   // [AGENT-EXP] 2026-10-24: Supertonic 🌐 — Cache Storage silnika
            const st = LANG_STORE.supertonic || '';
            btn.className = 'mini' + (st === 'ok' ? ' danger' : '');
            if (st === 'ok') {
                btn.textContent = '🗑';
                btn.title = 'Pobrany (' + SUPERTONIC_FILES.length + ' plików, ok. ' + e.sizeMb + ' MB). Kliknij, aby wykasować — silnik pobierze go znowu przy użyciu.';
                btn.addEventListener('click', () => supertonicDelete());
            } else {
                btn.textContent = LANG_STORE.busy[e.id] ? '⏳' : '⬇';
                btn.disabled = !!LANG_STORE.busy[e.id];
                btn.title = (st === 'part' ? 'Pobrany częściowo (' + LANG_STORE.supertonicN + '/' + SUPERTONIC_FILES.length + ') — dokończ. ' : '')
                    + 'Pobierz z HuggingFace (Supertone/supertonic-3), ok. ' + e.sizeMb + ' MB. Nie zamykaj popupu w trakcie.';
                btn.addEventListener('click', () => supertonicDownload(e));
            }
            row.appendChild(btn);
            listEl.appendChild(row);
            continue;
        }
        if (e.type === 'kokoro') {   // [AGENT-EXP] 2026-12-26
            btn.className = 'mini';
            btn.textContent = LANG_STORE.busy[e.id] ? '⏳' : '⬇';
            btn.disabled = !!LANG_STORE.busy[e.id];
            btn.title = 'Pobierz (ok. ' + e.sizeMb + ' MB) i włącz. Już pobrany włącza się od razu.';
            btn.addEventListener('click', () => kokoroWlacz(e));
            row.appendChild(btn);
            listEl.appendChild(row);
            continue;
        }
        if (e.type === 'matcha') {   // [AGENT-EXP] 2026-10-24: Matcha 🌐 — osobna pamięć, nie lista „Własny głos”
            const st = (LANG_STORE.matcha || {})[e.f32 ? e.id : e.mv] || '';   // [AGENT-EXP] 2026-10-24: F32 ma własny stan
            if (st) {   // [AGENT-EXP] 2026-10-24: wariant dostępnego pliku: w użyciu albo „Włącz”; 2026-11-29: „w użyciu” = też ten głos w silniku mowy, „Włącz” ustawia silnik + głos (jeden plik też)
                const on = (e.full || (e.f32 ? 'cpu_fp32' : 'kombi') === LANG_STORE.matchaTryb) && LANG_STORE.matchaMv === e.mv;
                const tb = document.createElement('button');
                tb.className = 'mini' + (on ? ' ok' : '');
                tb.style.cssText = 'width:auto;padding:0 6px;';
                tb.textContent = on ? '✓ w użyciu' : 'Włącz';
                tb.disabled = on;
                tb.title = e.f32 ? 'Wariant F32 — wszystko na procesorze, naturalny rytm' : 'Wariant INT8 — koder i dekoder na procesorze, wokoder na karcie (najszybszy)';
                if (on) label.classList.add('active');
                else tb.addEventListener('click', async () => {
                    if (!e.full) await matchaSetTryb(e.f32 ? 'cpu_fp32' : 'kombi');
                    await new Promise((res) => chrome.storage.local.set({ ttsEngine: 'matcha', matchaVoice: 'web:' + e.mv }, res));   // reszta list odświeży się z onChanged
                });
                row.appendChild(tb);
            }
            btn.className = 'mini' + (st === 'idb' ? ' danger' : '');
            if (st === 'idb') {   // [AGENT-EXP] 2026-11-02: bez stanu „wbudowany w paczkę”
                btn.textContent = '🗑';
                btn.title = 'Pobrany do pamięci rozszerzenia. Kliknij, aby wykasować.';
                btn.addEventListener('click', () => matchaDelete(e));
            } else {
                btn.textContent = LANG_STORE.busy[e.id] ? '⏳' : '⬇';
                btn.disabled = !!LANG_STORE.busy[e.id];
                btn.title = 'Pobierz z HuggingFace (' + matchaRepoName(e) + '), ok. ' + e.sizeMb + ' MB'
                    + (e.pliki ? '' : e.full ? ' — jeden plik, liczony na procesorze (wolniej niż głosy _2)' : '')
                    + (e.f32 ? ' — wariant F32, wszystko na procesorze (działa też bez INT8)' : '') + '; po pobraniu włącza się sam'   // [AGENT-EXP] 2026-10-24
                    + (e.f32 ? '' : '. Lektor pobierze go też sam przy pierwszym czytaniu');   // [AGENT-EXP] 2026-11-02
                btn.addEventListener('click', () => matchaDownload(e));
            }
            row.appendChild(btn);
            listEl.appendChild(row);
            continue;
        }
        const isVitsExtra = !e.dl;
        const downloaded = !isVitsExtra && (LANG_STORE.customList || []).some((v) => v.id === e.id);
        if (downloaded) {
            btn.textContent = '🗑';
            btn.title = 'Już pobrany — jest na liście „Własny głos”. Kliknij, aby wykasować z pamięci rozszerzenia.';
            btn.className = 'mini danger';
            btn.addEventListener('click', async () => {
                const { list } = await loadVoiceState();
                const v = list.find((x) => x.id === e.id) || { id: e.id, name: e.name };
                await deleteVoice(v);
                LANG_STORE.customList = (await loadVoiceState()).list || [];
                langRender();
            });
        } else {
            btn.textContent = LANG_STORE.busy[e.id] ? '⏳' : '⬇';
            btn.title = isVitsExtra
                ? 'Repozytorium tego modelu jest chwilowo niedostępne (zaloguj się na HuggingFace) — użyj sekcji „Własny głos”'
                : 'Pobierz i zapisz ten głos w rozszerzeniu';
            btn.disabled = !!LANG_STORE.busy[e.id] || isVitsExtra;
            btn.className = 'mini';
            btn.addEventListener('click', () => langDownload(e));
        }
        row.appendChild(btn);
        listEl.appendChild(row);
    }
    if (items.length > MAX) {
        const more = document.createElement('div');
        more.className = 'footnote';
        more.textContent = '…i ' + (items.length - MAX) + ' więcej — doprecyzuj wyszukiwanie.';
        listEl.appendChild(more);
    }
    if (!items.length) {
        const empty = document.createElement('div');
        empty.className = 'footnote';
        empty.textContent = q ? 'Brak wyników — zmień frazę lub filtry.' : 'Dla tego języka nie ma tu głosu do pobrania — wybierz silnik „Głos przeglądarki”.';
        listEl.appendChild(empty);
    }
    langStatus('Katalog: ' + LANG_STORE.catalog.length + ' głosów (~1100 języków MMS, Piper, Matcha, Supertonic, Kokoro, Kitten, MeloTTS, Africa TTS). Widać głosy w języku lektora; inny język wpisz w pole wyżej.');
}

// fetch z paskiem postępu (onProg(pobrane, łącznie))
async function langFetchProgress(url, onProg) {
    const resp = await fetch(url);
    if (!resp.ok) throw new Error('HTTP ' + resp.status + ' — ' + url);
    const total = Number(resp.headers.get('content-length')) || 0;
    if (!resp.body || !total) {
        const buf = new Uint8Array(await resp.arrayBuffer());
        if (onProg) onProg(buf.length, buf.length);
        return buf;
    }
    const reader = resp.body.getReader();
    const chunks = [];
    let got = 0;
    for (;;) {
        const chunk = await reader.read();
        if (chunk.done) break;
        chunks.push(chunk.value);
        got += chunk.value.length;
        if (onProg) onProg(got, total);
    }
    const out = new Uint8Array(got);
    let off = 0;
    for (const c of chunks) { out.set(c, off); off += c.length; }
    return out;
}

// Pobranie języka → zapis w IndexedDB → dodanie na listę głosów → aktywacja.
async function langDownload(entry) {
    const label = entry.label || (entry.name + (entry.country ? ' (' + entry.country + ')' : '') + (entry.type === 'piper' && entry.voice ? ' — ' + entry.voice : ''));   // [AGENT-EXP] 2026-12-13: własna nazwa (michalvits PL)
    LANG_STORE.busy[entry.id] = true;
    langRender();
    try {
        langStatus('⬇ Pobieram „' + label + '”…');
        let onnxPath, tokensPath, jsonPath = null, surowy = false;
        const extra = []; // dodatkowe pliki (lexicon.txt, rule.fst — kantoński)
        if (entry.files) {   // [AGENT-EXP] 2026-12-13
            onnxPath = entry.files.onnx;
            tokensPath = entry.files.tokens;
        } else if (entry.type === 'mms') {
            const base = entry.url.replace(/\/+$/, '');
            onnxPath = base + '/model.onnx';
            tokensPath = base + '/tokens.txt';
        } else if (entry.type === 'piper') {
            const u = langPiperUrl(entry);
            onnxPath = u.onnx;
            tokensPath = u.tokens;
            surowy = u.surowy;
        } else {
            // coqui + cantonese (lustro csukuangfj, pliki luźno)
            const u = langVitsUrl(entry);
            onnxPath = u.onnx;
            tokensPath = u.tokens;
            if (u.json) jsonPath = u.json;
            if (entry.type === 'cantonese') {
                extra.push({ key: 'lexicon.txt', url: u.base + 'lexicon.txt' });
                extra.push({ key: 'rule.fst', url: u.base + 'rule.fst' });
            }
        }
        let onnx = await langFetchProgress(onnxPath, (got, total) => {
            langStatus('⬇ „' + label + '”: ' + fmtBytes(got) + (total ? ' / ' + fmtBytes(total) : '') + '…');
        });
        // ONNX = protobuf: pierwszy bajt 0x08; odrzucamy pomyłkowe pobrania (strony błędów).
        if (!(onnx && onnx.length > 1024 * 1024 && onnx[0] === 0x08)) {
            throw new Error('Pobrany plik nie wygląda na model ONNX (za mały lub zły format)');
        }
        let tokens = await langFetchProgress(tokensPath);
        if (surowy) ({ onnx, tokens } = piperDlaSherpy(onnx, JSON.parse(new TextDecoder().decode(tokens))));
        if (!tokens || !tokens.length) throw new Error('Nie udało się pobrać tokens.txt');
        let json = null;
        if (jsonPath) {
            try { json = await langFetchProgress(jsonPath); } catch (e2) { /* opcjonalny */ }
        }
        // Pliki dodatkowe (lexicon.txt / rule.fst — kantoński); opcjonalne.
        const extraData = [];
        for (const ex of extra) {
            try { extraData.push({ key: ex.key, data: await langFetchProgress(ex.url) }); }
            catch (e3) { /* brak = lektor bez tego pliku reguł */ }
        }
        langStatus('💾 Zapisuję „' + label + '” w pamięci rozszerzenia…');
        await voicePut(voiceIdKey(entry.id, 'model.onnx'), onnx);
        await voicePut(voiceIdKey(entry.id, 'tokens.txt'), tokens);
        if (json) await voicePut(voiceIdKey(entry.id, 'model.onnx.json'), json); else await voiceDel(voiceIdKey(entry.id, 'model.onnx.json'));
        for (const ex of extraData) await voicePut(voiceIdKey(entry.id, ex.key), ex.data);
        const { list } = await loadVoiceState();
        const li = { id: entry.id, name: label, sizeOnnx: onnx.length, savedAt: Date.now(), type: entry.type, lang: entry.iso };
        saveList(list.filter((v) => v.id !== entry.id).concat([li]));
        activateVoice(li);
        langStatus('✓ „' + label + '” pobrany — aktywuję (silnik przeładowuje się, kilka–kilkanaście s).');
    } catch (e) {
        langStatus('⛔ Pobieranie nieudane: ' + ((e && e.message) || e));
    } finally {
        delete LANG_STORE.busy[entry.id];
        langRender();
        refreshCustomVoiceUi();
        loadVoiceState().then(({ list }) => { LANG_STORE.customList = list || []; langRender(); });
    }
}

function initLangStore() {
    const search = $('langSearch');
    const regionSel = $('langRegionFilter');
    const typeSel = $('langTypeFilter');
    if (!search || !regionSel || !typeSel) return;
    search.addEventListener('input', debounce(() => {
        LANG_STORE.filter.q = search.value || '';
        langRender();
    }, 250));
    regionSel.addEventListener('change', () => { LANG_STORE.filter.region = regionSel.value; langRender(); });
    typeSel.addEventListener('change', () => { LANG_STORE.filter.type = typeSel.value; langRender(); });
    // fetch nie istnieje w starym harnessie testowym (Node vm) — tam sklep pomijamy.
    if (typeof fetch !== 'function') {
        langStatus('Sklep wymaga nowszej przeglądarki (brak fetch).');
        return;
    }
    fetch(chrome.runtime.getURL(LANG_STORE.catalogPath))
        .then((r) => { if (!r.ok) throw new Error('HTTP ' + r.status); return r.json(); })
        .then((json) => {
            LANG_STORE.catalog = MATCHA_STORE.filter((e) => !e.noInt8).concat(MATCHA_F32_STORE, SUPERTONIC_STORE, KOKORO_STORE, OWN_VITS_STORE, langNormalizeCatalog(json));   // [AGENT-EXP] 2026-12-13: + głosy z HF użytkownika   // [AGENT-EXP] 2026-10-24: + F32   // [AGENT-EXP] 2026-10-24: głosy 🌐 na górze
            Promise.all([loadVoiceState(), matchaRefreshState().catch(() => {}), supertonicRefreshState().catch(() => {})]).then(([{ list }]) => {
                LANG_STORE.customList = list || [];
                langRender();
            });
        })
        .catch((e) => {
            langStatus('⛔ Nie udało się wczytać katalogu: ' + ((e && e.message) || e));
        });
}

if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
} else {
    init();
}


// OPTIONS-PAGE: ikona ⚙️ otwiera stronę ustawień (src/options/options.html) w nowej karcie
document.addEventListener('DOMContentLoaded', () => {
    const b = document.getElementById('openOptionsBtn');
    if (b) b.addEventListener('click', () => { try { chrome.runtime.openOptionsPage(); } catch (e) { chrome.tabs.create({ url: chrome.runtime.getURL('src/options/options.html') }); } });
});

// ===== Lowca Napisow (szukanie na zadanie) =====
// Przyciski #lowcaStartBtn/#lowcaStopBtn/#lowcaFreshBtn (popup.html) -> background LOWCA_*.
// [FIX 2026-11-22] Stan jest OSOBNO dla każdej karty (popup pyta o kartę, którą widzi). Po LOWCA_VERDICT_MS od startu
// popup mówi wprost: znalazł (plik / napisy na ekranie) albo nie — i podsuwa „↻ od startu” albo 🎯 Kreatora.
// Łowca szuka kilka sekund (ECO_HUNT_MS w lowca_napisow.js) — napisy łapią się od razu albo wcale.
const LOWCA_VERDICT_MS = 6000;
let lowcaTabId = null, lowcaLast = null, lowcaVerdictTimer = 0;
function plForm(n, one, few, many) {
    if (n === 1) return one;
    const r = n % 10, h = n % 100;
    return (r >= 2 && r <= 4 && (h < 12 || h > 14)) ? few : many;
}
function lowcaRender(state) {
    const startBtn = document.getElementById('lowcaStartBtn');
    const stopBtn = document.getElementById('lowcaStopBtn');
    const freshBtn = document.getElementById('lowcaFreshBtn');
    const status = document.getElementById('lowcaStatus');
    const box = document.getElementById('lowcaItems');
    if (!startBtn || !stopBtn || !status) return;
    if (state && state.tabId != null && lowcaTabId != null && state.tabId !== lowcaTabId) return;   // cudza karta
    lowcaLast = state || null;
    status.style.whiteSpace = 'pre-wrap';
    const st = state || {};
    const on = !!st.on;
    const started = st.startedAt || 0;
    const age = started ? Date.now() - started : Infinity;
    startBtn.style.display = '';
    stopBtn.style.display = on && age < LOWCA_VERDICT_MS ? '' : 'none';
    const items = Array.isArray(st.items) ? st.items : [];
    const n = st.containers || 0;
    const auto = st.auto && st.auto.n ? st.auto : null;
    const lines = [];
    // najważniejsze: PLIK napisów (z kwestiami) → potem pliki bez liczby kwestii → potem napisy na ekranie
    if (auto) {
        lines.push('✅ Znaleziono plik napisów (' + auto.n + ' ' + plForm(auto.n, 'kwestia', 'kwestie', 'kwestii') + (auto.lang ? ', ' + auto.lang : '') + ') — lektor czyta, 🤐 cenzor wycisza.');
        if (st.saved || auto.host) lines.push('📌 ' + (st.saved || auto.host) + ' zapamiętana — przy kolejnych filmach napisy złapią się same.');
    } else if (items.length) {
        lines.push('✅ Znaleziono ' + items.length + ' ' + plForm(items.length, 'plik', 'pliki', 'plików') + ' napisów (lista niżej) — lektor dostanie najlepszy.');
    }
    if (n) lines.push((auto || items.length ? '➕ ' : '✅ ') + 'Napisy na ekranie: ' + n + ' ' + plForm(n, 'miejsce', 'miejsca', 'miejsc') + ' zapisane w Kreatorze — lektor czyta z nich.');
    const found = !!(auto || items.length || n);
    if (!started && !found) {
        lines.push('Szuka pliku z napisami na otwartej stronie i podaje go lektorowi. Najpierw włącz film.');
    } else if (!found && age < LOWCA_VERDICT_MS) {
        lines.push('🔍 ' + (st.fresh ? 'Szukam od startu strony…' : 'Szukam napisów…') + ' (kilka sekund)');
    } else if (!found) {
        lines.push(st.fresh
            ? '✕ Nic nie znaleziono, także od startu strony. Włącz napisy w odtwarzaczu i kliknij jeszcze raz — albo wskaż je 🎯 w Kreatorze napisów.'
            : '✕ Nic nie znaleziono. Spróbuj ↻ Szukaj od startu strony albo wskaż napisy 🎯 w Kreatorze napisów.');
    }
    status.textContent = lines.join('\n');
    // „↻ od startu” — gdy zwykłe szukanie nic nie dało (albo dało tylko napisy na ekranie bez pliku)
    if (freshBtn) freshBtn.style.display = (started && age >= LOWCA_VERDICT_MS && !auto && !items.length) ? '' : 'none';
    if (box) {
        if (items.length) {
            box.style.display = '';
            box.textContent = items.slice(-5).map((it) => {
                const lang = it.lang ? ' [' + it.lang + ']' : '';
                return '• ' + (it.label || 'napisy') + lang + (it.url ? ' · ' + it.url.slice(0, 80) : '');
            }).join('\n');
        } else {
            box.style.display = 'none';
            box.textContent = '';
        }
    }
    // werdykt bez czekania na kolejną wiadomość z tła
    clearTimeout(lowcaVerdictTimer);
    if (started && !found && age < LOWCA_VERDICT_MS) lowcaVerdictTimer = setTimeout(() => lowcaRender(lowcaLast), LOWCA_VERDICT_MS - age + 50);
}
function lowcaSend(action, busyMsg, extra) {
    const status = document.getElementById('lowcaStatus');
    if (status && busyMsg) status.textContent = busyMsg;
    try {
        chrome.runtime.sendMessage(Object.assign({ action, tabId: lowcaTabId }, extra || {}), (resp) => {
            void chrome.runtime.lastError;
            if (resp && resp.state) {
                lowcaRender(resp.state);
                if (resp.listed && status) status.textContent = '📋 ' + resp.listed + ' — dopisana do białej listy domen.\n' + status.textContent;   // [FIX 2026-11-02]
            } else if (resp && resp.ok === false && status) {
                status.textContent = '⛔ ' + (resp.error || 'nie udało się uruchomić (strona systemowa?)');
            }
        });
    } catch (e) {
        if (status) status.textContent = '⛔ ' + (e && e.message ? e.message : e);
    }
}
document.addEventListener('DOMContentLoaded', () => {
    const startBtn = document.getElementById('lowcaStartBtn');
    const stopBtn = document.getElementById('lowcaStopBtn');
    const freshBtn = document.getElementById('lowcaFreshBtn');
    if (startBtn) startBtn.addEventListener('click', () => lowcaSend('LOWCA_START', '🔍 Wstrzykuję Łowcę do karty…'));
    if (stopBtn) stopBtn.addEventListener('click', () => lowcaSend('LOWCA_STOP', '⏹ Zatrzymuję…'));
    if (freshBtn) freshBtn.addEventListener('click', () => {
        freshBtn.style.display = 'none';
        lowcaSend('LOWCA_START_FRESH', '↻ Przeładowuję kartę z Łowcą od startu strony… (wynik zobaczysz po ponownym otwarciu popupu)');
    });
    // [CC] „Pokazuj GUI Łowcy” — ten sam klucz co na stronie ustawień (lowcaGui), działa od razu
    const guiChk = document.getElementById('lowcaGuiCheck');
    if (guiChk) {
        chrome.storage.local.get('lowcaGui', (r) => { guiChk.checked = !!(r && r.lowcaGui); });
        guiChk.addEventListener('change', () => chrome.storage.local.set({ lowcaGui: guiChk.checked }));
    }
    chrome.tabs.query({ active: true, currentWindow: true }, (tabs) => {
        const t = tabs && tabs[0];
        lowcaTabId = t && t.id != null ? t.id : null;
        if (startBtn && (!t || !/^https?:/.test(t.url || ''))) {
            startBtn.disabled = true;
            const status = document.getElementById('lowcaStatus');
            if (status) status.textContent = 'Otwórz stronę z filmem.';
            return;
        }
        lowcaSend('LOWCA_STATE');
    });
});
try {
    chrome.runtime.onMessage.addListener((msg) => {
        if (!msg || msg.action !== 'LOWCA_STATUS' || !msg.state) return;
        lowcaRender(msg.state);
    });
} catch (e) { /* ignore */ }

// [AGENT-EXP] 2026-10-17: 🗣 Silnik mowy w popupie — ten sam klucz ttsEngine co na stronie Ustawienia
// (background dołącza go do każdej kwestii, więc zmiana działa od następnej kwestii). Kropka: czy serwer
// WebSocket odpowiada (próbne połączenie, zamykane od razu; sprawdzane co 4 s, póki popup jest otwarty).
(function () {
    const sel = document.getElementById('ttsEngineSelect');
    const dot = document.getElementById('ttsEngineDot');
    const txt = document.getElementById('ttsEngineText');
    if (!sel || !dot || !txt) return;
    const WS = { ...SERWERY, server: SERWERY.matcha };   // server = adres z pola
    // [FIX 2026-11-02] „Serwer lokalny — własny adres”: pole adresu (widoczne przy tym silniku) + kropka sprawdza wpisany adres
    const srvRow = document.getElementById('srvRow'), srvUrl = document.getElementById('serverUrlInput');
    const srvShow = () => { if (srvRow) srvRow.style.display = sel.value === 'server' ? '' : 'none'; };
    chrome.storage.local.get('serverUrl', (r) => { WS.server = (r && r.serverUrl) || 'ws://127.0.0.1:9000'; if (srvUrl) srvUrl.value = WS.server; });
    if (srvUrl) srvUrl.addEventListener('change', () => {
        const v = srvUrl.value.trim();
        if (!/^wss?:\/\/[^\s]+$/i.test(v)) { srvUrl.value = WS.server; return; }   // tylko ws:// albo wss://
        WS.server = v;
        chrome.storage.local.set({ serverUrl: v });
        probe();
    });
    let probeNo = 0;
    // [AGENT-EXP] 2026-10-24: Matcha z głosem 🌐 'web:…' liczy w rozszerzeniu — nie sprawdzaj serwera :9000.
    let matchaWeb = true;
    chrome.storage.local.get('matchaVoice', (r) => { matchaWeb = !(r && typeof r.matchaVoice === 'string' && r.matchaVoice) || /^web:/.test(r.matchaVoice); probe(true); });
    chrome.storage.onChanged.addListener((ch, area) => { if (area === 'local' && ch.matchaVoice) { matchaWeb = /^web:/.test(String(ch.matchaVoice.newValue || 'web:')); probe(); } });
    // [AGENT-EXP] 2026-12-18 Phonon 🌐: głos 'web:…' liczy w rozszerzeniu — nie sprawdzaj serwera :9600.
    let phononWeb = false;
    chrome.storage.local.get('phononVoice', (r) => { phononWeb = /^web:/.test(String((r && r.phononVoice) || '')); probe(true); });
    chrome.storage.onChanged.addListener((ch, area) => { if (area === 'local' && ch.phononVoice) { phononWeb = /^web:/.test(String(ch.phononVoice.newValue || '')); probe(); } });
    // [AGENT-EXP] 2026-12-25 NeuTTS 🌐: jak Phonon 🌐
    // [AGENT-EXP] 2026-12-26 Kokoro 🌐: jak Phonon 🌐
    let kokoroWeb = false;
    chrome.storage.local.get('kokoroVoice', (r) => { kokoroWeb = /^web:/.test(String((r && r.kokoroVoice) || '')); probe(true); });
    chrome.storage.onChanged.addListener((ch, area) => { if (area === 'local' && ch.kokoroVoice) { kokoroWeb = /^web:/.test(String(ch.kokoroVoice.newValue || '')); probe(); } });
    let neuttsWeb = true;
    chrome.storage.local.get('neuttsVoice', (r) => { neuttsWeb = /^web:/.test(String((r && r.neuttsVoice) || 'web:')); probe(true); });
    chrome.storage.onChanged.addListener((ch, area) => { if (area === 'local' && ch.neuttsVoice) { neuttsWeb = /^web:/.test(String(ch.neuttsVoice.newValue || 'web:')); probe(); } });
    function show(color, label) { dot.style.background = color; txt.textContent = label; }
    function probe(quiet) {   // quiet: odświeżenie w tle — bez migania „sprawdzam…”
        const eng = sel.value;
        const my = ++probeNo;
        if (eng === 'supertonic') { if (!quiet) show('#9aa0c8', 'sprawdzam…'); return; }   // [VOX] kropkę ustawia blok Supertonic (na dole)
        if (eng === 'browser') { show('#34d399', 'bez serwera'); return; }   // [AGENT-EXP] 🗣
        if (eng === 'matcha' && matchaWeb) { show('#34d399', 'w przeglądarce — bez serwera'); return; }   // [AGENT-EXP] 2026-10-24
        if (eng === 'phonon' && phononWeb) { show('#34d399', 'w przeglądarce — bez serwera'); return; }   // [AGENT-EXP] 2026-12-18 Phonon 🌐
        if (eng === 'kokoro' && kokoroWeb) { show('#34d399', 'w przeglądarce — bez serwera'); return; }   // [AGENT-EXP] 2026-12-26
        if (eng === 'neutts' && neuttsWeb) { show('#34d399', 'w przeglądarce — bez serwera'); return; }   // [AGENT-EXP] 2026-12-25 NeuTTS 🌐
        if (!WS[eng]) { show('#34d399', 'wbudowany'); return; }
        if (!quiet) show('#fcd34d', 'sprawdzam…');
        let ws = null, done = false;
        const finish = (ok) => {
            if (done || my !== probeNo) return;
            done = true;
            clearTimeout(tm);
            try { if (ws) ws.close(); } catch (e) { /* ignore */ }
            show(ok ? '#34d399' : '#f87171', ok ? 'serwer działa' : 'serwer nie odpowiada');
        };
        const tm = setTimeout(() => finish(false), 2000);
        try {
            ws = new WebSocket(WS[eng]);
            ws.onopen = () => finish(true);
            ws.onerror = () => finish(false);
            ws.onclose = () => finish(false);
        } catch (e) { finish(false); }
    }
    chrome.storage.local.get('ttsEngine', (r) => {
        const v = r && r.ttsEngine;
        sel.value = ['sherpa', 'matcha', 'xtts', 'audio8', 'f5', 'pocket', 'omnivoice', 'kokoro', 'phonon', 'neutts', 'server', 'supertonic', 'browser'].indexOf(v) >= 0 ? v : 'matcha';   // [AGENT-EXP] 2026-10-24
        srvShow();
        probe();
        phononBezSerwera();
    });
    sel.addEventListener('change', () => {
        chrome.storage.local.set({ ttsEngine: sel.value }); srvShow(); probe(); phononBezSerwera();
    });
    // [AGENT-EXP] 2026-12-27: Phonon bez zapisanego głosu = głos w przeglądarce (dawniej lektor szukał serwera :9600 i milczał)
    async function phononBezSerwera() {
        if (sel.value === 'phonon' && !(await chrome.storage.local.get('phononVoice')).phononVoice) {
            const l = baza(MLi18n.tgt());
            chrome.storage.local.set({ phononVoice: l !== 'pl' && l in JEZYKI ? 'web:' + l + '/default' : 'web:default' });
        }
    }
    chrome.storage.onChanged.addListener((ch, area) => {
        if (area === 'local' && ch.ttsEngine && ch.ttsEngine.newValue && ch.ttsEngine.newValue !== sel.value) { sel.value = ch.ttsEngine.newValue; srvShow(); probe(); }
    });
    setInterval(() => { if (WS[sel.value] && !(sel.value === 'matcha' && matchaWeb) && !(sel.value === 'phonon' && phononWeb) && !(sel.value === 'neutts' && neuttsWeb) && !(sel.value === 'kokoro' && kokoroWeb)) probe(true); }, 4000);   // [AGENT-EXP] 2026-12-18 + Phonon 🌐   // [AGENT-EXP] 2026-10-24
})();

// [AGENT-EXP] 2026-10-17: Głos dla wybranego silnika — przeniesione ze strony Ustawienia (sekcja „🎙 Silnik lektora”
// usunięta). Te same klucze storage (tts2Voice, pocketVoice, omnivoiceVoice, audio8Voice) — background/offscreen bez zmian.
// Nowy głos: dopisz go tutaj (i w VOICES serwera).
(function () {
    const eng = document.getElementById('ttsEngineSelect');
    const row = document.getElementById('ttsVoiceRow');
    const lab = document.getElementById('ttsVoiceLabel');
    const sel = document.getElementById('ttsVoiceSelect');
    const txt = document.getElementById('ttsVoiceText');
    if (!eng || !row || !lab || !sel || !txt) return;
    const TTS2 = [["", "Głos wybrany przy starcie serwera"], ["1_2026-09-08 09-04-34_(Vocals)_przyciety.wav", "Vocals — próbka 1"], ["2._Alek_Pawlikowski_prezentacja_przyciety.wav", "Alek Pawlikowski — prezentacja"], ["2._Jacek_-_prezentacja_przyciety.wav", "Jacek — prezentacja"], ["4._JACEK_BRZOSTYŃSKI_interpretacje_tekstu_przyciety.wav", "Jacek Brzostyński — interpretacje"], ["5._JACEK_BRZOSTYŃSKI_lektor_do_video_przyciety.wav", "Jacek Brzostyński — lektor do wideo"], ["Ferenc_1_przyciety.wav", "Ferenc"], ["lukasz-3_przyciety.wav", "Łukasz"], ["Marcin_demo1_przyciety.wav", "Marcin"], ["Piotr_2_1-1_przyciety.wav", "Piotr"], ["pl_LU.KO_._male_lektoring_przyciety.wav", "Męski lektoring PL"], ["zapowiedź_Jacek_Brzostynski-1_przyciety.wav", "Jacek Brzostyński — zapowiedź"]];
    const POCKET = [["ref", "Głos referencyjny (z repozytorium)"], ["mojglos", "Mój własny głos"], ["brzustynski", "Jacek Brzostyński"], ["brzustynski4", "Jacek Brzostyński (próbka 4)"], ["brzustynski5", "Jacek Brzostyński (próbka 5)"], ["jacek2", "Jacek (próbka 2)"], ["alekpawlikowski", "Alek Pawlikowski"], ["marcin", "Marcin"], ["piotr", "Piotr"], ["lukasz", "Łukasz"], ["ferenc", "Ferenc"], ["luko", "Lektor LU.KO"], ["probka2026", "Próbka 2026"], ["probka202609", "Próbka 2026-09"]];
    const OMNI = [["glos:moj_glos", "Mój głos (klon z nagrania)"], ["male, young adult, moderate pitch", "Męski · młody · neutralny"], ["male, middle-aged, low pitch", "Męski · dojrzały · niski"], ["male, middle-aged, moderate pitch", "Męski · dojrzały · neutralny"], ["male, elderly, moderate pitch", "Męski · starszy · neutralny"], ["female, young adult, moderate pitch", "Żeński · młody · neutralny"], ["female, middle-aged, moderate pitch", "Żeński · dojrzały · neutralny"], ["female, middle-aged, low pitch", "Żeński · dojrzały · niski"], ["female, young adult, high pitch", "Żeński · młody · wysoki"], ["female, elderly, moderate pitch", "Żeński · starszy · neutralny"], ["child, moderate pitch", "Dziecko"], ["teenager, moderate pitch", "Nastolatek"], ["male, young adult, moderate pitch, whisper", "Męski · szept"], ["male, young adult, moderate pitch, british accent", "Męski · brytyjski akcent"], ["female, young adult, moderate pitch, american accent", "Żeński · amerykański akcent"], ["male, young adult, very high pitch", "Męski · bardzo wysoki (test)"], ["", "Losowy (dobiera model)"]];
    // [AGENT-EXP] 2026-12-18: głosy Phonon 🌐 = pliki phonon_web/models/pl/voices/*.safetensors (nowy plik = nowy głos po ↻ rozszerzenia)
    function phononWebVoiceFiles() {
        return new Promise((res) => {
            try {
                chrome.runtime.getPackageDirectoryEntry((root) => {
                    root.getDirectory('phonon_web/models/pl/voices', {}, (dir) => {
                        const rd = dir.createReader(), out = [];
                        const next = () => rd.readEntries((es) => {
                            if (!es.length) return res(out);
                            for (const e of es) if (e.isFile && /\.safetensors$/i.test(e.name)) out.push(e.name.slice(0, -'.safetensors'.length));
                            next();
                        }, () => res(out));
                        next();
                    }, () => res([]));
                });
            } catch (e) { res([]); }
        });
    }
    // [AGENT-EXP] 2026-12-18 Phonon: głosy = pliki glosy\*.safetensors w tts maja\phonon (katalog HF gradium/phonon-voices).
    const PHONON = [["default", "Domyślny (z modelu)"], ["Karolina (K)", "Karolina (kobieta)"], ["Marta (K)", "Marta (kobieta)"], ["Natalia (K)", "Natalia (kobieta)"], ["Pawel (M)", "Paweł (mężczyzna)"], ["Lukasz (M)", "Łukasz (mężczyzna)"], ["Michal (M)", "Michał (mężczyzna)"], ["Michal 1(M)", "Michał 1 — mój głos"]];
    // [AGENT-EXP] 2026-12-18 Phonon 🌐: 'web:<plik>[:f32]' = Phonon w samym rozszerzeniu (phonon_web/), bez serwera; f32 = pełny model (wolniej).
    const PHONON_WEB = [["web:default", "🌐 Domyślny (z modelu) — w przeglądarce"], ["web:Karolina_K", "🌐 Karolina (kobieta) — w przeglądarce"], ["web:Marta_K", "🌐 Marta (kobieta) — w przeglądarce"], ["web:Natalia_K", "🌐 Natalia (kobieta) — w przeglądarce"], ["web:Pawel_M", "🌐 Paweł (mężczyzna) — w przeglądarce"], ["web:Lukasz_M", "🌐 Łukasz (mężczyzna) — w przeglądarce"], ["web:Michal_M", "🌐 Michał (mężczyzna) — w przeglądarce"], ["web:Michal_1_M", "🌐 Michał 1 — mój głos — w przeglądarce"], ["web:Michal2", "🌐 Michał 2 — w przeglądarce"], ["web:default:f32", "🌐 Domyślny (z modelu) — w przeglądarce, pełny f32"], ["web:Karolina_K:f32", "🌐 Karolina (kobieta) — w przeglądarce, pełny f32"], ["web:Marta_K:f32", "🌐 Marta (kobieta) — w przeglądarce, pełny f32"], ["web:Natalia_K:f32", "🌐 Natalia (kobieta) — w przeglądarce, pełny f32"], ["web:Pawel_M:f32", "🌐 Paweł (mężczyzna) — w przeglądarce, pełny f32"], ["web:Lukasz_M:f32", "🌐 Łukasz (mężczyzna) — w przeglądarce, pełny f32"], ["web:Michal_M:f32", "🌐 Michał (mężczyzna) — w przeglądarce, pełny f32"], ["web:Michal_1_M:f32", "🌐 Michał 1 — mój głos — w przeglądarce, pełny f32"], ["web:Michal2:f32", "🌐 Michał 2 — w przeglądarce, pełny f32"]];
    PHONON.unshift(...PHONON_WEB);
    // [AGENT-EXP] 2026-12-18: paczka do Sklepu nie ma model.safetensors (tylko q8) — wtedy pozycje „pełny f32” znikają z listy.
    fetch(chrome.runtime.getURL('phonon_web/models/pl/model.safetensors'), { method: 'HEAD' }).then((r) => { if (!r.ok) throw new Error('brak'); }).catch(() => {
        const bezF32 = (l) => l.filter((x) => !/^web:.*:f32$/.test(x[0]));
        PHONON_WEB.splice(0, PHONON_WEB.length, ...bezF32(PHONON_WEB));
        CFG.phonon.list = bezF32(CFG.phonon.list);
        if (cur === CFG.phonon) render();
    });
    // [AGENT-EXP] 2026-12-18: + głosy z folderu phonon_web/models/pl/voices, których nie ma na liście wyżej (bez wariantu f32).
    phononWebVoiceFiles().then((files) => {
        const have = new Set(PHONON_WEB.map((x) => x[0]));
        const add = files.filter((f) => !have.has('web:' + f)).map((f) => ['web:' + f, '🌐 ' + f + ' — w przeglądarce (z folderu voices)']);
        if (!add.length) return;
        const ins = (l) => { const i = l.findIndex((x) => !/^web:/.test(x[0]) || /:f32$/.test(x[0])); l.splice(i < 0 ? l.length : i, 0, ...add); };
        ins(PHONON_WEB); ins(CFG.phonon.list);
        if (cur === CFG.phonon) render();
    });
    // [AGENT-EXP] 2026-10-27: głosy Kokoro = silnik.VOICES (tts maja\kokoro). Po polsku czyta tylko pm_mateusz.
    const KOKORO = [["pm_mateusz", "Mateusz — polski (męski)"], ["af_heart", "af_heart · angielski US · kobieta"], ["af_alloy", "af_alloy · angielski US · kobieta"], ["af_aoede", "af_aoede · angielski US · kobieta"], ["af_bella", "af_bella · angielski US · kobieta"], ["af_jessica", "af_jessica · angielski US · kobieta"], ["af_kore", "af_kore · angielski US · kobieta"], ["af_nicole", "af_nicole · angielski US · kobieta"], ["af_nova", "af_nova · angielski US · kobieta"], ["af_river", "af_river · angielski US · kobieta"], ["af_sarah", "af_sarah · angielski US · kobieta"], ["af_sky", "af_sky · angielski US · kobieta"], ["am_adam", "am_adam · angielski US · mężczyzna"], ["am_echo", "am_echo · angielski US · mężczyzna"], ["am_eric", "am_eric · angielski US · mężczyzna"], ["am_fenrir", "am_fenrir · angielski US · mężczyzna"], ["am_liam", "am_liam · angielski US · mężczyzna"], ["am_michael", "am_michael · angielski US · mężczyzna"], ["am_onyx", "am_onyx · angielski US · mężczyzna"], ["am_puck", "am_puck · angielski US · mężczyzna"], ["am_santa", "am_santa · angielski US · mężczyzna"], ["bf_alice", "bf_alice · angielski UK · kobieta"], ["bf_emma", "bf_emma · angielski UK · kobieta"], ["bf_isabella", "bf_isabella · angielski UK · kobieta"], ["bf_lily", "bf_lily · angielski UK · kobieta"], ["bm_daniel", "bm_daniel · angielski UK · mężczyzna"], ["bm_fable", "bm_fable · angielski UK · mężczyzna"], ["bm_george", "bm_george · angielski UK · mężczyzna"], ["bm_lewis", "bm_lewis · angielski UK · mężczyzna"], ["ef_dora", "ef_dora · hiszpański · kobieta"], ["em_alex", "em_alex · hiszpański · mężczyzna"], ["em_santa", "em_santa · hiszpański · mężczyzna"], ["ff_siwis", "ff_siwis · francuski · kobieta"], ["hf_alpha", "hf_alpha · hindi · kobieta"], ["hf_beta", "hf_beta · hindi · kobieta"], ["hm_omega", "hm_omega · hindi · mężczyzna"], ["hm_psi", "hm_psi · hindi · mężczyzna"], ["if_sara", "if_sara · włoski · kobieta"], ["im_nicola", "im_nicola · włoski · mężczyzna"], ["pf_dora", "pf_dora · portugalski · kobieta"], ["pm_alex", "pm_alex · portugalski · mężczyzna"], ["pm_santa", "pm_santa · portugalski · mężczyzna"]];
    // [AGENT-EXP] 2026-10-17: głosy Matcha = VOICES w serwer_matcha.py (★ = nowe, naturalne; „Stary” = poprzedni, robotyczny model).
    // [AGENT-EXP] 2026-10-24: ⚡ Matcha-TTS-PL-Edge-v2 (glosy_edge_v2 w serwerze) — te same głosy, ~3× szybciej na CPU.
    // [AGENT-EXP] 2026-10-24: 🌐 'web:…' = Matcha-TTS-PL-Edge-v2 w samym rozszerzeniu (matcha_web/), bez serwera.
    // [AGENT-EXP] 2026-12-13: + michalmatcha (repo HF buteleczka23/glosy-lektorow)
    // [AGENT-EXP] 2026-12-18: bez 'web:michalmatcha' (na prośbę użytkownika); michalmatcha 2 zostaje
    const MATCHA = [["web:michalmatcha2", "🌐 michalmatcha 2 PL — F32, w przeglądarce"], ["web:male_voxcpm_4", "🌐 Męski 4 — w przeglądarce (najnowszy)"], ["web:male_voxcpm_3", "🌐 Męski 3 — niższy, w przeglądarce (nowy)"], ["web:male_voxcpm_4:elegancki", "🌐 Elegancki męski 4 — w przeglądarce (najnowszy)"], ["web:male_voxcpm_3:elegancki", "🌐 Elegancki męski 3 — w przeglądarce (nowy)"], ["web:male_voxcpm_3_pelny", "🌐 Męski 3 pełny — 88 MB, w przeglądarce"], ["web:male_voxcpm_4_pelny", "🌐 Męski 4 pełny — 88 MB, w przeglądarce"], ["web:male_voxcpm_3_pelny:elegancki", "🌐 Elegancki męski 3 pełny — 88 MB"], ["web:male_voxcpm_4_pelny:elegancki", "🌐 Elegancki męski 4 pełny — 88 MB"]];   // [AGENT-EXP] 2026-12-06: tylko głosy 3 i 4 (starsze usunięte z listy)
    // [AGENT-EXP] 2026-12-20: skąd wziąć aktualną listę głosów każdego serwera → [[id, nazwa], …]
    const srvHttp = (url) => fetch(url, { signal: AbortSignal.timeout(1500) }).then((r) => r.json())
        .then((d) => ((d && d.voices) || []).map((x) => [x.id, x.name || x.id]));
    const srvWsGlosy = (url) => new Promise((ok, no) => {   // XTTS / F5: tylko WebSocket, polecenie {cmd:'glosy'}
        const ws = new WebSocket(url), t = setTimeout(() => { ws.close(); no(new Error('timeout')); }, 1500);
        ws.onopen = () => ws.send(JSON.stringify({ cmd: 'glosy' }));
        ws.onmessage = (e) => { clearTimeout(t); ws.close(); try { ok(JSON.parse(e.data).glosy || []); } catch (er) { no(er); } };
        ws.onerror = () => { clearTimeout(t); no(new Error('ws')); };
    });
    const tts2Names = new Map(TTS2);
    const tts2Item = (f) => [f, tts2Names.get(f) || f.replace(/\.(wav|mp3)$/i, '')];
    // [AGENT-EXP] 2026-12-25 NeuTTS 🌐: głosy w rozszerzeniu (neutts_web/glosy/glosy.json) + te z serwera, jeśli działa
    const neuttsWebGlosy = () => fetch(chrome.runtime.getURL('neutts_web/glosy/glosy.json')).then((r) => r.json())
        .then((l) => l.map((g) => ['web:' + g.id, '🌐 ' + g.id + ' — w przeglądarce']));
    const SRV_VOICES = {
        pocket: () => srvHttp('http://127.0.0.1:9201/voices').then((vs) => { const k = new Map(POCKET); return vs.map(([id, n]) => [id, k.get(id) || n]); }),
        neutts: () => Promise.all([neuttsWebGlosy(), srvHttp('http://127.0.0.1:9701/voices').catch(() => [])]).then(([w, s]) => w.concat(s)),   // [AGENT-EXP] 2026-12-25 NeuTTS
        audio8: () => srvHttp('http://127.0.0.1:9301/voices'),
        xtts: () => srvWsGlosy('ws://127.0.0.1:8000').then((vs) => vs.map(tts2Item)),
        f5: () => srvWsGlosy('ws://127.0.0.1:9400').then((vs) => vs.map((n) => tts2Item(n + '.wav')))   // F5 podaje nazwy bez .wav; klucz tts2Voice wspólny z XTTS
    };
    const CFG = {
        matcha: { k: 'matchaVoice', def: 'web:male_voxcpm_4:elegancki', label: 'Głos Matcha-TTS', list: MATCHA },
        sherpa: { k: 'customVoice', def: '', label: 'Głos Sherpa/Piper (lista „Własny głos”)', sherpa: true, list: [] },   // [AGENT-EXP] 2026-11-29
        xtts: { k: 'tts2Voice', def: '', label: 'Próbka głosu (folder tts2\\probki glosu)', list: TTS2 },
        f5: { k: 'tts2Voice', def: '', label: 'Próbka głosu (lektormarekf5tts\\probki)', list: TTS2 },
        pocket: { k: 'pocketVoice', def: 'ref', label: 'Głos Pocket-TTS-PL', list: POCKET },
        omnivoice: { k: 'omnivoiceVoice', def: 'male, young adult, moderate pitch', label: 'Głos OmniVoice', list: OMNI },
        kokoro: { k: 'kokoroVoice', def: 'pm_mateusz', label: 'Głos Kokoro, Kitten, MeloTTS, Africa', list: KOKORO },   // [AGENT-EXP] 2026-10-27
        phonon: { k: 'phononVoice', def: 'default', label: 'Głos Phonon', list: PHONON },   // [AGENT-EXP] 2026-12-18 Phonon
        neutts: { k: 'neuttsVoice', def: 'web:moj_glos', label: 'Głos NeuTTS PL', list: [['web:moj_glos', '🌐 moj_glos — w przeglądarce']] },   // [AGENT-EXP] 2026-12-25 NeuTTS: reszta głosów z serwera (SRV_VOICES)
        audio8: { k: 'audio8Voice', def: 'default', label: 'Głos Audio8 (ID katalogu w voices\\)', text: true },
        server: { k: 'serverVoice', def: '', label: 'Głos na serwerze (ID; puste = domyślny serwera)', text: true, allowEmpty: true },   // [FIX 2026-11-02]
        // [VOX] 2026-10-20: Supertonic 3 — 4 głosy wbudowane w model (VoxNemesis)
        supertonic: { k: 'supertonicVoice', def: 'Supertonic M1', label: 'Głos Supertonic', list: ['M', 'F'].flatMap((p) => [1, 2, 3, 4, 5].map((n) => ['Supertonic ' + p + n, (p === 'M' ? 'Męski ' : 'Żeński ') + n])) },   // [AGENT-EXP] 2026-12-26: + głosy 3–5
        // [AGENT-EXP] 2026-10-21: 🗣 głosy przeglądarki — lista z dokumentu lektora (BROWSER_TTS_VOICES), '' = automatycznie
        browser: { k: 'browserVoice', def: '', label: 'Głos przeglądarki', dyn: true, list: null }
    };
    // [AGENT-EXP] 2026-12-26: język Phonona i model pobierany z internetu: stan, ⬇, 🗑 (Phonon w przeglądarce, NeuTTS). Bez klikania lektor pobierze go sam przy pierwszym czytaniu.
    const jezRow = document.getElementById('phononJezykRow'), jezSel = document.getElementById('phononJezyk');
    const mRow = document.getElementById('modelRow'), mStan = document.getElementById('modelStan'), mPob = document.getElementById('modelPobierz'),
        mUsun = document.getElementById('modelUsun'), mStrona = document.getElementById('modelStrona');
    const phononWPaczce = fetch(chrome.runtime.getURL('phonon_web/models/pl/model.q8.gguf'), { method: 'HEAD' }).then((r) => r.ok, () => false);
    const mTrwa = new Map();   // adres modelu → 'Pobieram…' (póki popup otwarty)
    let mNo = 0, mCur = null;
    // [AGENT-EXP] 2026-12-26: jak zdobyć model za kontem Hugging Face
    const KROKI_KONTO = ['Ten model wymaga darmowego konta Hugging Face. Zrób to w tej przeglądarce:',
        '1. Otwórz stronę modelu (przycisk niżej).',
        '2. Zaloguj się. Nie masz konta? Załóż darmowe na stronie huggingface.co/join',
        '3. Na stronie modelu zaakceptuj warunki autorów. Trzeba to zrobić osobno dla każdego języka.',
        '4. Wróć tutaj i pobierz model (przycisk ⬇).'];
    // Czego brakuje wybranemu głosowi: { lista, konto, jest, wpis + pobierz (Matcha, Supertonic, katalog) } albo null
    async function stanModelu(silnik) {
        const r = await chrome.storage.local.get(['phononVoice', 'neuttsVoice', 'kokoroVoice', 'customVoice', 'customVoiceList', 'matchaVoice', 'matchaWebTryb']);
        const glos = silnik === 'phonon' ? String(r.phononVoice || '') : silnik === 'neutts' ? String(r.neuttsVoice || 'web:') : silnik === 'kokoro' ? String(r.kokoroVoice || '') : '';
        const jez = jezykGlosu(glos);
        let m = null;
        if (/^web:/.test(glos)) {
            if (silnik === 'neutts') m = { lista: NEUTTS_PLIKI, konto: false };
            else if (silnik === 'kokoro') m = plikiKokoro(glos) && { lista: plikiKokoro(glos), konto: false };   // [AGENT-EXP] 2026-12-26
            else if (jez !== 'pl' || !(await phononWPaczce)) m = { lista: pliki(jez), konto: JEZYKI[jez].konto, strona: strona(jez) };
        }
        if (silnik === 'sherpa' && !(r.customVoice && r.customVoice.enabled)) {   // [AGENT-EXP] 2026-12-26: język tylko z katalogu (np. khmerski) — jeden przycisk zamiast szukania w „Językach świata”
            const wpis = (LANG_STORE.catalog || []).find((e) => ['piper', 'coqui', 'mms'].includes(e.type) && wJezykuLektora(e));
            const wlasne = (r.customVoiceList || []).some((x) => !x.lang || tenSam(x.lang, MLi18n.tgt()));   // ma swój głos — niech go wybierze, zamiast ściągać nowy
            if (wpis) m = { wpis, pobierz: () => langDownload(wpis), nieSam: wlasne, lista: [[wpis.url, (wpis.sizeMb || 114) * 1e6]], konto: false };
        }
        const mv = silnik === 'matcha' && String(r.matchaVoice || 'web:male_voxcpm_4:elegancki').match(/^web:([^:]+)/);   // [AGENT-EXP] 2026-12-26: Matcha i Supertonic też od razu po wyborze
        if (mv && !(await voiceGet('matcha/' + mv[1] + '/_ok')) && !(await voiceGet('matcha/' + mv[1] + '/_ok32'))) {
            const e = MATCHA_STORE.find((x) => x.mv === mv[1]);
            const wpis = e && (e.noInt8 || (!e.full && r.matchaWebTryb === 'cpu_fp32')) ? MATCHA_F32_STORE.find((x) => x.mv === mv[1]) : e;
            if (wpis) m = { wpis, pobierz: () => matchaDownload(wpis, true), lista: [[wpis.id, wpis.sizeMb * 1e6]], konto: false };
        }
        if (silnik === 'supertonic') {
            await supertonicRefreshState();
            const wpis = SUPERTONIC_STORE[0];
            if (LANG_STORE.supertonic !== 'ok') m = { wpis, pobierz: () => supertonicDownload(wpis), lista: [[wpis.id, wpis.sizeMb * 1e6]], konto: false };
        }
        if (m) m.jest = !m.wpis && await saWszystkie(m.lista);
        return { m, jez };
    }
    async function modelRender(blad) {
        const my = ++mNo, silnik = eng.value;
        const { m, jez } = await stanModelu(silnik);
        if (my !== mNo) return;
        let stan = '';
        const jest = !!m && m.jest;
        mCur = m;
        jezRow.style.display = silnik === 'phonon' ? '' : 'none';
        if (silnik === 'phonon') {
            const nazwy = LANG_PL;
            if (tenSam(jez, MLi18n.tgt())) jezRow.style.display = 'none';   // [AGENT-EXP] 2026-12-26: język wybiera „Język lektora”; tu tylko, gdy głos jest w innym
            jezSel.replaceChildren(...Object.keys(JEZYKI).filter((j) => j === jez || tenSam(j, MLi18n.tgt())).map((j) => new Option(nazwy.of(j) + (j !== 'pl' && JEZYKI[j].konto ? ' 🔑' : ''), j)));
            jezSel.value = jez;
        }
        mRow.style.display = m ? '' : 'none';
        if (!m) return;
        const trwa = m.wpis ? LANG_STORE.busy[m.wpis.id] && 'Pobieram głos. Nie zamykaj tego okna.' : mTrwa.get(m.lista.at(-1)[0]), mb = Math.round(m.lista.reduce((s, x) => s + x[1], 0) / 1e6);
        if (trwa) stan = trwa;
        else if (jest) stan = '✓ Model pobrany — działa bez internetu.';
        else stan = (blad ? '⛔ Nie udało się pobrać: ' + blad + '\n' : '')
            + (m.konto ? KROKI_KONTO.map((k) => MLi18n.t(k)).join('\n')   // osobno: słownik menu zna pojedyncze kroki
                : m.wpis ? 'W tym języku jest głos do pobrania. Kliknij „Pobierz”, a włączy się sam.' : 'Model nie jest jeszcze pobrany. Pobierz go teraz albo lektor zrobi to sam przy pierwszym czytaniu.') + '\nRozmiar: ' + mb + ' MB';
        mStan.style.whiteSpace = 'pre-line';
        mStan.textContent = stan;
        mPob.style.display = jest || trwa ? 'none' : '';
        mUsun.style.display = jest && !trwa && !m.lista.some((x) => x[0].startsWith(WLASNE)) ? '' : 'none';   // własny głos kasuje się na liście głosów z folderu
        mStrona.style.display = m.konto && !jest ? '' : 'none';
        if (m.strona) mStrona.href = m.strona;
    }
    jezSel.addEventListener('change', () => chrome.storage.local.set({ phononVoice: jezSel.value === 'pl' ? 'web:default' : 'web:' + jezSel.value + '/default' }));
    window.mlPostep = (t) => { if (mCur && mCur.wpis && LANG_STORE.busy[mCur.wpis.id]) mStan.textContent = t; };
    // [AGENT-EXP] 2026-12-26: wybrany głos, którego nie ma, pobiera się od razu — jak ⬇ w „Językach świata”. Model za kontem Hugging Face czeka na użytkownika.
    async function autoPobierz() {
        const { m } = await stanModelu(eng.value);
        if (m && !m.jest && !m.konto && !m.nieSam) pobierzModel(m);
    }
    // Głos serwera Kokoro przy wyłączonym serwerze → ten sam głos 🌐
    const kokoroNaWeb = async () => {
        const v = String((await chrome.storage.local.get('kokoroVoice')).kokoroVoice || 'pm_mateusz'), web = /^web:/.test(v) ? '' : kokoroBezSerwera(v);
        if (eng.value !== 'kokoro' || !web) return;
        const dziala = await new Promise((ok) => { const ws = new WebSocket('ws://127.0.0.1:9500'), t = setTimeout(() => { ws.close(); ok(false); }, 1500); ws.onopen = () => { clearTimeout(t); ws.close(); ok(true); }; ws.onerror = () => { clearTimeout(t); ok(false); }; });
        if (!dziala) await chrome.storage.local.set({ kokoroVoice: web });
    };
    window.mlAutoPobierz = () => kokoroNaWeb().then(autoPobierz);
    mPob.addEventListener('click', () => pobierzModel(mCur));
    async function pobierzModel(m) {
        const id = m.lista.at(-1)[0];
        if (m.wpis) { if (!LANG_STORE.busy[m.wpis.id]) m.pobierz(); return; }
        if (mTrwa.has(id)) return;
        let blad = '', przekazane = false;
        mTrwa.set(id, 'Pobieram…');
        modelRender();
        try {
            await pobierzWszystkie(m.lista, { konto: m.konto, onProg: (n, razem) => {
                if (!przekazane && !m.konto) { przekazane = true; chrome.runtime.sendMessage({ action: 'MODEL_POBIERZ', lista: m.lista }).catch(() => {}); }   // zamknięty popup: dokończy dokument lektora
                const t = 'Pobieram: ' + Math.floor(n / 1e6) + ' / ' + Math.round(razem / 1e6) + ' MB. ' + (m.konto ? 'Nie zamykaj tego okna.' : 'Możesz zamknąć to okno.');
                if (mTrwa.get(id) === t) return;
                mTrwa.set(id, t);
                if (mCur && mCur.lista.at(-1)[0] === id) mStan.textContent = t;
            } });
        } catch (e) { blad = (e && e.message) || String(e); }
        mTrwa.delete(id);
        modelRender(mCur && mCur.lista.at(-1)[0] === id ? blad : '');
    }
    mUsun.addEventListener('click', async () => {
        await usunWszystkie(mCur.lista);
        try { chrome.runtime.sendMessage({ action: 'TTS_RESTART_OFFSCREEN' }); } catch (e) {}   // działający lektor trzyma model w pamięci RAM
        modelRender();
    });
    let cur = null, renderNo = 0;
    window.mlVoiceRender = () => render();   // [AGENT-EXP] 2026-11-29: odświeżenie po pobraniu/skasowaniu Matchy (langRender)
    function render() {
        modelRender();
        cur = CFG[eng.value] || null;
        if (!cur) { row.style.display = 'none'; return; }
        row.style.display = '';
        lab.textContent = cur.label;
        sel.style.display = cur.text ? 'none' : '';
        txt.style.display = cur.text ? '' : 'none';
        const c = cur;
        if (c === CFG.phonon && !c.fetched) {   // [AGENT-EXP] 2026-12-18 Phonon: głosy z folderu glosy\ na serwerze (nowy plik = nowy głos)
            c.fetched = true;
            const known = new Map(PHONON);
            fetch('http://127.0.0.1:9601/voices', { signal: AbortSignal.timeout(1500) }).then((r) => r.json()).then((d) => {
                const vs = (d && d.voices) || [];
                if (vs.length) { c.list = PHONON_WEB.concat(vs.map((x) => [x.id, known.get(x.id) || x.name])); if (cur === c) render(); }   // [AGENT-EXP] 2026-12-18: + głosy 🌐
            }).catch(() => {});   // serwer wyłączony — zostaje stała lista PHONON
        }
        if (c === CFG.omnivoice && !c.fetched) {   // [AGENT-EXP] 2026-12-20: głosy z serwera OmniVoice (folder glosy\ czytany na nowo — nowy plik = nowy głos po ponownym otwarciu popupu)
            c.fetched = true;
            fetch('http://127.0.0.1:9101/voices', { signal: AbortSignal.timeout(1500) }).then((r) => r.json()).then((d) => {
                const vs = (d && d.voices) || [];
                if (vs.length) { c.list = vs.map((x) => [x.id, x.name]); if (cur === c) render(); }
            }).catch(() => {});   // serwer wyłączony — zostaje stała lista OMNI
        }
        // [AGENT-EXP] 2026-12-20: Pocket / Audio8 / XTTS / F5 — lista głosów z folderu na serwerze (czytany przy każdym pytaniu,
        // nowy plik = nowy głos po ponownym otwarciu popupu); serwer wyłączony = zostaje stała lista (Audio8: pole tekstowe)
        if (SRV_VOICES[eng.value] && !c.fetched) {
            c.fetched = true;
            SRV_VOICES[eng.value]().then((vs) => {
                if (!vs || !vs.length) return;
                c.list = (c === CFG.xtts || c === CFG.f5 ? [TTS2[0]] : []).concat(vs);
                c.text = false;
                if (cur === c) render();
            }).catch(() => {});
        }
        if (c.dyn && !c.list) {   // [AGENT-EXP] 🗣 lista głosów przychodzi z offscreen
            c.list = [['', 'Automatycznie — wczytuję głosy…']];
            chrome.runtime.sendMessage({ action: 'BROWSER_TTS_VOICES' }, (r) => {
                void chrome.runtime.lastError;
                const vs = (r && r.voices) || [];
                c.list = [['', 'Automatycznie' + (r && r.selected ? ' (' + r.selected + ')' : ' (najlepszy)')]]
                    .concat(vs.map((v) => [v.name, v.name + (v.local ? ' · lokalny' : ' · sieciowy')]));
                if (cur === c) render();
            });
        }
        const my = ++renderNo;
        chrome.storage.local.get([c.k, 'matchaImported', 'customVoiceList', 'neuttsImported', 'wlasneGlosy'], async (r) => {
            if (cur !== c) return;
            let v = r && typeof r[c.k] === 'string' ? r[c.k] : c.def;
            if (c.text) { txt.value = v || c.def; return; }
            let items = c.list;
            if (c.sherpa) {   // [AGENT-EXP] 2026-11-29: te same głosy co lista „Własny głos”; wybór = ▶ tam
                const cv = r && r.customVoice;
                v = cv && cv.enabled ? cv.id : '';
                items = [['', '— żaden (wybierz albo wczytaj głos) —']].concat(((r && r.customVoiceList) || []).filter((x) => MLi18n.tgt() === 'pl' || !x.lang || x.id === v || tenSam(x.lang, MLi18n.tgt())).map((x) => [x.id, (x.name || x.id) + ' (' + fmtBytes(x.sizeOnnx) + ')']));
            }
            if (c === CFG.phonon && jezykGlosu(v) !== 'pl') {   // [AGENT-EXP] 2026-12-26: inny język = głosy z Hugging Face (gradium/phonon-voices)
                const j = jezykGlosu(v);
                items = [['web:' + j + '/default', '🌐 Domyślny (z modelu)']].concat(GLOSY[j].map(([id, imie, p]) => ['web:' + j + '/' + id, '🌐 ' + imie + (p === 'k' ? ' (kobieta)' : p === 'm' ? ' (mężczyzna)' : ' (postać)')]));
            }
            const jl = baza(MLi18n.tgt());   // [AGENT-EXP] 2026-12-26: głosy w języku lektora
            if (c === CFG.kokoro) items = glosyJezyka(jl).concat((jl === 'pl' ? items : jl === 'en' ? items.filter((x) => /angielski/.test(x[1])) : []).map(([id, n]) => [id, n + ' · :9500']));
            const moje = ((r && r.wlasneGlosy) || []).filter((g) => CFG[g.silnik] === c && (c === CFG.supertonic || tenSam(g.lang, jl)));   // [AGENT-EXP] 2026-12-26
            if (moje.length) items = moje.map((g) => [g.set[c.k], '➕ ' + g.nazwa + ' — własny, w przeglądarce']).concat(items);
            if (c === CFG.matcha && jl !== 'pl') items = listaJezyka(jl);
            if (c === CFG.neutts) {   // [AGENT-EXP] 2026-12-26: + głosy dodane z plików .glos
                const dodane = ((r && r.neuttsImported) || []).map((x) => ['web:' + x.id, '➕ ' + x.nazwa + ' — dodany, w przeglądarce']);
                items = dodane.concat(items);
            }
            if (c === CFG.matcha) {   // [AGENT-EXP] 2026-11-25: + głosy Matcha wczytane z folderu (spoza listy)
                const extra = (jl === 'pl' && r && r.matchaImported || []).map((x) => x && x.mv).filter((mv) => mv && !items.some(([val]) => val === 'web:' + mv));
                if (extra.length) items = items.slice(0, 1).concat(extra.map((mv) => ['web:' + mv, '🌐 ' + mv + ' — z folderu, w przeglądarce']), items.slice(1));
                // [AGENT-EXP] 2026-11-29: pobrane (Języki świata / z folderu) z ✓ na górze
                const got = {};
                for (const [val] of items) {
                    const mv = /^web:/.test(val) ? val.split(':')[1] : '';
                    if (mv && !(mv in got)) { try { got[mv] = !!(await voiceGet('matcha/' + mv + '/_ok') || await voiceGet('matcha/' + mv + '/_ok32')); } catch (e) { got[mv] = false; } }
                }
                if (my !== renderNo || cur !== c) return;
                const isGot = ([val]) => /^web:/.test(val) && got[val.split(':')[1]];
                items = items.filter(isGot).map(([val, t]) => [val, '✓ ' + t]).concat(items.filter((x) => !isGot(x)));
            }
            sel.innerHTML = '';
            items.forEach(([val, t]) => { const o = document.createElement('option'); o.value = val; o.textContent = t; sel.appendChild(o); });
            if (!items.some(([val]) => val === v)) {   // głos spoza listy (np. dopisany ręcznie) — pokaż, nie gub
                const o = document.createElement('option'); o.value = v; o.textContent = (c === CFG.kokoro && glosKokoro(v) ? '🌐 ' + glosKokoro(v).nazwa : v) || '(pusty)'; sel.appendChild(o);
            }
            sel.value = v;
        });
    }
    sel.addEventListener('change', () => {
        if (cur && cur.sherpa) {   // [AGENT-EXP] 2026-11-29: jak ▶ / ✕ na liście „Własny głos”
            if (!sel.value) { const d = document.getElementById('customVoiceDisable'); if (d) d.click(); return; }
            loadVoiceState().then(({ list }) => { const x = list.find((y) => y.id === sel.value); if (x) activateVoice(x); });
            return;
        }
        if (cur && !cur.text) chrome.storage.local.set({ [cur.k]: sel.value }, window.mlAutoPobierz);
    });
    txt.addEventListener('change', () => { if (cur && cur.text) chrome.storage.local.set({ [cur.k]: cur.allowEmpty ? txt.value.trim() : (txt.value.trim() || cur.def) }); });   // [FIX 2026-11-02] allowEmpty
    eng.addEventListener('change', () => { render(); window.mlAutoPobierz(); });
    chrome.storage.onChanged.addListener((ch, area) => {
        if (area === 'local' && (ch.ttsEngine || ch.matchaImported || ch.customVoiceList || ch.neuttsImported || ch.wlasneGlosy || (cur && ch[cur.k]))) setTimeout(render, 0);   // [AGENT-EXP] 2026-11-25: + matchaImported; 2026-11-29: + customVoiceList
    });
    chrome.storage.local.get('ttsEngine', () => setTimeout(() => { render(); kokoroNaWeb(); }, 0));   // po ustawieniu eng.value przez blok wyżej
})();

// [AGENT-EXP] 2026-12-26: własne głosy NeuTTS 🌐: dodawanie z folderu (importOneVoice), lista z ▶ i 🗑 (neuttsRows). Plik .glos (JSON: typ, nazwa, tekst, mtv w base64) robi
// program „Lektor NeuTTS”. Dane: IndexedDB 'neutts/<id>' (czyta je neutts_web/worker.js), lista: storage neuttsImported [{ id, nazwa }].
// id ma znacznik czasu: poprawiony głos o tej samej nazwie nie gra ze starych nagrań zapisanych na dysku.
async function neuttsDodajGlos(plik) {
    let g, mtv;
    try {
        if (plik.size > 20 * 1024 * 1024) throw 0;
        g = JSON.parse(await plik.text());
        mtv = Uint8Array.from(atob(g.mtv), (z) => z.charCodeAt(0));
    } catch (e) { g = null; }
    if (!g || g.typ !== 'neutts-glos' || typeof g.nazwa !== 'string' || !g.nazwa.trim() || typeof g.tekst !== 'string' || !g.tekst.trim()
        || String.fromCharCode(...mtv.slice(0, 4)) !== 'MTV1') throw new Error('to nie jest plik głosu .glos z programu Lektor NeuTTS');
    const nazwa = g.nazwa.trim().slice(0, 80), id = nazwa + '#' + Date.now().toString(36);
    await voicePut('neutts/' + id, { tekst: g.tekst, mtv });
    const lista = (await chrome.storage.local.get('neuttsImported')).neuttsImported || [];
    const stare = lista.filter((x) => x.nazwa === nazwa);
    await chrome.storage.local.set({ neuttsImported: lista.filter((x) => x.nazwa !== nazwa).concat({ id, nazwa }), neuttsVoice: 'web:' + id, ttsEngine: 'neutts' });
    for (const x of stare) await voiceDel('neutts/' + x.id);
    return nazwa;
}
const WLASNE_SILNIK = { kokoro: 'Kokoro', phonon: 'Phonon', supertonic: 'Supertonic' };
// Wiersz listy głosów z folderu: ▶ włącz, 🗑 usuń
function wierszGlosu(nazwa, silnik, isAct, wlacz, usun) {
    const row = document.createElement('div'), label = document.createElement('span');
    row.className = 'list-row';
    label.className = 'name' + (isAct ? ' active' : '');
    label.textContent = (isAct ? '● ' : '○ ') + '🌐 ' + nazwa + ' (' + silnik + ')';
    row.appendChild(label);
    const guzik = (znak, tytul, klasa, f) => { const b = document.createElement('button'); b.textContent = znak; b.title = tytul; b.className = klasa; b.addEventListener('click', f); row.appendChild(b); };
    if (!isAct) guzik('▶', 'Aktywuj ten głos', 'mini ok', wlacz);
    guzik('🗑', 'Usuń ten głos z pamięci', 'mini danger', usun);
    return row;
}
// [AGENT-EXP] 2026-12-26: własne głosy Kokoro, Phonon i Supertonic (importWlasne)
async function wlasneRows() {
    const { wlasneGlosy: lista = [], ttsEngine } = await chrome.storage.local.get(['wlasneGlosy', 'ttsEngine']);
    const teraz = await chrome.storage.local.get(['kokoroVoice', 'phononVoice', 'supertonicVoice']);
    const DOMYSLNE = { kokoro: { kokoroVoice: 'web:pl/pm_mateusz' }, phonon: { phononVoice: 'web:default' }, supertonic: { supertonicVoice: 'Supertonic M1' } };
    return lista.map((g) => {
        const wybrany = Object.entries(g.set).every(([k, v]) => k === 'ttsEngine' || teraz[k] === v);
        return wierszGlosu(g.nazwa, WLASNE_SILNIK[g.silnik], wybrany && ttsEngine === g.silnik,
            () => chrome.storage.local.set(g.set, () => window.mlAutoPobierz && window.mlAutoPobierz()),
            async () => {
                const reszta = ((await chrome.storage.local.get('wlasneGlosy')).wlasneGlosy || []).filter((x) => x.id !== g.id);
                await chrome.storage.local.set({ wlasneGlosy: reszta, ...(wybrany ? DOMYSLNE[g.silnik] : {}) });
                for (const [pamiec, url] of g.pliki) if (!reszta.some((x) => x.pliki.some((p) => p[1] === url))) await (await caches.open(pamiec)).delete(url);   // wspólny model zostaje dla drugiego głosu
                $('customVoiceStatus').textContent = '🗑 Usunięto „' + g.nazwa + '”.';
            });
    });
}
// Wiersze na liście „Własny głos” (jak matchaDownloadedRows): ▶ włącz, 🗑 usuń.
async function neuttsRows() {
    const { neuttsImported: lista = [], neuttsVoice, ttsEngine } = await chrome.storage.local.get(['neuttsImported', 'neuttsVoice', 'ttsEngine']);
    return lista.map((g) => {
        const isAct = ttsEngine === 'neutts' && neuttsVoice === 'web:' + g.id;
        const row = document.createElement('div');
        row.className = 'list-row';
        const label = document.createElement('span');
        label.className = 'name' + (isAct ? ' active' : '');
        label.textContent = (isAct ? '● ' : '○ ') + '🌐 ' + g.nazwa + ' (NeuTTS)';
        row.appendChild(label);
        if (!isAct) {
            const act = document.createElement('button');
            act.textContent = '▶';
            act.title = 'Aktywuj ten głos';
            act.className = 'mini ok';
            act.addEventListener('click', () => chrome.storage.local.set({ ttsEngine: 'neutts', neuttsVoice: 'web:' + g.id }, () => {
                $('customVoiceStatus').textContent = '✓ Włączono „' + g.nazwa + '” (silnik mowy: NeuTTS).';
            }));
            row.appendChild(act);
        }
        const del = document.createElement('button');
        del.textContent = '🗑';
        del.title = 'Usuń ten głos z pamięci';
        del.className = 'mini danger';
        del.addEventListener('click', async () => {
            const r = await chrome.storage.local.get(['neuttsImported', 'neuttsVoice']);
            const zmiana = { neuttsImported: (r.neuttsImported || []).filter((x) => x.id !== g.id) };
            if (r.neuttsVoice === 'web:' + g.id) zmiana.neuttsVoice = 'web:moj_glos';
            await chrome.storage.local.set(zmiana);
            await voiceDel('neutts/' + g.id);
            $('customVoiceStatus').textContent = '🗑 Usunięto „' + g.nazwa + '”.';
        });
        row.appendChild(del);
        return row;
    });
}
chrome.storage.onChanged.addListener((ch, area) => {
    if (area === 'local' && (ch.neuttsImported || ch.neuttsVoice || ch.ttsEngine || ch.wlasneGlosy || ch.kokoroVoice || ch.phononVoice || ch.supertonicVoice)) refreshCustomVoiceUi();
});

// [AGENT-EXP] 2026-10-17: checkbox „Buforuj przy zatrzymanym filmie” (preloadWhilePaused, domyślnie włączony).
(function () {
    const chk = document.getElementById('bufPauzaCheck');
    if (!chk) return;
    chrome.storage.local.get('preloadWhilePaused', (r) => { chk.checked = !(r && r.preloadWhilePaused === false); });
    chk.addEventListener('change', () => chrome.storage.local.set({ preloadWhilePaused: chk.checked }));
    chrome.storage.onChanged.addListener((ch, area) => {
        if (area === 'local' && ch.preloadWhilePaused) chk.checked = ch.preloadWhilePaused.newValue !== false;
    });
})();

// [FIX 2026-11-02] 🔉 checkbox „Ściszaj film tylko, gdy lektor mówi” (duckWhileSpeaking, od 3.7.1 domyślnie wł.)
(function () {
    const chk = document.getElementById('duckWhileCheck');
    if (!chk) return;
    chrome.storage.local.get('duckWhileSpeaking', (r) => { chk.checked = !r || r.duckWhileSpeaking !== false; });   // [FIX 2026-11-22] domyślnie wł.
    chk.addEventListener('change', () => {
        const o = { duckWhileSpeaking: chk.checked };
        if (chk.checked) o.duckInstant = false;   // [FIX 2026-11-22b] tryby się wykluczają
        chrome.storage.local.set(o);
    });
    chrome.storage.onChanged.addListener((ch, area) => { if (area === 'local' && ch.duckWhileSpeaking) chk.checked = !!ch.duckWhileSpeaking.newValue; });
})();

// [FIX 2026-11-22] 🔉 checkbox „Ściszaj i przywracaj natychmiast” (duckInstant, domyślnie wył.) — film cichnie od razu, gdy lektor
// zaczyna mówić, i wraca od razu, gdy skończy (bez płynnego przejścia ~0,25 s).
(function () {
    const chk = document.getElementById('duckInstantCheck');
    if (!chk) return;
    chrome.storage.local.get('duckInstant', (r) => { chk.checked = !!(r && r.duckInstant); });
    chk.addEventListener('change', () => {
        // [FIX 2026-11-22b] dwa tryby się wykluczają: „natychmiast” odznacza „płynnie” (i odwrotnie)
        const o = { duckInstant: chk.checked };
        if (chk.checked) o.duckWhileSpeaking = false;
        chrome.storage.local.set(o);
    });
    chrome.storage.onChanged.addListener((ch, area) => { if (area === 'local' && ch.duckInstant) chk.checked = !!ch.duckInstant.newValue; });
})();

// [AGENT-EXP] 2026-10-26: checkbox „Auto-nadrabianie” (autoCatchup, domyślnie włączony — jak w Ustawieniach).
(function () {
    const chk = document.getElementById('autoCatchupCheck');
    if (!chk) return;
    chrome.storage.local.get('autoCatchup', (r) => { chk.checked = !(r && r.autoCatchup === false); });
    chk.addEventListener('change', () => chrome.storage.local.set({ autoCatchup: chk.checked }));
    chrome.storage.onChanged.addListener((ch, area) => {
        if (area === 'local' && ch.autoCatchup) chk.checked = ch.autoCatchup.newValue !== false;
    });
})();

// [AGENT-EXP] 2026-12-27: checkbox „Zwalniaj film przy długich kwestiach” (slowVideo, domyślnie wyłączony).
(function () {
    const chk = document.getElementById('slowVideoCheck');
    if (!chk) return;
    chrome.storage.local.get('slowVideo', (r) => { chk.checked = !!(r && r.slowVideo); });
    chk.addEventListener('change', () => chrome.storage.local.set({ slowVideo: chk.checked }));
    chrome.storage.onChanged.addListener((ch, area) => { if (area === 'local' && ch.slowVideo) chk.checked = !!ch.slowVideo.newValue; });
})();

// [AGENT-EXP] 2026-10-17: „💾 Zapisz bufor filmu” — kwestie z RAM aktywnej karty → ZIP w Pobranych.
(function () {
    const btn = document.getElementById('saveBufferBtn');
    const info = document.getElementById('saveBufferInfo');
    if (!btn || !info) return;
    btn.addEventListener('click', async () => {
        btn.disabled = true;
        info.textContent = 'zapisuję…';
        try {
            const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
            const r = await chrome.runtime.sendMessage({ action: 'TTS_SAVE_BUFFER', tabId: tab && tab.id, title: tab && tab.title });
            info.textContent = r && r.ok
                ? '✔ ' + r.count + ' kwestii, ' + (r.sizeBytes / 1048576).toFixed(1) + ' MB → zapisano'
                : '✖ ' + ((r && r.error) || 'nie udało się');
        } catch (e) {
            info.textContent = '✖ ' + ((e && e.message) || e);
        }
        btn.disabled = false;
    });
})();

// [AGENT-EXP] 2026-11-29: „📂 Wczytaj bufor filmu” — ZIP z „💾 Zapisz bufor filmu” → WAV-y do IndexedDB 'lektorTtsCache'
// (ta sama baza co nagrania lektora na dysku, to samo pochodzenie rozszerzenia) pod kluczem ze spis.json. Odtwarzanie
// niczego nie wie o imporcie: kwestia z tym samym silnikiem/głosem/tekstem gra „z dysku” zamiast syntezy.
// Nasz ZIP jest bez kompresji, więc każdy plik to po prostu kawałek pliku (file.slice).
async function bufZipEntries(file) {
    const tailLen = Math.min(file.size, 65557);
    const tail = new DataView(await file.slice(file.size - tailLen).arrayBuffer());
    let eocd = -1;
    for (let i = tailLen - 22; i >= 0; i--) if (tail.getUint32(i, true) === 0x06054b50) { eocd = i; break; }
    if (eocd < 0) throw new Error('to nie jest plik ZIP');
    const count = tail.getUint16(eocd + 10, true), cSize = tail.getUint32(eocd + 12, true), cOff = tail.getUint32(eocd + 16, true);
    const cd = new DataView(await file.slice(cOff, cOff + cSize).arrayBuffer());
    const dec = new TextDecoder(), out = new Map();
    for (let i = 0, p = 0; i < count; i++) {
        if (cd.getUint32(p, true) !== 0x02014b50) throw new Error('uszkodzony ZIP');
        const method = cd.getUint16(p + 10, true), size = cd.getUint32(p + 20, true);
        const nLen = cd.getUint16(p + 28, true), xLen = cd.getUint16(p + 30, true), cLen = cd.getUint16(p + 32, true);
        const lOff = cd.getUint32(p + 42, true);
        const name = dec.decode(new Uint8Array(cd.buffer, cd.byteOffset + p + 46, nLen));
        p += 46 + nLen + xLen + cLen;
        if (method !== 0) throw new Error('ZIP spakowany ponownie (z kompresją) — użyj oryginalnego pliku z „Zapisz bufor filmu”');
        const lh = new DataView(await file.slice(lOff, lOff + 30).arrayBuffer());
        const start = lOff + 30 + lh.getUint16(26, true) + lh.getUint16(28, true);
        out.set(name, { start, size });
    }
    return out;
}
async function bufImportZip(file) {
    const ent = await bufZipEntries(file);
    const sp = ent.get('spis.json');
    if (!sp) throw new Error('w ZIP-ie nie ma spis.json — to nie jest zapis bufora');
    const spis = JSON.parse(await file.slice(sp.start, sp.start + sp.size).text());
    const items = (spis.kwestie || []).filter((k) => k && k.klucz && ent.has(k.plik));
    if (!items.length) throw new Error('stary zapis (bez kluczy) — tego pliku nie da się wczytać, zapisz bufor jeszcze raz');
    const db = await new Promise((res, rej) => {
        const rq = indexedDB.open('lektorTtsCache', 1);
        rq.onupgradeneeded = () => { const os = rq.result.createObjectStore('a'); os.createIndex('t', 't'); };   // jak ttsDisk() w offscreen
        rq.onsuccess = () => res(rq.result);
        rq.onerror = () => rej(rq.error);
    });
    await new Promise((res, rej) => {
        const tx = db.transaction('a', 'readwrite'), os = tx.objectStore('a'), t = Date.now();
        for (const k of items) { const e = ent.get(k.plik); os.put({ b: file.slice(e.start, e.start + e.size, 'audio/wav'), t }, k.klucz); }
        tx.oncomplete = () => res();
        tx.onerror = () => rej(tx.error);
    });
    db.close();
    return { count: items.length, engines: [...new Set(items.map((k) => String(k.klucz).split('|').slice(0, 2).join(' · ')))] };
}
(function () {
    const btn = document.getElementById('loadBufferBtn');
    const input = document.getElementById('loadBufferInput');
    const info = document.getElementById('saveBufferInfo');
    if (!btn || !input || !info) return;
    btn.addEventListener('click', () => input.click());
    input.addEventListener('change', async () => {
        const file = input.files && input.files[0];
        input.value = '';
        if (!file) return;
        btn.disabled = true;
        info.textContent = 'wczytuję…';
        try {
            const r = await bufImportZip(file);
            info.textContent = '✔ wczytano ' + r.count + ' kwestii (' + r.engines.join(', ') + ') — puść film tym samym głosem';
        } catch (e) {
            info.textContent = '✖ ' + ((e && e.message) || e);
        }
        btn.disabled = false;
    });
})();

// [AGENT-EXP] 2026-10-17: checkbox „Buforuj w tle (inna karta)” (bufferInBackground, domyślnie włączony).
// Włączony: karta z filmem dostaje autoDiscardable=false — Chrome (Oszczędzanie pamięci) jej nie usypia.
(function () {
    const chk = document.getElementById('bufTloCheck');
    if (!chk) return;
    async function chronKarte(on) {
        try {
            const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
            if (tab && tab.id != null && /^https?:/.test(tab.url || tab.pendingUrl || 'https:')) {
                await chrome.tabs.update(tab.id, { autoDiscardable: !on });
            }
        } catch (e) { /* np. strona chrome:// — pomijamy */ }
    }
    chrome.storage.local.get('bufferInBackground', (r) => {
        chk.checked = !(r && r.bufferInBackground === false);
        if (chk.checked) chronKarte(true);
    });
    chk.addEventListener('change', () => {
        chrome.storage.local.set({ bufferInBackground: chk.checked });
        chronKarte(chk.checked);
    });
})();

// [VOX] 2026-10-20: zakładki popupu (jak w VoxNemesis). Ostatnio otwarta zakładka wraca przy następnym otwarciu.
(function () {
    const tabs = Array.from(document.querySelectorAll('.tabs .tab'));
    const panes = Array.from(document.querySelectorAll('.pane[data-pane]'));
    if (!tabs.length || !panes.length) return;
    function show(name) {
        if (!panes.some((p) => p.dataset.pane === name)) name = 'lektor';
        // [AGENT-EXP] 2026-10-26: 🧩 zakładka schowana przez układ modułów (pusta) → pierwsza widoczna
        const want = tabs.find((t) => t.dataset.tab === name);
        if (!want || want.hidden) { const first = tabs.find((t) => !t.hidden); if (first) name = first.dataset.tab; }
        tabs.forEach((t) => {
            const on = t.dataset.tab === name;
            t.classList.toggle('active', on);
            t.setAttribute('aria-selected', on ? 'true' : 'false');
        });
        panes.forEach((p) => { p.hidden = p.dataset.pane !== name; });
        try { localStorage.setItem('lektorTab', name); } catch (e) { /* ignore */ }
    }
    tabs.forEach((t) => t.addEventListener('click', () => { show(t.dataset.tab); window.scrollTo(0, 0); }));
    let last = 'lektor';
    try { last = localStorage.getItem('lektorTab') || 'lektor'; } catch (e) { /* ignore */ }
    show(last);
    window.__mlTabShow = show;   // [AGENT-EXP] 2026-10-26: popup_layout.js (zakładka zniknęła / przeciąganie nad zakładką)
    // dodatkowe przyciski „⚙️ Wszystkie opcje”
    document.querySelectorAll('[data-open-options]').forEach((b) => b.addEventListener('click', () => {
        try { chrome.runtime.openOptionsPage(); } catch (e) { chrome.tabs.create({ url: chrome.runtime.getURL('src/options/options.html') }); }
    }));
})();

// [VOX] 2026-10-20: Supertonic (silnik z VoxNemesis) — sprzęt CPU / GPU, jakość i stan silnika.
// Te same klucze co na stronie Ustawień (engineBackend, supertonicSteps); background przekazuje je do offscreen.
(function () {
    const eng = document.getElementById('ttsEngineSelect');
    const rows = document.getElementById('stRows');
    const backendSel = document.getElementById('stBackend');
    const stepsSel = document.getElementById('stSteps');
    const statusEl = document.getElementById('stStatus');
    const dot = document.getElementById('ttsEngineDot');
    const dotTxt = document.getElementById('ttsEngineText');
    const hint = document.getElementById('ttsEngineHint');
    if (!eng || !rows || !backendSel || !stepsSel || !statusEl) return;
    const hintDefault = hint ? hint.textContent : '';
    const HINT_ST = 'Głos liczony na tym komputerze — bez serwera. Za pierwszym razem model pobiera się z Hugging Face (kilkaset MB), potem działa offline. GPU jest kilka–kilkanaście razy szybsze niż CPU.';
    const BACKEND_NAME = { cpu: 'CPU', igpu: 'GPU zintegrowana', gpu: 'GPU dedykowana' };
    let timer = null;

    function setDot(color, label) {
        if (eng.value !== 'supertonic' || !dot || !dotTxt) return;
        dot.style.background = color;
        dotTxt.textContent = label;
    }
    function setStatus(text, cls) {
        statusEl.textContent = text;
        statusEl.className = 'st-status' + (cls ? ' ' + cls : '');
    }
    function render(r) {
        const want = BACKEND_NAME[backendSel.value] || 'CPU';
        if (!r || !r.running || !r.loaded) {
            setDot('#9aa0c8', 'czeka');
            setStatus('Silnik: ' + want + ' · uruchomi się przy pierwszej kwestii (albo kliknij ▶ Test w tej zakładce).'
                + (r && r.running && r.isolated === false ? '\n⚠ Brak izolacji (COOP/COEP) — CPU liczy na 1 wątku.' : ''));
            return;
        }
        const d = r.download || {};
        if (d.phase === 'error' || (r.lastError && !r.slotsReady)) {
            setDot('#f87171', 'błąd');
            setStatus('⛔ ' + (d.error || r.lastError), 'err');
            return;
        }
        if (d.phase === 'download' || d.phase === 'check') {
            setDot('#fcd34d', 'model ' + (d.done || 0) + '/' + (d.total || 6));
            setStatus('⬇ Pobieram model Supertonic 3 z Hugging Face: ' + (d.done || 0) + '/' + (d.total || 6) + ' plików'
                + (d.file ? ' (' + d.file + ')' : '') + '. Tylko za pierwszym razem.', 'warn');
            return;
        }
        if (!r.slotsReady) {
            setDot('#fcd34d', r.starting ? 'start…' : 'czeka');
            setStatus(r.starting ? '⏳ Uruchamiam silnik (' + want + ')…' : 'Silnik: ' + want + ' · czeka na pierwszą kwestię.', r.starting ? 'warn' : '');
            return;
        }
        let line;
        if (r.provider === 'webgpu') {
            line = '✓ GPU (WebGPU)' + (r.gpuName ? ' · ' + r.gpuName : '');
            setDot('#34d399', 'GPU' + (r.gpuName ? ' · ' + String(r.gpuName).split(' ')[0] : ''));
        } else {
            line = '✓ CPU · ' + r.slotsReady + '/' + r.slotsMax + ' worker(y) × ' + r.threads + ' wątki';
            setDot('#34d399', 'CPU ×' + r.slotsReady);
        }
        if (r.queued) line += ' · w kolejce: ' + r.queued;
        if (r.gpuFellBack && r.gpuError) line += '\n⚠ GPU niedostępne → CPU: ' + r.gpuError;
        else if (r.backend === 'gpu' && r.provider === 'webgpu' && r.gpuName && !/nvidia/i.test(r.gpuName)) {
            line += '\n🛈 Masz NVIDIA, a Chrome dał inną kartę? Instrukcja „NVIDIA na stałe” na stronie Ustawień.';
        }
        if (r.isolated === false && r.provider !== 'webgpu') line += '\n⚠ Brak izolacji (COOP/COEP) — CPU liczy na 1 wątku.';
        setStatus(line, (r.gpuFellBack ? 'warn' : 'ok'));
    }
    function poll() {
        if (eng.value !== 'supertonic') return;
        try {
            chrome.runtime.sendMessage({ action: 'SUPERTONIC_STATUS' }, (r) => { void chrome.runtime.lastError; render(r); });
        } catch (e) { render(null); }
    }
    function sync() {
        const on = eng.value === 'supertonic';
        rows.style.display = on ? '' : 'none';
        if (hint) hint.textContent = on ? HINT_ST : hintDefault;
        clearInterval(timer);
        timer = null;
        if (on) { poll(); timer = setInterval(poll, 2000); }
    }
    chrome.storage.local.get(['engineBackend', 'supertonicSteps'], (r) => {
        const b = r && r.engineBackend;
        backendSel.value = (b === 'gpu' || b === 'igpu') ? b : 'cpu';
        const st = String((r && r.supertonicSteps) || 4);
        stepsSel.value = Array.from(stepsSel.options).some((o) => o.value === st) ? st : '4';
    });
    backendSel.addEventListener('change', () => { chrome.storage.local.set({ engineBackend: backendSel.value }); setTimeout(poll, 300); });
    stepsSel.addEventListener('change', () => chrome.storage.local.set({ supertonicSteps: Number(stepsSel.value) }));
    eng.addEventListener('change', () => setTimeout(sync, 0));
    chrome.storage.onChanged.addListener((ch, area) => {
        if (area !== 'local') return;
        if (ch.engineBackend) backendSel.value = ch.engineBackend.newValue || 'cpu';
        if (ch.supertonicSteps) stepsSel.value = String(ch.supertonicSteps.newValue || 4);
        if (ch.ttsEngine) setTimeout(sync, 0);
    });
    chrome.storage.local.get('ttsEngine', () => setTimeout(sync, 0));   // po ustawieniu eng.value przez blok „Silnik mowy”
})();

// [FIX 2026-11-02] „Czytam z: …” — skąd lektor bierze tekst na aktywnej karcie (odpowiada ramka, która ma źródło:
// wspólny harmonogram assets/lektor_scheduler.js, czytanie na żywo, OCR). Odświeżane co 2 s, póki popup jest otwarty.
(function () {
    const line = document.getElementById('lektorSourceLine');
    if (!line) return;
    const ask = () => chrome.tabs.query({ active: true, currentWindow: true }, (tabs) => {
        const tab = tabs && tabs[0];
        if (!tab || tab.id == null) return;
        chrome.tabs.sendMessage(tab.id, { action: 'LEKTOR_SOURCE' }, (r) => {
            void chrome.runtime.lastError;
            if (!r || !r.source) { line.style.display = 'none'; return; }
            line.textContent = '📍 Czytam z: ' + r.source + (r.cues ? ' (' + r.cues + ' kwestii)' : '');
            line.style.display = '';
        });
    });
    ask();
    setInterval(ask, 2000);
})();

// [FIX 2026-11-02] 📋 „Tylko domeny z listy” (domainListsOn, domyślnie WŁ.) — przełącznik, stan aktywnej karty
// i „➕ Dodaj tę stronę”. Zasady list: assets/domain_lists.js (ten sam kod co w skryptach stron i w tle).
(function () {
    const DL = window.__LektorDomains;
    const chk = document.getElementById('domainListsCheck'), line = document.getElementById('domainStateLine');
    const addBtn = document.getElementById('domainAddBtn'), editBtn = document.getElementById('domainEditBtn');
    if (!DL || !chk || !line || !addBtn) return;
    let host = '';
    function render(o) {
        o = o || {};
        chk.checked = o.domainListsOn !== false;
        addBtn.style.display = 'none';
        const st = DL.state(host, '', o);
        if (st.why === 'off') line.textContent = '🌍 Wyłączone — lektor działa na każdej stronie, na której się uruchomi (listy czekają nieużywane).';
        else if (st.why === 'empty') line.textContent = '🌍 Biała lista jest pusta — lektor działa wszędzie.';
        else if (!host) line.textContent = 'Lektor działa tylko na stronach z białej listy.';
        else if (st.why === 'black') line.textContent = '⛔ ' + host + ' — na czarnej liście: lektor tu milczy.';
        else if (st.why === 'white') line.textContent = '✅ ' + host + ' — na białej liście: lektor działa.';
        else { line.textContent = '💤 ' + host + ' — nie ma na białej liście: lektor tu śpi i nie zużywa procesora.'; addBtn.style.display = ''; }
    }
    const refresh = () => chrome.storage.local.get(DL.LIST_KEYS, render);
    chrome.tabs.query({ active: true, currentWindow: true }, (tabs) => { host = DL.hostOf(tabs && tabs[0] && tabs[0].url); refresh(); });
    chk.addEventListener('change', () => chrome.storage.local.set({ domainListsOn: chk.checked }));
    addBtn.addEventListener('click', () => chrome.storage.local.get('domainWhitelist', (r) => {
        const text = DL.addHost(r && r.domainWhitelist, host);
        if (text) chrome.storage.local.set({ domainWhitelist: text });   // otwarta karta budzi lektora sama (options_hooks.js)
    }));
    if (editBtn) editBtn.addEventListener('click', () => chrome.tabs.create({ url: chrome.runtime.getURL('src/options/options.html#domeny') }));
    chrome.storage.onChanged.addListener((ch, area) => { if (area === 'local' && DL.LIST_KEYS.some((k) => ch[k])) refresh(); });
})();

// [AGENT-EXP] 2026-11-02: lista „Matcha 🌐 — wariant” usunięta — wariant (matchaWebTryb) przełącza „Włącz” w „Języki świata”.

// [FIX 2026-11-10] 🧪 Kreator napisów W POPUPIE — „wskaż napisy na ekranie” bez wchodzenia w Ustawienia.
// [FIX 2026-11-22] Karta odchudzona do tego, czego nie ma gdzie indziej:
//   • 🎯 Wskaż napisy myszką — uruchamia wskazywanie na karcie z filmem (tło: KREATOR_PICK_SAVE). Wybór zapisuje
//     TŁO, bo popup zamyka się w chwili kliknięcia w stronę — stąd potwierdzenie na stronie (toast KREATOR_SAVED).
//   • lista zapisanych selektorów tej strony: klik w selektor = test (podświetla trafienia), ✕ = usuń.
//     Napisy z RAMKI odtwarzacza są zapisane pod domeną ramki (tam czytają lektor i cenzor) — tło zapamiętuje,
//     z jakich ramek była dana strona (kreatorFrameHosts[top]), a popup pokazuje je razem ze stroną.
//     Dawniej tło kopiowało selektor ramki pod domenę strony — tam nikt go nie sprawdzał, więc mógł łapać
//     przypadkowe teksty. Stare kopie popup pokazuje raz (przy ramce), a ✕ usuwa obie.
//   • przełącznik „używaj własnych źródeł” — widoczny dopiero, gdy jest co przełączać,
//   • ⚙ ręczny selektor i wszystkie domeny — w Ustawieniach (usunięty zdublowany „🔍 automat”: jest w „Całe napisy”).
(function () {
    const pickBtn = $('kreatorPickBtn'), statusEl = $('kreatorStatus'), pill = $('kreatorPill');
    const chk = $('kreatorOn'), chkRow = $('kreatorOnRow'), listBox = $('kreatorList'), moreBtn = $('kreatorMoreBtn');
    if (!pickBtn || !statusEl || !listBox) return;   // starszy HTML — modułu nie ma, nic nie robimy

    const LAST_MS = 12 * 3600 * 1000;   // „ostatnio zapisano” pokazujemy przez pół dnia
    let host = '';        // domena strony z paska adresu (ta, którą widzi użytkownik)
    let tabId = null;
    let src = {}, on = {}, frames = {};   // customSources / customSourcesOn / kreatorFrameHosts
    let lastPick = null;     // { host, selector, at, tabId, ok? } — zapis z tła (KREATOR_PICK_SAVE)

    const hostOf = (url) => { try { const u = new URL(url); return /^https?:$/.test(u.protocol) ? u.hostname.replace(/^www\./, '').toLowerCase() : ''; } catch (e) { return ''; } };
    const obj = (v) => (v && typeof v === 'object') ? v : {};
    const listOf = (h) => (Array.isArray(src[h]) ? src[h] : []);
    function setStatus(t) { statusEl.textContent = t; }
    function plSources(n) {
        if (n === 1) return '1 źródło';
        const r = n % 10, h = n % 100;
        return n + ((r >= 2 && r <= 4 && (h < 12 || h > 14)) ? ' źródła' : ' źródeł');
    }
    // domeny ramek odtwarzacza tej strony (zapisane przez tło przy wskazywaniu w ramce)
    function frameHosts() {
        const l = (host && Array.isArray(frames[host])) ? frames[host] : [];
        return l.filter((h) => h && h !== host && listOf(h).length);
    }
    // wpisy do pokazania: { sel, hosts: [gdzie leży] } — selektor ramki skopiowany dawniej pod stronę pokazujemy raz
    function entries() {
        const out = [];
        const fh = frameHosts();
        fh.forEach((h) => listOf(h).forEach((sel) => {
            const hosts = [h];
            if (listOf(host).indexOf(sel) !== -1) hosts.push(host);   // stara kopia pod domeną strony
            out.push({ sel, frame: h, hosts });
        }));
        listOf(host).forEach((sel) => { if (!out.some((e) => e.sel === sel)) out.push({ sel, frame: '', hosts: [host] }); });
        return out;
    }

    // ---- rysowanie listy źródeł tej strony ----
    function chip(e) {
        const row = document.createElement('div');
        row.className = 'kreator-chip';
        const code = document.createElement('code');
        code.textContent = (e.frame ? '🖼 ' + e.frame + ' · ' : '') + e.sel;
        code.title = (e.frame ? 'Napisy w ramce odtwarzacza (' + e.frame + '). ' : '') + 'Kliknij — sprawdzę, ile elementów łapie na tej karcie';
        code.addEventListener('click', () => testSelector(e.sel));
        const x = document.createElement('span');
        x.className = 'x';
        x.textContent = '✕';
        x.title = 'Usuń to źródło';
        x.addEventListener('click', () => removeSelector(e));
        row.appendChild(code);
        row.appendChild(x);
        return row;
    }
    function render() {
        const list = host ? entries() : [];
        const hostsShown = [host].concat(frameHosts());
        if (pill) {
            pill.textContent = host ? String(list.length) : '—';
            pill.title = host ? plSources(list.length) + ' dla ' + host : '';
        }
        if (chkRow) chkRow.style.display = list.length ? '' : 'none';
        if (chk) {
            chk.checked = !!host && hostsShown.some((h) => listOf(h).length && on[h] !== false);
            chk.disabled = !host || !list.length;
        }
        listBox.textContent = '';
        list.forEach((e) => listBox.appendChild(chip(e)));
        if (host && !list.length) {
            const n = document.createElement('div');
            n.className = 'footnote';
            n.textContent = 'Brak własnych źródeł na tej stronie. Gdy lektor nie widzi napisów, kliknij 🎯 i wskaż je na ekranie.';
            listBox.appendChild(n);
        }
        if (!host) {
            const n = document.createElement('div');
            n.className = 'footnote';
            n.textContent = 'Ta karta nie jest stroną www — otwórz film w zwykłej karcie.';
            listBox.appendChild(n);
        }
    }

    // ---- zmiany w źródłach ----
    function removeSelector(e) {
        e.hosts.forEach((h) => {
            const list = listOf(h);
            const i = list.indexOf(e.sel);
            if (i >= 0) list.splice(i, 1);
            if (!list.length) delete src[h];
        });
        chrome.storage.local.set({ customSources: src }, () => { render(); setStatus('Usunięto: ' + e.sel); });
    }
    if (chk) chk.addEventListener('change', () => {
        if (!host) return;
        // strona i jej ramki odtwarzacza razem — dla użytkownika to jedno miejsce
        [host].concat(frameHosts()).forEach((h) => { if (listOf(h).length) on[h] = chk.checked; });
        chrome.storage.local.set({ customSourcesOn: on }, () => setStatus(chk.checked
            ? '✅ Własne źródła na ' + host + ' włączone.'
            : '⏸ Własne źródła na ' + host + ' wyłączone (selektory zostają w pamięci).'));
    });

    // ---- wskazywanie myszką (zapis w tle!) ----
    pickBtn.addEventListener('click', () => {
        if (tabId == null || !host) { setStatus('Otwórz kartę ze stroną z filmem (http/https) i spróbuj jeszcze raz.'); return; }
        pickBtn.disabled = true;
        setStatus('🎯 Uruchamiam wskazywanie na tej karcie…');
        chrome.runtime.sendMessage({ action: 'KREATOR_PICK_SAVE', tabId: tabId }, (r) => {
            void chrome.runtime.lastError;
            pickBtn.disabled = false;
            if (!r || !r.ok) {
                const err = (r && r.error) || 'brak odpowiedzi tła';
                setStatus('⛔ ' + err + (/pozwala|odpowiada/i.test(err) ? ' — odśwież kartę (F5) i spróbuj jeszcze raz.' : '.'));
                return;
            }
            setStatus('🎯 Wskazuję na karcie — kliknij napis na ekranie, zapiszę od razu (Esc anuluje).');
            // popup zasłania stronę i przechwytuje pierwszy klik — zamykamy go, żeby wskazywanie działało od razu
            setTimeout(() => { try { window.close(); } catch (e) {} }, 1200);
        });
    });

    // ---- test selektora: podświetlenie trafień na karcie (jak „🧪 Testuj selektor” w Ustawieniach) ----
    function sendToTab(msg, done) {
        if (tabId == null) { done(null); return; }
        // [AGENT-EXP] 2026-12-27: narzędzia Kreatora także w ramkach odtwarzacza (tło), potem pytanie do karty
        chrome.runtime.sendMessage({ action: 'KREATOR_TOOLS', tabId: tabId }, () => { void chrome.runtime.lastError;
            chrome.tabs.sendMessage(tabId, msg, (r) => { void chrome.runtime.lastError; done(r || null); });
        });
    }
    function testSelector(sel) {
        if (!sel) return;
        setStatus('⏳ Sprawdzam selektor…');
        sendToTab({ action: 'KREATOR_TEST', selector: sel }, (r) => {
            if (!r) { setStatus('Ta karta nie odpowiada — odśwież ją (F5) i spróbuj jeszcze raz.'); return; }
            if (r.ok) setStatus('✓ Selektor łapie ' + r.count + ' element(ów) — trafienia podświetlone na stronie.'
                + (r.count ? '' : ' Napis musi być teraz widoczny na filmie.'));
            else setStatus('⛔ Błędny selektor: ' + sel);
        });
    }

    // ---- ręczny selektor i wszystkie domeny: Ustawienia (z domeną tej karty) ----
    if (moreBtn) moreBtn.addEventListener('click', () => chrome.tabs.create({
        url: chrome.runtime.getURL('src/options/options.html#kreator' + (host ? '=' + encodeURIComponent(host) : ''))
    }));

    // ---- start: domena i pamięć ----
    chrome.tabs.query({ active: true, currentWindow: true }, (tabs) => {
        const t = tabs && tabs[0];
        tabId = t && t.id != null ? t.id : null;
        host = t ? hostOf(t.url) : '';
        chrome.storage.local.get(['customSources', 'customSourcesOn', 'kreatorFrameHosts', 'kreatorLastPick'], (r) => {
            src = obj(r && r.customSources);
            on = obj(r && r.customSourcesOn);
            frames = obj(r && r.kreatorFrameHosts);
            lastPick = (r && r.kreatorLastPick && typeof r.kreatorLastPick === 'object') ? r.kreatorLastPick : null;
            render();
            // ostatni wynik 🎯: pokazujemy, gdy jest świeży (także nieudany — np. wybór po czasie)
            if (lastPick && (Date.now() - (lastPick.at || 0) < LAST_MS)) {
                if (lastPick.ok === false) setStatus('⚠ Ostatni wybór NIE został zapisany: ' + (lastPick.error || 'nieznany błąd') + ' Kliknij 🎯 jeszcze raz.');
                else if (lastPick.selector && lastPick.host && lastPick.host !== host) setStatus('💾 Ostatnio zapisano dla ' + lastPick.host + ': ' + lastPick.selector + ' (napisy w ramce odtwarzacza — tam lektor czyta).');
                else if (lastPick.selector) setStatus('💾 Zapisano: ' + lastPick.selector);
            }
        });
    });
    chrome.storage.onChanged.addListener((ch, area) => {
        if (area !== 'local') return;
        if (ch.customSources) src = obj(ch.customSources.newValue);
        if (ch.customSourcesOn) on = obj(ch.customSourcesOn.newValue);
        if (ch.kreatorFrameHosts) frames = obj(ch.kreatorFrameHosts.newValue);
        if (ch.customSources || ch.customSourcesOn || ch.kreatorFrameHosts) render();
    });
})();

/* ===== [AGENT-EXP] 2026-11-14: karta „Status” — realne źródło lektora i tryb cenzora (każda platforma) ===== */
(function () {
    const pill = $('statusPill'), lines = $('statusLines');
    if (!lines) return;
    const esc = (x) => String(x == null ? '' : x).replace(/[&<>]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' }[c]));
    const t = (s) => {   // [FIX 2026-11-21] g:mm:ss od godziny (było 104:50)
        const n = Math.max(0, Math.round(Number(s) || 0)), h = Math.floor(n / 3600), m = Math.floor(n % 3600 / 60), sec = String(n % 60).padStart(2, '0');
        return h ? h + ':' + String(m).padStart(2, '0') + ':' + sec : m + ':' + sec;
    };
    const PRIO = { file: 'priorytet: plik', hybrid: 'priorytet: plik + live', live: 'priorytet: ekran' };
    let lektorOn = true;   // stan przełącznika lektora (chrome.storage — s w tym pliku jest lokalne w innym bloku)
    try {
        chrome.storage.local.get('enabled', (r) => { lektorOn = !r || r.enabled !== false; refresh(); });
        chrome.storage.onChanged.addListener((ch, area) => { if (area === 'local' && ch.enabled) { lektorOn = ch.enabled.newValue !== false; refresh(); } });
    } catch (e) {}
    // [AGENT-EXP] 2026-12-27: plakietka „CPU” / „GPU” w nagłówku; silnik i pełny opis w dymku
    const plak = $('statusSprzet');
    async function odswiezSilnik() {
        const s = await chrome.storage.local.get(KLUCZE_SILNIKA), e = s.ttsEngine || 'matcha';
        const o = [...$('ttsEngineSelect').options].find((x) => x.value === e);
        const w = await naCzymDziala(s);
        plak.hidden = false;
        plak.dataset.stan = w.stan;
        plak.textContent = w.skrot;
        plak.title = (o ? o.text.split(/ — | \(|:/)[0].replace(/🌐|⭐/g, '').trim() : e) + ' · ' + w.opis;
    }
    function render(st) {
        const en = lektorOn;
        const L = st && st.lektor, C = st && st.cenzor;
        const rows = [];
        if (!st) rows.push('⚪ LEKTOR — nie działa na tej karcie (odśwież stronę; nowa strona → dodaj ją do 📋 listy domen)');   // [AGENT-EXP] 2026-12-12: jaśniej niż „brak danych”
        else if (!en) rows.push('⚪ LEKTOR — wyłączony w popupie' + (L && L.source ? ' (ostatnio: ' + esc(L.source) + ')' : ''));
        else if (L && L.source) rows.push('🟢 LEKTOR — ' + esc(L.source) + (L.cues ? ' · ' + L.cues + ' kwestii' : ''));
        else rows.push('🔴 LEKTOR — brak napisów (nic nie widzi)');
        if (!C) rows.push('⚪ CENZOR — brak danych (strona bez cenzora)');
        else {
            const on = !!(C.on || C.live);
            const parts = [];
            // [FIX 2026-11-21] zakres pliku jest w wierszu NAPISY; tu: co rządzi i od kiedy live (zgodnie z priorytetem)
            const fileOk = !!(C.on && C.cueMode);
            if (fileOk) parts.push(PRIO[C.priority] || PRIO.file);
            if (C.live) {
                if (!C.cueMode || !C.on) parts.push('live: cały film');
                else if (C.priority === 'live' || !(C.liveFrom > 0)) parts.push('live: cały film');
                else parts.push('live ' + (C.coveredFrom > 5 ? 'do ' + t(C.coveredFrom - 5) + ' i ' : '') + 'od ' + t(C.liveFrom));
            }
            if (C.on && !C.cueMode && !C.live) parts.push('czekam na plik napisów');
            if (C.muting) parts.push('🔇 TERAZ CISZA');
            rows.push((on ? '🟢' : '⚪') + ' CENZOR — ' + (on ? 'WŁ.' : 'wyłączony') + (parts.length ? ' · ' + parts.join(' · ') : ''));
        }
        if (C && C.cueMode) rows.push('📄 NAPISY — plik: ' + C.cues + ' kwestii · ' + t(C.coveredFrom) + '–' + t(C.coveredUntil)
            + (C.subOffsetMs ? ' · przesunięcie ' + (C.subOffsetMs > 0 ? '+' : '') + (C.subOffsetMs / 1000).toFixed(1) + ' s' : ''));
        else if (L && L.source) rows.push('📄 NAPISY — ekran: ' + esc(L.source));
        else rows.push('📄 NAPISY — brak');
        lines.innerHTML = rows.join('<br>');
        const lOk = !!(en && L && L.source), cOk = !!(C && (C.on || C.live));
        if (pill) pill.textContent = (lOk ? '🟢 lektor' : '⚪ lektor') + ' · ' + (cOk ? '🟢 cenzor' : '⚪ cenzor');
    }
    function refresh() {
        odswiezSilnik().catch(() => {});
        try {
            chrome.tabs.query({ active: true, currentWindow: true }, (tabs) => {
                const tab = tabs && tabs[0];
                if (!tab || tab.id == null) return render(null);
                chrome.runtime.sendMessage({ action: 'GET_TAB_STATUS', tabId: tab.id }, (r) => { void chrome.runtime.lastError; render(r && r.status); });
            });
        } catch (e) { render(null); }
    }
    // [AGENT-EXP] 2026-11-26: 🔄 Odśwież napisy — pamięć cenzora (Map w stronie) i napisy lektora z Netflix/HBO znikają
    // z przeładowaniem karty; YouTube trzyma napisy filmu 90 dni (subs_cache, klucz yt|<v>) — ten wpis kasujemy.
    const rb = $('statusRefresh');
    if (rb) rb.addEventListener('click', () => {
        chrome.tabs.query({ active: true, currentWindow: true }, (tabs) => {
            const tab = tabs && tabs[0];
            if (!tab || tab.id == null) return;
            lines.textContent = '⏳ Odświeżam napisy — strona się przeładuje…';
            let v = '';
            try { const u = new URL(tab.url || ''); if (/(^|\.)youtube\.com$/.test(u.hostname)) v = u.searchParams.get('v') || (u.pathname.match(/^\/(?:shorts|live)\/([\w-]+)/) || [])[1] || ''; } catch (e) {}
            const reload = () => { try { chrome.tabs.reload(tab.id); } catch (e) {} };
            if (!v) return reload();
            chrome.runtime.sendMessage({ action: 'PAMIEC_VIDEO_DEL', key: 'yt|' + v }, () => { void chrome.runtime.lastError; reload(); });
        });
    });
    render(null);
    refresh();
    setInterval(refresh, 2000);
    try { chrome.tabs.onActivated.addListener(refresh); } catch (e) {}
})();

// [AGENT-EXP] 2026-12-26: 🌍 „Język lektora” — jeden wybór: tłumaczenie, silnik i głos, cenzor, menu (robi to background: src/lang/ustaw.js)
(async function () {
    const sel = document.getElementById('lektorLangSelect'), info = document.getElementById('lektorLangInfo');
    const eng = document.getElementById('ttsEngineSelect');
    if (!sel) return;
    await MLi18n.ready;
    const lang = MLi18n.tgt();
    sel.replaceChildren(...listaJezykow().map(([kod, nazwa]) => new Option(nazwa, kod)));
    sel.value = JEZYKI_LEKTORA.includes(lang) ? lang : 'pl';
    // tylko silniki, które mówią w tym języku
    const { ttsEngine, customVoice } = await chrome.storage.local.get(['ttsEngine', 'customVoice']);
    [...eng.options].forEach((o) => { if (o.value !== ttsEngine && !silnikUmie(o.value, lang)) o.remove(); });
    eng.querySelectorAll('optgroup').forEach((g) => { if (!g.children.length) g.remove(); });
    // [AGENT-EXP] 2026-12-27: Phonon zalecany tam, gdzie rusza od razu: polski z paczki i języki bez konta Hugging Face
    const m = JEZYKI[baza(lang)], opP = [...eng.options].find((o) => o.value === 'phonon');
    if (m && opP && (!m.konto || (lang === 'pl' && await fetch(chrome.runtime.getURL('phonon_web/models/pl/model.q8.gguf'), { method: 'HEAD' }).then((r) => r.ok, () => false)))) {
        opP.textContent = '⭐ Phonon — zalecany: szybki, brzmi jak człowiek';
        const pokaz = async () => { const r = await chrome.storage.local.get(['ttsEngine', 'polecUkryte']); $('polecPhonon').hidden = r.ttsEngine === 'phonon' || !!r.polecUkryte; };
        $('polecUkryj').addEventListener('click', () => chrome.storage.local.set({ polecUkryte: true }));
        eng.value = eng.value;   // odśwież napis na przycisku listy
        $('polecWlacz').addEventListener('click', () => { eng.value = 'phonon'; eng.dispatchEvent(new Event('change', { bubbles: true })); });
        chrome.storage.onChanged.addListener((ch, area) => { if (area === 'local' && (ch.ttsEngine || ch.polecUkryte)) pokaz(); });
        pokaz();
    }
    if (lang !== 'pl') {   // baza napisów i brak głosu
        const db = document.getElementById('dbLang'), l = baza(lang);
        if (l === 'en') db.replaceChildren(new Option('Angielskie', 'en'));
        else db.replaceChildren(new Option('W języku lektora, potem angielskie', l + ',en'), new Option('Tylko w języku lektora', l), new Option('Tylko angielskie (tłumaczę)', 'en'));
        if (ttsEngine === 'sherpa' && !(customVoice && customVoice.enabled)) {
            info.hidden = false;
            info.textContent = '⚠ Ten język nie ma jeszcze głosu. Pobierz jeden z listy: zakładka „Głosy” → „Języki świata”.';
        }
    }
    sel.addEventListener('change', async () => {
        sel.disabled = true;
        info.hidden = false;
        info.textContent = '⏳ Ustawiam głos, cenzora i menu…';
        const r = await chrome.runtime.sendMessage({ action: 'JEZYK_USTAW', lang: sel.value }).catch((e) => ({ ok: false, error: String(e) }));
        if (r && r.ok) { location.reload(); return; }
        info.textContent = '⛔ Nie udało się zmienić języka: ' + ((r && r.error) || 'brak odpowiedzi');
        sel.disabled = false;
        sel.value = lang;
    });
})();

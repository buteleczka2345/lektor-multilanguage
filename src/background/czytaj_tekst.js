// [AGENT-EXP] 2026-12-26: 📖 Czytanie dowolnego tekstu: zaznaczenie na karcie (prawy przycisk → „Czytaj lektorem”,
// skrót Alt+Shift+3 = czytaj / stop) i ramka „📖 Czytaj tekst” w Ustawieniach (CZYTAJ_START / CZYTAJ_STOP).
// Tekst idzie zdaniami przez zwykłe TTS_PLAY z noSkip; karta w id to 'czytaj', więc pauza filmu w innej karcie go nie ucina.
// 2026-12-27: tekst z Ustawień ma pauzę i wznowienie (CZYTAJ_STOP / CZYTAJ_WZNOW), także po zamknięciu Chrome: tekst leży
// w Cache Storage „czytaj”, miejsce w storage `czytajStan` { h, tytul, i, n, stan, blad, miejsca } — z niego rysują się Ustawienia.
const ZAPAS = 3;   // tyle nagrań czeka w kolejce — długi artykuł nie zajmuje całej pamięci
const PONOW = [2000, 5000, 15000, 60000, 300000];   // przerwy przed kolejnymi próbami tego samego fragmentu
import { jezykLektora, tenSam } from '../lang/jezyki.js';   // [AGENT-EXP] 2026-12-26
export const TXT = {
    menu: ['🔊 Czytaj lektorem', '🔊 Read aloud'],
    menuStop: ['⏹ Zatrzymaj czytanie', '⏹ Stop reading'],
    czekaj: ['⏳ Przygotowuję głos…', '⏳ Preparing the voice…'],
    czytam: ['🔊 Czytam zaznaczony tekst', '🔊 Reading the selected text'],
    pusto: ['Brak tekstu do przeczytania — najpierw zaznacz albo wklej tekst.', 'Nothing to read — select or paste some text first.'],
    ocr: ['Działa OCR — lektor czyta teraz tylko napisy z obrazu. Wyłącz OCR i spróbuj ponownie.', 'OCR is on — the narrator only reads on-screen subtitles now. Turn OCR off and try again.'],
    tlum: ['Nie udało się przetłumaczyć tekstu na język lektora.', 'Could not translate the text into the narrator\'s language.'],
    blad: ['Lektor nie odpowiada.', 'The narrator is not responding.'],
    brak: ['Nie ma zapisanego tekstu — wklej go jeszcze raz.', 'There is no saved text — paste it again.'],
};
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

export function podzielTekst(text, max = 300) {
    const out = [];
    // pojedyncze złamanie wiersza w środku zdania (PDF, e-mail) to nie koniec zdania
    const src = String(text || '').replace(/\s*\n\s*(?=\p{Ll})/gu, ' ');
    const add = (s) => {
        const last = out.length - 1;
        if (last >= 0 && out[last].length + s.length < max) out[last] += ' ' + s; else out.push(s);
    };
    for (const { segment } of new Intl.Segmenter('pl', { granularity: 'sentence' }).segment(src)) {
        let s = segment.replace(/\s+/g, ' ').trim();
        if (!/[\p{L}\p{N}]/u.test(s)) continue;
        if (/\n\s*$/.test(segment) && /[\p{L}\p{N})"”»]$/u.test(s)) s += '.';   // nagłówek: pauza przed następnym wierszem
        while (s.length > max) {
            const i = s.lastIndexOf(' ', max), cut = i > 0 ? i : max;
            add(s.slice(0, cut));
            s = s.slice(cut).trim();
        }
        if (s) add(s);
    }
    return out;
}

async function wJezykuLektora(text) {
    const l = await jezykLektora();
    const r = await chrome.i18n.detectLanguage(text);
    if (r.isReliable && r.languages.length) return tenSam(r.languages[0].language, l);
    return l === 'pl' && /[ąćęłńśźż]/i.test(text);   // za krótki tekst: bez polskich znaków idzie do tłumacza (polskiego nie zmieni)
}

// wykonywane na stronie
function wezZaznaczenie() {
    const a = document.activeElement;
    const pole = a && (a.tagName === 'TEXTAREA' || (a.tagName === 'INPUT' && a.type !== 'password'));
    const text = pole && a.selectionEnd > a.selectionStart ? a.value.slice(a.selectionStart, a.selectionEnd) : String(getSelection() || '');
    return { text, focus: document.hasFocus() };
}
async function zaznaczenie(tabId, frameId) {
    try {
        const target = frameId == null ? { tabId, allFrames: true } : { tabId, frameIds: [frameId] };
        const all = (await chrome.scripting.executeScript({ target, func: wezZaznaczenie })).map((f) => f.result).filter((r) => r && r.text.trim());
        return (all.find((r) => r.focus) || all[0] || { text: '' }).text;
    } catch (e) { return ''; }   // strona Chrome, PDF — menu ma wtedy info.selectionText
}

// tekst czytany z Ustawień; w Cache Storage, bo w storage każda karta dostawałaby całą książkę przy zapisie
const PLIK = 'https://czytaj.invalid/tekst';
const tekstZapisz = async (text) => (await caches.open('czytaj')).put(PLIK, new Response(text));
const tekstCzytaj = async () => { const r = await (await caches.open('czytaj')).match(PLIK); return r ? r.text() : ''; };
const klucz = (text) => text.length + '|' + text.slice(0, 60) + '|' + text.slice(-60);   // ten sam tekst wklejony drugi raz

export function initCzytaj({ play, sendOffscreen, hasOffscreen, ocrOnly, translate, ponow = PONOW }) {
    let seq = 0, active = false, en = 0, slownik = {};
    let ks = null;   // stan właśnie czytanego tekstu z Ustawień (null = nic albo zaznaczenie ze strony)
    const wczytajStan = async () => (await chrome.storage.local.get('czytajStan')).czytajStan;
    const zapisz = (zm) => { ks = { ...ks, ...zm }; return chrome.storage.local.set({ czytajStan: ks }); };
    // Chrome zamknięty albo rozszerzenie przeładowane w trakcie czytania
    const gotowe = wczytajStan().then((s) => (s && ['start', 'czyta', 'ponawia'].includes(s.stan) ? chrome.storage.local.set({ czytajStan: { ...s, stan: 'pauza', blad: '' } }) : 0)).catch(() => {});
    const t = (k) => (en && slownik[TXT[k][1]]) || TXT[k][en];

    const menuStop = (visible) => chrome.contextMenus.update('czytaj-stop', { visible }, () => { void chrome.runtime.lastError; });
    function menu() {
        chrome.contextMenus.removeAll(() => {
            chrome.contextMenus.create({ id: 'czytaj', title: t('menu'), contexts: ['selection'] });
            chrome.contextMenus.create({ id: 'czytaj-stop', title: t('menuStop'), contexts: ['all'], visible: active });
        });
    }
    // [AGENT-EXP] 2026-12-26: inny język menu = angielski albo gotowy przekład (src/lang/menu.js)
    const wczytaj = async () => {
        const r = await chrome.storage.local.get(['uiLang', 'uiDict', 'uiDictInfo']), l = r.uiLang || 'pl';
        en = l === 'pl' || l === 'auto' ? 0 : 1;
        slownik = (r.uiDictInfo && r.uiDictInfo.lang === l && r.uiDict) || {};
    };
    const jezyk = wczytaj();
    chrome.runtime.onInstalled.addListener(() => jezyk.then(menu));
    chrome.storage.onChanged.addListener((ch, area) => {
        if (area === 'local' && (ch.uiLang || ch.uiDictInfo)) wczytaj().then(menu);
    });

    // n = nagrania, f = całe fragmenty, które jeszcze grają, czekają lub się liczą
    const zostalo = async () => (await sendOffscreen({ action: 'CZYTAJ_STAN' })) || { n: 0, f: 0 };
    async function stop() {
        seq++; active = false; menuStop(false);
        if (ks) { const p = zapisz({ stan: 'pauza', blad: '' }); ks = null; await p; }
        if (!ocrOnly() && await hasOffscreen()) await sendOffscreen({ action: 'TTS_CLEAR_BUFFER' });
    }

    // Odpowiada, gdy pierwszy fragment jest gotowy (albo błąd); reszta leci w tle. koniec(błąd) — po ostatnim zdaniu.
    // ksiazka: tekst z Ustawień — pamięta miejsce; od = numer fragmentu (brak = tam, gdzie ten tekst przerwano).
    async function start(text, koniec, ksiazka, od) {
        await jezyk; await gotowe;
        const parts = podzielTekst(text);
        if (!parts.length) return { ok: false, error: t('pusto') };
        if (ocrOnly()) return { ok: false, error: t('ocr') };
        await stop();
        const my = ++seq, stamp = Date.now();
        const moje = () => my === seq && !ocrOnly();
        active = true; menuStop(true);
        if (ksiazka) {
            const s = await wczytajStan(), h = klucz(text), trwa = s && s.stan !== 'koniec';
            if (my !== seq) return { ok: false, error: '', stop: true };
            const miejsca = { ...(s && s.miejsca) };
            if (trwa) { delete miejsca[s.h]; if (s.i > 0) miejsca[s.h] = s.i; }
            if (od == null) od = miejsca[h] || 0;
            delete miejsca[h];
            for (const k of Object.keys(miejsca).slice(0, -30)) delete miejsca[k];
            od = Math.max(0, Math.min(parts.length - 1, Math.floor(od) || 0));
            const zapis = zapisz({ h, tytul: parts[0].slice(0, 80), i: od, n: parts.length, stan: 'start', blad: '', miejsca });
            await Promise.all([zapis, tekstZapisz(text)]).catch((e) => console.warn('[Multilektor SW] czytanie tekstu, zapis:', e));
        }
        // fragment, który teraz słychać; cofa się tylko przy nowym starcie
        const miejsce = (i, stan = 'czyta', blad = '') => { if (ks && my === seq && (i > ks.i || stan !== ks.stan)) return zapisz({ i: Math.max(i, ks.i), stan, blad }).catch(() => {}); };
        const zyje = setInterval(() => chrome.runtime.getPlatformInfo(() => {}), 20000);   // długa synteza: Chrome usypia tło po 30 s ciszy
        return new Promise((ready) => {
            (async () => {
                let gra = false, error = '', caly = false;
                try {
                    const pl = await wJezykuLektora(parts.join(' '));
                    for (let i = od || 0; i < parts.length && moje(); i++) {
                        while (gra && moje()) {
                            const r = await zostalo();
                            miejsce(i - r.f);
                            if (r.n < ZAPAS) break;
                            await sleep(400);
                        }
                        for (let proba = 0; moje(); proba++) {
                            try {
                                const txt = pl ? parts[i] : await translate(parts[i]).catch(() => '');
                                if (!moje()) break;
                                if (!txt) throw new Error(t('tlum'));
                                const r = await play({ action: 'TTS_PLAY', id: 'czytaj|' + stamp + '_' + i + '_' + proba + '|0', text: txt, durationMs: 0, noSkip: true });
                                if (moje() && (!r || r.status === 'error')) throw new Error((r && r.error) || t('blad'));
                                break;
                            } catch (e) {
                                if (!moje()) break;
                                if (!gra || proba >= ponow.length) throw e;   // pierwszy fragment: błąd od razu na ekran
                                console.warn('[Multilektor SW] czytanie tekstu, ponawiam:', e);
                                for (const doKiedy = Date.now() + ponow[proba]; moje() && Date.now() < doKiedy; await sleep(400)) {
                                    const r = await zostalo().catch(() => ({ n: 0, f: 0 }));
                                    miejsce(i - r.f, r.n ? 'czyta' : 'ponawia', r.n ? '' : String((e && e.message) || e));
                                }
                            }
                        }
                        if (!moje()) break;
                        if (!gra) { gra = true; miejsce(i); ready({ ok: true }); }
                    }
                    while (moje()) {
                        const r = await zostalo();
                        if (!r.n) { caly = true; break; }
                        miejsce(parts.length - r.f);
                        await sleep(400);
                    }
                } catch (e) { error = String((e && e.message) || e); console.warn('[Multilektor SW] czytanie tekstu:', error); }
                clearInterval(zyje);
                if (my === seq && !caly && !error) error = t('ocr');   // włączony OCR przerwał czytanie
                if (!gra) ready({ ok: false, error, stop: !error });
                if (my !== seq) return;   // Stop albo nowy tekst
                active = false; menuStop(false);
                if (ks) {
                    const p = zapisz(caly ? { i: parts.length, stan: 'koniec', blad: '' } : { stan: 'blad', blad: error });
                    ks = null; await p.catch(() => {});
                    if (caly && my === seq) await caches.delete('czytaj').catch(() => {});
                }
                if (gra && koniec) koniec(error);
            })();
        });
    }
    async function wznow(od) {
        await gotowe;
        const s = await wczytajStan(), text = await tekstCzytaj().catch(() => '');
        await jezyk;
        if (!s || !text) return { ok: false, error: t('brak') };
        return start(text, null, true, od == null ? (ks || s).i : od);
    }

    async function dymek(tabId, text, cls, ms) {   // plakietka z „mój głos → tekst” (glos/pill.js)
        try {
            await chrome.scripting.executeScript({ target: { tabId }, files: ['glos/pill.js'] });
            await chrome.tabs.sendMessage(tabId, { action: 'GN_PILL', text, cls, live: '' }).catch(() => {});
            if (ms) setTimeout(() => chrome.tabs.sendMessage(tabId, { action: 'GN_PILL', hide: true }).catch(() => {}), ms);
        } catch (e) { /* strona bez dostępu (chrome://, PDF) */ }
    }
    async function zKarty(tab, text) {
        const id = tab && tab.id;
        await jezyk;
        dymek(id, t('czekaj'));
        const r = await start(text, (error) => { if (error) dymek(id, '⛔ ' + error, 'err', 6000); });
        if (r.ok) dymek(id, t('czytam'), '', 3000);
        else dymek(id, r.stop ? t('menuStop') : '⛔ ' + r.error, r.stop ? '' : 'err', r.stop ? 1 : 6000);
    }

    chrome.contextMenus.onClicked.addListener(async (info, tab) => {
        if (info.menuItemId === 'czytaj-stop') { stop(); return; }
        if (info.menuItemId !== 'czytaj') return;
        zKarty(tab, (tab && tab.id >= 0 && await zaznaczenie(tab.id, info.frameId)) || info.selectionText);
    });
    chrome.commands.onCommand.addListener(async (cmd, tab) => {
        if (cmd !== 'czytaj-toggle') return;
        if (active) { stop(); return; }
        if (tab) zKarty(tab, await zaznaczenie(tab.id));
    });
    chrome.runtime.onMessage.addListener((msg, _sender, sendResponse) => {
        if (!msg || !['CZYTAJ_START', 'CZYTAJ_STOP', 'CZYTAJ_WZNOW'].includes(msg.action)) return;
        const p = msg.action === 'CZYTAJ_STOP' ? stop().then(() => ({ ok: true }))
            : msg.action === 'CZYTAJ_WZNOW' ? wznow(msg.od) : start(msg.text, null, true);
        p.then(sendResponse, (e) => sendResponse({ ok: false, error: String((e && e.message) || e) }));
        return true;
    });
}

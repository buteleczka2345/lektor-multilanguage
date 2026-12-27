// [AGENT-EXP] 2026-12-26: 🌍 zmiana „Języka lektora” w jednym miejscu (service worker): pasujący silnik i głos, własne słowa cenzora, język menu.
// Każdy język pamięta swoje ustawienia (glosyJezykow), więc powrót na polski oddaje dokładnie poprzedni głos.
import { JEZYKI_LEKTORA, SUPERTONIC, baza } from './jezyki.js';
import { JEZYKI as PHONON } from '../../phonon_web/jezyki.js';
import { jezykMatchy, matchaUmie, pierwszyGlos } from '../../matcha_web/jezyki.js';
import { jezykKokoro, kokoroUmie, pierwszyKokoro } from '../../kokoro_web/glosy.js';

const KLUCZE = ['ttsEngine', 'browserVoice', 'customVoice', 'phononVoice', 'kokoroVoice', 'matchaVoice', 'serverVoice', 'censorCustomWords'];

// Które silniki mówią w danym języku (reszta to modele tylko polskie)
export function silnikUmie(silnik, lang) {
    const l = baza(lang);
    if (l === 'pl') return true;
    if (silnik === 'sherpa' || silnik === 'browser' || silnik === 'server') return true;
    if (silnik === 'supertonic') return SUPERTONIC.includes(l);
    if (silnik === 'phonon') return l in PHONON;
    if (silnik === 'matcha') return matchaUmie(l);
    return silnik === 'kokoro' && kokoroUmie(l);
}

// maGlos(lang): czy przeglądarka ma głos w tym języku. Zwraca zapis do storage: { set, remove }.
export async function planJezyka(lang, s, maGlos) {
    if (!JEZYKI_LEKTORA.includes(lang)) throw new Error('nieznany język: ' + lang);
    const stary = s.lektorLang || 'pl', mapa = { ...(s.glosyJezykow || {}) };
    // mapa sprzed 2026-12-26 nie ma głosu Matchy — bez tego powrót na polski zgubiłby wybór
    if (mapa.pl && !mapa.pl.matchaVoice && s.matchaVoice && jezykMatchy(s.matchaVoice) === 'pl') mapa.pl = { ...mapa.pl, matchaVoice: s.matchaVoice };
    mapa[stary] = Object.fromEntries(KLUCZE.filter((k) => s[k] !== undefined).map((k) => [k, s[k]]));
    let nowe = mapa[lang];
    const lista = s.customVoiceList || [];
    const cv = nowe && nowe.customVoice;
    if (nowe && nowe.ttsEngine === 'sherpa' && !(cv && cv.enabled && lista.some((x) => x.id === cv.id))) nowe = { ...nowe, ttsEngine: undefined, customVoice: undefined };   // ten głos skasowano
    if (!nowe || (lang !== 'pl' && !nowe.ttsEngine)) {
        nowe = { ...(nowe || {}) };
        const swoj = lista.find((x) => x.lang && baza(x.lang) === baza(lang));
        if (lang !== 'pl') {
            if (swoj) Object.assign(nowe, { ttsEngine: 'sherpa', customVoice: { enabled: true, id: swoj.id, name: swoj.name, sizeOnnx: swoj.sizeOnnx, savedAt: swoj.savedAt, type: swoj.type || '', lang: swoj.lang } });
            else if (await maGlos(lang)) nowe.ttsEngine = 'browser';
            else nowe.ttsEngine = ['supertonic', 'matcha', 'kokoro'].find((x) => silnikUmie(x, lang)) || 'sherpa';   // sherpa bez głosu: popup pokazuje, co pobrać
            if (lang !== 'pl' && baza(lang) in PHONON) nowe.phononVoice = 'web:' + baza(lang) + '/default';
        }
    }
    // głos Matchy i Kokoro zawsze w nowym języku; język bez takich głosów zostawia poprzedni wybór w spokoju
    const l = baza(lang);
    nowe = { ...nowe };
    if (jezykMatchy(nowe.matchaVoice) !== l || !nowe.matchaVoice) nowe.matchaVoice = pierwszyGlos(l) || (l === 'pl' ? undefined : s.matchaVoice);
    if (jezykKokoro(nowe.kokoroVoice) !== l || !nowe.kokoroVoice) nowe.kokoroVoice = l === 'pl' ? undefined : pierwszyKokoro(l) || s.kokoroVoice;
    const set = { lektorLang: lang, uiLang: lang, glosyJezykow: mapa }, remove = [];
    for (const k of KLUCZE) if (nowe[k] !== undefined) set[k] = nowe[k]; else if (s[k] !== undefined) remove.push(k);
    return { set, remove };
}

export async function ustawJezyk(lang, maGlos) {
    const s = await chrome.storage.local.get(['lektorLang', 'glosyJezykow', 'customVoiceList', ...KLUCZE]);
    const { set, remove } = await planJezyka(lang, s, maGlos);
    if (remove.length) await chrome.storage.local.remove(remove);
    await chrome.storage.local.set(set);
}

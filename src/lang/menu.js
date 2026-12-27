// [AGENT-EXP] 2026-12-26: 🌐 menu w każdym języku. W paczce są polski i angielski (assets/i18n_en.js); inny język tłumacz sieciowy robi
// raz z tekstów angielskich, zapis: uiDict = { angielski: przekład }, uiDictInfo = { lang, tgt, v }. Bez internetu menu zostaje angielskie.
import { nazwa } from './jezyki.js';
const PARA = /^\s*("(?:[^"\\]|\\.)*")\s*:\s*("(?:[^"\\]|\\.)*")/gm;
export const angielskie = (plik) => [...new Set([...plik.matchAll(PARA)].map((m) => JSON.parse(m[2])))];

let trwa = null;
// „into Polish” → język lektora; te same wyjątki co wymien() w assets/i18n.js
const wymien = (v, tgt) => (tgt === 'pl' || /Mateusz|bundled|Polish characters|^Polish$/.test(v) ? v : v.replace('🇵🇱 ', '').replace(/Polish/g, nazwa(tgt, 'en')));
export function przygotujMenu(tlumacz, dodatkowe) {   // tlumacz(texts, lang) → Promise<string[]>
    return trwa || (trwa = (async () => {
        for (;;) {
            const { uiLang: lang, lektorLang: tgt = 'pl', uiDictInfo: jest } = await chrome.storage.local.get(['uiLang', 'lektorLang', 'uiDictInfo']);
            if (!lang || ['pl', 'en', 'auto'].includes(lang)) return;
            const plik = await (await fetch(chrome.runtime.getURL('assets/i18n_en.js'))).text();
            const v = chrome.runtime.getManifest().version + ':' + plik.length;   // [AGENT-EXP] 2026-12-27: długość — nowe teksty przy tej samej wersji też się przetłumaczą
            if ((jest && jest.lang === lang && jest.tgt === tgt && jest.v === v)) return;
            const teksty = dodatkowe.concat(angielskie(plik));
            const m = {};
            for (let i = 0; i < teksty.length; i += 50) {
                const cz = teksty.slice(i, i + 50), out = await tlumacz(cz.map((t) => wymien(t, tgt)), lang);
                cz.forEach((t, j) => { if (out[j]) m[t] = out[j]; });
            }
            const teraz = await chrome.storage.local.get(['uiLang', 'lektorLang']);
            if (teraz.uiLang !== lang || (teraz.lektorLang || 'pl') !== tgt) continue;   // zmieniony w trakcie
            await chrome.storage.local.set({ uiDict: m, uiDictInfo: { lang, tgt, v } });
        }
    })().finally(() => { trwa = null; }));
}

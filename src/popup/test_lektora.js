// [AGENT-EXP] 2026-12-27: „▶ Test lektora” — jeden dla popupu i Ustawień. Mówi, czy dźwięk naprawdę ruszył (TTS_TEST_STAN z offscreen.js),
// i mierzy, czy komputer nadąża. Tu też adresy serwerów silników (kropka w popupie, stan w Ustawieniach).
import { zdanieTestu } from '../lang/jezyki.js';
import { silnikUmie } from '../lang/ustaw.js';

export const SERWERY = { matcha: 'ws://127.0.0.1:9000', xtts: 'ws://127.0.0.1:8000', audio8: 'ws://127.0.0.1:9300', f5: 'ws://127.0.0.1:9400', pocket: 'ws://127.0.0.1:9200', omnivoice: 'ws://127.0.0.1:9100', kokoro: 'ws://127.0.0.1:9500', phonon: 'ws://127.0.0.1:9600', neutts: 'ws://127.0.0.1:9700' };
const GLOS = { matcha: ['matchaVoice', 'web:'], phonon: ['phononVoice', ''], kokoro: ['kokoroVoice', ''], neutts: ['neuttsVoice', 'web:'] };   // drugi = wartość, gdy nic nie zapisano (jak w background.js)
export const KLUCZE_SILNIKA = ['ttsEngine', 'serverUrl', 'lektorLang', 'engineBackend', 'phononSprzet', ...Object.values(GLOS).map((g) => g[0])];
// '' = silnik liczy w przeglądarce (głos 'web:…' albo silnik bez serwera)
export function adresSerwera(s) {
  const e = s.ttsEngine || 'matcha', g = GLOS[e];
  if (e === 'server') return s.serverUrl || SERWERY.matcha;
  return g && /^web:/.test(s[g[0]] || g[1]) ? '' : SERWERY[e] || '';
}
export const sprawdzSerwer = (url) => new Promise((ok) => {
  let ws; const koniec = (w) => { clearTimeout(t); try { ws.close(); } catch (e) { /* nie powstał */ } ok(w); }, t = setTimeout(() => koniec(false), 2000);
  try { ws = new WebSocket(url); ws.onopen = () => koniec(true); ws.onerror = () => koniec(false); } catch (e) { koniec(false); }
});
export const umieJezyk = (s) => silnikUmie(s.ttsEngine || 'matcha', s.lektorLang || 'pl');

// linie = [[tekst, wartość, tekst, …], …] — wartości (co druga) bez tłumaczenia menu
export function pokazLinie(box, klasa, linie) {
  box.className = klasa;
  box.replaceChildren(...linie.map((czesci) => {
    const d = document.createElement('div');
    czesci.forEach((t, i) => { const a = document.createElement('span'); if (i % 2) a.dataset.noi18n = ''; a.textContent = t; if (i && t !== ')') d.append(' '); d.append(a); });
    return d;
  }));
}
const spij = (ms) => new Promise((r) => setTimeout(r, ms));
const wyslij = (m) => chrome.runtime.sendMessage(m).catch(() => null);   // null = brak odpowiedzi (uśpione tło) — wynik i tak przyjdzie z TTS_TEST_STAN
// Do pomiaru RTF: dłuższy tekst z różnych zdań (inny język lektora tłumaczy tłumacz, bez niego powtórzone zdanie testowe)
const POMIAR = { pl: 'Wczoraj wieczorem widziałem go na dworcu, ale udawał, że mnie nie zna. Gdzie położyłeś klucze? Musimy stąd wyjść, zanim ktoś nas zobaczy.',
  en: 'I saw him at the station last night, but he pretended not to know me. Where did you put the keys? We have to get out of here before anyone sees us.' };
const tekstPomiaru = async (lang, zdanie) => POMIAR[lang] || ((await wyslij({ action: 'EXT_TR_LIVE', text: POMIAR.en })) || {}).text || [zdanie, zdanie, zdanie, zdanie].join(' ');

// [AGENT-EXP] 2026-12-27: na czym działa lektor (karta „Status” w popupie). Zintegrowana czy dedykowana: WebGPU tego nie mówi, więc z nazwy
// karty z WebGL; nieznana nazwa = samo „karta graficzna GPU”.
export function opisKarty(karta, gl) {
  const k = karta.split(' ')[0].toLowerCase(), g = gl.toLowerCase().includes(k) ? gl : '';
  const rodzaj = k === 'nvidia' || /\bRX\b(?! Vega \d+ Graphics)|Radeon.* Pro\b|Arc.* [AB]\d{3}/i.test(g) ? 'dedykowana'
    : /Graphics|\b\d{3}M\b|\b1[34]0[VT]\b/i.test(g) ? 'zintegrowana' : 'graficzna';
  return 'karta ' + rodzaj + ' GPU' + (k === 'gpu' ? '' : ' (' + ({ amd: 'AMD', nvidia: 'NVIDIA', intel: 'Intel' }[k] || k) + ')');
}
let nazwaGL;
function kartaGL() {
  if (nazwaGL === undefined) try {
    const g = document.createElement('canvas').getContext('webgl'), x = g.getExtension('WEBGL_debug_renderer_info');
    nazwaGL = String(g.getParameter(x.UNMASKED_RENDERER_WEBGL)); g.getExtension('WEBGL_lose_context').loseContext();
  } catch (e) { nazwaGL = nazwaGL || ''; }
  return nazwaGL;
}
// { opis: do dymka, skrot: na plakietkę, stan: 'cpu' | 'gpu' | 'inne' | 'czeka' | 'zle' (kolor) }
export async function naCzymDziala(s) {
  const cpu = { opis: 'działa na procesorze', skrot: 'CPU', stan: 'cpu' };
  const e = s.ttsEngine || 'matcha', siec = adresSerwera(s);
  if (siec) return { opis: 'działa na serwerze ' + siec.replace(/^wss?:\/\//, ''), skrot: 'Serwer', stan: 'inne' };
  if (e === 'browser') return { opis: 'działa w przeglądarce', skrot: 'Przeglądarka', stan: 'inne' };
  let karta = '', gotowy = true, chceKarte = false;
  if (e === 'supertonic') {
    const r = (await wyslij({ action: 'SUPERTONIC_STATUS' })) || {};
    chceKarte = /^i?gpu$/.test(s.engineBackend); gotowy = !!r.slotsReady; karta = r.provider === 'webgpu' ? r.gpuName || 'GPU' : '';
  } else if (e === 'phonon' || e === 'matcha') {
    const r = (await wyslij({ action: 'PHONON_STAN' })) || {};
    if (e === 'matcha') return r.matchaKarta ? { opis: 'działa na procesorze i karcie graficznej', skrot: 'CPU + GPU', stan: 'gpu' } : cpu;
    chceKarte = s.phononSprzet === 'gpu' && !/:f32$/.test(s.phononVoice); gotowy = !!r.wczytany; karta = r.karta || '';
  }
  if (!chceKarte) return cpu;
  if (!gotowy) return { opis: 'ruszy na karcie graficznej', skrot: 'GPU', stan: 'czeka' };
  if (!karta) return { opis: 'działa na procesorze (karta nie zadziałała)', skrot: 'CPU', stan: 'zle' };
  return { opis: opisKarty(karta, kartaGL()), skrot: 'GPU', stan: 'gpu' };   // nie „AMD”: tak samo nazywa się procesor
}
const LIMIT_MS = 10 * 60000;   // pierwsze użycie pobiera głos

// krok(linie) = postęp; wynik: { cls: 'ok' | 'warn' | 'err', linie }
export async function testLektora(krok) {
  const s = await chrome.storage.local.get(KLUCZE_SILNIKA), e = s.ttsEngine || 'matcha', siec = adresSerwera(s), t0 = Date.now();
  const liczba = (n, m) => n.toLocaleString(self.MLi18n ? MLi18n.lang() : 'pl', { minimumFractionDigits: m, maximumFractionDigits: m });
  let mierzy = false;
  const postep = () => { if (mierzy) { krok([['✓ Lektor mówi.'], ['⏱ Mierzę szybkość…']]); return; } const ile = Date.now() - t0; krok([['⏳ Przygotowuję lektora…', Math.floor(ile / 1000) + ' s'], ...(ile > 6000 && !siec && e !== 'browser' ? [['Za pierwszym razem pobiera się głos, więc może to potrwać.']] : [])]); };
  postep(); const zegar = setInterval(postep, 1000);
  const blad = (t) => ({ cls: 'err', linie: [['⛔ Lektor nie mówi.'], [String(t || 'Silnik nie odpowiada.')]] });
  try {
    const r1 = await wyslij({ action: 'INIT_TTS' });
    if (r1 && (r1.status === 'error' || r1.error)) return blad(r1.error);
    const zdanie = await zdanieTestu(), id = 'test_' + Date.now(); let r2;
    wyslij({ action: 'TTS_PLAY', id, text: zdanie, durationMs: 0 }).then((r) => { r2 = r; });
    let g = {};
    while (Date.now() - t0 < LIMIT_MS) {
      await spij(300);
      if (r2 && (r2.status === 'error' || r2.error)) return blad(r2.error);
      if (r2 && r2.status === 'ocr-only') return { cls: 'warn', linie: [['⚠ Działa OCR, a wtedy lektor czyta tylko napisy z OCR. Wyłącz OCR i spróbuj jeszcze raz.']] };
      if (r2 && (r2.status === 'muted' || r2.status === 'blocked')) return blad('Zdanie testowe jest zablokowane na liście fraz albo przez cenzor.');
      g = (await wyslij({ action: 'TTS_TEST_STAN', id })) || {};
      if (g.blad) return blad(g.blad);
      if (g.gra) break;
    }
    if (!g.gra) return blad();
    const linie = [['✓ Lektor mówi.']]; let cls = 'ok';
    if (!g.glosnosc) { cls = 'warn'; linie.push(['⚠ Głośność lektora jest ustawiona na 0. Podnieś ją w popupie.']); }
    if (e !== 'browser') {   // głos już wczytany: drugie, dłuższe nagranie bez odtwarzania = czysta szybkość silnika
      mierzy = true; postep();
      const tekst = await tekstPomiaru(s.lektorLang || 'pl', zdanie), id2 = 'test_' + Date.now(), t1 = Date.now(); let p = {};
      wyslij({ action: 'TTS_PRELOAD', id: id2, text: tekst });
      while (!p.zmierzone && Date.now() - t1 < 60000) { await spij(200); p = (await wyslij({ action: 'TTS_TEST_STAN', id: id2 })) || {}; }
      if (p.sek > 0) {
        const rtf = Math.max(1, p.ms) / 1000 / p.sek;
        const x = rtf <= 1 ? 1 / rtf : rtf;
        linie.push(['RTF:', liczba(rtf, rtf < 0.1 ? 3 : 2) + ' (' + liczba(x, 1) + '×', rtf <= 1 ? 'szybciej niż mowa' : 'wolniej niż mowa', ')'],
          [rtf <= 0.67 ? 'Komputer nadąża z zapasem.' : rtf <= 1 ? '⚠ Komputer ledwo nadąża. Przy szybkich dialogach lektor może się spóźniać.' : '⚠ Za wolno, lektor będzie się spóźniał. Wybierz w popupie lżejszy silnik.'],
          ['RTF = czas liczenia podzielony przez czas mowy. Im mniej, tym szybciej.']);
        if (rtf > 0.67) cls = 'warn';
      } else linie.push(['Nie udało się zmierzyć szybkości.']);
    }
    if (!umieJezyk(s)) { cls = 'warn'; linie.push(['⚠ Ten silnik nie mówi w języku lektora. Wybierz inny w popupie.']); }
    if (cls === 'ok') linie.push(['Nie słyszysz? Sprawdź głośność komputera.']);
    return { cls, linie };
  } finally { clearInterval(zegar); }
}

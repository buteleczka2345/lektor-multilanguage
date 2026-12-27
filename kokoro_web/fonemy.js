// [AGENT-EXP] 2026-12-26: tekst → numery głosek dla modeli Kokoro i Kitten TTS 2 (ten sam zapis i słownik symboli).
// Zamiany przepisane z misaki 0.9.4 (Apache-2.0, github.com/hexgrad/misaki: EspeakG2P, EspeakFallback) i kittenml 0.9.9
// (Apache-2.0: phonemize_v1/v2) — modele uczyły się właśnie na takim zapisie.
import { ipaZLaczeniem } from '../matcha_web/cleaner.js';

export const MAKS = 510;   // tyle głosek mieści model (i tyle wierszy ma plik głosu)

const zakres = { 1: ';:,.!?', 9: '—…"()“” ̃ʣʥʦʨᵝꭧAI', 31: 'O', 33: 'Q', 35: 'ST', 39: 'W', 41: 'YᵊabcdefXhijklmnopqrstuvwxyzɑɐɒæXXβɔɕçXɖðʤəXɚɛɜXXɟXɡ',
  99: 'ɥXɨɪʝ', 110: 'ɯɰŋɳɲɴøXɸθœXXɹXɾɻXʁɽʂʃʈʧXʊʋXʌɣɤXχʎXXXʒʔ', 156: 'ˈˌː', 162: 'ʰXʲ', 169: '↓X→↗↘', 177: 'ᵻ' };
const KOKORO = new Map(Object.entries(zakres).flatMap(([od, znaki]) => [...znaki].map((z, i) => [z, +od + i]).filter(([z]) => z !== 'X')));
const KITTEN = new Map([...KOKORO, ['ʕ', 7], ['ħ', 8], ['ˤ', 26], ['ʑ', 27], ['ʏ', 28], ['ʉ', 29]]);

const INNE = [['a^ɪ', 'I'], ['a^ʊ', 'W'], ['d^z', 'ʣ'], ['d^ʒ', 'ʤ'], ['e^ɪ', 'A'], ['o^ʊ', 'O'], ['ə^ʊ', 'Q'], ['s^s', 'S'], ['t^s', 'ʦ'], ['t^ʃ', 'ʧ'], ['ɔ^ɪ', 'Y'], ['^', ''], ['-', '']];
const ANG = [['ʔˌn̩', 'ʔn'], ['ʔn̩', 'ʔn'], ['a^ɪ', 'I'], ['a^ʊ', 'W'], ['d^ʒ', 'ʤ'], ['e^ɪ', 'A'], ['t^ʃ', 'ʧ'], ['ɔ^ɪ', 'Y'], ['ə^l', 'ᵊl'], ['ʲo', 'jo'], ['ʲə', 'jə'],
  ['e^ə', 'ɛː'], ['ʲ', ''], ['e', 'A'], ['ɚ', 'əɹ'], ['r', 'ɹ'], ['x', 'k'], ['ç', 'k'], ['ɐ', 'ə'], ['ɬ', 'l'], ['̃', '']];
const US = [['o^ʊ', 'O'], ['ɜːɹ', 'ɜɹ'], ['ɜː', 'ɜɹ'], ['ɪə', 'iə'], ['ː', '']], GB = [['iə', 'ɪə'], ['ə^ʊ', 'Q']];
const ANG_KONIEC = [['o', 'ɔ'], ['ɾ', 'T'], ['ʔ', 't'], ['^', ''], ['-', '']];
const WSPOLNE = [['̪', ''], ['̩', ''], ['̍', ''], ['̯', ''], ['ɭ', 'l'], ['ɫ', 'l'], ['ɵ', 'ø'], ['ε', 'ɛ'], ['g', 'ɡ']];
// ź/ü: Kokoro nie zna ʑ ani ʏ (bez zamiany by je pominął — „późno” → „puno”); Kitten zna.
const BEZ_LITER = [['ʑ', 'ʒ'], ['ʏ', 'y']];
const zamien = (t, pary) => pary.reduce((w, [a, b]) => w.replaceAll(a, b), t);

// Znaki przestankowe zostają w zapisie (pauzy, pytania), ale nie w środku liczb („3,5”, „12:30” czyta espeak).
const PRZESTANKI = /((?:\s|[;!?¡¿—…"“”()]|(?<!\d)[.,:]|[.,:](?!\d))*(?:[;!?¡¿—…"“”()]|(?<!\d)[.,:]|[.,:](?!\d))(?:\s|[;!?¡¿—…"“”()]|(?<!\d)[.,:]|[.,:](?!\d))*)/u;

export async function fonemy(tekst, jezyk, kitten = false) {   // jezyk = głos espeaka
  const ang = jezyk.startsWith('en');
  let t = String(tekst || '').replace(/[«„]/g, '“').replace(/»/g, '”').replace(/[।॥]/g, '.').replace(/ – /g, ' — ').replace(/[’‘]/g, "'").replace(/[\[{]/g, '(').replace(/[\]}]/g, ')');
  const cz = t.split(PRZESTANKI), slowa = await ipaZLaczeniem(cz.filter((_, i) => i % 2 === 0), jezyk);
  // „(en)…(de)” = znacznik obcego słowa; „iʲ” przed samogłoską pisze tylko ta wersja espeaka (w danych uczących go nie ma).
  let ps = cz.map((c, i) => i % 2 ? c.replace(/\s+/g, ' ') : slowa[i / 2].replace(/\([a-z-]+\)/g, '').replace(/([iɪ])ʲ/g, '$1')).join('').trim();
  if (ang) ps = zamien(zamien(zamien(ps, ANG).replace(/(\S)̩/gu, 'ᵊ$1'), jezyk === 'en-us' ? US : GB), ANG_KONIEC);
  else ps = zamien(ps, INNE);
  if (jezyk === 'hi') ps = ps.replaceAll('r.h', 'ɽʰ').replace(/r\.(?=[^\s.,?!;:…])/g, 'ɽ');
  ps = zamien(ps, WSPOLNE);
  return znane(kitten ? ps : zamien(ps, BEZ_LITER), kitten);
}
export const znane = (ps, kitten) => [...ps].filter((z) => (kitten ? KITTEN : KOKORO).has(z)).join('');

// Długi zapis dzielony po końcu zdania, przecinku albo spacji.
export function podziel(ps, maks) {
  const w = []; let r = ps.trim();
  while (r.length > maks) {
    const k = r.slice(0, maks), i = [/^.*[.!?…](?= )/su, /^.*[,;:—](?= )/su, /^.*(?= )/su].map((re) => (k.match(re) || [''])[0].length).find((n) => n > maks / 4) || maks;
    w.push(r.slice(0, i).trim()); r = r.slice(i).trim();
  }
  if (r) w.push(r);
  return w;
}

export const numery = (ps, kitten = false) => [...ps].map((z) => (kitten ? KITTEN : KOKORO).get(z));

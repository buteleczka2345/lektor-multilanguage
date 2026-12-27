// [AGENT-EXP] 2026-12-26: MeloTTS (MIT, github.com/myshell-ai/MeloTTS) — tekst → numery głosek i tonów. Zasady przepisane z melo/text/*.
// Gotowe słowniki lexicon.txt robiono dla sherpa-onnx i mają błędy względem danych uczących (ton 0 zamiast tonu języka, angielskie „v”,
// japońskie formy słownikowe, koreański bez asymilacji) — dlatego stąd bierzemy tylko wymowę angielską, francuską i chińską.
import { ipaZLaczeniem } from '../matcha_web/cleaner.js';
import { liczbyNaSlowa } from '../matcha_web/jezyki.js';

const TON = { zh: 0, ja: 6, en: 7, ko: 11, es: 12, fr: 13 };   // language_tone_start_map
const ZNAKI = { '，': ',', '、': ',', '；': ',', ';': ',', '：': ',', ':': ',', '·': ',', '・': ',', '。': '.', '．': '.', '！': '!', '？': '?', '…': '…', '—': ',', '–': ',', '～': '-', '¿': '', '¡': '' };
export const naZnaki = (t) => t.replace(/\.{3}/g, '…').replace(/[’‘]/g, "'").replace(/ [-–—] /g, ', ').replace(/[，、；;：:·・。．！？—–～¿¡]/g, (c, i, s) => (/[:]/.test(c) && /\d/.test(s[i + 1] || '') ? c : ZNAKI[c]));
const PUNKT = /^[,.!?…]$/;

// --- angielski: słownik CMU, reszta z espeaka zamieniona na ARPAbet ---
const ARPA = { 't^ʃ': 'ch', 'd^ʒ': 'jh', 'a^ɪ': 'ay', 'a^ʊ': 'aw', 'e^ɪ': 'ey', 'o^ʊ': 'ow', 'ə^ʊ': 'ow', 'ɔ^ɪ': 'oy', 'ɜː': 'er', 'ɚ': 'er', 'iː': 'iy', 'uː': 'uw', 'ɑː': 'aa', 'ɔː': 'ao', 'i': 'iy', 'ɪ': 'ih', 'ᵻ': 'ih', 'ʊ': 'uh', 'u': 'uw', 'ɑ': 'aa', 'ɔ': 'ao', 'o': 'ow', 'ɛ': 'eh', 'e': 'eh',
    'æ': 'ae', 'a': 'aa', 'ʌ': 'ah', 'ə': 'ah', 'ɐ': 'ah', 'ɾ': 't', 'ʔ': 't', 'ɹ': 'r', 'r': 'r', 'ŋ': 'ng', 'θ': 'th', 'ð': 'dh', 'ʃ': 'sh', 'ʒ': 'zh', 'j': 'y', 'ɡ': 'g', 'g': 'g', 'h': 'hh', 'x': 'k', 'ɬ': 'l', 'v': 'V' };
const ARPA_RE = new RegExp([...Object.keys(ARPA), '[bdfklmnpstwz]', '[ˈˌ̩]'].join('|'), 'gu');
const SAMOGL = /^(aa|ae|ah|ao|aw|ay|eh|er|ey|ih|iy|ow|oy|uh|uw)$/;
export function arpa(ipa) {
    const g = [], t = []; let akcent = 0;
    for (const z of ipa.match(ARPA_RE) || []) {
        if (z === 'ˈ' || z === 'ˌ') { akcent = z === 'ˈ' ? 1 : 2; continue; }
        if (z === '̩') { g.splice(-1, 0, 'ah'); t.splice(-1, 0, TON.en + 1); continue; }
        const p = ARPA[z] || z;
        g.push(p); t.push(TON.en + (SAMOGL.test(p) ? akcent + 1 : 0));   // 0 = spółgłoska, 1 bez akcentu, 2 główny, 3 poboczny
        if (SAMOGL.test(p)) akcent = 0;
    }
    return [g, t];
}
const zeSlownika = (w, v) => { const p = w.split(' '), n = p.length >> 1; return [v ? p.slice(0, n).map((x) => (x === 'v' ? 'V' : x)) : p.slice(0, n), p.slice(n).map(Number)]; };
async function angielski(t, slownik) {
    const cz = t.toLowerCase().match(/[\p{L}\p{M}']+|[$£€]?\d[\d.,:]*\d%?|\d%?|[,.!?…]|[^\s]/gu) || [];
    const obce = [...new Set(cz.filter((c) => !PUNKT.test(c) && !slownik.has(c) && !slownik.has(c.replace(/^'+|'+$/g, ''))))].filter((c) => /[\p{L}\d&@+=]/u.test(c));
    const wym = new Map(obce.length ? (await ipaZLaczeniem(obce, 'en-us')).map((x, i) => [obce[i], arpa(x)]) : []);
    return cz.map((c) => (PUNKT.test(c) ? [[c], [0]] : wym.get(c) || (slownik.has(c) || slownik.has(c = c.replace(/^'+|'+$/g, '')) ? zeSlownika(slownik.get(c), true) : [[], []])));
}

// --- hiszpański i francuski: IPA z espeaka (melo: gruut w trybie „espeak phonemes”), każdy znak to osobny symbol ---
async function ipaZnaki(t, glos, ton, zna) {
    const cz = t.split(/((?:\s|[!?…]|(?<!\d)[.,]|[.,](?!\d))*(?:[!?…]|(?<!\d)[.,]|[.,](?!\d))\s*)/u);
    const ipa = await ipaZLaczeniem(cz.filter((_, i) => i % 2 === 0), glos);
    return cz.map((c, i) => { const g = [...(i % 2 ? c.replace(/\s+/g, '') : ipa[i / 2].replace(/\([a-z-]+\)/g, '').replace(/[\s^\-]/g, '').replace(/([iɪ])ʲ/g, '$1').normalize('NFD').replace(/ç/g, 'ç'))].filter((z) => zna.has(z)); return [g, g.map(() => ton)]; });
}

// --- chiński: najdłuższe hasło słownika od lewej + zmiany tonów (melo: ToneSandhi, tu najczęstsze) ---
export function tony(slowa) {   // [[hanzi, tony sylab], …]
    const s = slowa.flatMap(([w, t], nr) => [...w].map((z, i) => ({ z, t: t[i], nr, dl: t.length })));
    s.forEach((x, i) => {
        const n = s[i + 1], p = s[i - 1];
        if (!n) return;
        if (x.z === '不' && n.t === 4) x.t = 2;
        else if (x.z === '一' && x.t === 1 && !/[一二三四五六七八九十百千万亿零点年月]/.test(n.z) && !(p && /[第一二三四五六七八九十百千万零点]/.test(p.z))) x.t = n.t === 4 || n.t === 5 ? 2 : 4;
        else if (x.t === 3 && n.t === 3 && (x.nr === n.nr || x.dl + n.dl <= 3)) x.t = 2;
    });
    return s.map((x) => x.t);
}
function chinski(t, slownik) {
    t = liczbyNaSlowa(t, 'zh').replace(/嗯/g, '恩').replace(/呣/g, '母');
    const out = []; let grupa = [];
    const zamknij = () => { if (grupa.length) { const n = tony(grupa.map((x) => [x[0], x[2]])); let i = 0; for (const [, g, tn] of grupa) out.push([g, tn.flatMap(() => { const v = n[i++]; return [v, v]; })]); grupa = []; } };
    for (let i = 0; i < t.length;) {
        const lac = t.slice(i).match(/^[A-Za-z']+/);
        if (lac) { zamknij(); const w = slownik.get(lac[0].toLowerCase()); if (w) out.push(zeSlownika(w, true)); else for (const l of lac[0].toLowerCase()) if (slownik.has(l)) out.push(zeSlownika(slownik.get(l), true)); i += lac[0].length; continue; }
        let n = Math.min(10, t.length - i);
        while (n > 1 && !slownik.has(t.slice(i, i + n))) n--;
        const w = t.slice(i, i + n), h = slownik.get(w);
        if (PUNKT.test(w)) { zamknij(); out.push([[w], [0]]); }
        else if (h) { const [g, tn] = zeSlownika(h); if (g.length === 2 * [...w].length) grupa.push([w, g, tn.filter((_, j) => j % 2 === 0)]); else { zamknij(); out.push([g, tn]); } }
        i += n;
    }
    zamknij();
    return out;
}

// --- koreański: zasady wymowy (melo: g2pkk) i rozkład na jamo ---
const DWA = { 'ᆪ': 'ᆨᄊ', 'ᆬ': 'ᆫᄌ', 'ᆰ': 'ᆯᄀ', 'ᆱ': 'ᆯᄆ', 'ᆲ': 'ᆯᄇ', 'ᆳ': 'ᆯᄊ', 'ᆴ': 'ᆯᄐ', 'ᆵ': 'ᆯᄑ', 'ᆹ': 'ᆸᄊ' };
const NAGLOS = { 'ᆨ': 'ᄀ', 'ᆩ': 'ᄁ', 'ᆫ': 'ᄂ', 'ᆮ': 'ᄃ', 'ᆯ': 'ᄅ', 'ᆷ': 'ᄆ', 'ᆸ': 'ᄇ', 'ᆺ': 'ᄉ', 'ᆻ': 'ᄊ', 'ᆽ': 'ᄌ', 'ᆾ': 'ᄎ', 'ᆿ': 'ᄏ', 'ᇀ': 'ᄐ', 'ᇁ': 'ᄑ' };
const UPROSC = { 'ᆩ': 'ᆨ', 'ᆿ': 'ᆨ', 'ᆪ': 'ᆨ', 'ᆰ': 'ᆨ', 'ᆺ': 'ᆮ', 'ᆻ': 'ᆮ', 'ᆽ': 'ᆮ', 'ᆾ': 'ᆮ', 'ᇀ': 'ᆮ', 'ᇂ': 'ᆮ', 'ᇁ': 'ᆸ', 'ᆹ': 'ᆸ', 'ᆵ': 'ᆸ', 'ᆬ': 'ᆫ', 'ᆭ': 'ᆫ', 'ᆲ': 'ᆯ', 'ᆳ': 'ᆯ', 'ᆴ': 'ᆯ', 'ᆶ': 'ᆯ', 'ᆱ': 'ᆷ' };
const TWARDE = { 'ᄀ': 'ᄁ', 'ᄃ': 'ᄄ', 'ᄇ': 'ᄈ', 'ᄉ': 'ᄊ', 'ᄌ': 'ᄍ' }, PRZYDECH = { 'ᄀ': 'ᄏ', 'ᄃ': 'ᄐ', 'ᄌ': 'ᄎ' };
const Z_H = { 'ᆨ': ['', 'ᄏ'], 'ᆰ': ['ᆯ', 'ᄏ'], 'ᆮ': ['', 'ᄐ'], 'ᆺ': ['', 'ᄐ'], 'ᆸ': ['', 'ᄑ'], 'ᆲ': ['ᆯ', 'ᄑ'], 'ᆽ': ['', 'ᄎ'], 'ᆬ': ['ᆫ', 'ᄎ'] };
export function koreanskaWymowa(slowo) {
    const s = [...slowo].map((z) => { const j = [...z.normalize('NFD')]; return { l: j[0], v: j[1], t: j[2] || '' }; });
    s.forEach((a, i) => {
        const b = s[i + 1];
        if (b) {
            if (b.v === 'ᅵ' && b.l === 'ᄋ' && 'ᆮᇀᆴ'.includes(a.t) && a.t) { b.l = a.t === 'ᆮ' ? 'ᄌ' : 'ᄎ'; a.t = a.t === 'ᆴ' ? 'ᆯ' : ''; }
            else if (b.v === 'ᅵ' && b.l === 'ᄒ' && a.t === 'ᆮ') { b.l = 'ᄎ'; a.t = ''; }
            else if ('ᇂᆭᆶ'.includes(a.t) && a.t && 'ᄀᄃᄌᄉᄋᄂ'.includes(b.l)) {
                a.t = a.t === 'ᆭ' ? 'ᆫ' : a.t === 'ᆶ' ? 'ᆯ' : b.l === 'ᄂ' ? 'ᆫ' : '';
                if (b.l === 'ᄉ') b.l = 'ᄊ'; else if (PRZYDECH[b.l]) b.l = PRZYDECH[b.l]; else if (b.l === 'ᄋ' && a.t) { b.l = NAGLOS[a.t]; a.t = ''; }
            }
            else if (b.l === 'ᄒ' && Z_H[a.t]) [a.t, b.l] = Z_H[a.t];
            else if (b.l === 'ᄋ' && DWA[a.t]) [a.t, b.l] = DWA[a.t];
            else if (b.l === 'ᄋ' && NAGLOS[a.t]) { b.l = NAGLOS[a.t]; a.t = ''; }
            else if ((/[ᆬᆲᆴ]/.test(a.t) || /[ᆨᆮᆸ]/.test(UPROSC[a.t] || a.t)) && TWARDE[b.l]) b.l = TWARDE[b.l];
        }
        a.t = UPROSC[a.t] || a.t;
        if (!b || !a.t) return;
        if (b.l === 'ᄅ' && /[ᆨᆮᆸᆷᆼ]/.test(a.t)) b.l = 'ᄂ';
        if (/[ᄂᄆ]/.test(b.l)) a.t = { 'ᆨ': 'ᆼ', 'ᆮ': 'ᆫ', 'ᆸ': 'ᆷ' }[a.t] || a.t;
        if ((a.t === 'ᆫ' && b.l === 'ᄅ') || (a.t === 'ᆯ' && b.l === 'ᄂ')) { a.t = 'ᆯ'; b.l = 'ᄅ'; }
    });
    return s.map((x) => x.l + x.v + x.t).join('');
}
const KO = [...'영일이삼사오육칠팔구'], KO_RODZ = ['', '한', '두', '세', '네', '다섯', '여섯', '일곱', '여덟', '아홉'], KO_RODZ10 = ['', '열', '스물', '서른', '마흔', '쉰', '예순', '일흔', '여든', '아흔'];
const ko = (n) => { if (n < 10) return KO[n]; for (const [w, s] of [[1e8, '억'], [1e4, '만'], [1000, '천'], [100, '백'], [10, '십']]) if (n >= w) return ((n / w | 0) === 1 && w <= 1e4 ? '' : ko(n / w | 0)) + s + (n % w ? ko(n % w) : ''); };
const KO_LIT = '에이 비 시 디 이 에프 지 에이치 아이 제이 케이 엘 엠 엔 오 피 큐 아르 에스 티 유 브이 더블유 엑스 와이 제트'.split(' ');
export const koreanskieLiczby = (t) => t.replace(/(?<=\d),(?=\d{3})/g, '').replace(/(\d{1,2})(?=\s*(?:시(?!간)|살|개(?!월|국)|명|마리|번째|잔|권|시간))/g, (_, n) => (n === '20' ? '스무' : (KO_RODZ10[n / 10 | 0] || '') + KO_RODZ[n % 10]) || ko(+n))
    .replace(/(\d+)(?:\.(\d+))?(%?)/g, (_, c, u, p) => (c.length > 12 ? [...c].map((x) => KO[x]).join('') : ko(+c)) + (u ? '점' + [...u].map((x) => KO[x]).join('') : '') + (p ? '퍼센트' : ''));
function koreanski(t) {
    t = koreanskieLiczby(t).replace(/[A-Za-z]/g, (c) => KO_LIT[c.toLowerCase().charCodeAt(0) - 97]);
    return (t.match(/[가-힣]+|[,.!?…]/g) || []).map((w) => { const g = PUNKT.test(w) ? [w] : [...koreanskaWymowa(w)]; return [g, g.map(() => TON.ko)]; });
}

// --- japoński: czytania z kuromoji (słownik IPADIC), kana → głoski ---
const KANA = new Map('アァa a|イィi i|イェi e|イャy a|ウゥu:|エェe e|オォo:|カァk a:|キィk i:|クゥk u:|クャky a|クュky u|クョky o|ケェk e:|コォk o:|ガァg a:|ギィg i:|グゥg u:|グャgy a|グュgy u|グョgy o|ゲェg e:|ゴォg o:|サァs a:|シィsh i:|スゥs u:|スャsh a|スュsh u|スョsh o|セェs e:|ソォs o:|ザァz a:|ジィj i:|ズゥz u|ズャzy a|ズュzy u|ズョzy o|ゼェz e:|ゾォz o:|タァt a:|チィch i:|ツァts a|ツィts i|ツゥts u:|ツャch a|ツュch u|ツョch o|ツェts e|ツォts o|テェt e:|トォt o:|ダァd a:|ヂィj i:|ヅゥd u:|ヅャzy a|ヅュzy u|ヅョzy o|デェd e:|ドォd o:|ナァn a:|ニィn i:|ヌゥn u:|ヌャny a|ヌュny u|ヌョny o|ネェn e:|ノォn o:|ハァh a:|ヒィh i:|フゥf u|フャhy a|フュhy u|フョhy o|ヘェh e:|ホォh o:|バァb a:|ビィb i:|ブゥb u:|ブュby u|ベェb e:|ボォb o:|パァp a:|ピィp i:|プゥp u:|プャpy a|プュpy u|プョpy o|ペェp e:|ポォp o:|マァm a:|ミィm i:|ムゥm u:|ムャmy a|ムュmy u|ムョmy o|メェm e:|モォm o:|ヤァy a:|ユゥy u:|ユャy a:|ユュy u:|ユョy o:|ヨォy o:|ラァr a:|リィr i:|ルゥr u:|ルャry a|ルュry u|ルョry o|レェr e:|ロォr o:|ワァw a:|ヲォo:|ディd i|デャdy a|デュdy u|デョdy o|ティt i|テャty a|テュty u|テョty o|スィs i|ズァz u a|ズィz i|ズェz e|ズォz o|キャky a|キュky u|キョky o|シャsh a|シュsh u|シェsh e|ショsh o|チャch a|チュch u|チェch e|チョch o|トゥt u|トャty a|トュty u|トョty o|ドァd o a|ドゥd u|ドャdy a|ドュdy u|ドョdy o|ニャny a|ニュny u|ニョny o|ヒャhy a|ヒュhy u|ヒョhy o|ミャmy a|ミュmy u|ミョmy o|リャry a|リュry u|リョry o|ギャgy a|ギュgy u|ギョgy o|ヂェj e|ヂャj a|ヂュj u|ヂョj o|ジェj e|ジャj a|ジュj u|ジョj o|ビャby a|ビュby u|ビョby o|ピャpy a|ピュpy u|ピョpy o|ウァu a|ウィw i|ウェw e|ウォw o|ファf a|フィf i|フェf e|フォf o|ヴァb a|ヴィb i|ヴェb e|ヴォb o|ヴュby u|アa|イi|ウu|エe|オo|カk a|キk i|クk u|ケk e|コk o|サs a|シsh i|スs u|セs e|ソs o|タt a|チch i|ツts u|テt e|トt o|ナn a|ニn i|ヌn u|ネn e|ノn o|ハh a|ヒh i|フf u|ヘh e|ホh o|マm a|ミm i|ムm u|メm e|モm o|ラr a|リr i|ルr u|レr e|ロr o|ガg a|ギg i|グg u|ゲg e|ゴg o|ザz a|ジj i|ズz u|ゼz e|ゾz o|ダd a|ヂj i|ヅz u|デd e|ドd o|バb a|ビb i|ブb u|ベb e|ボb o|パp a|ピp i|プp u|ペp e|ポp o|ヤy a|ユy u|ヨy o|ワw a|ヰi|ヱe|ヲo|ンN|ッq|ヴb u|ァa|ィi|ゥu|ェe|ォo|ヮw a|ャy a|ョy o|ュy u|ヶk e'.split('|').map((x) => { const i = x.search(/[a-zN]/); return [x.slice(0, i), x.slice(i).split(' ')]; }));
const JA_LIT = 'エー ビー シー ディー イー エフ ジー エイチ アイ ジェー ケー エル エム エヌ オー ピー キュー アール エス ティー ユー ブイ ダブリュー エックス ワイ ゼット'.split(' ');
const JA_GLOSKI = { a: 'ア', i: 'イ', u: 'ウ', e: 'エ', o: 'オ' };
const naKatakane = (t) => t.replace(/[ぁ-ゖ]/g, (c) => String.fromCharCode(c.charCodeAt(0) + 96));
export function kanaNaGloski(t) {
    const g = [];
    for (let i = 0; i < t.length;) {
        const dwa = KANA.get(t.slice(i, i + 2)), p = dwa || KANA.get(t[i]) || (PUNKT.test(t[i]) ? [t[i]] : t[i] === 'ー' && JA_GLOSKI[(g.at(-1) || '')[0]] ? [g.at(-1)[0]] : []);
        g.push(...p); i += dwa ? 2 : 1;
    }
    return g;
}
const jaKanji = (n) => { if (n < 10) return '零一二三四五六七八九'[n]; for (const [w, s] of [[1e8, '億'], [1e4, '万'], [1000, '千'], [100, '百'], [10, '十']]) if (n >= w) return ((n / w | 0) === 1 && w < 1e4 ? '' : jaKanji(n / w | 0)) + s + (n % w ? jaKanji(n % w) : ''); };
const JA_LICZBY = [['サンヒャク', 'サンビャク'], ['ロクヒャク', 'ロッピャク'], ['ハチヒャク', 'ハッピャク'], ['サンセン', 'サンゼン'], ['ハチセン', 'ハッセン'], ['イチチョウ', 'イッチョウ']];
const jaCyfry = (t) => t.normalize('NFKC').replace(/(?<=\d),(?=\d{3})/g, '').replace(/(\d+)(?:\.(\d+))?/g, (_, c, u) => (c.length > 12 ? [...c].map((x) => jaKanji(+x)).join('') : jaKanji(+c)) + (u ? '点' + [...u].map((x) => jaKanji(+x)).join('') : '')).replace(/%/g, 'パーセント');
// Słowa katakaną. wymowa: jak się mówi (キョー), bez niej: jak się pisze (キョウ — na tym uczono MeloTTS), partykuły zawsze z wymowy (は → ワ).
export function japonskieSlowa(t, tokenizuj, wymowa = true) {
    const w = tokenizuj(naZnaki(jaCyfry(t))).map((k) => {
        const s = k.surface_form;
        if (/^[A-Za-z]+$/.test(s)) return [...s.toLowerCase()].map((c) => JA_LIT[c.charCodeAt(0) - 97]).join('');
        const c = (wymowa || k.pos === '助詞') && k.pronunciation ? k.pronunciation : k.reading;
        return c && c !== '*' ? c : naKatakane(s);
    });
    for (let i = 1; i < w.length; i++) for (const [a, b] of JA_LICZBY) if (w[i - 1] + w[i] === a) { w[i - 1] = ''; w[i] = b; }   // 三 + 百 → サンビャク
    return w.filter((x) => x.trim());
}
export const japonskaKana = (t, tokenizuj) => japonskieSlowa(t, tokenizuj, false).join('');

// Angielski ma tu ton 0 zamiast tonu języka: bez wektorów BERT-a model dopowiadał przy znakach zbędne „s” (zmierzone: błędy 9,5% → 1%).
const BRZEG = (lang) => (lang === 'en' ? 0 : TON[lang]);
// Zapis Open JTalk bez akcentu („clt” = っt) dla japońskiej Matchy
export const naJtalk = (t, tokenizuj) => kanaNaGloski(japonskaKana(naZnaki(t), tokenizuj)).map((g) => (g === 'q' ? 'cl' : g.replace(':', ''))).join('');
// Wynik: { x, tones } gotowe dla modelu (numery przeplatane zerem), albo puste x, gdy nie ma czego czytać.
export async function meloWejscie(tekst, lang, { symbole, slownik, tokenizuj }) {
    let t = naZnaki(String(tekst || '')).replace(/\s+/g, ' ').trim();
    if (!/[.!?…]["'”»)」』]*$/.test(t)) t += '.';   // jak w melo: bez kropki model urywa ostatnie słowo
    const cz = lang === 'en' ? await angielski(t, slownik) : lang === 'zh' ? chinski(t, slownik) : lang === 'ko' ? koreanski(t)
        : lang === 'ja' ? [((g) => [g, g.map(() => TON.ja)])(kanaNaGloski(japonskaKana(t, tokenizuj)))] : await ipaZnaki(t, lang === 'fr' ? 'fr' : 'es', TON[lang], symbole);
    const g = cz.flatMap((c) => c[0]), tn = cz.flatMap((c) => c[1]), x = [0, symbole.get('_'), 0], tones = [0, BRZEG(lang), 0];
    if (!g.some((z) => !PUNKT.test(z))) return { x: [], tones: [] };
    g.forEach((z, i) => { if (symbole.has(z)) { x.push(symbole.get(z), 0); tones.push(tn[i], 0); } });
    x.push(symbole.get('_'), 0); tones.push(BRZEG(lang), 0);
    return { x, tones, g };
}

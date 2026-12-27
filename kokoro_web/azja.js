// [AGENT-EXP] 2026-12-26: japoński i chiński dla Kokoro i Kitten TTS 2 — zapis głosek jak w misaki 0.9.4 (Apache-2.0: cutlet.py, transcription.py, zh.py).
import { liczbyNaSlowa } from '../matcha_web/jezyki.js';
import { japonskieSlowa, naZnaki } from './melo.js';

const KANA = new Map('ァ a|ア a|ィ i|イ i|ゥ ɯ|ウ ɯ|ェ e|エ e|ォ o|オ o|カ ka|ガ ɡa|キ kʲi|ギ ɡʲi|ク kɯ|グ ɡɯ|ケ ke|ゲ ɡe|コ ko|ゴ ɡo|サ sa|ザ ʣa|シ ɕi|ジ ʥi|ス sɨ|ズ zɨ|セ se|ゼ ʣe|ソ so|ゾ ʣo|タ ta|ダ da|チ ʨi|ヂ ʥi|ツ ʦɨ|ヅ zɨ|テ te|デ de|ト to|ド do|ナ na|ニ ɲi|ヌ nɯ|ネ ne|ノ no|ハ ha|バ ba|パ pa|ヒ çi|ビ bʲi|ピ pʲi|フ ɸɯ|ブ bɯ|プ pɯ|ヘ he|ベ be|ペ pe|ホ ho|ボ bo|ポ po|マ ma|ミ mʲi|ム mɯ|メ me|モ mo|ャ ja|ヤ ja|ュ jɯ|ユ jɯ|ョ jo|ヨ jo|ラ ɾa|リ ɾʲi|ル ɾɯ|レ ɾe|ロ ɾo|ヮ βa|ワ βa|ヰ i|ヱ e|ヲ o|ヴ vɯ|ヵ ka|ヶ ke|ヷ va|ヸ vʲi|ヹ ve|ヺ vo|イェ je|ウィ βi|ウェ βe|ウォ βo|キェ kʲe|キャ kʲa|キュ kʲɨ|キョ kʲo|ギャ ɡʲa|ギュ ɡʲɨ|ギョ ɡʲo|クァ kᵝa|クィ kᵝi|クェ kᵝe|クォ kᵝo|グァ ɡᵝa|グィ ɡᵝi|グェ ɡᵝe|グォ ɡᵝo|シェ ɕe|シャ ɕa|シュ ɕɨ|ショ ɕo|ジェ ʥe|ジャ ʥa|ジュ ʥɨ|ジョ ʥo|チェ ʨe|チャ ʨa|チュ ʨɨ|チョ ʨo|ヂャ ʥa|ヂュ ʥɨ|ヂョ ʥo|ツァ ʦa|ツィ ʦʲi|ツェ ʦe|ツォ ʦo|ティ tʲi|テュ tʲɨ|ディ dʲi|デュ dʲɨ|トゥ tɯ|ドゥ dɯ|ニェ ɲe|ニャ ɲa|ニュ ɲɨ|ニョ ɲo|ヒェ çe|ヒャ ça|ヒュ çɨ|ヒョ ço|ビャ bʲa|ビュ bʲɨ|ビョ bʲo|ピャ pʲa|ピュ pʲɨ|ピョ pʲo|ファ ɸa|フィ ɸʲi|フェ ɸe|フォ ɸo|フュ ɸʲɨ|フョ ɸʲo|ミャ mʲa|ミュ mʲɨ|ミョ mʲo|リャ ɾʲa|リュ ɾʲɨ|リョ ɾʲo|ヴァ va|ヴィ vʲi|ヴェ ve|ヴォ vo|ヴュ bʲɨ|ヴョ bʲo'.split('|').map((x) => x.split(' ')));
const MALE = 'ャュョァィゥェォ';
function kana(t) {
    let w = '';
    for (let i = 0; i < t.length; i++) {
        const k = t[i], n = t[i + 1], p = KANA.get(k + n);
        if (p) { w += p; i++; } else if (n && MALE.includes(n) && KANA.has(k)) { w += KANA.get(k).slice(0, -1) + KANA.get(n); i++; }
        else if (k === 'ー') w += 'ː';
        else if (k === 'ッ') w += 'ʔ';
        else if (k === 'ン') { const d = KANA.get(n) || ''; w += /^[mpb]/.test(d) ? 'm' : /^[kɡ]/.test(d) ? 'ŋ' : /^[ɲʨʥ]/.test(d) ? 'ɲ' : /^[ntdɾz]/.test(d) ? 'n' : 'ɴ'; }
        else w += KANA.get(k) || (/[,.!?…]/.test(k) ? k : '');
    }
    return w;
}
export const japonski = (t, tokenizuj) => japonskieSlowa(t, tokenizuj).map(kana).filter(Boolean).join(' ').replace(/ (?=[,.!?…])/g, '').replace(/ ʔ|ʔ /g, 'ʔ');

const NAGLOS = { b: 'p', c: 'ʦʰ', ch: 'ꭧʰ', d: 't', f: 'f', g: 'k', h: 'x', j: 'ʨ', k: 'kʰ', l: 'l', m: 'm', n: 'n', p: 'pʰ', q: 'ʨʰ', r: 'ɻ', s: 's', sh: 'ʂ', t: 'tʰ', x: 'ɕ', z: 'ʦ', zh: 'ꭧ' };
// 0 = miejsce tonu
const WYGLOS = { a: 'a0', ai: 'ai0', an: 'a0n', ang: 'a0ŋ', ao: 'au0', e: 'ɤ0', ei: 'ei0', en: 'ə0n', eng: 'ə0ŋ', i: 'i0', ia: 'ja0', ian: 'jɛ0n', iang: 'ja0ŋ', iao: 'jau0', ie: 'je0', in: 'i0n', iu: 'jou0', ing: 'i0ŋ', iong: 'jʊ0ŋ', ong: 'ʊ0ŋ', ou: 'ou0', u: 'u0', ui: 'wei0', ua: 'wa0', uai: 'wai0', uan: 'wa0n', un: 'wə0n', uang: 'wa0ŋ', ueng: 'wə0ŋ', uo: 'wo0', o: 'wo0', 'ü': 'y0', 'üe': 'ɥe0', 'üan': 'ɥɛ0n', 'ün': 'y0n' };
const BEZ_NAGLOSU = { er: 'ɚ0', o: 'ɔ0', yo: 'jɔ0', n: 'n0', ng: 'ŋ0', m: 'm0' }, TON = ['', '→', '↗', '↓', '↘', ''];
export function pinyin(p) {
    const m = p.match(/^([a-zü:]+?)([0-5]?)$/);
    if (!m) return '';
    let s = m[1].replace(/u:|v/g, 'ü'), ton = TON[m[2]] || '';
    if (BEZ_NAGLOSU[s]) return BEZ_NAGLOSU[s].replace('0', ton);
    let n = (s.match(/^(zh|ch|sh|[bpmfdtnlgkhjqxrzcs])/) || [''])[0], w = s.slice(n.length);
    if (!n) w = s.replace(/^yu/, 'ü').replace(/^yi/, 'i').replace(/^y/, 'i').replace(/^wu/, 'u').replace(/^w/, 'u').replace(/^iou$/, 'iu').replace(/^uei$/, 'ui').replace(/^uen$/, 'un');
    else if ('jqx'.includes(n)) w = w.replace(/^u/, 'ü');
    const g = w === 'i' && /^(zh|ch|sh|r|z|c|s)$/.test(n) ? 'ɨ0' : WYGLOS[w];
    return g ? (n ? NAGLOS[n] : '') + g.replace('0', ton) : '';
}
// slownik: hasło → [pinyin, …] (lexicon.txt chińskiej Matchy); angielskie(słowo) → głoski
export async function chinski(t, slownik, angielskie) {
    t = naZnaki(liczbyNaSlowa(t, 'zh')); let w = '';
    for (let i = 0; i < t.length;) {
        const lac = t.slice(i).match(/^[A-Za-z][A-Za-z' ]*/);
        if (lac) { w += ' ' + await angielskie(lac[0]) + ' '; i += lac[0].length; continue; }
        let n = Math.min(10, t.length - i);
        while (n > 1 && !slownik.has(t.slice(i, i + n))) n--;
        const s = t.slice(i, i + n), p = slownik.get(s);
        w += /[,.!?…]/.test(s) ? s + ' ' : p ? ' ' + p.map(pinyin).join('') : '';
        i += n;
    }
    return w.replace(/\s+/g, ' ').replace(/ (?=[,.!?…])/g, '').trim();
}

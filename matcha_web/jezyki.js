// [AGENT-EXP] 2026-12-26: 🌍 Matcha w innych językach niż polski: gotowe modele innych autorów z HuggingFace (licencje: models/ATTRIBUTION.md).
// Jeden plik ONNX na głos; pamięć jak u polskich głosów: IndexedDB 'matcha/<głos>/<plik>' + '_ok'. Popup, engine.js i worker czytają tę samą tabelę.
// pliki: { nazwa w pamięci: nazwa w repo }; tekst: 'espeak' (IPA) | 'litery' | 'chinski' (słownik lexicon.txt) | 'japonski' (kuromoji); vocos: model oddaje mel → wspólny Vocos 22 kHz.
// mowcy: { numer głosu w modelu: opis } — pierwszy jest domyślny, inny wybiera 'web:<głos>:<numer>'.
const HF = 'https://huggingface.co/', OVOS = HF + 'OpenVoiceOS-Model-Exports/';
const ICEFALL = { 'model.onnx': 'model-steps-3.onnx', 'tokens.txt': 'tokens.txt' }, PERSKI = { 'model.onnx': 'model.onnx', 'tokens.txt': 'tokens.txt' };
const URDU = { 'model.onnx': 'matcha_tts.onnx', 'tokens.txt': 'vocab.json' }, OVOS_PLIKI = { 'model.onnx': 'model.onnx', 'tokens.txt': 'config.json' };
// 108 głosów modelu VCTK; płeć zmierzona z wysokości głosu (autor jej nie podaje)
const VCTK = Object.fromEntries([...'KKMKMMMMMMMMKMMKMKKKKMKKKMMMMMMMMKKKMKMMMKKMKKMKKKKKKMKMMKKMMKKMKKKKMMKMMKKKKMKKKMMKKMMKMKMKKKKKMKKKKKKKKKKK'].map((p, i) => [i, (i + 1) + (p === 'K' ? ' ♀' : ' ♂')]));
const TYLKO_MODEL = (f) => ({ 'model.onnx': f });   // bez pliku symboli: model ma standardowy zestaw Matchy (SYMBOLE)
export const GLOSY_JEZYKOW = {
    en_ljspeech: { lang: 'en', name: 'English', nazwa: 'LJSpeech ♀', mb: 74, url: HF + 'csukuangfj/matcha-icefall-en_US-ljspeech/resolve/4ba15534450764d396492531decd04260863b0d2/', pliki: ICEFALL, tekst: 'espeak', espeak: 'en-us', bosEos: true, vocos: true },
    zh_baker: { lang: 'zh', name: 'Chinese', nazwa: 'Baker ♀', mb: 77, url: HF + 'csukuangfj/matcha-icefall-zh-baker/resolve/abf1af1c3de4b00bedd20a3ef21467334bac55f6/', pliki: { ...ICEFALL, 'lexicon.txt': 'lexicon.txt' }, tekst: 'chinski', pusty: 1, vocos: true },
    fa_musa: { lang: 'fa', name: 'Persian', nazwa: 'Musa ♂', mb: 74, url: HF + 'csukuangfj/matcha-tts-fa_en-musa/resolve/7700cfe784ea85591dd43ca469d3008bf46fc18d/', pliki: PERSKI, tekst: 'espeak', espeak: 'fa', vocos: true },
    fa_khadijah: { lang: 'fa', name: 'Persian', nazwa: 'Khadijah ♀', mb: 74, url: HF + 'csukuangfj/matcha-tts-fa_en-khadijah/resolve/951717484f856d26493eeadf4292604772d514a3/', pliki: PERSKI, tekst: 'espeak', espeak: 'fa', vocos: true },
    ur_ahsan: { lang: 'ur', name: 'Urdu', nazwa: 'Urdu ♂', mb: 75, url: HF + 'AhsanTalal/urdu-matcha-tts/resolve/d2201d251bf13bc461e7ef88ba889aa780246ee4/', pliki: URDU, tekst: 'litery', vocos: true },
    ur_ahsan_k: { lang: 'ur', name: 'Urdu', nazwa: 'Urdu ♀', mb: 75, url: HF + 'AhsanTalal/urdu-matcha-tts-female/resolve/3bbe26aee927294c03ecb98d497db31d7c4f9c4e/', pliki: URDU, tekst: 'litery', vocos: true },
    ca_matxa: { lang: 'ca', name: 'Catalan', nazwa: 'Matxa', mb: 129, url: OVOS + 'matcha-ca-multispeaker_wavenext-espeak/resolve/b74da5013cec26a105eec1df65b1139d23a7fad2/', pliki: OVOS_PLIKI, tekst: 'espeak', espeak: 'ca', mowcy: { 13: '♀', 38: '♂' } },
    gl_celtia: { lang: 'gl', name: 'Galician', nazwa: 'Celtia ♀', mb: 131, url: OVOS + 'matcha-gl_es-celtia-graphemes/resolve/abd231af7b6f3dc86216e7049d5ae9d3b6ab2e30/', pliki: OVOS_PLIKI, tekst: 'litery', hz: 16000 },
    gl_brais: { lang: 'gl', name: 'Galician', nazwa: 'Brais ♂', mb: 131, url: OVOS + 'matcha-gl_es-brais-graphemes/resolve/76849c8b2b92a87f7a0a9a0e22e7a4253fc9a42b/', pliki: OVOS_PLIKI, tekst: 'litery', hz: 16000 },
    en_vctk: { lang: 'en', name: 'English', nazwa: 'VCTK', mb: 129, url: HF + 'Akjava/matcha-tts_vctk-onnx/resolve/0b70ef079cd3c26d451a829ba96402fd8a64b9c3/', pliki: TYLKO_MODEL('onnx/vctk_t2_simplify.onnx'), tekst: 'espeak', espeak: 'en-us', mowcy: VCTK },
    en_cv001: { lang: 'en', name: 'English', nazwa: 'Common Voice ♂', mb: 119, url: HF + 'Akjava/matcha_tts_common_voice_01_en_001/resolve/f0eab920c36f3cbacb668a8c9c2b8656a8f4e672/', pliki: TYLKO_MODEL('en001_ep6399_T2_simplify.onnx'), tekst: 'espeak', espeak: 'en-us' },
    zh_en: { lang: 'zh', name: 'Chinese', nazwa: '中英 ♀', mb: 130, url: HF + 'csukuangfj/matcha-icefall-zh-en/resolve/fbe59d77057428c32111d5f3ea4ed67a7d440c61/', pliki: { ...ICEFALL, 'lexicon.txt': 'lexicon.txt', 'vocos16.onnx': '/wmghf2023/vocos-16khz-univ-mirror/resolve/9bb839fd824ec993f2a406281dfb5bb1609d671f/vocos-16khz-univ.onnx' }, tekst: 'chinski', angielski: true, bezPrzerw: true, hz: 16000 },
    ja_annie: { lang: 'ja', name: 'Japanese', nazwa: 'Annie ♀', mb: 130, url: HF + 'Akjava/matcha-tts_ja_single-speaker_ja001ch/resolve/d2998d0c159be4882f02bce66436b9b074677247/', pliki: { 'model.onnx': 'onnx/checkpoint_epoch=7399.onnx' }, tekst: 'japonski' },
    vi_cong: { lang: 'vi', name: 'Vietnamese', nazwa: 'Tiếng Việt ♀', mb: 75, url: HF + 'Cong123779/matcha-tts-vietnamese-onnx-int8/resolve/fd4647cafc42da7fc8d3edf05c3fbbf3c455f8ea/', pliki: { 'model.onnx': 'fp32/matcha_encoder.onnx', 'decoder.onnx': 'fp32/matcha_decoder.onnx' }, tekst: 'litery', wietnamski: true, vocos: true },
    fa_zahra: { lang: 'fa', name: 'Persian', nazwa: 'Zahra ♀', mb: 74, url: HF + 'mah92/Zahra-FA_EN-22KHz-Matcha-TTS-Model/resolve/51c409a569cd375c9c0c2e481b69d448bd6929bb/', pliki: { 'model.onnx': 'matcha-fa_en-zahra-22050-3.onnx', 'tokens.txt': 'tokens_sherpa_with_fa.txt' }, tekst: 'espeak', espeak: 'fa', vocos: true },
    ur_qn: { lang: 'ur', name: 'Urdu', nazwa: 'QnVoice ♂', mb: 74, url: HF + 'CholoAsis/qnvoice-urdu-matcha-tts/resolve/9bb9af55cb2988e1faf8ff219246e22331d79fee/', pliki: { 'model.onnx': 'urdu-acoustic.onnx', 'tokens.txt': 'urdu-vocabulary.json' }, tekst: 'litery', vocos: true },
    ca_akcenty: { lang: 'ca', name: 'Catalan', nazwa: 'Matxa v2', mb: 141, url: OVOS + 'matcha-ca-multiaccent_wavenext-espeak/resolve/c644156caca77cd52a7721406bd06c7dea8ba8bb/', pliki: OVOS_PLIKI, tekst: 'espeak', espeak: 'ca', mowcy: { 0: '1 ♂', 1: '2 ♀', 2: '3 ♂', 3: '4 ♀', 4: '5 ♂', 5: '6 ♀', 6: '7 ♂', 7: '8 ♀' } },
    ak_nano: { lang: 'ak', name: 'Twi', nazwa: 'Nano Twi ♂', mb: 74, url: OVOS + 'matcha-tw-ghananlpcommunity-nano-espeak/resolve/d61277fcd46056fd9f089c72ea9835131500c184/', pliki: OVOS_PLIKI, tekst: 'espeak', espeak: 'lfn', vocos: true },
};
// Adres pliku w internecie; nazwa od „/” = inne repo na Hugging Face
export const adresPliku = (g, f) => (g.pliki[f][0] === '/' ? HF + g.pliki[f].slice(1) : g.url + g.pliki[f]);
// 'web:en_ljspeech' → 'en'; głosy spoza tabeli (także z serwera :9000) są polskie
export const jezykMatchy = (v) => (GLOSY_JEZYKOW[String(v || '').split(':')[1]] || { lang: 'pl' }).lang;
// [[id, nazwa], …] do listy głosów w popupie
export const listaJezyka = (lang) => Object.entries(GLOSY_JEZYKOW).filter(([, g]) => g.lang === lang).flatMap(([k, g]) => g.mowcy
    ? Object.entries(g.mowcy).map(([n, o], i) => ['web:' + k + (i ? ':' + n : ''), '🌐 ' + g.nazwa + ' ' + o]) : [['web:' + k, '🌐 ' + g.nazwa]]);
export const matchaUmie = (lang) => lang === 'pl' || Object.values(GLOSY_JEZYKOW).some((g) => g.lang === lang);
export const pierwszyGlos = (lang) => { const g = Object.keys(GLOSY_JEZYKOW).find((k) => GLOSY_JEZYKOW[k].lang === lang); return g && 'web:' + g; };

// --- tekst → numery symboli modelu ---
// tokens.txt („symbol numer” w wierszu), vocab.json { symbol: numer } albo config.json { phoneme_id_map }
export function czytajSymbole(t) {
    if (/^\s*\{/.test(t)) { const j = JSON.parse(t); return new Map(Object.entries(j.phoneme_id_map || j)); }
    return new Map(t.split(/\r?\n/).filter((w) => w.trim()).map((w) => { const i = w.lastIndexOf(' '); return [w.slice(0, i) || ' ', Number(w.slice(i + 1))]; }));
}
// Standardowe symbole Matchy (keithito) dla modeli bez własnego pliku
const LITERY_IPA = "ɑɐɒæɓʙβɔɕçɗɖðʤəɘɚɛɜɝɞɟʄɡɠɢʛɦɧħɥʜɨɪʝɭɬɫɮʟɱɯɰŋɳɲɴøɵɸθœɶʘɹɺɾɻʀʁɽʂʃʈʧʉʊʋⱱʌɣɤʍχʎʏʑʐʒʔʡʕʢǀǁǂǃˈˌːˑʼʴʰʱʲʷˠˤ˞↓↑→↗↘'̩'ᵻ";
export const SYMBOLE = new Map([...('_;:,.!?¡¿—…"«»“” ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz' + LITERY_IPA)].map((z, i) => [z, i]));
export const SYMBOLE_VI = new Map([..."_;:,.!?¡¿-—…'\"«»“” aáảàãạâấẩầẫậăắẳằẵặbcdđeéẻèẽẹêếểềễệfghiíỉìĩịjklmnoóỏòõọôốổỗộơớởờỡợpqrstuúủùũụưứửừữựvwxyýỷỳỹỵz0123456789ɑɐɒæɓʙβɔɕçɗɖðʤəɘɚɛɜɝɞɟʄɡɠɢʛɦɧħɥʜɨɪʝɭɬɫɮʟɱɯɰŋɳɲɴøɵɸθœɶʘɹɺɾɻʀʁɽʂʃʈʉʊʋⱱʌɣɤʍχʎʏʑʐʒʔʡʕʢǀǁǂǃˈˌːˑʼʴʰʱʲʷˠˤ˞↓↑→↗↘̩ᵻ̪͡ồ"].map((z, i) => [z, i]));   // symbols.json z github.com/congkx123789/match_TTS_VI
export const czytajSlownik = (t) => new Map(t.split(/\r?\n/).filter(Boolean).map((w) => { const [s, ...p] = w.trim().split(/\s+/); return [s, p]; }));

// Modele na literach (urdu, galicyjski, wietnamski) i chiński nie znają cyfr — liczby słownie. espeak czyta cyfry sam.
const GL = 'cero un dous tres catro cinco seis sete oito nove dez once doce trece catorce quince dezaseis dezasete dezaoito dezanove'.split(' ');
const GL10 = ' dez vinte trinta corenta cincuenta sesenta setenta oitenta noventa'.split(' '), GL100 = ' cento douscentos trescentos catrocentos cincocentos seiscentos setecentos oitocentos novecentos'.split(' ');
const UR = ('صفر ایک دو تین چار پانچ چھ سات آٹھ نو دس گیارہ بارہ تیرہ چودہ پندرہ سولہ سترہ اٹھارہ انیس بیس اکیس بائیس تئیس چوبیس پچیس چھبیس ستائیس اٹھائیس انتیس '
    + 'تیس اکتیس بتیس تینتیس چونتیس پینتیس چھتیس سینتیس اڑتیس انتالیس چالیس اکتالیس بیالیس تینتالیس چوالیس پینتالیس چھیالیس سینتالیس اڑتالیس انچاس '
    + 'پچاس اکیاون باون ترپن چون پچپن چھپن ستاون اٹھاون انسٹھ ساٹھ اکسٹھ باسٹھ تریسٹھ چونسٹھ پینسٹھ چھیاسٹھ سڑسٹھ اڑسٹھ انہتر '
    + 'ستر اکہتر بہتر تہتر چوہتر پچھتر چھہتر ستتر اٹھہتر اناسی اسی اکیاسی بیاسی تراسی چوراسی پچاسی چھیاسی ستاسی اٹھاسی نواسی '
    + 'نوے اکانوے بانوے ترانوے چورانوے پچانوے چھیانوے ستانوے اٹھانوے ننانوے').split(' ');
const ZH = [...'零一二三四五六七八九'];
const reszta = (r, f, l) => (r ? l + f(r) : '');
function gl(n) {
    if (n < 20) return GL[n];
    if (n < 100) return GL10[n / 10 | 0] + reszta(n % 10, gl, ' e ');
    if (n < 1000) return n === 100 ? 'cen' : GL100[n / 100 | 0] + reszta(n % 100, gl, ' ');
    if (n < 1e6) return (n < 2000 ? 'mil' : gl(n / 1000 | 0) + ' mil') + reszta(n % 1000, gl, ' ');
    return (n < 2e6 ? 'un millón' : gl(n / 1e6 | 0) + ' millóns') + reszta(n % 1e6, gl, ' ');
}
function ur(n) {
    if (n < 100) return UR[n];
    for (const [w, s] of [[1e7, 'کروڑ'], [1e5, 'لاکھ'], [1000, 'ہزار'], [100, 'سو']]) if (n >= w) return ur(n / w | 0) + ' ' + s + reszta(n % w, ur, ' ');
}
function zh(n) {
    if (n < 10) return ZH[n];
    if (n < 20) return '十' + reszta(n % 10, zh, '');
    for (const [w, s] of [[1e8, '亿'], [1e4, '万'], [1000, '千'], [100, '百'], [10, '十']]) if (n >= w) { const r = n % w; return zh(n / w | 0) + s + (r && r < w / 10 ? '零' : '') + (r >= 10 && r < 20 ? '一' : '') + reszta(r, zh, ''); }
}
const VI = 'không một hai ba bốn năm sáu bảy tám chín'.split(' ');
function vi(n) {
    if (n < 10) return VI[n];
    if (n < 100) { const d = n / 10 | 0, j = n % 10; return (d === 1 ? 'mười' : VI[d] + ' mươi') + (j ? ' ' + (j === 5 ? 'lăm' : j === 1 && d > 1 ? 'mốt' : VI[j]) : ''); }
    if (n < 1000) return VI[n / 100 | 0] + ' trăm' + (n % 100 ? (n % 100 < 10 ? ' linh ' : ' ') + vi(n % 100) : '');
    for (const [w, s] of [[1e9, 'tỷ'], [1e6, 'triệu'], [1000, 'nghìn']]) if (n >= w) { const r = n % w; return vi(n / w | 0) + ' ' + s + (r ? (w === 1000 && r < 100 ? ' không trăm' + (r < 10 ? ' linh' : '') : '') + ' ' + vi(r) : ''); }
}
const LICZBY = { vi: { f: vi, tys: '.', dz: ' phẩy ', proc: ' phần trăm', l: ' ' }, gl: { f: gl, tys: '.', dz: ' coma ', proc: ' por cento', l: ' ' }, ur: { f: ur, tys: ',', dz: ' اعشاریہ ', proc: ' فیصد', l: ' ' }, zh: { f: zh, tys: ',', dz: '点', proc: '', l: '' } };
export function liczbyNaSlowa(t, lang) {
    const L = LICZBY[lang];
    if (!L) return t;
    const cyframi = (s) => [...s].map((c) => L.f(Number(c))).join(L.l);
    t = t.replace(/[۰-۹]/g, (c) => c.charCodeAt(0) - 0x06f0).replace(/[٠-٩]/g, (c) => c.charCodeAt(0) - 0x0660).replace(/[０-９]/g, (c) => c.charCodeAt(0) - 0xff10);
    if (lang === 'zh') t = t.replace(/(\d+(?:\.\d+)?)\s*[%％]/g, '百分之$1').replace(/\d{4}(?=\s*年)/g, cyframi);
    const tys = new RegExp('(?<!\\d)\\d{1,3}(?:\\' + L.tys + '\\d{3})+(?!\\d)', 'g');
    return t.replace(tys, (s) => s.split(L.tys).join('')).replace(/(\d+)(?:[.,](\d+))?(\s*[%٪])?/g, (_, c, u, p) =>
        L.l + (c.length > 9 || /^0\d/.test(c) ? cyframi(c) : L.f(Number(c))) + (u ? L.dz + cyframi(u) : '') + (p ? L.proc : '') + L.l);
}

const PRZESTANKI = { '，': ',', '、': ',', '；': ',', '。': '.', '！': '!', '？': '?', '：': ':', '؟': '?', '،': ',', '؛': ',', '۔': '.', '…': '.', '—': ',', '–': ',' };
const naAscii = (t) => t.replace(/[，、；。！？：؟،؛۔…—–]/g, (c) => PRZESTANKI[c]);
// chiński: najdłuższe hasło słownika od lewej; nieznane znaki (np. litery łacińskie) model pomija
function chinski(t, slownik, symbole, angielskie) {
    const out = [];
    for (let i = 0; i < t.length;) {
        const lac = angielskie && t.slice(i).match(/^[A-Za-z][A-Za-z' ]*/);
        if (lac) { for (const z of angielskie.get(lac[0]) || '') if (symbole.has(z)) out.push(symbole.get(z)); i += lac[0].length; continue; }
        let n = Math.min(10, t.length - i);
        while (n > 1 && !slownik.has(t.slice(i, i + n))) n--;
        const s = t.slice(i, i + n);
        for (const p of slownik.get(s) || [s]) if (symbole.has(p)) out.push(symbole.get(p));
        i += n;
    }
    return out;
}
// ipa(tekst, głos espeak) → Promise<string>. Wynik: numery przeplatane pustym symbolem, jak przy uczeniu Matchy.
export async function naNumery(text, g, symbole, slownik, ipa) {
    let t = liczbyNaSlowa(String(text || ''), g.lang).replace(/\s+/g, ' ').trim(), ids;
    if (['gl', 'vi'].includes(g.lang)) t = t.toLowerCase();   // wielkie litery model gubi („Teño” → „eño”)
    if (g.tekst === 'chinski' && g.angielski) {
        t = naAscii(t).replace(/(?<![A-Za-z']) | (?![A-Za-z'])/g, '');
        const lac = [...new Set(t.match(/[A-Za-z][A-Za-z' ]*/g) || [])];
        ids = chinski(t, slownik, symbole, new Map(await Promise.all(lac.map(async (s) => [s, ' ' + await ipa(s, 'misaki') + ' ']))));
    }
    else if (g.tekst === 'chinski') ids = chinski(naAscii(t).replace(/\s+/g, ''), slownik, symbole);   // spację (np. ze sklejania zdań) model czyta jak sylabę
    else {
        if (g.tekst === 'espeak') t = (await ipa(naAscii(t), g.espeak)).replace(/\([a-z-]+\)/g, '');   // (en)…(fa): znaczniki zmiany języka z espeak
        if (g.tekst === 'japonski') t = await ipa(t, 'japonski');
        ids = [...t].map((c) => symbole.get(c)).filter((x) => x !== undefined);
    }
    if (!ids.length) return [];
    if (g.bezPrzerw) return ids;
    if (g.bosEos) ids = [symbole.get('^'), ...ids, symbole.get('$')];
    const pusty = g.pusty || 0;
    return ids.reduce((a, x) => (a.push(x, pusty), a), [pusty]);
}

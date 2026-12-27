// [AGENT-EXP] 2026-12-26: 🌍 „Język lektora” (storage lektorLang, brak = 'pl'): na niego tłumaczymy napisy, nim mówi głos, jego przekleństwa wycina
// cenzor. Plik GENEROWANY: _generuj_jezyki_lektora.mjs — nie edytuj ręcznie.
export const SUPERTONIC = 'en ko ja ar bg cs da de el es et fi fr hi hr hu id it lt lv nl pl pt ro ru sk sl sv tr uk vi'.split(' ');   // supertonic/lib/helper.js
export const JEZYKI_LEKTORA = 'ace ach ak alz am ar as av awa ay az ba bal ban bbc bci bem bg bik bm bn bo bts btx ca ce ceb chm cnh crh crs cs cv cy da de din doi dv dyu dz ee el en es et eu fa ff fi fil fj fo fon fr ga gaa gl gn gu ha he hi hil hne hr ht hu iba id ig ilo is it ja jam jv ka kac kek kk km kn ko kri ku kv ky la lb lg ln lo lt lv mad mag mai mak mam mfe mg mh min ml mn mr mt my ne new nhe nl no nso nus ny om or os otq pa pag pam pap pl pt pt-PT qu rn ro rom ru rw sah sg shn sk sl sm sn so sq sr ss su sus sv sw ta te tg th ti tiv tk tpi tr ts tt tum udm ug uk ur ve vi war wo xh yo yua yue zap zh zu'.split(' ');
const BEZ = {   // czego dany tłumacz NIE umie z listy wyżej
    bing: 'ace ach ak alz av ay bal ban bbc bci bem bik bm bts btx chm cnh crh crs din dyu ee ff fon gaa gn hil iba ilo jam kac kek kri kv lg mad mak mam mfe mh min new nhe nus om os pag pam pap qu rom sah sg shn ss sus tiv tpi ts tum udm ve war wo zap'.split(' '),
    google: 'hne mag otq'.split(' ')
};
BEZ.gtab = BEZ.google;
const KOD = { bing: {"no":"nb","zh":"zh-Hans","sr":"sr-Latn","mn":"mn-Cyrl","ku":"kmr","ny":"nya","rn":"run"}, google: {"he":"iw","zh":"zh-CN","jv":"jw","fil":"tl"}, youtube: {"he":"iw","zh":"zh-Hans"} };
KOD.gtab = KOD.google;
// główny kod języka: 'de-AT' → 'de', 'deu' → 'de', 'nb' → 'no', 'iw' → 'he', 'tl' → 'fil'
const INNE = { nb: 'no', nn: 'no', kmr: 'ku', cmn: 'zh', tl: 'fil' };
export function baza(l) {
    let b = '';
    try { b = new Intl.Locale(String(l || '').replace(/_/g, "-").replace(/^a\./, '')).language || ''; } catch (e) { /* zły kod */ }
    return b === 'und' ? '' : INNE[b] || b;   // 'und' = język nieznany; tłumacze odrzucają ten kod
}
export const tenSam = (a, b) => !!baza(a) && baza(a) === baza(b);
export const kodDla = (silnik, l) => (KOD[silnik] && KOD[silnik][l]) || l;
export const umie = (silnik, l) => !(BEZ[silnik] || []).includes(l);
// Chrome nie zna nazw rzadkich języków (oddaje sam kod) — wtedy nazwa angielska stąd
const NAZWY = {"ace":"Acehnese","ach":"Acoli","ak":"Akan","alz":"Alur","am":"Amharic","ar":"Arabic","as":"Assamese","av":"Avaric","awa":"Awadhi","ay":"Aymara","az":"Azerbaijani","ba":"Bashkir","bal":"Baluchi","ban":"Balinese","bbc":"Batak Toba","bci":"bci","bem":"Bemba","bg":"Bulgarian","bik":"Bikol","bm":"Bambara","bn":"Bangla","bo":"Tibetan","bts":"Batak Simalungun","btx":"Batak Karo","ca":"Catalan","ce":"Chechen","ceb":"Cebuano","chm":"Mari","cnh":"Hakha Chin","crh":"Crimean Tatar","crs":"Seselwa Creole French","cs":"Czech","cv":"Chuvash","cy":"Welsh","da":"Danish","de":"German","din":"Dinka","doi":"Dogri","dv":"Divehi","dyu":"Dyula","dz":"Dzongkha","ee":"Ewe","el":"Greek","en":"English","es":"Spanish","et":"Estonian","eu":"Basque","fa":"Persian","ff":"Fula","fi":"Finnish","fil":"Filipino","fj":"Fijian","fo":"Faroese","fon":"Fon","fr":"French","ga":"Irish","gaa":"Ga","gl":"Galician","gn":"Guarani","gu":"Gujarati","ha":"Hausa","he":"Hebrew","hi":"Hindi","hil":"Hiligaynon","hne":"Chhattisgarhi","hr":"Croatian","ht":"Haitian Creole","hu":"Hungarian","iba":"Iban","id":"Indonesian","ig":"Igbo","ilo":"Ilocano","is":"Icelandic","it":"Italian","ja":"Japanese","jam":"Jamaican Creole English","jv":"Javanese","ka":"Georgian","kac":"Kachin","kek":"Q’eqchi’","kk":"Kazakh","km":"Khmer","kn":"Kannada","ko":"Korean","kri":"Krio","ku":"Kurdish","kv":"Komi","ky":"Kyrgyz","la":"Latin","lb":"Luxembourgish","lg":"Ganda","ln":"Lingala","lo":"Lao","lt":"Lithuanian","lv":"Latvian","mad":"Madurese","mag":"Magahi","mai":"Maithili","mak":"Makasar","mam":"Mam","mfe":"Mauritian Creole","mg":"Malagasy","mh":"Marshallese","min":"Minangkabau","ml":"Malayalam","mn":"Mongolian","mr":"Marathi","mt":"Maltese","my":"Burmese","ne":"Nepali","new":"Newari","nhe":"Nahuatl (Huasteca)","nl":"Dutch","no":"Norwegian","nso":"Northern Sotho","nus":"Nuer","ny":"Nyanja","om":"Oromo","or":"Odia","os":"Ossetic","otq":"Querétaro Otomi","pa":"Punjabi","pag":"Pangasinan","pam":"Pampanga","pap":"Papiamento","pl":"Polish","pt":"Portuguese","pt-PT":"European Portuguese","qu":"Quechua","rn":"Rundi","ro":"Romanian","rom":"Romany","ru":"Russian","rw":"Kinyarwanda","sah":"Yakut","sg":"Sango","shn":"Shan","sk":"Slovak","sl":"Slovenian","sm":"Samoan","sn":"Shona","so":"Somali","sq":"Albanian","sr":"Serbian","ss":"Swati","su":"Sundanese","sus":"Susu","sv":"Swedish","sw":"Swahili","ta":"Tamil","te":"Telugu","tg":"Tajik","th":"Thai","ti":"Tigrinya","tiv":"Tiv","tk":"Turkmen","tpi":"Tok Pisin","tr":"Turkish","ts":"Tsonga","tt":"Tatar","tum":"Tumbuka","udm":"Udmurt","ug":"Uyghur","uk":"Ukrainian","ur":"Urdu","ve":"Venda","vi":"Vietnamese","war":"Waray","wo":"Wolof","xh":"Xhosa","yo":"Yoruba","yua":"yua","yue":"Cantonese","zap":"Zapotec","zh":"Chinese","zu":"Zulu"};
export const nazwa = (l, w) => { let n = l; try { n = new Intl.DisplayNames([w || 'pl'], { type: 'language' }).of(l); } catch (e) { /* zły kod */ } return n === l ? NAZWY[l] || l : n; };
// [kod, nazwa we własnym języku], polski i angielski pierwsze; nazwa po angielsku, gdy Chrome nie zna własnej
export function listaJezykow() {
    const l = JEZYKI_LEKTORA.map((j) => { const a = nazwa(j, 'en'), w = Intl.DisplayNames.supportedLocalesOf(j).length ? nazwa(j, j) : a; return [j, w === j ? a : w.charAt(0).toLocaleUpperCase(j) + w.slice(1)]; });
    const w = (j) => ['pl', 'en'].indexOf(j) + 1 || 3;
    return l.sort((a, b) => w(a[0]) - w(b[0]) || a[1].localeCompare(b[1]));
}
// kod z krajem dla głosów przeglądarki
export const kodGlosu = (l) => ({ pl: 'pl-PL', en: 'en-US', pt: 'pt-BR', es: 'es-ES', zh: 'zh-CN', yue: 'zh-HK' }[l] || l);
export async function jezykLektora() {
    try { return (await chrome.storage.local.get('lektorLang')).lektorLang || 'pl'; } catch (e) { return 'pl'; }
}
// Pierwsze uruchomienie: język przeglądarki, a przy angielskim interfejsie — pierwszy inny język z listy użytkownika.
// [AGENT-EXP] 2026-12-27: zdanie dla „▶ Test lektora” w języku lektora (popup, Ustawienia); bez tłumacza zostaje angielskie
export async function zdanieTestu() {
    const l = await jezykLektora(), en = 'This is a narrator test.';
    if (l === 'pl') return 'To jest test lektora.';
    if (l === 'en') return en;
    const r = await chrome.runtime.sendMessage({ action: 'EXT_TR_LIVE', text: en }).catch(() => null);
    return (r && r.ok && r.text) || en;
}
export function domyslnyJezyk(ui, lista) {
    const znajdz = (l) => (/^pt-PT/i.test(l) ? 'pt-PT' : JEZYKI_LEKTORA.find((j) => j === baza(l)));
    const u = znajdz(ui);
    if (u && u !== 'en') return u;
    return (lista || []).map(znajdz).find((l) => l && l !== 'en') || 'en';
}

// [AGENT-EXP] 2026-12-26: Kokoro-82M, Kitten TTS 2, MeloTTS i Africa TTS w przeglądarce — modele i głosy pobierane raz z internetu, przypięte do wersji.
// Licencje: Kokoro i Kitten Apache-2.0, MeloTTS MIT, Africa TTS CC-BY-NC-4.0.
// Id głosu w ustawieniach: 'web:<model>/<głos>'. Czytają to: worker.js, offscreen.js, popup.js, src/lang/ustaw.js.
const HF = 'https://huggingface.co/';
const KOKORO = HF + 'onnx-community/Kokoro-82M-v1.0-ONNX/resolve/1939ad2a8e416c0acfeecc08a694d14ef25f2231/';
const SHUSEK = HF + 'Shusek00/kokoro-kmp-models/resolve/d0ad239d74749828e04afb5760b30fe4d8c75d5f/';
const MINI = HF + 'KittenML/kitten-tts-2-mini/resolve/8e89ae2a718ee4bb893c67d67657e520e6112faf/';
const NANO = HF + 'KittenML/kitten-tts-2-nano/resolve/0843ae614780b04e4260c91b601e374c4b81250d/';
// Wersje „quantized” (92 MB, też niemiecka) liczą się w przeglądarce 2× wolniej (RTF 1,6 zamiast 0,8), a fp16 oddaje czasem same NaN — stąd uint8 i fp32.
const STYL = 522240;   // plik głosu Kokoro: 510 × 256 liczb float32

// język lektora → głos espeaka (angielski brytyjski mają tylko głosy Kokoro na „b”)
const ESPEAK = { en: 'en-us', pt: 'pt-br' };

const G_KOKORO = {
    en: 'af_heart af_bella af_nicole af_aoede af_kore af_sarah af_nova af_alloy af_sky af_jessica af_river am_michael am_fenrir am_puck am_echo am_eric am_liam am_onyx am_santa am_adam bf_emma bf_isabella bf_alice bf_lily bm_george bm_fable bm_lewis bm_daniel',
    es: 'ef_dora em_alex em_santa', fr: 'ff_siwis', hi: 'hf_alpha hf_beta hm_omega hm_psi', it: 'if_sara im_nicola', pt: 'pf_dora pm_alex pm_santa',
    ja: 'jf_alpha jf_gongitsune jf_nezumi jf_tebukuro jm_kumo', zh: 'zf_xiaobei zf_xiaoni zf_xiaoxiao zf_xiaoyi zm_yunjian zm_yunxi zm_yunxia zm_yunyang' };
const WSPOLNE = 'Eleanor♀ Martha♀ Serena♀ Iris♀ Grace♀ Edith♀ Diana♀ Otis♂ Vincent♂';   // mówią też po niemiecku, hiszpańsku, włosku, portugalsku i rosyjsku
const G_MINI = {   // język: [bajty pliku z głosami, głosy]
    en: [5747328, WSPOLNE + ' Max♂ Danny♂'], de: [6792294, 'Lena♀ Greta♀ Jonas♂ Felix♂ ' + WSPOLNE], es: [6792300, 'Lucia♀ Carmen♀ Javier♂ Diego♂ ' + WSPOLNE],
    it: [6792298, 'Giulia♀ Chiara♀ Marco♂ Luca♂ ' + WSPOLNE], pt: [6792306, 'Beatriz♀ Camila♀ Rafael♂ Thiago♂ ' + WSPOLNE], ru: [6792308, 'Anastasia♀ Natasha♀ Dmitri♂ Ivan♂ ' + WSPOLNE],
    hi: [2089954, 'Priya♀ Ananya♀ Arjun♂ Vikram♂'], da: [1567468, 'Freja♀ Mads♂ Rasmus♂'], fi: [2612426, 'Aino♀ Helmi♀ Eero♂ Juho♂ Ville♂'],
    fr: [4179894, 'Camille♀ Chloe♀ Manon♀ Louis♂ Antoine♂ Julien♂ Mathis♂ Etienne♂'], ko: [1567476, 'Seoyeon♀ Minjun♂ Jihoon♂'], nl: [2612428, 'Sanne♀ Fenna♀ Daan♂ Bram♂ Joris♂'],
    sv: [1567468, 'Astrid♀ Elsa♀ Oskar♂'], sw: [2089952, 'Zawadi♀ Neema♀ Baraka♂ Juma♂'], tr: [1044986, 'Elif♀ Zeynep♀'], ja: [2612432, 'Yuki♀ Sakura♀ Haruka♀ Aoi♀ Haruto♂'] };
const G_NANO = {
    en: [5224846, 'Eleanor♀ Martha♀ Serena♀ Iris♀ Grace♀ Edith♀ Otis♂ Vincent♂ Max♂ Danny♂'], de: [2089942, 'Anna♀ Mia♀ Lukas♂ Paul♂'], es: [2089950, 'Sofia♀ Elena♀ Pablo♂ Mateo♂'],
    it: [2089974, 'Francesca♀ Alessandro♂ Giorgio♂ Davide♂'], pt: [2089960, 'Juliana♀ Larissa♀ Gustavo♂ Caio♂'], ru: [2089956, 'Olga♀ Tatiana♀ Sergei♂ Alexei♂'],
    hi: [2089954, 'Priya♀ Ananya♀ Arjun♂ Vikram♂'], fr: [1567482, 'Juliette♀ Gabriel♂ Nicolas♂'] };

// Pozostałe silniki mają { lang, nazwa, silnik, pliki: [[url, bajty], …] }, ostatni plik to model.
export const IPADIC = 'https://w-paczce.invalid/ipadic/';   // [AGENT-EXP] 2026-12-26: pliki są w kokoro_web/ipadic/, to tylko klucz w pamięci   // japoński słownik czytań (NAIST, licencja w NOTICE.md kuromoji)
export const SLOWNIK_JA = Object.entries({ base: 3956825, cc: 1692067, check: 3111633, tid: 1605820, tid_map: 1485576, tid_pos: 5916009, unk: 10512, unk_char: 306, unk_compat: 338, unk_invoke: 1140, unk_map: 1190, unk_pos: 10540 }).map(([n, b]) => [IPADIC + n + '.dat.gz', b]);
// czytania chińskie (słowo → pinyin) z paczki chińskiej Matchy
const PINYIN = [HF + 'csukuangfj/matcha-icefall-zh-baker/resolve/abf1af1c3de4b00bedd20a3ef21467334bac55f6/lexicon.txt', 1363705];
const DODATKI = { ja: SLOWNIK_JA, zh: [PINYIN] };   // słowniki czytań: do Kokoro i Kitten
// GLOSY: id (bez „web:”) → { lang, nazwa, espeak, kitten, klucz (głos w pliku), styl: [url, bajty], model: [url, bajty] }
export const GLOSY = {};
const duza = (s) => s[0].toUpperCase() + s.slice(1);
const dodajKokoro = (kat, model, baza, styl, lang, id, opis) => { GLOSY[kat + '/' + id] = { lang, nazwa: 'Kokoro — ' + duza(id.slice(3)) + (id[1] === 'f' ? ' ♀' : ' ♂') + (opis || ''), espeak: id[0] === 'b' ? 'en-gb-x-rp' : ESPEAK[lang] || lang, styl: [baza + styl, STYL], model }; };
// [AGENT-EXP] 2026-12-26: Mateusz z repo użytkownika — wagi zapisane w fp16, przy wczytaniu wracają do fp32 (163 zamiast 326 MB, ta sama szybkość)
const MATEUSZ = HF + 'buteleczka23/glosy-lektorow/resolve/ac9d93fd4432583c358d096608ea25c986a56889/kokoro-pl-mateusz/';
export const STARY_MATEUSZ = SHUSEK + 'models/pl/kokoro-pl-fp32.onnx';   // pobrany wcześniej duży plik — offscreen kasuje go po pobraniu mniejszego
dodajKokoro('pl', [MATEUSZ + 'kokoro-pl-mateusz.onnx', 163423847], MATEUSZ, 'pm_mateusz.bin', 'pl', 'pm_mateusz');
// mała wersja (wagi int8, ta sama szybkość) — druga na liście, domyślna zostaje średnia
dodajKokoro('pl-maly', [MATEUSZ.replace('ac9d93fd4432583c358d096608ea25c986a56889', 'cbd092d2748195309e4d6a925f51fff065f5ae04') + 'kokoro-pl-mateusz-maly.onnx', 96735259], MATEUSZ, 'pm_mateusz.bin', 'pl', 'pm_mateusz', ' (mały)');
dodajKokoro('de', [SHUSEK + 'models/de/kokoro-de-fp32.onnx', 325563788], SHUSEK, 'voices/de/df_anna.bin', 'de', 'df_anna');
for (const [lang, g] of Object.entries(G_KOKORO)) for (const id of g.split(' '))
    dodajKokoro('k', [KOKORO + 'onnx/model_uint8.onnx', 177464632], KOKORO, 'voices/' + id + '.bin', lang, id, lang === 'en' ? (id[0] === 'b' ? ' (UK)' : ' (US)') : '');
for (const [kat, nazwa, baza, glosy, plik] of [['mini', 'Kitten 2 Mini', MINI, G_MINI, () => ['kitten_tts_2_mini.onnx', 82711386]], ['nano', 'Kitten 2 Nano', NANO, G_NANO, (l) => ['kitten_tts_2_nano_' + l + '.onnx', 17364795]]])
    for (const [lang, [bajty, imiona]] of Object.entries(glosy)) for (const im of imiona.split(' ')) {
        const klucz = im.slice(0, -1).toLowerCase(), [p, b] = plik(lang);
        GLOSY[kat + '/' + lang + '/' + klucz] = { lang, nazwa: nazwa + ' — ' + im.slice(0, -1) + ' ' + im.slice(-1), espeak: ESPEAK[lang] || lang, kitten: true, klucz, styl: [baza + 'voices_' + lang + '.npz', bajty], model: [baza + p, b] };
    }

// MeloTTS (MIT): osobny model na język, tekst → głoski w melo.js. Słownik wymowy tylko tam, gdzie espeak nie wystarcza.
const MELO = HF + 'MiaoMint/MeloTTS-ONNX/resolve/7a50512ba14a067701943e18b6636a6a18e7c69a/onnx_exports/';
const MELO_PLIKI = {"en_v2": [1440, 4814775, 170609357], "en_newest": [1440, 4814775, 170346705], "es": [1440, 0, 170609358], "fr": [1440, 0, 170609357], "zh": [655, 6837622, 170518732], "ja": [1440, 0, 170609358], "ko": [1440, 0, 170609357]};   // [tokens.txt, lexicon.txt, model.onnx] w bajtach
const dodajMelo = (id, lang, kat, sid, nazwa) => {
    const [t, l, m] = MELO_PLIKI[kat], u = MELO + kat + '/';
    GLOSY['melo/' + id] = { lang, nazwa: 'MeloTTS — ' + nazwa, silnik: 'melo', sid, pliki: [[u + 'tokens.txt', t], ...(l ? [[u + 'lexicon.txt', l]] : []), ...(lang === 'ja' ? SLOWNIK_JA : []), [u + 'model.onnx', m]] };
};
[['us', 'US ♀', 0], ['br', 'UK ♀', 1], ['india', 'India ♀', 2], ['au', 'Australia ♀', 3], ['default', 'English ♀', 4]].forEach(([id, n, sid]) => dodajMelo('en/' + id, 'en', 'en_v2', sid, n));
dodajMelo('en/v3', 'en', 'en_newest', 0, 'English v3 ♀');
[['es', 'Español', 0], ['fr', 'Français ♀', 0], ['zh', '中文 ♀', 1], ['ja', '日本語 ♀', 0], ['ko', '한국어 ♀', 0]].forEach(([l, n, sid]) => dodajMelo(l, l, l, sid, n));

// Africa TTS Turbo (CC-BY-NC-4.0, tylko niekomercyjnie): jeden model na wszystkie języki + mała tabela wymowy języka.
// klucz = kod ISO 639-3 z modelu, wartość = [kod „Języka lektora”, nazwa]
const AFRYKA = {"ada":["ada","Dangme"],"aha":["aha","Ahanta"],"ajg":["ajg","Aja"],"amh":["am","Amharic"],"bas":["bas","Bassa (Cameroon)"],"bci":["bci","Baoule"],"bem":["bem","Cibemba"],"bin":["bin","Edo"],"bsq":["bsq","Bassa (Liberia)"],"bum":["bum","Boulou"],"cce":["cce","Chopi"],"cjk":["cjk","Chokwe"],"daf":["daf","Yacouba"],"dga":["dga","Dagaare"],"din":["din","Dinka"],"dua":["dua","Douala"],"dyu":["dyu","Jula"],"eng":["en","English (Ghana)"],"ewe":["ee","Ewe"],"ewo":["ewo","Ewondo"],"fat":["fat","Fante"],"fon":["fon","Fon"],"gaa":["gaa","Ga"],"gur":["gur","Frafra"],"guw":["guw","Gun"],"gxx":["gxx","Guéré"],"hau":["ha","Hausa"],"her":["her","Herero"],"ibo":["ig","Igbo"],"iso":["iso","Isoko"],"kab":["kab","Kabyle"],"kam":["kam","Kamba"],"kbp":["kbp","Kabiye"],"kea":["kea","Kabuverdianu"],"kik":["ki","Kikuyu"],"kin":["rw","Kinyarwanda"],"kmb":["kmb","Kimbundu"],"kri":["kri","Krio"],"kss":["kss","Kisi"],"leh":["leh","Lenje"],"lin":["ln","Lingala"],"lom":["lom","Loma"],"lub":["lub","Kiluba"],"lue":["lue","Luvale"],"lug":["lg","Luganda"],"lun":["lun","Lunda"],"mer":["mer","Meru"],"mfe":["mfe","Mauritian Creole"],"mgh":["mgh","Makhuwa-Meetto"],"mlg":["mg","Malagasy"],"mos":["mos","Moore"],"naq":["naq","Damara"],"nba":["nba","Ngangela"],"ndo":["ndo","Ndonga"],"ngb":["ngb","Ngbandi (Northern)"],"ngl":["ngl","Lomwe"],"nnb":["nnb","Kinande"],"nse":["nse","Nsenga (Mozambique)"],"nso":["nso","Sepedi"],"nya":["ny","Cinyanja"],"nzi":["nzi","Nzema"],"pov":["pov","Bissau Guinean Creole"],"rng":["rng","Ronga"],"run":["rn","Kirundi"],"sag":["sg","Sango"],"seh":["seh","Sena"],"sfw":["sfw","Sehwi"],"shr":["shr","Mashi"],"sna":["sn","Shona"],"sop":["sop","Kisonge"],"ssw":["ss","Swati"],"swh":["sw","Swahili"],"tir":["ti","Tigrinya"],"tiv":["tiv","Tiv"],"tll":["tll","Otetela"],"tog":["tog","Chitonga (Malawi)"],"toh":["toh","Gitonga"],"toi":["toi","Chitonga"],"tsc":["tsc","Tshwa"],"tso":["ts","Changana (Mozambique)"],"tui":["tui","Toupouri"],"tum":["tum","Chitumbuka"],"twi":["ak","Twi"],"umb":["umb","Umbundu"],"urh":["urh","Urhobo"],"ven":["ve","Venda"],"vmw":["vmw","Macua"],"wol":["wo","Wolof"],"xho":["xh","Xhosa"],"xpe":["xpe","Kpelle"],"yao":["yao","Chiyao"],"yor":["yo","Yoruba"],"zul":["zu","Zulu"]};
const AFRICA_ZIP = [HF + 'AfriSpeech/africa-tts-40m/resolve/0a8fe39d316b5cd5d0205aeada0e7a7174447156/runtime/africa-tts-40m-sherpa.zip', 111443459];
const AFRICA_G2P = HF + 'AfriSpeech/africa-tts/resolve/3e644686897b5c7f5e7e29f8b49ccd1591659bb5/sherpa-onnx/g2p/';
const G2P_BAJTY = {"ada":27063,"aha":27006,"ajg":27094,"amh":32321,"bas":27084,"bci":27002,"bem":26817,"bin":26988,"bsq":26991,"bum":27047,"cce":27269,"cjk":26818,"daf":27038,"dga":27022,"din":27056,"dua":27155,"dyu":26962,"ewe":27058,"ewo":27076,"fat":27074,"fon":26964,"gaa":27150,"gur":27080,"guw":27036,"gxx":27108,"hau":27097,"her":26827,"ibo":27066,"iso":27040,"kab":27117,"kam":26992,"kbp":27257,"kea":26811,"kik":26972,"kin":26982,"kmb":26808,"kri":26998,"kss":27061,"leh":27024,"lin":27148,"lom":27066,"lub":27155,"lue":26869,"lug":26968,"lun":26924,"mer":26972,"mfe":26886,"mgh":26760,"mlg":27199,"mos":26898,"naq":27350,"nba":26926,"ndo":26920,"ngb":27030,"ngl":26836,"nnb":26802,"nse":27012,"nso":27162,"nya":26996,"nzi":26874,"pov":26801,"rng":27059,"run":26919,"sag":26877,"seh":27153,"sfw":26980,"shr":26820,"sna":27026,"sop":26938,"ssw":27055,"swh":26875,"tir":33030,"tiv":27068,"tll":26858,"tog":27017,"toh":26941,"toi":26978,"tsc":27304,"tso":27507,"tui":27187,"tum":27877,"twi":27046,"umb":26818,"urh":27184,"ven":27474,"vmw":27031,"wol":27444,"xho":27259,"xpe":26974,"yao":26943,"yor":27056,"zul":27036};
for (const [jez, [lang, nazwa]] of Object.entries(AFRYKA)) GLOSY['africa/' + jez] = { lang, nazwa: 'Africa TTS — ' + nazwa, silnik: 'africa', jez, pliki: [...(jez === 'eng' ? [] : [[AFRICA_G2P + jez + '.afg2p', G2P_BAJTY[jez]]]), AFRICA_ZIP] };

// [AGENT-EXP] 2026-12-26: własny głos z folderu: 'web:moj/<język>/<model>/<głos>', model 's' = zwykły model języka, inaczej nazwa własnego .onnx.
// Pliki leżą w tej samej pamięci co pobrane, pod adresem, którego nie ma w internecie.
export const WLASNE = 'https://wlasne-glosy.invalid/';
function mojGlos(id) {
    const m = /^moj\/([a-z]{2,3})\/([\w-]+)\/([\p{L}\p{N}_-]+)$/u.exec(id);
    if (!m) return undefined;
    const wzor = GLOSY[{ pl: 'pl/pm_mateusz', de: 'de/df_anna' }[m[1]] || 'k/af_heart'];
    return { lang: m[1], nazwa: 'Kokoro — ' + m[3].replace(/-[a-z0-9]+$/, ''), espeak: ESPEAK[m[1]] || m[1], moj: true, styl: [WLASNE + m[3] + '.bin', STYL], model: m[2] === 's' ? wzor.model : [WLASNE + m[2] + '.onnx', 0] };
}
export const glosWeb = (v) => { const id = String(v || '').replace(/^web:/, ''); return GLOSY[id] || mojGlos(id); };
export const pliki = (v) => { const g = glosWeb(v); return g ? g.pliki || [...(DODATKI[g.lang] || []), g.styl, g.model] : null; };
const mb = (g) => Math.round((g.pliki || [g.model]).reduce((s, x) => s + x[1], 0) / 1e6);
export const glosyJezyka = (lang) => Object.entries(GLOSY).filter(([, g]) => g.lang === lang).map(([id, g]) => ['web:' + id, '🌐 ' + g.nazwa + ' · ' + mb(g) + ' MB']);
export const kokoroUmie = (lang) => Object.values(GLOSY).some((g) => g.lang === lang);
// Język głosu, także dla id z serwera :9500 ('af_heart' → angielski, 'pm_mateusz' → polski)
export const jezykKokoro = (v) => (/^web:/.test(v || '') ? (glosWeb(v) || {}).lang : !v || v === 'pm_mateusz' ? 'pl' : { a: 'en', b: 'en', d: 'de', e: 'es', f: 'fr', h: 'hi', i: 'it', j: 'ja', p: 'pt', z: 'zh' }[v[0]]) || '';
// [AGENT-EXP] 2026-12-26: ten sam głos bez serwera: 'pm_mateusz' → 'web:pl/pm_mateusz'; '' = nie ma
export const kokoroBezSerwera = (v) => { const id = ['pl/', 'de/', 'k/'].map((k) => k + v).find((x) => GLOSY[x]); return id ? 'web:' + id : ''; };
// Domyślny głos języka: najlżejszy model (Nano 17 MB, 4–5× szybszy od reszty), inaczej pierwszy z listy
export const pierwszyKokoro = (lang) => { const g = glosyJezyka(lang).map(([id]) => id); return g.find((id) => id.startsWith('web:nano/')) || g[0]; };

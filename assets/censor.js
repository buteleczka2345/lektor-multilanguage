// censor.js — JEDEN cenzor przekleństw Multilektora (od 2026-12-26 tylko lista języka lektora — cfg.lang). [FIX 2026-11-02]
// Wcześniej były dwa cenzory z osobnymi listami: ten (mowa lektora) i cenzor_main.js (wyciszanie oryginalnego dźwięku
// filmu, własna lista „kurw*”). Teraz to jest jedyny silnik słów i jedna lista (wbudowane + własne słowa użytkownika
// „censorCustomWords”; „-słowo” = wyjątek z listy wbudowanej). Używają go:
//   * dokument lektora (offscreen.html, PRZED offscreen.js) — applyText: tekst kwestii przed syntezą,
//   * strony z filmem (świat MAIN, PRZED cenzor_main.js) — findMatches: gdzie w napisie jest przekleństwo → cisza w filmie.
// Obiekt globalny: __lektorCensor (Censor — stara nazwa, tylko na stronach rozszerzenia).
// Krzyżowe kolizje między językami (sv. 'hora' = es. 'godzina') usuwamy z list.
(function (global) {
    'use strict';

    var DEFAULT_MODE = 'remove'; // 'remove' | 'beep' | 'replace' | 'dashes'
    // [AGENT-EXP] 2026-11-17: tryb „dashes” — każde wykryte przekleństwo w tekście kwestii czytanej przez lektora
    // na ten sam ciąg kresek, żeby w zdaniu było widać, że coś zostało wycięte (a nie znikało bez śladu). Napisy na ekranie mają własną maskę (maskText → dashMask) — długość słowa, żeby nie skakało zawijanie.
    var DASH_MASK = '----------';

    // Lista polska (z userscriptu Wszystki14) + kuratorowane listy dla największych
    // języków katalogu „Języki świata”. Odmienione formy wpisujemy osobno —
    // dopasowanie ma granice słów (Unicode \p{L}), więc 'ass' nie łapie w 'class'.
    var LISTS = {
        pl: ['kurwa', 'kurwo', 'kurwu', 'kurwy', 'kurwę', 'kurwą', 'kurwie', 'kurwom',
            'kurwica', 'kurweńka', 'kurwiszcze', 'kurwiący', 'kurwiąca', 'kurwią',
            'kurde', 'kurcze',
            'skurwiel', 'skurwiele', 'skurwiela', 'skurwielowi', 'skurwielu',
            'skurwić', 'skurwiony', 'skurwysyn', 'skurwysyna', 'skurwysynowi', 'skurwysynie',
            'skurwysyny', 'skurwysynów', 'skurwysyński', 'skurwysyneczek', 'skurwysynstwo', 'okurwiony', 'okurwiać',
            'chuj', 'chuja', 'chuju', 'chujowi', 'chujem', 'chuje', 'chujach', 'chujami', 'przechuj',
            'chujowy', 'chujowa', 'chujowe', 'chujowo', 'chujowizna', 'chujek', 'chujnia', 'chujostwo', 'rozchujać',
            'po chuja', 'w chuj', 'do chuja', 'na chuj', 'o chuj', 'chuj wie',
            'jebać', 'jebie', 'jebał', 'jebała', 'jebali', 'jebią', 'jebie', 'jebcie', 'jebańce',
            'jebany', 'jebana', 'jebane', 'jebani', 'jebanych', 'jebaka', 'jebanie', 'jebnięcie', 'jebnięty',
            'wyjebany', 'wyjebać', 'zajebisty', 'zajebiste', 'zajebać', 'zajebany', 'zajebana', 'zajebane', 'zajebiście',
            'rozjebany', 'rozjebać', 'zjebany', 'odjebać', 'podjebać', 'wjebać', 'najebany', 'najebać',
            'przejebany', 'dojebany',
            'pierdolić', 'pierdoli', 'pierdolił', 'pierdola', 'pierdolenie', 'pierdolnięty', 'pierdolnięta',
            'pierdolnik', 'pierdoła', 'spierdolić', 'spierdalaj', 'spierdalać', 'wypierdalać', 'wypierdalaj',
            'odpierdalać', 'wpierdalać', 'popierdolić', 'rozperdolić', 'doperdolić',
            'pierdol', 'pierdole', 'pierdolony', 'pierdolona',
            'pizda', 'pizdy', 'pizdę', 'pizdą', 'pizdzie', 'pizdeczka',
            'cipa', 'cipy', 'cipę', 'cipą', 'cipie', 'cipka', 'cipki', 'cipiasty',
            'kutas', 'kutasa', 'kutasowi', 'kutasem', 'kutasy', 'kutasów', 'fiut', 'fiuty', 'fiutem',
            'gówno', 'gówna', 'gównie', 'gównem', 'gówniany', 'gówniana', 'gowno',
            'gówniarz', 'gówniarze', 'gówniarzeria', 'osrać', 'obsrany', 'obsrana', 'srać', 'nasrać', 'sraczka',
            'szmata', 'szmato', 'szmaty', 'szmatława', 'dziwka', 'dziwki', 'dziwką', 'dziwce',
            'dupa', 'dupy', 'dupę', 'dupą', 'dupie',
            // [FIX 2026-11-25] Uzupełnione formy i derywaty: test na 54 potocznych formach pokazał 24 braki
            // („dupami”, „dupek”, „zasrany”, „wysrał”, „rucham”, „gówniara”…). Celowo POJEDYNCZE formy, nie rdzenie:
            // „dup*” złapałby „duplikat”, „sr*” — „srokę” i „srogi”, „ruch*” — „ruch drogowy” i „ruchomy”.
            'dupami', 'dupach', 'dupkom', 'dupkami', 'dupkach', 'dupka', 'dupki', 'dupków', 'dupek',
            'dupcia', 'dupci', 'dupcią', 'dupnąć', 'dupnął', 'dupnęła', 'dupnięty', 'dupnięta',
            'sram', 'srasz', 'srają', 'srając', 'srający', 'srająca', 'srające', 'srał', 'srała', 'srali',
            'wysrać', 'wysrał', 'wysrała', 'wysrali', 'obsrać', 'obsrał', 'obsrała', 'obsrali',
            'zasrany', 'zasrana', 'zasrane', 'zasrani', 'osrany', 'osrana', 'osrane', 'osrani',
            'gówniara', 'gówniary', 'gówniarski', 'gówniarstwo',
            'skurwysyństwo', 'skurwysyństwa', 'skurwysyństwem', 'skurwysyństw',
            'kurwisko', 'kurwiska', 'kurwiszony', 'kurwiszon',
            'cipsko', 'cipencja', 'fiutek', 'fiutka', 'fiutki', 'kutasik', 'kutasika',
            'rucham', 'ruchasz', 'rucha', 'ruchają', 'ruchał', 'ruchała', 'ruchało', 'ruchali',
            'ruchanie', 'ruchanka', 'ruchacz', 'wyruchać', 'wyruchał', 'wyruchała', 'wyruchanie',
            'cholery', 'cholera', 'cholerny', 'cholerna', 'pieprzyć', 'pieprzony', 'kurwić', 'pierdzić']
    };

    // [AGENT-EXP] 2026-12-26: pozostałe języki — TYLKO twarde przekleństwa (bez „idiota”, „cholera”, zwierząt). Zapis: słowa po
    // spacji, „*” = dowolna końcówka, „_” = spacja w zwrocie, który dopiero razem jest przekleństwem (he „כוס_אמק”: samo „כוס” = kubek).
    var TWARDE = {
        en: "fuck* motherfuck* mothafuck* clusterfuck* unfuck* shit* bullshit* horseshit dipshit* apeshit batshit " +
            "chickenshit bitch* sonofabitch cunt* ass asses arse arses asshole* arsehole* dumbass* jackass* smartass* " +
            "badass asshat* asswipe* assclown* dick dicks dickhead* dickwad* dickface* prick pricks cocksuck* pussy pussies " +
            "wank wank* twat twats whore* slut* bastard bastards douchebag* bollocks cum cumshot* blowjob* handjob* jerkoff " +
            "jackoff nigger* faggot* piss pissed pissing goddamn goddamnit goddammit wtf stfu",
        de: "scheiß* scheiss* beschiss* geschissen verschissen* arsch ärsche arschloch* arschlöcher* arschfick* arschgeige* " +
            "arschkriech* arschgesicht* verarsch* fotz* hurensohn* hurensöhn* hure huren hurenkind* wichs* gewichst fick* " +
            "gefickt* verfick* abgefuckt* fuck* motherfuck* schwanzlutsch* miststück* pimmel* verpiss* schlampe* nutte* " +
            "missgeburt* bastard bastarde",
        es: "puta* puto putos putita* putea* putiz* putón putísim* putero* hijoput* hijueput* jueputa* mierd* joder* jode " +
            "jodes joden jodan jodas jodid* jodiendo jódete jodió cabrón cabron* encabron* coño* chinga* chingo* chingue* " +
            "chingón chíngate pendej* carajo* verga vergas vergazo* gilipoll* culo culos culer* cojones cojonud* huevón " +
            "huevon* pelotud* conchatumadre conchetumare concha_de_tu_madre malparid* maricón maricon* mamahuev* mamagüev* " +
            "chupapoll* polla pollas follar* follando follado follada follamos fóllame fóllate me_cago cagada* cagar " +
            "culiao* culiad*",
        fr: "putain* pute putes putass* merd* emmerd* démerd* salop* salaud* connard* connass* conne connes conneri* encul* " +
            "enfoir* niqu* baise baisé baisée baisés baisées baisent baiseur* foutre couill* bite bites chier chieur* " +
            "chieuse* chiasse pétass* poufiass* bâtard* batard* branler branleur* branlette* trouduc* trou_du_cul cul pédé " +
            "pédés fdp ntm",
        it: "cazz* incazz* scazz* merd* smerd* puttan* stronz* porca_troia troie figa fica fighe vaffancul* fancul* " +
            "affancul* fott* minchi* coglion* rincoglion* bastard* culo culi culatton* incula* cagare cagat* cagando sborr* " +
            "pompino pompini scopata scopate scopami scoparti scoparmi zoccola zoccole mignott* bagasci* froci* ricchion* " +
            "bocchinar* porco_dio porcodio dio_porco dio_cane porca_madonna",
        pt: "porra porras caralh* fod* foda-se puta* puteiro* merd* bucet* xoxota* xereca* cona conas cu cuzão cuzões " +
            "cuzinho arrombado arrombados piroca* cacete punhet* boquete* viado* paneleir* cabrão cabrões vadia vadias " +
            "cagar cagad* fdp pqp vsf vtnc",
        nl: "kut* lul lullen lulletje* gelul klootzak* kloot kloten klote* hoer* godver* neuk* geneukt* kankerlijer* " +
            "kankerhoer* kankerwijf* tyfuslijer* tyfushoer* teringlijer* teringhoer* klerelijer* optyf* opflikker* slet " +
            "sletten* reet bitch* fuck* shit* schijt*",
        ru: "бля бляд* блят* хуй* хуё* хуе* хуи* хуя* хую* нахуй нахуя похуй* похую нихуя дохуя охуе* охуи* охуё* хули " +
            "пизд* спизд* испизд* распизд* припизд* отпизд* запизд* опизд* напизд* допизд* еб* ёб* заеб* заёб* отъеб* " +
            "отъёб* въеб* въёб* уеб* уёб* наеб* наёб* выеб* выёб* доеб* доёб* поеб* разъеб* разъёб* съеб* съёб* подъеб* " +
            "подъёб* переёб* приеб* проеб* проёб* объеб* объёб* долбоеб* долбоёб* мудоёб* сука суки суке суку сукой сучк* " +
            "сучар* сучий сучья сучье сучонок мудак* мудил* мудозвон* гандон* гондон* говн* гавно* обговн* дерьм* хер хера " +
            "херу хером херн* херов* нахер похер нихера охерен* пидор* пидар* пидр* педик педики педика шлюх* шлюш* шалав* " +
            "курв* потаскух* срать насра* обосра* посра* засран* сран* жоп* залуп* дроч* ублюд*",
        uk: "бля бляд* блят* хуй* хує* хуї* хуя* хую* нахуй нахуя похуй* дохуя ніхуя охує* охуї* пизд* пізд* спизд* спізд* " +
            "розпизд* йоб* їб* єб* еб* заїб* заєб* наїб* наєб* виїб* виєб* доїб* поїб* проїб* уйоб* уїб* довбойоб* довбойоб " +
            "сука суки суку суко сукою суці сучк* сучар* мудак* мудил* гівн* говн* лайно лайна лайну лайном срати сран* " +
            "насра* обісра* засран* срак* жоп* дупа дупу дупі дупи дупою курв* шлюх* шльондр* хвойд* підар* підор* пидор* " +
            "пидар* гандон* гондон* залуп* дроч* вибляд* хер нахер похер",
        tr: "orospu* oruspu* piç piçi piçler* piçlik sik siki* sike* sikt* siktir* siker* amına* amını amk amq amcık* " +
            "amcik* yarrak* yarak* yarrağ* yarağ* yarram* göt götü götün götüm götüne götünü götümü götüme götünden götlek* " +
            "götveren* kahpe* pezeven* gavat* ibne* kaltak* dalyarak* taşşak* taşak* bok boktan boku bokun sıçtı sıçtım " +
            "sıçayım sıçmak sıçarım puşt* yavşak*",
        cs_sk: "kurv* zkurv* skurv* vykurv* kurevsk* pič* píč* vypič* vypíč* zapič* kokot* čurák* čurác* čůrák* čůrác* zmrd* " +
            "mrd* jeb* zjeb* vyjeb* zajeb* pojeb* dojeb* najeb* odjeb* ojeb* rozjeb* prijeb* přijeb* ujeb* šukat šukal* " +
            "šukej šukám hovno hovna hovnem hovně hovná hovien srát srat srať sere seru nasrat* nasrať nasran* posrat* " +
            "posrať posran* vysrat* vysrať zasran* usran* sračk* sráč* prdel* buzerant* buzn* děvk* kunda kundo chuj*",
        sv: "jävl* jävel* djävl* djävel* fitta fittan fittor fittjävel* kuk kuken kukar kukjävel* kuksug* kukhuv* knull* " +
            "röv röven rövhål* skit skitstövel* arslet arsle arslen hora horan horor horunge* horungar horjävel* slampa " +
            "slampor luder runka* fuck* förjävlig*",
        ro: "fut* pizd* pula pulă pulii pule pulele pulan* muie muist* coaie* curv* căcat* căcăc* cacat găoaz* găozar* " +
            "labagiu* bulangiu* poponar* târf* sloboz sloboz* cur curul mă-tii",
        hu: "kurv* basz* bassz* baszd* bazmeg* bazdmeg* kibasz* kibassz* megbasz* megbassz* elbasz* elbassz* szétbasz* " +
            "lebasz* felbasz* átbasz* fasz* lófasz* pina pinák pinát picsa* picsá* geci* szar szart szarok szaros* szarság* " +
            "szarház* szarni beszar* leszar* megszar* összeszar* segg* leszop* szopd szopjál pöcs* köcsög* ribanc* buzi* " +
            "punci*",
        id: "kontol* memek* pepek ngentot* ngentod* mengentot* dientot* entot* ngewe* jembut* pukimak* puki kimak jancuk* " +
            "jancok* bangsat* bajingan* keparat* lonte* pantek* sundal* perek anjing_lu anjing_lo anjing_loe anjing_kau " +
            "dasar_anjing taik",
        ms: "pukimak* pukima puki kimak* lancau* cibai* butoh kongkek* pepek burit kote kontol* jalang sundal* bangsat " +
            "haramjadah haram_jadah anak_haram",
        ja: "くそっ くそったれ くそ野郎 くそやろう くそ! くそ！ くそ。 クソ 糞野郎 糞ったれ ちくしょう チクショウ 畜生 死ね くたばれ ちんこ チンコ ちんぽ チンポ まんこ マンコ ヤリマン ファック ビッチ キチガイ " +
            "売女 アバズレ クズ野郎",
        ko: "씨발 시발 씨팔 씨바 쓰발 씨부랄 좆 존나 개새끼 새끼 개자식 병신 지랄 썅 쌍년 쌍놈 미친놈 미친년 니미럴 니기미 엿먹 엿_먹어 뒈져 씹새 씹할 씹년 씹창 빠구리 느금마",
        zh: "他妈的 你妈的 他媽的 你媽的 你他妈 真他妈 太他妈 还他妈 就他妈 都他妈 又他妈 别他妈 你他媽 真他媽 去你妈 去你媽 妈的， 妈的！ 媽的， 媽的！ 操你 操他 操她 操蛋 肏 干你娘 幹你娘 干你妈 日你妈 " +
            "草泥马 傻逼 傻屄 傻B 煞笔 二逼 装逼 牛逼 苦逼 妈逼 媽逼 婊子 贱货 賤貨 王八蛋 王八羔子 狗娘养 狗娘養 狗日的 鸡巴 雞巴 屌 鸡掰 雞掰 骚货 騷貨 骚逼 杂种 雜種 仆街",
        yue: "屌 閪 撚樣 撚狗 含撚 柒頭 仆街 冚家鏟 冚家剷 冚家富貴 臭閪 𨳒你 𨳊樣 他媽的 他妈的 你媽的 操你 婊子 王八蛋 雞巴 賤貨 狗娘養",
        vi: "địt* đụ đéo lồn cặc buồi đĩ đm đmm đcm vcl cứt điếm chó_đẻ con_mẹ_nó đù_má đù_mẹ đít",
        th: "ควย เหี้ย สัด ไอ้สัตว์ อีสัตว์ เย็ด แม่ง หี แตด อีกะหรี่ ดอกทอง อีดอก ส้นตีน พ่อมึงตาย แม่มึง เงี่ยน",
        ar: "قحبة قحبه قحاب شرموط* شراميط عرص معرص* خولات يا_خول خرا خراء زبي زبك منيك منيوك* متناك* ينيك تنيك انيكك أنيكك " +
            "نيكك كسمك كسامك كسختك كس_أمك كس_امك كس_اختك كس_أختك كسك طيز طيزك طيزي عاهرة عاهره داعرة مومس ابن_الكلب ابن_كلب " +
            "ولاد_الكلب أولاد_الكلب ابن_الزنا ابن_الحرام القحبة القحبه القحاب الشرموط* الشراميط العرص المعرص* الخولات الخرا " +
            "الخراء الزبي الزبك المنيك المنيوك* المتناك* الينيك التنيك الانيكك الأنيكك النيكك الكسمك الكسامك الكسختك الكسك " +
            "الطيز الطيزك الطيزي العاهرة العاهره الداعرة المومس",
        hi: "चूतिय* चुतिय* चूत चूतड़* मादरचो* मदरचो* मादर_चोद बहनचो* भेनचो* भैनचो* बहन_चोद भोसड़* भोसडी* रंडी* रण्डी* गांड* " +
            "गाँड* लौड़* लौडा* लंड लण्ड चोद* चुद* हरामज़ाद* हरामजाद* झांट* झाँट* झाट* छिनाल*",
        af: "fok fok* gefok* opgefok* verfok* fokken* kont poes* piel piele pielkop* hoer* naaier* kak kakhuis bekak* slet " +
            "slette teef poephol* jou_moer se_moer",
        bg: "кур курът курове курв* еба* ебе* еби* ебл* ебн* заеб* наеб* отеб* изеб* разеб* прееб* уеб* поеб* путк* пичк* " +
            "гъз гъза гъзове гъзар* шибан* лайно лайна лайнар* педерас* копеле* пишк* хуй* насра* посра* осра* майната",
        bn: "চোদ* চুদ* মাদারচো* মাদারচু* বোনচো* বাইনচো* বানচো* খানকি* মাগি মাগী* ভোদা* গুদ ল্যাওড়া পোদ পোঁদ রেন্ডি* " +
            "হারামজাদ* শুয়োরের_বাচ্চা কুত্তার_বাচ্চা",
        ca: "puta putes putada* putot* merd* cony collons cabró cabrona cabrons fotre fotut* fotud* fotis fotin carall* " +
            "gilipoll* pixa polla follar maricó maricon* cul culs cagar cagada* me_cago malparit* malparid* bagass* " +
            "fill_de_puta",
        cy: "cont contiau cachu ffwc* coc cociau hwren twll_din bastad bastard* shit fuck*",
        da: "lort lortet lorte* røv røven røvhul* røvhuller* røvpul* narrøv* fisse* pik pikken pikke* pikhoved* kusse* " +
            "kneppe* knepper* luder luderen ludere kælling* skiderik* møgso møgkælling* møgluder* kraftedeme fandeme fuck* " +
            "motherfuck*",
        el: "μαλάκας μαλάκα μαλάκες μαλάκω μαλακία μαλακίες μαλακισμέν* πουτάν* πουταν* σκατά σκατό σκατο* σκατό* σκατένι* " +
            "γαμώ γαμώτο γαμάω γαμάς γαμάει γαμήσ* γαμησ* γάμησ* γαμημέν* γαμιέ* γαμιό* πούτσ* πουτσ* αρχίδ* αρχιδ* μουνί " +
            "μουνιά μουνό* μουνο* κώλος κώλο κώλου κωλόπαιδ* κωλοτρυπ* καριόλ* πούστ* πουστ* ψωλ* καύλ* καυλ* χέσε χέσου " +
            "χέστηκα",
        et: "türa* munn munni munne vitt vittu vitu* putsi* perse* persse pask paska sitt sitta sita sitane sitapea* lits " +
            "litsi litsid hoor hoora* nuss* lirva*",
        fa: "کسکش* کس‌کش* کس_کش کسخل* کس‌خل* کسشعر* کس‌شعر* کسشر* کص* کس_ننت کس_ننه کیر کیرم کیری کیرت جنده* جندگی قحبه " +
            "گایید* کون کونی کونده کونکش مادرجنده* مادر‌جنده* مادرقحبه* حرومزاده* حروم‌زاده* حرامزاده* حرام‌زاده* دیوث* " +
            "خارکسه خارکسده* گوه خایه خایمال* لاشی ریدم ریدی",
        fi: "vittu* vitu* perkele* saatana* kusipää* paska* kyrpä* kyrpi* kyrvän kulli kullin mulkku* mulku* huora* huori* " +
            "pillu* nussi* nussu* runkkar* runkku* runkat* runkka* perse perseen perseet perseeseen persreikä* persläpi* " +
            "narttu* lutka* hinttari*",
        ga: "cac focáil* foc striapach* bitseach* bitseacha magairl* bod pit",
        gu: "ચોદ* ભોસડ* લોડો લોડા લોડું લોડાં ગાંડ ચૂતિય* ચુતિય* ચૂત ચુત બહેનચોદ* બેનચોદ* માદરચોદ* ભેનચોદ* રંડી* રાંડ રાંડો " +
            "ભડવ* ઝાંટ* હરામજાદ*",
        hr: "jeb* zajeb* sjeb* najeb* ujeb* izjeb* pojeb* odjeb* razjeb* prejeb* dojeb* podjeb* projeb* kurac kurca kurcu " +
            "kurcem kurcev* kurči* nakurč* kurčin* kurv* pičk* picka picke picku picko picki pizd* popizd* raspizd* govno " +
            "govna govnu govnom govnar* sranj* sereš serem posra* zasra* nasra* usra* drolj* kučka kučko kučke kučku " +
            "kučkin* šupak šupci šupčin* šupčić* peder* guzic* dupe dupeta",
        is: "fokk* andskot* djöfuls* helvítis drullusokk* hóra hórur hóru hóruson* hórusonur píka píkur píku kunta kuntur " +
            "kuntu tussa tussur rassgat* skítseiði* mella mellur tíkarson* tíkarsyn*",
        ka: "ყლე* ყლის მუტელ* მუტლ* ბოზ* ნაბოზარ* ტრაკ* შარმუტა* პიდარასტ* პიდარ* მოტყნ* ტყნ* მოვტყან* მოგტყან* მოგიტყან* " +
            "დედამოტყნულ* ჩათლახ*",
        kk: "қотақ* қотағ* сік сікт* сіктір* сігей* сігем сігу сігіл* көт көті көтін көтіңді көтіңе боқ боқтың жәлеп* " +
            "жалап* анаңды_сігейін сука суки блять бля нахуй пиздец пизд* хуй*",
        lb: "scheiss* scheiß* schäiss* arsch aarsch aasch ärsch arschlach* aarschlach* aaschlach* arschloch* fick* gefickt " +
            "verfickt* fotz* hur huer huren hueren hurekand* huerekand* pimmel wichser* nutt nutten",
        lt: "kurv* byb* pizd* pyzd* pisti pisa pisasi pist išpist* suknist* nupist* užpist* papist* šūd* šudas šudo šudai " +
            "šikn* šikti šik apšik* prišik* subin* kekš* blet bliat bliamba nachui nachuj chuj* pimpal* pyderas* pederast*",
        lv: "pizd* pist pisties pisa pisā izpist* nopist* sapist* piepist* piedirst* pārdirst* dirst dirsa dirsas dirsā " +
            "dirsu dirsej* sūds sūdi sūda sūdu sūdīg* sūdabrāl* mauka maukas mauku mauko kuce kuces kuci pimpis pimpi " +
            "pimpja peža pežu pežas bļaģ* bļe nahuj nahuja pohuj huj* huiņ*",
        mt: "ħara qaħba qaħbiet qahba qahbiet żobb* għoxx* f'għoxx f'oxx oxx foxx liba nejka nejk innik* tniek* pixxa sorm " +
            "sormi sormok ostja",
        ne: "मुजी* मुजि* माचिक्ने* माचिकने* मादरचोद* चिक्ने* चिक्नु* रन्डी* रण्डी* रान्डी* राँडी* राँडो भोसडी* भोस्डी* पुती " +
            "लाडो गाँड गान्ड गाँडु",
        no: "jævl* jævel* djevl* faen faens faan fitte* fitta fittene pikk pikken pikker pikkhode* kuk kuken kuker kukk " +
            "kukkhue* kukhode* rasshøl* rasshull* rævhøl* rævhull* rumpehull* ræv ræva dritt dritten drittsekk* dritthøl* " +
            "hore horer hora horunge* horkunge knull* pule puler pulte morraknull* ludder* fuck* motherfuck*",
        sl: "jeb* zajeb* sjeb* najeb* ujeb* izjeb* pojeb* odjeb* razjeb* prejeb* podjeb* kurac kurca kurcu kurec kurcem " +
            "kurc kurč* kurb* kurv* pizd* spizd* popizd* raspizd* pičk* picka picke picku fuk fukat* fukaj* fukal* pofuk* " +
            "sranj* serje* posra* usra* zasra* nasra* drek dreka govno govna rit riti peder* kuzla",
        sw: "kuma kumamako* kumanina* kumamae* kuma_mako mboo msenge wasenge mkundu mikundu kutomba* tomba tombana " +
            "kutombana* ametomba* nitakutomba* mtombe malaya mavi firana mfiraji",
        tn: "masepa nnyo sebono sefebe difebe marete seotswa diotswa",
        nso: "masepa nnyo sebono sefebe difebe marete",
        he: "אחושרמוטה קיבינימט זין_שלי זונה הזונה זונות הזונות שרמוט* השרמוט* כוס_אמק כוסאמק כוס_אמא כוסאומו כוס_אוחתק תזדיין תזדייני תזדיינו להזדיין " +
            "מזדיין מזדיינת מזדיינים לזיין זיין זיינתי איזה_זין על_הזין הזין_שלי לזין זיון זיונים חרא החרא מניאק* המניאק* " +
            "מאניאק* קוקסינל* תמצוץ מוצץ_זין בן_זונה",
        fil: "taena* namputa* putang* putangina* putanginamo* puta tangina* tang_ina* kingina* kinangina* kantot* kantut* kinantot* iyot* " +
            "puke puki pukinangina* pekpek* tite titi burat* bayag* betlog tarantado* gago gagong pakshet* pakyu* punyeta* " +
            "jakol* tsupa* chupa tamod kupal* hindot* pokpok*",
        ceb: "kayat kayata yawa* puta* putang* iyot* otin* oten pakyu* giatay* burikat* pisting_yawa pokpok* bilat",
        hil: "yudiputa* yodiputa* puta putang* iyot* yawa* pakyu* bilat",
        war: "puta putang* iyot* yawa* pakyu* bilat",
        bik: "puta putang* buray_ni* iyot* kantot* pakyu*",
        ilo: "ukinna* ukina uki_ni ukinnam* ukinam* ukininam* okinnam* okininam* iyot* agiyot puta putang* pakyu*",
        pam: "puta putang* taksyapo taksiapo pekpek* pakyu*",
        pag: "puta putang* tangina* pakyu*",
        ur: "چوتیا چوتیے چوتیہ چوتیوں مادرچود* مادر_چود ماں_چود بہنچود* بہن_چود بھینچود* بھین_چود بھڑوا بھڑوے بھڑوی رنڈی " +
            "رنڈیاں رنڈیوں گانڈ گانڈو لوڑا لوڑے لنڈ چوت پھدی پھدو بھوسڑی* بھوسڑا حرامزاد* حرام_زادہ حرام_زادے کنجری کنجر " +
            "گشتی چدائی چدنا چدوا* چودو چودنا",
        ta: "புண்டை* புண்ட புண்டா* புண்டே* கூதி* தேவடியா* தேவிடியா* ஓத்தா ஓத்த ஙோத்தா ங்கொத்தா ங்கோத்தா ஙொம்மா* ங்கொம்மா* " +
            "தாயோளி* தாயோலி* பூலு பூல் சூத்து* ஊம்பு* ஊம்பி* ஊம்பட* ஓக்க ஓழ்",
        te: "దెంగ* దెంగు* దెంగి* దెంగే* పూకు* ఎర్రిపూకు* మొడ్డ* లంజ* గుద్ద గుద్దలో సుల్లి*",
        mr: "झव* झवा* झवाड* आईझव* आयझव* आईघाल* आयघाल* भोसड* रांड रांडे* रांडच्या* रंडी* गांड* लवड* लंड पुच्ची* पुची चुत* " +
            "चूत* मादरचो* बहनचो* भेंचो* भडव* छिनाल* झाट* झांट* फोदरी*",
        pa: "ਭੈਣਚੋਦ* ਭੈਣ_ਚੋਦ ਪੈਣਚੋਦ* ਮਾਂਚੋਦ* ਮਾਂ_ਚੋਦ ਮਾਦਰਚੋਦ* ਚੋਦ* ਚੂਤੀਆ ਚੂਤੀਏ ਚੂਤ ਫੁੱਦੀ* ਫੁੱਦੂ ਲੰਨ ਲੌੜਾ ਲੌੜੇ ਗਾਂਡ ਗਾਂਡੂ " +
            "ਰੰਡੀ* ਕੰਜਰ* ਗਸ਼ਤੀ ਬੁੰਡ ਭੋਸੜੀ* ਭੋਸੜਾ ਭੜਵਾ ਭੜਵੇ ਹਰਾਮਜ਼ਾਦ* ਹਰਾਮਜਾਦ*",
        ml: "മൈര* മൈര് മൈരേ പൂറ് പൂറി* പൂറന്* പൂറന* കുണ്ണ* തായോളി* പുലയാടി* പുലയാടിച്ചി* ഊമ്പ* കൂത്തിച്ചി* കഴപ്പ്",
        kn: "ರಂಡೆ* ಶಾಟ ಸೂಳೆ* ಸೂಳೇ* ಬೋಳಿಮಗ* ಬೋಳಿ_ಮಗ* ತುಲ್ಲು* ತುಣ್ಣೆ* ಹಾದರಗಿತ್ತಿ* ಲವಡ* ಲೌಡಾ ಲೌಡೆ",
        as: "চুদ* চোদ* মাকচু* মাকচো* কেলা কেলাহো হাৰামজাদ* ৰেণ্ডি* ৰাণ্ডী*",
        or: "ମାଘିଆ* ମାଗିଆ* ଗାଣ୍ଡି ଗାଣ୍ଡୁ ରେଣ୍ଡି* ରାଣ୍ଡି* ବାଣ୍ଡ ଚୋଦ* ଗେହିଁ*",
        sq: "pidh pidhi pidhin pidhit pidhar* kar kari karit karuc* qifsh* qifsha qiftë qihu qihet qij qija qirë piçk* " +
            "bythë* bytha bythqir* bythqim* kurv* lavir* mut muti mutin mutit dhjes dhjefsh* dhjeva rrotkar* rrotë_kari " +
            "bushtër* pederast*",
        az: "sıçmaq sıçdım pox poxlu daşşaq* sik siki sikim sikər* sikir* sikdir* siktir* sikiş* sikil* sikey* sikəcə* götü götün götünə göt götveren* " +
            "götverən* amcıq* amcığ* qəhbə* qəhpə* gicdıllaq* dıllaq* oğraş* peysər* dalbayob* poxunu blət blyat",
        tk: "sik siki sikeýin sikmek siktir* sikdir* amjyk* göt götüňi jelep* haramzada*",
        ky: "сик сигей* сиктир* котак* котогу* көт көтү көтүн көтүңдү жалап* жалаб* энеңди_урайын энеңди_сигейин сука суки " +
            "блять бля нахуй пизд* хуй*",
        tt: "сик сиктер* сигим кутак* котак* күт җәләп* анаңны_сигим сука блять нахуй пизд*",
        ba: "күт һик һиктер* һигәйем ҡутаҡ* йәләп* сука блять нахуй пизд*",
        crh: "siktir* sikeyim köt orospu* qahpe* amcıq* yarraq*",
        ug: "سىكتىر* سىكەي* جالاپ* قوتاق* كۆتى",
        mn: "пизда* пизд* хуй* ёбан* янхан* гичий* новш* баас",
        mk: "кур курот курац* курчин* курв* еб* заеб* изеб* наеб* најеб* поеб* уеб* разеб* одеб* пичк* пизд* гомн* срањ* " +
            "посера* насра* лајно лајна дроља педер* копиле копилиња",
        tg: "кер керам керат кус кусам ҷалаб* кусҷалаб* модаргоӣ модарғар ҳаромзода* харомзода* гуҳхӯр* гоидам сука блять",
        ku: "quz quza quzê qûz qûza qûzê kîr kîrê qûn qûna qûnek* qehpe qehpik* qehbe* qahpe* gû gûxwar* heramzade* bigêm " +
            "digêm",
        gl: "puta* putada* filloput* carallo* caralla* carall* cona conas foder* fod* xoder xodid* merd* cabrón cabron* " +
            "collóns collón pixa pirola cu cus cagar cagada* cago maricón maricon*",
        eu: "puta puta* putakume* putaseme* zakil* alua aluak alu izorra* izorratu* kabroi* larrutan* txorta* txortan* " +
            "urdanga* ipurtzulo* sasikume* mierda joder kaka",
        la: "futu* mentul* cunnus cunni cunnum cunno cunniling* culus culi culum culo merda merdae merdam merdas cinaed* " +
            "pedicabo pedicare pedicat* irrum* verpa cacare cacat* cacavi scortum scorta landica",
        fo: "fitta fittu fittan kukur reyv reyvarhol* reyvin hóra hórur skítur pikk fokk* fuck*",
        am: "ሸርሙጣ* የሸርሙጣ* ሸርሙጦ* እምስ* ቂጥ ቂጥህን ቁላ ቁላህ ቁላዬ",
        ti: "ሸርሙጣ* ሸራሙጣ* ሸርሙጥ* ቁላ",
        om: "sharmuuxa* sharmuxa* sharmuuxxa* sagaagaltuu",
        so: "was wasay ku_was siil siilka siilkaaga gus guska gusk* futo futada futadaada futadaadu dhillo* dhilo* " +
            "sharmuut* qaniis* wasmo",
        ha: "duri bura bura_uba* burauba* burar* gindin_uwa* cin_duri durin_uwa* ci_uwarka kutumar* karuwa karuwai karuwanci " +
            "shege shegiya shegu ɗan_iska dan_iska",
        yo: "òbò okó aṣẹ́wó aṣẹwó àṣẹ́wó àṣẹwó aṣẹwo asewo ashewo ọmọ_àlè omo_ale olóṣó",
        ig: "ọtụ ịra_ọtụ ịra_otu akwuna* akwụna*",
        zu: "msunu* umsunu* mnqundu* umnqundu* ingquza ukubhebha* bhebha isifebe* izifebe* sfebe unondindwa* onondindwa " +
            "mthondo umthondo amasende masende unyoko nyoko",
        xh: "msunu* umsunu* mnqundu* umnqundu* bhebha ukubhebha* isifebe* ihule amahule hule umthondo unyoko nyoko",
        ss: "msunu* umsunu* ingwadla tingwadla ingquza",
        sn: "beche mhata mboro machende svira kusvira* kusvirana svirwa* hure mahure duzvi matuzvi mheche",
        ny: "nyini* mbolo hule mahule machende manyi",
        bem: "chikala ichikala icikala chilende icilende bachilende bacilende mbolo imbolo amatole",
        ln: "libolo libola ndumba bandumba kosiba kosibana lisoko masoko",
        lg: "emmana kumanyoko* kumannyoko* kuma_nnyoko embolo mbolo okutomba* kutomba* malaaya omumalaaya bamalaaya malaya",
        rw: "igituba gituba imboro mboro indaya amabya guswera* gusweran* swera nyoko amabyi",
        rn: "igituba gituba imboro indaya guswera* umumaraya abamaraya amabyi nyoko",
        ak: "turumu twɛ ɛtwɛ kɔte trumu tuutuu* ashawo",
        ee: "kɔlo gbolo gbolowɔla* dada_kolo",
        gaa: "sɔɔmi ashawo",
        kri: "fɔk* bɔmbo pima prik shit bich*",
        jam: "punani bumboclaat* bomboclaat* bumbaclaat* bombaclaat* bumboklaat* bomboklaat* rassclaat* raasclaat* raasklaat* " +
            "bloodclaat* blodklaat* bludklaat* pussyclaat* pusiklaat* bumbo raas pussy* pusi fuck* fok* shit* bitch*",
        wo: "katt katte katté caga caaga doomu_haraam domu_haraam domaram",
        bm: "ɲamɔgɔden* nyamɔgɔden* ɲamɔkɔden* sunguruba* sungurunba* ba_byɛ",
        dyu: "ɲamɔgɔden* nyamɔgɔden* sunguruba* ba_byɛ",
        mg: "latakao lataka kindrindreniny taindreniny tay",
        jv: "jancuk* jancok* dancok* kontol* tempik* gawuk itil turuk ngentot* bajingan* jembut* bangsat* lonthe* asu_kowe " +
            "dasar_asu silit",
        su: "heunceut* kanjut* kontol* ngewe* éwé ewean* bangsat* lonte* anjing_sia",
        min: "pantek* pukimak* kontol* kanciang* cirik lancirik",
        ban: "naskleng* naskeleng* nasbedag* teli bangsat* kontol*",
        mad: "jancok* jancuk* kontol* pantek*",
        mak: "telaso* tailaso* sundala* suntili*",
        bbc: "bujang_inam* bujanginam* kontol*",
        ace: "pukimak* pap_ma*",
        iba: "puki* pukimak* butuh",
        km: "ចុយ ចុយម្រាយ អាចុយ ក្ដួយ កណ្ដួយ កណ្តួយ សំផឹង",
        lo: "ສີ້ ເຢັດ ໂຄຍ ຄວຍ ຫີ ແຕດ ເຫ້ຍ ແມ່ມຶງ",
        my: "လိုးမ မေလိုး ငါလိုး ငါလိုးမ လီးပဲ လီးလို လီးဖြစ် စောက်ဖုတ် စောက်ပတ် စောက်ရူး စောက်ကောင် ဖာသည် ခွေးမသား",
        tpi: "koap* kuap* puspus* pamuk* kan kok fak*",
        fj: "caiti* caita* veicai* magai* maga sona sonalevu boci uti",
        sm: "kefe* ufa ai_kae ai_tae kae pokokoe",
        ht: "koulangèt* kolangèt* koulanget* langèt_manman* gèt_manman* bouda zozo bouzen* konyen kokòt kòkòt salòp mèd",
        mfe: "falourmama* likimama* liki_to_mama likitomama* liki_mama liki gogot* piten* pitin fouka fouké batar",
        crs: "gogot* liki falour* piten* fouk kouyon",
        pap: "puta* yu_di_puta coño koño mierda mèrdu chingá chinga* chocho kabron* kohones godfèr*",
        gn: "añamemb* aña_memby* japiro japiró ejapiro nderakore nderakóre nderakó añarako* añarakópe* tako tapypi tembo " +
            "tevi puta",
        qu: "raka rakha ullu yuqu* karaju carajo puta mierda miyirda isma",
        ay: "allu chinqi jama karaju puta mierda",
        nhe: "tepolli tepoli tepilli tepili cuilon* kuilon* puta chinga* pendej* cabrón cabron*",
        yua: "peel pelaná pelana toop puta",
        rom: "kar kari mindž* mindź* mindj* minž* bul bulja bule lubni lubnya luvni lubnia khul kurva* kurel kurav",
        sr: "jeb* zajeb* sjeb* najeb* ujeb* izjeb* pojeb* odjeb* razjeb* prejeb* dojeb* podjeb* projeb* kurac kurca kurcu " +
            "kurcem kurcev* kurči* nakurč* kurčin* kurv* pičk* picka picke picku picko picki pizd* popizd* raspizd* govno " +
            "govna govnu govnom govnar* sranj* sereš serem posra* zasra* nasra* usra* drolj* kučka kučko kučke kučku " +
            "kučkin* šupak šupci šupčin* šupčić* peder* guzic* dupe dupeta јеб* зајеб* сјеб* најеб* ујеб* изјеб* појеб* " +
            "одјеб* разјеб* прејеб* дојеб* подјеб* пројеб* курац курца курцу курцем курцев* курчи* накурч* курчин* курв* " +
            "пичк* пицка пицке пицку пицко пицки пизд* попизд* распизд* говно говна говну говном говнар* срањ* сереш серем " +
            "посра* засра* насра* усра* дрољ* кучка кучко кучке кучку кучкин* шупак шупци шупчин* шупчић* педер* гузиц* " +
            "дупе дупета"
    };
    function lista(t) { return t.split(' ').map(function (w) { return w.replace(/_/g, ' '); }); }
    Object.keys(TWARDE).forEach(function (l) { LISTS[l] = lista(TWARDE[l]); });

    // [AGENT-EXP] 2026-10-19: WZORCE Z GWIAZDKĄ (dowolna końcówka) — polska lista wyżej to pojedyncze formy,
    // więc odmiany spoza niej („pierdolisz”, „spierdolił”, „zajebał”, „wkurwiony”, „przejebane”) lektor czytał
    // na głos. Te same rdzenie co w 🤐 Cenzorze filmu (assets/cenzor_main.js). Gwiazdka działa też we własnych
    // słowach z popupu (np. „cholern*”). Celowo BEZ „cip*” (łapałoby angielskie „cipher”) — formy cipa/cipka
    // są na liście wyżej.
    var STEMS = ['kurw*', 'kurew*', 'nakurw*', 'wkurw*', 'zakurw*', 'rozkurw*', 'pokurw*', 'skurwysyn*', 'skurwi*',
        'chuj*', 'huj*', 'pizd*', 'spizdz*', 'wypizdz*', 'przypizdz*', 'zapizdz*', 'popizdz*', 'podpizdz*',
        'dziwk*', 'jeb*', 'wjeb*', 'podjeb*', 'przyjeb*', 'ujeb*', 'zjeb*',
        'pierdol*', 'pierdal*', 'spierdol*', 'spierdal*', 'wypierdol*', 'wypierdal*',
        'odpierdol*', 'odpierdal*', 'napierdal*', 'napierdol*', 'napierdziel*', 'rozpierdal*', 'zapierdal*', 'rozpierdol*', 'zapierdol*',
        'przepierdal*', 'opierdal*', 'wpierdal*', 'dopierdol*', 'dopierdal*',
        'przypierdol*', 'przypierdal*', 'podpierdol*', 'podpierdal*', 'popierdol*', 'popierdal*',
        'zajeb*', 'dojeb*', 'pojeb*', 'najeb*', 'wyjeb*', 'odjeb*', 'rozjeb*', 'przejeb*'];   // [FIX 2026-11-02] + reszta dawnej listy cenzora dźwięku
    // [AGENT-EXP] 2026-12-26: każdy język ma osobnego cenzora — działa tylko lista języka lektora (cfg.lang)
    var STEMS_JEZYKA = { pl: STEMS };
    // [AGENT-EXP] 2026-12-26: niewinne słowa podobne do przekleństw, osobno dla każdego języka (gwiazdka działa jak w STEMS)
    var NIEWINNE = {
        en: "shitake* shittim wankel* pissarro",
        es: "putativ*",
        fr: "salopette* cul-de-sac culs-de-sac cul_de_sac",
        it: "cazzuol* cazzott* scazzott*",
        pt: "putativ*",
        nl: "hoera*",
        tr: "sikke*",
        ro: "futuna* futur* futil* futsal* futbol* slobozia sloboziei",
        hu: "baszk* basszus* basszist* basszgit*",
        ja: "クソン クソフ クソール クソス クソロ クソニ 死ねな 死ねば 死ねる 死ねた 死ねて 死ねま 死ねず パチンコ マンコン マンコミ ファックス ビッチリ",
        ko: "시발점 시발역 새끼손 새끼발 새끼를_낳 새끼_고양이 새끼고양이 새끼_곰 새끼곰 새끼_강아지 새끼_사자 새끼_돼지",
        zh: "他妈妈 他媽媽 你妈妈的 你媽媽的 妈妈的 媽媽的 大妈的 姨妈的 我妈的 杂种狗 杂种犬 做操你 体操你",
        th: "สัดส่วน หีบ หีด หีต หีน หี่ หี้ แม่งาน แม่งู แม่งก อีดอกไม้ หีย",
        hi: "गांडा गांडीव",
        af: "fokus*",
        et: "türann* perseid*",
        ka: "ტრაკტ*",
        mr: "गांडा गांडूळ* गांडीव",
        kn: "ಸೂಳೆಕೆರೆ*",
        mn: "новшеств*",
        mk: "ебонит*",
        la: "futur* cacatu*",
        so: "wasmada",
        lo: "ຫີນ ຫີບ ຫີດ ຫີ່ ຫີ້ ຫີມ ສີ້ນ"
    };
    function klucz() {
        var l = '';
        try { l = new Intl.Locale(String(cfg.lang)).language; } catch (e) {}
        l = { cs: 'cs_sk', sk: 'cs_sk', nb: 'no', nn: 'no', awa: 'hi', doi: 'hi', hne: 'hi', mag: 'hi', mai: 'hi' }[l] || l;
        return LISTS[l] ? l : '';
    }

    var NUKTA = { '\u0921\u093C': '\u095C', '\u0922\u093C': '\u095D', '\u091C\u093C': '\u095B', '\u09A1\u09BC': '\u09DC', '\u09AF\u09BC': '\u09DF', '\u0A1C\u0A3C': '\u0A5B', '\u0A38\u0A3C': '\u0A36' };
    var cfg = { lang: 'pl', enabled: true, mode: DEFAULT_MODE, custom: [], exclude: Object.create(null) };
    var reBounded = null;   // pisma ze spacjami (łacina, cyrylica, arabski, dewanagari...)
    var reSafe = null;      // [AGENT-EXP] 2026-12-26: niewinne słowa języka (NIEWINNE), które wyglądają jak przekleństwo
    var reUnbounded = null; // pisma bez spacji (japoński, chiński, tajski) — dopasowanie podciągiem

    function esc(s) {
        return String(s).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    }

    function parseCustom(v) {
        if (Array.isArray(v)) {
            return v.map(function (x) { return String(x || '').trim().toLowerCase(); }).filter(Boolean);
        }
        return String(v || '').split(/[,;\n]+/)
            .map(function (x) { return x.trim().toLowerCase(); })
            .filter(Boolean);
    }
    // [FIX 2026-11-02] „-słowo” = wyjątek: to słowo (dokładnie ta forma) nie jest cenzurowane, nawet gdy jest na liście
    // wbudowanej albo łapie je rdzeń „kurw*”. Zastępuje dawną opcję „własna lista zamiast wbudowanej” cenzora dźwięku.
    function splitCustom(list) {
        var add = [], ex = Object.create(null);
        list.forEach(function (w) {
            if (w.charAt(0) === '-') { var x = w.replace(/^-+/, '').trim(); if (x) ex[x] = 1; }
            else if (w.replace(/\*+$/, '').length >= 2 || /[\u3040-\u30FF\u3400-\u9FFF\uAC00-\uD7AF]/.test(w)) add.push(w);   // 1 litera (np. „w”) wycinałaby pół mowy
        });
        return { add: add, ex: ex };
    }
    function excluded(m) { return !!cfg.exclude[String(m || '').toLowerCase()] || !!(reSafe && reSafe.test(m)); }

    // Pisma bez spacji (CJK: han / kana / hangul, oraz tajski) — słowa stykają
    // się bez separatorów, więc granice \p{L} nigdy by nie zadziałały (np.
    // '畜生' w 'この畜生' albo '병신' w '병신아'). Dla nich dopasowujemy podciąg,
    // bez granic. Uwaga: hangul MUSI tu być, inaczej koreańskie słowa z
    // przyrostkami (병신아, 씨발놈아) nigdy się nie dopasują.
    var NO_SPACE_CLS = '\\u0E00-\\u0EFF\\u1000-\\u109F\\u1780-\\u17FF\\u1100-\\u11FF\\u3040-\\u30FF\\u3130-\\u318F' +
        '\\u3400-\\u4DBF\\u4E00-\\u9FFF\\uAC00-\\uD7AF\\uF900-\\uFAFF';
    var NO_SPACE_RE = new RegExp('[' + NO_SPACE_CLS + ']');

    // Do SKLEJANIA spacji nadaje się tylko pismo, które naprawdę nie używa
    // spacji (chiński, japoński, tajski). Koreański używa spacji między
    // wyrazami ('오늘 날씨가 좋네요'), więc hangul NIE może być tutaj —
    // inaczej zlepilibyśmy normalne zdania. Hangul zostaje w klasie
    // dopasowania (NO_SPACE_CLS), bo tam chodzi o przyrostki (병신아).
    var TIGHTEN_CLS = '\\u0E00-\\u0E7F\\u3040-\\u30FF' +
        '\\u3400-\\u4DBF\\u4E00-\\u9FFF\\uF900-\\uFAFF';
    var TIGHTEN_AFTER = new RegExp('([' + TIGHTEN_CLS + '])\\s+', 'g');
    var TIGHTEN_BEFORE = new RegExp('\\s+([' + TIGHTEN_CLS + '])', 'g');

    // UWAGA: bez flagi 'g' — regex z /g w .test() zapamiętuje lastIndex
    // i dawałby niestabilne wyniki przy kolejnych wywołaniach.
    function isNoSpaceScript(w) {
        return NO_SPACE_RE.test(String(w));
    }

    // [FIX 2026-11-21] Przekleństwa ZAKRYTE w napisach gwiazdkami/krzyżykami: „k***a”, „ch*j”, „f**k”, „p*******ć”,
    // samo „****”. W dźwięku filmu padają w całości, a granice \p{L} rozbijały je na kawałki, więc nie było ciszy.
    // Warunek: 1–3 litery + (≥1 znak maski + litera) albo ≥2 znaki maski. Nie łapie „*śmiech*”, „5*3”, „Mr*”.
    // [FIX 2026-11-25] Sam ciąg gwiazdek dopiero od 4: „***” to w napisach znak sceny/przerwy, nie zakryte słowo.
    var MASKED_RE = /(?<![\p{L}\p{N}*#])\p{L}{1,3}(?:[*#]{1,10}\p{L}{1,5}|[*#]{2,10}\p{L}{0,5})(?![\p{L}\p{N}*#])|(?<![\p{L}\p{N}*])\*{4,}(?![\p{L}\p{N}*])/gu;

    // Budujemy DWA dopasowywacze:
    //  * bounded   — (?<!\p{L}) słowo (?!\p{L}) — nie łapie 'ass' w 'class'
    //  * unbounded — podciąg — dla pism bez spacji, gdzie granice nie istnieją
    function rebuild() {
        var bounded = [];
        var unbounded = [];
        var seen = Object.create(null);
        function add(w) {
            w = String(w || '').trim().toLowerCase();
            if (!w || seen[w]) return;
            seen[w] = 1;
            (isNoSpaceScript(w) ? unbounded : bounded).push(w);
            // [AGENT-EXP] 2026-12-26: „ड़” bywa jednym znakiem albo dwoma — dodaj drugi zapis
            var inny = w.normalize('NFC').replace(/[\u0921\u0922\u091C\u09A1\u09AF\u0A1C\u0A38]\u093C|[\u09A1\u09AF]\u09BC|[\u0A1C\u0A38]\u0A3C/g, function (z) { return NUKTA[z] || z; });
            add(w.normalize('NFC')); add(inny);
        }
        (LISTS[klucz()] || []).concat(STEMS_JEZYKA[klucz()] || []).forEach(add);
        // [AGENT-EXP] 2026-12-26: niewinne słowa idą do tego samego wzorca (dłuższe wygrywa), a excluded() je przepuszcza
        var niewinne = lista(NIEWINNE[klucz()] || '').filter(function (w) { return (cfg.custom || []).indexOf(w) < 0; });
        niewinne.forEach(add);
        (cfg.custom || []).forEach(add);
        // wyjątki („-słowo”) wypadają z list wbudowanych; formy złapane rdzeniem pomija excluded() przy dopasowaniu
        bounded = bounded.filter(function (w) { return !cfg.exclude[w]; });
        unbounded = unbounded.filter(function (w) { return !cfg.exclude[w]; });
        // [AGENT-EXP] 2026-10-19: „rdzeń*” = rdzeń + dowolne litery (kurw* → kurwa, kurwami, kurwiszon…).
        function pat(w) {
            if (w.length > 2 && w.charAt(w.length - 1) === '*') return esc(w.slice(0, -1)) + '[\\p{L}\\p{M}]*';
            return esc(w.replace(/\*+$/, ''));
        }
        function build(arr, withBounds) {
            if (!arr.length) return null;
            // Dłuższe warianty pierwsze — alternacja łapie najdłuższe dopasowanie.
            arr.sort(function (a, b) { return b.length - a.length; });
            var body = arr.map(withBounds ? pat : esc).join('|');
            if (withBounds) {
                try {
                    return new RegExp('(?<![\\p{L}\\p{M}])(?:' + body + ')(?![\\p{L}\\p{M}])', 'giu');
                } catch (e) {
                    // Staruszkowa przeglądarka bez lookbehind — cenzura ryzykowna, ale działamy.
                    try { return new RegExp('(?:' + body + ')', 'gi'); } catch (e2) { return null; }
                }
            }
            try { return new RegExp('(?:' + body + ')', 'gu'); } catch (e) { return null; }
        }
        reSafe = niewinne.length ? new RegExp('^(?:' + niewinne.map(pat).join('|') + ')$', 'iu') : null;
        reBounded = build(bounded, true);
        reUnbounded = build(unbounded, false);
    }

    // Tekst kwestii → tekst po cenzurze (może być pusty — silnik wtedy milczy).
    function applyText(text) {
        var t = String(text || '');
        if (!cfg.enabled || !t) return t;
        if (reBounded === null && reUnbounded === null) rebuild();
        var rep;
        if (cfg.mode === 'beep') {
            rep = function () { return '[BEEP]'; };
        } else if (cfg.mode === 'replace') {
            rep = function (m) { return m.charAt(0) + new Array(m.length).join('*'); };
        } else if (cfg.mode === 'dashes') {
            rep = function () { return DASH_MASK; };
        } else {
            rep = function () { return ' '; };
        }
        var sub = function (m) { return excluded(m) ? m : rep(m); };   // [FIX 2026-11-02] „-słowo” zostaje
        // Najpierw granice słów (bezpieczniejsze), potem podciągi (CJK / tajski).
        if (reBounded) t = t.replace(reBounded, sub);
        if (reUnbounded) t = t.replace(reUnbounded, sub);
        t = t.replace(MASKED_RE, sub);   // [FIX 2026-11-21] „k***a” itp. — lektor nie czyta „k gwiazdka a”
        t = t.replace(/\s{2,}/g, ' ')
            .replace(/\s+([,.!?;:…])/g, '$1')
            .replace(TIGHTEN_AFTER, '$1')
            .replace(TIGHTEN_BEFORE, '$1');
        return t.replace(/^[\s,;:]+/, '').replace(/\s+$/, '');   // [AGENT-EXP] 2026-10-19: bez „, stary.” po wycięciu
    }

    // [AGENT-EXP] 2026-11-17: napisy NA EKRANIE (tryb „Kreski”) — to samo zdanie, ale tylko same słowa zamienione
    // na kreski. Bez sprzątania spacji i interpunkcji: to widoczny tekst odtwarzacza, nie mowa lektora, więc nic
    // poza przekleństwem nie może się przesunąć. Użycie: cenzor_main.js (podmiana w DOM napisów).
    // [FIX 2026-11-25] Kreski dokładnie tej długości co słowo. Wcześniej KAŻDE przekleństwo dostawało 10 kresek,
    // więc „kurwa” (5) rozciągała napis, a „chuj” (4) też — linia zmieniała szerokość i przeskakiwało zawijanie.
    function dashMask(word) {
        var w = String(word || ''), n = 0;
        for (var i = 0; i < w.length; i++) {
            var c = w.charCodeAt(i);
            if (c >= 0xD800 && c <= 0xDBFF && i + 1 < w.length) i++;   // para zastępcza = jeden znak
            n++;
        }
        return new Array(Math.max(2, n) + 1).join('-');
    }

    function maskText(text) {
        var t = String(text || '');
        if (!t) return t;
        if (!/[\p{L}\p{N}]/u.test(t)) return t;   // [FIX 2026-11-25] sam znak sceny („***”) — nie ruszamy napisu
        var ms = findMatches(t);
        if (!ms.length) return t;
        var out = '', last = 0;
        ms.forEach(function (m) {
            if (m.index < last) return;   // nakładające się dopasowania (dwa regexy) — liczy się pierwsze
            out += t.slice(last, m.index) + dashMask(m.word);
            last = m.index + String(m.word).length;
        });
        return out + t.slice(last);
    }

    // [FIX 2026-11-02] Gdzie w tekście są przekleństwa: [{ word, index }] (rosnąco). Niezależnie od „cenzura w mowie
    // lektora wł./wył.” — z tego korzysta wyciszanie oryginalnego dźwięku filmu (cenzor_main.js), które ma własny przełącznik.
    function findMatches(text) {
        var t = String(text || ''), out = [], m;
        if (!t) return out;
        if (reBounded === null && reUnbounded === null) rebuild();
        [reBounded, reUnbounded].forEach(function (re) {
            if (!re) return;
            re.lastIndex = 0;
            while ((m = re.exec(t))) {
                if (!excluded(m[0])) out.push({ word: m[0], index: m.index });
                if (m.index === re.lastIndex) re.lastIndex++;
            }
        });
        // [FIX 2026-11-21] zakryte gwiazdkami — tylko tam, gdzie żadna lista nic nie znalazła
        MASKED_RE.lastIndex = 0;
        while ((m = MASKED_RE.exec(t))) {
            var mi = m.index, me = mi + m[0].length;
            var dup = out.some(function (o) { return o.index < me && o.index + String(o.word).length > mi; });
            if (!dup && !excluded(m[0])) out.push({ word: m[0], index: mi });
        }
        return out.sort(function (a, b) { return a.index - b.index; });
    }

    function applySettings(s) {
        if (!s || typeof s !== 'object') return;
        if (s.lektorLang) cfg.lang = s.lektorLang;
        if (s.censorEnabled !== undefined) cfg.enabled = !!s.censorEnabled;
        if (s.censorMode !== undefined && ['remove', 'beep', 'replace', 'dashes'].indexOf(s.censorMode) >= 0) cfg.mode = s.censorMode;
        if (s.censorCustomWords !== undefined) {
            var sp = splitCustom(parseCustom(s.censorCustomWords));   // [FIX 2026-11-02] „-słowo” = wyjątek
            cfg.custom = sp.add;
            cfg.exclude = sp.ex;
        }
        reBounded = null; reUnbounded = null; // przebuduj przy najbliższym tekście
    }

    function langCount() {
        return klucz() ? 1 : 0;   // czy jest gotowa lista dla języka lektora
    }

    function wordCount() {
        return (LISTS[klucz()] || []).length + (cfg.custom || []).length;
    }

    var api = {
        applyText: applyText,
        maskText: maskText,   // [AGENT-EXP] 2026-11-17: napisy na ekranie (kreski zamiast przekleństw)
        findMatches: findMatches,   // [FIX 2026-11-02] wyciszanie dźwięku filmu
        applySettings: applySettings,
        langCount: langCount,
        wordCount: wordCount
    };
    global.__lektorCensor = api;
    // stara nazwa tylko na stronach rozszerzenia — na stronach z filmem (świat MAIN) nie zajmujemy globalnego „Censor”
    try { if (global.location && global.location.protocol === 'chrome-extension:') global.Censor = api; } catch (e) {}
})(typeof window !== 'undefined' ? window : (typeof self !== 'undefined' ? self : this));

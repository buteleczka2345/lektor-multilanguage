// options.js — strona ustawień rozszerzenia (wzorowana na DUO-ustawienia.html z Piper.js).
// Tylko opcje Pipera, których NIE ma w popupie. Zapis bezpośrednio w chrome.storage.local
// (zamiast mostu postMessage jak w skrypcie). Nową opcję dopisujesz jednym obiektem w SCHEMA.
// Wszystko związane z tą stroną: komentarze OPTIONS-PAGE w innych plikach.
'use strict';

const SCHEMA = [
  // 🗣 Silnik, głos, sprzęt i jakość wybiera się TYLKO w popupie; tu jest test, restart, stan i rzadkie opcje używanego silnika (buildEngineTools).
  { sec: '🗣 Silnik mowy', id: 'engineSec', sub: 'Sprawdź, czy lektor mówi i czy komputer nadąża. Silnik i głos zmienisz w popupie.', items: [
    // [AGENT-EXP] 2026-12-09: matcha_web/matcha.worker.js vocoderSession
    { k: 'matchaWokoder', zaaw: true, silnik: 'matcha', t: 'select', def: 'vocos', label: '🎚 Wokoder Matchy 🌐 (brzmienie)', krotko: 'Vocos brzmi lepiej (pobiera się raz, 54 MB). HiFi-GAN jest w pliku głosu.', hint: 'Vocos = lepsze brzmienie, pobiera się raz z internetu (54 MB); działa z każdym głosem Matcha w przeglądarce (z pliku i z „Języków świata”). HiFi-GAN = wokoder z pliku głosu. Nie dotyczy głosów „pełnych” (jeden plik).', options: [
      ['vocos', 'Vocos (domyślny)'], ['hifigan', 'HiFi-GAN']] },
    // [AGENT-EXP] 2026-12-18: matcha_web/engine.js setPoolSize
    { k: 'matchaWorkery', zaaw: true, silnik: 'matcha', t: 'select', def: '2', label: '⚙ Workery Matchy 🌐 (szybkość nagrywania do przodu)', krotko: 'Więcej = szybszy zapas nagrań, ale większe obciążenie komputera.', hint: 'Ile zdań Matcha liczy naraz na procesorze. Więcej = szybciej rośnie zapas, ale mocniej obciąża procesor i pamięć (każdy worker wczytuje głos, ok. 100 MB). Na słabym komputerze film może się przycinać.', options: [
      ['1', '1'], ['2', '2 (domyślnie)'], ['3', '3'], ['4', '4']] },
    // [AGENT-EXP] 2026-12-25 NeuTTS 🌐: ile workerów (offscreen.js neuttsWebSynthesize)
    { k: 'neuttsWorkery', zaaw: true, silnik: 'neutts', t: 'select', def: '1', label: '⚙ Workery NeuTTS 🌐 (szybkość nagrywania do przodu)', krotko: 'Więcej = szybszy zapas nagrań, ale większe obciążenie komputera.', hint: 'Ile zdań NeuTTS w przeglądarce liczy naraz, każde na 4 wątkach procesora. Pomiar na 6 rdzeniach: 2 workery ok. 1,8× szybciej, 3 ok. 2,2× szybciej, 4 już zwalniały. Każdy worker wczytuje własną kopię modelu do pamięci i mocniej obciąża procesor. Na słabym komputerze film może się przycinać. Nagrania zostają.', options: [
      ['1', '1 (domyślnie)'], ['2', '2'], ['3', '3']] },
    // [AGENT-EXP] 2026-12-27: offscreen.js pwWybierz
    { k: 'phononSprzet', silnik: 'phonon', t: 'select', def: 'cpu', label: 'Phonon liczy na', krotko: 'Karta graficzna bywa kilka razy szybsza i odciąża procesor.', hint: 'Dotyczy głosów Phonona w przeglądarce (bez „pełny f32”). Przy dwóch kartach Chrome sam daje zintegrowaną (AMD albo Intel) i ona też wystarczy. NVIDIĘ włącza instrukcja wyżej. Gdy karta zawiedzie, liczy procesor.', options: [
      ['cpu', 'Procesor (domyślnie)'], ['gpu', 'Karta graficzna (AMD, Intel, NVIDIA)']] },
    // [AGENT-EXP] 2026-12-18 Phonon 🌐: liczba wątków WASM (offscreen.js phononWebSynthesize)
    { k: 'phononWatki', zaaw: true, silnik: 'phonon', t: 'select', def: '4', label: '⚙ Wątki Phonon 🌐 (szybkość liczenia)', krotko: 'Tylko na procesorze. Więcej = szybciej, ale mocniej go obciąża.', hint: 'Na ilu wątkach procesora Phonon w przeglądarce liczy jedno zdanie. Więcej = szybciej (pomiar: 1 wątek ok. 2 s na zdanie, 4 wątki ok. 1,1 s, 6 wątków ok. 0,9 s), ale mocniej obciąża procesor. Zmiana wczytuje model od nowa; nagrania zostają.', options: [
      ['1', '1'], ['2', '2'], ['4', '4 (domyślnie)'], ['6', '6']] },
    // 2026-12-18 Phonon: temperatura syntezy (offscreen.js phononTemp → serwer :9600 i Phonon 🌐)
    { k: 'phononTemp', silnik: 'phonon', t: 'range', def: 0.9, min: 0.1, max: 1.2, step: 0.05, fmt: (v) => String(Math.round(v * 100) / 100).replace('.', ','), label: '🎭 Ekspresja Phonon (intonacja)', krotko: 'Wyżej = żywsza melodia zdań. Powyżej 1 głos może bełkotać.', hint: 'Wyżej = żywsza melodia zdań (pytania, wykrzyknienia). 0,3 = płasko (stare ustawienie), 0,9 = domyślnie. Powyżej 1 głos może bełkotać. Zmiana = zdania liczone od nowa.' }
  ] },
  // [AGENT-EXP] 2026-10-17: sekcja „🎙 Silnik lektora” usunięta — silnik i głos wybiera się w popupie
  // (🗣 Silnik mowy + Głos); buforowanie w pauzie / w tle też jest w popupie.
  // [FIX 2026-11-02] ✂ / 🗣 — tekst lektora przed syntezą (src/offscreen/offscreen.js: shortenText, pronApply)
  { sec: '✂ Tekst lektora', sub: 'Co lektor robi z tekstem tuż przed czytaniem (każdy silnik).', items: [
    { k: 'shortenLong', t: 'bool', def: false, label: '✂ Skracaj za długie kwestie (AI w Chrome)', krotko: 'Zamiast przyspieszać mowę, skraca zdania za długie na czas napisu. Wymaga modelu AI w Chrome.', hint: 'Gdy zdanie wyraźnie nie zmieści się w czasie napisu, Gemini Nano wbudowany w Chrome (lokalnie, bez klucza) skraca je jak lektor — zamiast przyspieszać mowę. Działa przy nagrywaniu do przodu (całe napisy, plik, bazy). Wymaga Chrome z Prompt API i pobranym modelem; bez niego lektor czyta oryginał. Google oficjalnie obsługuje w nim angielski, niemiecki, hiszpański, francuski i japoński; po polsku i w innych językach działa próbnie.' },
    { k: 'pronOn', t: 'bool', def: true, label: '🗣 Używaj słownika wymowy', hint: 'Wyłączony: lektor czyta zwykły tekst, a lista słów poniżej zostaje.' },   // [AGENT-EXP] 2026-12-27
    { k: 'pronDict', t: 'textarea', def: '', label: '🗣 Słownik wymowy', krotko: 'Jedna reguła w linii: tekst => jak czytać, np. Netflix => Netfliks.', hint: 'Jedna reguła w linii: tekst => jak czytać, np. Netflix => Netfliks, AI => aj aj, Mr. => mister. Całe słowa, więc odmianę (Netflixie) wpisz osobno; wielkość liter bez znaczenia; # na początku linii = komentarz. Działa w każdym języku lektora; po chińsku, japońsku, koreańsku i tajsku także w środku tekstu.' }
  ]},
  // [FIX 2026-11-02] „Auto-nadrabianie” tylko w popupie (karta prędkości) — było w obu miejscach
  // [AGENT-EXP] 2026-12-05: suwaki Najwolniej / Najszybciej (było na sztywno 0,5× i 1,8×) — offscreen.js clampSpeed
  { sec: '⏩ Tempo', sub: 'Jak lektor nadąża za przyspieszonym filmem (np. 1.5×). Auto-nadrabianie (do limitu „Najszybciej”) włączasz w popupie, przy prędkości lektora.', items: [
    { k: 'tempoMode', t: 'select', def: 'C', label: 'Wariant tempa', hint: 'A — jak film, B — połowa przyspieszenia, C — stałe tempo', options: [
      ['A', 'A — Za wideo 1:1'], ['B', 'B — Za wideo łagodnie'], ['C', 'C — Stałe tempo']] },
    { k: 'tempoMin', t: 'range', def: 1, min: 0.5, max: 1.5, step: 0.05, fmt: (v) => String(Math.round(v * 100) / 100).replace('.', ',') + '×', label: '🐢 Najwolniej', hint: 'Lektor nigdy nie mówi wolniej (np. gdy film jest zwolniony).' },
    { k: 'tempoMax', t: 'range', def: 1.5, min: 1, max: 3, step: 0.05, fmt: (v) => String(Math.round(v * 100) / 100).replace('.', ',') + '×', label: '🐇 Najszybciej', hint: 'Lektor nigdy nie mówi szybciej — dotyczy prędkości z popupu, przyspieszonego filmu i auto-nadrabiania.' },
    // [AGENT-EXP] 2026-12-27: offscreen.js dopasujTempo (filmMin)
    { k: 'slowVideoDo', t: 'range', def: 0.75, min: 0.1, max: 2, step: 0.05, fmt: (v) => String(Math.round(v * 100) / 100).replace('.', ',') + '×', label: '🎬 Film zwalnia najwolniej do', hint: 'Dla opcji „Zwalniaj film przy długich kwestiach” (włączasz ją w popupie, przy prędkości lektora). Przy 1× film oglądany na 2× zwolni najwyżej do normalnej prędkości, a oglądany na 1× nie zwolni wcale. Zwalnia tylko tyle, ile trzeba.' },
    { k: 'compressor', t: 'bool', def: false, label: 'Anty-trzask', hint: 'Kompresor na wyjściu lektora' }
  ]},
  { sec: '🗂️ Karty i pauza', sub: 'Zachowanie przy wielu kartach i pauzie.', items: [
    { k: 'singleTabMode', t: 'bool', def: true, label: 'Tylko jedna karta naraz', krotko: 'Gdy filmy grają w kilku kartach, lektor czyta tylko w tej, którą oglądasz.', hint: 'Działa na każdej stronie. Karta w tle czyta dalej tylko wtedy, gdy w oglądanej nic nie gra. Wyłączone = czytają wszystkie karty naraz.' },
    { k: 'autoMuteHidden', t: 'bool', def: true, label: 'Wyciszaj kartę w tle', krotko: 'Lektor milknie, gdy przejdziesz na inną kartę albo zminimalizujesz okno.', hint: 'Wyłączone = lektor czyta dalej w tle, na każdej stronie. Kliknięcie w inne okno go nie ucisza, dopóki film widać na ekranie.' },   // [AGENT-EXP] 2026-11-29
    { k: 'pauseVideoWithLektor', t: 'bool', def: false, label: 'Pauzuj film razem z lektorem', hint: 'Film czeka, aż lektor skończy zdanie. Działa na każdej stronie.' },
    { k: 'readToEnd', t: 'bool', def: false, label: 'Czytaj zawsze do końca', krotko: 'Lektor nie pomija zdań i nie ucina ich, gdy zatrzymasz film.', hint: 'Po pauzie kończy bieżące zdanie, a zaległe czyta po wznowieniu filmu. Przy gęstych napisach może zostawać w tyle za filmem. Przewinięcie filmu ucina czytanie od razu.' },
    { k: 'pauzaDoczytaj', t: 'bool', def: false, label: 'Po pauzie doczytaj zaległe', krotko: 'Lektor został w tyle? Zatrzymaj film, a przeczyta zaległe zdania i zamilknie.', hint: 'Czyta do miejsca, w którym stoi film; potem sam puszczasz film i ruszacie równo. Włączone = lektor nie pomija też spóźnionych zdań. Przewinięcie filmu ucina czytanie od razu.' }   // [AGENT-EXP] 2026-12-27
  ]},
  { sec: '📺 YouTube i filtry', id: 'ytSec', sub: 'Kiedy lektor ma milczeć i co ma pomijać.', items: [
    { k: 'detectYTPolish', t: 'bool', def: true, label: 'Wyłącz przy dubbingu w języku lektora', hint: 'Gdy w filmie wybrana jest ścieżka z dubbingiem w tym języku. Po zmianie ścieżki lektor wraca sam.' },
    { k: 'detectYTPolishChannel', t: 'bool', def: true, label: 'Wyłącz na filmach w języku lektora', hint: 'Gdy film w oryginale mówi w tym języku.' },
    { k: 'soundCuesFilter', t: 'bool', def: true, label: 'Pomijaj wstawki dźwiękowe', hint: '(wiatr), [muzyka], ♪. Przełącznik dotyczy YouTube; na innych stronach opisy w nawiasach są pomijane zawsze.' }
  ]},
  { sec: '🌐 Tłumaczenie napisów', sub: 'Kto i jak tłumaczy obce napisy na język lektora.', items: [
    // Jedna lista zamiast osobnego przełącznika: „lokalny” = extTrOn wył., każdy inny silnik = extTrOn wł.
    { k: 'extTrEngine', t: 'select', def: 'lokalny', label: 'Silnik tłumaczenia', krotko: 'Chrome tłumaczy na Twoim komputerze, a języki bez pakietu — tłumacz w internecie.', hint: 'Pakiety języków włączysz niżej. Google, Bing i „na zmianę” wysyłają napisy do internetu. „Karta Tłumacza” otwiera przypiętą kartę Tłumacza Google i tłumaczy w niej. Gdy tłumacz zawiedzie, próbuje następny.', options: [
      ['lokalny', 'Chrome na komputerze, reszta w internecie'], ['bing', 'Bing'], ['google', 'Google'], ['gtab', 'Google — karta Tłumacza'], ['rotacja', 'Na zmianę: Google i Bing']] },   // [AGENT-EXP] 2026-12-27: bez DeepL (404)
    { k: 'autoSubsOn', t: 'bool', def: true, label: 'Automatycznie pobieraj całe napisy', krotko: 'iQIYI, WeTV, Viki, Bilibili, Bstation, Prime Video. Cały odcinek jest tłumaczony z wyprzedzeniem.', hint: 'Lektor bierze napisy w swoim języku, a gdy ich nie ma — angielskie, potem inne. Tłumaczy je Chrome, jeśli ma pakiet języka, inaczej tłumacz w internecie. Ręcznie wczytany plik ma pierwszeństwo.' },
    // [AGENT-EXP] 2026-12-27 — „lokalny”: Translator Chrome, bez pakietu chmura (src/background/ext_net.js); pakiety: buildPakiety
    { k: 'extTrOnlyEnLocal', t: 'bool', def: false, label: 'Tylko angielski na komputerze', krotko: 'Włączone: inne języki od razu tłumaczy internet, nawet gdy Chrome ma pakiet.', hint: 'Przy koreańskim, chińskim czy japońskim tłumacz w internecie bywa lepszy. Napisy z ekranu i OCR: język jest rozpoznawany z tekstu, a krótkie, niepewne zdania zawsze tłumaczy internet.' },
    { k: 'extTrOtherEngine', t: 'select', def: 'bing', label: 'Tłumacz w internecie', krotko: 'Dla języków, których Chrome nie tłumaczy na komputerze.', hint: 'Działa przy silniku „Chrome na komputerze”. Gdy tłumacz zawiedzie, próbuje następny. Zdania już przetłumaczone zostają w pamięci, więc zmiana działa na nowe.', options: [   // [AGENT-EXP] 2026-12-21
      ['bing', 'Bing'], ['google', 'Google'], ['gtab', 'Google — karta Tłumacza'], ['rotacja', 'Na zmianę: Google i Bing']] },
    { k: 'ytTlangPl', t: 'bool', def: true, label: 'YouTube: najpierw tłumaczenie z YouTube', hint: 'Lektor bierze gotowe tłumaczenie filmu z YouTube. Gdy film go nie ma, tłumaczy silnik wybrany wyżej.' },   // [AGENT-EXP] 2026-10-21
    // [AGENT-EXP] 2026-10-15 — całe zdania zamiast kawałków (lokalny Translator Chrome i silniki sieciowe).
    { k: 'extTrContext', t: 'bool', def: true, label: 'Tłumacz z kontekstem (do pauzy w mowie)', krotko: 'Tłumacz widzi sąsiednie kwestie, więc lepiej trafia w sens (ty / wy, on / ona).', hint: 'Kolejne kwestie idą do tłumacza razem — aż do dłuższej przerwy w mowie (2 s), najwyżej 8 kwestii — więc tłumacz widzi, co było przed i po (ty / wy, on / ona). Lektor dalej czyta kwestia po kwestii. Gdy tłumacz pomiesza linie, te kwestie są tłumaczone pojedynczo. Wyłączone = każda kwestia osobno.' },   // [AGENT-EXP] 2026-10-17
    { k: 'czytajZdania', t: 'bool', def: false, label: 'Czytaj całymi zdaniami', krotko: 'Kawałki jednego zdania z gotowych napisów lektor czyta razem, bez przerwy w połowie.', hint: 'Dotyczy napisów, które już są w języku lektora: YouTube, Netflix, plik i całe napisy na innych stronach. Tłumaczone łączy opcja „Tłumacz całe zdania”. Gdy aktor robi pauzę w środku zdania, lektor powie dalszy ciąg trochę wcześniej. Nie dotyczy napisów czytanych na żywo z ekranu. Po zmianie odśwież stronę z filmem.' },   // [AGENT-EXP] 2026-12-27
    { k: 'extTrJoinSentences', t: 'bool', def: true, label: 'Tłumacz całe zdania', krotko: 'Kawałki jednego zdania idą do tłumacza razem. Na żywo lektor zaczyna chwilę później.', hint: 'Kwestie, które są kawałkami jednego zdania („I told you that if you” + „came back, I’d leave.”), idą do tłumacza razem — tłumaczenie ma sens zamiast urywków (YouTube, całe napisy, Łowca, LIVE, OCR). Na żywo niedokończone zdanie czeka na dalszy ciąg (do ~6 s), więc lektor zaczyna chwilę później.' },
    { k: 'extTrChunk', zaaw: true, t: 'select', def: 'mieszane', label: 'Wielkość porcji', hint: 'Ile wyrazów w jednym zapytaniu; „mieszane” losuje za każdym razem', options: [
      ['100', '100 wyrazów'], ['300', '300 wyrazów'], ['400', '400 wyrazów'], ['mieszane', 'Mieszane (100/300/400)']] },
    { k: 'extTrInterval', zaaw: true, t: 'select', def: '30s', label: 'Odstęp między porcjami', hint: 'Plus losowe ±50%, żeby nie było jak zegarek; duża porcja starcza na długo', options: [   // [AGENT-EXP] 2026-10-17: ±50%, 1–5 min co minutę, bez 10 min
      ['20s', '20 sekund'], ['30s', '30 sekund'], ['1min', '1 minuta'], ['2min', '2 minuty'], ['3min', '3 minuty'], ['4min', '4 minuty'], ['5min', '5 minut']] },
    // [AGENT-EXP] NOWA OPCJA 1/2 — Google RPC: zamienia główną funkcję Google (gtx) na metodę RPC.
    // [AGENT-EXP] NOWA OPCJA 2/2 — zatrzymanie tłumaczenia razem z lektorem.
    { k: 'extTrStopWithLektor', t: 'bool', def: false, label: 'Zatrzymaj tłumaczenie razem z lektorem', krotko: 'Po wyłączeniu lektora tłumaczenie staje, po włączeniu rusza dalej.', hint: 'Mniej zapytań do tłumaczy, gdy lektor jest wyłączony. Przejście na inny film przerywa też tłumaczenie poprzedniego. Wyłączone = tłumaczenie dokończy się samo w tle.' },
    // [AGENT-EXP] NOWA OPCJA 3/3 — Microsoft/Bing: nowa metoda batch (czysta tablica + limit 7 żąd./1250 ms, styl Immersive Translate).
    { k: 'extTrMicrosoftBatch', zaaw: true, t: 'bool', def: false, label: 'Microsoft — tryb batch (eksperymentalny)', krotko: 'Nowy sposób wysyłania tekstów do Binga. Wyłączony = jak dotychczas.', hint: 'Nowa metoda Microsoft: czysta tablica tekstów + limit 7 żądań/1250 ms (jak Immersive Translate), bez tagów <bN> i regexa. Działa gdy włączone jest tłumaczenie sieciowe i wybrany Bing (lub rotacja). Wył. = dokładnie jak dotychczas (metoda z tagami).' },
    // [AGENT-EXP] 2026-10-17: pola „Włącz silnik AI” i „Klucz API (CometAPI)” usunięte z Ustawień (niepotrzebne).
    // ext_net.js dalej obsługuje aiOn / aiApiKey — powrót: przywróć oba obiekty z kopii kodu z 2026-10-17.
  ]},
  // [AGENT-EXP] 2026-10-19 — 🤐 Cenzor przekleństw (assets/cenzor_main.js + cenzor_bridge.js). Wycisza oryginalny
  // dźwięk filmu (video.muted), głos lektora gra dalej.
  // [FIX 2026-11-02] JEDEN cenzor: włączanie (mowa lektora / dźwięk filmu z napisów / na bieżąco), tryb i JEDNA lista słów
  // (wspólna z lektorem). Włączanie (cenzorOn / cenzorLive) jest dostępne tu i w popupie, w karcie „🤬 Cenzor przekleństw”.
  { sec: '🤬 Cenzor przekleństw — wyciszanie dźwięku filmu', sub: ['Na chwilę przekleństwa wycisza oryginalny dźwięk filmu. Głos lektora gra dalej.', 'Cenzor czyta tekst napisów, nie słucha dźwięku, więc bez napisów nie zadziała. Działa także przy wyłączonym lektorze. Własne słowa i cenzurę głosu lektora ustawisz w popupie, w karcie „🤬 Cenzor przekleństw”.'], items: [
    { k: 'cenzorOn', t: 'bool', def: true, label: 'Wyciszaj według pobranych napisów', krotko: 'Planuje ciszę z wyprzedzeniem na podstawie pobranych napisów.', hint: 'Najdokładniejszy sposób: wszystkie napisy są znane z góry, więc cisza zaczyna się przed słowem. Gdy strona nie udostępnia całych napisów, zostaje wyciszanie według napisów na ekranie.' },
    { k: 'cenzorLive', t: 'bool', def: true, label: 'Wyciszaj według napisów na ekranie', krotko: 'Wycisza film na podstawie napisów widocznych na ekranie.', hint: 'Działa tam, gdzie nie ma pobranych napisów. Napisy muszą być włączone w odtwarzaczu. Mniej dokładne: słowo jest znane dopiero, gdy napis się pojawi.' },
    { k: 'cenzorPriority', t: 'select', def: 'file', label: 'Które napisy mają pierwszeństwo (lektor i cenzor)', krotko: 'Wybór dotyczy lektora i cenzora.', hint: 'Pobrane: napisy z ekranu są używane dopiero tam, gdzie pobrane się kończą. Pobrane i z ekranu: to samo, ale ekran włącza się już 30 s przed końcem pobranych. Z ekranu: lektor czyta tylko napisy z ekranu, a cenzor wycisza według ekranu i pobranych napisów.', options: [
      ['file', 'Najpierw pobrane napisy (zalecane)'], ['hybrid', 'Pobrane, a 30 s przed końcem także z ekranu'], ['live', 'Najpierw napisy z ekranu']] },
    { k: 'cenzorSentence', t: 'bool', def: false, label: 'Wyciszaj całe zdanie z przekleństwem', hint: 'Wyłączone = cisza tylko na samo słowo.' },   // [AGENT-EXP] 2026-12-27: ta sama opcja co w popupie
    { k: 'cenzorBufferMs', t: 'range', def: 400, min: 0, max: 3000, step: 50, unit: ' ms', label: 'Wstecz — cisza przed słowem', hint: 'Słychać początek przekleństwa → zwiększ. W środku długiego napisu cisza sama się wydłuża, na brzegu skraca.' },
    { k: 'cenzorHoldMs', t: 'range', def: 200, min: 0, max: 2000, step: 50, unit: ' ms', label: 'Przód — cisza po słowie', hint: 'Słychać końcówkę → zwiększ.' },
    // [AGENT-EXP] 2026-10-20: trzeci suwak z „Netflix Cenzor” — tempo tekstu (mnoży tylko dodatek „Długość słowa”).
    { k: 'cenzorTextAuto', t: 'bool', def: false, label: 'Tempo tekstu: auto (= tempo filmu)', hint: 'Wył. = działa suwak niżej, niezależnie od prędkości filmu.' },
    { k: 'cenzorTextRate', t: 'range', def: 0.6, min: 0.25, max: 2.5, step: 0.05, fmt: (v) => String(Math.round(v * 100) / 100).replace('.', ',') + '×', label: 'Tempo tekstu', krotko: 'Zmienia tylko dodatkową ciszę przy długich słowach.', hint: 'Mnoży dodatek z opcji „Długość słowa”; nie zmienia „Wstecz” ani „Przód”. Mniej = krótsza cisza, więcej = dłuższa. Działa, gdy „auto” jest wyłączone.' },
    { k: 'cenzorLenMode', t: 'select', def: 'normal', label: 'Długość słowa', hint: 'Przekleństwa dłuższe niż 4 litery dostają dłuższą ciszę.', options: [
      ['off', 'wyłącz'], ['normal', 'normalnie'], ['strong', 'mocno']] },
    // [FIX 2026-11-21] „napis wisi dłużej niż mowa” (cenzor_main.js → tailAltTimes)
    { k: 'cenzorTailFix', t: 'bool', def: true, label: 'Napis wisi dłużej niż mowa — celniejsze cięcie', krotko: 'Gdy napis zostaje na ekranie dłużej niż mowa, celniej wybiera miejsce ciszy.', hint: 'Gdy kwestia trwa wyraźnie dłużej, niż potrzeba na jej tekst, cisza obejmuje oba możliwe miejsca przekleństwa (od początku kwestii i rozłożone na całą); przy wyraźnym ogonie wystarcza to wcześniejsze, więc cisza jest krótsza. Tempo mowy dobierane z wczytanych napisów.' },
    // [FIX 2026-11-21] wybór sposobu liczenia, KIEDY pada słowo w pobranych napisach (cenzor_main.js → wordTimesInCue)
    { k: 'cenzorTimingMode', zaaw: true, t: 'select', def: 'legacy', label: 'Celowanie w słowo (pobrane napisy)', krotko: 'Jak wyliczać chwilę, w której pada słowo. Jeśli cenzor trafia, nie zmieniaj.', hint: 'Standardowe: miejsce słowa wynika z długości tekstu i przecinków. Model mowy: miejsce słowa wylicza model. Model mowy, cała cisza: model ustala też długość ciszy (do testów). Gdy napisy YouTube mają czas każdego słowa, używany jest ten czas.', options: [
      ['legacy', 'Standardowe (zalecane)'], ['pmtpos', 'Model mowy: miejsce słowa'], ['pmt', 'Model mowy: cała cisza (do testów)']] },
  ]},
  // [FIX 2026-11-02] „Pokazuj GUI Łowcy” tylko w popupie (karta Łowcy) — było w obu miejscach
  { sec: '🔍 Łowca napisów', sub: 'Szuka napisów na stronie: po kliknięciu w popupie, a na zapamiętanych stronach sam. „Pokazuj GUI Łowcy (przycisk CC)” przełączasz w popupie, w karcie Łowcy.', items: [
    // [AGENT-EXP] 2026-10-15 — 🔋 tryb oszczędny Łowcy (assets/lowca_napisow.js, przekazuje mostek).
    // [AGENT-EXP] 2026-10-17: opis zgodny z kodem — bez filmu Łowca się nie włącza, z filmem ~2 s (było „4 s / 15 s”).
    { k: 'lowcaEco', t: 'bool', def: true, label: 'Łowca: tryb oszczędny', krotko: 'Łowca szuka tylko chwilę po starcie filmu, więc mniej obciąża komputer.', hint: 'Bez filmu na stronie Łowca nie działa. Gdy film rusza, szuka ok. 2 s, a potem śpi do następnego filmu. Budzi się sam, gdy odtwarzacz pobierze nowe napisy (np. włączysz je później albo zmienisz ich język), oraz po „Szukaj napisów” w popupie i „Szukaj dalej” w panelu Łowcy. Napisy podawane przez stronę w kawałkach zbiera do końca filmu. Wyłączone = szuka przez cały czas.' },
    // [AGENT-EXP] 2026-10-17: pola kluczy API OpenSubtitles.com i SubDL usunięte z Ustawień (niepotrzebne).
    // subs_db.js dalej czyta osApiKey / subdlApiKey — bez klucza te bazy są pomijane; OpenSubtitles.org działa bez klucza.
    // Żeby wrócić: dopisz tu { k: 'osApiKey', t: 'text', secret: true, ... } (wzór w kopii kodu z 2026-10-17).
  ]},
  { sec: '🖥️ Wygląd na filmie', sub: 'Panel lektora, nakładka z tekstem i pasek.', items: [
    // [AGENT-EXP] 2026-10-17 — pokazywanie paneli w lewym dolnym rogu (sub_panel.js, dom_content.js, lektor-controls.js)
    { k: 'lektorPanelOn', t: 'bool', def: true, label: 'Pokazuj panel „🎤 Lektor — co mówię”', krotko: 'Lista czytanych zdań w lewym dolnym rogu filmu. Bez panelu lektor czyta dalej.', hint: 'Panel przesuniesz, chwytając za nagłówek, a „—” zwija go do przycisku „🎤 Lektor”. Na pełnym ekranie zaczyna zwinięty. Wyłączony panel znika razem z tym przyciskiem.' },
    // [AGENT-EXP] 2026-12-27: dwie następne działają tylko z panelem (zaleznePanelu)
    { k: 'lektorControlsOn', t: 'bool', def: true, label: 'Przyciski ◄ − 1.0x + ► w panelu', hint: '◄ ► przewijają film o 5 s, − + zmieniają prędkość lektora.' },
    { k: 'uiScale', t: 'range', def: 100, min: 80, max: 200, step: 10, unit: '%', label: 'Skala panelu', hint: 'Wielkość panelu „🎤 Lektor — co mówię”.' },
    { k: 'captionOverlay', t: 'bool', def: false, label: 'Nakładka z czytanym tekstem', hint: 'Zdanie, które lektor właśnie czyta, także na pełnym ekranie. Przeciągniesz je myszką w dowolne miejsce.' },
    // [AGENT-EXP] 2026-12-27: trzy następne działają tylko z nakładką (zalezneNakladki)
    { k: 'captionOriginal', t: 'bool', def: false, label: 'Oryginał pod tłumaczeniem', hint: 'Pod tłumaczeniem widać to samo zdanie w języku filmu. Działa, gdy Multilektor ma całe napisy w tym języku.' },
    { k: 'captionBlok', t: 'bool', def: true, label: 'Kilka zdań naraz', hint: 'Na filmie stoi cały fragment, a lektor czyta zdanie po zdaniu, każde w swoim czasie.' },
    { k: 'captionSize', t: 'range', def: 100, min: 50, max: 200, step: 10, unit: '%', label: 'Rozmiar nakładki', hint: 'Wielkość liter nakładki. Litery rosną i maleją razem z filmem.' },
    // [AGENT-EXP] 2026-11-26: opis uzupełniony o to, co było w popupie (dolna linia, ⏱, ⏭); 2026-12-27: z karty tłumaczenia
    { k: 'lektorBar', t: 'bool', def: true, label: '📊 Pasek lektora: nagrany dźwięk do przodu', krotko: 'Cienki pasek na dole filmu: pokazuje, na ile do przodu lektor ma nagrany dźwięk.', hint: 'Cienki pasek na dole filmu, zgodny z jego osią czasu. Górna linia: zielone = przeczytane, pomarańczowe = dźwięk lektora już nagrany, jasnoszare = tekst gotowy, dźwięku jeszcze nie ma, ciemne = czeka na tłumaczenie, biała kreska = bieżące miejsce. Dolna linia: białe = obejrzane, pomarańczowe = zapas nagrań. Obok: na ile minut do przodu lektor ma nagrany dźwięk, ⏱ opóźnienie lektora, ⏭ pominięte kwestie (ostatnie 10 min).' }   // [AGENT-EXP] 2026-10-17
  ]}
];

// Klucze nie eksportowane (modele głosów siedzą w IndexedDB, napisy z pliku są duże, __* to diagnostyka,
// aiTranslationMemory to osobna baza tekstów — eksportowana tylko na życzenie z jej własnego panelu).
const EXPORT_SKIP = (k) => k.indexOf('__') === 0 || k === 'fileSubs' || k === 'customVoice' || k === 'neuttsImported' /* [AGENT-EXP] 2026-12-26 */ || k === 'builtinVoiceMigratedOnce' || k === 'aiTranslationMemory' || k === 'czytajStan';

// [AGENT-EXP] 2026-12-27: tylko przy eksporcie (import starych plików z tymi kluczami działa dalej): klucze API, historia, dane tymczasowe, menu tłumaczone od nowa
const EXPORT_BEZ = ['aiApiKey', 'osApiKey', 'subdlApiKey', 'fileSubsMem', 'lowcaSites', 'uiDict', 'uiDictInfo', 'pamiecCleanupAt', 'cenzorDiagLog', 'gnDbg', 'subsDbJob', 'kreatorLastPick', 'kreatorPickPending'];
// [AGENT-EXP] 2026-12-27: import — czy wartość pasuje do ustawienia (zakresy suwaków z popupu; reszta: ten sam rodzaj danych co teraz)
const IMPORT_ZAKRES = { piperSpeed: [0.5, 3], ttsVolume: [0, 400], duckLevel: [0, 100], lookaheadMin: [0, 120], subtitleOffsetMs: [-60000, 60000] };
const IMPORT_LISTA = { ttsEngine: () => Object.keys(ENGINE_NAMES), engineBackend: () => ['cpu', 'igpu', 'gpu'] };
function importPasuje(k, v, teraz) {
  const d = fields[k] && fields[k].def;
  const zakres = d && d.t === 'range' ? [d.min, d.max] : IMPORT_ZAKRES[k];
  if (zakres) return typeof v === 'number' && v >= zakres[0] && v <= zakres[1];
  if (d && d.t === 'bool') return typeof v === 'boolean';
  if (d && d.t === 'select') return d.options.some((o) => o[0] === String(v)) || (k === 'extTrInterval' && v === '10min') || (k === 'liveBufTTLDays' && v === '3') || (/^extTr(Other)?Engine$/.test(k) && v === 'deepl');   // stara wartość, patrz applyValues
  if (IMPORT_LISTA[k]) return IMPORT_LISTA[k]().includes(v);
  const rodzaj = (x) => (Array.isArray(x) ? 'array' : typeof x);
  const wzor = d ? d.def : teraz;
  return wzor === undefined || wzor === null || v === null || rodzaj(v) === rodzaj(wzor);
}
const pytanie = (q) => confirm(self.MLi18n ? MLi18n.t(q) : q);   // okienka przeglądarki nie tłumaczą się same

const $ = (id) => document.getElementById(id);
const grid = $('grid');
const statusEl = $('status');
const fields = {};
let statusTimer = null;

function setStatus(txt, cls) {
  statusEl.textContent = txt;
  statusEl.className = cls || '';
  clearTimeout(statusTimer);
  statusTimer = setTimeout(() => { statusEl.textContent = 'Ustawienia zapisują się automatycznie.'; statusEl.className = ''; }, 3500);
}
function save(obj) {
  chrome.storage.local.set(obj, () => {
    if (chrome.runtime.lastError) setStatus('❌ ' + chrome.runtime.lastError.message, 'err');
    else setStatus('✅ Zapisano', 'ok');
  });
}
function el(tag, props, text) {
  const e = document.createElement(tag);
  if (props) Object.keys(props).forEach((k) => { if (k === 'class') e.className = props[k]; else e.setAttribute(k, props[k]); });
  if (text != null) e.textContent = text;
  return e;
}
// [AGENT-EXP] 2026-12-27: opis = tekst albo [krótko, całość]; całość zwinięta pod „więcej”
function dodajOpis(box, o) {
  if (!Array.isArray(o)) { box.appendChild(el('span', null, o || '')); return; }
  box.appendChild(el('span', null, o[0]));
  const d = el('details', { class: 'wiecej' });
  d.appendChild(el('summary', null, 'więcej'));
  d.appendChild(el('span', null, o[1]));
  box.appendChild(d);
}
function section(title, sub, wide, id) {
  const s = el('section', wide ? { class: 'wide' } : null);
  if (id) s.id = id;   // [VOX]
  s.appendChild(el('h2', null, title));
  const p = el('div', { class: 'sub' });
  dodajOpis(p, sub);
  s.appendChild(p);
  grid.appendChild(s);
  return s;
}

function buildRow(def) {
  const row = el('div', { class: 'row' });
  const lbl = el('div', { class: 'lbl' });
  lbl.appendChild(el('b', null, def.label));
  dodajOpis(lbl, def.krotko ? [def.krotko, def.hint] : def.hint);
  row.appendChild(lbl);
  let input, valSpan = null;
  if (def.t === 'bool') {
    const sw = el('label', { class: 'sw' });
    input = el('input', { type: 'checkbox' });
    sw.appendChild(input); sw.appendChild(el('span'));
    row.appendChild(sw);
    input.addEventListener('change', () => save({ [def.k]: input.checked }));
  } else if (def.t === 'range') {
    input = el('input', { type: 'range', min: def.min, max: def.max, step: def.step });
    valSpan = el('span', { class: 'val' });
    const showVal = (v) => { valSpan.textContent = def.fmt ? def.fmt(Number(v)) : v + (def.unit || ''); };   // [FIX 2026-11-16] def.fmt = własny zapis, np. „0,6×”
    input.addEventListener('input', () => showVal(input.value));
    input.addEventListener('change', () => {
      const v = parseFloat(input.value);
      const patch = { [def.k]: v };
      if (def.k === 'cenzorBufferMs') patch.cenzorPrerollMs = v;
      if (def.k === 'cenzorHoldMs') patch.cenzorPostrollMs = v;
      save(patch);
    });
    row.appendChild(input); row.appendChild(valSpan);
  } else if (def.t === 'text') { // [AGENT-EXP] nowy typ pola: tekstowe (np. klucz API, URL, model)
    input = el('input', { type: def.secret ? 'password' : 'text', placeholder: def.placeholder || '' });
    input.style.width = '100%';   // [VOX] kolory i obramowanie z options.html
    input.addEventListener('change', () => save({ [def.k]: input.value }));
    row.appendChild(input);
  } else if (def.t === 'textarea') { // AI Chrome: edytowalny prompt lektorski
    row.style.cssText = 'flex-direction:column;align-items:stretch;gap:8px;';
    lbl.style.flex = 'none';   // w kolumnie 220 px z .lbl to wysokość — robiło pustą dziurę nad polem
    input = el('textarea', { spellcheck: 'false', style: 'min-height:70px;' });
    let t = null;
    input.addEventListener('input', () => { clearTimeout(t); t = setTimeout(() => save({ [def.k]: input.value }), 500); });
    row.appendChild(input);
  } else {
    input = el('select');
    def.options.forEach(([v, t]) => input.appendChild(el('option', { value: v }, t)));
    input.addEventListener('change', () => {
      if (def.k === 'extTrEngine') save({ extTrEngine: input.value, extTrOn: input.value !== 'lokalny' });
      else save({ [def.k]: def.num ? Number(input.value) : input.value });   // [VOX] num: liczba zamiast tekstu
    });
    row.appendChild(input);
  }
  input.setAttribute('aria-label', def.label);   // [AGENT-EXP] 2026-12-27: nazwa dla czytnika ekranu
  fields[def.k] = { def, input, valSpan };
  if (def.t !== 'textarea') {   // [AGENT-EXP] 2026-12-27: ↺ przy opcji innej niż domyślna (słownik wymowy to treść użytkownika — bez ↺)
    const r = fields[def.k].reset = el('button', { class: 'domyslna nie', type: 'button', title: 'Przywróć domyślne', 'aria-label': 'Przywróć domyślne' }, '↺');
    lbl.firstChild.appendChild(r);
    r.addEventListener('click', () => { doDomyslnej(fields[def.k]); input.focus(); });
    input.addEventListener('change', () => pokazReset(fields[def.k]));
  }
  return row;
}

function pokazReset(f) {
  if (!f.reset) return;
  const d = f.def, dom = d.t === 'bool' ? f.input.checked === d.def : d.t === 'range' ? Number(f.input.value) === d.def : f.input.value === String(d.def);
  f.reset.classList.toggle('nie', dom);
  if (d.k === 'lektorPanelOn') zaleznePanelu();
  if (d.k === 'captionOverlay') zalezneNakladki();
  if (/^extTr(Other)?Engine$/.test(d.k)) stanTlumaczy();
}
// [AGENT-EXP] 2026-12-27: „Tłumacz w internecie” działa tylko przy „Chrome na komputerze”; uwaga, gdy wybrany tłumacz nie zna języka lektora (np. Bing — suahili zna, wolof nie)
async function stanTlumaczy() {
  const { umie } = await import('../lang/jezyki.js'), a = fields.extTrEngine, z = fields.extTrOtherEngine;
  z.input.disabled = a.input.value !== 'lokalny';
  [a, z].forEach((f) => {
    if (!f.uwaga) { f.uwaga = el('div', { role: 'status', class: 'uwaga' }); f.input.closest('.row').querySelector('.lbl').appendChild(f.uwaga); }
    const nie = !f.input.disabled && !['lokalny', 'rotacja'].includes(f.input.value) && !umie(f.input.value, cel());
    f.uwaga.textContent = nie ? '⚠ Ten tłumacz nie zna języka lektora — tłumaczy drugi.' : '';
  });
}
function zalezneNakladki() { ['captionOriginal', 'captionBlok', 'captionSize'].forEach((k) => { fields[k].input.disabled = !fields.captionOverlay.input.checked; }); }
function zaleznePanelu() { ['lektorControlsOn', 'uiScale'].forEach((k) => { fields[k].input.disabled = !fields.lektorPanelOn.input.checked; }); }
function doDomyslnej(f) {   // przez zdarzenia pola, więc zapis idzie tą samą drogą co zmiana ręką (samo usunięcie klucza nie dociera do działającego lektora)
  if (f.def.t === 'bool') f.input.checked = f.def.def; else f.input.value = String(f.def.def);
  f.input.dispatchEvent(new Event('input'));
  f.input.dispatchEvent(new Event('change'));
}
function applyValues(data) {
  Object.keys(fields).forEach((k) => {
    const f = fields[k];
    if (!f.def) return; // __domainWl/__domainBl — listy domen wypełniane osobno niżej
    let v = data[k];
    if (v === undefined || v === null) v = f.def.def;
    if (k === 'extTrEngine' && data.extTrOn !== true) v = 'lokalny'; // sieć wyłączona = pozycja „lokalny”
    if (k === 'extTrInterval' && v === '10min') v = '5min'; // [AGENT-EXP] 2026-10-17: 10 min usunięte — tło liczy je jak 5 min
    if (v === 'deepl') v = 'bing';   // DeepL usunięty (404); tak samo liczy ext_net.js
    if (f.def.t === 'bool') f.input.checked = !!v;
    else {
      f.input.value = String(v);
      if (f.input.tagName === 'SELECT' && f.input.selectedIndex < 0) f.input.value = String(f.def.def);
      if (f.valSpan) f.valSpan.textContent = f.def.fmt ? f.def.fmt(Number(v)) : f.input.value + (f.def.unit || '');
    }
    pokazReset(f);
  });
}

// ---------------- Listy domen ----------------
// [FIX 2026-11-02] 📋 przełącznik „Tylko domeny z listy” (domainListsOn, domyślnie WŁ.) i „📥 Wpisz domeny lektora”;
// zasady list w assets/domain_lists.js (te same w skryptach stron, w tle i w popupie).
function buildDomainLists() {
  // [AGENT-EXP] 2026-12-12: zamiast dwóch pól tekstowych — jedna lista domen z przełącznikiem 🟢/⚪ i 🗑 przy każdej
  // oraz polem „➕ Dodaj”. Zapis bez zmian: włączone = domainWhitelist, wyłączone = dodatkowo domainBlacklist
  // (czarna wygrywa), więc popup, tło i skrypty stron działają jak dotąd. Logika: __LektorDomains.rows / removeHost.
  const D0 = window.__LektorDomains;
  const s = section('📋 Domeny lektora', ['Strony, na których lektor ma działać. Na wyłączonych milczy.', 'Lektor uruchamia się TYLKO na włączonych domenach (i ich subdomenach, np. youtube.com → m.youtube.com) — na pozostałych stronach nie działa i nie zużywa procesora. Wyłączona domena zostaje na liście: tam lektor milczy, dopóki jej nie włączysz.'], true, 'domeny');
  s.appendChild(buildRow({ k: 'domainListsOn', t: 'bool', def: true, label: '📋 Tylko domeny z listy', krotko: 'Włączone = lektor działa tylko na domenach włączonych na liście.', hint: 'Włączone (domyślnie): lektor tylko na włączonych domenach z listy. Wyłączone: lektor działa na każdej stronie, na której się uruchomi — lista zostaje zapisana na później. Ten sam przełącznik jest w popupie.' }));
  // wl / bl trzymają tekst list (jak dawniej pola tekstowe) — przypisanie .value od razu odświeża listę
  const st = { w: '', b: '' };
  const wl = { get value() { return st.w; }, set value(v) { st.w = String(v || ''); render(); } };
  const bl = { get value() { return st.b; }, set value(v) { st.b = String(v || ''); render(); } };
  const addRow = el('div', { style: 'display:flex;flex-wrap:wrap;gap:8px;margin-top:10px;' });
  const addIn = el('input', { type: 'text', placeholder: 'wpisz domenę albo wklej adres strony, np. cda.pl', spellcheck: 'false', style: 'flex:1 1 260px;' });
  const addBtn = el('button', { class: 'btn', type: 'button' }, '➕ Dodaj');
  addRow.appendChild(addIn); addRow.appendChild(addBtn);
  s.appendChild(addRow);
  const addInfo = el('div', { class: 'note' }, '');
  s.appendChild(addInfo);
  const listBox = el('div', { class: 'domeny' });   // [AGENT-EXP] 2026-12-27: kafelki w kolumnach
  s.appendChild(listBox);
  const commit = (patch) => { if ('domainWhitelist' in patch) st.w = patch.domainWhitelist; if ('domainBlacklist' in patch) st.b = patch.domainBlacklist; save(patch); render(); };
  // włączenie: zdejmij z czarnej listy domenę i wpisy, które ją obejmują (cda.pl przy ebd.cda.pl)
  const unblock = (d) => { let b = st.b; D0.parse(b).forEach((x) => { if (D0.matches(d, [x])) b = D0.removeHost(b, x); }); return b; };
  function render() {
    listBox.textContent = '';
    const rows = D0.rows(st.w, st.b);
    if (!rows.some((r) => r.d)) listBox.appendChild(el('div', { class: 'note naglowek' }, '🌍 Lista jest pusta — lektor działa wszędzie. Dodaj domenę powyżej albo kliknij „📥 Wpisz domeny lektora”.'));
    rows.forEach((r, i) => {
      if (r.head != null) {
        const dalej = rows.slice(i + 1), koniec = dalej.findIndex((x) => x.head != null), ile = koniec < 0 ? dalej.length : koniec;
        if (!ile) return;   // nagłówek bez domen (np. stary dopisek „jedna domena na linię”)
        const h = el('div', { class: 'naglowek' });
        h.appendChild(el('span', null, r.head)); h.appendChild(el('span', { class: 'lay-count' }, String(ile)));
        listBox.appendChild(h);
        return;
      }
      const line = el('div', { class: 'domena' + (r.on ? '' : ' wyl') });
      const sw = el('label', { class: 'sw', title: r.on ? 'Włączona — kliknij, by wyłączyć lektora na tej domenie' : 'Wyłączona — kliknij, by włączyć' });
      const cb = el('input', { type: 'checkbox', 'aria-label': r.d });
      cb.checked = r.on;
      cb.addEventListener('change', () => {
        if (cb.checked) commit({ domainBlacklist: unblock(r.d) });
        else commit({ domainBlacklist: D0.addHost(st.b, r.d) || st.b });
      });
      sw.appendChild(cb); sw.appendChild(el('span'));
      const name = el('span', { class: 'nazwa', title: r.d }, r.d);
      const del = el('button', { class: 'usun', type: 'button', title: 'Usuń domenę z listy', 'aria-label': 'Usuń domenę z listy' }, '🗑');
      del.addEventListener('click', () => commit({ domainWhitelist: D0.removeHost(st.w, r.d), domainBlacklist: D0.removeHost(st.b, r.d) }));
      line.appendChild(sw); line.appendChild(name); line.appendChild(del);
      listBox.appendChild(line);
    });
  }
  const addDomain = () => {
    const d = D0.norm(addIn.value);
    if (!d) { addInfo.textContent = '⚠ To nie wygląda na domenę.'; return; }
    const w = D0.addHost(st.w, d) || st.w;
    commit({ domainWhitelist: w, domainBlacklist: unblock(d) });
    addInfo.textContent = '➕ Dodano i włączono: ' + d;
    addIn.value = '';
  };
  addBtn.addEventListener('click', addDomain);
  addIn.addEventListener('keydown', (e) => { if (e.key === 'Enter') addDomain(); });
  const fillBtn = el('button', { class: 'btn', type: 'button', title: 'Serwisy z lektorem wbudowanym, strony zapamiętane przez Łowcę (z odtwarzaczami), Kreator napisów, strony z napisami z pliku / baz, OCR. Niczego nie usuwa.' }, '📥 Wpisz domeny lektora');
  fillBtn.addEventListener('click', () => {
    const D = window.__LektorDomains;
    if (!D) return;
    chrome.storage.local.get(D.SOURCE_KEYS, (all) => {
      const r = D.fill(wl.value, Object.assign({}, all || {}, { domainWhitelist: wl.value, domainBlacklist: bl.value }));
      if (!r.added.length) { addInfo.textContent = '✔ Wszystkie domeny lektora już są na liście.'; return; }
      commit({ domainWhitelist: r.text });
      addInfo.textContent = '➕ Dopisano: ' + r.added.join(', ');
    });
  });
  addRow.appendChild(fillBtn);
  const uwaga = el('div', { class: 'note' });
  dodajOpis(uwaga, ['Zmiana działa od razu na otwartych kartach. Pusta lista = lektor działa wszędzie.', 'Zmiana działa od razu na otwartych kartach. Liczy się strona z paska adresu — odtwarzacz w ramce z innej domeny działa razem z nią (wyłączona domena milczy też jako ramka na innych stronach). Nową stronę dopiszesz też w popupie („📋 ➕ Dodaj tę stronę”); „🔍 Szukaj napisów” i „🌐 bazy napisów” dopisują ją same. Pusta lista = lektor wszędzie.']);
  s.appendChild(uwaga);
  fields.__domainWl = { ta: wl }; fields.__domainBl = { ta: bl };
  // zmiana z popupu („➕ Dodaj tę stronę”) albo z tła (Łowca) — pokaż od razu
  chrome.storage.onChanged.addListener((ch, area) => {
    if (area !== 'local') return;
    if (ch.domainWhitelist) st.w = String(ch.domainWhitelist.newValue || '');
    if (ch.domainBlacklist) st.b = String(ch.domainBlacklist.newValue || '');
    if (ch.domainWhitelist || ch.domainBlacklist) render();
  });
}

// ---------------- Kreator napisów ----------------
// [AGENT-EXP] 2026-12-27: od nowa. Główna droga: wybrana karta → 🎯 → klik w napisy; zapisuje tło (KREATOR_PICK_SAVE, ta sama droga co popup).
// Ręczne narzędzia (szukanie tekstu, selektor) zwinięte. Zmiany zawsze na świeżych danych ze storage, bo źródła dopisują też popup i Łowca.
let zrodla = {}, zrodlaOn = {}, zrodlaRamki = {};
let kCzeka = 0;   // karta, na której trwa wskazywanie zaczęte tutaj
const kObj = (v) => (v && typeof v === 'object' ? v : {});

function tabHost(tab) {
  try { return new URL(tab.url).hostname.replace(/^www\./, '').toLowerCase(); } catch (e) { return ''; }
}
function kKarta() {
  const o = $('kKarta').selectedOptions[0];
  return o && o.value ? { id: Number(o.value), host: o.dataset.host } : null;
}
// lista otwartych stron www, ostatnio używana pierwsza; host = karta z popupu (#kreator=domena)
async function kKarty(host) {
  const pole = $('kKarta'), byla = pole.dataset.reczna ? pole.value : '';
  const tabs = (await chrome.tabs.query({ url: ['http://*/*', 'https://*/*'] })).sort((a, b) => (b.lastAccessed || 0) - (a.lastAccessed || 0));
  pole.replaceChildren(...tabs.map((t) => {
    const o = el('option', { value: t.id }, tabHost(t) + ' — ' + String(t.title || '').slice(0, 80));
    o.dataset.host = tabHost(t);
    return o;
  }));
  if (!tabs.length) pole.appendChild(el('option', { value: '' }, MLi18n.t('Otwórz film w karcie obok')));
  const zPopupu = host && tabs.find((t) => tabHost(t) === host);
  if (zPopupu) { pole.value = zPopupu.id; pole.dataset.reczna = '1'; }
  else if (byla && tabs.some((t) => String(t.id) === byla)) pole.value = byla;
  else delete pole.dataset.reczna;
  $('kWskaz').disabled = !tabs.length;
  const k = kKarta();
  if (k && !$('kHost').dataset.reczna) $('kHost').value = k.host;
}
// komunikat; probki = teksty ze strony (nie tłumaczymy ich)
function kMow(tekst, cls, probki) {
  const box = $('kResult');
  box.className = 'live' + (cls ? ' ' + cls : '');
  box.textContent = '';
  box.appendChild(el('div', null, tekst));
  (probki || []).filter(Boolean).forEach((p) => box.appendChild(el('div', { class: 'note', 'data-noi18n': '' }, '„' + p + '”')));
}
async function kZapytaj(msg) {
  const k = kKarta();
  if (!k) return { error: 'Brak otwartej karty ze stroną www — otwórz film w karcie obok.' };
  await chrome.runtime.sendMessage({ action: 'KREATOR_TOOLS', tabId: k.id }).catch(() => null);   // narzędzia we wszystkich ramkach, także odtwarzacza
  const r = await chrome.tabs.sendMessage(k.id, msg).catch(() => null);
  return r || { error: 'Ta strona nie pozwala na Kreatora (strona systemowa albo sklep Chrome).' };
}
async function kZmien(f) {
  const d = await chrome.storage.local.get(['customSources', 'customSourcesOn']);
  const cs = kObj(d.customSources), on = kObj(d.customSourcesOn);
  f(cs, on);
  save({ customSources: cs, customSourcesOn: on });   // listę odświeży storage.onChanged
}
function kLista() {
  const box = $('kLista'), hosty = Object.keys(zrodla).filter((h) => Array.isArray(zrodla[h]) && zrodla[h].length).sort();
  box.textContent = '';
  if (!hosty.length) { box.appendChild(el('div', { class: 'note' }, 'Nic jeszcze nie zapisano.')); return; }
  hosty.forEach((h) => {
    const wl = zrodlaOn[h] !== false, r = el('div', { class: 'domena zrodlo' + (wl ? '' : ' wyl') });
    const sw = el('label', { class: 'sw', title: 'Czytaj z tego miejsca' }), cb = el('input', { type: 'checkbox', 'aria-label': h });
    cb.checked = wl;
    cb.addEventListener('change', () => kZmien((cs, on) => { on[h] = cb.checked; }));
    sw.appendChild(cb); sw.appendChild(el('span'));
    r.appendChild(sw);
    const strony = Object.keys(zrodlaRamki).filter((s) => Array.isArray(zrodlaRamki[s]) && zrodlaRamki[s].includes(h));
    const n = el('div', { class: 'nazwa' });
    n.appendChild(el('span', { 'data-noi18n': '' }, h));
    if (strony.length) {
      const o = el('div', { class: 'note' }); o.appendChild(el('span', null, 'odtwarzacz na stronie')); o.appendChild(el('span', { 'data-noi18n': '' }, ' ' + strony.join(', ')));
      n.appendChild(o);
    }
    r.appendChild(n);
    const lista = el('div', { class: 'selektory' });
    zrodla[h].forEach((sel) => {
      const c = el('span', { class: 'selektor' });
      c.appendChild(el('code', { title: sel }, sel));
      const x = el('button', { class: 'usun', type: 'button', title: 'Usuń to źródło', 'aria-label': 'Usuń to źródło' }, '🗑');
      x.addEventListener('click', () => kZmien((cs, on) => {
        cs[h] = (Array.isArray(cs[h]) ? cs[h] : []).filter((y) => y !== sel);
        if (!cs[h].length) { delete cs[h]; delete on[h]; }
      }));
      c.appendChild(x);
      lista.appendChild(c);
    });
    r.appendChild(lista);
    box.appendChild(r);
  });
}
async function kWskaz() {
  const k = kKarta();
  if (!k) return;
  kCzeka = k.id;
  const r = await chrome.runtime.sendMessage({ action: 'KREATOR_PICK_SAVE', tabId: k.id }).catch(() => null);
  if (!r || !r.ok) { kCzeka = 0; kMow('❌ ' + ((r && r.error) || 'brak odpowiedzi'), 'err'); return; }
  kMow('🎯 Najedź myszką na napisy i kliknij. Zapiszę je i wrócę tutaj. Esc = anuluj.', 'warn');
  const tab = await chrome.tabs.update(k.id, { active: true }).catch(() => null);
  if (tab) chrome.windows.update(tab.windowId, { focused: true }).catch(() => {});
}
async function kKoniec(wynik) {   // koniec wskazywania zaczętego tutaj: komunikat i powrót do Ustawień
  if (!kCzeka) return;
  kCzeka = 0;
  if (!wynik) kMow('⏹ Wskazywanie anulowane.');
  else if (wynik.ok) kMow('✅ Zapisano. Lektor będzie czytał z tego miejsca na ' + wynik.host + '.', '', [wynik.text]);
  else kMow('⚠ Nie zapisano — ' + (wynik.error || 'błąd zapisu'), 'err');
  const ja = await chrome.tabs.getCurrent();
  if (ja) { chrome.tabs.update(ja.id, { active: true }); chrome.windows.update(ja.windowId, { focused: true }).catch(() => {}); }
}
async function kTestuj() {
  const sel = $('kSel').value.trim();
  if (!sel) { kMow('Wpisz selektor.', 'warn'); return; }
  kMow('⏳ Testuję…', 'warn');
  const r = await kZapytaj({ action: 'KREATOR_TEST', selector: sel });
  if (r.error) { kMow('❌ ' + r.error, 'err'); return; }
  if (!r.count) { kMow('Nic nie znaleziono. Napis musi być teraz widoczny na filmie.', 'warn'); return; }
  $('kHost').value = r.host;   // tam, gdzie napisy naprawdę są (ramka odtwarzacza ma swoją domenę)
  kMow((r.count > 5 ? '⚠ Pasuje do wielu miejsc: ' : '✅ Znaleziono: ') + r.count + ' · ' + r.host, r.count > 5 ? 'warn' : '', r.samples);
}
async function kSzukaj() {
  const t = $('kFind').value.trim();
  if (!t) return;
  kMow('⏳ Szukam…', 'warn');
  const r = await kZapytaj({ action: 'KREATOR_FIND', text: t });
  if (r.error) { kMow('❌ ' + r.error, 'err'); return; }
  if (!r.results.length) { kMow('Nie znaleziono tekstu na stronie.', 'warn'); return; }
  kMow('Wybierz miejsce z napisami:');
  r.results.forEach((x) => {
    const b = el('button', { class: 'btn wynik', type: 'button', 'data-noi18n': '' });
    b.appendChild(el('code', null, x.selector)); b.appendChild(el('span', null, x.text));
    b.addEventListener('click', () => { $('kSel').value = x.selector; $('kHost').value = r.host; kTestuj(); });
    $('kResult').appendChild(b);
  });
}
async function kDodaj() {
  const host = window.__LektorDomains.norm($('kHost').value), sel = $('kSel').value.trim();
  if (!host || !sel) { kMow('Podaj domenę i selektor', 'err'); return; }
  // [FIX 2026-11-02] błędny selektor nie trafia do zapisu (wyłączałby czytanie napisów na tej domenie)
  try { document.createDocumentFragment().querySelector(sel); } catch (e) { kMow('❌ Błędny selektor CSS: ' + sel, 'err'); return; }
  const k = kKarta();
  const r = await chrome.runtime.sendMessage({ action: 'KREATOR_DODAJ', host, selector: sel, tabId: k ? k.id : null }).catch(() => null);
  if (!r || !r.ok) { kMow('❌ ' + ((r && r.error) || 'brak odpowiedzi'), 'err'); return; }
  $('kSel').value = '';
  kMow('✅ Zapisano. Lektor będzie czytał z tego miejsca na ' + r.host + '.');
}

function buildKreator() {
  const s = section('🧪 Kreator napisów — własne źródła', ['Gdy lektor nie widzi napisów na stronie, wskaż mu je myszką.', 'Włącz film z widocznymi napisami, wybierz tutaj jego kartę i kliknij „🎯 Wskaż napisy myszką”. Na filmie niebieska ramka pokaże, co lektor złapie. Kółkiem myszy albo strzałkami ↑ ↓ powiększasz i zmniejszasz ramkę, klik zapisuje. Działa na każdej stronie z filmem oprócz Netflixa, który czyta napisy z pliku. Napisy w obcym języku lektor najpierw tłumaczy.'], true, 'kreator');
  const linia = (...co) => { const d = el('div', { class: 'linia' }); co.forEach((x) => d.appendChild(x)); return d; };
  const przycisk = (txt, f, cls, id) => { const b = el('button', { class: 'btn' + (cls ? ' ' + cls : ''), type: 'button' }, txt); if (id) b.id = id; b.addEventListener('click', f); return b; };
  const pole = (id, ph, f, styl) => { const i = el('input', { type: 'text', id, placeholder: ph, spellcheck: 'false', style: styl }); i.addEventListener('keydown', (e) => { if (e.key === 'Enter') f(); }); return i; };
  const karta = el('select', { id: 'kKarta', 'aria-label': 'Karta z filmem', 'data-noi18n': '' });
  karta.addEventListener('change', () => { karta.dataset.reczna = '1'; delete $('kHost').dataset.reczna; $('kHost').value = (kKarta() || { host: '' }).host; });
  s.appendChild(el('b', { class: 'etykieta' }, 'Karta z filmem'));
  s.appendChild(linia(karta, przycisk('🎯 Wskaż napisy myszką', kWskaz, 'primary', 'kWskaz')));
  s.appendChild(el('div', { id: 'kResult', class: 'live', role: 'status' }));
  s.appendChild(el('b', { class: 'etykieta' }, 'Zapisane miejsca z napisami'));
  s.appendChild(el('div', { id: 'kLista' }));

  const d = el('details', { class: 'reczne' });
  d.appendChild(el('summary', null, 'Ręcznie (selektor CSS)'));
  d.appendChild(el('div', { class: 'note' }, 'Gdy wskazanie myszką nie wystarcza: znajdź miejsce po tekście napisu albo wpisz selektor.'));
  d.appendChild(linia(pole('kFind', 'wpisz słowo albo zdanie, które widać w napisach', kSzukaj, 'flex:1 1 260px;'), przycisk('🔎 Szukaj', kSzukaj)));
  const host = pole('kHost', 'domena, np. youtube.com', kDodaj, 'flex:0 1 220px;');
  host.addEventListener('input', () => { host.dataset.reczna = '1'; });
  d.appendChild(linia(host, pole('kSel', '.selektor-kontenera-napisow', kTestuj, 'flex:1 1 260px;'), przycisk('🧪 Testuj', kTestuj), przycisk('💾 Dodaj', kDodaj)));
  s.appendChild(d);

  window.addEventListener('focus', () => kKarty());   // karty otwarte w międzyczasie
  chrome.storage.onChanged.addListener((ch, area) => {
    if (area !== 'local') return;
    if (ch.customSources) zrodla = kObj(ch.customSources.newValue);
    if (ch.customSourcesOn) zrodlaOn = kObj(ch.customSourcesOn.newValue);
    if (ch.kreatorFrameHosts) zrodlaRamki = kObj(ch.kreatorFrameHosts.newValue);
    if (ch.customSources || ch.customSourcesOn || ch.kreatorFrameHosts) kLista();
    const w = ch.kreatorLastPick && ch.kreatorLastPick.newValue;
    if (w && w.tabId === kCzeka) kKoniec(w);
  });
  chrome.runtime.onMessage.addListener((msg, sender) => { if (msg && msg.action === 'KREATOR_PICK_CANCEL' && sender.tab && sender.tab.id === kCzeka) kKoniec(null); });
}

// ---------------- Łowca: zapamiętane domeny (lowcaSites, background.js) ----------------
// Domeny, na których Łowca znalazł napisy — tam Łowca + lektor startują same i napisy idą prosto do lektora.
function renderLowcaSites(sites) {
  const box = $('lowcaSitesList'); if (!box) return;
  box.textContent = '';
  const hosts = Object.keys(sites || {}).sort((a, b) => (sites[b].ts || 0) - (sites[a].ts || 0));
  if (!hosts.length) { box.appendChild(el('div', { class: 'note' }, 'Jeszcze nic. Kliknij „🔍 Szukaj napisów” w popupie na stronie z filmem — gdy Łowca znajdzie napisy, domena zapisze się tutaj sama.')); return; }
  hosts.forEach((h) => {
    const s = sites[h] || {};
    const c = el('div', { class: 'chip' });
    c.appendChild(el('b', null, h));
    const extra = (s.frames && s.frames.length ? ' + odtwarzacz: ' + s.frames.join(', ') : '') + (s.ts ? ' · ostatnio ' + new Date(s.ts).toLocaleDateString() : '');
    if (extra) c.appendChild(document.createTextNode(extra));
    const x = el('span', { class: 'x', title: 'Zapomnij tę domenę' }, '✕');
    x.addEventListener('click', () => {
      chrome.storage.local.get('lowcaSites', (r) => {
        const all = (r && r.lowcaSites) || {};
        delete all[h];
        save({ lowcaSites: all });
        renderLowcaSites(all);
      });
    });
    c.appendChild(x);
    box.appendChild(c);
  });
}
function buildLowcaSites() {
  const s = section('🔍 Łowca — zapamiętane strony', ['Strony, na których Łowca znalazł napisy. Tam lektor startuje sam. ✕ = zapomnij.', 'Gdy Łowca znajdzie napisy, zapisuje domenę (i domenę odtwarzacza w ramce). Na tych stronach Łowca i lektor uruchamiają się same, a znalezione napisy trafiają prosto do lektora (nie-polskie są tłumaczone). ✕ = zapomnij domenę. Po zmianie odśwież kartę.'], true);
  s.appendChild(el('div', { id: 'lowcaSitesList' }));
  chrome.storage.local.get('lowcaSites', (r) => renderLowcaSites((r && r.lowcaSites) || {}));
  chrome.storage.onChanged.addListener((ch, area) => { if (area === 'local' && ch.lowcaSites) renderLowcaSites(ch.lowcaSites.newValue || {}); });
}

// ---------------- Tłumacz napisów ----------------
// [AGENT-EXP] 2026-12-27: plik (albo napisy z filmu) → tłumaczenie → .srt albo wprost do lektora (klucz fileSubs, jak w popupie).
// „Automatycznie” = ta sama droga co całe napisy filmu (EXT_TR_LIST w ext_net.js: słownik fraz, pamięć, kontekst, pakiet Chrome
// albo chmura). „AI w Chrome” = Gemini Nano na tej stronie, kwestia po kwestii. Wczytywanie plików: src/popup/plik_napisow.js.
const AI_MEM_KEY = 'aiTranslationMemory';
const AI_MEM_MAX = 5000;
const AIT_PROMPT_KEY = 'aitPrompt';
// [AGENT-EXP] 2026-12-26: 🌍 język lektora (assets/i18n.js)
const cel = () => MLi18n.tgt();
const celPo = () => new Intl.DisplayNames(['pl'], { type: 'language' }).of(cel());
const aitPrompt = () => (cel() === 'pl' ? AIT_PROMPT_DEF : AIT_PROMPT_DEF.replace('język polski', 'język: ' + celPo()));
const AIT_PROMPT_DEF = 'Przetłumacz poniższe napisy na język polski, zachowując czasy i formatowanie, dbając o naturalny kontekst filmowy.';
const AIT_ARROW = /(\d{1,2}:\d{2}(?::\d{2})?[.,]\d{1,3})\s*-->\s*(\d{1,2}:\d{2}(?::\d{2})?[.,]\d{1,3})/;
const AIT_LANGS = [
  ['auto', 'Wykryj automatycznie'], ['en', 'angielski'], ['de', 'niemiecki'], ['fr', 'francuski'], ['es', 'hiszpański'],
  ['it', 'włoski'], ['pt', 'portugalski'], ['nl', 'niderlandzki'], ['ru', 'rosyjski'], ['uk', 'ukraiński'], ['cs', 'czeski'],
  ['sv', 'szwedzki'], ['tr', 'turecki'], ['ja', 'japoński'], ['ko', 'koreański'], ['zh', 'chiński'], ['hi', 'hindi'], ['ar', 'arabski']
];

function aitHash(s) { // ten sam hash co aiHash w background/ext_net.js — wspólna pamięć tłumaczeń
  s = String(s || '');
  let h1 = 0x811c9dc5, h2 = 0x01000193;
  for (let i = 0; i < s.length; i++) {
    h1 = Math.imul(h1 ^ s.charCodeAt(i), 16777619);
    h2 = Math.imul(h2 + s.charCodeAt(i), 2246822519);
  }
  return (h1 >>> 0).toString(36) + (h2 >>> 0).toString(36);
}
const plikNapisow = import('../popup/plik_napisow.js');

// ---- Silnik „Google — karta Tłumacza” (jak skrypt Tampermonkey 2.9) ----
// Cały plik idzie paczkami ≤4500 znaków (podział po pustych liniach), a wynik czyści filtr SRT.
function aitChunk(text, maxSize = 4500) {
  const chunks = [];
  let cur = '';
  for (const block of String(text || '').split(/\r?\n\s*\r?\n/)) {
    const b = block.trim();
    if (!b) continue;
    if (b.length > maxSize) { if (cur) { chunks.push(cur); cur = ''; } chunks.push(b); continue; }
    if (cur && (cur + '\n\n' + b).length > maxSize) { chunks.push(cur); cur = b; }
    else cur = cur ? cur + '\n\n' + b : b;
  }
  if (cur) chunks.push(cur);
  return chunks;
}
// Dzieli tekst na jednostki do tłumaczenia. SRT/VTT: blok po pustych liniach, linie do
// strzałki „-->” włącznie zostają bez zmian, tłumaczony jest tylko tekst kwestii.
// Bez strzałek (TXT): każda niepusta linia to osobna kwestia.
function aitSplit(raw) {
  // Plik bez pustych linii między blokami (np. po tłumaczeniu) — wstaw je przed „numer + czas”.
  const lines = String(raw || '').replace(/\r/g, '').replace(/(?<!\n|(?:^|\n)\d+)\n(\d+\n)?(?=[^\n]*-->)/g,'\n\n$1').split('\n');
  const timed = lines.some((l) => AIT_ARROW.test(l));
  const units = []; // { head: [linie bez zmian], text: [linie do tłumaczenia] } albo { sep: '' }
  if (!timed) {
    lines.forEach((l) => units.push(l.trim() ? { head: [], text: [l] } : { sep: l }));
    return { timed, units };
  }
  let cur = null;
  const flush = () => { if (cur) { units.push(cur); cur = null; } };
  lines.forEach((l) => {
    if (!l.trim()) { flush(); units.push({ sep: l }); return; }
    if (!cur) cur = { head: [], text: [], gotArrow: false };
    if (!cur.gotArrow) { cur.head.push(l); if (AIT_ARROW.test(l)) cur.gotArrow = true; }
    else cur.text.push(l);
  });
  flush();
  // Blok bez strzałki (np. nagłówek WEBVTT) — w całości bez zmian.
  units.forEach((u) => { if (u.sep === undefined && !u.gotArrow) { u.head = u.head.concat(u.text); u.text = []; } });
  return { timed, units };
}
function aitJoin(units) {
  return units.map((u) => (u.sep !== undefined ? u.sep : u.head.concat(u.text).join('\n'))).join('\n');
}
const aitCzasy = (u) => u.head.map((l) => l.match(AIT_ARROW)).find(Boolean);
// Gotowy .srt: numery od 1, czasy hh:mm:ss,mmm, podział na linie i kursywa bez zmian; null = tekst bez czasów
function aitSrt(raw, fileTs) {
  const { timed, units } = aitSplit(raw);
  if (!timed) return null;
  return units.filter((u) => u.text && u.text.length).map((u, i) => {
    const m = aitCzasy(u);
    return (i + 1) + '\n' + aitMsTs(fileTs(m[1])) + ' --> ' + aitMsTs(fileTs(m[2])) + '\n' + u.text.join('\n') + '\n';
  }).join('\n');
}
// ASS, SBV, MicroDVD → SRT; SRT, VTT i zwykły tekst zostają, jak są
function aitNaSrt(raw, parseSubsFile) {
  if (AIT_ARROW.test(raw) || !/^(Dialogue:|\{\d+\}\{\d+\})/im.test(raw)) return raw;
  return parseSubsFile(raw).map((c, i) => (i + 1) + '\n' + aitMsTs(c.startMs) + ' --> ' + aitMsTs(c.endMs) + '\n' + c.text + '\n').join('\n');
}
// Tłumaczenie przychodzi jedną linią: dialog wraca do osobnych linii, kwestia w całości kursywą zostaje kursywą
function aitWstaw(u, t) {
  if (u.text.length > 1 && u.text.every((l) => /^\s*(<[^>]+>)?\s*[-–—]/.test(l))) t = t.replace(/\s+([-–—]\s*\p{Lu})/gu, '\n$1');
  if (/^\s*<i>[^]*<\/i>\s*$/i.test(u.text.join('\n')) && !/<i>/i.test(t)) t = '<i>' + t + '</i>';
  u.text = t.split('\n');
}
async function aitMemSave(pairs, engine) {
  if (!pairs.length) return;
  try {
    const r = await chrome.storage.local.get([AI_MEM_KEY, 'pamiecTlumaczenOn']);
    if (r.pamiecTlumaczenOn === false) return;   // [AGENT-EXP] 2026-11-26: przełącznik 💾 Pamięć tłumaczeń
    const mem = (r && r[AI_MEM_KEY] && typeof r[AI_MEM_KEY] === 'object') ? r[AI_MEM_KEY] : {};
    const now = Date.now();
    pairs.forEach(([src, pl]) => { if (src && pl) mem[aitHash((cel() === 'pl' ? '' : cel() + '|') + src)] = { src: String(src).slice(0, 2000), pl: String(pl).slice(0, 2000), engine, ts: now }; });
    const keys = Object.keys(mem);
    if (keys.length > AI_MEM_MAX) {
      keys.sort((a, b) => (mem[a].ts || 0) - (mem[b].ts || 0));
      for (let i = 0; i < keys.length - AI_MEM_MAX; i++) delete mem[keys[i]];
    }
    await chrome.storage.local.set({ [AI_MEM_KEY]: mem });
  } catch (e) { /* quota — tłumaczenie i tak jest w polu wyniku */ }
}
// [AGENT-EXP] 2026-11-29: 📺 podgląd na żywo — napisy wczytane przez lektora w karcie z filmem (YouTube, Netflix, inne),
// z czasami; bieżąca kwestia (wg czasu filmu) podświetlona i przewijana. Dane: window.lektorCenzor.viewer() w cenzor_main.js.
// Pole „Zawartość / wynik” dostaje te napisy jako .srt — można je od razu przetłumaczyć albo pobrać.
const aitMsTs = (ms) => { ms = Math.max(0, Math.round(ms)); const p = (n, w) => String(n).padStart(w, '0');
  return p(Math.floor(ms / 3600000), 2) + ':' + p(Math.floor(ms / 60000) % 60, 2) + ':' + p(Math.floor(ms / 1000) % 60, 2) + ',' + p(ms % 1000, 3); };
function aitLiveView(content, onName) {
  const btn = el('button', { class: 'btn' }, '📺 Napisy z filmu na żywo');
  const box = el('div', { style: 'display:none;position:relative;height:260px;overflow:auto;margin-top:6px;border:1px solid var(--line, #444);border-radius:8px;padding:4px;font-size:13px;' });
  const head = el('div', { class: 'note', style: 'position:sticky;top:0;background:var(--card, #1e1b4b);padding:4px;z-index:1;' }, 'Szukam karty z filmem…');
  const rows = el('div');
  box.appendChild(head); box.appendChild(rows);
  let timer = null, tabId = null, sig = '', list = [], cur = -1, hover = false;
  box.addEventListener('mouseenter', () => { hover = true; });   // przeglądasz listę — nie przewijamy pod ręką
  box.addEventListener('mouseleave', () => { hover = false; });

  const ask = (id) => chrome.scripting.executeScript({ target: { tabId: id, allFrames: true }, world: 'MAIN',
    func: (s) => (window.lektorCenzor && window.lektorCenzor.viewer) ? window.lektorCenzor.viewer(s) : null, args: [sig] })
    .then((rs) => rs.map((r) => r.result).filter((r) => r && (r.n > 0 || r.t >= 0)).sort((a, b) => b.n - a.n)[0] || null)
    .catch(() => null);
  async function pick() {   // karta z filmem: najpierw ta, co gra dźwięk, potem ostatnio używana
    const tabs = (await chrome.tabs.query({})).filter((t) => /^https?:/.test(t.url || ''))
      .sort((a, b) => (!!b.audible - !!a.audible) || ((b.lastAccessed || 0) - (a.lastAccessed || 0))).slice(0, 6);
    for (const t of tabs) { const r = await ask(t.id); if (r && r.n > 0) return [t.id, r]; }
    return [null, null];
  }
  function render(r) {
    list = r.cues || []; cur = -1; rows.textContent = '';
    list.forEach((c, i) => {
      const row = el('div', { style: 'padding:3px 6px;border-radius:6px;' });
      row.appendChild(el('span', { style: 'color:var(--muted);font-family:monospace;font-size:12px;' }, aitMsTs(c[0]) + ' → ' + aitMsTs(c[1]) + '  '));
      row.appendChild(el('span', { 'data-noi18n': '' }, c[2]));
      if (c[3] && c[3] !== c[2]) row.appendChild(el('div', { 'data-noi18n': '', style: 'color:var(--muted);font-size:12px;' }, c[3]));
      rows.appendChild(row);
    });
    content.value = list.map((c, i) => (i + 1) + '\n' + aitMsTs(c[0]) + ' --> ' + aitMsTs(c[1]) + '\n' + c[2]).join('\n\n') + (list.length ? '\n' : '');
    onName(((r.title || 'napisy').replace(/[\\/:*?"<>|]+/g, ' ').trim().slice(0, 80) || 'napisy') + '.srt');
  }
  async function tick() {
    let r = tabId != null ? await ask(tabId) : null;
    if (!r || !r.n) { [tabId, r] = await pick(); sig = ''; if (r && !r.cues) r = await ask(tabId); }   // nowa karta → pełna lista
    if (!timer) return;   // wyłączono w trakcie
    if (!r || !r.n) { head.textContent = '⏳ Brak wczytanych napisów — włącz film z lektorem (YouTube, Netflix, inne). Sprawdzam co sekundę…'; return; }
    if (r.cues) { sig = r.sig; render(r); }
    // ostatnia kwestia, która już się zaczęła
    let i = -1; for (let lo = 0, hi = list.length - 1; lo <= hi;) { const m = (lo + hi) >> 1; if (list[m][0] <= r.t) { i = m; lo = m + 1; } else hi = m - 1; }
    head.textContent = (r.paused ? '⏸ ' : '▶ ') + aitMsTs(r.t).slice(0, 8) + ' · ' + list.length + ' kwestii (' + r.key + ') · ' + (r.title || r.href);
    const moved = i !== cur;
    if (moved && rows.children[cur]) rows.children[cur].style.background = '';
    cur = i;
    const row = rows.children[i];
    if (!row) return;
    row.style.background = r.t <= list[i][1] ? 'rgba(255,212,0,0.30)' : 'rgba(255,255,255,0.10)';   // żółte = mówi teraz, szare = przerwa po niej
    if (moved && !hover) box.scrollTop = row.offsetTop - box.clientHeight / 2 + row.offsetHeight / 2;
  }
  btn.addEventListener('click', () => {
    if (timer) {   // wyłącz — w polu zostają napisy jako .srt
      clearInterval(timer); timer = null;
      box.style.display = 'none'; content.style.display = ''; btn.textContent = '📺 Napisy z filmu na żywo';
      return;
    }
    tabId = null; sig = ''; list = []; cur = -1; rows.textContent = ''; head.textContent = 'Szukam karty z filmem…';
    box.style.display = ''; content.style.display = 'none'; btn.textContent = '⏹ Zakończ podgląd (napisy zostaną w polu)';
    let busy = false;
    timer = setInterval(() => { if (busy) return; busy = true; tick().finally(() => { busy = false; }); }, 1000);
  });
  return { btn, box, stop: () => { if (timer) btn.click(); } };
}

// [AGENT-EXP] 2026-12-26: 📖 wklejony tekst → lektor (src/background/czytaj_tekst.js)
function buildCzytaj() {
  const s = section('📖 Czytaj tekst', ['Wklej tekst, a lektor go przeczyta. Obcy najpierw przetłumaczy.', 'Wklej dowolny tekst, a lektor przeczyta go wybranym głosem (obcy najpierw przetłumaczy na polski). Na stronach: zaznacz tekst → prawy przycisk → „Czytaj lektorem” albo Alt+Shift+3 (drugi raz = stop). Może to być cała książka: po pauzie albo zamknięciu Chrome lektor wznawia od tego samego miejsca. Tekst jest zapisany na tym komputerze, dopóki lektor go nie skończy.'], true, 'czytaj');
  const ta = el('textarea', { spellcheck: 'false', placeholder: 'Wklej tutaj tekst (Ctrl+V)…', 'aria-label': 'Tekst do przeczytania', style: 'min-height:160px;font-size:14px;' });
  s.appendChild(ta);
  const btns = el('div', { class: 'btns' });
  const go = el('button', { class: 'btn primary' }, '▶ Czytaj');
  const stop = el('button', { class: 'btn', id: 'czytajPauza' }, '⏸ Pauza');
  const lab = el('label', { style: 'display:flex;gap:8px;align-items:center;font-size:14px;' });
  const auto = el('input', { type: 'checkbox' });
  lab.appendChild(auto); lab.appendChild(el('span', null, 'Czytaj od razu po wklejeniu'));
  [go, stop, lab].forEach((b) => btns.appendChild(b));
  s.appendChild(btns);
  // [AGENT-EXP] 2026-12-27: miejsce w tekście — z `czytajStan`, który zapisuje czytaj_tekst.js
  const pasek = el('div', { class: 'row', id: 'czytajPasek' }), opis = el('div', { class: 'lbl' });
  const tytul = el('b', { 'data-noi18n': '' }), ile = el('span', { 'data-noi18n': '' });
  opis.appendChild(tytul); opis.appendChild(el('span', null, 'Fragment')); opis.appendChild(ile);
  const suwak = el('input', { type: 'range', min: 1, step: 1, 'aria-label': 'Miejsce w tekście' });
  const odPocz = el('button', { class: 'btn' }, '⏮ Od początku');
  [opis, suwak, odPocz].forEach((x) => pasek.appendChild(x));
  s.appendChild(pasek);
  const st = el('div', { class: 'live', role: 'status' });
  s.appendChild(st);
  const say = (txt, cls) => { st.className = 'live' + (cls ? ' ' + cls : ''); st.textContent = txt; };

  let nr = 0;   // odpowiedź na starsze kliknięcie nie nadpisuje nowszej
  let stan = null, ciagnie = false;
  const gra = () => !!stan && ['start', 'czyta', 'ponawia'].includes(stan.stan);
  const pokazIle = () => { ile.textContent = ' ' + suwak.value + ' / ' + suwak.max + ' · ' + Math.floor((suwak.value - 1) / suwak.max * 100) + '%'; };
  function rysuj(s) {
    stan = s || null;
    const jest = !!stan && stan.stan !== 'koniec';
    stop.textContent = jest && !gra() ? '▶ Wznów' : '⏸ Pauza';
    pasek.style.display = jest && stan.n > 1 ? '' : 'none';
    if (jest && !ciagnie) { suwak.max = stan.n; suwak.value = Math.min(stan.i + 1, stan.n); tytul.textContent = stan.tytul; pokazIle(); }
    if (!stan) return;
    if (stan.stan === 'start') say('⏳ Przygotowuję głos…', 'warn');
    else if (stan.stan === 'czyta') say('🔊 Czytam…');
    else if (stan.stan === 'ponawia') { say('⏳ Coś nie wyszło, próbuję ponownie.', 'warn'); st.appendChild(el('span', null, ' ' + stan.blad)); }
    else if (stan.stan === 'pauza') say('⏸ Pauza.');
    else if (stan.stan === 'blad') say('⛔ ' + stan.blad, 'err');
    else say('✓ Przeczytane.');
  }
  const wyslij = (m) => {
    const my = ++nr;
    if (m.action !== 'CZYTAJ_STOP') say('⏳ Przygotowuję głos…', 'warn');
    chrome.runtime.sendMessage(m, (r) => {
      const err = chrome.runtime.lastError;
      if (my !== nr || (r && (r.ok || r.stop))) return;   // resztę pokazuje rysuj()
      say('⛔ ' + ((r && r.error) || (err && err.message) || 'brak odpowiedzi'), 'err');
    });
  };
  const read = (text) => wyslij({ action: 'CZYTAJ_START', text });
  const odMiejsca = (od) => wyslij({ action: 'CZYTAJ_WZNOW', od });
  go.addEventListener('click', () => read(ta.value));
  stop.addEventListener('click', () => { if (stan && stan.stan !== 'koniec' && !gra()) odMiejsca(suwak.value - 1); else wyslij({ action: 'CZYTAJ_STOP' }); });
  odPocz.addEventListener('click', () => odMiejsca(0));
  suwak.addEventListener('input', () => { ciagnie = true; pokazIle(); });
  suwak.addEventListener('change', () => { ciagnie = false; if (gra()) odMiejsca(suwak.value - 1); });   // w pauzie: „Wznów” ruszy stąd
  chrome.storage.onChanged.addListener((ch, area) => { if (area === 'local' && ch.czytajStan) rysuj(ch.czytajStan.newValue); });
  rysuj(null);
  chrome.storage.local.get('czytajStan', (r) => { if (r.czytajStan && r.czytajStan.stan !== 'koniec') rysuj(r.czytajStan); });
  ta.addEventListener('paste', (e) => { if (auto.checked) read(e.clipboardData.getData('text/plain')); });   // tylko wklejony fragment
  chrome.storage.local.get('czytajPoWklejeniu', (r) => { auto.checked = r.czytajPoWklejeniu !== false; });
  auto.addEventListener('change', () => save({ czytajPoWklejeniu: auto.checked }));
}

function buildSubTranslator() {
  const s = section('🤖 Tłumacz napisów', ['Wczytaj plik z napisami albo napisy z filmu, przetłumacz, a potem pobierz lub daj lektorowi.', 'Czasy kwestii się nie zmieniają. Pliki .ass, .sbv i .sub są zamieniane na .srt. „Automatycznie” tłumaczy tak jak napisy w filmie: ze słownikiem fraz, z sąsiednimi kwestiami, a już przetłumaczone teksty bierze z pamięci.'], true, 'ait');
  const rowEl = (lblB, lblS, ...kids) => {
    const r = el('div', { class: 'row' });
    const l = el('div', { class: 'lbl' });
    l.appendChild(el('b', null, lblB)); l.appendChild(el('span', null, lblS));
    r.appendChild(l); kids.forEach((k) => { if (k.tagName === 'SELECT') k.setAttribute('aria-label', lblB); r.appendChild(k); });
    s.appendChild(r);
    return r;
  };
  const content = el('textarea', { spellcheck: 'false', 'aria-label': 'Zawartość / wynik', placeholder: 'Tutaj pojawią się wczytane napisy lub wynik tłumaczenia…', style: 'min-height:220px;margin-top:10px;' });
  const nazwa = (n) => { srcName = n; fileName.textContent = n; fileName.setAttribute('data-noi18n', ''); oryg = ''; orygBtn.style.display = 'none'; };
  const live = aitLiveView(content, nazwa);

  const file = el('input', { type: 'file', accept: '.srt,.vtt,.ass,.ssa,.sbv,.sub,.txt', style: 'display:none;' });
  const fileBtn = el('button', { class: 'btn' }, '📂 Wybierz plik');
  const fileName = el('span', { class: 'val', style: 'min-width:0;text-align:start;font-weight:400;color:var(--muted);overflow-wrap:anywhere;' }, 'brak pliku');
  rowEl('Plik z napisami', '.srt, .vtt, .ass, .ssa, .sbv, .sub, .txt', fileName, fileBtn, live.btn, file).style.borderTop = 'none';

  const lang = el('select');
  AIT_LANGS.forEach(([v, t]) => lang.appendChild(el('option', { value: v }, t)));
  rowEl('Język napisów', 'Tłumaczenie na język lektora', lang);

  const engine = el('select');
  [['auto', 'Automatycznie — Chrome, a bez pakietu języka chmura'], ['prompt', 'AI w Chrome (Gemini Nano) — z własną instrukcją'], ['gtab', 'Google — karta Tłumacza']]
    .forEach(([v, t]) => engine.appendChild(el('option', { value: v }, t)));
  rowEl('Kto tłumaczy', 'Automatycznie działa najszybciej', engine);

  const instr = el('div'), prompt = el('textarea', { spellcheck: 'false', 'aria-label': 'Własny prompt / instrukcja', style: 'min-height:60px;margin-top:6px;' });
  instr.appendChild(el('b', { style: 'font-size:13px;display:block;margin-top:10px;' }, 'Własny prompt / instrukcja'));
  instr.appendChild(prompt);
  s.appendChild(instr);
  const pokazInstr = () => { instr.style.display = engine.value === 'prompt' ? '' : 'none'; };
  s.appendChild(live.box);
  s.appendChild(content);

  const btns = el('div', { class: 'btns' });
  const goBtn = el('button', { class: 'btn primary' }, '🤖 Tłumacz');
  const stopBtn = el('button', { class: 'btn', style: 'display:none;' }, '⏹ Stop');
  const orygBtn = el('button', { class: 'btn', style: 'display:none;' }, '↩ Oryginał');
  const dlBtn = el('button', { class: 'btn' }, '⬇ Pobierz .srt');
  const lektorBtn = el('button', { class: 'btn' }, '🔊 Wczytaj do lektora');
  [goBtn, stopBtn, orygBtn, dlBtn, lektorBtn].forEach((b) => btns.appendChild(b));
  s.appendChild(btns);
  const st = el('div', { class: 'note', role: 'status' });
  s.appendChild(st);

  let srcName = 'napisy.srt', oryg = '';
  let running = null; // { abort: AbortController, stop: bool }
  const say = (t) => { st.textContent = t; };

  chrome.storage.local.get([AIT_PROMPT_KEY, 'aitEngine', 'aitLang'], (d) => {
    prompt.value = (d && typeof d[AIT_PROMPT_KEY] === 'string' && d[AIT_PROMPT_KEY].trim()) ? d[AIT_PROMPT_KEY] : aitPrompt();
    if (d && d.aitEngine) engine.value = d.aitEngine;
    if (d && d.aitLang) lang.value = d.aitLang;
    if (engine.selectedIndex < 0) engine.selectedIndex = 0;   // dawny „translator” = teraz „auto”
    if (lang.selectedIndex < 0) lang.selectedIndex = 0;
    pokazInstr();
  });
  let pt = null;
  prompt.addEventListener('input', () => { clearTimeout(pt); pt = setTimeout(() => save({ [AIT_PROMPT_KEY]: prompt.value }), 500); });
  engine.addEventListener('change', () => { pokazInstr(); save({ aitEngine: engine.value }); });
  lang.addEventListener('change', () => save({ aitLang: lang.value }));

  fileBtn.addEventListener('click', () => file.click());
  file.addEventListener('change', async () => {
    const f = file.files && file.files[0]; if (!f) return;
    try {
      const { tekstPliku, parseSubsFile } = await plikNapisow, tekst = aitNaSrt(await tekstPliku(f), parseSubsFile);
      live.stop();   // podgląd nadpisałby plik
      content.value = tekst;
      nazwa(f.name);
      const n = aitSplit(tekst).units.filter((u) => u.text && u.text.length).length;
      say('📂 Wczytano „' + f.name + '” — ' + n + ' kwestii. Kliknij „Tłumacz”.');
    } catch (e) { say('❌ Błąd czytania pliku: ' + ((e && e.message) || e)); }
    file.value = '';
  });

  // Gemini Nano: { translate(text, signal), destroy() }
  async function geminiNano(srcLang) {
    if (typeof LanguageModel === 'undefined' || !LanguageModel.create) throw new Error('Brak Prompt API (LanguageModel) — Chrome 138+ z Gemini Nano.');
    const sys = (prompt.value.trim() || aitPrompt()) + '\nOdpowiadaj wyłącznie tłumaczeniem podanej kwestii — bez numerów, czasów, cudzysłowów i komentarzy. Zachowaj podział na linie.';
    const opts = { initialPrompts: [{ role: 'system', content: sys }],
      monitor: (m) => m.addEventListener('downloadprogress', (e) => say('⏬ Pobieram model Gemini Nano: ' + Math.round((e.loaded || 0) * 100) + '%')) };
    let base;
    try { base = await LanguageModel.create(Object.assign({ expectedInputs: [{ type: 'text', languages: [srcLang, cel()] }], expectedOutputs: [{ type: 'text', languages: [cel()] }] }, opts)); }
    catch (e) { base = await LanguageModel.create(opts); }
    return {
      async translate(text, signal) {
        // Każda kwestia w klonie sesji bazowej — kontekst nie rośnie przy długich plikach.
        const sess = base.clone ? await base.clone({ signal }) : base;
        try { return String(await sess.prompt(text, { signal }) || '').trim(); }
        finally { if (sess !== base) { try { sess.destroy(); } catch (e) {} } }
      },
      destroy() { try { base.destroy(); } catch (e) {} }
    };
  }

  // Każda droga woła krok(ile zrobione) po porcji i zwraca liczbę kwestii bez tłumaczenia (zostają w oryginale).
  async function przezTlo(todo, krok) {
    const { fileClean, fileTs } = await plikNapisow;
    const czas = todo.map(aitCzasy);
    let puste = 0;
    for (let i = 0; i < todo.length && !running.stop;) {
      const teksty = [], brk = [], od = i;
      for (let zn = 0; i < todo.length && teksty.length < 60 && zn < 2500; i++) {
        const t = fileClean(todo[i].text.join('\n'));
        brk.push(i === od || !czas[i] || !czas[i - 1] || fileTs(czas[i][1]) - fileTs(czas[i - 1][2]) >= 2000);   // pauza w mowie = nowy kontekst
        teksty.push(t); zn += t.length + 1;
      }
      let r = null;
      for (let proba = 0; proba < 3 && !running.stop; proba++) {
        if (proba) await new Promise((ok) => setTimeout(ok, 3000 * proba));
        r = await chrome.runtime.sendMessage({ action: 'EXT_TR_LIST', local: true, src: lang.value, texts: teksty, brk: czas[od] ? brk : null }).catch((e) => ({ error: e.message }));
        if (r && r.ok) break;
      }
      if (!r || !r.ok) { if (running.stop) break; throw new Error((r && r.error) || 'brak odpowiedzi'); }
      teksty.forEach((t, j) => { if (r.texts[j]) aitWstaw(todo[od + j], r.texts[j]); else if (t) puste++; });
      krok(i, puste);
    }
    return puste;
  }
  async function przezNano(todo, krok) {
    const { fileClean } = await plikNapisow, memPairs = [];
    let srcLang = lang.value, puste = 0;
    if (srcLang === 'auto') {
      const r = await chrome.i18n.detectLanguage(todo.slice(0, 40).map((u) => u.text.join(' ')).join('\n'));
      srcLang = (r.languages[0] && r.languages[0].language.split('-')[0]) || 'en';
    }
    const ai = await geminiNano(srcLang);
    try {
      for (let i = 0; i < todo.length && !running.stop; i++) {
        const u = todo[i], src = u.text.join('\n');
        // [AGENT-EXP] 2026-10-15: najpierw słownik fraz (assets/phrase_dict.js); trafienia nie idą do pamięci tłumaczeń
        const phrase = (cel() === 'pl' && globalThis.__LektorPhrase && globalThis.__LektorPhrase.lookup(src, srcLang)) || '';
        const t = phrase || await ai.translate(src, running.abort.signal).catch(() => '');
        if (running.stop) break;
        if (t) { u.text = t.split('\n'); if (!phrase) memPairs.push([fileClean(src), fileClean(t)]); } else puste++;
        krok(i + 1, puste);
      }
    } finally { ai.destroy(); aitMemSave(memPairs, 'ait-prompt'); }   // sesja zamknięta — GPU wraca do spoczynku
    return puste;
  }

  goBtn.addEventListener('click', async () => {
    if (running) return;
    live.stop();
    const raw = content.value;
    if (!raw.trim()) { say('Najpierw wgraj plik z napisami lub wpisz tekst!'); return; }
    const { units } = aitSplit(raw), todo = units.filter((u) => u.text && u.text.length);
    if (!todo.length) { say('Nie znaleziono kwestii do tłumaczenia.'); return; }
    running = { abort: new AbortController(), stop: false };
    goBtn.disabled = true; fileBtn.disabled = true; live.btn.disabled = true; content.readOnly = true; stopBtn.style.display = ''; orygBtn.style.display = 'none';
    let done = 0;
    say('⏳ Tłumaczę… 0 / ' + todo.length + ' kwestii');
    try {
      if (engine.value === 'gtab') { await runGtab(raw); return; }
      const puste = await (engine.value === 'prompt' ? przezNano : przezTlo)(todo, (n, bledy) => {
        done = n;
        content.value = aitJoin(units);
        say('⏳ Tłumaczę… ' + n + ' / ' + todo.length + ' kwestii' + (bledy ? ' (błędy: ' + bledy + ')' : ''));
      });
      say((running.stop ? '⏹ Zatrzymano po ' : '✅ Gotowe: ') + done + ' / ' + todo.length + ' kwestii' + (puste ? ' (pominięte z błędem: ' + puste + ')' : '') + '. Możesz pobrać .srt albo wczytać do lektora.');
    } catch (e) {
      console.error(e);
      say('❌ Błąd tłumaczenia: ' + ((e && e.message) || e) + (done ? ' — w polu jest wynik częściowy.' : ''));
    } finally {
      running = null;
      goBtn.disabled = false; fileBtn.disabled = false; live.btn.disabled = false; content.readOnly = false; stopBtn.style.display = 'none';
      if (!oryg && content.value !== raw) oryg = raw;
      orygBtn.style.display = oryg ? '' : 'none';
    }
  });
  orygBtn.addEventListener('click', () => { content.value = oryg; oryg = ''; orygBtn.style.display = 'none'; say(''); });
  // Google w przypiętej karcie: paczka po paczce przez service worker, na końcu filtr SRT.
  async function runGtab(raw) {
    const { srtFilter } = await plikNapisow;
    const chunks = aitChunk(raw, 4500);
    const src = lang.value === 'zh' ? 'zh-CN' : lang.value;
    const srt = AIT_ARROW.test(raw) && !/^\uFEFF?WEBVTT/.test(raw.trim());
    let out = '', done = 0;
    try {
      for (const ch of chunks) {
        if (running.stop) break;
        say('⏳ Google: paczka ' + (done + 1) + ' / ' + chunks.length + '…');
        const r = await chrome.runtime.sendMessage({ action: 'EXT_TR_GTAB_TEXT', src, text: ch });
        if (!r || !r.ok) throw new Error((r && r.error) || 'brak odpowiedzi z karty Google');
        out += r.text + '\n\n';
        done++;
      }
      say((running.stop ? '⏹ Zatrzymano po ' : '✅ Gotowe: ') + done + ' / ' + chunks.length + ' paczek. Możesz pobrać .srt albo wczytać do lektora.');
    } catch (e) {
      console.error(e);
      say('❌ Błąd po ' + done + ' / ' + chunks.length + ' paczkach: ' + ((e && e.message) || e) + (out ? ' — w polu jest wynik częściowy.' : ''));
    } finally {
      if (out) content.value = srt ? srtFilter(out) : out.trim();
    }
  }
  stopBtn.addEventListener('click', () => {
    if (!running) return;
    running.stop = true;
    try { running.abort.abort(); } catch (e) {}
  });

  const outName = (roz = 'srt') => srcName.replace(/\.[^.]+$/, '') + '.' + cel() + '.' + roz;
  dlBtn.addEventListener('click', async () => {
    if (!content.value.trim()) { say('Brak treści do pobrania.'); return; }
    const srt = aitSrt(content.value, (await plikNapisow).fileTs);   // także z .vtt; tekst bez czasów = .txt
    const blob = new Blob([srt === null ? content.value : srt], { type: 'text/plain;charset=utf-8' });
    const a = el('a'); a.href = URL.createObjectURL(blob);
    a.download = outName(srt === null ? 'txt' : 'srt');
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 5000);
  });
  lektorBtn.addEventListener('click', async () => {
    const cues = (await plikNapisow).parseSubsFile(content.value);
    if (!cues.length) { say('Brak kwestii do wczytania (potrzebne napisy z czasami lub tekst linia po linii).'); return; }
    // [AGENT-EXP] 2026-10-17: plik dla ostatnio używanej karty ze stroną (tam, gdzie jest film)
    chrome.tabs.query({}, (tabs) => {
    const web = (tabs || []).filter((t) => /^https?:/.test(t.url || '')).sort((a, b) => (b.lastAccessed || 0) - (a.lastAccessed || 0))[0];
    chrome.storage.local.set({ fileSubs: { name: outName(), cues, loadedAt: Date.now(), tabId: web ? web.id : null, page: web ? web.url : '' } }, () => {
      if (chrome.runtime.lastError) { say('❌ ' + chrome.runtime.lastError.message); return; }
      say('🔊 Wczytano do lektora: ' + cues.length + ' kwestii („' + outName() + '”)' + (web ? ' — karta: ' + (web.title || web.url) : '') + '. Odtwórz film — lektor czyta wg czasów z pliku.');
      setStatus('✅ Napisy wczytane do lektora', 'ok');
    });
    });
  });
}

// ---------------- Pamięć tłumaczeń ----------------
// Klucz aiTranslationMemory w chrome.storage.local — { hash -> {src, pl, engine, ts} }.
// Bez TTL: siedzi aż użytkownik sam skasuje. Limit 5000 wpisów (LRU) — ochrona przed limitem ~10 MB.
// ---------------- Pamięć napisów ----------------
// Całe napisy odcinków + pojedyncze tłumaczenia sieciowe w IndexedDB service workera (subs_cache.js).
// [AGENT-EXP] 2026-11-26: przełącznik WŁ./WYŁ. pamięci (klucz w chrome.storage.local, domyślnie WŁ.)
// [AGENT-EXP] 2026-12-27: trzy pamięci w jednej sekcji
function blok(s, tytul, opis) {
  const b = el('div', { class: 'blok' }), p = el('div', { class: 'sub' });
  b.appendChild(el('h3', null, tytul));
  dodajOpis(p, opis);
  b.appendChild(p);
  s.appendChild(b);
  return b;
}
function buildPamiec() {
  const s = section('🧠 Pamięć lektora', 'Co lektor zapamiętuje na dysku, żeby nie robić dwa razy tego samego.', true, 'pamiec');
  buildSubsMemory(s);
  buildNagrania(s);
  buildAiMemory(s);
}
function memToggle(s, key, text) {
  const lab = el('label', { style: 'display:flex;gap:8px;align-items:center;font-size:14px;margin:6px 0;' });
  const cb = el('input', { type: 'checkbox' });
  cb.checked = true;
  chrome.storage.local.get([key], (d) => { cb.checked = !(d && d[key] === false); });
  cb.addEventListener('change', () => chrome.storage.local.set({ [key]: cb.checked }, () => setStatus(cb.checked ? '✅ ' + text + ': włączone' : '⏸ ' + text + ': wyłączone', 'ok')));
  lab.appendChild(cb); lab.appendChild(document.createTextNode(' Włącz — ' + text));
  s.appendChild(lab);
}
// [AGENT-EXP] 2026-12-26: 🗑 nagrania lektora z dysku (IndexedDB 'lektorTtsCache', zapisuje je offscreen.js). Głosy i ustawienia leżą gdzie indziej.
function buildNagrania(sekcja) {
  const s = blok(sekcja, '🎙 Zapisane nagrania lektora', ['Gotowe kwestie na dysku (30 dni), żeby po powrocie do filmu lektor czytał od razu.', 'Gotowe kwestie zapisane na dysku na 30 dni, żeby po powrocie do filmu lektor czytał od razu. Wyłączone: nowe kwestie są tylko w pamięci na czas oglądania, a po powrocie do filmu lub do poprzedniego głosu lektor nagrywa je od nowa; wcześniejsze nagrania zostają, dopóki ich nie skasujesz. Skasowanie zwalnia miejsce; głosy i ustawienia zostają.']);
  memToggle(s, 'pamiecNagranOn', 'zapamiętuj nagrania lektora');   // [AGENT-EXP] 2026-12-27: wył. = ttsDiskPut w offscreen.js nic nie zapisuje
  const info = el('div', { class: 'note' }, 'Ładuję…');
  s.appendChild(info);
  const btns = el('div', { class: 'btns' });
  const clr = el('button', { class: 'btn', id: 'nagraniaKasuj' }, '🗑 Skasuj zapisane nagrania');
  btns.appendChild(clr);
  s.appendChild(btns);
  // [AGENT-EXP] 2026-12-27: z karty wyglądu; '0' = domyślne 3 dni (osobne „3 dni” było tym samym)
  s.appendChild(buildRow({ k: 'liveBufTTLDays', t: 'select', def: '0', label: 'Nagranie z suwaka „Nagrywanie / zapas do przodu” znika po', hint: 'Nagranie włączane tym suwakiem w popupie i zapisywane do pliku przyciskiem ⬇. Skrócenie czasu kasuje starsze.', options: [
    ['1', '1 dniu'], ['2', '2 dniach'], ['0', '3 dniach (domyślnie)'], ['7', '7 dniach'], ['14', '14 dniach'], ['30', '30 dniach']] }));
  const baza = (tryb, f) => new Promise((ok, zle) => {
    const q = indexedDB.open('lektorTtsCache', 1);
    q.onupgradeneeded = () => q.result.createObjectStore('a').createIndex('t', 't');   // jak w offscreen.js
    q.onerror = () => zle(q.error);
    q.onsuccess = () => {
      const tx = q.result.transaction('a', tryb), r = f(tx.objectStore('a'));
      tx.oncomplete = () => { q.result.close(); ok(r.result); };
      tx.onerror = tx.onabort = () => { q.result.close(); zle(tx.error); };
    };
  });
  const load = () => baza('readonly', (o) => o.count()).then((n) => { info.textContent = 'Zapisanych nagrań: ' + n; clr.disabled = !n; }, () => { info.textContent = 'Nie udało się odczytać nagrań.'; });
  clr.addEventListener('click', async () => {
    if (!pytanie('Skasować wszystkie zapisane nagrania lektora? Tego nie da się cofnąć. Głosy i ustawienia zostaną, a lektor nagra kwestie od nowa przy oglądaniu.')) return;
    try { await baza('readwrite', (o) => o.clear()); setStatus('🗑 Skasowano zapisane nagrania', 'ok'); } catch (e) { setStatus('❌ Nie udało się skasować nagrań', 'err'); }
    load();
  });
  load();
}
function buildSubsMemory(sekcja) {
  const s = blok(sekcja, '🧠 Pamięć napisów', ['Przetłumaczone napisy, które po powrocie do filmu wczytują się od razu.', 'Przetłumaczone napisy filmów i odcinków (YouTube, iQIYI, WeTV, Viki, Bilibili) oraz każde zdanie przetłumaczone przez sieć. Po powrocie do filmu lektor bierze je z pamięci — bez pobierania i tłumaczenia.'], true);
  memToggle(s, 'pamiecNapisowOn', 'zapamiętuj napisy');
  s.appendChild(buildRow({ k: 'pamiecNapisowDni', t: 'select', def: '90', label: 'Jak długo pamiętać napisy', krotko: 'Czas liczy się od ostatniego użycia.', hint: 'Czas liczy się od ostatniego użycia, więc film, do którego wracasz, zostaje. Po skróceniu czasu starsze wpisy skasują się same.', options: [
    ['30', '30 dni'], ['90', '90 dni'], ['0', 'na stałe']] }));   // [AGENT-EXP] 2026-12-27: subs_cache.js ttlMs
  const info = el('div', { class: 'note' }, 'Ładuję…');
  s.appendChild(info);
  const btns = el('div', { class: 'btns' });
  const refresh = el('button', { class: 'btn' }, '🔄 Odśwież');
  const clr = el('button', { class: 'btn' }, '🗑 Wyczyść pamięć napisów');
  btns.appendChild(refresh); btns.appendChild(clr);
  s.appendChild(btns);
  const load = () => {
    chrome.runtime.sendMessage({ action: 'PAMIEC_STATS' }, (r) => {
      void chrome.runtime.lastError;
      info.textContent = r && r.ok
        ? 'Filmów/odcinków: ' + r.stats.videos + ' · zapamiętanych zdań: ' + r.stats.texts + (r.stats.days ? ' · automatyczne kasowanie po ' + r.stats.days + ' dniach od ostatniego użycia.' : ' · na stałe, bez automatycznego kasowania.')
        : 'Nie udało się odczytać pamięci (przeładuj rozszerzenie).';
    });
  };
  refresh.addEventListener('click', load);
  chrome.storage.onChanged.addListener((ch) => { if (ch.pamiecNapisowDni) load(); });
  clr.addEventListener('click', () => {
    if (!pytanie('Usunąć wszystkie zapamiętane napisy i tłumaczenia? Przy następnym oglądaniu lektor pobierze i przetłumaczy je od nowa.')) return;
    chrome.runtime.sendMessage({ action: 'PAMIEC_CLEAR' }, (r) => {
      void chrome.runtime.lastError;
      setStatus(r && r.ok ? '🗑 Wyczyszczono pamięć napisów' : '❌ Nie udało się wyczyścić pamięci', r && r.ok ? 'ok' : 'err');
      load();
    });
  });
  load();
}

function buildAiMemory(sekcja) {
  const s = blok(sekcja, '💾 Pamięć tłumaczeń', 'Teksty przetłumaczone przez „Tłumacz napisów” i tłumaczenie sieciowe — zapisane na stałe, kasujesz kiedy chcesz.', true);
  memToggle(s, 'pamiecTlumaczenOn', 'zapamiętuj tłumaczenia');
  const search = el('input', { type: 'text', placeholder: 'Szukaj w zapisanych (PL lub oryginał)…', style: 'width:100%;box-sizing:border-box;margin-top:6px;' });
  s.appendChild(search);
  const list = el('div', { id: 'aiMemList' });
  s.appendChild(list);
  const info = el('div', { class: 'note', id: 'aiMemInfo' }, 'Ładuję…');
  s.appendChild(info);
  const btns = el('div', { class: 'btns' });
  const exp = el('button', { class: 'btn' }, '📤 Eksportuj pamięć (JSON)');
  const clr = el('button', { class: 'btn' }, '🗑 Wyczyść wszystko');
  btns.appendChild(exp); btns.appendChild(clr);
  s.appendChild(btns);

  let mem = {};
  const render = (filter) => {
    list.textContent = '';
    const q = String(filter || '').toLowerCase();
    const keys = Object.keys(mem).sort((a, b) => (mem[b].ts || 0) - (mem[a].ts || 0));
    let shown = 0;
    keys.forEach((h) => {
      const e = mem[h] || {};
      const hay = (String(e.src || '') + ' ' + String(e.pl || '')).toLowerCase();
      if (q && hay.indexOf(q) < 0) return;
      if (shown >= 200) return;
      shown++;
      const c = el('div', { class: 'chip' });
      const b = el('b', null, String(e.pl || '').slice(0, 160));
      const small = el('span', { style: 'color:var(--muted);' }, ' ← ' + String(e.src || '').slice(0, 160));
      const x = el('span', { class: 'x', title: 'Usuń ten wpis' }, '✕');
      x.addEventListener('click', () => {
        delete mem[h];
        chrome.storage.local.set({ [AI_MEM_KEY]: mem }, () => { render(search.value); refreshInfo(); setStatus('🗑 Usunięto wpis', 'ok'); });
      });
      c.appendChild(b); c.appendChild(small); c.appendChild(x);
      list.appendChild(c);
    });
    if (!shown) list.appendChild(el('div', { class: 'note' }, q ? 'Brak wyników dla tego zapytania.' : 'Pusto — przetłumacz napisy w „Tłumacz napisów” powyżej, a teksty zapiszą się tutaj.'));
  };
  const refreshInfo = () => {
    const n = Object.keys(mem).length;
    const bytes = JSON.stringify(mem).length;
    info.textContent = 'Wpisów: ' + n + ' / ' + AI_MEM_MAX + ' · ~' + (bytes / 1024).toFixed(1) + ' kB. Bez limitu czasu — kasujesz ręcznie.';
  };
  let searchT = null;
  search.addEventListener('input', () => { clearTimeout(searchT); searchT = setTimeout(() => render(search.value), 200); });
  exp.addEventListener('click', () => {
    const blob = new Blob([JSON.stringify(mem, null, 2)], { type: 'application/json' });
    const a = el('a'); a.href = URL.createObjectURL(blob);
    a.download = 'lektor-ai-pamiec.json';
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 5000);
  });
  clr.addEventListener('click', () => {
    if (!Object.keys(mem).length) return;
    if (!pytanie('Skasować WSZYSTKIE zapisane tłumaczenia AI (' + Object.keys(mem).length + ')?')) return;
    mem = {};
    chrome.storage.local.set({ [AI_MEM_KEY]: mem }, () => { render(''); search.value = ''; refreshInfo(); setStatus('🗑 Wyczyszczono pamięć AI', 'ok'); });
  });
  chrome.storage.local.get([AI_MEM_KEY], (d) => {
    mem = (d && d[AI_MEM_KEY] && typeof d[AI_MEM_KEY] === 'object') ? d[AI_MEM_KEY] : {};
    render(''); refreshInfo();
  });
  chrome.storage.onChanged.addListener((ch, area) => {
    if (area === 'local' && ch[AI_MEM_KEY]) {
      mem = (ch[AI_MEM_KEY].newValue && typeof ch[AI_MEM_KEY].newValue === 'object') ? ch[AI_MEM_KEY].newValue : {};
      render(search.value); refreshInfo();
    }
  });
}

// ---------------- Eksport / import ----------------
function buildExport() {
  const s = section('💾 Ustawienia — eksport / import', 'Plik JSON z ustawieniami rozszerzenia. Bez modeli głosów, kluczy API, napisów z filmów i stron zapamiętanych przez Łowcę.', true);
  const btns = el('div', { class: 'btns' });
  const ex = el('button', { class: 'btn primary' }, '📤 Eksportuj do pliku');
  const im = el('button', { class: 'btn' }, '📥 Importuj z pliku');
  const file = el('input', { type: 'file', accept: '.json,application/json', style: 'display:none;' });
  ex.addEventListener('click', () => {
    chrome.storage.local.get(null, (all) => {
      const data = {};
      Object.keys(all || {}).forEach((k) => { if (!EXPORT_SKIP(k) && !EXPORT_BEZ.includes(k)) data[k] = all[k]; });
      // [AGENT-EXP] 2026-12-27: także opcje nieruszane (wartość domyślna), żeby import wyłączał to, co gdzie indziej było włączone.
      // Bez czasu przechowywania — skrócenie go od razu skasowałoby starsze napisy i nagrania.
      Object.values(fields).forEach(({ def: d }) => { if (d && d.def !== undefined && !(d.k in data) && !EXPORT_SKIP(d.k) && !EXPORT_BEZ.includes(d.k) && !['pamiecNapisowDni', 'liveBufTTLDays'].includes(d.k)) data[d.k] = d.def; });
      if (data.extTrEngine === 'lokalny') data.extTrOn = false;   // „lokalny” = tłumaczenie sieciowe wyłączone
      const blob = new Blob([JSON.stringify({ lektorExport: 1, version: chrome.runtime.getManifest().version, data }, null, 2)], { type: 'application/json' });
      const d = new Date(), p = (n) => String(n).padStart(2, '0');
      const a = el('a'); a.href = URL.createObjectURL(blob);
      a.download = 'lektor-ustawienia_' + d.getFullYear() + '-' + p(d.getMonth() + 1) + '-' + p(d.getDate()) + '.json';
      document.body.appendChild(a); a.click(); a.remove();
      setTimeout(() => URL.revokeObjectURL(a.href), 5000);
      setStatus('📤 Wyeksportowano', 'ok');
    });
  });
  im.addEventListener('click', () => file.click());
  file.addEventListener('change', () => {
    const f = file.files && file.files[0]; if (!f) return;
    const rd = new FileReader();
    rd.onload = async () => {
      try {
        const j = JSON.parse(String(rd.result || '{}'));
        if (!j || j.lektorExport !== 1 || !j.data || typeof j.data !== 'object') { setStatus('❌ To nie jest plik eksportu Lektora', 'err'); return; }
        const data = {};
        const teraz = await chrome.storage.local.get(null), zle = [], { JEZYKI_LEKTORA } = await import('../lang/jezyki.js');
        const jezykOk = (k, v) => !['lektorLang', 'uiLang'].includes(k) || JEZYKI_LEKTORA.includes(v) || (k === 'uiLang' && v === 'auto');
        Object.keys(j.data).forEach((k) => { if (EXPORT_SKIP(k)) return; if (importPasuje(k, j.data[k], teraz[k]) && jezykOk(k, j.data[k])) data[k] = j.data[k]; else zle.push(k); });
        if (!pytanie(zle.length ? 'Błędne wartości w pliku, zostaną pominięte: „' + zle.join(', ') + '”. Zaimportować resztę?' : 'Import zastąpi obecne ustawienia ustawieniami z pliku. Kontynuować?')) return;
        chrome.storage.local.set(data, () => { setStatus('✅ Zaimportowano ' + Object.keys(data).length + ' ustawień', 'ok'); setTimeout(() => location.reload(), 800); });
      } catch (e) { setStatus('❌ Błąd importu: ' + e.message, 'err'); }
    };
    rd.readAsText(f);
    file.value = '';
  });
  // [AGENT-EXP] 2026-12-27: bez czasu przechowywania — skrócenie go od razu skasowałoby starsze napisy i nagrania
  const wszystko = el('button', { class: 'btn danger' }, '↺ Przywróć domyślne ustawienia');
  wszystko.addEventListener('click', () => {
    const inne = Object.values(fields).filter((f) => f.reset && !f.reset.classList.contains('nie') && !['pamiecNapisowDni', 'liveBufTTLDays'].includes(f.def.k));
    if (!inne.length) { setStatus('✅ Wszystko jest już domyślne', 'ok'); return; }
    if (pytanie('Przywrócić domyślne wartości opcji na tej stronie? Słownik wymowy, lista domen, głosy, nagrania i ustawienia pamięci zostaną bez zmian.')) inne.forEach(doDomyslnej);
  });
  btns.appendChild(ex); btns.appendChild(im); btns.appendChild(file); btns.appendChild(wszystko);
  s.appendChild(btns);
}

// ---------------- [VOX] Silnik mowy: test, restart, stan Supertonic ----------------
// Wzór: buildEngineTools / refreshEngine ze strony ustawień VoxNemesis.
let engineLive = null;
// [FIX 2026-11-02] silnik i sprzęt czytane ze storage (pola wyboru są tylko w popupie)
const engineState = { engine: 'matcha', backend: 'cpu' };
const ENGINE_NAMES = { matcha: 'Matcha-TTS', sherpa: 'Sherpa / Piper', browser: 'Głos przeglądarki', supertonic: 'Supertonic 3', server: 'Serwer lokalny — własny adres', xtts: 'XTTS v2',
  audio8: 'Audio8', f5: 'F5-TTS (Lektor Marek)', pocket: 'Pocket-TTS', omnivoice: 'OmniVoice', kokoro: 'Kokoro, Kitten, MeloTTS, Africa', phonon: 'Phonon', neutts: 'NeuTTS' };
// [AGENT-EXP] 2026-12-27: opcje innych silników schowane (pokazuje je wyszukiwarka: #grid.szukam)
function opcjeSilnika() {
  Object.values(fields).forEach((f) => { if (f.def && f.def.silnik) f.input.closest('.row').classList.toggle('inny', f.def.silnik !== engineState.engine); });
  document.querySelectorAll('.zaaw').forEach((d) => d.classList.toggle('inny', !d.querySelector('.row:not(.inny)')));
  if ($('nvidia')) $('nvidia').hidden = !['supertonic', 'phonon'].includes(engineState.engine);   // tylko one liczą na karcie w Chrome
}
function syncEngineRows() {
  chrome.storage.local.get(['ttsEngine', 'engineBackend'], (r) => {
    engineState.engine = (r && r.ttsEngine) || 'matcha';
    engineState.backend = (r && r.engineBackend) || 'cpu';
    opcjeSilnika();
    refreshEngine();
  });
}
function describeSupertonic(r) {
  const want = { cpu: 'CPU', igpu: 'GPU zintegrowana', gpu: 'GPU dedykowana' }[engineState.backend] || 'CPU';
  if (!r || !r.running || !r.loaded) {
    return { cls: '', txt: 'Supertonic: ' + want + ' · silnik uruchomi się przy pierwszej kwestii (albo kliknij ▶ Test lektora).'
      + (r && r.running && r.isolated === false ? '\n⚠ Brak izolacji COOP/COEP — CPU liczy na 1 wątku.' : '') };
  }
  const d = r.download || {};
  if (d.phase === 'error' || (r.lastError && !r.slotsReady)) return { cls: 'err', txt: '⛔ Supertonic: ' + (d.error || r.lastError) };
  if (d.phase === 'download' || d.phase === 'check') {
    return { cls: 'warn', txt: '⬇ Pobieram model Supertonic 3 z Hugging Face: ' + (d.done || 0) + '/' + (d.total || 6) + ' plików' + (d.file ? ' (' + d.file + ')' : '') + ' — tylko za pierwszym razem.' };
  }
  if (!r.slotsReady) return { cls: 'warn', txt: r.starting ? '⏳ Uruchamiam silnik Supertonic (' + want + ')…' : 'Supertonic: ' + want + ' · czeka na pierwszą kwestię.' };
  let txt = r.provider === 'webgpu'
    ? '✓ Supertonic na GPU (WebGPU)' + (r.gpuName ? ' · karta: ' + r.gpuName : '')
    : '✓ Supertonic na CPU · ' + r.slotsReady + '/' + r.slotsMax + ' worker(y) × ' + r.threads + ' wątki' + (r.isolated ? '' : ' (brak izolacji — 1 wątek)');
  txt += ' · głos ' + String(r.voice || '').replace('Supertonic ', '') + ' · jakość ' + r.steps;
  if (r.queued) txt += ' · w kolejce: ' + r.queued;
  if (r.gpuFellBack && r.gpuError) txt += '\n⚠ GPU niedostępne, liczy CPU: ' + r.gpuError;
  else if (r.backend === 'gpu' && r.provider === 'webgpu' && r.gpuName && !/nvidia/i.test(r.gpuName)) {
    txt += '\n🛈 Wybrano „GPU dedykowana”, a Chrome dał inną kartę. Masz NVIDIA? Kliknij „📄 NVIDIA na stałe — instrukcja”.';
  }
  return { cls: r.gpuFellBack ? 'warn' : '', txt };
}
// Kartę wybiera Chrome (na Windows powerPreference nic nie zmienia: zwykle zintegrowana, z --force_high_performance_gpu NVIDIA)
const nazwaKarty = (k) => k.replace(/^(amd|nvidia|intel)\b.*/, (_, v) => ({ amd: 'AMD', nvidia: 'NVIDIA', intel: 'Intel' }[v]));
const kartaChrome = async () => { try { const a = await navigator.gpu.requestAdapter(); return a.info.isFallbackAdapter ? '' : a.info.vendor || 'GPU'; } catch (e) { return ''; } };
const modTestu = () => import('../popup/test_lektora.js');
let stanNr = 0;
async function refreshEngine() {   // stan silnika; wynik testu ma osobne miejsce (dawniej to odświeżanie kasowało go po chwili)
  if (!engineLive) return;
  const n = ++stanNr;
  if (engineState.engine === 'supertonic') {
    const r = await chrome.runtime.sendMessage({ action: 'SUPERTONIC_STATUS' }).catch(() => null), d = describeSupertonic(r);
    if (n !== stanNr) return;
    engineLive.className = 'live' + (d.cls ? ' ' + d.cls : '');
    engineLive.textContent = d.txt;
    return;
  }
  const M = await modTestu(), s = await chrome.storage.local.get(M.KLUCZE_SILNIKA), adres = M.adresSerwera(s), dziala = !adres || await M.sprawdzSerwer(adres);
  if (n !== stanNr) return;
  const linie = [['Aktywny silnik:'], [adres ? (dziala ? 'serwer działa' : 'serwer nie odpowiada') : 'w przeglądarce — bez serwera']];
  if (engineState.engine === 'phonon' && !adres) {
    const f = await chrome.runtime.sendMessage({ action: 'PHONON_STAN' }).catch(() => null), k = await kartaChrome();
    if (n !== stanNr) return;
    if (f && f.wczytany) linie.push(f.karta ? ['Liczy karta graficzna:', nazwaKarty(f.karta)] : ['Liczy procesor.']);
    linie.push(k ? ['Karta, którą daje Chrome:', nazwaKarty(k)] : ['Chrome nie daje karty graficznej, liczy procesor.']);
  }
  const nieUmie = !M.umieJezyk(s);
  if (nieUmie) linie.push(['⚠ Ten silnik nie mówi w języku lektora. Wybierz inny w popupie.']);
  M.pokazLinie(engineLive, 'live' + (!dziala ? ' err' : nieUmie ? ' warn' : ''), linie);
  engineLive.firstChild.append(' ', el('b', null, ENGINE_NAMES[engineState.engine] || engineState.engine));
}
function buildEngineTools() {
  const s = $('engineSec'), box = el('div'), btns = el('div', { class: 'btns' });
  const test = el('button', { class: 'btn primary', id: 'testLektora' }, '▶ Test lektora');
  const restart = el('button', { class: 'btn', title: 'Pomaga, gdy lektor zamilkł albo się zaciął' }, '⟳ Uruchom silnik od nowa');
  const wynik = el('div', { role: 'status', id: 'testWynik' });
  engineLive = el('div', { class: 'live' }, '…');
  btns.append(test, restart);
  box.append(engineLive, btns, wynik);
  s.querySelector('.sub').after(box);
  test.addEventListener('click', async () => {
    test.disabled = restart.disabled = true;
    const M = await modTestu(), w = await M.testLektora((l) => M.pokazLinie(wynik, 'live warn', l));
    M.pokazLinie(wynik, 'live ' + w.cls, w.linie);
    test.disabled = restart.disabled = false;
    refreshEngine();
  });
  restart.addEventListener('click', async () => {   // Supertonic wczytuje się od razu, inne przy pierwszym zdaniu
    test.disabled = restart.disabled = true;
    wynik.className = 'live warn'; wynik.textContent = '⏳ Uruchamiam silnik od nowa…';
    const r = await chrome.runtime.sendMessage({ action: engineState.engine === 'supertonic' ? 'SUPERTONIC_RESTART' : 'TTS_RESTART_OFFSCREEN' }).catch((e) => ({ error: e.message }));
    const ok = r && (r.ok || r.status === 'restarted');
    wynik.className = 'live' + (ok ? '' : ' err'); wynik.textContent = ok ? '✓ Silnik uruchomiony od nowa.' : '⛔ Restart nieudany: ' + ((r && r.error) || 'brak odpowiedzi');
    test.disabled = restart.disabled = false;
    refreshEngine();
  });
  const nv = el('details', { class: 'wiecej', id: 'nvidia' });
  nv.append(el('summary', null, '📄 NVIDIA na stałe — instrukcja'),
    el('p', null, 'Dla komputerów z Windows i dwiema kartami graficznymi. Chrome sam wybiera słabszą kartę, a ten przełącznik każe mu użyć mocniejszej.'),
    el('p', null, '1. Kliknij prawym przyciskiem skrót Chrome i wybierz „Właściwości”.'),
    el('p', null, '2. W polu „Element docelowy” dopisz na samym końcu, po spacji:'), el('code', null, '--force_high_performance_gpu'),
    el('p', null, '3. Zamknij Chrome całkowicie (sprawdź w Menedżerze zadań) i uruchom go z tego skrótu.'),
    el('p', null, '4. Kliknij tu „▶ Test lektora”. Nazwa karty pojawi się w stanie silnika. Przy Supertonic wybierz jeszcze w popupie „GPU dedykowana”.'));
  box.append(nv);
  setInterval(() => { if (!document.hidden && engineState.engine === 'supertonic') refreshEngine(); }, 2000);
  window.addEventListener('focus', refreshEngine);
}

// [AGENT-EXP] 2026-10-26: 🧩 Układ popupu — moduły (karty popupu) w kolumnach zakładek: przeciąganie ⠿, ↑ ↓,
// widoczność (zawsze / tylko na stronach / poza stronami / schowany), zwinięty na start, zakładka na start.
// Spis modułów i zapis: src/popup/layout_shared.js (MLLayout); popup widzi zmiany od razu (storage.onChanged).
const LAY_VIS = [['always', 'Zawsze'], ['only', 'Tylko na stronach…'], ['except', 'Poza stronami…'], ['never', 'Nigdy (schowany)']];
let layModel = null;
const layOpen = new Set();   // moduły z rozwiniętymi szczegółami (zostają rozwinięte po przerysowaniu)
let layDragId = '';

function layCommit(rerender) {
  layModel = MLLayout.save(layModel, () => {
    if (chrome.runtime.lastError) setStatus('❌ ' + chrome.runtime.lastError.message, 'err');
    else setStatus('✅ Zapisano', 'ok');
  });
  if (rerender !== false) layRender();
}
function layBadges(box, id) {
  box.textContent = '';
  const v = layModel.vis[id] || 'always';
  if (v === 'never') box.appendChild(el('span', { class: 'lay-b off' }, 'schowany'));
  if (v === 'only' || v === 'except') {
    const b = el('span', { class: 'lay-b site', title: layModel.sites[id] || '' });
    b.appendChild(el('span', null, v === 'only' ? '🌐 tylko' : '🌐 poza'));
    box.appendChild(b);
  }
  if (layModel.fold[id]) box.appendChild(el('span', { class: 'lay-b fold' }, 'zwinięty'));
}
function layChip(id, tabId, list) {
  const m = MLLayout.mod(id);
  const chip = el('div', { class: 'lay-chip' });
  chip.dataset.id = id;
  const v = layModel.vis[id] || 'always';
  if (v === 'never') chip.classList.add('off');

  const top = el('div', { class: 'lay-top', draggable: 'true' });   // przeciąga się za pasek, nie za pola w szczegółach
  top.appendChild(el('span', { class: 'lay-grip', title: 'Przeciągnij, aby przestawić' }, '⠿'));
  top.appendChild(el('span', { class: 'lay-name' }, m.name));
  const badges = el('span', { class: 'lay-badges' });
  layBadges(badges, id);
  top.appendChild(badges);
  const more = el('button', { class: 'lay-more', type: 'button', title: 'Gdzie i kiedy się pokazuje', 'aria-expanded': layOpen.has(id) ? 'true' : 'false' }, layOpen.has(id) ? '▴' : '▾');
  top.appendChild(more);
  chip.appendChild(top);

  const det = el('div', { class: 'lay-det' });
  det.hidden = !layOpen.has(id);
  const r1 = el('label', { class: 'lay-f' });
  r1.appendChild(el('span', null, 'Pokazuj'));
  const visSel = el('select');
  LAY_VIS.forEach(([val, txt]) => visSel.appendChild(el('option', { value: val }, txt)));
  visSel.value = v;
  r1.appendChild(visSel);
  det.appendChild(r1);
  const sites = el('input', { type: 'text', class: 'lay-sites', placeholder: 'np. youtube.com, netflix.com', spellcheck: 'false' });
  sites.value = layModel.sites[id] || '';
  sites.hidden = !(v === 'only' || v === 'except');
  det.appendChild(sites);
  const sitesHint = el('div', { class: 'lay-hint' }, 'Domeny po przecinku lub spacji — subdomeny też pasują (youtube.com = m.youtube.com).');
  sitesHint.hidden = sites.hidden;
  det.appendChild(sitesHint);
  if (!m.noFold) {
    const r2 = el('label', { class: 'lay-f check' });
    const fold = el('input', { type: 'checkbox' });
    fold.checked = !!layModel.fold[id];
    r2.appendChild(fold);
    r2.appendChild(el('span', null, 'Zwinięty (sam tytuł — rozwijasz kliknięciem)'));
    det.appendChild(r2);
    fold.addEventListener('change', () => { if (fold.checked) layModel.fold[id] = true; else delete layModel.fold[id]; layCommit(); });
  }
  const r3 = el('div', { class: 'lay-f' });
  r3.appendChild(el('span', null, 'Zakładka'));
  const tabSel = el('select', { 'aria-label': 'Zakładka' });
  MLLayout.TABS.forEach((t) => tabSel.appendChild(el('option', { value: t.id }, t.name)));
  tabSel.value = tabId;
  r3.appendChild(tabSel);
  det.appendChild(r3);
  const r4 = el('div', { class: 'lay-move' });
  const i = list.indexOf(id);
  const up = el('button', { class: 'btn lay-ic', type: 'button' }, '↑ W górę');
  const down = el('button', { class: 'btn lay-ic', type: 'button' }, '↓ W dół');
  up.disabled = i <= 0;
  down.disabled = i >= list.length - 1;
  r4.appendChild(up);
  r4.appendChild(down);
  det.appendChild(r4);
  chip.appendChild(det);

  more.addEventListener('click', () => {
    if (layOpen.has(id)) layOpen.delete(id); else layOpen.add(id);
    det.hidden = !layOpen.has(id);
    more.setAttribute('aria-expanded', det.hidden ? 'false' : 'true');
    more.textContent = det.hidden ? '▾' : '▴';
  });
  visSel.addEventListener('change', () => {
    if (visSel.value === 'always') delete layModel.vis[id]; else layModel.vis[id] = visSel.value;
    layCommit();
    if (visSel.value === 'only' || visSel.value === 'except') {
      const again = document.querySelector('.lay-chip[data-id="' + id + '"] .lay-sites');
      if (again && !again.value) again.focus();
    }
  });
  let sitesTimer = 0;
  sites.addEventListener('input', () => {   // zapis bez przerysowania — kursor zostaje w polu
    if (sites.value.trim()) layModel.sites[id] = sites.value; else delete layModel.sites[id];
    clearTimeout(sitesTimer);
    sitesTimer = setTimeout(() => { layCommit(false); layBadges(badges, id); }, 500);
  });
  sites.addEventListener('change', () => { clearTimeout(sitesTimer); layCommit(false); layBadges(badges, id); });
  tabSel.addEventListener('change', () => { MLLayout.move(layModel, id, tabSel.value); layCommit(); });
  up.addEventListener('click', () => { MLLayout.shift(layModel, id, -1); layCommit(); });
  down.addEventListener('click', () => { MLLayout.shift(layModel, id, 1); layCommit(); });

  top.addEventListener('dragstart', (e) => {
    layDragId = id;
    chip.classList.add('dragging');
    try { e.dataTransfer.effectAllowed = 'move'; e.dataTransfer.setData('text/plain', id); e.dataTransfer.setDragImage(chip, 12, 12); } catch (x) { /* ignore */ }
  });
  top.addEventListener('dragend', () => { layDragId = ''; chip.classList.remove('dragging'); layClearMarks(); });
  return chip;
}
function layClearMarks() {
  document.querySelectorAll('#layBoard .drop-before, #layBoard .drop-after, #layBoard .drop-end').forEach((e) => e.classList.remove('drop-before', 'drop-after', 'drop-end'));
}
function layDropAt(e, listEl) {
  const chips = Array.from(listEl.querySelectorAll(':scope > .lay-chip')).filter((c) => c.dataset.id !== layDragId);
  for (const c of chips) {
    const r = c.getBoundingClientRect();
    if (e.clientY < r.top + r.height / 2) return { chip: c, before: c.dataset.id };
  }
  return { chip: null, before: '' };
}
function layRender() {
  const board = $('layBoard');
  if (!board || !layModel) return;
  board.textContent = '';
  MLLayout.TABS.forEach((t) => {
    const list = layModel.tabs[t.id];
    const col = el('div', { class: 'lay-col' });
    const head = el('div', { class: 'lay-col-h' });
    head.appendChild(el('b', null, t.name));
    const shown = list.filter((id) => (layModel.vis[id] || 'always') !== 'never').length;
    head.appendChild(el('span', { class: 'lay-count', title: 'widoczne / wszystkie' }, shown + ' / ' + list.length));
    col.appendChild(head);
    const listEl = el('div', { class: 'lay-list' });
    listEl.dataset.tab = t.id;
    list.forEach((id) => listEl.appendChild(layChip(id, t.id, list)));
    if (!list.length) listEl.appendChild(el('div', { class: 'lay-empty' }, t.id === 'moje' ? 'Twoja zakładka — przeciągnij tu moduły. Pusta jest schowana.' : 'Pusta — w popupie schowana.'));
    listEl.addEventListener('dragover', (e) => {
      if (!layDragId) return;
      e.preventDefault();
      layClearMarks();
      const d = layDropAt(e, listEl);
      if (d.chip) d.chip.classList.add('drop-before'); else listEl.classList.add('drop-end');
    });
    listEl.addEventListener('dragleave', (e) => { if (!listEl.contains(e.relatedTarget)) layClearMarks(); });
    listEl.addEventListener('drop', (e) => {
      if (!layDragId) return;
      e.preventDefault();
      const d = layDropAt(e, listEl);
      MLLayout.move(layModel, layDragId, t.id, d.before);
      layDragId = '';
      layClearMarks();
      layCommit();
    });
    col.appendChild(listEl);
    board.appendChild(col);
  });
  const start = $('layStart');
  if (start) start.value = layModel.start;
}
function buildPopupLayout() {
  if (!self.MLLayout) return;
  const s = section('🧩 Układ popupu', ['Przeciągnij ⠿ kartę popupu w inne miejsce, a w ▾ ustaw, kiedy ma się pokazywać.', 'Każda karta popupu to moduł. Przeciągnij ⠿ do innej zakładki albo w inne miejsce, a w ▾ ustaw, kiedy ma się pokazywać (np. tylko na YouTube) i czy startuje zwinięty. Pusta zakładka znika z popupu. To samo (bez reguł stron) zrobisz w popupie przyciskiem ✏️.'], true, 'uklad');
  const bar = el('div', { class: 'row first lay-toolbar' });
  const lbl = el('div', { class: 'lbl' });
  lbl.appendChild(el('b', null, 'Zakładka na start'));
  lbl.appendChild(el('span', null, 'Która zakładka otwiera się po kliknięciu ikony lektora'));
  bar.appendChild(lbl);
  const start = el('select', { id: 'layStart', 'aria-label': 'Zakładka na start' });
  start.appendChild(el('option', { value: 'last' }, 'Ostatnio otwarta'));
  MLLayout.TABS.forEach((t) => start.appendChild(el('option', { value: t.id }, t.name)));
  bar.appendChild(start);
  const reset = el('button', { class: 'btn danger', type: 'button' }, '↺ Przywróć domyślny układ');
  bar.appendChild(reset);
  s.appendChild(bar);
  s.appendChild(el('div', { class: 'lay-board', id: 'layBoard' }));
  s.appendChild(el('div', { class: 'note' }, 'Zmiany widać w popupie od razu (otwórz go jeszcze raz). Układ jest też w eksporcie ustawień.'));
  start.addEventListener('change', () => { layModel.start = start.value; layCommit(false); });
  reset.addEventListener('click', () => {
    const q = 'Przywrócić domyślny układ popupu? Wszystkie moduły wrócą na swoje miejsca, reguły stron i zwinięcia znikną.';
    if (!pytanie(q)) return;
    layModel = MLLayout.defaults();
    layOpen.clear();
    layCommit();
  });
  layModel = MLLayout.readMirror() || MLLayout.defaults();
  layRender();
  MLLayout.load((l) => { if (!MLLayout.same(l, layModel)) { layModel = l; layRender(); } });
  chrome.storage.onChanged.addListener((ch, area) => {   // zmiana z popupu (✏️) — przerysuj, chyba że ktoś pisze w polu
    if (area !== 'local' || !ch[MLLayout.KEY]) return;
    const l = MLLayout.normalize(ch[MLLayout.KEY].newValue);
    if (MLLayout.same(l, layModel)) return;
    layModel = l;
    MLLayout.writeMirror(l);
    const a = document.activeElement;
    if (a && a.closest && a.closest('#layBoard') && a.tagName === 'INPUT') return;
    layRender();
  });
}

// [AGENT-EXP] 2026-12-27: „Język lektora: niemiecki” nad opcjami YouTube — opcje dotyczą wybranego języka, nie zawsze polskiego
// [AGENT-EXP] 2026-12-27: pakiet językowy Chrome dla rozszerzenia. Pobieranie wymaga kliknięcia; Chrome zdradza, że pakiet
// już jest, dopiero gdy rozszerzenie raz utworzy tłumacza tej pary — przycisk załatwia jedno i drugie.
// Lista = wszystkie języki, które ta wersja Chrome tłumaczy na język lektora; nazwy w języku menu (Intl), ✅ = włączony.
function buildPakiety(poWierszu) {
  const row = el('div', { class: 'row' }), lbl = el('div', { class: 'lbl' });
  lbl.appendChild(el('b', null, 'Pakiety języków w Chrome'));
  dodajOpis(lbl, 'Wybierz język filmu i kliknij „Włącz”. Raz na język. ✅ = włączony.');
  const st = el('div', { role: 'status' }), txt = el('span'), proc = el('span', { 'data-noi18n': '' });
  st.appendChild(txt); st.appendChild(proc); lbl.appendChild(st);
  const wyb = el('select', { id: 'pakietJezyk', 'aria-label': 'Pakiety języków w Chrome', 'data-noi18n': '' }), btn = el('button', { class: 'btn', id: 'pakietBtn' }, 'Włącz');
  row.appendChild(lbl); row.appendChild(wyb); row.appendChild(btn);
  poWierszu.after(row);
  let nr = 0, stany = new Map();
  const pisz = (t, p) => { txt.textContent = t; proc.textContent = p || ''; };
  const stan = async (l) => { try { return String(await Translator.availability({ sourceLanguage: l, targetLanguage: cel() })); } catch (e) { return 'unavailable'; } };   // stary Chrome albo nieznany język
  function pokaz() {
    const jest = stany.get(wyb.value) === 'available';
    wyb.hidden = btn.hidden = !stany.size;
    btn.disabled = jest;
    pisz(!stany.size ? 'Chrome nie tłumaczy na język lektora — tłumaczy internet.' : jest ? '✅ Włączony — tłumaczy Chrome na komputerze.' : 'Niewłączony — tłumaczy internet.');
  }
  async function lista() {
    const n = ++nr, { JEZYKI_LEKTORA, nazwa } = await import('../lang/jezyki.js'), m = MLi18n.lang();
    const kody = [...JEZYKI_LEKTORA.filter((l) => l !== 'pt-PT'), 'zh-Hant'].filter((l) => !MLi18n.isTgt(l));
    const s = await Promise.all(kody.map(stan));
    if (n !== nr) return;
    stany = new Map(kody.map((l, i) => [l, s[i]]).filter(([, x]) => x !== 'unavailable'));
    const byl = wyb.value, tekst = (l) => (stany.get(l) === 'available' ? '✅ ' : '') + nazwa(l, m);
    wyb.replaceChildren(...[...stany.keys()].sort((a, b) => (b === 'en') - (a === 'en') || nazwa(a, m).localeCompare(nazwa(b, m), m)).map((l) => el('option', { value: l }, tekst(l))));
    if (stany.has(byl)) wyb.value = byl;
    pokaz();
  }
  btn.addEventListener('click', async () => {
    const n = ++nr, l = wyb.value;
    btn.disabled = wyb.disabled = true; pisz('Pobieram pakiet…');
    try {
      const t = await Translator.create({ sourceLanguage: l, targetLanguage: cel(), monitor: (m) => m.addEventListener('downloadprogress', (e) => { if (n === nr) proc.textContent = ' ' + Math.round((e.loaded || 0) * 100) + '%'; }) });
      t.destroy();
      if (n === nr) await lista();
    } catch (e) { if (n === nr) { btn.disabled = false; pisz('❌ Nie udało się pobrać pakietu.', ' ' + String((e && e.message) || e)); } }
    wyb.disabled = false;
  });
  wyb.addEventListener('change', pokaz);
  MLi18n.ready.then(lista);
  chrome.storage.onChanged.addListener((ch) => { if (ch.lektorLang) setTimeout(stanTlumaczy); if (ch.lektorLang || ch.uiLang) setTimeout(lista); });   // po i18n.js
}
function buildJezykFilmu() {
  const p = el('div', { class: 'jezyk-lektora' }), j = el('b', { 'data-noi18n': '' });
  p.appendChild(el('span', null, 'Język lektora:')); p.appendChild(j); p.appendChild(el('span', null, '(zmienisz go w popupie)'));
  $('ytSec').querySelector('.sub').after(p);
  const pokaz = () => { j.textContent = new Intl.DisplayNames([MLi18n.lang(), 'pl'], { type: 'language' }).of(cel()); };
  MLi18n.ready.then(pokaz);
  chrome.storage.onChanged.addListener((ch) => { if (ch.lektorLang || ch.uiLang) setTimeout(pokaz); });   // po i18n.js
}
function build() {
  SCHEMA.forEach((group) => {
    const s = section(group.sec, group.sub, false, group.id);
    group.items.filter((def) => !def.zaaw).forEach((def) => s.appendChild(buildRow(def)));
    const zaaw = group.items.filter((def) => def.zaaw);   // [AGENT-EXP] 2026-12-27: rzadko potrzebne, zwinięte
    if (!zaaw.length) return;
    const d = el('details', { class: 'zaaw' });
    d.appendChild(el('summary', null, 'Zaawansowane'));
    zaaw.forEach((def) => d.appendChild(buildRow(def)));
    s.appendChild(d);
  });
  buildEngineTools();   // [VOX]
  buildPakiety(fields.extTrOnlyEnLocal.input.closest('.row'));   // [AGENT-EXP] 2026-12-27
  buildJezykFilmu();
  buildPopupLayout();   // [AGENT-EXP] 2026-10-26
  buildCzytaj();   // [AGENT-EXP] 2026-12-26
  buildSubTranslator();
  buildPamiec();
  buildDomainLists();
  buildKreator();
  buildLowcaSites();
  buildExport();
  buildSpis();
}

// [AGENT-EXP] 2026-12-27: spis sekcji i wyszukiwarka opcji (#spis w options.html). Szuka w tym, co widać, czyli w języku menu; bez ogonków też znajdzie.
function buildSpis() {
  const lista = $('spisLista'), pole = $('spisSzukaj'), brak = $('spisBrak');
  const sekcje = [...grid.children].map((s, i) => {
    if (!s.id) s.id = 'sekcja' + (i + 1);
    const a = el('a', { href: '#' + s.id }, s.querySelector('h2').textContent);
    lista.appendChild(a);
    return { s, a };
  });
  const prosto = (t) => String(t).toLowerCase().normalize('NFD').replace(/\p{M}/gu, '').replace(/ł/g, 'l');
  const ukryj = (e, tak) => e.classList.toggle('nie', tak);
  const szukaj = () => {
    const slowa = prosto(pole.value).split(/\s+/).filter(Boolean);
    const ma = (t) => { t = prosto(t); return slowa.every((x) => t.includes(x)); };
    let ile = 0;
    grid.classList.toggle('szukam', slowa.length > 0);
    sekcje.forEach(({ s, a }) => {
      const tytul = s.querySelector('h2').textContent;
      // cała sekcja: tytuł, opis, przyciski, pola wyboru (bez list z zapisanymi napisami); inaczej tylko pasujące opcje
      const cala = !slowa.length || ma([...s.querySelectorAll('h2, h3, :scope > .sub, .btn, label, .lay-name')].map((e) => e.textContent).join(' '));
      const opcje = [...s.querySelectorAll('.row')], trafione = opcje.filter((r) => cala || ma(tytul + ' ' + r.textContent));
      opcje.forEach((r) => ukryj(r, !trafione.includes(r)));
      [...s.children].forEach((e) => ukryj(e, !cala && e.tagName !== 'H2' && !trafione.some((r) => e.contains(r))));
      s.querySelectorAll('.zaaw').forEach((d) => {   // otwarte przez szukanie zamknie się po wyczyszczeniu pola
        const otworz = slowa.length > 0 && trafione.some((r) => d.contains(r) && ma(tytul + ' ' + r.textContent));
        if (otworz && !d.open) { d.open = true; d.dataset.szukanie = '1'; }
        else if (!otworz && d.dataset.szukanie) { d.open = false; delete d.dataset.szukanie; }
      });
      const widac = cala || trafione.length > 0;
      ukryj(s, !widac); ukryj(a, !widac);
      if (widac) ile++;
    });
    brak.textContent = ile ? '' : 'Brak wyników dla tego zapytania.';
  };
  pole.addEventListener('input', szukaj);
}

build();
if (location.hash === '#ait') { const a = $('ait'); if (a) a.scrollIntoView(); }
if (location.hash === '#uklad') { const a = $('uklad'); if (a) a.scrollIntoView(); }
if (location.hash === '#domeny') { const a = $('domeny'); if (a) a.scrollIntoView(); }
// [FIX 2026-11-22] z popupu (karta „🧪 Kreator napisów”): #kreator=domena — przewiń i podstaw domenę karty
const kreatorHashHost = /^#kreator(?:=(.*))?$/.test(location.hash) ? decodeURIComponent(RegExp.$1 || '') : null;
if (kreatorHashHost !== null) { const a = $('kreator'); if (a) a.scrollIntoView(); }   // [FIX 2026-11-02] z popupu „✏️ Edytuj listy”   // [AGENT-EXP] 2026-10-26: z popupu „⚙ Więcej”
chrome.storage.local.get(null, (all) => {
  all = all || {};
  applyValues(all);
  syncEngineRows();   // [VOX]
  fields.__domainWl.ta.value = String(all.domainWhitelist || '');
  fields.__domainBl.ta.value = String(all.domainBlacklist || '');
  zrodla = kObj(all.customSources); zrodlaOn = kObj(all.customSourcesOn); zrodlaRamki = kObj(all.kreatorFrameHosts);
  kLista();
  kKarty(kreatorHashHost);
});

// [VOX] 2026-10-20: zmiany z popupu (silnik, sprzęt, suwaki…) widać tu od razu, bez przeładowania strony.
chrome.storage.onChanged.addListener((ch, area) => {
  if (area !== 'local') return;
  let touched = false;
  Object.keys(ch).forEach((k) => {
    const f = fields[k];
    if (!f || !f.def || document.activeElement === f.input) return;
    const v = ch[k].newValue === undefined ? f.def.def : ch[k].newValue;
    if (f.def.t === 'bool') f.input.checked = !!v;
    else if (k !== 'extTrEngine') {
      f.input.value = String(v);
      if (f.valSpan) f.valSpan.textContent = f.def.fmt ? f.def.fmt(Number(v)) : f.input.value + (f.def.unit || '');
    }
    pokazReset(f);
    touched = true;
  });
  if (['ttsEngine', 'engineBackend', 'serverUrl', 'lektorLang', 'matchaVoice', 'phononVoice', 'kokoroVoice', 'neuttsVoice'].some((k) => ch[k])) syncEngineRows();   // [FIX 2026-11-02] pola są w popupie — stan ze storage
});

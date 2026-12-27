// lektor_scheduler.js — [FIX 2026-11-02] WSPÓLNY harmonogram kwestii lektora.
// Wcześniej każdy skrypt miał własną kopię pętli (YouTube: oś czasu + plik, Netflix, strony DOM / Łowca, „całe napisy”)
// i kopie rozjechały się: okno kwestii i prędkość filmu (auto-nadrabianie, tempo A/B) miał tylko YouTube, ponowne czytanie
// zdania przerwanego pauzą też, a Netflix i pliki na innych stronach potrafiły czytać przy zatrzymanym filmie.
// Teraz jedna implementacja; skrypty podają tylko listę kwestii, klucze / id i swoje haki (licznik, ściszanie, blokady).
// Świat izolowany rozszerzenia (content script) — wczytywany PRZED skryptami lektora (manifest / executeScript).
(function () {
    'use strict';
    if (window.__LektorSched) return;

    var CPS = 14;   // znaki na sekundę polskiej mowy przy tempie 1 (szacunek długości kwestii)
    // [AGENT-EXP] 2026-12-27: chiński, japoński, koreański — ok. 6 znaków na sekundę (przy 14 zdanie przerwane pauzą uchodziło za skończone)
    function estSpeechMs(text) {
        var t = String(text || ''), szer = (t.match(/[\u3040-\u30ff\u3400-\u9fff\uac00-\ud7af]/g) || []).length;
        return ((t.length - szer) / CPS + szer / 6) * 1000;
    }

    // Okno kwestii (ms czasu rzeczywistego): do początku następnej, najwyżej 2 s po jej końcu (polski bywa dłuższy od
    // oryginału), nie krócej niż koniec samej kwestii; dzielone przez tempo filmu (1,5× = mniej czasu).
    function slotMs(list, i, nowMs, off, rate) {
        var c = list[i], endT = c.endMs + (off || 0), nx = list[i + 1];
        var slotEnd = nx ? Math.min(nx.startMs + (off || 0), endT + 2000) : endT + 2000;
        if (slotEnd < endT) slotEnd = endT;
        return Math.max(400, (slotEnd - nowMs) / (rate > 0 ? rate : 1));
    }

    // Ile nowych zleceń nagrywania do przodu na jeden przebieg: pauza bez „buforuj przy pauzie” → 0;
    // karta w tle → 50 (Chrome zwalnia tam timery do 1 s) albo 0 bez „buforuj w tle”; zwykle 4 (bez skoków obciążenia).
    function budgetFor(video) {
        var hidden = document.visibilityState !== 'visible';
        if (video && video.paused && window.__lektorBufPauza === false) return 0;
        if (hidden) return window.__lektorBufTlo === false ? 0 : 50;
        return 4;
    }
    // [AGENT-EXP] 2026-11-29: „Czytaj poza kartą” = odznaczone „Wyciszaj kartę w tle” (autoMuteHidden: false) —
    // lektor czyta też, gdy karta jest ukryta (wcześniej działało tylko na YouTube, Netflix i inne strony milkły).
    // Czytane prosto z chrome.storage — działa też w ramkach bez options_hooks.js (OCR, Łowca).
    var readBg = false;
    try {
        chrome.storage.local.get('autoMuteHidden', function (r) { readBg = !!r && r.autoMuteHidden === false; });
        chrome.storage.onChanged.addListener(function (ch, a) {
            if (a === 'local' && ch.autoMuteHidden) readBg = ch.autoMuteHidden.newValue === false;
        });
    } catch (e) {}
    function visibleOrBg() { return document.visibilityState === 'visible' || readBg; }
    // [AGENT-EXP] 2026-12-27: „Wyciszaj kartę w tle” ucina mowę od razu na każdej stronie (Netflix kończył zdanie i zaległą kolejkę)
    document.addEventListener('visibilitychange', function () { if (!visibleOrBg()) { send({ action: 'TTS_CLEAR_BUFFER' }); resumeFilm(); } });
    // [AGENT-EXP] 2026-12-27: ⏸ „Pauzuj film razem z lektorem” na każdej stronie (dawniej kod tylko w youtube_content): film staje, gdy
    // zdanie idzie do lektora (pauseFor), i rusza po końcu mowy. Skrypty stron pytają paused() — taka pauza nie ucisza lektora.
    var pauzuj = false, stoi = null, ruszany = null, naszPlay = false, mowi = false, pauzaT = 0;   // stoi: film zatrzymany przez lektora
    try {
        chrome.storage.local.get('pauseVideoWithLektor', function (r) { pauzuj = !!(r && r.pauseVideoWithLektor); });
        chrome.storage.onChanged.addListener(function (ch, a) {
            if (a !== 'local') return;
            if (ch.pauseVideoWithLektor) pauzuj = !!ch.pauseVideoWithLektor.newValue;
            if ((ch.pauseVideoWithLektor && !pauzuj) || (ch.enabled && ch.enabled.newValue === false)) resumeFilm();
        });
        chrome.runtime.onMessage.addListener(function (msg) {
            if (!msg || !stoi) return;
            // koniec POPRZEDNIEGO zdania nie puszcza filmu, zanim to nowe się odezwie
            if (msg.action === 'TTS_SPEAK') { mowi = true; clearTimeout(pauzaT); pauzaT = setTimeout(resumeFilm, 60000); }
            else if (msg.action === 'TTS_QUEUE_IDLE' && mowi) resumeFilm();
        });
    } catch (e) {}
    function pauseFor(v) {
        if (!pauzuj || !v || v.paused || stoi) return;
        stoi = v; mowi = false;
        clearTimeout(pauzaT);
        pauzaT = setTimeout(resumeFilm, 15000);   // głos się nie odezwał — film nie może stać bez końca
        try { v.pause(); } catch (e) {}
    }
    function resumeFilm() {
        var v = stoi;
        if (!v) return;
        stoi = null;
        clearTimeout(pauzaT);
        if (!v.paused || !v.isConnected) return;
        ruszany = v;
        try { var pr = v.play(); if (pr && pr.catch) pr.catch(function () { ruszany = null; }); } catch (e) { ruszany = null; }
    }
    ['play', 'seeked', 'ended', 'emptied'].forEach(function (typ) {
        document.addEventListener(typ, function (e) {
            var v = e.target;
            if (!v || v.tagName !== 'VIDEO') return;
            if (typ === 'play') {
                naszPlay = v === ruszany;
                if (naszPlay) ruszany = null;
                else if (v === stoi) { stoi = null; clearTimeout(pauzaT); }   // ▶ użytkownika — od teraz on rządzi pauzą
            } else if (typ === 'seeked') { if (v === stoi) resumeFilm(); return; }
            // „Czytaj zawsze do końca”: film ruszył albo się skończył → zaległe zdania; wczytano inny film → przepadają
            if (readToEndOn()) send({ action: 'TTS_RESUME', drop: typ === 'emptied' });
        }, true);
    });
    // [AGENT-EXP] 2026-12-27: 🐢 „Zwalniaj film przy długich kwestiach” (slowVideo, domyślnie wył.): offscreen przy każdej kwestii przysyła
    // tempo filmu (1 = zwykłe, najmniej wg suwaka slowVideoDo), liczone w dopasujTempo. Prędkość użytkownika wraca po końcu mowy, pauzie i przewinięciu.
    var zwalniaj = false, zwFilm = null, zwol = null, zwolT = 0;   // zwFilm: film ostatniej kwestii; zwol: { v, user, moje } — film zwolniony teraz
    try {
        chrome.storage.local.get('slowVideo', function (r) { zwalniaj = !!(r && r.slowVideo); });
        chrome.storage.onChanged.addListener(function (ch, a) {
            if (a !== 'local') return;
            if (ch.slowVideo) zwalniaj = !!ch.slowVideo.newValue;
            if (!zwalniaj || (ch.enabled && ch.enabled.newValue === false)) tempoWraca();
        });
        chrome.runtime.onMessage.addListener(function (msg) {
            if (!msg) return;
            if (msg.action === 'TTS_FILM_TEMPO') zwolnijFilm(Number(msg.tempo));
            else if (msg.action === 'TTS_QUEUE_IDLE') tempoWraca();
        });
    } catch (e) {}
    function zwolnijFilm(t) {
        var v = zwFilm;
        if (!zwalniaj || !(t > 0 && t < 1) || !v || v.paused || !v.isConnected || !isFinite(v.duration)) { tempoWraca(); return; }   // duration ∞ = transmisja na żywo
        if (zwol && zwol.v !== v) tempoWraca();
        if (!zwol) zwol = { v: v, user: v.playbackRate, moje: 0, znowu: 0 };
        try { v.playbackRate = zwol.user * t; } catch (e) {}
        zwol.moje = v.playbackRate;
        clearTimeout(zwolT);
        zwolT = setTimeout(tempoWraca, 30000);   // zgubiony koniec mowy nie zostawia filmu zwolnionego
    }
    function tempoWraca() {
        var z = zwol;
        if (!z) return;
        zwol = null;
        clearTimeout(zwolT);
        if (z.v.playbackRate === z.moje) z.v.playbackRate = z.user;
    }
    ['ratechange', 'pause', 'seeking', 'ended', 'emptied'].forEach(function (typ) {
        document.addEventListener(typ, function (e) {
            if (!zwol || e.target !== zwol.v) return;
            if (typ !== 'ratechange') tempoWraca();
            // [AGENT-EXP] 2026-12-27: wtyczki do prędkości (Global Speed) co sekundę ustawiają swoją od nowa — wraca dokładnie prędkość sprzed zwolnienia,
            // więc zwalniamy jeszcze raz; częściej niż co 0,5 s się nie spieramy
            else if (zwol.v.playbackRate === zwol.user && Date.now() - zwol.znowu > 500) { zwol.znowu = Date.now(); zwol.v.playbackRate = zwol.moje; }
            else if (zwol.v.playbackRate !== zwol.moje) { zwol = null; clearTimeout(zwolT); }   // prędkość zmienił użytkownik — jego zostaje
        }, true);
    });
    // Czytamy tylko, gdy film gra na widocznej karcie (w tle i w pauzie — wyłącznie nagrywanie do przodu).
    function canPlay(video) { return !!video && !video.paused && visibleOrBg(); }

    function send(msg, cb) {
        try {
            chrome.runtime.sendMessage(msg, function (r) {
                void chrome.runtime.lastError;
                // zdanie nie zabrzmi (błąd głosu, cenzor, inna karta) → film rusza od razu
                if (msg.action === 'TTS_PLAY' && stoi && !mowi && !(r && /play/.test(r.status))) resumeFilm();
                if (cb) cb(r);
            });
        } catch (e) { resumeFilm(); }
    }
    function withExtra(msg, extra) {
        if (extra) for (var k in extra) if (Object.prototype.hasOwnProperty.call(extra, k)) msg[k] = extra[k];
        return msg;
    }

    // Jeden przebieg. cfg:
    //   list (posortowane po startMs), nowMs, off (przesunięcie napisów), rate (tempo filmu), lookaheadMs,
    //   budget (budgetFor), canPlay (canPlay), preroll (ms wcześniej, np. głosy zdalne),
    //   preloaded / played: Set, keyOf(c, i) → klucz w zbiorach (domyślnie c.id), idOf(c, i) → id dla lektora (domyślnie c.id),
    //   ready(c, i) → czy kwestia ma tekst (domyślnie !!c.text), allowPreload(c, i, startT), onPreload(c, i, startT),
    //   onPlay(c, i) → false = nie czytaj (blokada; kwestia zostaje oznaczona jako przeczytana), afterPlay(c, i),
    //   extra (pola dopisywane do każdej wiadomości, np. platform), video (film do zatrzymania na czas mowy, patrz pauseFor).
    // Zwraca, ile zostało z budżetu nagrywania.
    // [AGENT-EXP] 2026-12-18: dokument lektora wstał od nowa (Chrome go zamknął, restart) — jego pamięć nagrań jest pusta,
    // a zbiory 'preloaded' skryptów dalej mówiły „już zlecone”, więc zapas stał na 0:00. Każdy zbiór czyścimy raz
    // na sygnał, przy jego najbliższym przebiegu: zlecenia idą jeszcze raz (gotowe wracają z dysku).
    var offGen = 0, offSeen = typeof WeakMap === 'function' ? new WeakMap() : null;
    try {
        chrome.runtime.onMessage.addListener(function (msg) {
            if (msg && msg.action === 'LEKTOR_OFFSCREEN_NEW') offGen++;
        });
    } catch (e) {}
    function tick(cfg) {
        if (offGen && offSeen && cfg.preloaded && offSeen.get(cfg.preloaded) !== offGen) {
            offSeen.set(cfg.preloaded, offGen);
            cfg.preloaded.clear();
        }
        var list = cfg.list || [], now = cfg.nowMs, off = cfg.off || 0, look = Math.max(0, cfg.lookaheadMs || 0);
        var budget = cfg.budget || 0, pre = cfg.preroll || 0, rate = cfg.rate > 0 ? cfg.rate : 1;
        if (zwol) rate = zwol.user;   // [AGENT-EXP] 2026-12-27: okno kwestii i tempo głosu z prędkości użytkownika, nie ze zwolnionej
        for (var i = 0; i < list.length; i++) {
            var c = list[i];
            if (!c) continue;
            var st = c.startMs + off, en = c.endMs + off;
            if (now > en + 1000) continue;
            if (st - pre > now + look) break;
            if (!(cfg.ready ? cfg.ready(c, i) : !!c.text)) continue;
            var key = cfg.keyOf ? cfg.keyOf(c, i) : c.id;
            var id = cfg.idOf ? cfg.idOf(c, i) : c.id;
            if (budget > 0 && !cfg.preloaded.has(key) && st >= now && st <= now + look
                && (!cfg.allowPreload || cfg.allowPreload(c, i, st))) {
                budget--;
                cfg.preloaded.add(key);
                if (cfg.onPreload) cfg.onPreload(c, i, st);
                // slotMs: okno kwestii od jej początku — offscreen ocenia, czy zdanie się zmieści (✂ skracanie)
                send(withExtra({ action: 'TTS_PRELOAD', id: id, text: c.text, startMs: st, endMs: en, nowMs: now,
                    slotMs: slotMs(list, i, st, off, rate) }, cfg.extra));
            }
            if (cfg.canPlay && !cfg.played.has(key) && now >= st - pre && now < en) {
                cfg.played.add(key);
                teraz = { list: list, i: i, off: off, v: cfg.video };
                if (cfg.onPlay && cfg.onPlay(c, i) === false) continue;
                zwFilm = cfg.video || null;
                pauseFor(cfg.video);
                send(withExtra({ action: 'TTS_PLAY', id: id, text: c.text, durationMs: c.endMs - c.startMs,
                    startMs: st, endMs: en, rate: rate, slotMs: slotMs(list, i, now, off, rate) }, cfg.extra));
                if (cfg.afterPlay) cfg.afterPlay(c, i);
            }
        }
        return budget;
    }

    // Kwestia przerwana pauzą (bez „Czytaj zawsze do końca”): po wznowieniu czytana od początku — jeśli lektor
    // (ok. 14 znaków/s) nie zdążył jej skończyć przed pauzą. atMs = miejsce pauzy, nowMs = miejsce wznowienia.
    // Zwraca liczbę kwestii przywróconych do czytania.
    function rearmAfterPause(list, played, keyOf, atMs, nowMs, off) {
        if (!(atMs >= 0) || Math.abs(nowMs - atMs) > 1500) return 0;   // przewinięte w czasie pauzy — tym zajmuje się 'seeked'
        var n = 0;
        off = off || 0;
        for (var i = 0; i < (list || []).length; i++) {
            var c = list[i];
            if (!c) continue;
            var st = c.startMs + off, en = c.endMs + off, key = keyOf ? keyOf(c, i) : c.id;
            if (atMs < st || atMs >= en || !played.has(key)) continue;
            if (atMs - st < estSpeechMs(c.text)) { played.delete(key); n++; }
        }
        return n;
    }
    function readToEndOn() {
        try { var O = window.__LivedubOpts; return !!O && !!(O.get('readToEnd') || O.get('pauzaDoczytaj')); } catch (e) { return false; }
    }

    // [FIX 2026-11-02] „Czytam z: …” — skąd lektor bierze tekst w tej ramce (pasek 📊, arkusz ⚙, popup).
    var source = { name: '', cues: 0, at: 0 };
    function setSource(name, cues) {
        source = { name: String(name || ''), cues: Number(cues) || 0, at: Date.now() };
    }
    function getSource() { return source.name ? source : null; }
    try {
        chrome.runtime.onMessage.addListener(function (msg, _sender, sendResponse) {
            if (!msg || msg.action !== 'LEKTOR_SOURCE' || !source.name) return;   // ramka bez źródła milczy — odpowie inna
            sendResponse({ ok: true, source: source.name, cues: source.cues, top: window === window.top });
        });
    } catch (e) {}

    // [FIX 2026-11-02] 🔉 „Ściszaj film tylko, gdy lektor mówi” (popup → Ducking; duckWhileSpeaking, od 3.7.1 domyślnie wł.).
    // Dokument lektora wysyła TTS_SPEAK, gdy NAPRAWDĘ zaczyna mówić, a TTS_QUEUE_IDLE, gdy skończył — film ścisza się
    // na czas mowy i wraca od razu po jej końcu (od 3.7.1 bez 0,4 s czekania). Zmiany głośności płynne (~0,25 s).
    // Skrypty stron: duckAllowed() na początku swojego applyDuck, setVol() zamiast video.volume = …, onDuck(duck, restore).
    // [FIX 2026-11-16] Wcześniej tryb „tylko gdy mówi” nie przywracał głośności, gdy lektor MILCZAŁ: film zostawał
    // na 20% (np. odtwarzacz zapamiętał poziom z poprzedniej sesji, a applyDuck kończyło się na „nie ściszaj” — bez
    // przywrócenia). Teraz stan jest liczony w JEDNYM miejscu (duckApply) i pilnowany co sekundę, także po cichu.
    var duckWhile = false, duckWhileRaw = false, duckInstant = false, speaking = false, holdT = 0, hooks = [], applied = null, speakAt = 0;
    try {
        // [FIX 2026-11-22] v3.7.1: „ściszaj tylko, gdy lektor mówi” jest domyślnie WŁĄCZONE. Jednorazowo (duckWhileMigr371)
        // włączamy je też u osób, które miały dawną domyślną wartość — potem decyduje checkbox w popupie.
        chrome.storage.local.get(['duckWhileSpeaking', 'duckWhileMigr371'], function (r) {
            r = r || {};
            if (!r.duckWhileMigr371) {
                r.duckWhileSpeaking = true;
                try { chrome.storage.local.set({ duckWhileSpeaking: true, duckWhileMigr371: true }); } catch (e) {}
            }
            duckWhileRaw = r.duckWhileSpeaking !== false;
            duckRefresh(true);   // film ma grać pełną głośnością, dopóki lektor nie odezwie się
        });
        // [FIX 2026-11-22] „natychmiast”: bez płynnej zmiany głośności i bez 0,4 s czekania po zakończeniu mowy.
        // [FIX 2026-11-22b] „natychmiast” SAM włącza tryb „tylko gdy lektor mówi” (skokowo). Wcześniej działał tylko
        // razem z trybem płynnym — gdy był zaznaczony sam, film ściszał się na stałe i nie wracał.
        chrome.storage.local.get('duckInstant', function (r) { duckInstant = !!(r && r.duckInstant); duckRefresh(true); });
        chrome.storage.onChanged.addListener(function (ch, a) {
            if (a !== 'local' || (!ch.duckInstant && !ch.duckWhileSpeaking)) return;
            if (ch.duckInstant) duckInstant = !!ch.duckInstant.newValue;
            if (ch.duckWhileSpeaking) duckWhileRaw = !!ch.duckWhileSpeaking.newValue;
            duckRefresh(false);
        });
        chrome.runtime.onMessage.addListener(function (msg) {
            if (!msg || !duckWhile) return;
            if (msg.action === 'TTS_SPEAK') {
                clearTimeout(holdT);
                if (!speaking) { try { console.debug('[Multilektor] ściszanie: lektor zaczął mówić'); } catch (e) {} }
                speaking = true;
                speakAt = Date.now();
                duckApply();
            } else if (msg.action === 'TTS_QUEUE_IDLE') {
                clearTimeout(holdT);
                // [FIX 2026-11-22] głośność wraca od razu po zakończeniu mowy — bez 0,4 s czekania (w obu trybach;
                // w trybie płynnym zaczyna się od razu ~0,25 s płynnego powrotu, w trybie „natychmiast” — skok)
                try { console.debug('[Multilektor] ściszanie: lektor skończył — przywracam głośność'); } catch (e) {}
                speaking = false; duckApply();
            }
        });
        // [FIX 2026-11-16] co sekundę: (1) pilnuj właściwej głośności (lektor milczy → pełna),
        // (2) zgubiony TTS_QUEUE_IDLE (restart silnika) nie zostawia filmu ściszonego na zawsze.
        setInterval(function () {
            if (speaking && Date.now() - speakAt > 20000) speaking = false;
            duckApply();
        }, 1000);
    } catch (e) {}
    // tryb „tylko gdy mówi” = checkbox płynny ALBO checkbox „natychmiast”
    function duckRefresh(force) {
        var nw = duckWhileRaw || duckInstant;
        var changed = nw !== duckWhile;
        duckWhile = nw;
        if (duckWhile) { duckApply(force || changed); return; }
        if (changed) {   // powrót do trybu klasycznego: film ma być ściszony stale — oddajemy głos skryptowi strony
            speaking = false;
            applied = 'duck'; hooks.forEach(function (h) { try { h.duck(); } catch (e) {} });
        }
    }
    function duckApply(force) {
        if (!hooks.length) { applied = null; return; }
        // tryb klasyczny (checkbox wył.): głośnością rządzi skrypt strony — ścisza stale, my nie mieszamy
        if (!duckWhile) { applied = 'duck'; return; }
        var want = (duckWhile && speaking) ? 'duck' : 'restore';
        if (!force && applied === want) return;
        applied = want;
        hooks.forEach(function (h) { try { want === 'duck' ? h.duck() : h.restore(); } catch (e) {} });
    }
    function duckAllowed() { return !duckWhile || speaking; }
    function onDuck(duck, restore) {
        hooks.push({ duck: duck, restore: restore });
        duckApply(true);   // nowy odbiorca od razu dostaje właściwy stan (nie czeka na TTS_SPEAK/IDLE)
    }
    var fades = typeof WeakMap === 'function' ? new WeakMap() : null;
    function setVol(v, target) {
        if (!v) return;
        target = Math.max(0, Math.min(1, Number(target)));
        if (!isFinite(target)) return;
        var run = fades && fades.get(v);
        if (!duckWhile || duckInstant || !fades) { if (run) { clearInterval(run.t); fades.delete(v); } v.volume = target; return; }
        if (run && Math.abs(run.to - target) < 0.005) return;   // już płynie w tę stronę
        if (run) clearInterval(run.t);
        var from = v.volume, n = 0;
        if (Math.abs(from - target) < 0.01) { try { v.volume = target; } catch (e) {} fades.delete(v); return; }
        var t = setInterval(function () {
            n++;
            try { v.volume = from + (target - from) * (n / 10); } catch (e) {}
            if (n >= 10) { clearInterval(t); fades.delete(v); }
        }, 25);
        fades.set(v, { t: t, to: target });
    }

    // [FIX 2026-11-22] Głośność, do której film właśnie PŁYNIE (trwa płynna zmiana) — albo null. Skrypty stron zapamiętują
    // „głośność sprzed ściszenia” z tej wartości, a nie z chwilowej v.volume: lektor odzywał się w połowie powrotu
    // (np. przy 50%), ta połowa zostawała „pierwotną głośnością” i film po każdym zdaniu wracał coraz ciszej.
    function volTarget(v) { var run = v && fades && fades.get(v); return run ? run.to : null; }

    // [AGENT-EXP] 2026-12-27: który <video> to film. Prime ma na stronie filmu dwa: zwiastun (pierwszy) i odtwarzacz w #dv-web-player —
    // zwiastunu nie bierzemy nigdy (null = odtwarzacza jeszcze nie ma). Gdzie indziej: wczytany, potem grający, potem najdłuższy;
    // przy remisie zostaje dotychczasowy (cur). Kopia dla świata MAIN: cenzor_main.js — zmieniaj obie.
    function wybierzFilm(prime, cur) {
        var pl = prime && document.querySelector('#dv-web-player');
        var all = Array.prototype.slice.call((pl || document).querySelectorAll(prime && !pl ? 'video:not(#main video)' : 'video'));
        var ok = all.filter(function (v) { return v.readyState > 0; });
        if (!ok.length) return all.indexOf(cur) >= 0 ? cur : all[0] || null;
        if (ok.length === 1) return ok[0];
        var area = ok.map(function (v) { var r = v.getBoundingClientRect(); return r.width * r.height; }), max = Math.max.apply(null, area);
        return ok.filter(function (v, i) { return area[i] * 4 >= max; })   // miniatury z podglądem to nie film
            .reduce(function (a, b) {
                if (a.paused !== b.paused) return a.paused ? b : a;
                var d = (b.duration || 0) - (a.duration || 0);
                return d > 0 || (!(d < 0) && b === cur) ? b : a;
            });
    }
    var IS_PRIME = /(^|\.)(primevideo|amazon)\.com$/.test(location.hostname);
    function film(cur) { return wybierzFilm(IS_PRIME, cur); }

    // [AGENT-EXP] 2026-12-27: „Czytaj całymi zdaniami” (czytajZdania): gotowe napisy w języku lektora też sklejane w zdania. Tłumaczone skleja zdMerge skryptów
    // stron przed tłumaczeniem, więc lista z tłumaczeniem (text ≠ src) albo jeszcze bez tekstu wraca bez zmian. Kopia zdMerge musi być identyczna z pozostałymi.
    var ZD_MAX_CHARS = 220, ZD_MAX_MS = 12000, ZD_GAP_MS = 1500;
    var zdOn = true;
    try {
        chrome.storage.local.get('extTrJoinSentences', function (r) { if (r && r.extTrJoinSentences === false) zdOn = false; });
        chrome.storage.onChanged.addListener(function (ch, area) { if (area === 'local' && ch.extTrJoinSentences) zdOn = ch.extTrJoinSentences.newValue !== false; });
    } catch (e) {}
    function zdPlain(t) { return String(t || '').replace(/<[^>]*>/g, '').replace(/\{[^}]*\}/g, '').trim(); }
    // [AGENT-EXP] 2026-12-27: koniec zdania w każdym piśmie (arabskie ؟, hindi ।, ormiańskie ։, greckie ;, 」 po znaku). Japoński, koreański, chiński, tajski itd.
    // zwykle nie mają kropek, więc tam linijka jest całym zdaniem, chyba że kończy się przecinkiem albo partykułą, po której zdanie idzie dalej.
    var ZD_KONIEC = /([.!?…。．！？｡♪\])）】］؟۔।॥։።။។\u037e]|\p{Script=Greek};)["'”’»」』】）]*$/u;
    var ZD_BEZ_KROPEK = /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}ー\p{Script=Hangul}\p{Script=Thai}\p{Script=Lao}\p{Script=Khmer}\p{Script=Myanmar}]["'”’»」』】）]*$/u;
    var ZD_DALEJ = /(て|で|に|を|が|は|と|も|へ|や|から|まで|より|けど|けれど|ので|のに|たら|なら)$|(?<=[가-힣])(은|는|을|를|이|가|에|에서|의|와|과|도|로|고|서|면|지만|는데|니까)$/;
    function zdEnds(t) { t = zdPlain(t); return ZD_KONIEC.test(t) || (ZD_BEZ_KROPEK.test(t) && !ZD_DALEJ.test(t)); }
    function zdEllipsis(t) { return /(\.\.\.|…)["'”’»]*$/.test(zdPlain(t)); }
    // nowa osoba („- Hi.”) albo dźwięk / muzyka („[wzdycha]”, „♪”) — od tego nie zaczyna się dalszy ciąg zdania
    function zdNewSpeaker(t) { return /^[-–—]\s*\S|^[\[(♪（【「『]/.test(zdPlain(t)); }
    // Czy „next” to dalszy ciąg zdania „cur” (gapMs = przerwa między nimi).
    function zdContinues(cur, next, gapMs) {
        var c = zdPlain(cur), n = zdPlain(next);
        if (!c || !n || zdNewSpeaker(n)) return false;
        if (/^[-–—]/.test(c) && /\s[-–—]\s*\S/.test(c)) return false;   // „- Hi. - Hello.” — dwie osoby w jednej kwestii
        var lower = /^(\.\.\.|…)?\s*\p{Ll}/u.test(n);
        if (zdEnds(c) && !(zdEllipsis(c) && lower)) return false;       // „I was thinking...” + „...maybe” — dalej
        if (c.length + 1 + n.length > ZD_MAX_CHARS) return false;
        return gapMs <= (lower ? ZD_GAP_MS * 2 : ZD_GAP_MS);
    }
    function zdJoin(a, b) {
        a = String(a || '').trim(); b = String(b || '').trim();
        if (!a) return b;
        if (!b) return a;
        if (zdEllipsis(a) && /^(\.\.\.|…)/.test(b)) {
            a = a.replace(/(\.\.\.|…)(["'”’»]*)$/, '$2');
            b = b.replace(/^(\.\.\.|…)\s*/, '');
        }
        return (a + ' ' + b).replace(/\s+/g, ' ').trim();
    }
    // [AGENT-EXP] 2026-12-27: automatyczne napisy często nie mają kropek, a nowe zdanie widać po dużej literze. Zwraca funkcję: czy kwestia t zaczyna nowe zdanie.
    // Imię („John”) i angielskie „I” też są z dużej, więc liczy się tylko słowo, które w tych napisach jest także z małej. Gdy prawie każda linijka
    // zaczyna się dużą literą, duża litera nic nie znaczy.
    function zdDuze(list, field) {
        var male = new Set(), lc = 0, uc = 0, p = '';
        (list || []).forEach(function (c) {
            var t = zdPlain(c && c[field]);
            (t.match(/[\p{L}\p{M}'’]+/gu) || []).forEach(function (w) { if (/^\p{Ll}/u.test(w)) male.add(w); });
            if (p && !zdEnds(p)) { if (/^\p{Ll}/u.test(t)) lc++; else if (/^\p{Lu}/u.test(t)) uc++; }
            p = t;
        });
        if (lc < (lc + uc) * 0.2 || !lc) return function () { return false; };
        return function (t) {
            var w = (/^["'“„«]*(\p{Lu}[\p{L}\p{M}'’]*)/u.exec(zdPlain(t)) || [])[1];
            return !!w && male.has(w.toLowerCase());
        };
    }
    // Lista {startMs, endMs, [field]} → nowa lista zdań {startMs, endMs, [field]}; wejście bez zmian.
    function zdMerge(list, field) {
        if (!zdOn || !list || list.length < 2) return list;
        field = field || 'text';
        var out = [], g = null, duze = zdDuze(list, field);
        for (var i = 0; i < list.length; i++) {
            var c = list[i], t = String((c && c[field]) || '').replace(/\s+/g, ' ').trim();
            if (!t) continue;
            var st = +c.startMs || 0, en = Math.max(+c.endMs || 0, st + 400);
            if (g && en - g.startMs <= ZD_MAX_MS && !duze(t) && zdContinues(g[field], t, st - g.endMs)) {
                g[field] = zdJoin(g[field], t);
                g.endMs = Math.max(g.endMs, en);
                continue;
            }
            if (g) out.push(g);
            g = { startMs: st, endMs: en };
            g[field] = t;
        }
        if (g) out.push(g);
        if (out.length < list.length) { try { console.log('[Lektor] Całe zdania: ' + list.length + ' kwestii → ' + out.length + ' zdań do tłumaczenia'); } catch (e) {} }
        return out;
    }
    function zdania(list) {
        var O = window.__LivedubOpts;
        if (!O || !O.get('czytajZdania') || !list || list.length < 2) return list;
        if (!list.every(function (c) { return c && c.text && (!c.src || c.src === c.text); })) return list;
        var bylo = zdOn, m;
        zdOn = true;   // ta opcja nie zależy od „Tłumacz całe zdania”
        try { m = zdMerge(list, 'text'); } finally { zdOn = bylo; }
        return m.map(function (c) { return { id: 'zd_' + c.startMs + '_' + c.endMs, startMs: c.startMs, endMs: c.endMs, src: c.text, text: c.text, words: c.text.split(/\s+/).length }; });
    }

    // [AGENT-EXP] 2026-12-27: „Kilka zdań naraz” w nakładce (captionBlok): sąsiednie kwestie jako jeden blok, który stoi na ekranie, a lektor czyta każdą w jej
    // własnym czasie. Blok kończy się na kropce albo przed dużą literą (od 100 znaków), na pauzie w mowie ponad 1,5 s albo na 220 znakach. Długości z oryginału — tłumaczenie dochodzi później.
    var duzeL = null, duzeN = 0, duzeF = null;   // zdDuze liczone raz na listę
    var teraz = null;   // ostatnio czytana kwestia: { list, i, off, v }
    // jedna = sama bieżąca kwestia; doMs = do kiedy (czas filmu) napis ma stać: do następnej kwestii, a przed ciszą ponad 5 s — 1,5 s po ostatniej
    function blok(text, blocked, jedna) {
        var l = teraz && teraz.list, c = l && l[teraz.i];
        if (!c || c.text !== text) return null;   // czytanie na żywo z ekranu
        var len = function (k) { return String(l[k].src || l[k].text || '').length + 1; };
        var a = teraz.i, od, n, k;
        if (duzeL !== l || duzeN !== l.length) { duzeL = l; duzeN = l.length; duzeF = zdDuze(l, l[0].src ? 'src' : 'text'); }
        while (a > 0 && l[a].startMs - l[a - 1].endMs <= 1500) a--;
        for (od = k = a, n = 0; k < l.length; k++) {
            if (k > od && (l[k].startMs - l[k - 1].endMs > 1500 || n + len(k) > 220 || (n >= 100 && (zdEnds(l[k - 1].src || l[k - 1].text) || duzeF(l[k].src || l[k].text))))) {
                if (k > teraz.i) break;
                od = k; n = 0;
            }
            n += len(k);
        }
        if (jedna) { od = teraz.i; k = od + 1; }
        var kon = l[k - 1].endMs, nast = l[k];
        var w = l.slice(od, k).filter(function (x) { return x.text && !(blocked && blocked(x.text)); });
        return { text: w.map(function (x) { return x.text; }).join(' '), src: w.map(function (x) { return x.oryg || (x.src !== x.text && x.src) || ''; }).join(' '), v: teraz.v,
            odMs: l[od].startMs + teraz.off, doMs: (nast && nast.startMs - kon <= 5000 ? Math.max(kon, nast.startMs) : kon + 1500) + teraz.off };
    }

    window.__LektorSched = {
        zdania: zdania,
        blok: blok,
        film: film,
        CPS: CPS, estSpeechMs: estSpeechMs, slotMs: slotMs, budgetFor: budgetFor, canPlay: canPlay, visibleOrBg: visibleOrBg, tick: tick,
        send: send, pauseFor: pauseFor, resumeFilm: resumeFilm, paused: function (v) { return !!v && v === stoi; }, ownPlay: function () { return naszPlay; },
        rearmAfterPause: rearmAfterPause, readToEndOn: readToEndOn, setSource: setSource, getSource: getSource,
        duckAllowed: duckAllowed, onDuck: onDuck, setVol: setVol, volTarget: volTarget, duckWhileOn: function () { return duckWhile; }
    };
})();

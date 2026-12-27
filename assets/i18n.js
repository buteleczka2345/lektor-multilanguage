// i18n.js — Multilektor: język interfejsu (polski / angielski). [AGENT-EXP] 2026-10-21
// Teksty w kodzie zostają po polsku; słownik pl → en jest w assets/i18n_en.js (self.ML_I18N_EN, wczytany wcześniej).
// Wybór: chrome.storage.local.uiLang = 'en' → angielski; wszystko inne (też dawne 'auto') → polski. [AGENT-EXP] 2026-12-14
// Strony rozszerzenia (popup, Ustawienia): MLi18n.page() tłumaczy cały dokument i pilnuje zmian (MutationObserver).
// Skrypty na stronach z filmem: MLi18n.watch(element) — TYLKO panele lektora, nigdy interfejs serwisu.
// Elementy z atrybutem data-noi18n (np. lista czytanych napisów) i pola tekstowe są pomijane.
// Tłumaczenie: najpierw cały tekst węzła, potem znane fragmenty (najdłuższe pierwsze) — dla tekstów sklejanych
// z liczbami („Pobrano 12 kwestii”). Fragment w cudzysłowie „…” (tytuł, napis z filmu) nie jest tłumaczony.
// Oryginał każdego węzła jest zapamiętany, więc powrót na polski działa od razu, bez przeładowania.
(function () {
    'use strict';
    if (self.MLi18n) return;

    var EN = self.ML_I18N_EN || {};
    var ATTRS = ['title', 'placeholder', 'aria-label', 'alt'];
    var SKIP_TAGS = { SCRIPT: 1, STYLE: 1, TEXTAREA: 1, CODE: 1, PRE: 1, NOSCRIPT: 1 };
    var ATTR_ONLY = { TEXTAREA: 1, CODE: 1, PRE: 1 };   // treść bez zmian, ale title / placeholder tłumaczymy
    var norm = function (s) { return String(s).replace(/\s+/g, ' ').trim(); };

    var exact = new Map(), frags = [], fragsX = [];   // robi je buduj()
    // fragmenty: bez cudzysłowu na brzegu (tekst w „…” jest wycinany przed podmianą), najdłuższe pierwsze
    var unq = function (s) { return String(s).replace(/^[\s”“"]+|[\s„“"]+$/g, ''); };
    // [AGENT-EXP] 2026-12-26: 🌐 menu w innym języku: slownik = { angielski: przekład } (robi src/lang/menu.js; brak tekstu = angielski).
    // Inny język lektora: „into Polish” → „into German” itd. (te same wyjątki co w menu.js)
    var slownik = {}, gotowe = false;
    function wymien(v) {
        if (tgt === 'pl' || !/Polish/.test(v) || /Mateusz|bundled|Polish characters|^Polish$/.test(v)) return v;
        try { return v.replace('🇵🇱 ', '').replace(/Polish/g, new Intl.DisplayNames(['en'], { type: 'language' }).of(tgt)); } catch (e) { return v; }
    }
    function buduj() {
        if (gotowe) return;
        gotowe = true;
        var pary = function (f) {
            return Object.keys(EN).map(function (k) { return [unq(k), unq(f(EN[k]))]; })
                .filter(function (p) { return p[0].length >= 2; })
                .sort(function (a, b) { return b[0].length - a[0].length; });
        };
        var naJezyk = function (v) { return slownik[v] || wymien(v); };
        exact = new Map();
        Object.keys(EN).forEach(function (k) { exact.set(norm(k), naJezyk(EN[k])); });
        frags = pary(wymien);
        fragsX = lang === 'en' ? frags : pary(naJezyk);
    }

    function setSlownik(d) { slownik = d || {}; gotowe = false; }

    var lang = 'pl';
    var origText = new WeakMap();   // węzeł tekstowy → oryginał (polski)
    var origAttr = new WeakMap();   // element → { atrybut: oryginał }
    var roots = [];                 // { el, obs }

    var LETTER = /[\p{L}\p{N}]/u;
    // podmień k → v tylko jako całe słowo/frazę: „polski” nie rusza „polskie”, „Głos” nie rusza „Głosy”
    function replaceWhole(s, k, v) {
        var out = '', from = 0, i;
        var needL = LETTER.test(k.charAt(0)), needR = LETTER.test(k.charAt(k.length - 1));
        while ((i = s.indexOf(k, from)) !== -1) {
            var okL = !needL || i === 0 || !LETTER.test(s.charAt(i - 1));
            var j = i + k.length;
            var okR = !needR || j >= s.length || !LETTER.test(s.charAt(j));
            if (okL && okR) { out += s.slice(from, i) + v; from = j; }
            else { out += s.slice(from, i + 1); from = i + 1; }
        }
        return out + s.slice(from);
    }
    // cytaty „…”, które są częścią tekstów interfejsu (np. „Test lektora”) — te wolno tłumaczyć razem ze zdaniem
    var uiQuotes = new Set();
    Object.keys(EN).forEach(function (k) { (k.match(/„[^”]*”/g) || []).forEach(function (q) { uiQuotes.add(q); }); });
    function fragReplace(s, frags) {
        // inne cytaty „…” (tytuł filmu, zdanie z napisów, nazwa głosu) chowamy przed podmianą i wstawiamy z powrotem
        var kept = [];
        var masked = s.replace(/„[^”]*”/g, function (q) {
            if (uiQuotes.has(q)) return q;
            kept.push(q);
            return '\u0001' + (kept.length - 1) + '\u0002';
        });
        for (var i = 0; i < frags.length; i++) {
            var k = frags[i][0];
            if (masked.indexOf(k) !== -1) masked = replaceWhole(masked, k, frags[i][1]);
        }
        return masked.replace(/\u0001(\d+)\u0002/g, function (_, n) { return kept[+n]; });
    }

    function tr(s) {
        if (lang === 'pl' || !s || !/[A-Za-zĄĆĘŁŃÓŚŹŻąćęłńóśźż]/.test(s)) return s;
        buduj();
        var n = norm(s);
        if (exact.has(n)) {
            var lead = s.match(/^\s*/)[0], tail = s.match(/\s*$/)[0];
            return lead + exact.get(n) + tail;
        }
        // wszystko albo nic: zdanie przetłumaczone w połowie („Voice męski”) jest gorsze niż polskie
        var out = fragReplace(s, frags);
        if (hasPolish(out.replace(/„[^”]*”/g, ''))) return s;
        return lang === 'en' ? out : fragReplace(s, fragsX);
    }
    // polski został? ogonki albo częste polskie słowa bez ogonków (nie mylą się z angielskimi: bez „do”, „to”, „no”)
    var PL_LEFT = /[ąćęłńóśźżĄĆĘŁŃÓŚŹŻ]/;
    var PL_WORDS = /(^|[^\p{L}])(na|tej|nie|jest|oraz|lub|albo|bez|dla|przy|czy|jak|tylko|gdy|kiedy|jeszcze|tego|tym|tych|ten|ta|tu|pliku|plik|napisy|napisu|filmu|film|stronie|strony|strona|karty|karta|kliknij|lokalne|lokalny|rozpoznawanie|najlepsze|pobierz|szukaj|zapisz|kopiuj|wczytaj|w|z|i)(?=$|[^\p{L}])/u;
    function hasPolish(s) { return PL_LEFT.test(s) || PL_WORDS.test(s); }

    function skipped(el) {
        for (var e = el; e && e.nodeType === 1; e = e.parentElement) {
            if (SKIP_TAGS[e.tagName] || e.hasAttribute('data-noi18n') || e.isContentEditable) return true;
        }
        return false;
    }

    function doText(node) {
        var cur = node.nodeValue;
        var known = origText.get(node);
        // tekst zmieniony przez kod lektora (po polsku) → nowy oryginał
        var orig = (known && (known.en === cur)) ? known.pl : cur;
        var out = tr(orig);
        if (out !== cur) node.nodeValue = out;
        if (out !== orig) origText.set(node, { pl: orig, en: out }); else origText.delete(node);
    }

    function doAttrs(el) {
        var saved = origAttr.get(el) || {};
        var changed = false;
        ATTRS.forEach(function (a) {
            if (!el.hasAttribute(a)) return;
            var cur = el.getAttribute(a);
            var orig = (saved[a] && saved[a].en === cur) ? saved[a].pl : cur;
            var out = tr(orig);
            if (out !== cur) el.setAttribute(a, out);
            if (out !== orig) { saved[a] = { pl: orig, en: out }; changed = true; } else delete saved[a];
        });
        if (changed) origAttr.set(el, saved); else origAttr.delete(el);
    }

    function apply(root) {
        if (!root) return;
        if (root.nodeType === 3) { if (!skipped(root.parentElement)) doText(root); return; }
        if (root.nodeType !== 1 && root.nodeType !== 9 && root.nodeType !== 11) return;
        if (root.nodeType === 1) { if (skipped(root)) return; doAttrs(root); }
        var w = document.createTreeWalker(root, NodeFilter.SHOW_ELEMENT | NodeFilter.SHOW_TEXT, {
            acceptNode: function (n) {
                if (n.nodeType === 1) {
                    if (n.hasAttribute('data-noi18n')) return NodeFilter.FILTER_REJECT;
                    if (SKIP_TAGS[n.tagName]) { if (ATTR_ONLY[n.tagName]) doAttrs(n); return NodeFilter.FILTER_REJECT; }   // pole / kod: tylko podpowiedź
                    return NodeFilter.FILTER_ACCEPT;
                }
                return NodeFilter.FILTER_ACCEPT;
            }
        });
        for (var n = w.nextNode(); n; n = w.nextNode()) {
            if (n.nodeType === 3) doText(n); else doAttrs(n);
        }
    }

    // [AGENT-EXP] 2026-12-27: panel Łowcy (świat strony) nie ma storage — słownik menu w innym języku podaje mu i18n.js
    // ze świata izolowanego tej samej ramki. Prośba dopiero, gdy jest co tłumaczyć.
    function prosSlownik() { ready.then(function () { if (lang !== 'pl') window.postMessage({ __ml_slownik: 'daj' }, '*'); }); }
    if (typeof window !== 'undefined') window.addEventListener('message', function (ev) {
        var d = ev.data;
        if (ev.source !== window || !d || !d.__ml_slownik) return;
        if (hasStorage) { if (d.__ml_slownik === 'daj' && !isPage && lang !== 'pl' && lang !== 'en') window.postMessage({ __ml_slownik: 'jest', lang: lang, tgt: tgt, slownik: slownik }, '*'); return; }
        if (d.__ml_slownik !== 'jest' || !roots.length || !d.slownik || typeof d.slownik !== 'object') return;
        lang = String(d.lang); tgt = String(d.tgt || 'pl'); setSlownik(d.slownik);
        roots.forEach(function (r) { apply(r.el); });
    });

    var busy = false;
    function watch(el) {
        if (!el || roots.some(function (r) { return r.el === el; })) return;
        var obs = new MutationObserver(function (muts) {
            if (busy) return;
            busy = true;
            try {
                obs.disconnect();
                for (var i = 0; i < muts.length; i++) {
                    var m = muts[i];
                    if (m.type === 'childList') m.addedNodes.forEach(apply);
                    else if (m.type === 'characterData') { if (!skipped(m.target.parentElement)) doText(m.target); }
                    else if (m.type === 'attributes' && (!skipped(m.target) || (ATTR_ONLY[m.target.tagName] && !skipped(m.target.parentElement)))) doAttrs(m.target);
                }
            } finally {
                obs.observe(el, OBS_OPTS);
                busy = false;
            }
        });
        roots.push({ el: el, obs: obs });
        if (!hasStorage) prosSlownik();
        apply(el);
        obs.observe(el, OBS_OPTS);
    }
    var OBS_OPTS = { childList: true, subtree: true, characterData: true, attributes: true, attributeFilter: ATTRS };

    // [AGENT-EXP] 2026-12-14: domyślnie zawsze polski (także przy Chrome po angielsku) — angielski tylko po wybraniu EN.
    // Wcześniej 'auto' brało język Chrome i Polak z angielskim Chrome dostawał mieszankę PL/EN (opinia w sklepie).
    // [AGENT-EXP] 2026-12-26: każdy inny wybrany język = menu w tym języku (póki nie ma słownika — angielskie)
    function pick(pref) { return !pref || pref === 'auto' ? 'pl' : pref; }
    var isPage = false;   // strona rozszerzenia (popup, Ustawienia, okienka „Głos”) — tylko wtedy ustawiamy <html lang>
    var hasStorage = false;
    try { hasStorage = !!(self.chrome && chrome.storage && chrome.storage.local); } catch (e) {}
    // Świat strony (Łowca, MAIN) nie ma chrome.storage — język czyta z atrybutu data-ml-lang na <html>,
    // który ustawia i18n.js w świecie izolowanym tej samej ramki.
    var DOM_ATTR = 'data-ml-lang';
    function markDom(l) {
        if (!hasStorage || isPage) return;
        try { document.documentElement.setAttribute(DOM_ATTR, l === 'pl' ? 'pl' : 'en'); } catch (e) {}
    }
    // [AGENT-EXP] 2026-12-27: arabski, perski, hebrajski… od prawej — tylko strona z <html data-kierunek> (Ustawienia) i gdy menu ma już przekład
    function ustawKierunek() {
        var de = document.documentElement, k = 'ltr';
        if (!isPage || !de.hasAttribute('data-kierunek')) return;
        try { var i = new Intl.Locale(lang); if (Object.keys(slownik).length) k = (i.getTextInfo ? i.getTextInfo() : i.textInfo).direction; } catch (e) {}
        de.dir = k;
    }
    function setLang(l) {
        markDom(l);
        if (l === lang) return;
        lang = l;
        gotowe = false;
        if (isPage) { try { document.documentElement.lang = l; } catch (e) {} ustawKierunek(); }
        roots.forEach(function (r) { apply(r.el); });
    }

    // [AGENT-EXP] 2026-12-26: 🌍 „Język lektora” (lektorLang) dla wszystkich skryptów stron: tgt() = kod, isTgt('de-DE') = czy to ten język
    var TGT_INNE = { nb: 'no', nn: 'no', kmr: 'ku', cmn: 'zh', tl: 'fil' };
    function baza(l) {
        try { l = new Intl.Locale(String(l || '').replace(/_/g, '-').replace(/^a\./, '')).language || ''; } catch (e) { return ''; }
        return TGT_INNE[l] || l;
    }
    var tgt = 'pl', tgtCbs = [];
    function setTgt(l) {
        l = l || 'pl';
        // dla Łowcy (świat strony); także 'pl' — inaczej na angielskim Chrome wygrywały angielskie napisy
        try { if (!isPage && hasStorage) document.documentElement.setAttribute('data-ml-tgt', l); } catch (e) {}
        if (l === tgt) return;
        tgt = l;
        gotowe = false;
        if (fired) roots.forEach(function (r) { apply(r.el); });
        tgtCbs.forEach(function (f) { try { f(l); } catch (e) {} });
    }

    var fired = false;
    var ready = new Promise(function (resolve) {
        var done = function (l) { if (fired) return; fired = true; lang = l; markDom(l); resolve(lang); };
        if (hasStorage) {
            try {
                chrome.storage.local.get(['uiLang', 'lektorLang'], function (r) {
                    void chrome.runtime.lastError;
                    var l = pick(r && r.uiLang);
                    setTgt(r && r.lektorLang);
                    if (l === 'pl' || l === 'en') { done(l); return; }
                    chrome.storage.local.get(['uiDict', 'uiDictInfo'], function (d) { void chrome.runtime.lastError; if (d && d.uiDictInfo && d.uiDictInfo.lang === l) setSlownik(d.uiDict); done(l); });
                });
            }
            catch (e) { done(pick('auto')); }
            setTimeout(function () { done(pick('auto')); }, 1500);   // gdyby storage milczało (tylko pierwszy wynik się liczy)
            return;
        }
        var fromDom = function () { var v = document.documentElement && document.documentElement.getAttribute(DOM_ATTR); return v === 'en' || v === 'pl' ? v : ''; };
        if (fromDom()) { done(fromDom()); }
        else setTimeout(function () { done(fromDom() || pick('auto')); }, 1500);
        try {
            new MutationObserver(function () { var v = fromDom(); if (!v) return; if (!fired) done(v); else setLang(v); })
                .observe(document.documentElement, { attributes: true, attributeFilter: [DOM_ATTR] });
        } catch (e) {}
    });
    if (hasStorage) {
        try {
            chrome.storage.onChanged.addListener(function (ch, area) {
                if (area === 'local' && ch.uiLang) { setSlownik(null); setLang(pick(ch.uiLang.newValue)); }
                if (area === 'local' && ch.uiDictInfo && ch.uiDictInfo.newValue && ch.uiDictInfo.newValue.lang === lang) {
                    chrome.storage.local.get('uiDict', function (d) { void chrome.runtime.lastError; setSlownik(d && d.uiDict); ustawKierunek(); roots.forEach(function (r) { apply(r.el); }); });
                }
                if (area === 'local' && ch.lektorLang) setTgt(ch.lektorLang.newValue);
            });
        } catch (e) {}
    }

    // Przełącznik <select data-ui-lang> (auto / pl / en) w popupie i Ustawieniach — zmiana działa od razu wszędzie
    function bindSelects() {
        var sels = document.querySelectorAll('select[data-ui-lang]');
        if (!sels.length) return;
        var cur = 'pl';
        var show = function (v) { cur = pick(v); sels.forEach(function (s) { s.value = cur; }); };
        // [AGENT-EXP] 2026-12-26: lista języków menu (nazwy w ich własnym języku)
        import(chrome.runtime.getURL('src/lang/jezyki.js')).then(function (J) {
            sels.forEach(function (s) { s.replaceChildren.apply(s, J.listaJezykow().map(function (x) { return new Option(s.closest('.title-row') ? x[0].toUpperCase() : x[1], x[0]); })); });
            show(cur);
        });   // [AGENT-EXP] 2026-12-14: bez opcji Auto
        try { chrome.storage.local.get('uiLang', function (r) { void chrome.runtime.lastError; show(r && r.uiLang); }); } catch (e) {}
        try { chrome.storage.onChanged.addListener(function (ch, a) { if (a === 'local' && ch.uiLang) show(ch.uiLang.newValue); }); } catch (e) {}
        sels.forEach(function (s) {
            s.addEventListener('change', function () { try { chrome.storage.local.set({ uiLang: s.value }); } catch (e) {} });
        });
    }

    // Strona rozszerzenia: chowamy ją na moment (do odczytu ustawienia), żeby nie mignęła po polsku.
    function page() {
        isPage = true;
        var de = document.documentElement;
        try { de.removeAttribute(DOM_ATTR); } catch (e) {}
        de.style.visibility = 'hidden';
        var show = function () { de.style.visibility = ''; };
        var t = setTimeout(show, 1600);
        ready.then(function () {
            var go = function () {
                try { de.lang = lang; ustawKierunek(); watch(document.body || de); bindSelects(); } finally { clearTimeout(t); show(); }
            };
            if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', go, { once: true }); else go();
        });
    }

    self.MLi18n = {
        ready: ready,
        lang: function () { return lang; },
        setLang: function (l) { setLang(pick(l)); },   // na chwilę (bez zapisu); na stałe = storage uiLang
        t: tr,
        tgt: function () { return tgt; },
        isTgt: function (l) { var b = baza(l); return !!b && b === baza(tgt); },
        onTgt: function (f) { tgtCbs.push(f); },
        watch: function (el) { ready.then(function () { watch(el); }); },
        page: page
    };
    // <script src="…/i18n.js" data-page> w popupie / Ustawieniach = tłumacz cały dokument
    try { if (document.currentScript && document.currentScript.hasAttribute('data-page')) page(); } catch (e) {}
})();

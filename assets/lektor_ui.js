// lektor_ui.js — [AGENT-EXP] 2026-12-27: wspólne dla obu paneli „🎤 Lektor — co mówię” (sub_panel.js: YouTube, Netflix;
// dom_content.js: reszta stron): przeciąganie, skala (uiScale) i nakładka z czytanym tekstem (captionOverlay).
(function () {
    'use strict';
    if (window.__LektorUI) return;
    function opt(k) { return window.__LivedubOpts ? window.__LivedubOpts.get(k) : undefined; }
    function okno() { var e = document.scrollingElement || document.documentElement; return { w: e.clientWidth, h: e.clientHeight }; }   // bez pasków przewijania strony (inner* je wlicza)
    function lim(v, max) { return Math.max(0, Math.min(max, v)); }

    // W pełnym ekranie leżymy na odtwarzaczu: klik ani klawisz u nas nie może zatrzymać filmu. Bez „mouseup” — na nim kończy się trzymanie ◄ ►.
    function nieDlaFilmu(el) {
        ['click', 'dblclick', 'mousedown', 'pointerdown', 'pointerup', 'keydown', 'keyup'].forEach(function (n) { el.addEventListener(n, function (e) { e.stopPropagation(); }); });
    }

    // ---- Panel i pigułka: pairs = [[element, uchwyt], ...], wspólne miejsce (lektorPanelPos), zakotwiczone od DOŁU (panel rozwija się do góry).
    // Klik w pigułkę bez przesunięcia = rozwiń. Zawsze w całości na ekranie: także po zmianie skali, okna i długości listy.
    // naPelny() = skrypt strony zwija panel do pigułki (wejście i wyjście z pełnego ekranu); tu tylko przenosimy oba do odtwarzacza i z powrotem.
    function panel(pairs, naPelny) {
        var d = null, moved = false, want = null, sc = 1;
        function fit() {
            sc = Math.max(0.8, Math.min(2, (Number(opt('uiScale')) || 100) / 100));
            var W = okno();
            pairs.forEach(function (p) {
                var el = p[0];
                el.style.transformOrigin = 'left bottom'; el.style.transform = 'scale(' + sc + ')';
                if (!want || !el.offsetWidth) return;   // offset* = bez skali; ukryty dopasuje się, gdy się pokaże
                el.style.left = lim(want.x, W.w - el.offsetWidth * sc) + 'px';
                el.style.bottom = lim(want.b, W.h - el.offsetHeight * sc) + 'px';
                el.style.top = 'auto';
            });
        }
        pairs.forEach(function (p) {
            var el = p[0], h = p[1];
            h.style.cursor = 'move';
            h.addEventListener('mousedown', function (e) {
                var c = e.target.closest && e.target.closest('button,input');
                if (e.button !== 0 || (c && c !== h)) return;
                d = { el: el, x0: e.clientX, y0: e.clientY, left: el.offsetLeft, bottom: okno().h - el.offsetTop - el.offsetHeight };
                moved = false;
                e.preventDefault(); e.stopPropagation();
            });
            // po przeciągnięciu pigułki nie rozwijamy panelu
            el.addEventListener('click', function (e) { if (moved) { moved = false; e.stopImmediatePropagation(); e.preventDefault(); } }, true);
        });
        window.addEventListener('mousemove', function (e) {
            if (!d) return;
            if (!moved && Math.abs(e.clientX - d.x0) + Math.abs(e.clientY - d.y0) < 4) return;
            moved = true;
            want = { x: d.left + e.clientX - d.x0, b: d.bottom - (e.clientY - d.y0) };
            fit();
        }, true);
        window.addEventListener('mouseup', function () {
            if (!d) return;
            var s = d.el.style;
            d = null;
            if (!moved) return;
            setTimeout(function () { moved = false; }, 0);   // „click” zaraz po puszczeniu jest połknięty, następne kliknięcia działają
            want = { x: parseInt(s.left, 10), b: parseInt(s.bottom, 10) };
            try { chrome.storage.local.set({ lektorPanelPos: want }); } catch (e) {}
        }, true);
        window.addEventListener('resize', fit);
        function przenies() { var h = host(); pairs.forEach(function (p) { if (p[0].parentNode !== h) h.appendChild(p[0]); }); naPelny(); fit(); }
        pairs.forEach(function (p) { nieDlaFilmu(p[0]); });
        document.addEventListener('fullscreenchange', przenies);
        if (document.fullscreenElement) przenies();
        try { var ro = new ResizeObserver(fit); pairs.forEach(function (p) { ro.observe(p[0]); }); } catch (e) {}
        try {
            chrome.storage.local.get(['lektorPanelPos'], function (r) {
                var p = r && r.lektorPanelPos;
                if (p && isFinite(p.x) && isFinite(p.b)) { want = { x: p.x, b: p.b }; fit(); }   // stary zapis {x,y} (od góry) pomijamy
            });
        } catch (e) {}
        if (window.__LivedubOpts) window.__LivedubOpts.onChange(fit); else fit();
    }

    // ---- Nakładka: jedno zdanie na filmie. Miejsce = środek w ułamkach ekranu (nakladkaPos), więc pasuje też do pełnego ekranu.
    // [AGENT-EXP] 2026-12-27: wygląd jak w AutoDub — żółte tłumaczenie, pod nim biały, mniejszy oryginał; litery zależą od wielkości filmu (captionSize).
    // pos = null: na dole filmu, dopóki użytkownik jej nie przeciągnie.
    var cap = null, pos = null, hideT = 0, drag = null, saidAt = 0;
    function hide() { clearTimeout(hideT); if (cap) cap.style.display = 'none'; }
    function hideIn(ms) { clearTimeout(hideT); if (!stoi) hideT = setTimeout(hide, ms); }
    function filmNaEkranie(W, H) {
        var v = null, r = null;
        try { v = window.__LektorSched.film(); r = v && v.getBoundingClientRect(); } catch (e) {}
        return r && r.width > 100 && r.height > 60 ? r : { left: 0, top: 0, width: W, height: H };
    }
    function placeCap() {
        if (!cap || !cap.offsetWidth) return;
        var W = okno().w, H = okno().h, f = filmNaEkranie(W, H);
        var px = Math.max(12, 16 * Math.min(f.height / 360, f.width / 640) * Math.max(0.5, Math.min(2, (Number(opt('captionSize')) || 100) / 100)));
        cap.style.maxWidth = Math.min(W, f.width * 0.9) + 'px';
        cap.style.fontSize = px + 'px';
        for (var i = 0; i < 2 && cap.offsetHeight > f.height * 0.4; i++) { px = Math.max(12, px * Math.sqrt(f.height * 0.4 / cap.offsetHeight)); cap.style.fontSize = px + 'px'; }   // bardzo długie zdanie nie zasłania filmu
        var w = cap.offsetWidth / 2, h = cap.offsetHeight / 2;
        var x = pos ? pos.x * W : f.left + f.width / 2, y = pos ? pos.y * H : f.top + f.height * 0.9 - h;
        cap.style.left = Math.max(w, Math.min(W - w, x)) + 'px';
        cap.style.top = Math.max(h, Math.min(H - h, y)) + 'px';
    }
    function host() {   // w pełnym ekranie widać tylko dzieci tego elementu; Shadow DOM jak w lektor_bar.js
        var fe = document.fullscreenElement;
        if (!fe || fe.tagName === 'VIDEO' || fe.tagName === 'IFRAME') return document.body || document.documentElement;
        try { return fe.shadowRoot || (chrome.dom && chrome.dom.openOrClosedShadowRoot && chrome.dom.openOrClosedShadowRoot(fe)) || fe; } catch (e) { return fe; }
    }
    function show() {
        if (!cap) {
            cap = document.createElement('div');
            cap.setAttribute('data-lektor-ui', '');   // OCR, cenzor i szukanie napisów mają jej nie czytać
            cap.dir = 'auto';
            cap.style.cssText = 'position:fixed;z-index:2147483646;transform:translate(-50%,-50%);width:max-content;box-sizing:border-box;background:rgba(0,0,0,.72);color:#ffd700;font:bold 15px Arial,sans-serif;padding:.25em .6em;border-radius:5px;text-align:center;cursor:move;white-space:pre-wrap;line-height:1.3;text-shadow:0 1px 2px #000;';
            cap.addEventListener('mousedown', function (e) {
                if (e.button !== 0) return;
                var r = cap.getBoundingClientRect();
                drag = { dx: e.clientX - r.left - r.width / 2, dy: e.clientY - r.top - r.height / 2 };
                e.preventDefault();
            });
            nieDlaFilmu(cap);
        }
        var h = host();
        if (cap.parentNode !== h) h.appendChild(cap);
        cap.style.display = 'block';
        placeCap();
    }
    function czysc(t) { return String(t || '').replace(/\s+/g, ' ').trim(); }
    // [AGENT-EXP] 2026-12-27: znane całe napisy → napis stoi według czasu filmu, aż zastąpi go następny (jak w AutoDub), a nie do końca mowy
    var stoi = null, mowi = false;   // stoi: { v, odMs, doMs }
    setInterval(function () {
        if (!stoi || !cap || cap.style.display === 'none') return;
        var t = stoi.v.currentTime * 1000;
        if (t < stoi.odMs - 1000 || t > stoi.doMs + 5000 || (t > stoi.doMs + 400 && !mowi)) hide();   // przewinięty film albo cisza
    }, 200);
    function caption(text, src, blocked) {
        if (!opt('captionOverlay')) return;
        var bl = opt('captionBlok'), b = window.__LektorSched && window.__LektorSched.blok(text, blocked, !bl);
        if (b && bl) { text = b.text; src = b.src; }
        stoi = b && b.v ? b : null;
        saidAt = Date.now();
        var pierwszy = !cap;
        show();
        text = czysc(text); src = opt('captionOriginal') ? czysc(src) : '';
        cap.textContent = text;
        if (src && src !== text) {
            var o = document.createElement('div');
            o.dir = 'auto'; o.style.cssText = 'color:#fff;font-weight:normal;font-size:.85em;';
            o.textContent = src;
            cap.appendChild(o);
        }
        placeCap();
        hideIn(Math.max(4000, Math.min(9000, text.length * 90)));   // zapas, gdyby lektor się nie odezwał; mowa → TTS_SPEAK / TTS_QUEUE_IDLE
        if (pierwszy) chrome.storage.local.get('nakladkaPos', function (r) {
            var p = r && r.nakladkaPos;
            if (p && isFinite(p.x) && isFinite(p.y)) { pos = { x: p.x, y: p.y }; placeCap(); }
        });
    }
    window.addEventListener('mousemove', function (e) {
        if (!drag) return;
        pos = { x: (e.clientX - drag.dx) / okno().w, y: (e.clientY - drag.dy) / okno().h };
        placeCap();
    }, true);
    window.addEventListener('mouseup', function () {
        if (!drag) return;
        drag = null;
        if (!pos) return;   // sam klik, bez przesunięcia
        pos = { x: parseFloat(cap.style.left) / okno().w, y: parseFloat(cap.style.top) / okno().h };
        try { chrome.storage.local.set({ nakladkaPos: pos }); } catch (e) {}
    }, true);
    window.addEventListener('resize', placeCap);
    if (window.__LivedubOpts) window.__LivedubOpts.onChange(placeCap);   // suwak rozmiaru
    document.addEventListener('fullscreenchange', function () { if (cap && cap.style.display !== 'none') show(); });
    try {
        chrome.runtime.onMessage.addListener(function (m) {
            if (!m || !cap) return;
            if (m.action === 'TTS_SPEAK') mowi = true; else if (m.action === 'TTS_QUEUE_IDLE') mowi = false;
            if (m.action === 'TTS_SPEAK' && !stoi && opt('captionOverlay') && Date.now() - saidAt < 15000) { show(); hideIn(20000); }   // 20 s: zgubiony koniec mowy
            else if (m.action === 'TTS_QUEUE_IDLE') hideIn(700);   // zaraz następna kwestia → zostaje
        });
        chrome.storage.onChanged.addListener(function (ch, a) {
            if (a === 'local' && ((ch.enabled && !ch.enabled.newValue) || (ch.captionOverlay && !ch.captionOverlay.newValue))) { saidAt = 0; hide(); }
        });
    } catch (e) {}

    window.__LektorUI = { panel: panel, caption: caption };
})();

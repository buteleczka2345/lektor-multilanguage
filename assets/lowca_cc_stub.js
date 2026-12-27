// lowca_cc_stub.js — lekki przycisk CC na każdej stronie z filmem (świat izolowany, tylko główna ramka).
// Działa TYLKO gdy zaznaczony jest checkbox „Pokazuj GUI Łowcy (przycisk CC)” (storage: lowcaGui);
// background rejestruje ten skrypt dopiero wtedy (i wyrejestrowuje po odznaczeniu).
// Klik w CC otwiera małe menu:
//   🅾 OCR — włącz/wyłącz, język, ramka: osobne narzędzie (assets/ocr_tool.js), BEZ uruchamiania Łowcy,
//   🔍 Łowca napisów — dopiero to ładuje ciężkiego Łowcę (LOWCA_START) i otwiera jego panel.
// Jedyny przycisk na stronie: Łowca ma tylko panel, a liczbę znalezionych napisów pokazuje ten przycisk (ush:found).
(function () {
    'use strict';
    if (window.top !== window) return;
    if (window.__LEKTOR_CC_STUB__) return;
    window.__LEKTOR_CC_STUB__ = true;

    // [AGENT-EXP] 2026-12-27: menu od nowa — na wierzchu tylko to, co potrzebne, reszta w „Więcej ustawień”; wykrywanie i wyścig tłumaczy usunięte
    const LANGS = [
        ['', 'Język napisów: rozpoznaj sam'], ['pol', 'Polski'], ['eng', 'Angielski'], ['deu', 'Niemiecki'], ['fra', 'Francuski'], ['spa', 'Hiszpański'], ['ita', 'Włoski'],
        ['rus', 'Rosyjski'], ['ukr', 'Ukraiński'], ['chi_sim', 'Chiński uproszczony'], ['chi_tra', 'Chiński tradycyjny'], ['jpn', 'Japoński'], ['kor', 'Koreański']
    ];
    let ile = null, on = false, host = null, btn = null, menu = null, ocrBtn = null, langSel = null, info = null, ocrOn = false, busy = false, ocrChk = null, obEl = null, engSelEl = null, trSelEl = null, afChkEl = null, bigChkEl = null, bigSelEl = null, bigLinEl = null;   // [AGENT-EXP] trSelEl; afChkEl = 🎯 auto-ramka

    // [AGENT-EXP] 2026-12-27: ile napisów znalazł Łowca (zdarzenia z jego świata strony)
    const znalezione = new Set();
    function plakietka() { if (ile) { ile.textContent = String(znalezione.size); ile.style.display = znalezione.size ? 'flex' : 'none'; } }
    window.addEventListener('ush:found', (e) => { if (e.detail) znalezione.add(e.detail.id); plakietka(); });
    window.addEventListener('ush:reset', () => { znalezione.clear(); plakietka(); });
    function send(msg) {
        return new Promise((res) => { try { chrome.runtime.sendMessage(msg, (r) => { void chrome.runtime.lastError; res(r || null); }); } catch (e) { res(null); } });
    }
    function paintOcr() {
        if (ocrBtn) { ocrBtn.textContent = ocrOn ? '⏹ Wyłącz czytanie z obrazu' : '▶ Czytaj napisy z obrazu'; ocrBtn.classList.toggle('on', ocrOn); }
        if (ocrChk) ocrChk.checked = ocrOn;           // mały checkbox „OCR” obok CC
        if (btn) btn.classList.toggle('ocr', ocrOn);
        if (obEl) obEl.classList.toggle('on', ocrOn);
    }
    async function ocrCmd(cmd) {
        if (info) info.textContent = '…';
        const r = await send({ action: 'OCR_TOOL_CMD', cmd });
        if (r && r.ok) { ocrOn = !!r.on; if (info) info.textContent = r.status ? 'OCR: ' + r.status : ''; }
        else if (info) info.textContent = 'Nie widzę filmu — włącz odtwarzanie.';
        paintOcr();
    }
    function build() {
        host = document.createElement('div');
        host.setAttribute('data-lektor-cc', '');
        host.style.cssText = 'all:initial;position:fixed;right:18px;bottom:18px;z-index:2147483646;';
        const root = host.attachShadow({ mode: 'closed' });
        try { if (self.MLi18n) MLi18n.watch(root); } catch (e) {}   // [AGENT-EXP] 2026-10-21: język interfejsu (PL / EN)
        const st = document.createElement('style');
        st.textContent =
            '.cc{all:initial;box-sizing:border-box;width:44px;height:44px;border-radius:50%;background:rgba(18,18,22,.85);border:1px solid rgba(255,255,255,.3);' +
            'color:#7ee0ff;font:bold 13px system-ui,sans-serif;display:flex;align-items:center;justify-content:center;cursor:pointer;box-shadow:0 2px 8px rgba(0,0,0,.4);opacity:.75}' +
            '.cc{position:relative}.ile{position:absolute;top:-5px;right:-5px;min-width:16px;height:16px;padding:0 4px;box-sizing:border-box;border-radius:8px;background:#22a55b;color:#fff;font:bold 10px system-ui,sans-serif;align-items:center;justify-content:center}.cc:hover{opacity:1}.cc.ocr{color:#f0abfc;border-color:#e879f9;opacity:1}' +
            '.m{display:none;position:absolute;right:0;bottom:52px;width:250px;background:rgba(18,18,22,.96);border:1px solid #444;border-radius:10px;padding:8px;' +
            'font:12px system-ui,sans-serif;color:#eee;box-shadow:0 4px 16px rgba(0,0,0,.5);flex-direction:column;gap:6px;box-sizing:content-box;max-height:calc(100vh - 110px);overflow-y:auto}.m.open{display:flex}' +
            'details>*{margin-top:6px}summary{margin:0;cursor:pointer;color:#7ee0ff;font:12px system-ui,sans-serif}' +
            '.h{font-size:10px;color:#aaa}.i{appearance:none;width:100%;box-sizing:border-box;background:#22222a;color:#eee;border:1px solid #555;border-radius:6px;padding:6px 8px;font:12px system-ui,sans-serif;cursor:pointer;text-align:left}' +
            '.i:hover{border-color:#999}.i.on{border-color:#e879f9;color:#f0abfc}select.i{padding:5px}.inf{font-size:10px;color:#e9b5f5;min-height:12px}.sep{border-top:1px solid #333;margin:2px 0}' +
            '.ob{position:absolute;right:50px;bottom:11px;display:flex;align-items:center;gap:3px;background:rgba(18,18,22,.85);border:1px solid rgba(255,255,255,.3);' +
            'border-radius:11px;padding:2px 7px 2px 4px;font:bold 11px system-ui,sans-serif;color:#ddd;cursor:pointer;opacity:.75;white-space:nowrap}' +
            '.ob:hover{opacity:1}.ob input{margin:0;width:13px;height:13px;cursor:pointer;accent-color:#e879f9}.ob.on{color:#f0abfc;border-color:#e879f9;opacity:1}';
        btn = document.createElement('button');
        btn.className = 'cc'; btn.type = 'button'; btn.textContent = 'CC';
        ile = document.createElement('span'); ile.className = 'ile'; ile.title = 'Napisy znalezione na tej stronie'; btn.appendChild(ile); plakietka();
        btn.title = 'Napisy z obrazu (OCR) i Łowca napisów';
        menu = document.createElement('div'); menu.className = 'm';
        const h1 = document.createElement('div'); h1.className = 'h'; h1.textContent = '📷 Napisy wtopione w obraz (OCR)';
        h1.title = 'Gdy napisów na filmie nie da się zaznaczyć myszką';
        ocrBtn = document.createElement('button'); ocrBtn.className = 'i'; ocrBtn.type = 'button';
        ocrBtn.addEventListener('click', (e) => { e.stopPropagation(); ocrCmd('toggle').then(() => { btn.classList.toggle('ocr', ocrOn); }); });
        langSel = document.createElement('select'); langSel.className = 'i'; langSel.title = 'Zostaw „rozpoznaj sam”. Wybierz język tylko wtedy, gdy odczyt się myli.';
        LANGS.forEach((p) => { const o = document.createElement('option'); o.value = p[0]; o.textContent = p[1]; langSel.appendChild(o); });
        langSel.addEventListener('change', (e) => { e.stopPropagation(); try { chrome.storage.local.set({ ocrToolLang: langSel.value }); } catch (e2) {} });
        const engSel = document.createElement('select'); engSel.className = 'i';
        engSel.title = 'Szybki mniej obciąża komputer, ale częściej myli litery.';
        [['ppocr6s', 'Odczyt: dokładny (zalecany)'], ['ppocr6t', 'Odczyt: szybki (słabszy komputer)']].forEach((p) => { const o = document.createElement('option'); o.value = p[0]; o.textContent = p[1]; engSel.appendChild(o); });
        engSel.addEventListener('change', (e) => { e.stopPropagation(); try { chrome.storage.local.set({ ocrToolEngine: engSel.value }); } catch (e2) {} });
        engSelEl = engSel;
        // [AGENT-EXP] kto tłumaczy tekst z OCR (zmiana działa od razu)
        const trSel = document.createElement('select'); trSel.className = 'i';
        trSel.title = 'Kto tłumaczy obcy tekst z OCR. Bing był najszybszy w pomiarach (~0,2 s), Google ~1 s. Tłumacz strony wymaga włączonego „Przetłumacz stronę” w Immersive Translate / TWP.';
        [['skrypt', 'Tłumaczy: silnik z ustawień (lokalny → Bing)'], ['lokalny', 'Tłumaczy: tylko lokalny (Translator Chrome, bez sieci)'], ['bing', 'Tłumaczy: Bing — każdy język, najszybszy'], ['google', 'Tłumaczy: Google — każdy język'], ['strona', 'Tłumaczy: Immersive Translate / TWP (eksperyment)']].forEach((p) => { const o = document.createElement('option'); o.value = p[0]; o.textContent = p[1]; trSel.appendChild(o); });
        trSel.addEventListener('change', (e) => { e.stopPropagation(); try { chrome.storage.local.set({ ocrToolTr: trSel.value }); } catch (e2) {} });
        trSelEl = trSel;
        const frameBtn = document.createElement('button'); frameBtn.className = 'i'; frameBtn.type = 'button'; frameBtn.textContent = '▭ Pokaż, gdzie są napisy';
        frameBtn.addEventListener('click', (e) => { e.stopPropagation(); menu.classList.remove('open'); ocrCmd('frame'); });
        // [AGENT-EXP] 🎯 auto-ramka: OCR sam znajduje napisy na filmie (model wykrywania tekstu PP-OCR tiny, kilka klatek)
        const afLab = document.createElement('label'); afLab.className = 'i'; afLab.style.cssText = 'display:flex;align-items:center;gap:6px';
        afLab.title = 'Po włączeniu OCR sprawdza kilka klatek, sam ustawia ramkę na napisach i ją zapamiętuje. Szuka ponownie dopiero, gdy przez ~20 s nic nie przeczyta.';
        const afChk = document.createElement('input'); afChk.type = 'checkbox'; afChk.style.cssText = 'margin:0;accent-color:#e879f9;cursor:pointer';
        afChk.addEventListener('change', (e) => { e.stopPropagation(); try { chrome.storage.local.set({ ocrToolAutoFrame: afChk.checked }); } catch (e2) {} });
        afLab.addEventListener('click', (e) => e.stopPropagation());
        afLab.append(afChk, document.createTextNode('🎯 Sam znajdź miejsce napisów'));
        afChkEl = afChk;
        // [AGENT-EXP] 2026-10-19: 🔠 duże napisy (tłumaczenie od razu na obrazie filmu, też bez lektora) + rozmiar
        const bigLab = document.createElement('label'); bigLab.className = 'i'; bigLab.style.cssText = 'display:flex;align-items:center;gap:6px';
        bigLab.title = 'Przetłumaczony napis pojawia się od razu, dużą czcionką na dole filmu — także gdy lektor jest wyłączony. Lektor (gdy włączony) czyta po swojemu.';
        const bigChk = document.createElement('input'); bigChk.type = 'checkbox'; bigChk.style.cssText = 'margin:0;accent-color:#e879f9;cursor:pointer';
        bigChk.addEventListener('change', (e) => { e.stopPropagation(); try { chrome.storage.local.set({ ocrToolBigSubs: bigChk.checked }); } catch (e2) {} });
        bigLab.addEventListener('click', (e) => e.stopPropagation());
        bigLab.append(bigChk, document.createTextNode('🔠 Pokazuj tłumaczenie na filmie'));
        bigChkEl = bigChk;
        const bigSel = document.createElement('select'); bigSel.className = 'i'; bigSel.title = 'Wielkość dużych napisów';
        [['m', '🔠 Czcionka: średnia'], ['l', '🔠 Czcionka: duża'], ['xl', '🔠 Czcionka: bardzo duża']].forEach((p) => { const o = document.createElement('option'); o.value = p[0]; o.textContent = p[1]; bigSel.appendChild(o); });
        bigSel.addEventListener('change', (e) => { e.stopPropagation(); try { chrome.storage.local.set({ ocrToolBigSize: bigSel.value }); } catch (e2) {} });
        bigSel.addEventListener('click', (e) => e.stopPropagation());
        bigSelEl = bigSel;
        // [AGENT-EXP] 2026-10-19: ile napis wisi po zniknięciu oryginału (cisza)
        const bigLin = document.createElement('select'); bigLin.className = 'i'; bigLin.title = 'Jak długo duży napis zostaje na ekranie, gdy oryginalny napis już zniknął (cisza). Nowy napis zawsze od razu zastępuje stary.';
        [['0', '⏳ Po ciszy: znika od razu'], ['1000', '⏳ Po ciszy: zostaje 1 s'], ['2500', '⏳ Po ciszy: zostaje 2,5 s'], ['4000', '⏳ Po ciszy: zostaje 4 s'], ['6000', '⏳ Po ciszy: zostaje 6 s']]
            .forEach((p) => { const o = document.createElement('option'); o.value = p[0]; o.textContent = p[1]; bigLin.appendChild(o); });
        bigLin.addEventListener('change', (e) => { e.stopPropagation(); try { chrome.storage.local.set({ ocrToolBigLinger: Number(bigLin.value) }); } catch (e2) {} });
        bigLin.addEventListener('click', (e) => e.stopPropagation());
        bigLinEl = bigLin;
        info = document.createElement('div'); info.className = 'inf';
        const sep = document.createElement('div'); sep.className = 'sep';
        const lowcaBtn = document.createElement('button'); lowcaBtn.className = 'i'; lowcaBtn.type = 'button'; lowcaBtn.textContent = '🔍 Szukaj napisów na stronie (Łowca)';
        lowcaBtn.addEventListener('click', (e) => {
            e.stopPropagation();
            if (busy) return; busy = true; lowcaBtn.textContent = '🔍 Uruchamiam Łowcę…';
            send({ action: 'LOWCA_START', fromPage: true, openPanel: true }).then(() => {
                busy = false; lowcaBtn.textContent = '🔍 Szukaj napisów na stronie (Łowca)'; menu.classList.remove('open'); update();
            });
        });
        const wiecej = document.createElement('details'), wNagl = document.createElement('summary');
        wNagl.textContent = 'Więcej ustawień';
        wiecej.append(wNagl, engSel, trSel, afLab, bigSel, bigLin);
        menu.append(h1, ocrBtn, langSel, bigLab, frameBtn, wiecej, info, sep, lowcaBtn);
        // Mały checkbox „OCR” obok CC — szybkie włącz/wyłącz bez otwierania menu
        const ob = document.createElement('label'); ob.className = 'ob'; ob.title = 'OCR napisów z obrazu: zaznaczone = włączony (bez Łowcy)';
        ocrChk = document.createElement('input'); ocrChk.type = 'checkbox';
        ob.append(ocrChk, document.createTextNode('OCR'));
        ocrChk.addEventListener('change', (e) => {
            e.stopPropagation();
            const want = ocrChk.checked;
            ocrCmd(want ? 'start' : 'stop').then(() => {
                if (want && !ocrOn) { menu.classList.add('open'); paintOcr(); } // nie wystartował (np. brak filmu) — pokaż powód w menu
            });
        });
        obEl = ob;
        btn.addEventListener('click', (e) => {
            e.preventDefault(); e.stopPropagation();
            const open = !menu.classList.contains('open');
            menu.classList.toggle('open', open);
            if (open) {
                try { chrome.storage.local.get(['ocrToolLang', 'ocrToolEngine', 'ocrToolTr', 'ocrToolAutoFrame', 'ocrToolBigSubs', 'ocrToolBigSize', 'ocrToolBigLinger'], (r) => { if (afChkEl) afChkEl.checked = !!(r && r.ocrToolAutoFrame === true); if (bigChkEl) bigChkEl.checked = !(r && r.ocrToolBigSubs === false); if (bigSelEl) bigSelEl.value = (r && (r.ocrToolBigSize === 'm' || r.ocrToolBigSize === 'xl')) ? r.ocrToolBigSize : 'l'; if (bigLinEl) { const L = Number(r && r.ocrToolBigLinger); bigLinEl.value = [0, 1000, 2500, 4000, 6000].indexOf(L) >= 0 ? String(L) : '2500'; } /* [AGENT-EXP] 2026-10-19 🔠 */ /* [AGENT-EXP] 🎯 */ langSel.value = LANGS.some((p) => p[0] === (r && r.ocrToolLang)) ? r.ocrToolLang : ''; if (engSelEl) engSelEl.value = r && r.ocrToolEngine === 'ppocr6t' ? 'ppocr6t' : 'ppocr6s'; if (trSelEl) { const t = r && r.ocrToolTr; trSelEl.value = ['bing', 'google', 'strona', 'lokalny'].indexOf(t) !== -1 ? t : 'skrypt'; } }); } catch (e2) {}   // [AGENT-EXP] ocrToolTr
                paintOcr();
                if (ocrOn) ocrCmd('state').then(() => { btn.classList.toggle('ocr', ocrOn); }); // OCR mógł się sam zatrzymać (np. DRM)
            }
        });
        // kliknięcia w przycisk/menu nie sterują odtwarzaczem strony
        ['mousedown', 'mouseup', 'pointerdown', 'pointerup', 'dblclick', 'keydown', 'click'].forEach((n) => host.addEventListener(n, (e) => e.stopPropagation()));
        // klik poza przyciskiem/menu zamyka menu (kliki w środku — nie)
        document.addEventListener('click', (e) => { if (menu && !(e.composedPath && e.composedPath().indexOf(host) !== -1)) menu.classList.remove('open'); }, true);
        root.append(st, menu, ob, btn);
        paintOcr();
    }
    function mountTarget() {
        try { const fs = document.fullscreenElement; if (fs && fs.tagName !== 'VIDEO' && fs.tagName !== 'IFRAME') return fs; } catch (e) {}
        return document.documentElement;
    }
    function update() {
        const want = on && document.visibilityState === 'visible' && !!document.querySelector('video');
        if (want) {
            if (!host) build();
            const t = mountTarget();
            if (host.parentNode !== t) t.appendChild(host);
        } else if (host && host.parentNode) {
            host.parentNode.removeChild(host);
        }
    }

    // Stan OCR zgłaszany przez narzędzie (np. zatrzymane ✕ w okienku albo przez DRM) — checkbox i menu się aktualizują
    try {
        chrome.runtime.onMessage.addListener((msg) => {
            if (!msg || msg.action !== 'OCR_TOOL_STATE_PUSH') return;
            ocrOn = !!msg.on;
            if (info && msg.status) info.textContent = 'OCR: ' + msg.status;
            paintOcr();
        });
    } catch (e) {}

    try {
        chrome.storage.local.get('lowcaGui', (r) => { on = !!(r && r.lowcaGui); update(); });
        chrome.storage.onChanged.addListener((ch, area) => {
            if (area !== 'local' || !ch.lowcaGui) return;
            on = !!ch.lowcaGui.newValue;
            update();
        });
    } catch (e) {}
    // Film może pojawić się później (strony typu SPA) — tanie sprawdzenie co 2 s, tylko na widocznej karcie.
    setInterval(() => { if (on && document.visibilityState === 'visible') update(); }, 2000);
    document.addEventListener('visibilitychange', update);
    document.addEventListener('fullscreenchange', update);
})();

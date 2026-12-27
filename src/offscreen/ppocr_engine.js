// ppocr_engine.js — silnik PP-OCRv6 (ONNX) w dokumencie lektora: drugi silnik OCR do wyboru obok Tesseracta.
// Obsługuje OCR_TOOL_RECOGNIZE z engine:'ppocr' (rosyjski, ukraiński, koreański: Tesseract, ocr_engine.js). Obrazek przychodzi KOLOROWY
// (bez zamiany na czarno-biały). onnxruntime-web i modele ładują się dopiero przy pierwszym użyciu
// (folder ppocr/), po 2 min bez pracy są zwalniane.
(function () {
    'use strict';
    const IDLE_MS = 2 * 60 * 1000;
    let pp = null, loading = null, lastUse = 0, busy = 0;

    function loadScript(src) {
        return new Promise((res, rej) => {
            const s = document.createElement('script');
            s.src = src; s.onload = res; s.onerror = () => rej(new Error('nie można wczytać ' + src));
            document.head.appendChild(s);
        });
    }
    async function engine() {
        if (pp) return pp;
        if (!loading) {
            loading = (async () => {
                if (!window.ort) await loadScript(chrome.runtime.getURL('ppocr/ort/ort.wasm.min.js'));
                if (!window.PPOCR) await loadScript(chrome.runtime.getURL('src/offscreen/ppocr_core.js'));
                pp = window.PPOCR.create(chrome.runtime.getURL('ppocr/'));
                return pp;
            })().finally(() => { loading = null; });
        }
        return loading;
    }
    async function toCanvas(dataUrl) {
        const blob = await (await fetch(dataUrl)).blob();
        const bmp = await createImageBitmap(blob);
        const c = new OffscreenCanvas(bmp.width, bmp.height);
        c.getContext('2d').drawImage(bmp, 0, 0);
        bmp.close();
        return c;
    }

    // [AGENT-EXP] 2026-12-27: jeden odczyt dla każdego języka. PP-OCR zna pisma łacińskie, chiński i japoński; rosyjski, ukraiński i koreański
    // czyta Tesseract z linijek znalezionych przez PP-OCR. langs = '' (automatycznie): gdy PP-OCR widzi linijki, ale nie umie ich przeczytać,
    // sprawdzamy te dwa pisma i zapamiętujemy trafione (pismo), dopóki daje wyniki.
    const PISMA = [['rus+ukr', /[\u0400-\u04ff]/g], ['kor', /[\uac00-\ud7a3]/g]];
    let pismo = '', proba = 0, znane = 0;   // znane: kiedy dokładny model ostatnio potwierdził pismo, które umie też szybki
    const litery = (l) => (l.text.match(/\p{L}/gu) || []).length;
    function dobre(lines, wzor) {   // ile liter przeczytanych pewnie (wzor = tylko to pismo)
        return lines.reduce((s, l) => s + (l.conf >= (wzor ? 55 : 80) ? (wzor ? (l.text.match(wzor) || []).length : litery(l)) : 0), 0);
    }
    const tess = (e, c, boxes, jez) => window.__lektorTess(boxes.map((b) => e.litery(c, b)), jez);
    let pole = [];   // prostokąty ostatniego odczytu (gdzie w ramce stoi napis)
    async function czytaj(e, c, model, langs) {
        pole = [];
        const T = langs ? langs.split('+').filter((l) => /^(rus|ukr|kor)$/.test(l)).join('+') : pismo;
        let zPisma = null;
        if (T) {
            const boxes = pole = (await e.find(c)).slice(0, 4);
            zPisma = { lines: boxes.length ? await tess(e, c, boxes, T) : [], pismo: T };
            if (langs || !boxes.length || dobre(zPisma.lines, PISMA.find((p) => p[0] === T)[1]) >= 3) return zPisma;
        }
        if (langs) { const lines = await e.recognize(c, model); pole = lines.boxes; return { lines, pismo: '' }; }
        // automatycznie: szybki model pewnie „czyta” cyrylicę jako łacińskie śmieci, więc pismo co 30 s sprawdza dokładny
        const m = model === 'v6tiny' && Date.now() - znane < 30000 ? 'v6tiny' : 'v6small';
        const lines = await e.recognize(c, m); pole = lines.boxes;
        if (dobre(lines) >= 4) {
            pismo = '';
            if (m === 'v6small') znane = lines.some((l) => /[\u3040-\u30ff]/.test(l.text)) ? 0 : Date.now();   // japońskiego szybki nie zna
            return { lines, pismo: '' };
        }
        if (zPisma) return zPisma;
        const szerokie = lines.boxes.filter((b) => b.w > 2.5 * b.h).slice(0, 4);
        if (!szerokie.length || Date.now() - proba < 4000) return { lines, pismo: '' };
        proba = Date.now();
        let naj = null, ile = 3;
        for (const [jez, wzor] of PISMA) {
            const l = await tess(e, c, szerokie, jez), n = dobre(l, wzor);
            if (n > ile) { naj = l; ile = n; pismo = jez; }
        }
        return naj ? { lines: naj, pismo } : { lines, pismo: '' };
    }

    chrome.runtime.onMessage.addListener((msg, _sender, sendResponse) => {
        if (!msg || msg.target !== 'offscreen') return;
        if (msg.action === 'OCR_TOOL_RECOGNIZE' && msg.engine === 'ppocr') {
            busy++;
            (async () => {
                try {
                    lastUse = Date.now();
                    const e = await engine();
                    const c = await toCanvas(msg.image);
                    const r = await czytaj(e, c, msg.model === 'v6tiny' ? 'v6tiny' : 'v6small', String(msg.langs || ''));
                    lastUse = Date.now();
                    sendResponse({ ok: true, lines: r.lines.map((l) => ({ text: l.text, conf: l.conf })), pismo: r.pismo,
                        y0: Math.min(...pole.map((b) => b.y)) / c.height, y1: Math.max(...pole.map((b) => b.y + b.h)) / c.height });
                } catch (err) {
                    sendResponse({ ok: false, error: 'PP-OCR: ' + String((err && err.message) || err) });
                } finally { busy--; }
            })();
            return true;
        }
        if (msg.action === 'OCR_TOOL_FIND') {   // [AGENT-EXP] 🎯 auto-ramka: prostokąty z tekstem na całej klatce
            busy++;
            (async () => {
                try {
                    lastUse = Date.now();
                    const e = await engine();
                    const c = await toCanvas(msg.image);
                    const boxes = await e.find(c);
                    lastUse = Date.now();
                    sendResponse({ ok: true, boxes, w: c.width, h: c.height });
                } catch (err) {
                    sendResponse({ ok: false, error: 'PP-OCR: ' + String((err && err.message) || err) });
                } finally { busy--; }
            })();
            return true;
        }
        if (msg.action === 'OCR_TOOL_STOP') {   // Tesseract też dostaje STOP (ocr_engine.js) — tu tylko zwalniamy, bez odpowiedzi
            pismo = ''; proba = 0; znane = 0;
            if (pp && !busy) { const p = pp; pp = null; p.dispose(); }
        }
    });
    setInterval(() => { if (pp && !busy && Date.now() - lastUse > IDLE_MS) { const p = pp; pp = null; p.dispose(); } }, 30000);
})();

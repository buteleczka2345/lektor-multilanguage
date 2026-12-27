// [AGENT-EXP] 2026-12-27: pliki z napisami — jedno wczytywanie dla popupu („Napisy z pliku”) i Ustawień („Tłumacz napisów”).
export const fileTs = (s) => {
    s = String(s || '').trim().replace(',', '.');
    const p = s.split(':').map(Number);
    if (p.some((n) => isNaN(n))) return -1;
    if (p.length === 3) return Math.round((p[0] * 3600 + p[1] * 60 + p[2]) * 1000);
    if (p.length === 2) return Math.round((p[0] * 60 + p[1]) * 1000);
    return -1;
};
export const fileClean = (t) => String(t || '')
    .replace(/\{[^}]*\}/g, ' ')   // tagi ASS {\...}
    .replace(/<[^>]+>/g, ' ')     // tagi HTML
    .replace(/\\N|\\n/gi, ' ')    // łamania linii ASS
    .replace(/\s+/g, ' ').trim();
// Filtr SRT (jak w skrypcie 2.9): naprawia czasy zepsute przez tłumacza, odkleja numery
// napisów od tekstu („przyszłość. 104”) i składa czysty SRT — lektor nie czyta numerów.
const SRT_TS = '(\\d{1,2})\\s*:\\s*(\\d{2})\\s*:\\s*(\\d{2})\\s*[,.]\\s*(\\d{1,3})';
const SRT_ARROW_FIX = new RegExp(SRT_TS + '\\s*(?:-+\\s*>|[–—]+\\s*>?|→|>)\\s*' + SRT_TS, 'g');
const SRT_TIME_LINE = /^\d{2}:\d{2}:\d{2},\d{3} --> \d{2}:\d{2}:\d{2},\d{3}$/;
export function srtFilter(text) {
    const fmt = (h, m, s, f) => String(h).padStart(2, '0') + ':' + m + ':' + s + ',' + String(f).padEnd(3, '0');
    const t = String(text || '').replace(/\r/g, '')
        .replace(SRT_ARROW_FIX, (_, h1, m1, s1, f1, h2, m2, s2, f2) => '\n' + fmt(h1, m1, s1, f1) + ' --> ' + fmt(h2, m2, s2, f2) + '\n')
        .replace(/[ \t]+(\d+)[ \t]*\n(?=\d{2}:\d{2}:\d{2},\d{3} --> )/g, '\n$1\n');
    const cues = [];
    let cur = null, lastNum = null;
    for (const raw of t.split('\n')) {
        const l = raw.trim();
        if (SRT_TIME_LINE.test(l)) { if (cur) cues.push(cur); cur = { time: l, text: [], num: lastNum }; lastNum = null; continue; }
        if (!l) continue;
        if (/^\d+$/.test(l)) { lastNum = +l; continue; }
        if (cur) cur.text.push(l);
    }
    if (cur) cues.push(cur);
    const out = [];
    cues.forEach((c, k) => {
        // Usuwa tylko liczbę równą numerowi tej/następnej kwestii — „Mam 25 lat” zostaje
        const own = c.num != null ? c.num : (cues[k - 1] && cues[k - 1].num != null ? cues[k - 1].num + 1 : null);
        let txt = c.text.join('\n');
        if (own != null) {
            txt = txt.replace(/[ \t]+(\d{1,5})$/, (m, n) => (+n === own + 1 ? '' : m))
                .replace(/^(\d{1,5})[ \t]+/, (m, n) => (+n === own ? '' : m));
        }
        txt = txt.trim();
        if (txt) out.push((out.length + 1) + '\n' + c.time + '\n' + txt + '\n');
    });
    return out.join('\n');
}
export function parseSubsFile(raw) {
    // SRT (z godzinami w czasie, bez nagłówka WEBVTT) najpierw przez filtr; gdy nic nie zostanie — oryginał.
    if (/\d{1,2}\s*:\s*\d{2}\s*:\s*\d{2}\s*[,.]\s*\d{1,3}/.test(raw) && !/^﻿?\s*WEBVTT/.test(raw)) {
        const f = srtFilter(raw);
        if (f.trim()) raw = f;
    }
    const lines = String(raw || '').replace(/\r/g, '').split('\n');
    const cues = [];
    // 1) SRT / WebVTT / SBV / SUB (MicroDVD) / SMI / LRC / DFXP-TTML — linia „start --> end”
    const arrow = /(\d{1,2}:\d{2}(?::\d{2})?[.,]\d{1,3})\s*-->\s*(\d{1,2}:\d{2}(?::\d{2})?[.,]\d{1,3})/;
    for (let i = 0; i < lines.length; i++) {
        const m = lines[i].match(arrow);
        if (!m) continue;
        const startMs = fileTs(m[1]), endMs = fileTs(m[2]);
        if (startMs < 0 || endMs <= startMs) continue;
        // Kwestia kończy się na pustej linii ALBO na czasie następnej kwestii (pliki bez pustych
        // linii, np. po tłumaczeniu) — wtedy numer tuż przed czasem też nie należy do tekstu.
        const buf = [];
        for (let j = i + 1; j < lines.length && lines[j].trim() && !arrow.test(lines[j]); j++) buf.push(lines[j].trim());
        if (buf.length && /^\d+$/.test(buf[buf.length - 1]) && i + buf.length + 1 < lines.length && arrow.test(lines[i + buf.length + 1])) buf.pop();
        const t = fileClean(buf.join(' '));
        if (t) cues.push({ startMs, endMs, text: t });
    }
    // 2) ASS / SSA — linie „Dialogue:”
    if (!cues.length) {
        for (const line of lines) {
            if (!/^Dialogue:/i.test(line)) continue;
            const f = line.split(',');
            if (f.length < 10) continue;
            const startMs = fileTs(f[1]), endMs = fileTs(f[2]);
            if (startMs < 0 || endMs <= startMs) continue;
            const t = fileClean(f.slice(9).join(','));
            if (t) cues.push({ startMs, endMs, text: t });
        }
    }
    // 3) SUB MicroDVD „{start}{end}tekst” (klatki → ms przy 23.976 fps)
    if (!cues.length) {
        const fps = 23.976;
        for (const line of lines) {
            const m = line.match(/^\{(\d+)\}\{(\d+)\}(.*)$/);
            if (!m) continue;
            const startMs = Math.round((+m[1] / fps) * 1000), endMs = Math.round((+m[2] / fps) * 1000);
            if (!(endMs > startMs)) continue;
            const t = fileClean(m[3].replace(/\|/g, ' '));
            if (t) cues.push({ startMs, endMs, text: t });
        }
    }
    // 4) Zwykły TXT bez czasów — jedna kwestia na linię, 3 s każda po kolei
    if (!cues.length) {
        const txtLines = lines.map((l) => fileClean(l)).filter(Boolean);
        if (txtLines.length >= 2) {
            let t = 0;
            for (const l of txtLines) {
                cues.push({ startMs: t, endMs: t + 3000, text: l });
                t += 3000;
            }
        }
    }
    cues.sort((a, b) => a.startMs - b.startMs);
    return cues;
}
// SBV (YouTube): „0:00:01.000,0:00:03.000” → strzałka jak w SRT
export const sbvNaSrt = (raw) => String(raw || '').replace(/^(\d+:\d{2}:\d{2}\.\d{3}),(\d+:\d{2}:\d{2}\.\d{3})[ \t]*\r?$/gm, '$1 --> $2');
export async function tekstPliku(file) {
    const buf = await file.arrayBuffer(), b = new Uint8Array(buf, 0, Math.min(2, buf.byteLength));
    const utf16 = b[0] === 0xFF && b[1] === 0xFE ? 'utf-16le' : b[0] === 0xFE && b[1] === 0xFF ? 'utf-16be' : '';
    let raw = new TextDecoder(utf16 || 'utf-8').decode(buf);
    // Polskie napisy bywają w CP1250 — gdy UTF-8 daje krzaki, próbujemy tej strony kodowej.
    if (!utf16 && raw.includes('\uFFFD')) raw = new TextDecoder('windows-1250').decode(buf);
    return sbvNaSrt(raw);
}

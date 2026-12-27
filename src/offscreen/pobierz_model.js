// [AGENT-EXP] 2026-12-26: modele głosów pobierane z internetu RAZ do Cache Storage rozszerzenia (Phonon, NeuTTS).
// Ta sama pamięć co paczka phonon-tts — jej worker czyta stamtąd pod tym samym adresem. Lista = [[url, bajty], …].
import { CACHE_NAME, openCache } from '../../phonon_web/fetch.js';
import { IPADIC } from '../../kokoro_web/glosy.js';
export { CACHE_NAME };
const skad = (url) => (url.startsWith(IPADIC) ? chrome.runtime.getURL('kokoro_web/ipadic/' + url.slice(IPADIC.length)) : url);   // słownik japoński leży w paczce

export async function saWszystkie(lista) {
    const c = await openCache();
    if (!c) return false;
    for (const [url] of lista) if (!(await c.match(url))) return false;
    return true;
}
export async function usunWszystkie(lista) {
    const c = await openCache();
    if (c) for (const [url] of lista) await c.delete(url);
}
// konto: repo wymaga zalogowania — wysyłamy ciasteczka huggingface.co użytkownika (jak klik „download” na stronie modelu).
// Blokada: popup i dokument lektora nie ściągają tego samego naraz. Strumień idzie prosto do pamięci; ucięty plik nie zostaje zapisany.
export function pobierzWszystkie(lista, { konto = false, onProg } = {}) {
    return navigator.locks.request('ml-model:' + lista[lista.length - 1][0], async () => {
        const c = await openCache();
        if (!c) throw new Error('pamięć przeglądarki jest niedostępna');
        const razem = lista.reduce((s, x) => s + x[1], 0);
        let gotowe = 0;
        for (const [url, bajty] of lista) {
            if (!(await c.match(url))) {
                const r = await fetch(skad(url), konto ? { credentials: 'include' } : undefined);
                if (r.status === 401 || r.status === 403) throw new Error('brak dostępu — zaloguj się na huggingface.co i zaakceptuj warunki modelu (HTTP ' + r.status + ')');
                if (!r.ok) throw new Error('HTTP ' + r.status);
                let n = 0;
                const licz = new TransformStream({
                    transform(k, ctl) { n += k.length; if (onProg) onProg(gotowe + n, razem); ctl.enqueue(k); },
                    flush() { if (n !== bajty) throw new Error('niepełny plik: ' + n + ' z ' + bajty + ' bajtów'); }
                });
                await c.put(url, new Response(r.body.pipeThrough(licz), { headers: { 'content-length': String(bajty) } }));
            }
            gotowe += bajty;
        }
    });
}

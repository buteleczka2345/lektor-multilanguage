// [AGENT-EXP] 2026-12-26: japońskie czytania słów — kuromoji.js 0.1.2 (Apache-2.0) ze słownikiem IPADIC pobranym do pamięci rozszerzenia. Kokoro, Kitten, MeloTTS, Matcha.
import { SLOWNIK_JA } from './glosy.js';
let gotowe = null;
// zPamieci(url) → bajty pliku; wynik: (tekst) → słowa z kuromoji
export function wczytajJaponski(zPamieci) {
    return gotowe || (gotowe = (async () => {
        const pliki = new Map(await Promise.all(SLOWNIK_JA.map(async ([u]) => [u.split('/').pop(), (await zPamieci(u)).buffer])));
        const XHR = self.XMLHttpRequest;
        // biblioteka umie czytać słownik tylko przez XMLHttpRequest — podstawiamy pliki z pamięci
        self.XMLHttpRequest = class { open(m, url) { this.p = url.split('/').pop(); } send() { this.status = 200; this.response = pliki.get(this.p); queueMicrotask(() => this.onload()); } };
        try {
            await import('./kuromoji.js');
            const t = await new Promise((ok, zle) => self.kuromoji.builder({ dicPath: 'dict/' }).build((e, x) => (e ? zle(e) : ok(x))));
            return (s) => t.tokenize(s);
        } finally { self.XMLHttpRequest = XHR; }
    })().catch((e) => { gotowe = null; throw e; }));
}

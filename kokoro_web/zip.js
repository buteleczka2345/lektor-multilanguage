// [AGENT-EXP] 2026-12-26: wyjęte z worker.js — używa tego też popup (głos Kokoro .pt)
// Plik z archiwum ZIP (.npz Kittena bez kompresji, paczka Africa TTS z kompresją).
export async function zZip(b, nazwa) {   // nazwa kończąca się tak samo wystarczy (.pt ma w środku folder)
    const v = new DataView(b.buffer, b.byteOffset, b.length), tekst = new TextDecoder();
    let k = b.length - 22;
    while (k >= 0 && v.getUint32(k, true) !== 0x06054b50) k--;
    for (let n = v.getUint16(k + 10, true), o = v.getUint32(k + 16, true); n > 0; n--) {
        const dl = v.getUint16(o + 28, true), rozmiar = v.getUint32(o + 20, true), lok = v.getUint32(o + 42, true);
        if (tekst.decode(b.subarray(o + 46, o + 46 + dl)) .endsWith(nazwa)) {
            const od = lok + 30 + v.getUint16(lok + 26, true) + v.getUint16(lok + 28, true), d = b.subarray(od, od + rozmiar);
            return v.getUint16(o + 10, true) ? new Uint8Array(await new Response(new Blob([d]).stream().pipeThrough(new DecompressionStream('deflate-raw'))).arrayBuffer()) : d.slice();
        }
        o += 46 + dl + v.getUint16(o + 30, true) + v.getUint16(o + 32, true);
    }
    throw new Error('brak ' + nazwa + ' w pliku');
}

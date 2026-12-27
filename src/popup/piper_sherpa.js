// [AGENT-EXP] 2026-12-26: głosy Pipera spoza lustra sherpa-onnx (rhasspy/piper-voices: .onnx + .onnx.json). Sherpa potrzebuje tokens.txt i opisu
// w samym modelu — robimy je z JSON-a. Opis to pole metadata_props (nr 14) protobufa; powtarzalne pola wolno dopisać na końcu pliku.
export function piperDlaSherpy(onnx, j) {
    const enc = new TextEncoder(), dl = (n) => { const b = []; for (; n > 127; n >>>= 7) b.push((n & 127) | 128); b.push(n); return b; }, pole = (nr, b) => [nr * 8 + 2, ...dl(b.length), ...b];
    const opis = { model_type: 'vits', comment: 'piper', language: j.language.name_english, voice: j.espeak.voice, has_espeak: 1, n_speakers: j.num_speakers, sample_rate: j.audio.sample_rate };
    const dopisek = Object.entries(opis).flatMap(([k, v]) => pole(14, [...pole(1, enc.encode(k)), ...pole(2, enc.encode(String(v)))])), out = new Uint8Array(onnx.length + dopisek.length);
    out.set(onnx); out.set(dopisek, onnx.length);
    // „aɪ” jako jeden symbol (nowszy Piper) sherpa odrzuca z całym modelem; bez niego czyta a + ɪ
    return { onnx: out, tokens: enc.encode(Object.entries(j.phoneme_id_map).filter(([z]) => [...z].length === 1).map(([z, id]) => z + ' ' + id[0] + '\n').join('')) };
}

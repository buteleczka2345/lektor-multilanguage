// [AGENT-EXP] 2026-12-26: modele NeuTTS Mini 1 PL — te same pliki co wcześniej w paczce (SHA-256 zgodne), z Hugging Face, przypięte do commita.
const REPO = 'https://huggingface.co/shefowl/neutts-mini-1-polish/resolve/bb96fb381064200c601194f07425a860c45abd9f/';
export const MODEL = REPO + 'neutts-mini-1-polish-q8_0.gguf', DEKODER = REPO + 'neutts-decoder-q8_0.gguf';
export const NEUTTS_PLIKI = [[DEKODER, 24452704], [MODEL, 54083872]];

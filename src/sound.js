// Voice (text-to-speech) and little sound effects.
import { Capacitor } from '@capacitor/core';
import { TextToSpeech } from '@capacitor-community/text-to-speech';

const native = Capacitor.isNativePlatform();
let voices = [];
function loadVoices() {
  if ('speechSynthesis' in window) voices = window.speechSynthesis.getVoices();
}
if (!native && 'speechSynthesis' in window) {
  loadVoices();
  window.speechSynthesis.onvoiceschanged = loadVoices;
}

function pickVoice(lang) {
  const base = lang.slice(0, 2);
  const list = voices.filter((v) => v.lang && v.lang.replace('_', '-').toLowerCase().startsWith(base));
  return (
    list.find((v) => v.lang.replace('_', '-') === lang && /google|samsung|yuna|sora|samantha/i.test(v.name)) ||
    list.find((v) => v.lang.replace('_', '-') === lang) ||
    list[0] ||
    null
  );
}

export function speak(text, lang = 'ko-KR', rate = 0.9) {
  if (!text) return;
  if (native) {
    TextToSpeech.stop()
      .catch(() => {})
      .finally(() => TextToSpeech.speak({ text, lang, rate, pitch: 1.1, volume: 1.0, category: 'ambient' }).catch(() => {}));
    return;
  }
  if (!('speechSynthesis' in window)) return;
  const s = window.speechSynthesis;
  s.cancel();
  const u = new SpeechSynthesisUtterance(text);
  u.lang = lang;
  u.rate = rate;
  u.pitch = 1.1;
  const v = pickVoice(lang);
  if (v) u.voice = v;
  s.speak(u);
}

export const sayKo = (t) => speak(t, 'ko-KR');
export const sayEn = (t) => speak(t, 'en-US', 0.8);

// ---- tiny synthesized sound effects (no audio files needed) ----
let ctx;
function ac() {
  if (!ctx) {
    const C = window.AudioContext || window.webkitAudioContext;
    if (!C) return null;
    ctx = new C();
  }
  if (ctx.state === 'suspended') ctx.resume();
  return ctx;
}

function tone(freq, start, dur, type = 'sine', vol = 0.18, slideTo) {
  const a = ac();
  if (!a) return;
  const t0 = a.currentTime + start;
  const o = a.createOscillator();
  const g = a.createGain();
  o.type = type;
  o.frequency.setValueAtTime(freq, t0);
  if (slideTo) o.frequency.exponentialRampToValueAtTime(slideTo, t0 + dur);
  g.gain.setValueAtTime(0.0001, t0);
  g.gain.exponentialRampToValueAtTime(vol, t0 + 0.02);
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  o.connect(g).connect(a.destination);
  o.start(t0);
  o.stop(t0 + dur + 0.05);
}

export const sfx = {
  pop: () => tone(520, 0, 0.12, 'sine', 0.2, 900),
  tap: () => tone(700, 0, 0.07, 'triangle', 0.12),
  fill: () => tone(380, 0, 0.18, 'sine', 0.16, 620),
  wrong: () => { tone(300, 0, 0.16, 'square', 0.06); tone(220, 0.15, 0.22, 'square', 0.06); },
  good: () => [660, 880].forEach((f, i) => tone(f, i * 0.1, 0.2, 'triangle', 0.16)),
  win: () => [523, 659, 784, 1047, 1319].forEach((f, i) => tone(f, i * 0.11, 0.35, 'triangle', 0.16)),
};

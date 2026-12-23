// 原创离线音效合成；分段让出事件循环，不依赖 Node Worker。@author zz
const { setImmediate } = require('node:timers');
const { performance } = require('node:perf_hooks');
const smooth = value => { const x = Math.max(0, Math.min(1, value)); return x * x * (3 - 2 * x); };
function softKey(t, midi, decay, length) {
  if (t < 0 || t >= length) return 0;
  const phase = 2 * Math.PI * 440 * 2 ** ((midi - 69) / 12) * t;
  return smooth(t / 0.035) * Math.exp(-decay * t) * smooth((length - t) / Math.min(length, 0.3))
    * (Math.sin(phase) + 0.12 * Math.sin(2 * phase) * Math.exp(-2 * t) + 0.025 * Math.sin(3 * phase) * Math.exp(-3 * t));
}
function guidance(t, seconds, rising, style) {
  if (style === 'minimal') {
    const notes = rising ? [60, 64] : [64, 60];
    const length = Math.min(seconds, 1.6);
    return (softKey(t, notes[0], 4, 4) + 0.85 * softKey(t - 0.22, notes[1], 4, 4)) * 0.16 * smooth((length - t) / Math.min(length, 0.4));
  }
  const notes = rising ? [60, 62, 64, 67] : [67, 64, 62, 60];
  const scale = seconds / 5;
  return notes.reduce((value, note, i) => {
    const local = t - i * 1.12 * scale;
    return value + 0.16 * softKey(local, note, 1.5 / scale, 4 * scale) + 0.018 * softKey(local - 0.11 * scale, note, 2 / scale, 4 * scale);
  }, 0) * smooth((seconds - t) / (0.6 * scale));
}
function piano(t, frequency) {
  if (t < 0 || t >= 2.4) return 0;
  const phase = 2 * Math.PI * frequency * t;
  return Math.min(1, t / 0.018) * Math.min(1, (2.4 - t) / 0.3)
    * (Math.sin(phase) * Math.exp(-2.4 * t) + 0.28 * Math.sin(phase * 2.001) * Math.exp(-3.6 * t) + 0.09 * Math.sin(phase * 3.003) * Math.exp(-5 * t));
}

async function render(kind, seconds, style, cancelled = () => false) {
  if (cancelled()) return null;
  const duration = kind === 'music' ? 16 : kind === 'contract' || kind === 'relax' ? (style === 'minimal' ? Math.min(seconds, 1.6) : seconds) : 0.65;
  const samples = new Float32Array(Math.max(1, Math.ceil(duration * 22050)));
  const melody = [60, 64, 67, 72, 57, 60, 64, 69, 53, 57, 60, 65, 55, 59, 62, 67];
  let sliceStarted = performance.now();
  for (let i = 0; i < samples.length; i++) {
    if (i % 256 === 0) {
      if (cancelled()) return null;
      if (performance.now() - sliceStarted >= 6) {
        await new Promise(resolve => setImmediate(resolve));
        if (cancelled()) return null;
        sliceStarted = performance.now();
      }
    }
    const t = i / 22050;
    let sample = 0;
    if (kind === 'contract' || kind === 'relax') sample = guidance(t, seconds, kind === 'contract', style);
    else if (kind === 'music') {
      const step = Math.floor(t);
      for (let back = 0; back <= 2; back++) {
        const n = step - back;
        if (n >= 0) sample += piano(t - n, 440 * 2 ** ((melody[n % melody.length] - 69) / 12)) * 0.45 * (16000 / 32767);
      }
      sample *= Math.min(1, t / 0.12) * Math.max(0, Math.min(1, (duration - t) / 0.25));
    } else sample = 0.45 * piano(t, kind === 'completed' ? 880 : 550) * Math.min(1, t / 0.12)
      * Math.max(0, Math.min(1, (duration - t) / 0.25)) * (16000 / 32767);
    samples[i] = Math.max(-1, Math.min(1, sample));
  }

  return samples;
}
module.exports = { render };

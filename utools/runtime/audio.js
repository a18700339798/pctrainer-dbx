// 内置 AI 合成语音直接读取既有 PCM；Web Audio 播放、混音和离线合成音效。@author zz
const fs = require('node:fs');
const path = require('node:path');
const { render } = require('./synthesis');
const voices = [
  { id: 'builtin:xiaoxiao', name: '晓晓 · 女声 · 普通话 · 原版', language: 'zh-CN', isChinese: true },
  { id: 'builtin:xiaoyi', name: '晓伊 · 女声 · 普通话 · 舒缓', language: 'zh-CN', isChinese: true },
  { id: 'builtin:hsiaochen', name: '晓臻 · 女声 · 台湾口音 · 舒缓', language: 'zh-TW', isChinese: true },
];
const clips = ['ready', 'contract', 'relax', 'rest', 'rest-end', 'set-end', 'completed'];
/** 音频源随阶段停止，主界面与悬浮窗不重复播放。@author zz */
class AudioPlayer {
  constructor(directory, notify, AudioContextClass = null, renderSamples = null) {
    this.directory = directory; this.notify = notify; this.Context = AudioContextClass;
    this.context = null; this.sources = new Set(); this.cache = new Map(); this.effects = new Map(); this.effectBytes = 0; this.generation = 0;
    this.customRender = renderSamples;
    this.problem = null;
    this.availableVoices = voices.filter(voice => {
      const name = voice.id.slice('builtin:'.length);
      return clips.every(clip => fs.existsSync(path.join(directory, `${name}-${clip}.pcm`)));
    });
    if (this.availableVoices.length !== voices.length) this.problem = '内置语音资源不完整，请重新安装插件；可暂用提示音';
    if (!this.Context) this.problem = '当前运行环境不支持音频播放，请升级 uTools';
  }
  status() {
    return { ready: true, available: !!this.Context, voices: this.availableVoices, defaultVoiceId: this.availableVoices[0]?.id || null, message: this.problem };
  }
  report(error) { this.problem = `声音播放失败：${error.message}`; this.notify('audio-status', this.status()); }
  async ready() {
    if (!this.Context) throw new Error('当前运行环境不支持音频播放');
    if (!this.context) this.context = new this.Context({ sampleRate: 22050 });
    if (this.context.state === 'suspended') await this.context.resume();
    if (this.context.state !== 'running') throw new Error('音频未就绪，请点击开始或试听后重试');
    if (this.problem?.startsWith('声音播放失败：')) { this.problem = null; this.notify('audio-status', this.status()); }
    return this.context;
  }
  stop() {
    this.generation++;
    for (const source of this.sources) { try { source.stop(); } catch {} source.disconnect(); }
    this.sources.clear();
  }
  render(kind, seconds, style) {
    if (this.customRender) return this.customRender(kind, seconds, style);
    const generation = this.generation;
    return render(kind, seconds, style, () => generation !== this.generation);
  }
  voiceBuffer(id, clip) {
    const voice = this.availableVoices.find(v => v.id === (id || 'builtin:xiaoxiao'));
    if (!voice || !clips.includes(clip)) return null;
    const key = `${voice.id}/${clip}`;
    if (!this.cache.has(key)) {
      const bytes = fs.readFileSync(path.join(this.directory, `${voice.id.slice(8)}-${clip}.pcm`));
      if (!bytes.length || bytes.length % 2) throw new Error('内置语音资源格式错误');
      const buffer = this.context.createBuffer(1, bytes.length / 2, 22050);
      const output = buffer.getChannelData(0);
      for (let i = 0; i < output.length; i++) output[i] = bytes.readInt16LE(i * 2) / 32768;
      this.cache.set(key, buffer);
    }
    return this.cache.get(key);
  }
  async effectBuffer(kind, seconds, style) {
    const duration = kind === 'music' ? 16 : kind === 'contract' || kind === 'relax' ? (style === 'minimal' ? Math.min(seconds, 1.6) : seconds) : 0.65;
    const key = `${kind}:${duration}:${style}`;
    if (this.effects.has(key)) return this.effects.get(key);
    const samples = await this.render(kind, seconds, style);
    if (!samples) return null;
    if (this.effects.has(key)) return this.effects.get(key);
    const buffer = this.context.createBuffer(1, samples.length, 22050);
    buffer.getChannelData(0).set(samples);
    // 参数可编辑，限制生成音效缓存占用。
    while (this.effects.size && (this.effects.size >= 12 || this.effectBytes + buffer.length * 4 > 16 * 1024 * 1024)) {
      const oldest = this.effects.keys().next().value;
      this.effectBytes -= this.effects.get(oldest).length * 4; this.effects.delete(oldest);
    }
    this.effects.set(key, buffer);
    this.effectBytes += buffer.length * 4;
    return buffer;
  }
  playBuffer(buffer, volume, delay = 0, duration = null, loop = false, duckFor = 0, offset = 0) {
    if (!buffer || volume <= 0 || (!loop && offset >= buffer.duration)) return;
    const source = this.context.createBufferSource();
    const gain = this.context.createGain();
    source.buffer = buffer; source.loop = loop;
    const when = this.context.currentTime + delay;
    gain.gain.setValueAtTime(volume * (duckFor > 0 ? 0.45 : 1), when);
    if (duckFor > 0) gain.gain.setTargetAtTime(volume, when + duckFor, 0.08);
    source.connect(gain); gain.connect(this.context.destination);
    this.sources.add(source);
    source.onended = () => { this.sources.delete(source); source.disconnect(); gain.disconnect(); };
    if (duration === null) source.start(when, offset); else source.start(when, offset, Math.max(0.01, duration));
  }
  async prepare(config, settings) {
    if (settings.mode === 'mute' || !settings.volume) return;
    const generation = this.generation;
    await this.ready();
    if (generation !== this.generation) return;
    const work = [];
    if (['sound', 'both'].includes(settings.mode)) {
      work.push(this.effectBuffer('contract', config.contractionSeconds, settings.cueStyle), this.effectBuffer('relax', config.relaxationSeconds, settings.cueStyle));
    }
    if (settings.restMusic) work.push(this.effectBuffer('music', 16, settings.cueStyle));
    await Promise.all(work);
  }
  async phase({ snapshot, clip, settings: a, silentVoice = false }) {
    this.stop();
    const generation = this.generation;
    if (a.mode === 'mute' || !a.volume) return;
    await this.ready();
    if (generation !== this.generation) return;
    const volume = a.volume / 100;
    const seconds = Math.max(0.01, snapshot.remainingMs / 1000);
    const phaseSeconds = snapshot.phaseDurationMs ? snapshot.phaseDurationMs / 1000 : seconds;
    const started = this.context.currentTime;
    const voice = !silentVoice && a.voiceEnabled && ['voice', 'both'].includes(a.mode) && clip ? this.voiceBuffer(a.voiceId, clip) : null;
    const voiceDuration = voice ? Math.min(voice.duration, snapshot.phase === 'completed' ? voice.duration : seconds) : 0;
    if (voice) this.playBuffer(voice, volume, 0, voiceDuration);
    const fallback = !voice && !silentVoice && !!clip && a.voiceEnabled && ['voice', 'both'].includes(a.mode);
    if (['sound', 'both'].includes(a.mode) || fallback) {
      if (snapshot.phase !== 'rest') {
        const effect = await this.effectBuffer(snapshot.phase, phaseSeconds, a.cueStyle);
        if (generation !== this.generation) return;
        const wait = this.context.currentTime - started;
        if (snapshot.phase === 'completed') this.playBuffer(effect, volume, 0, null, false, Math.max(0, voiceDuration - wait));
        else if (seconds > wait) this.playBuffer(effect, volume, 0, seconds - wait, false, Math.max(0, voiceDuration - wait), phaseSeconds - seconds + wait);
      }
    }
    if (snapshot.phase === 'rest' && a.restMusic) {
      const music = await this.effectBuffer('music', 16, a.cueStyle);
      if (generation !== this.generation) return;
      const wait = this.context.currentTime - started;
      if (seconds > wait) this.playBuffer(music, volume * a.musicVolume / 100, 0, seconds - wait, true, Math.max(0, voiceDuration - wait));
    }
  }
  async preview(a, kind = 'cue') {
    this.stop(); const generation = this.generation;
    if (a.mode === 'mute' || !a.volume) return;
    await this.ready(); if (generation !== this.generation) return;
    const volume = a.volume / 100;
    if (kind === 'music') {
      const buffer = await this.effectBuffer('music', 16, a.cueStyle);
      if (generation === this.generation) this.playBuffer(buffer, volume * a.musicVolume / 100, 0, 12);
      return;
    }
    if (kind === 'effect') {
      const [contract, relax] = await Promise.all([this.effectBuffer('contract', 5, a.cueStyle), this.effectBuffer('relax', 5, a.cueStyle)]);
      if (generation !== this.generation) return;
      this.playBuffer(contract, volume, 0, 5); this.playBuffer(relax, volume, 6, 5); return;
    }
    const plan = [];
    let delay = 0;
    for (const clip of ['ready', 'contract', 'relax']) {
      const voice = a.voiceEnabled && ['voice', 'both'].includes(a.mode) ? this.voiceBuffer(a.voiceId, clip) : null;
      const duration = voice?.duration || 1;
      const effect = ['sound', 'both'].includes(a.mode) || (!voice && a.voiceEnabled && a.mode === 'voice') ? await this.effectBuffer(clip, duration, a.cueStyle) : null;
      if (generation !== this.generation) return;
      plan.push({ voice, effect, delay, duration });
      delay += duration + 0.7;
    }
    for (const item of plan) {
      this.playBuffer(item.voice, volume, item.delay);
      this.playBuffer(item.effect, volume, item.delay, item.duration, false, item.voice ? item.duration : 0);
    }
  }
  close() { this.stop(); if (this.context) this.context.close().catch(() => {}); }
}
module.exports = { AudioPlayer };

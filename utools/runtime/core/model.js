// 训练参数与设置校验，所有时间单位均为毫秒。@author zz
const clone = (value) => JSON.parse(JSON.stringify(value));
const defaults = require('./defaults.json');
const limits = require('./limits.json');
function range(value, min, max) { return Number.isInteger(value) && value >= min && value <= max; }
function validateConfig(c) {
  if (!c || Object.entries(limits.training).some(([name, bounds]) => !range(c[name], ...bounds)) || totalMs(c) > limits.maxMinutes * 60000) {
    throw new Error('训练参数超出允许范围，单次训练不得超过 ' + limits.maxMinutes + ' 分钟');
  }
}
function totalMs(c) {
  return (Number(c.preparationSeconds) + (Number(c.contractionSeconds) + Number(c.relaxationSeconds)) * c.cycles * c.sets + c.restSeconds * (c.sets - 1)) * 1000;
}
function validateAudio(a) {
  if (!a || !['voice', 'both', 'sound', 'mute'].includes(a.mode) || !range(a.volume, 0, 100)
    || !range(a.musicVolume, 0, 100) || !range(a.rate, -10, 10)
    || typeof a.voiceEnabled !== 'boolean' || typeof a.restMusic !== 'boolean'
    || !['soft_steps', 'minimal'].includes(a.cueStyle)
    || !(a.voiceId === null || (typeof a.voiceId === 'string' && a.voiceId.length <= 2048))) {
    throw new Error('声音设置无效');
  }
}
function normalizeSettings(value, systemVoices = false) {
  const s = { ...clone(defaults), ...value, training: { ...defaults.training, ...value?.training }, audio: { ...defaults.audio, ...value?.audio } };
  // 保留既有内置音色标识；旧版系统声音标识回退到内置晓晓。
  if (!systemVoices && typeof s.audio.voiceId === 'string' && !['builtin:xiaoxiao', 'builtin:xiaoyi', 'builtin:hsiaochen'].includes(s.audio.voiceId)) s.audio.voiceId = null;
  if (['voice','both'].includes(s.audio.mode)) s.audio.mode = 'sound';
  validateConfig(s.training); validateAudio(s.audio);
  delete s.font; // 忽略旧版本保存的字体偏好。
  if (!Array.isArray(s.reminders) || s.reminders.length > limits.maxReminders) throw new Error('设置无效');
  const times = new Set();
  for (const r of s.reminders) {
    if (!r || !/^([01]\d|2[0-3]):[0-5]\d$/.test(r.time) || typeof r.enabled !== 'boolean' || times.has(r.time)) throw new Error('提醒时间无效或重复');
    times.add(r.time);
  }
  return clone(s);
}
function steps(c) {
  const result = [{ phase: 'ready', durationMs: c.preparationSeconds * 1000, cycle: 1, set: 1 }];
  for (let set = 1; set <= c.sets; set++) {
    for (let cycle = 1; cycle <= c.cycles; cycle++) {
      result.push({ phase: 'contract', durationMs: c.contractionSeconds * 1000, cycle, set }, { phase: 'relax', durationMs: c.relaxationSeconds * 1000, cycle, set });
    }
    if (set < c.sets && c.restSeconds) result.push({ phase: 'rest', durationMs: c.restSeconds * 1000, cycle: c.cycles, set });
  }
  return result;
}
function reminderDue(reminders, time) {
  return reminders.some(r => r.enabled && r.time === time);
}

// undefined 表示阶段未变，null 表示只恢复背景音。
function phaseCue(previous, current) {
  const same = previous && previous.sessionId === current.sessionId;
  const unchanged = same && previous.phase === current.phase && previous.set === current.set && previous.cycle === current.cycle;
  if (unchanged && previous.status === current.status) return undefined;
  if (!['running', 'completed'].includes(current.status)) return 'stop';
  if (current.phase === 'rest' && unchanged && previous.status === 'paused') return null;
  if (current.phase === 'contract' && same && previous.status === 'running') {
    if (previous.phase === 'rest') return 'rest-end';
    if (previous.set < current.set) return 'set-end';
  }
  return current.phase;
}
module.exports = { phaseCue, reminderDue, clone, defaults, validateConfig, validateAudio, normalizeSettings, totalMs, steps };

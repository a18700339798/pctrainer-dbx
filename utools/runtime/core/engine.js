// 训练状态机：单调时钟推进，界面只读取快照。@author zz
const { clone, validateConfig, totalMs, steps } = require('./model');
/** 三端共用训练状态机，宿主注入单调时钟和会话标识。@author zz */
class Engine {
  constructor(checkpoint, clock, sessionId) {
    this.clock = clock;
    this.sessionId = sessionId;
    this.current = null;
    this.steps = [];
    this.anchor = this.clock();
    this.wall = Date.now();
    if (checkpoint) {
      const c = clone(checkpoint);
      validateConfig(c.config);
      const list = steps(c.config);
      if (!['running', 'paused'].includes(c.status) || !Number.isInteger(c.stepIndex) || !list[c.stepIndex]
        || !Number.isInteger(c.remainingMs) || c.remainingMs < 0 || c.remainingMs > list[c.stepIndex].durationMs
        || typeof c.sessionId !== 'string' || !c.sessionId || !Number.isFinite(Date.parse(c.startedAt))) throw new Error('本地训练检查点无效');
      const preceding = list.slice(0, c.stepIndex);
      const elapsed = preceding.reduce((sum, s) => sum + s.durationMs, 0) + list[c.stepIndex].durationMs - c.remainingMs;
      if (c.elapsedMs !== elapsed || c.completedCycles !== preceding.filter(s => s.phase === 'relax').length) throw new Error('本地训练检查点不一致');
      c.pauseReason = c.status === 'running' ? '上次训练中断，确认后可继续训练' : (c.pauseReason || '已恢复上次暂停的训练');
      c.status = 'paused';
      this.current = c;
      this.steps = list;
    }
  }
  active() { return ['running', 'paused'].includes(this.current?.status); }
  resetClock() { this.anchor = this.clock(); this.wall = Date.now(); }
  start(config, startedAt) {
    if (this.active()) throw new Error('请先结束当前训练');
    validateConfig(config);
    this.steps = steps(config);
    // 带设备本地偏移的时间字符串保持旧记录日期语义。
    const now = new Date();
    const offset = -now.getTimezoneOffset();
    const pad = n => String(Math.abs(n)).padStart(2, '0');
    const local = new Date(now.getTime() + offset * 60000).toISOString().slice(0, -1);
    this.current = { sessionId: this.sessionId(), startedAt: startedAt || `${local}${offset < 0 ? '-' : '+'}${pad(Math.trunc(offset / 60))}:${pad(offset % 60)}`,
      config: clone(config), stepIndex: 0, remainingMs: this.steps[0].durationMs, elapsedMs: 0, completedCycles: 0, status: 'running', pauseReason: null };
    this.resetClock();
  }
  tick() {
    const now = this.clock();
    const wall = Date.now();
    let delta = Math.max(0, Math.floor(now - this.anchor));
    const interrupted = delta > 3000 || Math.abs(wall - this.wall) > 3000;
    this.wall = wall;
    this.anchor += delta;
    const c = this.current;
    if (c?.status !== 'running') return;
    if (interrupted) { this.freeze('检测到系统睡眠或长时间停顿，请确认后继续'); return; }
    while (delta >= c.remainingMs) {
      delta -= c.remainingMs;
      c.elapsedMs += c.remainingMs;
      if (this.steps[c.stepIndex].phase === 'relax') c.completedCycles++;
      c.stepIndex++;
      if (c.stepIndex === this.steps.length) {
        c.remainingMs = 0; c.status = 'completed'; c.pauseReason = null; return;
      }
      c.remainingMs = this.steps[c.stepIndex].durationMs;
    }
    c.remainingMs -= delta; c.elapsedMs += delta;
  }
  freeze(reason = null) {
    if (this.current?.status === 'running') { this.current.status = 'paused'; this.current.pauseReason = reason; }
    this.resetClock();
  }
  pause(reason = null) {
    this.tick();
    if (this.current?.status === 'completed') return;
    if (this.current?.status !== 'running') throw new Error('当前没有正在运行的训练');
    this.freeze(reason);
  }
  resume() {
    if (this.current?.status !== 'paused') throw new Error('当前没有暂停的训练');
    this.current.status = 'running'; this.current.pauseReason = null; this.resetClock();
  }
  stop() {
    this.tick();
    if (this.current?.status === 'completed') return;
    if (!this.active()) throw new Error('当前没有进行中的训练');
    this.current.status = 'stopped'; this.current.pauseReason = null;
  }
  snapshot(defaults) {
    const c = this.current;
    const config = c?.config || defaults;
    const step = c && this.steps[c.stepIndex];
    return { sessionId: c?.sessionId || null, startedAt: c?.startedAt || null, status: c?.status || 'idle',
      phase: step?.phase || (c?.status === 'completed' ? 'completed' : 'ready'), remainingMs: c?.remainingMs ?? config.preparationSeconds * 1000,
      phaseDurationMs: step?.durationMs ?? config.preparationSeconds * 1000, elapsedMs: c?.elapsedMs || 0, totalMs: totalMs(config),
      completedCycles: c?.completedCycles || 0, totalCycles: config.cycles * config.sets, cycle: step?.cycle || 1, set: step?.set || 1,
      pauseReason: c?.pauseReason || null, config: clone(config) };
  }
}
module.exports = { Engine };

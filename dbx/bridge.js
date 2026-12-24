import { Engine } from '../utools/runtime/engine.js'
import { normalizeSettings, clone, validateAudio, phaseCue, reminderDue, steps } from '../utools/runtime/model.js'
import { AudioPlayer } from '../utools/runtime/audio.js'
import manifest from './manifest.json'

// 复用现有组件的紧凑插件布局。
export const inUtools = true
export const nativeAvailable = true
export let canFloat = false
const host = window.dbxPlugin
const contributionId = manifest.contributions[0].id
const key = 'trainer.v1'
const handlers = new Map()
let floating, engine, data, audio, snapshot
let previous = null, lastWrite = 0, lastMinute = '', pending = Promise.resolve()

export function listen(name, callback) {
  handlers.set(name, callback)
  return () => handlers.delete(name)
}
function emit(name, value) { handlers.get(name)?.(value) }
function report(error) { emit('service-error', String(error)) }

function reminder() {
  document.querySelector('.dbx-reminder')?.remove()
  const note = document.createElement('button')
  note.className = 'dbx-reminder'
  note.setAttribute('role', 'alert')
  note.textContent = '训练时间到了，给自己留一点专注的时间。　×'
  note.onclick = () => note.remove()
  document.body.append(note)
  setTimeout(() => note.remove(), 30000)
}

function publish(silentVoice = false) {
  snapshot = engine.snapshot(data.settings.training)
  emit('training-snapshot', snapshot)
  const clip = phaseCue(previous, snapshot)
  previous = snapshot
  if (clip === undefined && !silentVoice) return
  if (!['running', 'completed'].includes(snapshot.status)) return audio.stop()
  audio.phase({ snapshot, clip, settings: data.settings.audio, silentVoice }).catch(e => audio.report(e))
}

function empty() {
  return { settings: normalizeSettings({}), records: [], checkpoint: null }
}

// 记录与恢复点在同一个键中提交。所有写操作通过同一个队列执行。
async function save(next = data) {
  const c = engine.current
  const records = next.records.slice()
  if (c) {
    const record = { sessionId: c.sessionId, trainingDate: c.startedAt.slice(0, 10),
      startedAt: c.startedAt, durationMs: c.elapsedMs, completedCycles: c.completedCycles,
      totalCycles: c.config.cycles * c.config.sets, status: c.status }
    if (records[0]?.sessionId === c.sessionId) records[0] = record
    else records.unshift(record)
  }
  const value = { revision: crypto.getRandomValues(new Uint32Array(4)).join('-'), settings: next.settings, records: records.slice(0, 100),
    checkpoint: engine.active() ? clone(c) : null, snapshot: engine.snapshot(next.settings.training),
    savedAt: Date.now() }
  try {
    // Storage 无原子比较写入。发现其他标签页已提交时拒绝覆盖。
    const stored = await host.storage.get(key)
    if (stored?.revision !== data.revision) throw Error('其他工作台已更新记录，请重新打开此页')
    await host.storage.set(key, value)
  } catch (error) {
    engine.freeze('保存失败，请检查 DBX 存储后继续')
    publish()
    throw new Error('训练数据未保存，' + error.message)
  }
  data = value
  lastWrite = value.savedAt
  emit('records-changed')
}

function enqueue(action) {
  const result = pending.then(action)
  pending = result.catch(() => {})
  return result
}

async function tick() {
  if (engine.current?.status === 'running') {
    engine.tick()
    publish()
    if (!engine.active() || engine.current.status === 'paused' || Date.now() - lastWrite >= 1000) await save()
  }
  const now = new Date()
  const minute = now.toTimeString().slice(0, 5)
  if (minute === lastMinute) return
  lastMinute = minute
  if (!engine.active() && reminderDue(data.settings.reminders, minute)) reminder()
}

// 存储只用于校时。根据最近的检查点推算表盘，跨阶段也不等下一次写入。
let frame, displaySteps, displayConfig
async function refreshFloating() {
  const state = await host.storage.get(key)
  const base = state?.snapshot || new Engine().snapshot(normalizeSettings({}).training)
  cancelAnimationFrame(frame)
  if (base.status !== 'running' || !state.checkpoint) {
    snapshot = base
    emit('training-snapshot', snapshot)
    return
  }
  const config = JSON.stringify(base.config)
  if (displayConfig !== config) {
    displaySteps = steps(base.config)
    displayConfig = config
  }
  const age = Math.max(0, Date.now() - state.savedAt)
  const anchor = performance.now()
  function draw() {
    const lag = age + performance.now() - anchor
    let index = state.checkpoint.stepIndex
    let remaining = base.remainingMs - Math.min(lag, 3500)
    while (remaining <= 0 && index + 1 < displaySteps.length) {
      remaining += displaySteps[++index].durationMs
    }
    const step = displaySteps[index]
    snapshot = { ...base, phase: step.phase, phaseDurationMs: step.durationMs,
      cycle: step.cycle, set: step.set, remainingMs: Math.max(0, remaining),
      status: lag >= 3500 ? 'paused' : 'running' }
    emit('training-snapshot', snapshot)
    if (lag < 3500) frame = requestAnimationFrame(draw)
  }
  draw()
}

export async function initialize() {
  if (!host) throw Error('请在 DBX 工作台中打开插件。')
  await host.ready
  if (host.capabilities?.storage === false || !host.storage?.get || !host.storage?.set) throw Error('请启用 DBX 插件存储。')
  floating = host.context?.surface === 'window'
  canFloat = !!host.capabilities?.floating && typeof host.floating?.beginDrag === 'function'
    && typeof host.floating.endDrag === 'function'
  if (floating) {
    data = empty()
    if (host.floating?.setSize) {
      try { await host.floating.setSize(78, 78) } catch { /* 沿用宿主允许的窗口尺寸 */ }
    }
    await refreshFloating()
    async function poll() {
      try { await refreshFloating() } catch (e) { report(e) }
      setTimeout(poll, 500)
    }
    setTimeout(poll, 500)
    return true
  }
  data = (await host.storage.get(key)) ?? empty()
  if (!Array.isArray(data.records) || !data.settings) throw Error('本地数据格式异常，已保留原数据。')
  data.settings = normalizeSettings(data.settings)
  engine = new Engine(data.checkpoint)
  audio = new AudioPlayer('', emit, window.AudioContext)
  publish()
  async function loop() {
    try { await enqueue(tick) } catch (e) { report(e) }
    setTimeout(loop, engine.current?.status === 'running' ? 80 : 500)
  }
  loop()
  return false
}

export async function startDragging() {
  // 宿主持续轮询鼠标，松手时必须主动停止。快速松手也要等开始请求完成。
  const events = new AbortController()
  const options = { capture: true, signal: events.signal }
  const started = host.floating.beginDrag()
  async function finish() {
    events.abort()
    try {
      await started
      await host.floating.endDrag({ snap: false })
    } catch (error) { report(error) }
  }
  for (const type of ['pointerup', 'pointercancel', 'lostpointercapture', 'pagehide']) {
    window.addEventListener(type, finish, options)
  }
  window.addEventListener('blur', finish, { signal: events.signal })
  window.addEventListener('pointermove', event => {
    if (!(event.buttons & 1)) finish()
  }, options)
  try { await started } catch (error) {
    events.abort()
    throw error
  }
}

export async function invoke(name, args = {}) {
  switch (name) {
    case 'get_records': return clone(data.records)
    case 'get_settings': return clone(data.settings)
    case 'get_snapshot': return snapshot
    case 'get_audio_status': return audio?.status() ?? { ready: false, voices: [] }
    case 'open_main': return host.openWorkbench(contributionId, {})
    case 'hide_floating': return host.floating.close()
    case 'show_floating': return host.floating.open({ contributionId, title: manifest.name,
      width: 78, height: 78, alwaysOnTop: true, skipTaskbar: true, resizable: false })
    case 'preview_notification': return reminder()
  }
  if (floating) throw Error('请在主工作台操作')
  if (name === 'preview_audio') {
    if (engine.active()) throw Error('请先结束当前训练')
    validateAudio(args.settings)
    return audio.preview(clone(args.settings), args.kind)
  }
  if (name === 'stop_audio_preview') {
    if (!engine.active()) audio.stop()
    return
  }
  if (['start_training', 'resume_training'].includes(name) && data.settings.audio.mode !== 'mute') {
    audio.ready().catch(e => audio.report(e))
  }
  return enqueue(async () => {
    let next = data
    switch (name) {
      case 'start_training': engine.start(clone(args.config)); break
      case 'pause_training': engine.pause(); break
      case 'resume_training': engine.resume(); break
      case 'stop_training': engine.stop(); break
      case 'save_settings': next = { ...data, settings: normalizeSettings(clone(args.settings)) }; break
      case 'clear_local_data':
        if (engine.active()) throw Error('请先结束当前训练')
        engine = new Engine()
        next = empty()
        break
      default: throw Error('未知训练操作')
    }
    const changed = next !== data
    const audioChanged = JSON.stringify(next.settings.audio) !== JSON.stringify(data.settings.audio)
    if (!changed) publish()
    await save(next)
    if (changed) {
      emit('settings-changed', clone(data.settings))
      if (!engine.active() || audioChanged) audio.stop()
      publish(audioChanged && engine.current?.status === 'running')
    }
  })
}

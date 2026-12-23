// 适配共享引擎和 Web Audio 播放器使用的最小接口，只能读取包内 PCM。
const voices = __PCM__
export const performance = globalThis.performance
export const setImmediate = callback => setTimeout(callback, 0)
export function randomUUID() {
  if (crypto.randomUUID) return crypto.randomUUID()
  const bytes = crypto.getRandomValues(new Uint8Array(16))
  bytes[6] = (bytes[6] & 15) | 64
  bytes[8] = (bytes[8] & 63) | 128
  return Array.from(bytes, (b, i) => ([4,6,8,10].includes(i) ? '-' : '') + b.toString(16).padStart(2, '0')).join('')
}
export const join = (_, file) => file
export const existsSync = file => Object.hasOwn(voices, file)
export function readFileSync(file) {
  const bytes = Uint8Array.from(atob(voices[file]), c => c.charCodeAt(0))
  const view = new DataView(bytes.buffer)
  return { length: bytes.length, readInt16LE: offset => view.getInt16(offset, true) }
}

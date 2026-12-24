import { build, normalizePath } from 'vite'
import vue from '@vitejs/plugin-vue'
import tailwind from '@tailwindcss/vite'
import { existsSync, readFileSync, readdirSync, mkdirSync, copyFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { resolve } from 'node:path'

const root = fileURLToPath(new URL('.', import.meta.url))
const voices = resolve(root, '../src-tauri/resources/voices')
const manifest = JSON.parse(readFileSync(resolve(root, 'manifest.json'), 'utf8'))
mkdirSync(resolve(root, 'assets'), { recursive: true })
copyFileSync(resolve(root, '../app-icon.svg'), resolve(root, 'assets/plugin.svg'))

// 仅转换 DBX 构建中的组件副本。文案变更时要求重新核对宿主行为。
const labels = [
  ["phaseTitle || '准备'", "snapshot.status === 'idle' ? '准备倒计时' : phaseTitle || '准备'"],
  ['<div class="training-progress">', `<p class="dbx-guidance">{{
    snapshot.status === 'paused' ? '休息一下，准备好再继续'
    : snapshot.status === 'completed' ? '本次训练完成，辛苦了'
    : snapshot.status === 'stopped' ? '每一次练习都算数，按自己的节奏来'
    : active ? '跟着水位起落，保持自然呼吸'
    : '放松肩膀，按自己的节奏开始'
  }}</p><div class="training-progress">`],
  ['uTools 插件 · 离线运行', 'DBX 插件 · 离线运行'],
  ['v1.0.0', 'v' + manifest.version],
  ['持续训练时建议将插件分离为独立窗口。插件结束运行后训练会暂停，再次打开可继续；提醒仅在插件运行期间生效。', '训练时请保留此标签页，悬浮窗仅显示进度。关闭后可从最近保存的进度继续。'],
  ['按设备本地时间提醒。请保持插件运行；uTools 退出或插件结束运行后不提醒，也不补发错过的提醒。', '按设备本地时间在训练工作台内提醒。关闭标签页后不提醒。'],
  ['如果没有收到提醒，请检查系统是否允许 uTools 发送通知，以及是否开启了免打扰模式。', '提醒仅在此页面内显示。'],
  ['发送测试通知', '预览提醒'],
  ['使用插件专属目录，不使用 uTools 云同步，与桌面版数据独立。', '仅保留最近 100 次记录，与桌面版和 uTools 数据独立。卸载后数据仍可能保留。'],
  ['<button v-if="inUtools" class="text-button" @click="command(\'open_privacy\')">查看完整隐私说明</button>', ''],
  ['class="floating-toggle"', 'v-if="canFloat" class="floating-toggle"'],
  ['import { inUtools }', 'import { canFloat, inUtools }'],
]

// 把离线语音编入沙箱脚本，避免外部请求和文件系统权限。
const pcm = Object.fromEntries((existsSync(voices) ? readdirSync(voices) : []).filter(f => f.endsWith('.pcm'))
  .map(f => [f, readFileSync(resolve(voices, f), 'base64')]))
await build({
  root, configFile: false, base: './', publicDir: false,
  define: { __PCM__: JSON.stringify(pcm) },
  plugins: [{
    name: 'dbx-platform', enforce: 'pre',
    resolveId(id, importer) {
      if (id === '../platform' && importer?.includes('/src/')) return normalizePath(resolve(root, 'bridge.js'))
      if (['node:fs','node:path','node:timers','node:crypto','node:perf_hooks'].includes(id))
        return resolve(root, 'runtime.js')
    },
    transform(source, id) {
      if (id.endsWith('/utools/runtime/audio.js')) return source.replace('升级 uTools', '升级 DBX')
      if (!id.endsWith('/src/components/MainTrainer.vue')) return
      for (const [before, after] of labels) {
        if (!source.includes(before)) throw Error('请核对 DBX 文案或组件接口 ' + before)
        source = source.replace(before, after)
      }
      return source
    },
  }, vue(), tailwind()],
  build: { outDir: 'ui', target: 'es2022', modulePreload: false,
    commonjsOptions: { include: [/node_modules/, /utools[\\/]runtime/] } },
})

for (const file of ['LICENSE', 'THIRD_PARTY_NOTICES.txt']) {
  copyFileSync(resolve(root, '..', file), resolve(root, 'assets', file))
}

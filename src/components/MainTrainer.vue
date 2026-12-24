<script setup lang="ts">
import { computed, ref, watch } from "vue";
import { useTrainer } from "../composables/useTrainer";
import { clockText, totalDuration } from "../types";
import AppIcon from "./AppIcon.vue";
import TrainingDial from "./TrainingDial.vue";
import limits from "../../utools/runtime/core/limits.json";
import { inUtools } from "../platform";

const page = ref("训练主页");
const {
  desktop,
  connected,
  settings,
  config,
  snapshot,
  error,
  busy,
  active,
  phaseTitle,
  progress,
  records,
  audioStatus,
  refreshRecords,
  command,
  reconnect,
} = useTrainer();
const clearingData = ref(false);
async function clearLocalData() {
  if (await command("clear_local_data")) {
    clearingData.value = false;
    await refreshRecords();
    savedMessage.value = "本地记录已删除，设置已恢复默认";
  }
}
const savedMessage = ref("");
const speechMode = computed(() => ["voice", "both"].includes(settings.value.audio.mode));
const effectMode = computed(() => ["sound", "both"].includes(settings.value.audio.mode));
const builtinVoice = computed(() => !settings.value.audio.voiceId || settings.value.audio.voiceId.startsWith("builtin:"));
const missingVoice = computed(() => audioStatus.value.ready && !!settings.value.audio.voiceId &&
  !audioStatus.value.voices.some((voice) => voice.id === settings.value.audio.voiceId));
const previewSilent = computed(() => settings.value.audio.mode === "mute" || settings.value.audio.volume === 0 ||
  (settings.value.audio.mode === "voice" && !settings.value.audio.voiceEnabled));
watch(
  settings,
  () => {
    savedMessage.value = "";
  },
  { deep: true },
);
const displayConfig = computed(() =>
  active.value ? snapshot.value.config : config.value,
);
const fields = [
  {
    key: "preparationSeconds",
    label: "准备时间",
    unit: "秒",
    hint: "开始前留出调整姿势的时间",
  },
  {
    key: "contractionSeconds",
    label: "收缩时间",
    unit: "秒",
    hint: "绿色节拍期间的持续时间",
  },
  {
    key: "relaxationSeconds",
    label: "放松时间",
    unit: "秒",
    hint: "蓝色节拍期间的持续时间",
  },
  {
    key: "cycles",
    label: "每组循环",
    unit: "次",
    hint: "一次收缩和放松构成一个循环",
  },
  {
    key: "sets",
    label: "训练组数",
    unit: "组",
    hint: "本次训练计划的总组数",
  },
  {
    key: "restSeconds",
    label: "组间休息",
    unit: "秒",
    hint: "最后一组结束后不再进入休息",
  },
] as const;
const date = new Intl.DateTimeFormat("zh-CN", {
  month: "long",
  day: "numeric",
  weekday: "long",
}).format(new Date());

function start() {
  void command("start_training", { config: config.value });
}
function togglePause() {
  void command(
    snapshot.value.status === "paused" ? "resume_training" : "pause_training",
  );
}
async function saveSettings() {
  savedMessage.value = "";
  if (await command("save_settings", { settings: settings.value }))
    savedMessage.value = "设置已保存到本机";
}
function addReminder() {
  const next = Array.from(
    { length: 24 },
    (_, hour) => `${hour.toString().padStart(2, "0")}:00`,
  ).find((time) => !settings.value.reminders.some((r) => r.time === time));
  if (next) settings.value.reminders.push({ time: next, enabled: true });
}
const statusLabels = {
  running: "训练中",
  paused: "已暂停",
  completed: "已完成",
  stopped: "提前结束",
};
function startTime(value: string) {
  return new Intl.DateTimeFormat("zh-CN", {
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hour12: false,
  }).format(new Date(value));
}
</script>

<template>
  <div class="app-shell">
    <aside class="sidebar">
      <div class="brand">
        <span class="brand-mark"><AppIcon name="leaf" :size="25" /></span>
        <div>{{ inUtools ? 'PC肌训练助手' : 'PC Trainer' }}<small>{{ inUtools ? '离线训练 · 本地记录' : 'PC肌训练助手' }}</small></div>
      </div>
      <div class="nav-label">我的训练</div>
      <nav>
        <button
          v-for="(item, i) in ['训练主页', '训练设置', '训练记录']"
          :key="item"
          :aria-label="item"
          :aria-current="page === item ? 'page' : undefined"
          :class="{ selected: page === item }"
          @click="page = item"
        >
          <AppIcon :name="['train', 'settings', 'history'][i]!" /><span class="nav-text">{{ item }}</span>
        </button>
      </nav>
      <div class="sidebar-foot">
        <span class="local-dot"></span> 数据仅保存在此设备
        <p class="tray-hint">{{ inUtools ? 'uTools 插件 · 离线运行' : '关闭窗口后驻留托盘' }}</p>
        <small>{{ inUtools ? 'PC肌训练助手' : 'PC Trainer Lite' }} <span>v1.0.0</span></small>
      </div>
    </aside>
    <main>
      <header>
        <span class="eyebrow">{{ page === '训练主页' ? '每日练习' : page === '训练设置' ? '偏好设置' : '练习日志' }}</span>
        <div class="header-actions">
          <button v-if="inUtools && !connected" class="secondary" :disabled="busy" @click="reconnect">重新连接</button>
          <button
            class="floating-toggle"
            :disabled="!connected || busy"
            @click="command('show_floating')"
          >
            <AppIcon name="window" :size="17" /> 悬浮窗</button
          ><span class="local-badge"
            ><span class="local-dot"></span>
            {{
              desktop
                ? connected
                  ? "已就绪"
                  : "正在连接训练引擎"
                : "浏览器界面预览"
            }}</span
          >
        </div>
      </header>
      <div class="page-heading">
        <div>
          <h1>{{ page === "训练主页" ? "今天，也练习一下。" : page }}</h1>
          <p>
            {{
              page === "训练设置"
                ? "调整训练节奏、声音和提醒。"
                : page === "训练记录"
                  ? "查看最近的训练时间与完成情况。"
                  : "跟随收缩与放松的节奏，保持自然呼吸。"
            }}
          </p>
        </div>
        <span class="date-label">{{ date }}</span>
      </div>
      <div v-if="error" class="error-banner" role="alert">
        {{ error }}<button aria-label="关闭提示" @click="error = ''">×</button>
      </div>
      <div v-if="snapshot.pauseReason && active" class="notice-banner">
        {{ snapshot.pauseReason }}
      </div>
      <div v-if="inUtools && page === '训练主页'" class="notice-banner">
        持续训练时建议将插件分离为独立窗口。插件结束运行后训练会暂停，再次打开可继续；提醒仅在插件运行期间生效。
      </div>
      <template v-if="page === '训练主页'">
        <div class="training-layout">
          <section
            class="card training-card"
            :class="{
              'relax-phase': snapshot.phase === 'relax' && active,
              'paused-phase': snapshot.status === 'paused',
            }"
          >
            <div class="card-top">
              <span class="training-title">自由训练 <span class="tag">自定义节奏</span></span
              ><span class="muted">{{
                active
                  ? `第 ${snapshot.set} / ${snapshot.config.sets} 组`
                  : `预计 ${clockText(totalDuration(config) * 1000)}`
              }}</span>
            </div>
            <TrainingDial :snapshot="snapshot" :preparation-seconds="config.preparationSeconds" :title="phaseTitle || '准备'" />
            <div class="training-progress">
              <div>
                <span>{{
                  active
                    ? `已练习 ${clockText(snapshot.elapsedMs)}`
                    : "训练进度"
                }}</span><span
                  >{{ snapshot.completedCycles }} /
                  {{
                    snapshot.status === "idle"
                      ? config.cycles * config.sets
                      : snapshot.totalCycles
                  }}
                  次</span
                >
              </div>
              <div class="progress-track">
                <div :style="{ width: `${progress}%` }"></div>
              </div>
            </div>
            <div v-if="active" class="training-actions">
              <button class="primary" :disabled="busy" @click="togglePause">
                {{
                  snapshot.status === "paused" ? "▶ 继续训练" : "Ⅱ 暂停训练"
                }}</button><button
                class="secondary"
                :disabled="busy"
                @click="command('stop_training')"
              >
                结束
              </button>
            </div>
            <button
              v-else
              class="primary start-button"
              :disabled="busy || !connected"
              @click="start"
            >
              {{ snapshot.status === "idle" ? "开始训练" : "再练一次" }}
              <AppIcon name="play" :size="18" />
            </button>
            <p class="subtle-text">
              {{
                active
                  ? "保持自然呼吸，感到不适时请结束练习"
                  : "训练中可随时暂停或结束"
              }}
            </p>
          </section>
          <div class="right-column">
            <section class="card plan-card">
              <div class="card-top">
                <h2>本次训练</h2>
                <span class="tag">{{ active ? "进行中" : "可调整" }}</span>
              </div>
              <div class="plan-row">
                <span><i class="dot green"></i>收缩</span
                ><b>{{ displayConfig.contractionSeconds }} <small>秒</small></b>
              </div>
              <div class="plan-row">
                <span><i class="dot blue"></i>放松</span
                ><b>{{ displayConfig.relaxationSeconds }} <small>秒</small></b>
              </div>
              <div class="plan-row">
                <span>循环 × 组数</span
                ><b
                  >{{ displayConfig.cycles }} <small>×</small>
                  {{ displayConfig.sets }}</b
                >
              </div>
              <div class="plan-row">
                <span>组间休息</span
                ><b>{{ displayConfig.restSeconds }} <small>秒</small></b>
              </div>
              <button class="text-button" @click="page = '训练设置'">
                调整参数 <span aria-hidden="true">→</span>
              </button>
            </section>
            <section class="tip-card">
              <h2>跟随节奏</h2>
              <div class="rhythm-step"><i class="dot green"></i><div><b>收缩</b><p>绿色充盈时，轻轻收紧</p></div><span>{{ displayConfig.contractionSeconds }}s</span></div>
              <div class="rhythm-step"><i class="dot blue"></i><div><b>放松</b><p>蓝色退去时，慢慢放松</p></div><span>{{ displayConfig.relaxationSeconds }}s</span></div>
              <p class="rhythm-note">保持自然呼吸，感到不适时请结束练习。</p>
            </section>
          </div>
        </div>
        <footer class="page-footer">
          <span>训练数据仅保存在本机</span><span>{{ inUtools ? 'PC肌训练助手' : 'PC Trainer Lite' }}</span>
        </footer>
      </template>
      <template v-else-if="page === '训练设置'">
        <section class="card settings-card">
          <div class="card-top">
            <h2>自由训练参数</h2>
            <span class="tag">下次训练生效</span>
          </div>
          <div class="settings-grid">
            <label
              v-for="field in fields"
              :key="field.key"
              class="setting-field"
              ><span
                >{{ field.label }}<small>{{ field.hint }}</small></span
              >
              <div>
                <input
                  v-model.number="config[field.key]"
                  type="number"
                  :min="limits.training[field.key][0]"
                  :max="limits.training[field.key][1]"
                  step="1"
                /><span>{{ field.unit }}</span>
              </div></label
            >
          </div>
          <div class="settings-footer">
            <span
              >预计时长
              <b>{{ clockText(totalDuration(config) * 1000) }}</b><small>
                单次不超过 {{ limits.maxMinutes }} 分钟</small
              ></span
            >
          </div>
        </section>
        <section class="card settings-card audio-card">
          <div class="card-top">
            <h2>语音与节拍</h2>
            <span class="muted">内置三种合成女声 · 离线播放</span>
          </div>
          <p class="section-description" role="status">
            晓晓、晓伊为普通话女声，晓臻带台湾口音。晓晓使用最初试听原声，另外两位采用接近的舒缓节奏。选择后可试听，保存后用于训练。
          </p>
          <p v-if="audioStatus.message" class="audio-warning" role="status">{{ audioStatus.message }}</p>
          <div class="mode-picker">
            <button
              v-for="mode in [
                { value: 'voice', label: '仅语音' },
                { value: 'both', label: '语音 + 音效' },
                { value: 'sound', label: '仅音效' },
                { value: 'mute', label: '静音' },
              ]"
              :key="mode.value"
              :class="{ selected: settings.audio.mode === mode.value }"
              :aria-pressed="settings.audio.mode === mode.value"
              @click="settings.audio.mode = mode.value as typeof settings.audio.mode"
            >{{ mode.label }}</button>
          </div>
          <label class="checkbox-row voice-switch">
            <input v-model="settings.audio.voiceEnabled" type="checkbox" />开启语音播报
            <span class="muted">关闭后保留当前模式的音效；静音模式关闭所有声音</span>
          </label>
          <label class="voice-choice">
            <span>播报声音</span>
            <select v-model="settings.audio.voiceId" :disabled="!audioStatus.ready || !speechMode || !settings.audio.voiceEnabled" aria-label="选择播报声音">
              <option :value="null">默认 · 晓晓（原版）</option>
              <option v-if="missingVoice" :value="settings.audio.voiceId">此前选择的语音不可用（将使用提示音）</option>
              <option v-for="voice in audioStatus.voices" :key="voice.id" :value="voice.id">
                {{ voice.id.startsWith('builtin:') ? '内置 · ' : '系统 · ' }}{{ voice.name }}
              </option>
            </select>
          </label>
          <label class="volume-row audio-control-row">
            <span>语速</span>
            <input v-model.number="settings.audio.rate" type="range" min="-10" max="10" step="1" aria-label="语速"
              :disabled="builtinVoice || !speechMode || !settings.audio.voiceEnabled" />
            <b>{{ builtinVoice ? (!settings.audio.voiceId || settings.audio.voiceId === 'builtin:xiaoxiao' ? '原版' : '舒缓') : `${settings.audio.rate > 0 ? '+' : ''}${settings.audio.rate}` }}</b>
            <small class="muted">{{ builtinVoice ? '内置口令按固定语速播放；阶段切换即停止上段播报' : '负数慢 · 0 正常 · 正数快' }}</small>
          </label>
          <label class="volume-row audio-control-row">
            <span>播放音量</span>
            <input v-model.number="settings.audio.volume" aria-label="播放音量" type="range" min="0" max="100" />
            <b>{{ settings.audio.volume }}%</b>
          </label>
          <label class="voice-choice audio-control-row">
            <span>训练音效</span>
            <select v-model="settings.audio.cueStyle" aria-label="训练音效">
              <option value="soft_steps">A · 柔和琴音</option>
              <option value="minimal">C · 极简提示</option>
            </select>
          </label>
          <p class="section-description">{{ settings.audio.cueStyle === 'minimal'
            ? '阶段开始时响两个短音：收紧由低到高，放松由高到低，随后保持安静。提示原速播放，阶段结束即停止。'
            : '收紧时四个琴音逐级上行，放松时逐级下行。音符间隔随阶段时长调整，音高保持不变。' }}</p>
          <div class="audio-preview-row">
            <button class="secondary" :disabled="busy || !connected || active || !audioStatus.ready || !effectMode || settings.audio.volume === 0"
              @click="command('preview_audio', { settings: settings.audio, kind: 'effect' })">试听音效 · 12 秒</button>
            <span class="muted">{{ effectMode ? '仅试听所选音效：收紧 5 秒，停顿 1 秒，放松 5 秒，留白 1 秒' : '选择「语音 + 音效」或「仅音效」启用训练音效' }}</span>
          </div>
          <div class="audio-preview-row">
            <button class="secondary" :disabled="busy || !connected || active || !audioStatus.ready || previewSilent"
              @click="command('preview_audio', { settings: settings.audio })">试听当前设置</button>
            <button class="text-button" :disabled="busy || !connected || active" @click="command('stop_audio_preview')">停止试听</button>
            <span class="muted">{{ active ? '训练期间暂停试听，避免干扰节奏' : previewSilent ? '当前设置为无声' : '试听无需保存；应用设置请点击下方保存' }}</span>
          </div>
          <p class="section-description audio-description">仅播报训练阶段，不播数字倒计时。内置合成女声音频随程序提供，无需账号或联网。{{ inUtools ? '无需安装系统中文语音；音频资源缺失时提示修复并使用提示音。' : '系统语音不可用时自动改用提示音。' }}</p>
          <div class="rest-music-settings">
            <label class="checkbox-row">
              <input v-model="settings.audio.restMusic" type="checkbox" />组间休息播放轻柔钢琴
            </label>
            <p class="section-description">离线合成钢琴旋律，独立于阶段音效。休息时播放，暂停、结束或下一组开始时停止；遵守静音和播放音量。</p>
            <label class="volume-row audio-control-row">
              <span>音乐音量</span>
              <input v-model.number="settings.audio.musicVolume" aria-label="音乐音量" type="range" min="0" max="100" :disabled="!settings.audio.restMusic" />
              <b>{{ settings.audio.musicVolume }}%</b>
            </label>
            <div class="audio-preview-row">
              <button class="secondary" :disabled="busy || !connected || active || !settings.audio.restMusic || settings.audio.mode === 'mute' || settings.audio.volume === 0 || settings.audio.musicVolume === 0"
                @click="command('preview_audio', { settings: settings.audio, kind: 'music' })">试听钢琴 · 12 秒</button>
              <button class="text-button" :disabled="busy || !connected || active" @click="command('stop_audio_preview')">停止试听</button>
            </div>
          </div>
        </section>
        <section class="card settings-card reminders-card">
          <div class="card-top">
            <h2>每日提醒</h2>
            <button
              class="text-button"
              :disabled="settings.reminders.length >= limits.maxReminders"
              @click="addReminder"
            >
              ＋ 添加时间
            </button>
          </div>
          <p class="section-description">
            {{ inUtools
              ? '按设备本地时间提醒。请保持插件运行；uTools 退出或插件结束运行后不提醒，也不补发错过的提醒。'
              : '按设备本地时间提醒。关闭主窗口后仍可在托盘运行；完全退出后不提醒。' }}
          </p>
          <div class="reminder-list">
            <div
              v-for="(reminder, index) in settings.reminders"
              :key="index"
              class="reminder-row"
            >
              <input
                v-model="reminder.time"
                type="time"
                :aria-label="`第 ${index + 1} 个提醒时间`"
              /><label class="switch"
                ><input
                  v-model="reminder.enabled"
                  type="checkbox"
                  :aria-label="`第 ${index + 1} 个提醒开关`" /><span></span></label
              ><span>{{ reminder.enabled ? "已开启" : "已关闭" }}</span
              ><button
                class="remove-reminder"
                :aria-label="`删除第 ${index + 1} 个提醒`"
                @click="settings.reminders.splice(index, 1)"
              >
                ×
              </button>
            </div>
          </div>
          <div class="notification-note">
            <span>{{ inUtools ? '如果没有收到提醒，请检查系统是否允许 uTools 发送通知，以及是否开启了免打扰模式。' : '如果没有收到提醒，请检查 Windows 通知设置与免打扰模式。' }}</span
            ><button
              class="secondary"
              :disabled="busy || !connected"
              @click="command('preview_notification')"
            >
              发送测试通知
            </button>
          </div>
        </section>
        <section class="card settings-card privacy-card">
          <h2>隐私与本地数据</h2>
          <button v-if="inUtools" class="text-button" @click="command('open_privacy')">查看完整隐私说明</button>
          <p class="section-description">无需账号，不收集、不上传个人信息或训练数据，不包含广告和统计追踪。训练设置、记录和恢复进度仅保存在本机；{{ inUtools ? '使用插件专属目录，不使用 uTools 云同步，与桌面版数据独立。' : '保存在应用本地数据目录。' }}</p>
          <p class="section-description">这是节奏引导与记录工具，不提供诊断或治疗建议；感到不适时请停止练习。</p>
          <div class="audio-preview-row">
            <template v-if="clearingData">
              <span>确认删除全部训练记录、恢复进度，并恢复默认设置？此操作无法撤销。</span>
              <button class="secondary" :disabled="busy || active" @click="clearLocalData">确认清除</button>
              <button class="text-button" @click="clearingData = false">取消</button>
            </template>
            <button v-else class="secondary" :disabled="busy || !connected || active" @click="clearingData = true">清除本地数据</button>
            <span v-if="active" class="muted">请先结束当前训练再清除</span>
          </div>
        </section>
        <div class="settings-footer">
          <span role="status">{{
            savedMessage || "训练参数下次生效，声音与提醒保存后立即生效"
          }}</span><button
            class="primary"
            :disabled="busy || !connected"
            @click="saveSettings"
          >
            保存设置
          </button>
        </div>
      </template>
      <section v-else class="card records-card">
        <div class="card-top">
          <div>
            <h2>最近训练</h2>
            <p class="section-description">最近 100 次记录 · 仅保存在本机</p>
          </div>
          <button
            class="secondary"
            :disabled="!connected"
            @click="refreshRecords"
          >
            刷新记录
          </button>
        </div>
        <div v-if="records.length === 0" class="records-empty">
          <span><AppIcon name="history" :size="36" /></span>
          <h2>还没有训练记录</h2>
          <p>
            {{
              desktop
                ? "完成或结束一段训练后，在这里回顾你的练习。"
                : "桌面应用中的训练记录会显示在这里。"
            }}
          </p>
          <button class="primary" @click="page = '训练主页'">去训练 →</button>
        </div>
        <div v-else class="table-scroll">
          <table>
            <thead>
              <tr>
                <th>训练日期</th>
                <th>开始时间</th>
                <th>训练时长</th>
                <th>完成循环</th>
                <th>状态</th>
              </tr>
            </thead>
            <tbody>
              <tr v-for="record in records" :key="record.sessionId">
                <td>{{ record.trainingDate }}</td>
                <td>{{ startTime(record.startedAt) }}</td>
                <td>{{ clockText(record.durationMs) }}</td>
                <td>
                  {{ record.completedCycles }}
                  <span class="muted">/ {{ record.totalCycles }} 次</span>
                </td>
                <td>
                  <span class="record-status" :class="record.status">{{
                    statusLabels[record.status]
                  }}</span>
                </td>
              </tr>
            </tbody>
          </table>
          <p class="records-note">
            训练时长包含准备和组间休息，不包含暂停与程序未运行的时间。进行中的记录会在状态变化时刷新。
          </p>
        </div>
      </section>
    </main>
  </div>
</template>

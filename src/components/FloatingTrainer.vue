<script setup lang="ts">
import { inUtools, startDragging } from "../platform";
import { useTrainer } from "../composables/useTrainer";
import TrainingDial from "./TrainingDial.vue";

const {
  config,
  snapshot,
  progress,
  error,
  phaseTitle,
  command,
} = useTrainer();
const dragThreshold = 4;
let press: { id: number; x: number; y: number } | undefined;

function beginPress(event: PointerEvent) {
  if (event.button !== 0 || !event.isPrimary || !(event.currentTarget instanceof Element)) return;
  event.currentTarget.setPointerCapture(event.pointerId);
  press = { id: event.pointerId, x: event.screenX, y: event.screenY };
}

async function drag(event: PointerEvent) {
  if (!press || press.id !== event.pointerId || !(event.buttons & 1)) return;
  if (Math.hypot(event.screenX - press.x, event.screenY - press.y) < dragThreshold) return;
  const origin = press;
  press = undefined;
  try {
    // uTools 依赖指针捕获持续接收移动事件，桌面版由系统接管拖动。
    if (!inUtools && event.currentTarget instanceof Element) event.currentTarget.releasePointerCapture(event.pointerId);
    await startDragging({ x: origin.x, y: origin.y });
  } catch (cause) {
    error.value = String(cause);
  }
}

function endPress(event: PointerEvent) {
  if (press?.id !== event.pointerId) return;
  press = undefined;
  if (event.type === "pointerup" && event.button === 0) void command("open_main");
}
</script>

<template>
  <div
    class="floating-shell"
    role="group"
    tabindex="0"
    :aria-label="`${phaseTitle || '准备'}，左键单击、右键或按回车打开主页，拖动移动，按 Esc 关闭悬浮窗`"
    :title="error || `${phaseTitle || '准备'} · 左键单击或右键打开主页，拖动移动，Esc 关闭悬浮窗`"
    @pointerdown="beginPress"
    @pointermove="drag"
    @pointerup="endPress"
    @pointercancel="endPress"
    @lostpointercapture="endPress"
    @contextmenu.prevent="command('open_main')"
    @keydown.enter.prevent="command('open_main')"
    @keydown.esc.prevent="command('hide_floating')"
  >
    <TrainingDial :snapshot="snapshot" :preparation-seconds="config.preparationSeconds" :title="phaseTitle || '准备'" compact />
    <svg class="floating-progress" viewBox="0 0 72 72" role="progressbar"
      aria-label="本次训练进度" :aria-valuenow="Math.floor(progress)">
      <circle cx="36" cy="36" r="34" stroke="#dceae5" />
      <circle cx="36" cy="36" r="34" stroke="#21876d" transform="rotate(-90 36 36)"
        pathLength="100" stroke-dasharray="100" :stroke-dashoffset="100 - progress" />
    </svg>
    <button
      class="floating-close"
      type="button"
      aria-label="关闭悬浮窗"
      title="关闭悬浮窗（训练继续）"
      @mousedown.stop
      @pointerdown.stop
      @contextmenu.stop.prevent
      @keydown.enter.stop
      @click.stop="command('hide_floating')"
    >×</button>
  </div>
</template>

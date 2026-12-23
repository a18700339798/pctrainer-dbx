<script setup lang="ts">
import { computed } from "vue";
import { clockText, type Snapshot } from "../types";

const props = defineProps<{
  snapshot: Snapshot;
  preparationSeconds: number;
  title: string;
  compact?: boolean;
}>();
const active = computed(() => ['running', 'paused'].includes(props.snapshot.status));
const level = computed(() => {
  if (!active.value) return 0;
  const remaining = Math.max(0, Math.min(1,
    props.snapshot.remainingMs / Math.max(1, props.snapshot.phaseDurationMs)));
  if (props.snapshot.phase === 'contract') return 1 - remaining;
  if (props.snapshot.phase === 'relax') return remaining;
  return 0;
});
const remainingText = computed(() => clockText(active.value ? props.snapshot.remainingMs :
  props.snapshot.status === 'idle' ? props.preparationSeconds * 1000 : 0));
const detail = computed(() => active.value
  ? `第 ${props.snapshot.cycle} / ${props.snapshot.config.cycles} 次循环`
  : props.snapshot.status === 'completed' ? `已完成 ${props.snapshot.completedCycles} 次循环`
  : props.snapshot.status === 'stopped' ? '可重新开始训练' : '准备好后开始');
</script>

<template>
  <div class="training-dial" :class="{ 'dial-compact': compact, 'dial-relax': snapshot.phase === 'relax',
    'dial-paused': snapshot.status === 'paused', 'dial-running': snapshot.status === 'running' }">
    <div class="dial-vessel" aria-hidden="true">
      <div class="dial-water" :style="{ transform: `translateY(${(1 - level) * 100}%)`, visibility: level > 0 ? 'visible' : 'hidden' }">
        <svg class="dial-wave" viewBox="0 0 600 24" preserveAspectRatio="none">
          <path d="M0 12Q37.5 0 75 12T150 12T225 12T300 12T375 12T450 12T525 12T600 12V24H0Z" />
        </svg>
      </div>
    </div>
    <div class="dial-content">
      <span v-if="!compact" class="phase-label">{{ title }}</span>
      <strong role="timer" aria-live="off" :aria-label="`剩余 ${remainingText}`">{{ remainingText }}</strong>
      <span v-if="!compact" class="dial-detail">{{ detail }}</span>
    </div>
  </div>
</template>

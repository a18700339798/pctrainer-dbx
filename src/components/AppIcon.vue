<script setup lang="ts">
withDefaults(defineProps<{ name: string; size?: number }>(), { size: 20 });
const paths: Record<string, string> = {
  train: 'M8 5v14M16 5v14M5 8v8M19 8v8M8 12h8M3 10v4M21 10v4',
  settings: 'M4 7h10M18 7h2M4 17h2M10 17h10M14 4v6M10 14v6',
  history: 'M4 5h16v16H4zM8 3v4M16 3v4M4 10h16M8 14h3M8 17h7',
  window: 'M4 5h16v14H4zM13 11h7M13 11v8',
  leaf: 'M19 4C10 3 4 7 5 13c1 6 9 8 12 2 2-3 2-7 2-11ZM6 18l8-9',
  play: 'm9 5 11 7-11 7Z',
  check: 'm5 12 4 4L19 6',
  clock: 'M12 8v5l3 2M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0',
};
</script>

<template>
  <svg :width="size" :height="size" viewBox="0 0 24 24" fill="none" stroke="currentColor"
    stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
    <path :d="paths[name] || paths.train" />
  </svg>
</template>

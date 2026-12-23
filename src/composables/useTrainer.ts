import { computed, onMounted, onUnmounted, ref } from "vue";
import { invoke, listen, nativeAvailable } from "../platform";
import {
  defaultConfig,
  defaultSettings,
  totalDuration,
  type Settings,
  type Snapshot,
  type TrainingRecord,
  type AudioStatus,
} from "../types";

export function useTrainer() {
  const desktop = nativeAvailable;
  const settings = ref<Settings>(structuredClone(defaultSettings));
  const config = computed(() => settings.value.training);
  const snapshot = ref<Snapshot>({
    sessionId: null,
    startedAt: null,
    status: "idle",
    phase: "ready",
    remainingMs: defaultConfig.preparationSeconds * 1000,
    phaseDurationMs: defaultConfig.preparationSeconds * 1000,
    elapsedMs: 0,
    totalMs: totalDuration(defaultConfig) * 1000,
    completedCycles: 0,
    totalCycles: defaultConfig.cycles * defaultConfig.sets,
    cycle: 1,
    set: 1,
    pauseReason: null,
    config: { ...defaultConfig },
  });
  const error = ref("");
  const busy = ref(false);
  const connected = ref(false);
  const records = ref<TrainingRecord[]>([]);
  const audioStatus = ref<AudioStatus>({
    ready: false, available: false, voices: [], defaultVoiceId: null, message: null,
  });
  const listeners: (() => void)[] = [];
  let disposed = false;
  async function refreshRecords() {
    if (!desktop) return;
    try {
      records.value = await invoke<TrainingRecord[]>("get_records");
    } catch (cause) {
      error.value = String(cause);
    }
  }

  async function subscribe<T>(event: string, handler: (value: T) => void) {
    const unlisten = await listen<T>(event, handler);
    if (disposed) unlisten();
    else listeners.push(unlisten);
  }

  async function reconnect() {
    connected.value = false;
    error.value = "";
    try {
      settings.value = await invoke<Settings>("get_settings");
      audioStatus.value = await invoke<AudioStatus>("get_audio_status");
      snapshot.value = await invoke<Snapshot>("get_snapshot");
      await refreshRecords();
      connected.value = true;
    } catch (cause) {
      error.value = String(cause);
    }
  }
  onMounted(async () => {
    if (!desktop) return;
    try {
      await subscribe<Snapshot>("training-snapshot", (value) => {
        snapshot.value = value;
        connected.value = true;
      });
      await subscribe<string>("service-error", (value) => {
        error.value = value;
      });
      await subscribe<string>("connection-lost", (value) => {
        connected.value = false;
        error.value = value;
      });
      await subscribe<AudioStatus>("audio-status", (value) => {
        audioStatus.value = value;
      });
      await subscribe<Settings>("settings-changed", (value) => {
        settings.value = value;
      });
      await subscribe<null>("records-changed", () => {
        void refreshRecords();
      });
      await reconnect();
    } catch (cause) {
      error.value = String(cause);
    }
  });
  onUnmounted(() => {
    disposed = true;
    listeners.forEach((fn) => fn());
  });

  async function command(name: string, args?: Record<string, unknown>) {
    if (!desktop) {
      error.value = "请在桌面应用中使用此功能，浏览器仅提供界面预览。";
      return false;
    }
    busy.value = true;
    error.value = "";
    try {
      await invoke(name, args);
      snapshot.value = await invoke<Snapshot>("get_snapshot");
      return true;
    } catch (cause) {
      error.value = String(cause);
      return false;
    } finally {
      busy.value = false;
    }
  }
  const active = computed(() =>
    ["running", "paused"].includes(snapshot.value.status),
  );
  const phaseTitle = computed(() =>
    snapshot.value.status === "paused"
      ? "已暂停"
      : snapshot.value.status === "completed"
        ? "训练完成"
        : snapshot.value.status === "stopped"
          ? "训练已结束"
          : snapshot.value.status === "idle"
            ? "准备好就开始"
            : {
                ready: "准备",
                contract: "收缩",
                relax: "放松",
                rest: "组间休息",
                completed: "训练完成",
              }[snapshot.value.phase],
  );
  const progress = computed(() =>
    Math.min(100, (snapshot.value.elapsedMs / snapshot.value.totalMs) * 100),
  );
  return {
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
    reconnect,
    command,
  };
}

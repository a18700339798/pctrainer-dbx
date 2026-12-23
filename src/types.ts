import defaults from "../utools/runtime/core/defaults.json";
import { totalMs } from "../utools/runtime/core/model.js";
export interface TrainingConfig {
  preparationSeconds: number;
  contractionSeconds: number;
  relaxationSeconds: number;
  cycles: number;
  sets: number;
  restSeconds: number;
}

export interface Snapshot {
  sessionId: string | null;
  startedAt: string | null;
  status: "idle" | "running" | "paused" | "completed" | "stopped";
  phase: "ready" | "contract" | "relax" | "rest" | "completed";
  remainingMs: number;
  phaseDurationMs: number;
  elapsedMs: number;
  totalMs: number;
  completedCycles: number;
  totalCycles: number;
  cycle: number;
  set: number;
  pauseReason: string | null;
  config: TrainingConfig;
}

export interface AudioSettings {
  mode: "voice" | "both" | "sound" | "mute";
  volume: number;
  voiceEnabled: boolean;
  voiceId: string | null;
  rate: number;
  restMusic: boolean;
  musicVolume: number;
  cueStyle: "soft_steps" | "minimal";
}
export interface VoiceInfo {
  id: string;
  name: string;
  language: string;
  isChinese: boolean;
}
export interface AudioStatus {
  ready: boolean;
  available: boolean;
  voices: VoiceInfo[];
  defaultVoiceId: string | null;
  message: string | null;
}
export interface Reminder {
  time: string;
  enabled: boolean;
}
export interface Settings {
  training: TrainingConfig;
  audio: AudioSettings;
  reminders: Reminder[];
}
export interface TrainingRecord {
  sessionId: string;
  trainingDate: string;
  startedAt: string;
  durationMs: number;
  completedCycles: number;
  totalCycles: number;
  status: "running" | "paused" | "completed" | "stopped";
}
export const defaultSettings = defaults as Settings;
export const defaultConfig: TrainingConfig = { ...defaults.training };

export function totalDuration(config: TrainingConfig) {
  return totalMs(config) / 1000;
}

export function clockText(milliseconds: number) {
  const seconds = Number.isFinite(milliseconds)
    ? Math.max(0, Math.ceil(milliseconds / 1000))
    : 0;
  return `${Math.floor(seconds / 60)
    .toString()
    .padStart(2, "0")}:${(seconds % 60).toString().padStart(2, "0")}`;
}

import { create } from "zustand";
import type { Sample } from "../types";

interface AudioState {
  currentSample: Sample | null;
  isPlaying: boolean;
  volume: number;
  isLooping: boolean;
  duration: number;
  currentTime: number;
  seekPosition: number | null;
  playbackBpm: number | null;
  playbackBpmEnabled: boolean;
  playbackKey: string | null;
  playbackKeyEnabled: boolean;

  // Actions
  play: (sample: Sample) => void;
  pause: () => void;
  stop: () => void;
  setVolume: (volume: number) => void;
  toggleLoop: () => void;
  setDuration: (duration: number) => void;
  setCurrentTime: (time: number) => void;
  setIsPlaying: (playing: boolean) => void;
  seekTo: (position: number) => void;
  setPlaybackBpm: (bpm: number | null) => void;
  setPlaybackBpmEnabled: (enabled: boolean) => void;
  setPlaybackKey: (key: string | null) => void;
  setPlaybackKeyEnabled: (enabled: boolean) => void;
}

export const useAudioStore = create<AudioState>((set) => ({
  currentSample: null,
  isPlaying: false,
  volume: 0.8,
  isLooping: false,
  duration: 0,
  currentTime: 0,
  seekPosition: null,
  playbackBpm: null,
  playbackBpmEnabled: false,
  playbackKey: null,
  playbackKeyEnabled: false,

  play: (sample) => {
    set({ currentSample: sample, isPlaying: true });
  },

  pause: () => {
    set({ isPlaying: false });
  },

  stop: () => {
    set({ isPlaying: false, currentTime: 0 });
  },

  setVolume: (volume) => {
    set({ volume });
  },

  toggleLoop: () => {
    set((state) => ({ isLooping: !state.isLooping }));
  },

  setDuration: (duration) => {
    set({ duration });
  },

  setCurrentTime: (time) => {
    set({ currentTime: time });
  },

  setIsPlaying: (playing) => {
    set({ isPlaying: playing });
  },

  seekTo: (position) => {
    set({ seekPosition: position, isPlaying: true });
  },

  setPlaybackBpm: (bpm) => {
    set({ playbackBpm: bpm });
  },

  setPlaybackBpmEnabled: (enabled) => {
    set({ playbackBpmEnabled: enabled });
  },

  setPlaybackKey: (key) => {
    set({ playbackKey: key });
  },

  setPlaybackKeyEnabled: (enabled) => {
    set({ playbackKeyEnabled: enabled });
  },
}));

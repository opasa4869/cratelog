import { create } from "zustand";
import { invoke } from "@tauri-apps/api/core";
import { listen } from "@tauri-apps/api/event";
import type { Sample, SampleFilters, TagCount, TagCounts } from "../types";
import { expandKeysWithRelatives } from "../types";
import { inferSampleType } from "../constants/tags";

interface TagFilter {
  category: string;
  value: string;
}

interface AppState {
  samples: Sample[];
  selectedSample: Sample | null;
  filters: SampleFilters;
  activeTagFilters: TagFilter[];
  tagCounts: TagCounts;
  totalCount: number;
  isScanning: boolean;
  scanProgress: { total: number; processed: number } | null;
  scanStartTime: number | null;
  scanError: string | null;
  missingIds: Set<number>;

  // Actions
  loadSamples: () => Promise<void>;
  loadTagCounts: () => Promise<void>;
  checkMissingSamples: () => Promise<void>;
  selectSample: (sample: Sample | null) => void;
  setFilters: (filters: Partial<SampleFilters>) => void;
  resetFilters: () => void;
  toggleTagFilter: (category: string, value: string) => void;
  clearTagFilters: () => void;
  getFilteredSamples: () => Sample[];
  scanDirectory: (path: string) => Promise<void>;
  toggleFavorite: (sampleId: number) => Promise<void>;
  updateWaveformCache: (sampleId: number, peaks: string, duration?: number) => Promise<void>;
  incrementPlayCount: (sampleId: number) => Promise<void>;
  updateSampleTags: (sampleId: number, tags: [string, string][]) => Promise<void>;
  updateSampleType: (sampleId: number, sampleType: string | null) => Promise<void>;
  deleteSample: (sampleId: number) => Promise<void>;
  deleteMissingSamples: () => Promise<void>;
  deleteAllSamples: () => Promise<void>;
}

const DEFAULT_FILTERS: SampleFilters = {};

export const useAppStore = create<AppState>((set, get) => ({
  samples: [],
  selectedSample: null,
  filters: DEFAULT_FILTERS,
  activeTagFilters: [],
  tagCounts: { instruments: [], genres: [], keys: [] },
  totalCount: 0,
  isScanning: false,
  scanProgress: null,
  scanStartTime: null,
  scanError: null,
  missingIds: new Set(),

  loadSamples: async () => {
    try {
      const { filters } = get();
      const expandedFilters = filters.keys?.length
        ? { ...filters, keys: expandKeysWithRelatives(filters.keys) }
        : filters;
      const samples = await invoke<Sample[]>("get_samples", { filters: expandedFilters });
      set({ samples });
      get().checkMissingSamples();
    } catch (err) {
      console.error("Failed to load samples:", err);
    }
  },

  checkMissingSamples: async () => {
    try {
      const ids = await invoke<number[]>("check_missing_samples");
      set({ missingIds: new Set(ids) });
    } catch (err) {
      console.error("Failed to check missing samples:", err);
    }
  },

  loadTagCounts: async () => {
    try {
      const counts = await invoke<TagCount[]>("get_tag_counts");
      const total = await invoke<number>("get_total_count");

      const instruments = counts.filter((c) => c.category === "instrument");
      const genres = counts.filter((c) => c.category === "genre");
      const keys = counts.filter((c) => c.category === "key");

      set({ tagCounts: { instruments, genres, keys }, totalCount: total });
    } catch (err) {
      console.error("Failed to load tag counts:", err);
    }
  },

  selectSample: (sample) => {
    set({ selectedSample: sample });
  },

  setFilters: (newFilters) => {
    set((state) => ({
      filters: { ...state.filters, ...newFilters },
    }));
    get().loadSamples();
  },

  resetFilters: () => {
    set({ filters: DEFAULT_FILTERS, activeTagFilters: [] });
    get().loadSamples();
  },

  toggleTagFilter: (category: string, value: string) => {
    set((state) => {
      const exists = state.activeTagFilters.some(
        (f) => f.category === category && f.value === value
      );
      return {
        activeTagFilters: exists
          ? state.activeTagFilters.filter(
              (f) => !(f.category === category && f.value === value)
            )
          : [...state.activeTagFilters, { category, value }],
      };
    });
  },

  clearTagFilters: () => {
    set({ activeTagFilters: [] });
  },

  getFilteredSamples: () => {
    const { samples, activeTagFilters } = get();
    if (activeTagFilters.length === 0) return samples;
    return samples.filter((s) =>
      activeTagFilters.every((f) =>
        s.tags.some((t) => t.category === f.category && t.value === f.value)
      )
    );
  },

  scanDirectory: async (path: string) => {
    set({ isScanning: true, scanProgress: null, scanStartTime: Date.now(), scanError: null });
    const unlisten = await listen<{ total: number; processed: number }>("scan-progress", (event) => {
      set({ scanProgress: event.payload });
    });
    try {
      const count = await invoke<number>("scan_directory", { path });
      console.log(`Scanned ${count} files`);
      await get().loadSamples();
      await get().loadTagCounts();
    } catch (err) {
      set({ scanError: String(err) });
      console.error("Scan failed:", err);
    } finally {
      unlisten();
      set({ isScanning: false, scanProgress: null, scanStartTime: null });
    }
  },

  toggleFavorite: async (sampleId: number) => {
    try {
      const newState = await invoke<boolean>("toggle_favorite", { sampleId });
      set((state) => ({
        samples: state.samples.map((s) =>
          s.id === sampleId ? { ...s, is_favorite: newState } : s
        ),
        selectedSample:
          state.selectedSample?.id === sampleId
            ? { ...state.selectedSample, is_favorite: newState }
            : state.selectedSample,
      }));
    } catch (err) {
      console.error("Failed to toggle favorite:", err);
    }
  },

  updateWaveformCache: async (sampleId: number, peaks: string, duration?: number) => {
    try {
      await invoke("update_waveform_cache", { sampleId, peaks, duration: duration ?? null });
      set((state) => ({
        samples: state.samples.map((s) =>
          s.id === sampleId ? { ...s, waveform_peaks: peaks, duration: duration ?? s.duration } : s
        ),
      }));
      // Auto-infer type from duration if not already set
      if (duration != null) {
        const sample = get().samples.find((s) => s.id === sampleId);
        if (sample && !sample.sample_type) {
          const inferred = inferSampleType(sample.name, duration);
          if (inferred) {
            await get().updateSampleType(sampleId, inferred);
          }
        }
      }
    } catch (err) {
      console.error("Failed to update waveform cache:", err);
    }
  },

  incrementPlayCount: async (sampleId: number) => {
    try {
      await invoke("increment_play_count", { sampleId });
    } catch (err) {
      console.error("Failed to increment play count:", err);
    }
  },

  updateSampleTags: async (sampleId: number, tags: [string, string][]) => {
    try {
      await invoke("update_sample_tags", { sampleId, tags });
      // Reload to get updated tags from DB
      await get().loadSamples();
      await get().loadTagCounts();
      // Update selectedSample if it's the one we just edited
      const { samples, selectedSample } = get();
      if (selectedSample?.id === sampleId) {
        const updated = samples.find((s) => s.id === sampleId);
        if (updated) set({ selectedSample: updated });
      }
      // Auto-infer type from filename and duration if not already set
      const sample = get().samples.find((s) => s.id === sampleId);
      if (sample && !sample.sample_type) {
        const inferred = inferSampleType(sample.name, sample.duration);
        if (inferred) {
          await get().updateSampleType(sampleId, inferred);
        }
      }
    } catch (err) {
      console.error("Failed to update sample tags:", err);
    }
  },

  updateSampleType: async (sampleId: number, sampleType: string | null) => {
    try {
      await invoke("update_sample_type", { sampleId, sampleType });
      set((state) => ({
        samples: state.samples.map((s) =>
          s.id === sampleId ? { ...s, sample_type: sampleType } : s
        ),
        selectedSample:
          state.selectedSample?.id === sampleId
            ? { ...state.selectedSample, sample_type: sampleType }
            : state.selectedSample,
      }));
    } catch (err) {
      console.error("Failed to update sample type:", err);
    }
  },

  deleteSample: async (sampleId: number) => {
    try {
      await invoke("delete_sample", { sampleId });
      set((state) => ({
        samples: state.samples.filter((s) => s.id !== sampleId),
        selectedSample: state.selectedSample?.id === sampleId ? null : state.selectedSample,
      }));
      await get().loadTagCounts();
    } catch (err) {
      console.error("Failed to delete sample:", err);
    }
  },

  deleteMissingSamples: async () => {
    try {
      await invoke<number>("delete_missing_samples");
      set({ missingIds: new Set() });
      await get().loadSamples();
      await get().loadTagCounts();
    } catch (err) {
      console.error("Failed to delete missing samples:", err);
    }
  },

  deleteAllSamples: async () => {
    try {
      await invoke<number>("delete_all_samples");
      set({ samples: [], selectedSample: null, missingIds: new Set() });
      await get().loadTagCounts();
    } catch (err) {
      console.error("Failed to delete all samples:", err);
    }
  },
}));

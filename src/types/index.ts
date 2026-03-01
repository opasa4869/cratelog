export interface Tag {
  id: number;
  category: string;
  value: string;
  is_auto: boolean;
}

export interface Sample {
  id: number;
  path: string;
  name: string;
  extension: string;
  size: number;
  bpm: number | null;
  key_note: string | null;
  sample_type: string | null;
  is_favorite: boolean;
  play_count: number;
  waveform_peaks: string | null;
  duration: number | null;
  tags: Tag[];
}

export interface SampleFilters {
  search?: string;
  bpm_min?: number;
  bpm_max?: number;
  keys?: string[];
  sample_types?: string[];
  instruments?: string[];
  genres?: string[];
  favorites_only?: boolean;
  sort_by?: string;
  sort_order?: string;
}

export interface TagCount {
  category: string;
  value: string;
  count: number;
}

export interface TagCounts {
  instruments: TagCount[];
  genres: TagCount[];
  keys: TagCount[];
}

export const NOTE_NAMES = ["C", "C#", "D", "D#", "E", "F", "F#", "G", "G#", "A", "A#", "B"];

/** Get the relative key (major↔minor with shared scale notes). e.g. "C" → "Am", "Am" → "C" */
export function getRelativeKey(key: string): string {
  const isMinor = key.endsWith("m");
  const note = isMinor ? key.slice(0, -1) : key;
  const idx = NOTE_NAMES.indexOf(note);
  if (idx === -1) return key;
  if (isMinor) {
    // minor → relative major: +3 semitones
    return NOTE_NAMES[(idx + 3) % 12];
  } else {
    // major → relative minor: -3 semitones (= +9)
    return NOTE_NAMES[(idx + 9) % 12] + "m";
  }
}

/** Expand a list of keys to include their relative keys */
export function expandKeysWithRelatives(keys: string[]): string[] {
  const expanded = new Set(keys);
  for (const key of keys) {
    expanded.add(getRelativeKey(key));
  }
  return Array.from(expanded);
}

export function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes}B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)}KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)}MB`;
}

export function formatDuration(seconds: number): string {
  if (seconds < 10) return `${seconds.toFixed(1)}s`;
  return `${Math.round(seconds)}s`;
}

import { useState, useCallback, useRef, useEffect } from "react";
import { useAppStore } from "../../store/useAppStore";
import { useAudioStore } from "../../store/useAudioStore";
import { NOTE_NAMES } from "../../types";

// --- Pill button component ---
function Pill({ label, active, onClick }: { label: string; active: boolean; onClick: () => void }) {
  return (
    <button onClick={onClick}
      className="rounded-full text-sm font-medium transition-all duration-100"
      style={{
        minHeight: "32px",
        padding: "4px 12px",
        background: active ? "var(--color-text-0)" : "var(--color-bg-2)",
        color: active ? "var(--color-bg-0)" : "var(--color-text-2)",
        border: active ? "1px solid var(--color-text-0)" : "1px solid var(--color-border)",
      }}>
      {label}
    </button>
  );
}

// --- Editable BPM number ---
function BpmInput({ value, onChange }: { value: number; onChange: (v: number) => void }) {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(String(value));
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => { setDraft(String(value)); }, [value]);
  useEffect(() => { if (editing) inputRef.current?.select(); }, [editing]);

  const commit = () => {
    setEditing(false);
    const normalized = draft.replace(/[０-９]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 0xFEE0));
    const n = Math.round(Number(normalized));
    if (!isNaN(n)) onChange(Math.max(40, Math.min(220, n)));
    else setDraft(String(value));
  };

  if (editing) {
    return (
      <input ref={inputRef} value={draft}
        onChange={(e) => setDraft(e.target.value)}
        onBlur={commit}
        onKeyDown={(e) => { if (e.key === "Enter") commit(); if (e.key === "Escape") { setEditing(false); setDraft(String(value)); } }}
        className="text-[11px] tabular-nums text-center outline-none rounded"
        style={{ width: "36px", padding: "1px 2px", background: "var(--color-bg-3)", color: "var(--color-text-0)", border: "1px solid var(--color-border)", WebkitUserSelect: "text", userSelect: "text" as never }} />
    );
  }
  return (
    <button onClick={() => setEditing(true)}
      className="text-[11px] tabular-nums text-center cursor-text"
      style={{ width: "36px", padding: "1px 2px", color: "var(--color-text-2)" }}>
      {value}
    </button>
  );
}

// --- BPM Dual Range ---
function BpmSlider() {
  const { filters, setFilters } = useAppStore();
  const min = filters.bpm_min ?? 40;
  const max = filters.bpm_max ?? 220;
  const isActive = filters.bpm_min !== undefined || filters.bpm_max !== undefined;
  const trackRef = useRef<HTMLDivElement>(null);
  const draggingRef = useRef<"min" | "max" | null>(null);

  const BPM_MIN = 40;
  const BPM_MAX = 220;
  const TRACK_W = 120;

  const toPercent = (v: number) => ((v - BPM_MIN) / (BPM_MAX - BPM_MIN)) * 100;
  const fromClientX = (clientX: number) => {
    const rect = trackRef.current?.getBoundingClientRect();
    if (!rect) return BPM_MIN;
    const ratio = Math.max(0, Math.min(1, (clientX - rect.left) / rect.width));
    return Math.round((BPM_MIN + ratio * (BPM_MAX - BPM_MIN)) / 5) * 5;
  };

  const handlePointerDown = useCallback((thumb: "min" | "max") => (e: React.PointerEvent) => {
    e.preventDefault();
    e.stopPropagation();
    (e.target as HTMLElement).setPointerCapture(e.pointerId);
    draggingRef.current = thumb;
  }, []);

  const handlePointerMove = useCallback((e: React.PointerEvent) => {
    if (!draggingRef.current) return;
    const v = fromClientX(e.clientX);
    if (draggingRef.current === "min") {
      const clamped = Math.min(v, max);
      setFilters({ bpm_min: clamped <= BPM_MIN ? undefined : clamped, bpm_max: filters.bpm_max });
    } else {
      const clamped = Math.max(v, min);
      setFilters({ bpm_min: filters.bpm_min, bpm_max: clamped >= BPM_MAX ? undefined : clamped });
    }
  }, [min, max, filters.bpm_min, filters.bpm_max, setFilters]);

  const handlePointerUp = useCallback(() => { draggingRef.current = null; }, []);

  const handleTrackClick = useCallback((e: React.MouseEvent) => {
    if (draggingRef.current) return;
    const v = fromClientX(e.clientX);
    // Click closer to which thumb?
    if (Math.abs(v - min) <= Math.abs(v - max)) {
      const clamped = Math.min(v, max);
      setFilters({ bpm_min: clamped <= BPM_MIN ? undefined : clamped, bpm_max: filters.bpm_max });
    } else {
      const clamped = Math.max(v, min);
      setFilters({ bpm_min: filters.bpm_min, bpm_max: clamped >= BPM_MAX ? undefined : clamped });
    }
  }, [min, max, filters.bpm_min, filters.bpm_max, setFilters]);

  const setMin = useCallback((v: number) => {
    const clamped = Math.min(v, max);
    setFilters({ bpm_min: clamped <= BPM_MIN ? undefined : clamped, bpm_max: filters.bpm_max });
  }, [max, filters.bpm_max, setFilters]);

  const setMax = useCallback((v: number) => {
    const clamped = Math.max(v, min);
    setFilters({ bpm_min: filters.bpm_min, bpm_max: clamped >= BPM_MAX ? undefined : clamped });
  }, [min, filters.bpm_min, setFilters]);

  return (
    <div className="flex items-center gap-1.5" style={{ height: "32px" }}>
      <BpmInput value={min} onChange={setMin} />
      {/* Track */}
      <div ref={trackRef} className="relative" style={{ width: `${TRACK_W}px`, height: "16px", cursor: "pointer" }}
        onClick={handleTrackClick}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}>
        {/* Track bg */}
        <div className="absolute rounded-full" style={{ top: "6px", left: 0, right: 0, height: "4px", background: "var(--color-bg-3)" }} />
        {/* Active range */}
        <div className="absolute rounded-full" style={{
          top: "6px", height: "4px",
          left: `${toPercent(min)}%`, right: `${100 - toPercent(max)}%`,
          background: isActive ? "var(--color-text-1)" : "var(--color-bg-3)",
        }} />
        {/* Min thumb */}
        <div style={{
          position: "absolute", top: "0px",
          left: `calc(${toPercent(min)}% - 8px)`,
          width: "16px", height: "16px", borderRadius: "50%",
          background: "var(--color-text-0)", cursor: "grab",
          boxShadow: "0 1px 3px rgba(0,0,0,0.4)",
        }}
          onPointerDown={handlePointerDown("min")} />
        {/* Max thumb */}
        <div style={{
          position: "absolute", top: "0px",
          left: `calc(${toPercent(max)}% - 8px)`,
          width: "16px", height: "16px", borderRadius: "50%",
          background: "var(--color-text-0)", cursor: "grab",
          boxShadow: "0 1px 3px rgba(0,0,0,0.4)",
        }}
          onPointerDown={handlePointerDown("max")} />
      </div>
      <BpmInput value={max} onChange={setMax} />
      {isActive && (
        <button onClick={() => setFilters({ bpm_min: undefined, bpm_max: undefined })}
          className="w-4 h-4 rounded-full flex items-center justify-center shrink-0"
          style={{ background: "var(--color-bg-3)", color: "var(--color-text-2)" }}>
          <svg width="7" height="7" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3">
            <path d="M18 6L6 18M6 6l12 12" />
          </svg>
        </button>
      )}
    </div>
  );
}

// --- Key Picker Dropdown ---
function KeyPicker() {
  const { filters, setFilters } = useAppStore();
  const [open, setOpen] = useState(false);
  const [scale, setScale] = useState<"major" | "minor">("major");
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const handler = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("mousedown", handler);
    return () => document.removeEventListener("mousedown", handler);
  }, []);

  const selectedKeys = filters.keys ?? [];
  const hasKeys = selectedKeys.length > 0;

  const toggleKey = useCallback((key: string) => {
    const current = filters.keys ?? [];
    const updated = current.includes(key) ? [] : [key];
    setFilters({ keys: updated.length > 0 ? updated : undefined });
  }, [filters.keys, setFilters]);

  return (
    <div ref={ref} className="relative">
      <button onClick={() => setOpen(!open)}
        className="flex items-center gap-1.5 rounded-full text-sm font-medium transition-all duration-100"
        style={{
          minHeight: "32px",
          padding: "4px 12px",
          background: hasKeys ? "var(--color-text-0)" : "var(--color-bg-2)",
          color: hasKeys ? "var(--color-bg-0)" : "var(--color-text-2)",
          border: hasKeys ? "1px solid var(--color-text-0)" : "1px solid var(--color-border)",
        }}>
        Key{hasKeys ? ` (${selectedKeys.length})` : ""}
        <svg width="8" height="8" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3"
          style={{ transform: open ? "rotate(180deg)" : "rotate(0deg)", transition: "transform 0.15s" }}>
          <path d="M6 9l6 6 6-6" />
        </svg>
      </button>

      {open && (
        <div className="absolute top-full left-0 mt-1 p-3 rounded-xl z-50 shadow-xl"
          style={{ background: "var(--color-bg-1)", border: "1px solid var(--color-border)", minWidth: "220px" }}>
          {/* Scale toggle */}
          <div className="flex gap-1 mb-2 p-0.5 rounded-lg" style={{ background: "var(--color-bg-2)" }}>
            {(["major", "minor"] as const).map((s) => (
              <button key={s} onClick={() => setScale(s)}
                className="flex-1 py-1 text-[10px] font-medium rounded-md transition-all duration-100"
                style={{
                  background: scale === s ? "var(--color-bg-3)" : "transparent",
                  color: scale === s ? "var(--color-text-0)" : "var(--color-text-2)",
                }}>
                {s === "major" ? "Major" : "Minor"}
              </button>
            ))}
          </div>
          {/* Note grid */}
          <div className="grid grid-cols-4 gap-1">
            {NOTE_NAMES.map((note) => {
              const key = scale === "minor" ? `${note}m` : note;
              const active = selectedKeys.includes(key);
              return (
                <button key={key} onClick={() => toggleKey(key)}
                  className="py-1.5 rounded-lg text-[11px] font-medium transition-all duration-100"
                  style={{
                    background: active ? "var(--color-text-0)" : "var(--color-bg-2)",
                    color: active ? "var(--color-bg-0)" : "var(--color-text-2)",
                  }}>
                  {key}
                </button>
              );
            })}
          </div>
          {hasKeys && (
            <button onClick={() => setFilters({ keys: undefined })}
              className="w-full mt-2 py-1 text-[10px] rounded-lg"
              style={{ color: "var(--color-text-2)", background: "var(--color-bg-2)" }}>
              Clear
            </button>
          )}
        </div>
      )}
    </div>
  );
}

// --- Instrument Picker Dropdown ---
function InstrumentPicker() {
  const { filters, setFilters, tagCounts } = useAppStore();
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const handler = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("mousedown", handler);
    return () => document.removeEventListener("mousedown", handler);
  }, []);

  const selected = filters.instruments ?? [];
  const hasSelection = selected.length > 0;

  const toggle = useCallback((val: string) => {
    const current = filters.instruments ?? [];
    const updated = current.includes(val) ? [] : [val];
    setFilters({ instruments: updated.length > 0 ? updated : undefined });
  }, [filters.instruments, setFilters]);

  if (tagCounts.instruments.length === 0) return null;

  return (
    <div ref={ref} className="relative">
      <button onClick={() => setOpen(!open)}
        className="flex items-center gap-1.5 rounded-full text-sm font-medium transition-all duration-100"
        style={{
          minHeight: "32px",
          padding: "4px 12px",
          background: hasSelection ? "var(--color-text-0)" : "var(--color-bg-2)",
          color: hasSelection ? "var(--color-bg-0)" : "var(--color-text-2)",
          border: hasSelection ? "1px solid var(--color-text-0)" : "1px solid var(--color-border)",
        }}>
        Instrument{hasSelection ? ` (${selected.length})` : ""}
        <svg width="8" height="8" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3"
          style={{ transform: open ? "rotate(180deg)" : "rotate(0deg)", transition: "transform 0.15s" }}>
          <path d="M6 9l6 6 6-6" />
        </svg>
      </button>

      {open && (
        <div className="absolute top-full left-0 mt-1 rounded-xl z-50 shadow-xl max-h-64 overflow-y-auto"
          style={{ background: "var(--color-bg-1)", border: "1px solid var(--color-border)", minWidth: "180px", padding: "8px 0" }}>
          {tagCounts.instruments.map((tag) => {
            const active = selected.includes(tag.value);
            return (
              <button key={tag.value} onClick={() => toggle(tag.value)}
                className="flex items-center justify-between w-full rounded-lg text-[13px] transition-all duration-100 text-left"
                style={{
                  padding: "8px 16px",
                  background: active ? "var(--color-accent-dim)" : "transparent",
                  color: active ? "var(--color-text-0)" : "var(--color-text-1)",
                }}
                onMouseEnter={(e) => { if (!active) e.currentTarget.style.background = "rgba(255,255,255,0.08)"; }}
                onMouseLeave={(e) => { if (!active) e.currentTarget.style.background = "transparent"; }}>
                <span>{tag.value}</span>
                <span className="text-[10px] ml-3" style={{ color: "var(--color-text-2)" }}>{tag.count}</span>
              </button>
            );
          })}
          {hasSelection && (
            <button onClick={() => setFilters({ instruments: undefined })}
              className="w-full py-1.5 text-[11px] rounded-lg"
              style={{ color: "var(--color-text-2)", background: "var(--color-bg-2)", marginTop: "4px", marginLeft: "8px", marginRight: "8px", width: "calc(100% - 16px)" }}>
              Clear
            </button>
          )}
        </div>
      )}
    </div>
  );
}

// --- Single-value BPM Slider for Target ---
function TargetBpmSlider({ value, onChange }: { value: number; onChange: (v: number) => void }) {
  const trackRef = useRef<HTMLDivElement>(null);
  const draggingRef = useRef<boolean>(false);

  const BPM_MIN = 40;
  const BPM_MAX = 220;
  const TRACK_W = 120;

  const toPercent = (v: number) => ((v - BPM_MIN) / (BPM_MAX - BPM_MIN)) * 100;
  const fromClientX = (clientX: number) => {
    const rect = trackRef.current?.getBoundingClientRect();
    if (!rect) return BPM_MIN;
    const ratio = Math.max(0, Math.min(1, (clientX - rect.left) / rect.width));
    return Math.round((BPM_MIN + ratio * (BPM_MAX - BPM_MIN)) / 5) * 5;
  };

  const handlePointerDown = useCallback((e: React.PointerEvent) => {
    e.preventDefault();
    e.stopPropagation();
    (e.target as HTMLElement).setPointerCapture(e.pointerId);
    draggingRef.current = true;
  }, []);

  const handlePointerMove = useCallback((e: React.PointerEvent) => {
    if (!draggingRef.current) return;
    onChange(fromClientX(e.clientX));
  }, [onChange]);

  const handlePointerUp = useCallback(() => { draggingRef.current = false; }, []);

  const handleTrackClick = useCallback((e: React.MouseEvent) => {
    if (draggingRef.current) return;
    onChange(fromClientX(e.clientX));
  }, [onChange]);

  return (
    <div className="flex items-center gap-1.5" style={{ height: "32px" }}>
      <BpmInput value={value} onChange={onChange} />
      <div ref={trackRef} className="relative" style={{ width: `${TRACK_W}px`, height: "16px", cursor: "pointer" }}
        onClick={handleTrackClick}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}>
        {/* Track bg */}
        <div className="absolute rounded-full" style={{ top: "6px", left: 0, right: 0, height: "4px", background: "var(--color-bg-3)" }} />
        {/* No fill - just track bg and thumb */}
        {/* Thumb */}
        <div style={{
          position: "absolute", top: "0px",
          left: `calc(${toPercent(value)}% - 8px)`,
          width: "16px", height: "16px", borderRadius: "50%",
          background: "var(--color-text-0)", cursor: "grab",
          boxShadow: "0 1px 3px rgba(0,0,0,0.4)",
        }}
          onPointerDown={handlePointerDown} />
      </div>
    </div>
  );
}

// --- Combined Playback Target Control (BPM + Key) ---
function PlaybackTargetControl() {
  const {
    playbackBpm, playbackBpmEnabled, setPlaybackBpm, setPlaybackBpmEnabled,
    playbackKey, playbackKeyEnabled, setPlaybackKey, setPlaybackKeyEnabled,
  } = useAudioStore();
  const [open, setOpen] = useState(false);
  const [scale, setScale] = useState<"major" | "minor">("major");
  const ref = useRef<HTMLDivElement>(null);

  const isActive = playbackBpmEnabled || playbackKeyEnabled;

  useEffect(() => {
    const handler = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("mousedown", handler);
    return () => document.removeEventListener("mousedown", handler);
  }, []);

  const handleSelectKey = (key: string) => {
    if (playbackKey === key) {
      // Deselect
      setPlaybackKey(null);
      setPlaybackKeyEnabled(false);
    } else {
      setPlaybackKey(key);
      setPlaybackKeyEnabled(true);
    }
  };

  const handleDisable = () => {
    setPlaybackBpmEnabled(false);
    setPlaybackBpm(null);
    setPlaybackKeyEnabled(false);
    setPlaybackKey(null);
    setOpen(false);
  };

  // Build button label
  let buttonLabel = "BPM / Key";
  if (isActive) {
    const parts: string[] = [];
    if (playbackBpmEnabled && playbackBpm !== null) parts.push(`${playbackBpm}BPM`);
    if (playbackKeyEnabled && playbackKey !== null) parts.push(playbackKey);
    if (parts.length > 0) buttonLabel = parts.join(" · ");
  }

  return (
    <div ref={ref} className="relative flex items-center" style={{ gap: "8px" }}>
      <span className="text-[10px] font-medium shrink-0" style={{ color: "var(--color-text-2)" }}>Target</span>
      <button onClick={() => setOpen(!open)}
        className="flex items-center gap-1.5 rounded-full text-sm font-medium transition-all duration-100"
        style={{
          minHeight: "32px",
          padding: "4px 12px",
          background: isActive ? "var(--color-text-0)" : "var(--color-bg-2)",
          color: isActive ? "var(--color-bg-0)" : "var(--color-text-2)",
          border: isActive ? "1px solid var(--color-text-0)" : "1px solid var(--color-border)",
        }}>
        {buttonLabel}
        <svg width="8" height="8" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3"
          style={{ transform: open ? "rotate(180deg)" : "rotate(0deg)", transition: "transform 0.15s" }}>
          <path d="M6 9l6 6 6-6" />
        </svg>
      </button>

      {open && (
        <div className="absolute top-full right-0 mt-1 p-3 rounded-xl z-50 shadow-xl"
          style={{ background: "var(--color-bg-1)", border: "1px solid var(--color-border)", minWidth: "260px" }}>

          {/* BPM section */}
          <div className="mb-3">
            <div className="flex items-center justify-between mb-1.5">
              <div className="text-[10px] font-medium" style={{ color: "var(--color-text-2)" }}>BPM</div>
              <button
                onClick={() => {
                  if (playbackBpmEnabled) {
                    setPlaybackBpmEnabled(false);
                    setPlaybackBpm(null);
                  } else {
                    setPlaybackBpmEnabled(true);
                    if (playbackBpm === null) setPlaybackBpm(120);
                  }
                }}
                className="text-[10px] rounded px-1.5 py-0.5"
                style={{
                  background: playbackBpmEnabled ? "var(--color-text-0)" : "var(--color-bg-3)",
                  color: playbackBpmEnabled ? "var(--color-bg-0)" : "var(--color-text-2)",
                }}>
                {playbackBpmEnabled ? "ON" : "OFF"}
              </button>
            </div>
            <TargetBpmSlider value={playbackBpm ?? 120} onChange={(v) => {
              setPlaybackBpm(v);
              if (!playbackBpmEnabled) setPlaybackBpmEnabled(true);
            }} />
          </div>

          {/* Divider */}
          <div className="mb-3" style={{ height: "1px", background: "var(--color-border)" }} />

          {/* Key section */}
          <div>
            <div className="text-[10px] font-medium mb-1.5" style={{ color: "var(--color-text-2)" }}>Key</div>
            {/* Scale toggle */}
            <div className="flex gap-1 mb-2 p-0.5 rounded-lg" style={{ background: "var(--color-bg-2)" }}>
              {(["major", "minor"] as const).map((s) => (
                <button key={s} onClick={() => setScale(s)}
                  className="flex-1 py-1 text-[10px] font-medium rounded-md transition-all duration-100"
                  style={{
                    background: scale === s ? "var(--color-bg-3)" : "transparent",
                    color: scale === s ? "var(--color-text-0)" : "var(--color-text-2)",
                  }}>
                  {s === "major" ? "Major" : "Minor"}
                </button>
              ))}
            </div>
            {/* Note grid */}
            <div className="grid grid-cols-4 gap-1">
              {NOTE_NAMES.map((note) => {
                const key = scale === "minor" ? `${note}m` : note;
                const active = playbackKey === key;
                return (
                  <button key={key} onClick={() => handleSelectKey(key)}
                    className="py-1.5 rounded-lg text-[11px] font-medium transition-all duration-100"
                    style={{
                      background: active ? "var(--color-text-0)" : "var(--color-bg-2)",
                      color: active ? "var(--color-bg-0)" : "var(--color-text-2)",
                    }}>
                    {key}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Clear button */}
          {isActive && (
            <button onClick={handleDisable}
              className="w-full mt-3 py-1 text-[10px] rounded-lg"
              style={{ color: "var(--color-text-2)", background: "var(--color-bg-2)" }}>
              Clear
            </button>
          )}
        </div>
      )}
    </div>
  );
}

// --- Main FilterBar ---
export function FilterBar() {
  const { filters, setFilters, resetFilters, missingIds, deleteMissingSamples } = useAppStore();

  const hasActiveFilters =
    !!filters.search ||
    (filters.sample_types && filters.sample_types.length > 0) ||
    filters.bpm_min !== undefined || filters.bpm_max !== undefined ||
    (filters.keys && filters.keys.length > 0) ||
    (filters.instruments && filters.instruments.length > 0) ||
    (filters.genres && filters.genres.length > 0) ||
    filters.favorites_only;

  const toggleType = (t: string) => {
    const current = filters.sample_types ?? [];
    const updated = current.includes(t) ? current.filter((v) => v !== t) : [...current, t];
    setFilters({ sample_types: updated.length > 0 ? updated : undefined });
  };

  const isTypeActive = (t: string) => (filters.sample_types ?? []).includes(t);

  return (
    <div className="flex items-center shrink-0 px-6"
      style={{ background: "var(--color-bg-0)", borderBottom: "1px solid var(--color-border)", minHeight: "48px", paddingTop: "10px", paddingBottom: "10px", gap: "12px" }}>

      {/* === Filter section (left) === */}
      <div className="flex items-center flex-wrap" style={{ gap: "12px" }}>
        {/* Search */}
        <div className="flex items-center px-3 rounded-full gap-2"
          style={{ minHeight: "32px", background: "var(--color-bg-2)", border: "1px solid var(--color-border)", minWidth: "180px" }}>
          <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor"
            strokeWidth="2.5" style={{ color: "var(--color-text-2)", flexShrink: 0 }}>
            <circle cx="11" cy="11" r="7" />
            <path d="M21 21l-4.35-4.35" />
          </svg>
          <input type="text" placeholder="Search..."
            value={filters.search || ""}
            onChange={(e) => setFilters({ search: e.target.value || undefined })}
            className="flex-1 bg-transparent text-sm outline-none"
            style={{ color: "var(--color-text-0)", WebkitUserSelect: "text", userSelect: "text" as never }} />
          {filters.search && (
            <button onClick={() => setFilters({ search: undefined })}
              className="flex items-center justify-center w-4 h-4 rounded-full"
              style={{ background: "var(--color-bg-3)", color: "var(--color-text-2)" }}>
              <svg width="8" height="8" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3">
                <path d="M18 6L6 18M6 6l12 12" />
              </svg>
            </button>
          )}
        </div>

        {/* Divider */}
        <div className="w-px h-5 shrink-0" style={{ background: "var(--color-border)" }} />

        {/* Fav */}
        <Pill label="★" active={!!filters.favorites_only}
          onClick={() => setFilters({ favorites_only: filters.favorites_only ? undefined : true })} />

        {/* Divider */}
        <div className="w-px h-5 shrink-0" style={{ background: "var(--color-border)" }} />

        {/* Type */}
        <Pill label="Loop" active={isTypeActive("loop")} onClick={() => toggleType("loop")} />
        <Pill label="Oneshot" active={isTypeActive("oneshot")} onClick={() => toggleType("oneshot")} />

        {/* Divider */}
        <div className="w-px h-5 shrink-0" style={{ background: "var(--color-border)" }} />

        {/* BPM filter */}
        <span className="text-sm font-medium shrink-0" style={{ color: "var(--color-text-2)" }}>BPM</span>
        <BpmSlider />

        {/* Divider */}
        <div className="w-px h-5 shrink-0" style={{ background: "var(--color-border)" }} />

        {/* Key filter */}
        <KeyPicker />

        {/* Instrument */}
        <InstrumentPicker />
      </div>

      {/* Spacer */}
      <div className="flex-1" />

      {/* Remove Missing / Clear all */}
      {missingIds.size > 0 && (
        <button onClick={deleteMissingSamples}
          className="text-[10px] px-2.5 py-1 rounded-full transition-all duration-100 shrink-0"
          style={{ color: "#e55", background: "rgba(238,85,85,0.1)", border: "1px solid rgba(238,85,85,0.2)" }}
          onMouseEnter={(e) => { e.currentTarget.style.background = "rgba(238,85,85,0.2)"; }}
          onMouseLeave={(e) => { e.currentTarget.style.background = "rgba(238,85,85,0.1)"; }}>
          Remove Missing ({missingIds.size})
        </button>
      )}
      {hasActiveFilters && (
        <button onClick={resetFilters}
          className="text-[10px] px-2 py-0.5 rounded-full transition-all duration-100 shrink-0"
          style={{ color: "var(--color-text-2)", background: "var(--color-bg-2)" }}>
          Clear all
        </button>
      )}

      {/* === Target section (right) === */}
      <div className="w-px h-5 shrink-0" style={{ background: "var(--color-border)" }} />
      <PlaybackTargetControl />
    </div>
  );
}

// --- Active Tag Filter Bar ---
export function ActiveTagBar() {
  const { activeTagFilters, toggleTagFilter, clearTagFilters } = useAppStore();
  const hasFilters = activeTagFilters.length > 0;

  return (
    <div
      className="flex items-center flex-wrap shrink-0"
      style={{
        maxHeight: hasFilters ? "60px" : "0",
        opacity: hasFilters ? 1 : 0,
        padding: hasFilters ? "8px 24px" : "0 24px",
        overflow: "hidden",
        transition: "max-height 0.2s ease, opacity 0.15s ease, padding 0.2s ease",
        background: "var(--color-bg-0)",
        borderBottom: hasFilters ? "1px solid var(--color-border)" : "none",
        gap: "8px",
      }}
    >
      {activeTagFilters.map((f) => (
        <span
          key={`${f.category}-${f.value}`}
          className="inline-flex items-center"
          style={{
            fontSize: "12px",
            padding: "4px 12px",
            borderRadius: "12px",
            background: "var(--color-accent-dim)",
            color: "var(--color-text-0)",
            gap: "6px",
          }}
        >
          {f.value}
          <button
            onClick={() => toggleTagFilter(f.category, f.value)}
            className="flex items-center justify-center"
            style={{
              width: "14px",
              height: "14px",
              borderRadius: "50%",
              background: "transparent",
              color: "var(--color-text-2)",
              cursor: "pointer",
              fontSize: "10px",
              lineHeight: 1,
            }}
            onMouseEnter={(e) => { e.currentTarget.style.color = "var(--color-text-0)"; }}
            onMouseLeave={(e) => { e.currentTarget.style.color = "var(--color-text-2)"; }}
          >
            ✕
          </button>
        </span>
      ))}
      <button
        onClick={clearTagFilters}
        className="text-[10px] px-2 py-0.5 rounded-full transition-all duration-100"
        style={{ marginLeft: "auto", color: "var(--color-text-2)", background: "var(--color-bg-2)", cursor: "pointer" }}
        onMouseEnter={(e) => { e.currentTarget.style.color = "var(--color-text-1)"; }}
        onMouseLeave={(e) => { e.currentTarget.style.color = "var(--color-text-2)"; }}
      >
        Clear all
      </button>
    </div>
  );
}

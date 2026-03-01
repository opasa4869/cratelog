import { useRef, useCallback, useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { useVirtualizer } from "@tanstack/react-virtual";
import { startDrag } from "@crabnebula/tauri-plugin-drag";
import { revealItemInDir } from "@tauri-apps/plugin-opener";
import { invoke } from "@tauri-apps/api/core";
import { useAppStore } from "../../store/useAppStore";
import { useAudioStore } from "../../store/useAudioStore";
import { TagModal } from "../TagModal/TagModal";
import type { Sample } from "../../types";
import { formatDuration } from "../../types";

function RowMenu({ sample }: { sample: Sample }) {
  const [open, setOpen] = useState(false);
  const [showTagModal, setShowTagModal] = useState(false);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const [menuPos, setMenuPos] = useState({ top: 0, left: 0 });
  const updateSampleTags = useAppStore((s) => s.updateSampleTags);
  const deleteSample = useAppStore((s) => s.deleteSample);

  useEffect(() => {
    if (!open) return;
    const handler = (e: MouseEvent) => {
      if (
        menuRef.current && !menuRef.current.contains(e.target as Node) &&
        buttonRef.current && !buttonRef.current.contains(e.target as Node)
      ) {
        setOpen(false);
      }
    };
    document.addEventListener("mousedown", handler);
    return () => document.removeEventListener("mousedown", handler);
  }, [open]);

  const handleToggle = useCallback((e: React.MouseEvent) => {
    e.stopPropagation();
    if (!open && buttonRef.current) {
      const rect = buttonRef.current.getBoundingClientRect();
      setMenuPos({ top: rect.bottom + 4, left: rect.right });
    }
    setOpen(!open);
  }, [open]);

  const handleCopyPath = useCallback(async (e: React.MouseEvent) => {
    e.stopPropagation();
    try {
      await navigator.clipboard.writeText(sample.path);
    } catch (err) {
      console.warn("Copy path failed:", err);
    }
    setOpen(false);
  }, [sample.path]);

  const handleReveal = useCallback(async (e: React.MouseEvent) => {
    e.stopPropagation();
    try {
      await revealItemInDir(sample.path);
    } catch (err) {
      console.warn("Reveal failed:", err);
    }
    setOpen(false);
  }, [sample.path]);

  const handleAddTags = useCallback((e: React.MouseEvent) => {
    e.stopPropagation();
    setOpen(false);
    setShowTagModal(true);
  }, []);

  const handleDelete = useCallback(async (e: React.MouseEvent) => {
    e.stopPropagation();
    await deleteSample(sample.id);
    setOpen(false);
  }, [sample.id, deleteSample]);

  const handleSaveTags = useCallback(async (tags: [string, string][]) => {
    await updateSampleTags(sample.id, tags);
    setShowTagModal(false);
  }, [sample.id, updateSampleTags]);

  return (
    <div className="shrink-0">
      <button
        ref={buttonRef}
        className="w-8 h-8 flex items-center justify-center rounded-full transition-all duration-100"
        style={{ color: "var(--color-text-2)", opacity: 0.4 }}
        onMouseEnter={(e) => { e.currentTarget.style.opacity = "1"; }}
        onMouseLeave={(e) => { if (!open) e.currentTarget.style.opacity = "0.4"; }}
        onClick={handleToggle}>
        <svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor">
          <circle cx="12" cy="5" r="2" />
          <circle cx="12" cy="12" r="2" />
          <circle cx="12" cy="19" r="2" />
        </svg>
      </button>

      {open && createPortal(
        <div ref={menuRef}
          className="fixed py-1 rounded-lg shadow-xl"
          style={{
            top: menuPos.top,
            left: menuPos.left,
            transform: "translateX(-100%)",
            background: "var(--color-bg-1)",
            border: "1px solid var(--color-border)",
            minWidth: "180px",
            zIndex: 9999,
          }}
          onClick={(e) => e.stopPropagation()}>
          <button onClick={handleAddTags}
            className="flex items-center gap-2 w-full px-3 py-2 text-[11px] text-left transition-colors"
            style={{ color: "var(--color-text-1)" }}
            onMouseEnter={(e) => { e.currentTarget.style.background = "var(--color-bg-hover)"; }}
            onMouseLeave={(e) => { e.currentTarget.style.background = "transparent"; }}>
            <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
              <path d="M20.59 13.41l-7.17 7.17a2 2 0 01-2.83 0L2 12V2h10l8.59 8.59a2 2 0 010 2.82z" />
              <line x1="7" y1="7" x2="7.01" y2="7" />
            </svg>
            Add Tags
          </button>
          <button onClick={handleCopyPath}
            className="flex items-center gap-2 w-full px-3 py-2 text-[11px] text-left transition-colors"
            style={{ color: "var(--color-text-1)" }}
            onMouseEnter={(e) => { e.currentTarget.style.background = "var(--color-bg-hover)"; }}
            onMouseLeave={(e) => { e.currentTarget.style.background = "transparent"; }}>
            <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
              <rect x="9" y="9" width="13" height="13" rx="2" />
              <path d="M5 15H4a2 2 0 01-2-2V4a2 2 0 012-2h9a2 2 0 012 2v1" />
            </svg>
            Copy Path
          </button>
          <button onClick={handleReveal}
            className="flex items-center gap-2 w-full px-3 py-2 text-[11px] text-left transition-colors"
            style={{ color: "var(--color-text-1)" }}
            onMouseEnter={(e) => { e.currentTarget.style.background = "var(--color-bg-hover)"; }}
            onMouseLeave={(e) => { e.currentTarget.style.background = "transparent"; }}>
            <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
              <path d="M22 19a2 2 0 01-2 2H4a2 2 0 01-2-2V5a2 2 0 012-2h5l2 3h9a2 2 0 012 2z" />
            </svg>
            Show in Finder
          </button>
          <div className="my-1" style={{ borderTop: "1px solid var(--color-border)" }} />
          <button onClick={handleDelete}
            className="flex items-center gap-2 w-full px-3 py-2 text-[11px] text-left transition-colors"
            style={{ color: "#e55" }}
            onMouseEnter={(e) => { e.currentTarget.style.background = "var(--color-bg-hover)"; }}
            onMouseLeave={(e) => { e.currentTarget.style.background = "transparent"; }}>
            <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
              <polyline points="3 6 5 6 21 6" />
              <path d="M19 6v14a2 2 0 01-2 2H7a2 2 0 01-2-2V6m3 0V4a2 2 0 012-2h4a2 2 0 012 2v2" />
            </svg>
            Delete from Library
          </button>
        </div>,
        document.body
      )}

      {showTagModal && (
        <TagModal
          sample={sample}
          onSave={handleSaveTags}
          onClose={() => setShowTagModal(false)}
        />
      )}
    </div>
  );
}

function TypeDropdown({ sample }: { sample: Sample }) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const updateSampleType = useAppStore((s) => s.updateSampleType);

  useEffect(() => {
    if (!open) return;
    const handler = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("mousedown", handler);
    return () => document.removeEventListener("mousedown", handler);
  }, [open]);

  const handleSelect = useCallback((type: string) => {
    updateSampleType(sample.id, type);
    setOpen(false);
  }, [sample.id, updateSampleType]);

  const typeLabel = sample.sample_type === "loop" ? "Loop" : sample.sample_type === "oneshot" ? "Oneshot" : null;

  return (
    <div ref={ref} className="relative" onClick={(e) => e.stopPropagation()}>
      <div
        className="cursor-pointer select-none text-center"
        onClick={() => setOpen(!open)}
      >
        {typeLabel ? (
          <span className="text-[11px] px-1.5 py-0.5 rounded-full font-medium"
            style={{
              background: sample.sample_type === "loop" ? "rgba(107,159,219,0.1)" : "rgba(154,127,194,0.1)",
              color: sample.sample_type === "loop" ? "var(--color-tag-loop)" : "var(--color-tag-shot)",
            }}>
            {typeLabel}
          </span>
        ) : (
          <span className="text-[11px]" style={{ color: "var(--color-text-2)", opacity: 0.4 }}>—</span>
        )}
      </div>
      {open && (
        <div className="absolute z-50 py-1 rounded-md shadow-lg"
          style={{
            top: "100%", left: "50%", transform: "translateX(-50%)",
            background: "var(--color-bg-1)", border: "1px solid var(--color-border)",
            minWidth: "64px",
          }}>
          {(["loop", "oneshot"] as const).map((type) => (
            <button key={type}
              className="block w-full px-3 py-1 text-[11px] text-left transition-colors"
              style={{ color: type === "loop" ? "var(--color-tag-loop)" : "var(--color-tag-shot)" }}
              onMouseEnter={(e) => { e.currentTarget.style.background = "var(--color-bg-hover)"; }}
              onMouseLeave={(e) => { e.currentTarget.style.background = "transparent"; }}
              onClick={() => handleSelect(type)}>
              {type === "loop" ? "Loop" : "Oneshot"}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

function SampleRow({ sample, isSelected, isPlaying, isMissing, onSelect, onToggleFavorite, dragIconPath }: {
  sample: Sample; isSelected: boolean; isPlaying: boolean; isMissing: boolean;
  onSelect: () => void; onToggleFavorite: () => void; dragIconPath: string;
}) {
  const { activeTagFilters, toggleTagFilter } = useAppStore();
  const displayTags = sample.tags
    .filter((t) => t.category === "instrument" || t.category === "genre" || t.category === "custom")
    .map((t) => ({ category: t.category, value: t.value }));
  const isTagActive = (tag: { category: string; value: string }) =>
    activeTagFilters.some((f) => f.category === tag.category && f.value === tag.value);
  const stemName = sample.name.replace(/\.(wav|mp3|aiff?|flac|ogg|m4a)$/i, "");
  const dragStateRef = useRef<{ dragging: boolean; dragReady: boolean } | null>(null);

  const handleRowMouseDown = useCallback((e: React.MouseEvent) => {
    if ((e.target as HTMLElement).closest("button")) return;

    const startX = e.clientX;
    const startY = e.clientY;
    const state = { dragging: false, dragReady: false };
    dragStateRef.current = state;

    const timer = window.setTimeout(() => { state.dragReady = true; }, 200);

    const cleanup = () => {
      clearTimeout(timer);
      dragStateRef.current = null;
      window.removeEventListener("mousemove", onMove);
      window.removeEventListener("mouseup", onUp);
    };

    const onMove = async (ev: MouseEvent) => {
      if (state.dragging || !state.dragReady) return;
      const dx = ev.clientX - startX;
      const dy = ev.clientY - startY;
      if (dx * dx + dy * dy >= 25) {
        state.dragging = true;
        cleanup();
        if (!dragIconPath) return;
        try { await startDrag({ item: [sample.path], icon: dragIconPath }); }
        catch (err) { console.warn("Drag failed:", err); }
      }
    };

    const onUp = () => {
      const wasDragging = state.dragging;
      cleanup();
      if (!wasDragging) onSelect();
    };

    window.addEventListener("mousemove", onMove);
    window.addEventListener("mouseup", onUp);
  }, [sample.path, dragIconPath, onSelect]);

  return (
    <div className="flex items-center gap-4 cursor-default transition-colors duration-75"
      style={{
        height: "60px",
        background: isSelected ? "var(--color-accent-dim)" : "transparent",
        borderBottom: "1px solid var(--color-border-subtle)",
        WebkitUserSelect: "none",
        opacity: isMissing ? 0.4 : 1,
      }}
      onMouseDown={handleRowMouseDown}
      onMouseEnter={(e) => { if (!isSelected) e.currentTarget.style.background = "var(--color-bg-hover)"; }}
      onMouseLeave={(e) => { if (!isSelected) e.currentTarget.style.background = "transparent"; }}>

      {/* Drag handle / Play indicator */}
      <div className="w-4 shrink-0 flex items-center justify-center" style={{ marginLeft: "2px" }}>
        {isPlaying ? (
          <div className="flex gap-px items-end" style={{ height: "12px" }}>
            {[0, 1, 2].map((i) => (
              <div key={i} className="w-[2px] rounded-full"
                style={{
                  background: "var(--color-text-0)",
                  animation: `eq-bar ${0.5 + i * 0.15}s ease-in-out infinite alternate`,
                  animationDelay: `${i * 0.1}s`,
                }} />
            ))}
          </div>
        ) : (
          <svg width="8" height="8" viewBox="0 0 24 24" fill="currentColor" style={{ color: "var(--color-text-2)", opacity: 0.4 }}>
            <circle cx="8" cy="6" r="2.5" /><circle cx="16" cy="6" r="2.5" />
            <circle cx="8" cy="12" r="2.5" /><circle cx="16" cy="12" r="2.5" />
            <circle cx="8" cy="18" r="2.5" /><circle cx="16" cy="18" r="2.5" />
          </svg>
        )}
      </div>

      {/* Name + Tags (2-row) */}
      <div className="flex-1 min-w-0 flex flex-col justify-center" style={{ gap: "2px" }}>
        <span className="text-[13px] truncate flex items-center gap-1.5"
          style={{ color: isSelected ? "var(--color-text-0)" : "var(--color-text-1)", fontWeight: isSelected ? 600 : 400 }}
          title={sample.name}>
          {stemName}
          {isMissing && (
            <span className="text-[9px] px-1.5 py-0.5 rounded-full shrink-0" style={{ background: "rgba(238,85,85,0.15)", color: "#e55" }}>
              Missing
            </span>
          )}
        </span>
        {displayTags.length > 0 && (
          <span className="truncate flex items-center" style={{ fontSize: "11px", lineHeight: "1.2", gap: "2px" }}>
            {displayTags.map((tag, i) => (
              <span key={`${tag.category}-${tag.value}`} className="flex items-center" style={{ gap: "2px" }}>
                {i > 0 && <span style={{ color: "#6b6b7b" }}>{" \u00B7 "}</span>}
                <span
                  onClick={(e) => { e.stopPropagation(); toggleTagFilter(tag.category, tag.value); }}
                  onMouseDown={(e) => e.stopPropagation()}
                  style={{
                    cursor: "pointer",
                    color: isTagActive(tag) ? "var(--color-text-0)" : "#6b6b7b",
                    fontWeight: isTagActive(tag) ? 600 : 400,
                    whiteSpace: "nowrap",
                  }}
                  onMouseEnter={(e) => { if (!isTagActive(tag)) e.currentTarget.style.color = "var(--color-text-1)"; }}
                  onMouseLeave={(e) => { if (!isTagActive(tag)) e.currentTarget.style.color = "#6b6b7b"; }}
                >
                  {tag.value}
                </span>
              </span>
            ))}
          </span>
        )}
      </div>

      {/* BPM */}
      <div className="w-14 shrink-0 text-right">
        {sample.bpm && (
          <span className="text-[11px] tabular-nums" style={{ color: "var(--color-text-2)" }}>
            {Math.round(sample.bpm)}
          </span>
        )}
      </div>

      {/* Key */}
      <div className="w-14 shrink-0 text-center">
        {sample.key_note && (
          <span className="text-[11px] font-medium" style={{ color: "var(--color-text-1)" }}>
            {sample.key_note}
          </span>
        )}
      </div>

      {/* Type (clickable dropdown) */}
      <div className="w-14 shrink-0">
        <TypeDropdown sample={sample} />
      </div>

      {/* Time */}
      <div className="w-14 shrink-0 text-right">
        {sample.duration != null && (
          <span className="text-[11px] tabular-nums" style={{ color: "var(--color-text-2)" }}>
            {formatDuration(sample.duration)}
          </span>
        )}
      </div>

      {/* Favorite */}
      <button className="w-8 h-8 shrink-0 flex items-center justify-center rounded-full transition-all duration-100"
        onClick={(e) => { e.stopPropagation(); onToggleFavorite(); }}
        style={{ color: sample.is_favorite ? "var(--color-fav)" : "var(--color-text-2)", opacity: sample.is_favorite ? 1 : 0.3 }}
        onMouseEnter={(e) => { e.currentTarget.style.opacity = "1"; }}
        onMouseLeave={(e) => { if (!sample.is_favorite) e.currentTarget.style.opacity = "0.3"; }}>
        <svg width="14" height="14" viewBox="0 0 24 24" fill={sample.is_favorite ? "currentColor" : "none"} stroke="currentColor" strokeWidth="2">
          <polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2" />
        </svg>
      </button>

      {/* Kebab menu */}
      <RowMenu sample={sample} />
    </div>
  );
}

function SortIndicator({ column, filters }: { column: string; filters: { sort_by?: string; sort_order?: string } }) {
  if (filters.sort_by !== column) return null;
  return (
    <span className="ml-0.5 text-[11px]" style={{ color: "var(--color-text-1)" }}>
      {filters.sort_order === "desc" ? "\u25BC" : "\u25B2"}
    </span>
  );
}

export function FileList() {
  const { selectedSample, selectSample, toggleFavorite, filters, setFilters, getFilteredSamples, missingIds } = useAppStore();
  const samples = getFilteredSamples();
  const { currentSample, isPlaying, play, pause, seekTo } = useAudioStore();
  const parentRef = useRef<HTMLDivElement>(null);
  const listRef = useRef<HTMLDivElement>(null);
  const [dragIconPath, setDragIconPath] = useState("");

  useEffect(() => {
    invoke<string>("get_drag_icon_path").then(setDragIconPath).catch(() => {});
  }, []);

  const virtualizer = useVirtualizer({
    count: samples.length,
    getScrollElement: () => parentRef.current,
    estimateSize: () => 60,
    overscan: 15,
  });

  const handleSort = useCallback((column: string) => {
    if (filters.sort_by === column) {
      if (filters.sort_order === "asc") {
        setFilters({ sort_by: column, sort_order: "desc" });
      } else {
        setFilters({ sort_by: undefined, sort_order: undefined });
      }
    } else {
      setFilters({ sort_by: column, sort_order: "asc" });
    }
  }, [filters.sort_by, filters.sort_order, setFilters]);

  // Play sample on select
  const handleSelectSample = useCallback((sample: Sample) => {
    if (selectedSample?.id === sample.id && isPlaying && currentSample?.id === sample.id) {
      pause();
    } else {
      selectSample(sample);
      play(sample);
    }
  }, [selectedSample, isPlaying, currentSample, selectSample, play, pause]);

  // Keyboard navigation
  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement) return;
      if (samples.length === 0) return;

      const currentIdx = selectedSample ? samples.findIndex((s) => s.id === selectedSample.id) : -1;
      let newIdx = currentIdx;

      if (e.key === "ArrowDown") {
        e.preventDefault();
        newIdx = Math.min(currentIdx + 1, samples.length - 1);
      } else if (e.key === "ArrowUp") {
        e.preventDefault();
        newIdx = Math.max(currentIdx - 1, 0);
      } else if (e.key === "ArrowLeft" && selectedSample) {
        e.preventDefault();
        seekTo(0);
        return;
      } else if (e.key === "ArrowRight" && selectedSample) {
        e.preventDefault();
        seekTo(0.5);
        return;
      } else if (e.key === " " && selectedSample) {
        e.preventDefault();
        if (isPlaying && currentSample?.id === selectedSample.id) {
          pause();
        } else {
          play(selectedSample);
        }
        return;
      } else {
        return;
      }

      if (newIdx !== currentIdx && newIdx >= 0) {
        const sample = samples[newIdx];
        selectSample(sample);
        play(sample);
        virtualizer.scrollToIndex(newIdx, { align: "auto" });
      }
    };

    window.addEventListener("keydown", handler);
    return () => window.removeEventListener("keydown", handler);
  }, [samples, selectedSample, isPlaying, currentSample, selectSample, play, pause, seekTo, virtualizer]);

  return (
    <div className="flex flex-col flex-1 min-h-0 overflow-hidden" style={{ background: "var(--color-bg-0)" }}>
      {/* Column headers */}
      <div className="flex items-center gap-4 shrink-0 text-[11px] font-medium uppercase"
        style={{ height: "32px", background: "var(--color-bg-1)", borderBottom: "1px solid var(--color-border)", color: "#666", letterSpacing: "0.1em" }}>
        <div className="w-4 shrink-0" />
        <div className="flex-1 cursor-pointer select-none" onClick={() => handleSort("name")}>
          Name<SortIndicator column="name" filters={filters} />
        </div>
        <div className="w-14 shrink-0 text-right cursor-pointer select-none" onClick={() => handleSort("bpm")}>
          BPM<SortIndicator column="bpm" filters={filters} />
        </div>
        <div className="w-14 shrink-0 text-center cursor-pointer select-none" onClick={() => handleSort("key_note")}>
          Key<SortIndicator column="key_note" filters={filters} />
        </div>
        <div className="w-14 shrink-0 text-center cursor-pointer select-none" onClick={() => handleSort("sample_type")}>
          Type<SortIndicator column="sample_type" filters={filters} />
        </div>
        <div className="w-14 shrink-0 text-right">Time</div>
        <div className="w-8 shrink-0" />
        <div className="w-8 shrink-0" />
      </div>

      {/* Empty state */}
      {samples.length === 0 && (
        <div className="flex-1 flex flex-col items-center justify-center gap-3">
          <div className="w-14 h-14 rounded-2xl flex items-center justify-center"
            style={{ background: "var(--color-bg-2)" }}>
            <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor"
              strokeWidth="1.5" style={{ color: "var(--color-text-2)" }}>
              <path d="M9 18V5l12-2v13" />
              <circle cx="6" cy="18" r="3" /><circle cx="18" cy="16" r="3" />
            </svg>
          </div>
          <p className="text-xs font-medium" style={{ color: "var(--color-text-1)" }}>No samples yet</p>
          <p className="text-[11px]" style={{ color: "var(--color-text-2)" }}>
            Click + to add a sample folder
          </p>
        </div>
      )}

      {/* Virtual list */}
      {samples.length > 0 && (
        <div ref={parentRef} className="flex-1 overflow-y-auto overflow-x-hidden" tabIndex={0}
          style={{ contain: "strict", outline: "none" }}>
          <div ref={listRef}
            style={{ height: `${virtualizer.getTotalSize()}px`, width: "100%", position: "relative" }}>
            {virtualizer.getVirtualItems().map((vi) => {
              const sample = samples[vi.index];
              return (
                <div key={vi.key}
                  style={{ position: "absolute", top: 0, left: 0, width: "100%", height: `${vi.size}px`, transform: `translateY(${vi.start}px)` }}>
                  <SampleRow
                    sample={sample}
                    isSelected={selectedSample?.id === sample.id}
                    isPlaying={isPlaying && currentSample?.id === sample.id}
                    isMissing={missingIds.has(sample.id)}
                    onSelect={() => handleSelectSample(sample)}
                    onToggleFavorite={() => toggleFavorite(sample.id)}
                    dragIconPath={dragIconPath} />
                </div>
              );
            })}
          </div>
        </div>
      )}

    </div>
  );
}

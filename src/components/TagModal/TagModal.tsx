import { useState, useCallback, useRef, useEffect } from "react";
import { createPortal } from "react-dom";
import {
  INSTRUMENT_CATEGORIES,
  GENRE_CATEGORIES,
  ambiguousTags,
  instrumentTagParents,
  genreTagParents,
  normalizeTag,
} from "../../constants/tags";
import type { Sample } from "../../types";

type TabType = "instruments" | "genres";

interface SelectedTags {
  instruments: string[];
  genres: string[];
  custom: string[];
}

export function TagModal({
  sample,
  onSave,
  onClose,
}: {
  sample: Sample;
  onSave: (tags: [string, string][]) => void;
  onClose: () => void;
}) {
  const [activeTab, setActiveTab] = useState<TabType>("instruments");
  const [selectedCategory, setSelectedCategory] = useState(0);
  const [customInput, setCustomInput] = useState("");
  const [parentOverrides, setParentOverrides] = useState<Map<string, string>>(new Map());
  const customInputRef = useRef<HTMLInputElement>(null);
  const overlayRef = useRef<HTMLDivElement>(null);

  // Initialize from existing tags (deduplicate)
  const [selected, setSelected] = useState<SelectedTags>(() => {
    const instruments = [...new Set(sample.tags
      .filter((t) => t.category === "instrument" && !t.is_auto)
      .map((t) => t.value))];
    const genres = [...new Set(sample.tags
      .filter((t) => t.category === "genre" && !t.is_auto)
      .map((t) => t.value))];
    const custom = [...new Set(sample.tags
      .filter((t) => t.category === "custom")
      .map((t) => t.value))];
    return { instruments, genres, custom };
  });

  // Reset category index when switching tabs
  useEffect(() => {
    setSelectedCategory(0);
  }, [activeTab]);

  const categories =
    activeTab === "instruments" ? INSTRUMENT_CATEGORIES : GENRE_CATEGORIES;
  const currentCategory = categories[selectedCategory];

  const toggleTag = useCallback(
    (tag: string) => {
      const key = activeTab;
      setSelected((prev) => {
        const list = prev[key];
        const adding = !list.includes(tag);
        if (adding && ambiguousTags.has(tag)) {
          setParentOverrides((prev) => {
            const next = new Map(prev);
            next.set(`${key}:${tag}`, currentCategory.name);
            return next;
          });
        }
        return {
          ...prev,
          [key]: adding
            ? [...list, tag]
            : list.filter((t) => t !== tag),
        };
      });
    },
    [activeTab, currentCategory]
  );

  const addCustomTag = useCallback(() => {
    const raw = customInput.trim();
    if (!raw) return;
    const tag = normalizeTag(raw);
    setSelected((prev) => {
      if (prev.custom.includes(tag)) return prev;
      return { ...prev, custom: [...prev.custom, tag] };
    });
    setCustomInput("");
  }, [customInput]);

  const removeTag = useCallback((category: keyof SelectedTags, tag: string) => {
    setSelected((prev) => ({
      ...prev,
      [category]: prev[category].filter((t) => t !== tag),
    }));
  }, []);

  const handleSave = useCallback(() => {
    const tags: [string, string][] = [
      ...selected.instruments.map((t) => ["instrument", t] as [string, string]),
      ...selected.genres.map((t) => ["genre", t] as [string, string]),
      ...selected.custom.map((t) => ["custom", t] as [string, string]),
    ];

    const addedValues = new Set(tags.map(([cat, val]) => `${cat}:${val}`));

    for (const tag of selected.instruments) {
      const parent =
        instrumentTagParents.get(tag) ??
        parentOverrides.get(`instruments:${tag}`);
      if (parent && !addedValues.has(`instrument:${parent}`)) {
        tags.push(["instrument", parent]);
        addedValues.add(`instrument:${parent}`);
      }
    }

    for (const tag of selected.genres) {
      const parent =
        genreTagParents.get(tag) ??
        parentOverrides.get(`genres:${tag}`);
      if (parent && !addedValues.has(`genre:${parent}`)) {
        tags.push(["genre", parent]);
        addedValues.add(`genre:${parent}`);
      }
    }

    // Deduplicate tags
    const seen = new Set<string>();
    const uniqueTags = tags.filter(([cat, val]) => {
      const key = `${cat}:${val}`;
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    });
    onSave(uniqueTags);
  }, [selected, parentOverrides, onSave]);

  const allSelectedTags = [
    ...selected.instruments.map((t) => ({ category: "instruments" as const, value: t })),
    ...selected.genres.map((t) => ({ category: "genres" as const, value: t })),
    ...selected.custom.map((t) => ({ category: "custom" as const, value: t })),
  ];

  return createPortal(
    <div
      ref={overlayRef}
      className="fixed inset-0 flex items-center justify-center"
      style={{ background: "rgba(0,0,0,0.6)", zIndex: 10000 }}
      onClick={(e) => {
        if (e.target === overlayRef.current) onClose();
      }}
    >
      <div
        className="flex flex-col rounded-xl shadow-2xl"
        style={{
          width: "560px",
          maxHeight: "520px",
          background: "var(--color-bg-1)",
          border: "1px solid var(--color-border)",
        }}
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div
          className="flex items-center justify-between px-4 shrink-0"
          style={{
            height: "44px",
            borderBottom: "1px solid var(--color-border-subtle)",
          }}
        >
          <span
            className="text-[12px] font-semibold truncate"
            style={{ color: "var(--color-text-0)" }}
          >
            Add Tags — {sample.name}
          </span>
          <button
            className="w-6 h-6 flex items-center justify-center rounded-full"
            style={{ color: "var(--color-text-2)" }}
            onClick={onClose}
            onMouseEnter={(e) => {
              e.currentTarget.style.background = "var(--color-bg-3)";
            }}
            onMouseLeave={(e) => {
              e.currentTarget.style.background = "transparent";
            }}
          >
            <svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5">
              <path d="M18 6L6 18M6 6l12 12" />
            </svg>
          </button>
        </div>

        {/* Tabs */}
        <div
          className="flex gap-0 shrink-0"
          style={{ borderBottom: "1px solid var(--color-border-subtle)" }}
        >
          {(["instruments", "genres"] as TabType[]).map((tab) => (
            <button
              key={tab}
              className="flex-1 text-[11px] font-medium py-2 transition-colors"
              style={{
                color:
                  activeTab === tab
                    ? "var(--color-text-0)"
                    : "var(--color-text-2)",
                borderBottom:
                  activeTab === tab
                    ? "2px solid var(--color-text-0)"
                    : "2px solid transparent",
              }}
              onClick={() => setActiveTab(tab)}
            >
              {tab === "instruments" ? "Instruments" : "Genres"}
            </button>
          ))}
        </div>

        {/* 2-pane browser */}
        <div className="flex flex-1 min-h-0" style={{ height: "260px" }}>
          {/* Left: categories */}
          <div
            className="w-[160px] shrink-0 overflow-y-auto py-1"
            style={{ borderRight: "1px solid var(--color-border-subtle)" }}
          >
            {categories.map((cat, i) => (
              <button
                key={cat.name}
                className="w-full text-left px-3 py-1.5 text-[11px] transition-colors"
                style={{
                  color:
                    selectedCategory === i
                      ? "var(--color-text-0)"
                      : "var(--color-text-2)",
                  background:
                    selectedCategory === i
                      ? "var(--color-bg-hover)"
                      : "transparent",
                  fontWeight: selectedCategory === i ? 600 : 400,
                }}
                onClick={() => setSelectedCategory(i)}
                onMouseEnter={(e) => {
                  if (selectedCategory !== i)
                    e.currentTarget.style.background = "var(--color-bg-hover)";
                }}
                onMouseLeave={(e) => {
                  if (selectedCategory !== i)
                    e.currentTarget.style.background = "transparent";
                }}
              >
                {cat.name}
              </button>
            ))}
          </div>

          {/* Right: tags */}
          <div className="flex-1 overflow-y-auto p-3">
            <div className="flex flex-wrap gap-1.5">
              {currentCategory?.tags.map((tag) => {
                const isSelected = selected[activeTab].includes(tag);
                const accentColor =
                  activeTab === "instruments"
                    ? "var(--color-tag-instrument)"
                    : "var(--color-tag-genre)";
                return (
                  <button
                    key={tag}
                    className="px-2.5 py-1 rounded-full text-[10px] font-medium transition-all"
                    style={{
                      background: isSelected
                        ? accentColor
                        : "var(--color-bg-2)",
                      color: isSelected
                        ? "#fff"
                        : "var(--color-text-2)",
                      border: isSelected
                        ? `1px solid ${accentColor}`
                        : "1px solid var(--color-border-subtle)",
                    }}
                    onClick={() => toggleTag(tag)}
                  >
                    {tag}
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        {/* Custom tag input */}
        <div
          className="flex items-center gap-2 px-4 shrink-0"
          style={{
            height: "40px",
            borderTop: "1px solid var(--color-border-subtle)",
          }}
        >
          <input
            ref={customInputRef}
            className="flex-1 text-[11px] px-2.5 py-1.5 rounded-md outline-none"
            style={{
              background: "var(--color-bg-2)",
              color: "var(--color-text-0)",
              border: "1px solid var(--color-border-subtle)",
            }}
            placeholder="Add custom tag..."
            value={customInput}
            onChange={(e) => setCustomInput(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                e.preventDefault();
                addCustomTag();
              }
            }}
          />
          <button
            className="text-[10px] font-medium px-2.5 py-1.5 rounded-md transition-colors"
            style={{
              background: "var(--color-bg-2)",
              color: "var(--color-text-1)",
              border: "1px solid var(--color-border-subtle)",
            }}
            onClick={addCustomTag}
            onMouseEnter={(e) => {
              e.currentTarget.style.background = "var(--color-bg-3)";
            }}
            onMouseLeave={(e) => {
              e.currentTarget.style.background = "var(--color-bg-2)";
            }}
          >
            Add
          </button>
        </div>

        {/* Selected tags display */}
        {allSelectedTags.length > 0 && (
          <div
            className="px-4 py-2 shrink-0 overflow-y-auto"
            style={{
              borderTop: "1px solid var(--color-border-subtle)",
              maxHeight: "72px",
            }}
          >
            <div className="flex flex-wrap gap-1">
              {allSelectedTags.map(({ category, value }) => {
                const color =
                  category === "instruments"
                    ? "var(--color-tag-instrument)"
                    : category === "genres"
                      ? "var(--color-tag-genre)"
                      : "var(--color-tag-custom)";
                return (
                  <span
                    key={`${category}-${value}`}
                    className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[9px] font-medium"
                    style={{
                      background: `color-mix(in srgb, ${color} 15%, transparent)`,
                      color,
                    }}
                  >
                    {value}
                    <button
                      className="w-3 h-3 flex items-center justify-center rounded-full hover:opacity-80"
                      onClick={() => removeTag(category, value)}
                    >
                      <svg width="6" height="6" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3">
                        <path d="M18 6L6 18M6 6l12 12" />
                      </svg>
                    </button>
                  </span>
                );
              })}
            </div>
          </div>
        )}

        {/* Footer */}
        <div
          className="flex items-center justify-end gap-2 px-4 shrink-0"
          style={{
            height: "48px",
            borderTop: "1px solid var(--color-border-subtle)",
          }}
        >
          <button
            className="text-[11px] font-medium px-4 py-1.5 rounded-md transition-colors"
            style={{
              color: "var(--color-text-1)",
              background: "var(--color-bg-2)",
            }}
            onClick={onClose}
            onMouseEnter={(e) => {
              e.currentTarget.style.background = "var(--color-bg-3)";
            }}
            onMouseLeave={(e) => {
              e.currentTarget.style.background = "var(--color-bg-2)";
            }}
          >
            Cancel
          </button>
          <button
            className="text-[11px] font-medium px-4 py-1.5 rounded-md transition-colors"
            style={{
              background: "var(--color-text-0)",
              color: "var(--color-bg-0)",
            }}
            onClick={handleSave}
            onMouseEnter={(e) => {
              e.currentTarget.style.opacity = "0.85";
            }}
            onMouseLeave={(e) => {
              e.currentTarget.style.opacity = "1";
            }}
          >
            Save
          </button>
        </div>
      </div>
    </div>,
    document.body
  );
}

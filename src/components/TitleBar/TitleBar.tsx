import { useState, useCallback, useRef, useEffect } from "react";
import { open } from "@tauri-apps/plugin-dialog";
import { getCurrentWindow } from "@tauri-apps/api/window";
import { useAppStore } from "../../store/useAppStore";

const isMac = navigator.userAgent.includes("Macintosh");

function formatEta(ms: number): string {
  const sec = Math.ceil(ms / 1000);
  if (sec < 60) return `${sec}s`;
  const min = Math.floor(sec / 60);
  const remSec = sec % 60;
  return remSec > 0 ? `${min}m ${remSec}s` : `${min}m`;
}

export function TitleBar() {
  const { scanDirectory, isScanning, scanProgress, scanStartTime, totalCount, deleteAllSamples } = useAppStore();
  const [menuOpen, setMenuOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!menuOpen) return;
    const handleClick = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setMenuOpen(false);
      }
    };
    document.addEventListener("mousedown", handleClick);
    return () => document.removeEventListener("mousedown", handleClick);
  }, [menuOpen]);

  const handleAddLibrary = async () => {
    const selected = await open({
      directory: true,
      multiple: false,
      title: "Select sample folder",
    });
    if (selected && typeof selected === "string") {
      await scanDirectory(selected);
    }
  };

  const handleDragStart = useCallback((e: React.MouseEvent) => {
    // Don't drag if clicking on interactive elements
    if ((e.target as HTMLElement).closest("input, button, [data-no-drag]")) return;
    e.preventDefault();
    getCurrentWindow().startDragging();
  }, []);

  return (
    <div className="flex items-center px-6 shrink-0"
      style={{ height: "40px", background: "var(--color-bg-1)", borderBottom: "1px solid var(--color-border)", paddingLeft: "16px" }}
      onMouseDown={handleDragStart}>
      {/* macOS traffic light area spacer */}
      {isMac && <div className="w-[78px] shrink-0" />}

      {/* App name */}
      <span className="text-sm font-semibold tracking-wide shrink-0 flex items-center h-9"
        style={{ color: "var(--color-text-0)" }}>
        Cratelog
      </span>

      <div className="flex-1" />

      {/* Sample count / Scan progress */}
      {isScanning ? (
        <div className="flex items-center gap-2 mr-1">
          <div className="w-24 h-1.5 rounded-full overflow-hidden" style={{ background: "var(--color-bg-3)" }}>
            {scanProgress && scanProgress.total > 0 ? (
              <div
                className="h-full rounded-full transition-all duration-200"
                style={{
                  width: `${Math.round((scanProgress.processed / scanProgress.total) * 100)}%`,
                  background: "var(--color-text-2)",
                }}
              />
            ) : (
              <div
                className="h-full rounded-full animate-pulse"
                style={{ width: "100%", background: "var(--color-text-2)", opacity: 0.4 }}
              />
            )}
          </div>
          <span className="text-[11px] tabular-nums whitespace-nowrap" style={{ color: "var(--color-text-2)" }}>
            {scanProgress && scanProgress.total > 0 ? (
              <>
                {scanProgress.processed} / {scanProgress.total}
                {scanStartTime && scanProgress.processed > 0 && (() => {
                  const elapsed = Date.now() - scanStartTime;
                  const rate = scanProgress.processed / elapsed;
                  const remaining = (scanProgress.total - scanProgress.processed) / rate;
                  return remaining > 1000 ? ` — ${formatEta(remaining)}` : "";
                })()}
              </>
            ) : "Scanning..."}
          </span>
        </div>
      ) : (
        <span className="text-[11px] tabular-nums mr-1" style={{ color: "var(--color-text-2)" }}>
          {totalCount} samples
        </span>
      )}

      {/* Add button */}
      <button onClick={handleAddLibrary} disabled={isScanning}
        className="flex items-center justify-center w-9 h-9 rounded-full transition-all duration-150"
        style={{
          background: isScanning ? "var(--color-bg-3)" : "var(--color-bg-2)",
          color: isScanning ? "var(--color-text-2)" : "var(--color-text-1)",
          cursor: isScanning ? "not-allowed" : "pointer",
        }}
        onMouseEnter={(e) => { if (!isScanning) { e.currentTarget.style.background = "var(--color-bg-3)"; e.currentTarget.style.color = "var(--color-text-0)"; } }}
        onMouseLeave={(e) => { if (!isScanning) { e.currentTarget.style.background = "var(--color-bg-2)"; e.currentTarget.style.color = "var(--color-text-1)"; } }}
        title="Add library folder">
        {isScanning ? (
          <svg className="animate-spin" width="18" height="18" viewBox="0 0 24 24" fill="none">
            <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="3" />
            <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" />
          </svg>
        ) : (
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5">
            <path d="M12 5v14M5 12h14" />
          </svg>
        )}
      </button>

      {/* Debug menu */}
      <div ref={menuRef} className="relative ml-1">
        <button
          onClick={() => setMenuOpen((v) => !v)}
          className="flex items-center justify-center w-9 h-9 rounded-full transition-all duration-150"
          style={{
            background: menuOpen ? "var(--color-bg-3)" : "var(--color-bg-2)",
            color: "var(--color-text-2)",
          }}
          onMouseEnter={(e) => { e.currentTarget.style.background = "var(--color-bg-3)"; }}
          onMouseLeave={(e) => { if (!menuOpen) e.currentTarget.style.background = "var(--color-bg-2)"; }}
          title="Debug menu"
        >
          <svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor">
            <circle cx="12" cy="5" r="2" />
            <circle cx="12" cy="12" r="2" />
            <circle cx="12" cy="19" r="2" />
          </svg>
        </button>
        {menuOpen && (
          <div
            className="absolute right-0 top-full mt-1 py-1 rounded-lg shadow-lg z-50"
            style={{
              background: "var(--color-bg-1)",
              border: "1px solid var(--color-border)",
              minWidth: "180px",
            }}
          >
            <button
              className="w-full text-left px-3 py-1.5 text-[11px] transition-colors"
              style={{ color: "var(--color-text-1)" }}
              onMouseEnter={(e) => { e.currentTarget.style.background = "var(--color-bg-hover)"; }}
              onMouseLeave={(e) => { e.currentTarget.style.background = "transparent"; }}
              onClick={async () => {
                if (window.confirm("Delete all samples? This cannot be undone.")) {
                  await deleteAllSamples();
                }
                setMenuOpen(false);
              }}
            >
              Delete All Samples
            </button>
          </div>
        )}
      </div>
    </div>
  );
}

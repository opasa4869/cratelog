import { useEffect } from "react";
import { TitleBar } from "./components/TitleBar/TitleBar";
import { FilterBar, ActiveTagBar } from "./components/FilterBar/FilterBar";
import { FileList } from "./components/FileList/FileList";
import { AudioPlayer } from "./components/AudioPlayer/AudioPlayer";
import { useAppStore } from "./store/useAppStore";
import "./index.css";

function App() {
  const { loadSamples, loadTagCounts } = useAppStore();

  useEffect(() => {
    loadSamples();
    loadTagCounts();
  }, []);

  return (
    <div className="flex flex-col" style={{ width: "100vw", height: "100vh", overflow: "hidden", background: "var(--color-bg-0)" }}>
      <TitleBar />
      <FilterBar />
      <ActiveTagBar />
      <div className="flex flex-col flex-1 min-h-0">
        <FileList />
      </div>
      <AudioPlayer />
    </div>
  );
}

export default App;

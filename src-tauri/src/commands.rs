use std::sync::Mutex;
use std::process::Command;
use tauri::{AppHandle, Emitter, State};
use rusqlite::Connection;
use crate::database;
use crate::scanner;
use crate::models::{Sample, SampleFilters, TagCount};

pub struct DbState(pub Mutex<Connection>);
pub struct DragIconPath(pub String);

#[tauri::command]
pub async fn scan_directory(
    path: String,
    db: State<'_, DbState>,
    app: AppHandle,
) -> Result<usize, String> {
    // Phase 1: Quickly enumerate audio file paths (directory traversal only, no metadata)
    let paths = scanner::find_audio_files(&path);
    let total = paths.len();

    // Emit initial progress immediately so the UI can show the progress bar right away
    let _ = app.emit("scan-progress", serde_json::json!({ "total": total, "processed": 0 }));

    let conn = db.0.lock().map_err(|e| e.to_string())?;
    let mut count = 0;

    // Phase 2: Process each file one by one (reads metadata + upserts to DB)
    for (i, file_path) in paths.iter().enumerate() {
        if let Ok(sample) = scanner::process_file(file_path) {
            if database::upsert_sample(&conn, &sample).is_ok() {
                count += 1;
            }
        }
        // Emit progress every 5 files or on the last one
        if (i + 1) % 5 == 0 || i + 1 == total {
            let _ = app.emit("scan-progress", serde_json::json!({ "total": total, "processed": i + 1 }));
        }
    }

    Ok(count)
}

#[tauri::command]
pub async fn get_samples(
    filters: SampleFilters,
    db: State<'_, DbState>,
) -> Result<Vec<Sample>, String> {
    let conn = db.0.lock().map_err(|e| e.to_string())?;
    database::get_samples(&conn, &filters).map_err(|e| e.to_string())
}

#[tauri::command]
pub async fn get_tag_counts(
    db: State<'_, DbState>,
) -> Result<Vec<TagCount>, String> {
    let conn = db.0.lock().map_err(|e| e.to_string())?;
    let mut counts = database::get_tag_counts(&conn).map_err(|e| e.to_string())?;
    let key_counts = database::get_key_counts(&conn).map_err(|e| e.to_string())?;
    counts.extend(key_counts);
    Ok(counts)
}

#[tauri::command]
pub async fn toggle_favorite(
    sample_id: i64,
    db: State<'_, DbState>,
) -> Result<bool, String> {
    let conn = db.0.lock().map_err(|e| e.to_string())?;
    database::toggle_favorite(&conn, sample_id).map_err(|e| e.to_string())
}

#[tauri::command]
pub async fn increment_play_count(
    sample_id: i64,
    db: State<'_, DbState>,
) -> Result<(), String> {
    let conn = db.0.lock().map_err(|e| e.to_string())?;
    database::increment_play_count(&conn, sample_id).map_err(|e| e.to_string())
}

#[tauri::command]
pub async fn update_waveform_cache(
    sample_id: i64,
    peaks: String,
    duration: Option<f64>,
    db: State<'_, DbState>,
) -> Result<(), String> {
    let conn = db.0.lock().map_err(|e| e.to_string())?;
    database::update_waveform_cache(&conn, sample_id, &peaks, duration).map_err(|e| e.to_string())
}

#[tauri::command]
pub async fn update_sample_tags(
    sample_id: i64,
    tags: Vec<(String, String)>,
    db: State<'_, DbState>,
) -> Result<(), String> {
    let conn = db.0.lock().map_err(|e| e.to_string())?;
    database::update_sample_tags(&conn, sample_id, tags).map_err(|e| e.to_string())
}

#[tauri::command]
pub async fn update_sample_type(
    sample_id: i64,
    sample_type: Option<String>,
    db: State<'_, DbState>,
) -> Result<(), String> {
    let conn = db.0.lock().map_err(|e| e.to_string())?;
    database::update_sample_type(&conn, sample_id, sample_type).map_err(|e| e.to_string())
}

#[tauri::command]
pub async fn get_total_count(
    db: State<'_, DbState>,
) -> Result<i64, String> {
    let conn = db.0.lock().map_err(|e| e.to_string())?;
    database::get_total_count(&conn).map_err(|e| e.to_string())
}

#[tauri::command]
pub async fn get_drag_icon_path(state: State<'_, DragIconPath>) -> Result<String, String> {
    Ok(state.0.clone())
}

#[tauri::command]
pub async fn delete_sample(
    sample_id: i64,
    db: State<'_, DbState>,
) -> Result<(), String> {
    let conn = db.0.lock().map_err(|e| e.to_string())?;
    database::delete_sample(&conn, sample_id).map_err(|e| e.to_string())
}

#[tauri::command]
pub async fn check_missing_samples(
    db: State<'_, DbState>,
) -> Result<Vec<i64>, String> {
    let conn = db.0.lock().map_err(|e| e.to_string())?;
    let paths = database::get_all_sample_paths(&conn).map_err(|e| e.to_string())?;
    let missing: Vec<i64> = paths.into_iter()
        .filter(|(_, path)| !std::path::Path::new(path).exists())
        .map(|(id, _)| id)
        .collect();
    Ok(missing)
}

#[tauri::command]
pub async fn delete_missing_samples(
    db: State<'_, DbState>,
) -> Result<usize, String> {
    let conn = db.0.lock().map_err(|e| e.to_string())?;
    let paths = database::get_all_sample_paths(&conn).map_err(|e| e.to_string())?;
    let missing_ids: Vec<i64> = paths.into_iter()
        .filter(|(_, path)| !std::path::Path::new(path).exists())
        .map(|(id, _)| id)
        .collect();
    database::delete_samples_by_ids(&conn, &missing_ids).map_err(|e| e.to_string())
}

#[tauri::command]
pub async fn delete_all_samples(
    db: State<'_, DbState>,
) -> Result<usize, String> {
    let conn = db.0.lock().map_err(|e| e.to_string())?;
    database::delete_all_samples(&conn).map_err(|e| e.to_string())
}

#[tauri::command]
pub async fn copy_file_to_clipboard(path: String) -> Result<(), String> {
    // Use osascript to copy file to macOS clipboard as a file reference
    // This allows pasting into DAWs and Finder
    let script = format!(
        "set the clipboard to (POSIX file \"{}\")",
        path.replace("\\", "\\\\").replace("\"", "\\\"")
    );
    Command::new("osascript")
        .arg("-e")
        .arg(&script)
        .output()
        .map_err(|e| format!("Failed to copy file to clipboard: {}", e))?;
    Ok(())
}

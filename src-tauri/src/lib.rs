mod models;
mod tag_parser;
mod database;
mod scanner;
mod commands;

use std::sync::Mutex;
use tauri::Manager;
use rusqlite::Connection;
use commands::{DbState, DragIconPath};

// Embed the 32x32 app icon at compile time for use as drag icon
const DRAG_ICON_BYTES: &[u8] = include_bytes!("../icons/32x32.png");

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_opener::init())
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_fs::init())
        .plugin(tauri_plugin_drag::init())
        .setup(|app| {
            let app_data_dir = app.path().app_data_dir()
                .expect("Failed to get app data directory");
            std::fs::create_dir_all(&app_data_dir)
                .expect("Failed to create app data directory");

            // Write drag icon to app data dir (always overwrite to stay current)
            let drag_icon_path = app_data_dir.join("drag_icon.png");
            std::fs::write(&drag_icon_path, DRAG_ICON_BYTES)
                .expect("Failed to write drag icon");
            app.manage(DragIconPath(drag_icon_path.to_string_lossy().to_string()));

            let db_path = database::get_db_path(&app_data_dir);
            let conn = Connection::open(&db_path)
                .expect("Failed to open database");
            database::init_db(&conn)
                .expect("Failed to initialize database");

            app.manage(DbState(Mutex::new(conn)));

            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            commands::scan_directory,
            commands::get_samples,
            commands::get_tag_counts,
            commands::toggle_favorite,
            commands::increment_play_count,
            commands::update_waveform_cache,
            commands::update_sample_tags,
            commands::update_sample_type,
            commands::get_total_count,
            commands::copy_file_to_clipboard,
            commands::get_drag_icon_path,
            commands::delete_sample,
            commands::check_missing_samples,
            commands::delete_missing_samples,
            commands::delete_all_samples,
        ])
        .run(tauri::generate_context!())
        .expect("error while running tauri application");
}

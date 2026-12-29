#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

mod media;

use std::sync::Arc;

fn main() {
    tauri::Builder::default()
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_clipboard_manager::init())
        .plugin(tauri_plugin_opener::init())
        .manage(Arc::new(media::DownloadState::default()))
        .invoke_handler(tauri::generate_handler![
            media::environment,
            media::setup_dependencies,
            media::analyze,
            media::download,
            media::cancel_download,
            media::open_folder,
            media::open_link
        ])
        .run(tauri::generate_context!())
        .expect("Media Downloader could not start / Impossibile avviare Media Downloader");
}

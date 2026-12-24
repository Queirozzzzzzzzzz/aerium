mod config;
mod error;
mod search;
mod vault;

use vault::commands;

pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_opener::init())
        .manage(vault::VaultState::default())
        .invoke_handler(tauri::generate_handler![
            commands::open_vault,
            commands::create_vault,
            commands::list_files,
            commands::read_file,
            commands::read_files,
            commands::read_binary,
            commands::write_file,
            commands::create_file,
            commands::create_binary,
            commands::create_folder,
            commands::rename_path,
            commands::copy_file,
            commands::trash_path,
            commands::open_in_default_app,
            commands::reveal_path,
            search::search,
            config::read_config,
            config::write_config,
        ])
        .run(tauri::generate_context!())
        .expect("error while running Aerium");
}

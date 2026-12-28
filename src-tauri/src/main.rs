#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

use std::{collections::BTreeMap, fs, path::PathBuf, sync::Mutex};

use serde::{Deserialize, Serialize};
use tauri::{
    menu::{CheckMenuItem, Menu, MenuItem},
    tray::TrayIconBuilder,
    AppHandle, Emitter, Manager, WebviewUrl, WebviewWindowBuilder, Wry,
};
use tauri_plugin_dialog::{DialogExt, MessageDialogButtons};
use tauri_plugin_global_shortcut::{GlobalShortcutExt, Shortcut, ShortcutState};
use tauri_plugin_updater::UpdaterExt;

/// 全域快捷鍵：id 和名稱。其他快捷鍵（工具 1–5、離開）只在堆雪人模式的視窗裡用，由前端處理
const GLOBAL: [(&str, &str); 3] = [("build", "開關堆雪人模式"), ("clear", "清除積雪"), ("settings", "開啟設定")];
/// 要和 src/keys.js 的 DEFAULT_KEYS 一致
const DEFAULT_KEYS: [(&str, &str); 9] = [
    ("build", "Alt+Shift+B"), ("clear", "Alt+Shift+C"), ("settings", "Alt+Shift+O"),
    ("roll", "1"), ("move", "2"), ("tree", "3"), ("decorate", "4"), ("firework", "5"), ("exit", "Escape"),
];

fn default_timezone() -> String {
    "auto".into()
}

fn default_true() -> bool {
    true
}

#[derive(Serialize, Deserialize, Clone)]
#[serde(default)]
struct Settings {
    keys: BTreeMap<String, String>,
    onboarded: bool,
    #[serde(default = "default_timezone")]
    timezone: String,
    #[serde(default = "default_true")]
    new_year_enabled: bool,
}

impl Default for Settings {
    fn default() -> Self {
        Self {
            keys: BTreeMap::new(),
            onboarded: false,
            timezone: default_timezone(),
            new_year_enabled: true,
        }
    }
}

fn settings_path(app: &AppHandle) -> Option<PathBuf> {
    app.path().app_config_dir().ok().map(|d| d.join("settings.json"))
}

fn load_settings(app: &AppHandle) -> Settings {
    let mut s: Settings = settings_path(app)
        .and_then(|p| fs::read_to_string(p).ok())
        .and_then(|t| serde_json::from_str(&t).ok())
        .unwrap_or_default();
    for (id, k) in DEFAULT_KEYS {
        s.keys.entry(id.into()).or_insert_with(|| k.into());
    }
    if s.timezone.trim().is_empty() {
        s.timezone = default_timezone();
    }
    s
}

fn write_settings(app: &AppHandle, s: &Settings) -> Result<(), String> {
    let p = settings_path(app).ok_or("找不到設定資料夾")?;
    if let Some(dir) = p.parent() {
        fs::create_dir_all(dir).map_err(|e| e.to_string())?;
    }
    fs::write(p, serde_json::to_string_pretty(s).unwrap()).map_err(|e| format!("無法儲存設定：{e}"))
}

fn register_globals(app: &AppHandle, keys: &BTreeMap<String, String>) -> Result<(), String> {
    let gs = app.global_shortcut();
    let _ = gs.unregister_all();
    for (id, name) in GLOBAL {
        let Some(k) = keys.get(id).filter(|k| !k.is_empty()) else { continue };
        let sc: Shortcut = k.parse().map_err(|_| format!("「{name}」的快捷鍵 {k} 格式不對"))?;
        gs.register(sc).map_err(|_| format!("「{name}」的快捷鍵 {k} 無法使用，可能已被其他程式佔用"))?;
    }
    Ok(())
}

fn run_action(app: &AppHandle, id: &str) {
    match id {
        "build" => {
            let on = app.state::<CheckMenuItem<Wry>>().is_checked().unwrap_or(false);
            apply_build_mode(app, !on);
        }
        "clear" => {
            let _ = app.emit("clear", ());
        }
        "settings" => open_settings(app, false),
        #[cfg(debug_assertions)]
        "preview_ny" => {
            let _ = app.emit("preview-new-year", ());
        }
        _ => {}
    }
}

fn open_settings(app: &AppHandle, guide: bool) {
    if let Some(win) = app.get_webview_window("settings") {
        let _ = win.show();
        let _ = win.set_focus();
        return;
    }
    let url = if guide { "settings.html#guide" } else { "settings.html" };
    let Ok(win) = WebviewWindowBuilder::new(app, "settings", WebviewUrl::App(url.into()))
        .title("Snow Overlay 設定")
        .inner_size(480.0, 760.0)
        .resizable(true)
        .center()
        .focused(true)
        .build()
    else {
        return;
    };
    let app = app.clone();
    win.on_window_event(move |e| {
        if let tauri::WindowEvent::Destroyed = e {
            let _ = set_recording(app.clone(), false); // 錄到一半關掉視窗，全域快捷鍵要裝回去
        }
    });
}

/// 到 GitHub Release 的 latest.json 看有沒有新版；manual 是使用者自己按「檢查更新」，沒新版也要回話
fn check_update(app: AppHandle, manual: bool) {
    tauri::async_runtime::spawn(async move {
        let found = match app.updater() {
            Ok(u) => u.check().await,
            Err(e) => Err(e),
        };
        let update = match found {
            Ok(Some(update)) => update,
            Ok(None) => {
                if manual {
                    let v = app.package_info().version.to_string();
                    app.dialog().message(format!("目前已是最新版本 v{v}")).title("檢查更新").show(|_| {});
                }
                return;
            }
            Err(e) => {
                if manual {
                    app.dialog().message(format!("檢查更新失敗：{e}")).title("檢查更新").show(|_| {});
                }
                return;
            }
        };
        let notes = update.body.clone().unwrap_or_default();
        let msg = format!(
            "Snow Overlay v{} 出來了（目前 v{}）。\n\n{notes}\n\n要現在更新嗎？更新完會自動重新開啟。",
            update.version, update.current_version
        );
        let app2 = app.clone();
        app.dialog()
            .message(msg)
            .title("有新版本")
            .buttons(MessageDialogButtons::OkCancelCustom("更新".into(), "稍後".into()))
            .show(move |yes| {
                if !yes {
                    return;
                }
                tauri::async_runtime::spawn(async move {
                    match update.download_and_install(|_, _| {}, || {}).await {
                        Ok(()) => app2.restart(),
                        Err(e) => {
                            app2.dialog().message(format!("更新失敗：{e}")).title("更新").show(|_| {});
                        }
                    }
                });
            });
    });
}

#[tauri::command]
fn get_settings(state: tauri::State<Mutex<Settings>>) -> Settings {
    state.lock().unwrap().clone()
}

#[tauri::command]
fn save_settings(
    app: AppHandle,
    keys: BTreeMap<String, String>,
    timezone: Option<String>,
    new_year_enabled: Option<bool>,
) -> Result<Settings, String> {
    let state = app.state::<Mutex<Settings>>();
    let old = state.lock().unwrap().keys.clone();
    if let Err(e) = register_globals(&app, &keys) {
        let _ = register_globals(&app, &old); // 失敗就換回原本的
        return Err(e);
    }
    let s = {
        let mut s = state.lock().unwrap();
        s.keys = keys;
        if let Some(tz) = timezone {
            let trimmed = tz.trim();
            s.timezone = if trimmed.is_empty() { default_timezone() } else { trimmed.to_string() };
        }
        if let Some(enabled) = new_year_enabled {
            s.new_year_enabled = enabled;
        }
        s.clone()
    };
    write_settings(&app, &s)?;
    let _ = app.emit("settings", &s);
    Ok(s)
}

#[tauri::command]
fn is_dev() -> bool {
    cfg!(debug_assertions)
}

#[tauri::command]
fn preview_new_year(app: AppHandle) {
    #[cfg(debug_assertions)]
    {
        let _ = app.emit("preview-new-year", ());
    }
    #[cfg(not(debug_assertions))]
    let _ = app;
}

/// 設定視窗在錄新按鍵時先停用全域快捷鍵，錄完再打開
#[tauri::command]
fn set_recording(app: AppHandle, on: bool) -> Result<(), String> {
    if on {
        let _ = app.global_shortcut().unregister_all();
        Ok(())
    } else {
        let keys = app.state::<Mutex<Settings>>().lock().unwrap().keys.clone();
        register_globals(&app, &keys)
    }
}

#[tauri::command]
fn finish_guide(app: AppHandle) -> Result<(), String> {
    let s = {
        let state = app.state::<Mutex<Settings>>();
        let mut s = state.lock().unwrap();
        s.onboarded = true;
        s.clone()
    };
    write_settings(&app, &s)
}

/// 堆雪人模式：視窗接收滑鼠；平常滑鼠穿透到桌面
fn apply_build_mode(app: &AppHandle, on: bool) {
    if let Some(win) = app.get_webview_window("snow") {
        let _ = win.set_ignore_cursor_events(!on);
        if on {
            let _ = win.set_focus();
        }
        let _ = win.emit("build-mode", on);
    }
    let _ = app.state::<CheckMenuItem<Wry>>().set_checked(on);
}

#[tauri::command]
fn set_build_mode(app: AppHandle, on: bool) {
    apply_build_mode(&app, on);
}

fn main() {
    tauri::Builder::default()
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_updater::Builder::new().build())
        .plugin(
            tauri_plugin_global_shortcut::Builder::new()
                .with_handler(|app, shortcut, event| {
                    if event.state() != ShortcutState::Pressed {
                        return;
                    }
                    let keys = app.state::<Mutex<Settings>>().lock().unwrap().keys.clone();
                    for (id, _) in GLOBAL {
                        if keys.get(id).and_then(|k| k.parse::<Shortcut>().ok()).as_ref() == Some(shortcut) {
                            run_action(app, id);
                        }
                    }
                })
                .build(),
        )
        .invoke_handler(tauri::generate_handler![
            set_build_mode, get_settings, save_settings, set_recording, finish_guide, is_dev, preview_new_year
        ])
        .setup(|app| {
            let settings = load_settings(app.handle());
            let onboarded = settings.onboarded;
            if let Err(e) = register_globals(app.handle(), &settings.keys) {
                eprintln!("{e}"); // 設定視窗裡會再看到，不擋啟動
            }
            app.manage(Mutex::new(settings));

            #[cfg(target_os = "macos")]
            app.set_activation_policy(tauri::ActivationPolicy::Accessory); // 不顯示 Dock 圖示

            let win = WebviewWindowBuilder::new(app, "snow", WebviewUrl::default())
                .title("Snow Overlay")
                .transparent(true)
                .decorations(false)
                .shadow(false)
                .resizable(false)
                .always_on_top(true)
                .skip_taskbar(true)
                .focused(false)
                .visible_on_all_workspaces(true)
                .build()?;
            // 蓋住工作區（不含 Dock／工作列），雪就會積在 Dock／工作列上緣
            if let Some(monitor) = win.primary_monitor()? {
                let area = monitor.work_area();
                win.set_position(area.position)?;
                win.set_size(area.size)?;
            }
            win.set_ignore_cursor_events(true)?;

            let build = CheckMenuItem::with_id(app, "build", "堆雪人模式", true, false, None::<&str>)?;
            let clear = MenuItem::with_id(app, "clear", "清除積雪", true, None::<&str>)?;
            #[cfg(debug_assertions)]
            let preview_ny = MenuItem::with_id(app, "preview_ny", "預覽跨年倒數", true, None::<&str>)?;
            let settings = MenuItem::with_id(app, "settings", "設定…", true, None::<&str>)?;
            let update = MenuItem::with_id(app, "update", "檢查更新…", true, None::<&str>)?;
            let quit = MenuItem::with_id(app, "quit", "離開", true, None::<&str>)?;
            #[cfg(debug_assertions)]
            let menu = Menu::with_items(app, &[&build, &clear, &preview_ny, &settings, &update, &quit])?;
            #[cfg(not(debug_assertions))]
            let menu = Menu::with_items(app, &[&build, &clear, &settings, &update, &quit])?;
            app.manage(build);

            TrayIconBuilder::new()
                .icon(app.default_window_icon().unwrap().clone())
                .tooltip("Snow Overlay")
                .menu(&menu)
                .on_menu_event(|app, event| match event.id().as_ref() {
                    "build" => {
                        // 勾選框點下去時已自動切換，照它目前的狀態套用
                        let on = app.state::<CheckMenuItem<Wry>>().is_checked().unwrap_or(false);
                        apply_build_mode(app, on);
                    }
                    "clear" | "settings" => run_action(app, event.id().as_ref()),
                    #[cfg(debug_assertions)]
                    "preview_ny" => run_action(app, "preview_ny"),
                    "update" => check_update(app.clone(), true),
                    "quit" => app.exit(0),
                    _ => {}
                })
                .build(app)?;
            if !onboarded {
                open_settings(app.handle(), true);
            }
            check_update(app.handle().clone(), false); // 開啟時默默檢查一次
            Ok(())
        })
        .run(tauri::generate_context!())
        .expect("error while running Snow Overlay");
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn keys_js_combos_parse() {
        // src/keys.js comboOf() 產生的格式
        for k in ["Alt+Shift+B", "Ctrl+Alt+1", "Super+Shift+Comma", "F5", "Ctrl+Space", "Alt+Shift+O"] {
            assert!(k.parse::<Shortcut>().is_ok(), "{k}");
        }
        assert_eq!("Alt+Shift+B".parse::<Shortcut>().unwrap(), "shift+alt+KeyB".parse::<Shortcut>().unwrap());
    }

    #[test]
    fn settings_defaults_preserve_backward_compat() {
        let old_json = r#"{"keys":{"build":"Alt+Shift+B"},"onboarded":true}"#;
        let s: Settings = serde_json::from_str(old_json).unwrap();
        assert!(s.onboarded);
        assert_eq!(s.timezone, "auto");
        assert!(s.new_year_enabled);
    }
}

#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

use tauri::{
    menu::{CheckMenuItem, Menu, MenuItem},
    tray::TrayIconBuilder,
    AppHandle, Emitter, Manager, WebviewUrl, WebviewWindowBuilder, Wry,
};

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
        .invoke_handler(tauri::generate_handler![set_build_mode])
        .setup(|app| {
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
            let quit = MenuItem::with_id(app, "quit", "離開", true, None::<&str>)?;
            let menu = Menu::with_items(app, &[&build, &clear, &quit])?;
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
                    "clear" => {
                        let _ = app.emit("clear", ());
                    }
                    "quit" => app.exit(0),
                    _ => {}
                })
                .build(app)?;
            Ok(())
        })
        .run(tauri::generate_context!())
        .expect("error while running Snow Overlay");
}

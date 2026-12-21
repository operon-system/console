use tauri::{AppHandle, Manager, WebviewUrl, WebviewWindowBuilder};
use tauri_plugin_window_state::StateFlags;

mod tray;

/// Resolves the canonical Operon log file (~/.operon/logs/desktop.log)
pub fn get_desktop_log_path() -> std::path::PathBuf {
    let base = std::env::var("DATA_DIR")
        .ok()
        .filter(|d| !d.trim().is_empty())
        .or_else(|| {
            std::env::var("OPERON_HOME")
                .ok()
                .filter(|d| !d.trim().is_empty())
        })
        .map(std::path::PathBuf::from)
        .unwrap_or_else(|| {
            let home = std::env::var("USERPROFILE")
                .or_else(|_| std::env::var("HOME"))
                .unwrap_or_else(|_| ".".to_string());
            std::path::PathBuf::from(home).join(".operon")
        });
    base.join("logs").join("desktop.log")
}

/// Appends a structured timestamped entry to desktop.log
pub fn log_to_file(level: &str, message: &str) {
    let log_path = get_desktop_log_path();
    if let Some(parent) = log_path.parent() {
        let _ = std::fs::create_dir_all(parent);
    }
    let now = chrono::Local::now().format("%Y-%m-%d %H:%M:%S%.3f");
    let line = format!("[{}] [{}] {}\n", now, level.to_uppercase(), message);
    use std::io::Write;
    if let Ok(mut file) = std::fs::OpenOptions::new()
        .create(true)
        .append(true)
        .open(&log_path)
    {
        let _ = file.write_all(line.as_bytes());
    }
}

#[tauri::command]
async fn get_app_environment(app: AppHandle) -> Result<serde_json::Value, String> {
    let package_info = app.package_info();
    let log_path = get_desktop_log_path().to_string_lossy().to_string();
    Ok(serde_json::json!({
        "appName": package_info.name,
        "version": package_info.version.to_string(),
        "platform": std::env::consts::OS,
        "arch": std::env::consts::ARCH,
        "logPath": log_path,
    }))
}

#[tauri::command]
async fn show_main_window(window: tauri::WebviewWindow) -> Result<(), String> {
    window.show().map_err(|e| e.to_string())
}

#[cfg(debug_assertions)]
#[tauri::command]
async fn toggle_devtools(window: tauri::WebviewWindow) -> Result<bool, String> {
    if window.is_devtools_open() {
        window.close_devtools();
        log_to_file("DEBUG", "DevTools closed by user");
        Ok(false)
    } else {
        window.open_devtools();
        log_to_file("DEBUG", "DevTools opened by user");
        Ok(true)
    }
}

#[cfg(debug_assertions)]
#[tauri::command]
async fn open_devtools(window: tauri::WebviewWindow) -> Result<(), String> {
    window.open_devtools();
    log_to_file("DEBUG", "DevTools opened by user");
    Ok(())
}

#[derive(Debug, PartialEq, Eq)]
enum NavDecision {
    AllowInternal,
    OpenExternal,
    Block,
}

fn classify_navigation(url: &tauri::Url) -> NavDecision {
    let scheme = url.scheme();
    let host = url.host_str().unwrap_or("");

    if scheme == "javascript" || scheme == "data" {
        return NavDecision::Block;
    }

    if (scheme == "about" && url.as_str() == "about:blank") || scheme == "blob" {
        return NavDecision::AllowInternal;
    }

    if scheme == "tauri"
        || scheme == "asset"
        || host == "localhost"
        || host == "tauri.localhost"
        || host.ends_with(".localhost")
        || host == "127.0.0.1"
    {
        return NavDecision::AllowInternal;
    }

    if scheme == "http" || scheme == "https" || scheme == "mailto" {
        return NavDecision::OpenExternal;
    }

    NavDecision::Block
}

fn redact_log_url(url: &tauri::Url) -> String {
    let host = url.host_str().unwrap_or("");
    if host.is_empty() {
        format!("{}:{}", url.scheme(), url.path())
    } else {
        format!("{}://{}{}", url.scheme(), host, url.path())
    }
}

#[tauri::command]
async fn get_log_path() -> Result<String, String> {
    Ok(get_desktop_log_path().to_string_lossy().to_string())
}

#[tauri::command]
async fn append_log(level: String, message: String) -> Result<(), String> {
    log_to_file(&level, &message);
    Ok(())
}

#[tauri::command]
async fn get_gateway_token() -> Result<Option<String>, String> {
    if let Ok(explicit) = std::env::var("OPERON_GATEWAY_TOKEN") {
        let trimmed = explicit.trim();
        if !trimmed.is_empty() {
            return Ok(Some(trimmed.to_string()));
        }
    }
    let base = std::env::var("DATA_DIR")
        .ok()
        .filter(|d| !d.trim().is_empty())
        .or_else(|| {
            std::env::var("OPERON_HOME")
                .ok()
                .filter(|d| !d.trim().is_empty())
        })
        .map(std::path::PathBuf::from)
        .unwrap_or_else(|| {
            let home = std::env::var("USERPROFILE")
                .or_else(|_| std::env::var("HOME"))
                .unwrap_or_else(|_| ".".to_string());
            std::path::PathBuf::from(home).join(".operon")
        });
    let token_path = base.join("gateway").join("gateway.token");
    match std::fs::read_to_string(&token_path) {
        Ok(raw) => {
            let trimmed = raw.trim();
            if trimmed.is_empty() {
                Ok(None)
            } else {
                Ok(Some(trimmed.to_string()))
            }
        }
        Err(_) => Ok(None),
    }
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    let builder = tauri::Builder::default()
        .plugin(tauri_plugin_opener::init())
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_notification::init())
        .plugin(tauri_plugin_process::init())
        .plugin(tauri_plugin_updater::Builder::default().build())
        .plugin(
            tauri_plugin_window_state::Builder::default()
                .with_state_flags(StateFlags::all())
                .build(),
        )
        .plugin(tauri_plugin_single_instance::init(|app, _args, _cwd| {
            if let Some(window) = app.get_webview_window("main") {
                let _ = window.show();
                let _ = window.unminimize();
                let _ = window.set_focus();
            }
        }));

    #[cfg(debug_assertions)]
    let builder = builder.invoke_handler(tauri::generate_handler![
        get_app_environment,
        get_gateway_token,
        show_main_window,
        toggle_devtools,
        open_devtools,
        get_log_path,
        append_log
    ]);

    #[cfg(not(debug_assertions))]
    let builder = builder.invoke_handler(tauri::generate_handler![
        get_app_environment,
        get_gateway_token,
        show_main_window,
        get_log_path,
        append_log
    ]);

    let app = builder
        .setup(move |app| {
            let log_path = get_desktop_log_path();
            log_to_file("INFO", &format!("Operon v{} starting on {} ({})",
                app.package_info().version, std::env::consts::OS, std::env::consts::ARCH));
            log_to_file("INFO", &format!("Log sink initialized at: {}", log_path.display()));

            // Setup system tray
            let _ = tray::setup_tray(app.handle());

            // Build main window with strict navigation security guard
            let app_handle = app.handle().clone();
            let initial_route_script = std::env::var("OPERON_INITIAL_ROUTE")
                .ok()
                .map(|r| r.trim().to_string())
                .filter(|r| !r.is_empty() && r != "/" && r.starts_with('/'))
                .and_then(|r| serde_json::to_string(&r).ok())
                .map(|route_json| {
                    format!(
                        "if (window.location.pathname === '/' || window.location.pathname === '/index.html') {{ window.history.replaceState(null, '', {route_json}); }}"
                    )
                });
            let mut win_builder = WebviewWindowBuilder::new(
                app,
                "main",
                WebviewUrl::default(),
            )
            .title("Operon")
            .inner_size(1440.0, 900.0)
            .min_inner_size(1024.0, 700.0)
            .resizable(true)
            .center()
            .decorations(false)
            .shadow(true)
            .visible(false);
            if let Some(script) = initial_route_script {
                win_builder = win_builder.initialization_script(&script);
            }
            let _window = win_builder
            .on_navigation(move |url| {
                let safe_target = redact_log_url(url);
                if cfg!(debug_assertions) {
                    log_to_file("DEBUG", &format!("[navigation] target={}", safe_target));
                }

                match classify_navigation(url) {
                    NavDecision::AllowInternal => true,
                    NavDecision::OpenExternal => {
                        log_to_file("INFO", &format!("[navigation] Opening external link in system browser: {}", safe_target));
                        use tauri_plugin_opener::OpenerExt;
                        let _ = app_handle.opener().open_url(url.as_str(), None::<&str>);
                        false
                    }
                    NavDecision::Block => false,
                }
            })
            .build()?;

            Ok(())
        })
        .build(tauri::generate_context!())
        .expect("error while building opn admin tauri application");

    app.run(move |_app_handle, event| {
        if let tauri::RunEvent::ExitRequested { .. } = event {
            log_to_file("INFO", "Operon desktop shell exiting.");
        }
    });
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn blocks_javascript_and_data_schemes() {
        let js_url = tauri::Url::parse("javascript:alert(1)").unwrap();
        let data_url = tauri::Url::parse("data:text/html,<h1>x</h1>").unwrap();
        let about_blank = tauri::Url::parse("about:blank").unwrap();
        let loopback = tauri::Url::parse("http://127.0.0.1:8765/health").unwrap();
        let external = tauri::Url::parse("https://github.com/login?code=abc#access_token=secret").unwrap();

        assert_eq!(classify_navigation(&js_url), NavDecision::Block);
        assert_eq!(classify_navigation(&data_url), NavDecision::Block);
        assert_eq!(classify_navigation(&about_blank), NavDecision::AllowInternal);
        assert_eq!(classify_navigation(&loopback), NavDecision::AllowInternal);
        assert_eq!(classify_navigation(&external), NavDecision::OpenExternal);
        assert_eq!(redact_log_url(&external), "https://github.com/login");
    }
}

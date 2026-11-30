// Prevents additional console window on Windows in release, DO NOT REMOVE!!
#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

mod chat_files;
mod local_engine;

use serde::Serialize;
use std::collections::HashMap;
use std::path::PathBuf;
use tauri::Manager;

#[derive(Serialize)]
struct AppInfo {
    name: &'static str,
    version: &'static str,
    platform: &'static str,
}

#[tauri::command]
fn get_app_info() -> AppInfo {
    AppInfo {
        name: "SUBSTANZE",
        version: env!("CARGO_PKG_VERSION"),
        platform: std::env::consts::OS,
    }
}

#[tauri::command]
fn greet(name: &str) -> String {
    format!("Hey {}, welcome to SUBSTANZE ✨", name)
}

/// Lee las API keys desde un archivo local EN RUNTIME — nunca del bundle.
/// Orden: (1) <app_local_data>/keys.env (instalada), (2) ./.env (dev, cwd
/// del repo al correr `tauri dev`). Whitelist: solo variables `*_API_KEY`.
/// Así las keys no viajan dentro del exe/web build (problema de las VITE_*).
#[tauri::command]
fn load_env_keys(app: tauri::AppHandle) -> HashMap<String, String> {
    let mut out: HashMap<String, String> = HashMap::new();

    let mut candidates: Vec<PathBuf> = Vec::new();
    if let Ok(local) = app.path().app_local_data_dir() {
        candidates.push(local.join("keys.env"));
    }
    if let Ok(cwd) = std::env::current_dir() {
        candidates.push(cwd.join(".env"));
    }

    for path in candidates {
        let Ok(text) = std::fs::read_to_string(&path) else { continue };
        for line in text.lines() {
            let line = line.trim();
            if line.is_empty() || line.starts_with('#') {
                continue;
            }
            let Some((k, v)) = line.split_once('=') else { continue };
            let (k, v) = (k.trim(), v.trim().trim_matches('"'));
            if k.ends_with("_API_KEY") && !v.is_empty() {
                out.insert(k.to_string(), v.to_string());
            }
        }
        if !out.is_empty() {
            break; // el primer archivo que aporte keys gana
        }
    }
    out
}

/// Descarga el texto de una URL publica desde el HOST (evita CORS del webview).
#[tauri::command]
async fn fetch_text(url: String) -> Result<String, String> {
    if !(url.starts_with("https://") || url.starts_with("http://")) {
        return Err("Solo se permiten http/https.".into());
    }
    let client = tauri_plugin_http::reqwest::Client::builder()
        .timeout(std::time::Duration::from_secs(20))
        .build()
        .map_err(|e| e.to_string())?;
    let res = client
        .get(&url)
        .header("Accept", "text/html,text/plain,application/json;q=0.9,*/*;q=0.5")
        .send()
        .await
        .map_err(|e| format!("No se pudo conectar: {e}"))?;
    let status = res.status();
    if !status.is_success() {
        return Err(format!("HTTP {}", status.as_u16()));
    }
    res.text().await.map_err(|e| e.to_string())
}

/// Ejecuta un comando de shell en el host (el frontend exige permiso y confirmacion).
#[tauri::command]
async fn run_shell(command: String, cwd: Option<String>) -> Result<String, String> {
    if command.trim().is_empty() {
        return Err("Comando vacio.".into());
    }
    let mut cmd = std::process::Command::new("cmd");
    cmd.args(["/C", &command]);
    if let Some(dir) = cwd.as_ref() {
        if !dir.trim().is_empty() {
            cmd.current_dir(dir);
        }
    }
    let out = cmd.output().map_err(|e| e.to_string())?;
    let mut text = String::from_utf8_lossy(&out.stdout).to_string();
    let err = String::from_utf8_lossy(&out.stderr).to_string();
    if !err.trim().is_empty() {
        text.push_str("\n[stderr]\n");
        text.push_str(&err);
    }
    text.push_str(&format!("\n[exit code: {}]", out.status.code().unwrap_or(-1)));
    if text.len() > 120_000 {
        text.truncate(120_000);
    }
    Ok(text)
}

/// Busqueda web con Tavily (POST desde el host, sin CORS).
#[tauri::command]
async fn search_web(query: String, api_key: String) -> Result<String, String> {
    if api_key.trim().is_empty() {
        return Err("Falta la clave de busqueda (Ajustes > Busqueda web).".into());
    }
    let client = tauri_plugin_http::reqwest::Client::builder()
        .timeout(std::time::Duration::from_secs(20))
        .build()
        .map_err(|e| e.to_string())?;
    let body = serde_json::json!({
        "api_key": api_key, "query": query, "max_results": 5, "include_answer": true
    });
    let res = client
        .post("https://api.tavily.com/search")
        .header("content-type", "application/json")
        .body(serde_json::to_string(&body).map_err(|e| e.to_string())?)
        .send()
        .await
        .map_err(|e| format!("No se pudo conectar: {e}"))?;
    let status = res.status();
    if !status.is_success() {
        return Err(format!("HTTP {}", status.as_u16()));
    }
    let text = res.text().await.map_err(|e| e.to_string())?;
    let data: serde_json::Value = serde_json::from_str(&text).map_err(|e| e.to_string())?;
    let mut out = String::new();
    if let Some(a) = data.get("answer").and_then(|v| v.as_str()) {
        if !a.is_empty() {
            out.push_str(&format!("Respuesta: {a}\n\n"));
        }
    }
    if let Some(results) = data.get("results").and_then(|v| v.as_array()) {
        for r in results.iter().take(5) {
            let title = r.get("title").and_then(|v| v.as_str()).unwrap_or("");
            let url = r.get("url").and_then(|v| v.as_str()).unwrap_or("");
            let content = r.get("content").and_then(|v| v.as_str()).unwrap_or("");
            out.push_str(&format!("- {title} ({url})\n  {content}\n"));
        }
    }
    if out.is_empty() {
        out.push_str("Sin resultados.");
    }
    Ok(out)
}

/// Busqueda en GitHub sin clave (API publica, limite ~10 req/min).
#[tauri::command]
async fn search_github(query: String) -> Result<String, String> {
    let client = tauri_plugin_http::reqwest::Client::builder()
        .timeout(std::time::Duration::from_secs(20))
        .build()
        .map_err(|e| e.to_string())?;
    let res = client
        .get("https://api.github.com/search/repositories")
        .query(&[("q", query.as_str()), ("per_page", "5")])
        .header("User-Agent", "SUBSTANZE-House")
        .header("Accept", "application/vnd.github+json")
        .send()
        .await
        .map_err(|e| format!("No se pudo conectar: {e}"))?;
    let status = res.status();
    if !status.is_success() {
        return Err(format!("HTTP {}", status.as_u16()));
    }
    let text = res.text().await.map_err(|e| e.to_string())?;
    let data: serde_json::Value = serde_json::from_str(&text).map_err(|e| e.to_string())?;
    let mut out = String::new();
    if let Some(total) = data.get("total_count").and_then(|v| v.as_u64()) {
        out.push_str(&format!("Repositorios encontrados: {total}\n"));
    }
    if let Some(items) = data.get("items").and_then(|v| v.as_array()) {
        for it in items.iter().take(5) {
            let name = it.get("full_name").and_then(|v| v.as_str()).unwrap_or("");
            let stars = it.get("stargazers_count").and_then(|v| v.as_u64()).unwrap_or(0);
            let lang = it.get("language").and_then(|v| v.as_str()).unwrap_or("n/d");
            let url = it.get("html_url").and_then(|v| v.as_str()).unwrap_or("");
            let desc = it.get("description").and_then(|v| v.as_str()).unwrap_or("");
            out.push_str(&format!("- {name} ({stars} estrellas, {lang})\n  {url}\n  {desc}\n"));
        }
    }
    if out.is_empty() {
        out.push_str("Sin resultados.");
    }
    Ok(out)
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {    tauri::Builder::default()
        .manage(local_engine::LocalEngine::default())
        .plugin(tauri_plugin_shell::init())
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_fs::init())
        .plugin(tauri_plugin_http::init())
        .plugin(tauri_plugin_store::Builder::default().build())
        .setup(|app| {
            // Carpetas autorizadas persistentes entre sesiones.
            app.manage(chat_files::FolderRegistry::load(app.handle()));
            // get the main window and ensure it's focused on launch
            if let Some(win) = app.get_webview_window("main") {
                let _ = win.set_focus();
            }
            Ok(())
        })
        .invoke_handler(tauri::generate_handler![get_app_info, greet, load_env_keys, fetch_text, run_shell, search_web, search_github, local_engine::start_local_orchestrator, local_engine::stop_local_orchestrator, chat_files::default_chat_folder, chat_files::set_default_workflow, chat_files::choose_chat_folders, chat_files::set_chat_folder_permissions, chat_files::revoke_chat_folder, chat_files::chat_folder_action])
        .build(tauri::generate_context!())
        .expect("error while building SUBSTANZE")
        .run(|app, event| { if matches!(event, tauri::RunEvent::Exit) { local_engine::stop_owned_engine(&app.state::<local_engine::LocalEngine>()); } });
}


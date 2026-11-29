use std::{fs::{self, OpenOptions}, net::TcpStream, path::PathBuf, process::{Child, Command, Stdio}, sync::Mutex};
use tauri::Manager;

#[derive(Default)]
pub struct LocalEngine { child: Mutex<Option<Child>> }

fn hidden(command: &mut Command) {
    #[cfg(windows)] { use std::os::windows::process::CommandExt; command.creation_flags(0x08000000); }
    #[cfg(not(windows))] { let _ = command; }
}

fn engine_root(model_file: &str) -> Result<PathBuf, String> {
    let installed = std::env::current_exe().map_err(|e| e.to_string())?.parent().ok_or("No se encuentra la app.")?.join("engine");
    if installed.join("models").join(model_file).is_file() && installed.join("bin/llama-server.exe").is_file() { return Ok(installed); }
    let dev = PathBuf::from(env!("CARGO_MANIFEST_DIR")).join("../engine");
    if dev.join("models").join(model_file).is_file() && dev.join("bin/llama-server.exe").is_file() { return Ok(dev); }
    Err("Faltan los archivos del motor local o el modelo de razonamiento instalado.".into())
}

#[tauri::command]
pub async fn start_local_orchestrator(app: tauri::AppHandle) -> Result<(), String> {
    tauri::async_runtime::spawn_blocking(move || {
        let state = app.state::<LocalEngine>();
        let mut child = state.child.lock().map_err(|_| "No se pudo consultar el motor.")?;
        if let Some(process) = child.as_mut() { if matches!(process.try_wait(), Ok(None)) { return Ok(()); } }
        *child = None;
        if TcpStream::connect("127.0.0.1:8092").is_ok() { return Err("El puerto reservado 8092 está ocupado por otro proceso. No se ha sustituido ningún modelo.".into()); }
        let config: serde_json::Value = serde_json::from_str(include_str!("../../descriptors/local-orchestrator.json")).map_err(|_| "Descriptor local inválido.")?;
        let model_file = config["model_file"].as_str().filter(|name| !name.contains('/') && !name.contains('\\')).ok_or("Nombre del modelo no válido.")?;
        let alias = config["alias"].as_str().ok_or("Alias local no válido.")?;
        let max_context = config["context_max"].as_i64().filter(|n| *n >= 4096 && *n <= 8192).ok_or("Contexto local no válido.")? as i32;
        let root = engine_root(model_file)?;
        let model = root.join("models").join(model_file);
        // Re-run the bundled fitter against CURRENT free GPU memory at every startup.
        let mut fit = Command::new(root.join("bin/llama-fit-params.exe"));
        hidden(&mut fit);
        let output = fit.current_dir(root.join("bin")).arg("-m").arg(&model).output().map_err(|_| "No se pudo medir la memoria del modelo.")?;
        if !output.status.success() { return Err("El ajuste de memoria falló. Libera memoria de la GPU antes de arrancar.".into()); }
        let text = String::from_utf8_lossy(&output.stdout);
        let tokens: Vec<_> = text.split_whitespace().collect();
        let read = |flag: &str| tokens.windows(2).find(|v| v[0] == flag).and_then(|v| v[1].parse::<i32>().ok());
        let layers = read("-ngl").filter(|v| *v >= -1 && *v <= 200).ok_or("El ajuste no devolvió capas válidas.")?;
        let context = read("-c").filter(|v| *v >= 4096).ok_or("No hay memoria suficiente para el contexto mínimo de 4096.")?.min(max_context);
        let data = app.path().app_local_data_dir().map_err(|e| e.to_string())?;
        fs::create_dir_all(&data).map_err(|e| e.to_string())?;
        let log = OpenOptions::new().create(true).append(true).open(data.join("local-orchestrator.log")).map_err(|e| e.to_string())?;
        let mut server = Command::new(root.join("bin/llama-server.exe"));
        hidden(&mut server);
        let process = server.current_dir(root.join("bin")).arg("-m").arg(model)
            .args(["-c", &context.to_string(), "-ngl", &layers.to_string(), "-b", "128", "-ub", "128", "--jinja", "--alias", alias, "--host", "127.0.0.1", "--port", "8092"])
            .stdin(Stdio::null()).stdout(Stdio::from(log.try_clone().map_err(|e| e.to_string())?)).stderr(Stdio::from(log)).spawn().map_err(|e| format!("No se pudo arrancar el motor local: {e}"))?;
        *child = Some(process);
        Ok(())
    }).await.map_err(|e| e.to_string())?
}

pub fn stop_owned_engine(state: &LocalEngine) {
    if let Ok(mut child) = state.child.lock() { if let Some(mut process) = child.take() { let _ = process.kill(); let _ = process.wait(); } }
}

#[tauri::command]
pub fn stop_local_orchestrator(state: tauri::State<'_, LocalEngine>) { stop_owned_engine(&state); }

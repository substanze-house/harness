use serde::{Deserialize, Serialize};
use std::{collections::HashMap, fs, path::{Component, Path, PathBuf}, sync::{Mutex, atomic::{AtomicU64, Ordering}}};
use tauri::Manager;
use tauri_plugin_dialog::DialogExt;

#[derive(Clone, Copy, Debug, Deserialize, Serialize, PartialEq)]
#[serde(rename_all = "kebab-case")]
pub enum Permission { ReadOnly, WorkspaceWrite, Full }

#[derive(Clone)]
struct ApprovedFolder { root: PathBuf, permission: Permission }

/// Carpeta autorizada tal como se guarda en disco (id estable entre sesiones).
#[derive(Serialize, Deserialize)]
struct StoredGrant { id: String, path: String, permission: Permission }

#[derive(Default)]
pub struct FolderRegistry {
    roots: Mutex<HashMap<String, ApprovedFolder>>,
    file: Mutex<Option<PathBuf>>,
}

const DEFAULT_WORKFLOW_ID: &str = "folder-default-workflow";

/// Carpeta de trabajo por defecto: `C:\SubstanzeHouse\workflow` si existe el
/// workspace; si no, dentro de los datos locales de la app.
fn default_workflow_dir(app: &tauri::AppHandle) -> PathBuf {
    let workspace = PathBuf::from("C:/SubstanzeHouse");
    let base = if workspace.is_dir() {
        workspace
    } else {
        app.path().app_local_data_dir().unwrap_or_else(|_| std::env::temp_dir())
    };
    base.join("workflow")
}

fn workflow_flag_path(app: &tauri::AppHandle) -> Option<PathBuf> {
    app.path().app_local_data_dir().ok().map(|dir| dir.join("chat-workflow.json"))
}

/// ¿Está activada la carpeta workflow por defecto? (por defecto, sí).
fn workflow_enabled(app: &tauri::AppHandle) -> bool {
    workflow_flag_path(app)
        .and_then(|path| fs::read_to_string(path).ok())
        .and_then(|text| serde_json::from_str::<serde_json::Value>(text.trim_start_matches('\u{feff}')).ok())
        .and_then(|value| value.get("enabled").and_then(|v| v.as_bool()))
        .unwrap_or(true)
}

/// Crea la carpeta workflow y la autoriza con permiso de escritura.
fn ensure_default_workflow(app: &tauri::AppHandle, registry: &FolderRegistry) {
    let dir = default_workflow_dir(app);
    if fs::create_dir_all(&dir).is_err() { return; }
    let Ok(root) = fs::canonicalize(&dir) else { return };
    if let Ok(mut roots) = registry.roots.lock() {
        if !roots.values().any(|folder| folder.root == root) {
            roots.insert(DEFAULT_WORKFLOW_ID.into(), ApprovedFolder { root, permission: Permission::WorkspaceWrite });
            registry.save(&roots);
        }
    }
}

impl FolderRegistry {
    /// Carga las carpetas autorizadas que sobrevivieron a la sesión anterior y
    /// garantiza la carpeta `workflow` por defecto.
    pub fn load(app: &tauri::AppHandle) -> Self {
        let file = app.path().app_local_data_dir().ok().map(|dir| dir.join("chat-folders.json"));
        let registry = Self::load_from(file);
        if workflow_enabled(app) {
            ensure_default_workflow(app, &registry);
        }
        registry
    }

    fn load_from(file: Option<PathBuf>) -> Self {
        let mut roots = HashMap::new();
        if let Some(path) = file.as_ref() {
            if let Ok(text) = fs::read_to_string(path) {
                let text = text.trim_start_matches('\u{feff}');
                if let Ok(list) = serde_json::from_str::<Vec<StoredGrant>>(text) {
                    for grant in list {
                        let Ok(root) = fs::canonicalize(PathBuf::from(&grant.path)) else { continue };
                        if root.is_dir() {
                            roots.insert(grant.id, ApprovedFolder { root, permission: grant.permission });
                        }
                    }
                }
            }
        }
        Self { roots: Mutex::new(roots), file: Mutex::new(file) }
    }

    fn save(&self, roots: &HashMap<String, ApprovedFolder>) {
        let Ok(file) = self.file.lock() else { return };
        let Some(path) = file.as_ref() else { return };
        let list: Vec<StoredGrant> = roots.iter().map(|(id, folder)| StoredGrant {
            id: id.clone(),
            path: folder.root.to_string_lossy().into(),
            permission: folder.permission,
        }).collect();
        let Ok(text) = serde_json::to_string_pretty(&list) else { return };
        if let Some(dir) = path.parent() { let _ = fs::create_dir_all(dir); }
        let _ = fs::write(path, text);
    }
}
#[derive(Serialize)]
pub struct FolderGrant { id: String, name: String, path: String }
#[derive(Deserialize)]
#[serde(tag = "type", rename_all = "snake_case")]
pub enum FileAction { List, Read { path: String }, Write { path: String, content: String }, Delete { path: String } }

fn relative_path(root: &Path, value: &str, writing: bool) -> Result<PathBuf, String> {
    let relative = Path::new(value);
    if value.contains(':') || value.split(['/', '\\']).any(|p| p.ends_with(['.', ' ']) || matches!(p.split('.').next().unwrap_or("").to_ascii_uppercase().as_str(), "CON"|"PRN"|"AUX"|"NUL"|"COM1"|"COM2"|"COM3"|"COM4"|"COM5"|"COM6"|"COM7"|"COM8"|"COM9"|"LPT1"|"LPT2"|"LPT3"|"LPT4"|"LPT5"|"LPT6"|"LPT7"|"LPT8"|"LPT9")) || value.is_empty() || relative.components().any(|c| !matches!(c, Component::Normal(_))) {
        return Err("La ruta debe ser relativa y estar dentro de la carpeta elegida.".into());
    }
    let mut target = root.to_path_buf();
    for component in relative.components() { target.push(component.as_os_str()); }
    if target.exists() {
        let resolved = fs::canonicalize(&target).map_err(|_| "No se pudo comprobar la ruta.")?;
        if !resolved.starts_with(root) { return Err("La ruta sale de la carpeta autorizada.".into()); }
        return Ok(resolved);
    }
    if !writing { return Err("El archivo no existe.".into()); }
    let mut parent = target.parent().ok_or("Ruta no válida.")?;
    while !parent.exists() { parent = parent.parent().ok_or("Ruta no válida.")?; }
    let resolved = fs::canonicalize(parent).map_err(|_| "No se pudo comprobar la carpeta.")?;
    if !resolved.starts_with(root) { return Err("La ruta sale de la carpeta autorizada.".into()); }
    Ok(target)
}

fn apply_file_action(folder: &ApprovedFolder, action: FileAction) -> Result<String, String> {
    match action {
        FileAction::List => {
            fn collect(root: &Path, dir: &Path, depth: u8, out: &mut Vec<String>) {
                if depth > 5 || out.len() >= 200 { return; }
                let Ok(entries) = fs::read_dir(dir) else { return };
                for entry in entries.flatten() {
                    if out.len() >= 200 { break; }
                    let p = entry.path();
                    let Ok(canonical) = fs::canonicalize(&p) else { continue };
                    if !canonical.starts_with(root) { continue; }
                    let name = entry.file_name().to_string_lossy().to_string();
                    if ["node_modules", ".git", "target"].contains(&name.as_str()) { continue; }
                    if p.is_dir() { collect(root, &p, depth + 1, out); }
                    else if let Ok(relative) = p.strip_prefix(root) { out.push(relative.to_string_lossy().replace('\\', "/")); }
                }
            }
            let mut files = Vec::new(); collect(&folder.root, &folder.root, 0, &mut files); files.sort();
            Ok(format!("Archivos (hasta 200, profundidad 5):\n{}", files.join("\n")))
        }
        FileAction::Read { path } => {
            let target = relative_path(&folder.root, &path, false)?;
            let meta = fs::metadata(&target).map_err(|_| "No se pudo leer el archivo.")?;
            if !meta.is_file() || meta.len() > 262144 { return Err("Solo se leen archivos de texto de hasta 256 KB.".into()); }
            fs::read_to_string(target).map_err(|_| "No se pudo leer el archivo como texto UTF-8.".into())
        }
        FileAction::Write { path, content } => {
            if folder.permission == Permission::ReadOnly { return Err("Permiso denegado: solo lectura.".into()); }
            if content.len() > 1048576 { return Err("El archivo supera el límite de 1 MB por escritura.".into()); }
            let target = relative_path(&folder.root, &path, true)?;
            if target.is_dir() { return Err("La escritura debe indicar un archivo.".into()); }
            fs::create_dir_all(target.parent().ok_or("Ruta no válida.")?).map_err(|_| "No se pudo crear la carpeta.")?;
            let parent = fs::canonicalize(target.parent().ok_or("Ruta no válida.")?).map_err(|_| "No se pudo comprobar la carpeta.")?;
            if !parent.starts_with(&folder.root) { return Err("Ruta fuera de la carpeta autorizada.".into()); }
            fs::write(target, content).map_err(|_| "No se pudo guardar el archivo.")?;
            Ok(format!("Archivo guardado: {path}"))
        }
        FileAction::Delete { path } => {
            if folder.permission != Permission::Full { return Err("El borrado requiere acceso completo a la carpeta elegida.".into()); }
            let target = relative_path(&folder.root, &path, false)?;
            if !target.is_file() { return Err("Solo se permite borrar archivos, nunca carpetas completas.".into()); }
            fs::remove_file(target).map_err(|_| "No se pudo borrar el archivo.")?;
            Ok(format!("Archivo borrado: {path}"))
        }
    }
}

#[tauri::command]
pub async fn choose_chat_folders(app: tauri::AppHandle, state: tauri::State<'_, FolderRegistry>, permission: Permission) -> Result<Vec<FolderGrant>, String> {
    let picked = tauri::async_runtime::spawn_blocking(move || app.dialog().file().blocking_pick_folders()).await.map_err(|_| "No se pudo abrir el selector de carpetas.")?;
    let mut grants = Vec::new();
    let mut roots = state.roots.lock().map_err(|_| "No se pudo autorizar la carpeta.")?;
    static NEXT: AtomicU64 = AtomicU64::new(1);
    for picked in picked.unwrap_or_default() {
        let path = picked.into_path().map_err(|_| "Selecciona una carpeta local.")?;
        let root = fs::canonicalize(&path).map_err(|_| "No se pudo abrir la carpeta.")?;
        if !root.is_dir() { return Err("Selecciona una carpeta.".into()); }
        let id = format!("folder-{}-{}", std::time::SystemTime::now().duration_since(std::time::UNIX_EPOCH).map_err(|_| "No se pudo autorizar la carpeta.")?.as_nanos(), NEXT.fetch_add(1, Ordering::Relaxed));
        grants.push(FolderGrant { id: id.clone(), name: path.file_name().unwrap_or_default().to_string_lossy().into(), path: path.to_string_lossy().into() });
        roots.insert(id, ApprovedFolder { root, permission });
    }
    state.save(&roots);
    Ok(grants)
}

#[tauri::command]
pub fn set_chat_folder_permissions(state: tauri::State<'_, FolderRegistry>, ids: Vec<String>, permission: Permission) -> Result<(), String> {
    let mut roots = state.roots.lock().map_err(|_| "No se pudo cambiar el permiso.")?;
    if ids.iter().any(|id| !roots.contains_key(id)) { return Err("La carpeta ya no está disponible. Vuelve a seleccionarla.".into()); }
    for id in ids { if let Some(folder) = roots.get_mut(&id) { folder.permission = permission; } }
    state.save(&roots);
    Ok(())
}
#[tauri::command]
pub fn revoke_chat_folder(state: tauri::State<'_, FolderRegistry>, id: String) -> Result<(), String> {
    let mut roots = state.roots.lock().map_err(|_| "No se pudo desvincular la carpeta.")?;
    roots.remove(&id);
    state.save(&roots);
    Ok(())
}
#[tauri::command]
pub fn set_default_workflow(app: tauri::AppHandle, state: tauri::State<'_, FolderRegistry>, enabled: bool) -> Result<(), String> {
    if let Some(path) = workflow_flag_path(&app) {
        if let Some(dir) = path.parent() { let _ = fs::create_dir_all(dir); }
        let _ = fs::write(path, serde_json::json!({ "enabled": enabled }).to_string());
    }
    let mut roots = state.roots.lock().map_err(|_| "No se pudo cambiar el ajuste.")?;
    if enabled {
        let dir = default_workflow_dir(&app);
        fs::create_dir_all(&dir).map_err(|_| "No se pudo crear la carpeta workflow.")?;
        let root = fs::canonicalize(&dir).map_err(|_| "No se pudo abrir la carpeta workflow.")?;
        roots.insert(DEFAULT_WORKFLOW_ID.into(), ApprovedFolder { root, permission: Permission::WorkspaceWrite });
    } else {
        roots.remove(DEFAULT_WORKFLOW_ID);
    }
    state.save(&roots);
    Ok(())
}

#[tauri::command]
pub fn default_chat_folder(state: tauri::State<'_, FolderRegistry>) -> Option<FolderGrant> {
    let roots = state.roots.lock().ok()?;
    let folder = roots.get(DEFAULT_WORKFLOW_ID)?;
    Some(FolderGrant {
        id: DEFAULT_WORKFLOW_ID.into(),
        name: "workflow".into(),
        path: folder.root.to_string_lossy().into(),
    })
}

#[tauri::command]
pub fn chat_folder_action(state: tauri::State<'_, FolderRegistry>, id: String, action: FileAction) -> Result<String, String> {
    let roots = state.roots.lock().map_err(|_| "No se pudo acceder a la carpeta.")?;
    let folder = roots.get(&id).ok_or("La carpeta ya no está disponible. Vuelve a seleccionarla.")?;
    apply_file_action(folder, action)
}

#[cfg(test)]
mod tests {
    use super::*;
    fn fixture(permission: Permission) -> ApprovedFolder {
        let root = std::env::temp_dir().join(format!("depadua-files-{}", std::time::SystemTime::now().duration_since(std::time::UNIX_EPOCH).unwrap().as_nanos()));
        fs::create_dir_all(&root).unwrap();
        ApprovedFolder { root: fs::canonicalize(root).unwrap(), permission }
    }
    #[test] fn enforces_read_write_and_delete_permissions() {
        let mut folder = fixture(Permission::ReadOnly);
        assert!(apply_file_action(&folder, FileAction::Write { path: "a.txt".into(), content: "a".into() }).is_err());
        folder.permission = Permission::WorkspaceWrite;
        apply_file_action(&folder, FileAction::Write { path: "nested/a.txt".into(), content: "hello".into() }).unwrap();
        assert_eq!(apply_file_action(&folder, FileAction::Read { path: "nested/a.txt".into() }).unwrap(), "hello");
        assert!(apply_file_action(&folder, FileAction::Delete { path: "nested/a.txt".into() }).is_err());
        folder.permission = Permission::Full;
        apply_file_action(&folder, FileAction::Delete { path: "nested/a.txt".into() }).unwrap();
        assert!(apply_file_action(&folder, FileAction::Delete { path: "nested".into() }).is_err());
        fs::remove_dir_all(folder.root).unwrap();
    }
    #[test] fn rejects_absolute_and_parent_paths() {
        let folder = fixture(Permission::Full);
        for path in ["../outside.txt", "C:\\Windows\\a.txt", "/outside.txt", ""] {
            assert!(relative_path(&folder.root, path, true).is_err());
        }
        fs::remove_dir_all(folder.root).unwrap();
    }
    #[test] fn persists_and_restores_grants() {
        let dir = std::env::temp_dir().join(format!("subst-cf-{}", std::time::SystemTime::now().duration_since(std::time::UNIX_EPOCH).unwrap().as_nanos()));
        fs::create_dir_all(&dir).unwrap();
        let file = dir.join("chat-folders.json");
        let root = dir.join("work");
        fs::create_dir_all(&root).unwrap();
        let canonical = fs::canonicalize(&root).unwrap();
        let registry = FolderRegistry::load_from(Some(file.clone()));
        {
            let mut roots = registry.roots.lock().unwrap();
            roots.insert("folder-1".into(), ApprovedFolder { root: canonical, permission: Permission::WorkspaceWrite });
            registry.save(&roots);
        }
        assert!(file.exists());
        let restored = FolderRegistry::load_from(Some(file));
        let roots = restored.roots.lock().unwrap();
        assert!(roots.contains_key("folder-1"));
        assert_eq!(roots.get("folder-1").unwrap().permission, Permission::WorkspaceWrite);
        drop(roots);
        fs::remove_dir_all(dir).unwrap();
    }
}


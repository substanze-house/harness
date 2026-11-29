# Capa de plataforma (desktop ↔ web)

El Harness debe correr en dos sitios con el mismo frontend:

- **desktop**: Tauri 2 (comandos Rust, `plugin-fs`, `plugin-shell`, `plugin-dialog`).
- **web**: navegador + API HTTP en substanze.ai.

Regla: **ningún componente importa `@tauri-apps/*`**. Todo pasa por
`src/lib/platform/`. El adaptador se elige en `platform/index.ts` detectando
`window.__TAURI_INTERNALS__` (lo inyecta Tauri; en navegador no existe).

## Contrato

`src/lib/platform/types.ts` define `Platform`:

| Método | Desktop | Web (pendiente) |
|---|---|---|
| `loadEnvKeys` | comando Rust `load_env_keys` | servidor, las claves no bajan al cliente |
| `start/stopLocalOrchestrator` | comandos Rust | motor del servidor |
| `chooseChatFolders` | diálogo nativo + registro Rust | workspace remoto |
| `setChatFolderPermissions` / `revokeChatFolder` | Rust | API |
| `chatFolderAction` | Rust `chat_folder_action` | `POST /api/folders/{id}/action` |
| `pickFile` | `plugin-dialog` | File API del navegador |

`src/lib/platform/web.ts` es un stub que falla con mensaje accionable hasta que
exista la API. No finge resultados.

## Estado de la migración (28/11/2026)

Migrado:

- `src/lib/keys-file.ts` → `platform.loadEnvKeys()`.
- `src/lib/local-orchestrator.ts` → `platform.start/stopLocalOrchestrator()`.

Pendiente de migrar (aún importan Tauri directamente):

| Archivo | Uso actual | Adaptador destino |
|---|---|---|
| `components/chat/ChatControls.tsx` | ✅ migrado a `platform.*` | — |
| `lib/chat-runtime.ts` | ✅ migrado a `platform.chatFolderAction` | — |
| `views/SettingsView.tsx` | ✅ migrado a `platform.pickFile` | — |
| `lib/engine-sidecar.ts` | `plugin-shell` (spawn llama-server) | solo desktop; en web lo hace el host |
| `lib/tauri-file-source.ts` | `plugin-fs` (medios, proyectos) | almacenamiento del host |
| `stores/despacho-workspace.ts`, `stores/website-projects.ts` | guardas `isTauriFsAvailable` | `platform.kind` |

## Endpoints que necesitará la API web

```
POST /api/env-keys
POST /api/orchestrator/start | /stop
GET  /api/folders
POST /api/folders/{id}/action     { type: list|read|write|delete, path, content }
POST /api/files                   (multipart, devuelve metadatos)
```

## Siguiente paso

1. Migrar `ChatControls` + `chat-runtime` + `SettingsView` al contrato (sin cambiar comportamiento en desktop).
2. Definir el contrato HTTP real (tipos compartidos) y el proxy de proveedores.
3. Sustituir `tauri-file-source` por un `storage` con dos implementaciones (Tauri fs / server).

## Referencia: cómo lo resuelve DeepSeek Harness

Análisis con REA (`npx rea-agents@latest analyze-javascript-application`) sobre el
ASAR extraído de DSH 0.2.2-rc.5. Evidencia: `C:\SubstanzeHouse\analysis\dsh-lib-evidence.json`
(82 MB, 302 hallazgos; Electron: 5 BrowserWindows, 43 handlers IPC en main, 45
transmisiones desde el renderer, 11 APIs expuestas por contextBridge). Límites:
la cobertura electromecánica es parcial y los canales IPC dinámicos no se emparejan,
así que la evidencia es orientativa, no una auditoría.

El patrón, confirmado en sus READMEs (`dsh-api-gateway`, `dsh-app-boot`):

1. **Host y Client separados.** El Host es un runtime Node con plugins Cordis; el
   Client es la UI de navegador. El Host no es Electron: Electron solo lo hospeda.
2. **Un launcher con perfiles.** `dsh` arranca composiciones distintas (`web`,
   `headless`, `acp`, `sdk`) desde el mismo binario. El escritorio es otro perfil
   que empaqueta el runtime y carga la misma UI.
3. **RPC tipado, no comandos ad hoc.** Los servicios del Host marcan métodos con
   `@Remote`; el Client recibe `ctx.remote` con métodos generados y tipados.
   Unary por fetch (`/api`), streams y eventos por WebSocket (`/api/remote.mux`),
   con reconexión, cancelación, uplink y validación de argumentos en el Host.
4. **Cada llamada nombra un Peer** y pasa por `remoteAccess.decide(...)`: la
   autorización se resuelve en el Host, nunca en el cliente.
5. **El shell es fino.** Electron solo abre ventanas, registra protocolos, expone
   un contextBridge y habla IPC con el runtime. La lógica no vive en el shell.
6. **Mismo contrato en los dos entornos.** El paquete `./client` tiene variante
   `browser` y `node`; el transporte cambia, la API no.

### Traducción al Harness

- `src/lib/platform/` es el punto correcto, pero debe crecer a **transporte RPC**:
  `remote.invoke(endpoint, args)` + `remote.stream(...)`, no métodos sueltos.
- El Host del Harness (a construir) posee: proveedores/proxy, sesiones y mensajes,
  El Despacho, workspace/archivos, medios y ciclo del motor. Tauri solo hospeda.
- Perfiles: `desktop` (Tauri + host local), `web` (servidor), `headless` (CLI/tests).
- La autorización de carpetas (`read-only`/`workspace-write`/`full`) se decide en
  el Host, igual que hoy la decide Rust; el cliente solo la solicita.


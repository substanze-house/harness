# Entorno local — copia aislada (28/11/2026)

Proyecto aislado en `C:\SubstanzeHouse\harness`, propiedad de `ANTONIO\ajdep`.
No comparte permisos con `C:\dev` ni con la instalación antigua.

## Toolchain (fuera del repo)

| Pieza | Ruta | Versión |
|---|---|---|
| Node | `C:\SubstanzeHouse\tools\node\node.exe` | v26.13.1 (LTS) |
| pnpm | `C:\SubstanzeHouse\tools\pnpm\pnpm.cmd` | 9.15.9 |
| Rust | `%USERPROFILE%\.cargo\bin` | 1.100.0 |
| MSVC | Visual Studio 2022 Build Tools | instalado |
| Motor local | `engine\bin` + `engine\models\deepseek-r1-7b-q4km.gguf` | copiado (5 GB) |

Node y pnpm no están en el PATH del sistema: por eso existe `dev.cmd`, que los
inyecta solo para esa consola.

## Comandos

```
dev.cmd install   pnpm install
dev.cmd web       Vite en http://localhost:1420  (verificado)
dev.cmd build     tsc -b + vite build            (verificado)
dev.cmd test      tests con node:test/tsx
dev.cmd tauri     app de escritorio (requiere Smart App Control OFF)
dev.cmd dist      instalador .exe/.msi (requiere Smart App Control OFF)
```

## Bloqueo conocido: Smart App Control

`VerifiedAndReputablePolicyState = 1` en
`HKLM\SYSTEM\CurrentControlSet\Control\CI\Policy`. Windows 11 bloquea la
ejecución de los build-scripts sin firma que genera Rust
(error 4551, eventos CodeIntegrity 3077/3118). Afecta solo a la compilación
nativa (Tauri); el frontend compila y sirve sin problema.

Desactivarlo: Seguridad de Windows -> Control de aplicaciones y navegador ->
Control de aplicaciones inteligente -> Desactivar. Aviso: una vez desactivado,
Windows no permite volver a activarlo sin restablecer el equipo.

## Descriptor del motor

`descriptors/deepseek-r1.json` apunta a
`C:/SubstanzeHouse/harness/engine/models/deepseek-r1-7b-q4km.gguf`
(ruta corregida tras la copia; el original apuntaba a `C:/dev/...`).

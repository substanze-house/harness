# Conocimiento: conexión de proveedores en DeepSeek Harness → Substanze House

> Fuente: paquetes `@deepseek-ai` del runtime DSH 0.2.2-rc.5 (extraído de su
> ASAR) + REA sobre `dsh-llm-pi-ai` (evidencia en
> `C:\SubstanzeHouse\analysis\dsh-providers-evidence.json`). Los README de cada
> paquete son la fuente de verdad.

## 1. Cómo conecta DSH los modelos

Capas, de abajo arriba:

| Capa | Paquete | Qué hace |
|---|---|---|
| Transporte | `dsh-llm` | Streamea llamadas a modelos a través de adaptadores; descubre modelos y resuelve **capacidades y defaults** de llamada. Cada stream es un intento de provider. |
| Enrutado | `dsh-llm-pi-ai` | Enruta a múltiples proveedores pi-ai, gateways OpenAI-compatible y servidores propios **desde una sola configuración**. Un proveedor instalado aporta endpoint, protocolo y catálogo; una **ruta custom** declara esos valores sin tocar código. |
| Auth de proveedor | `dsh-llm-deepseek-api-key`, `-account` | Resuelven credencial, publican catálogo y aplican **admisión de modelos**; cada uno clasifica su 401. |
| Credenciales | `dsh-credentials`, `-local` | La configuración **referencia nombres de clave** (`DEEPSEEK_API_KEY`). `-local` guarda los secretos en un **archivo privado** del harness home. Precedencia: archivo guardado > entorno de arranque > `.env` del proyecto > `.env` del home. Una clave rotada se aplica en la siguiente petición, sin reinicio. |
| Ajustes | `dsh-settings` | Campos declarados por plugin; formularios por id de entrada del perfil; **preserva valores secreados** y rechaza escrituras obsoletas; persiste en el patch del perfil. |
| API de ajustes | `dsh-api-settings-controller` | Expone `ctx.remote.settings` y `ctx.remote.credentials`. Devuelve ajustes y metadatos **redactados**; escribe sin devolver secretos; abre la configuración del proveedor. |
| UI de modelos | `dsh-client-ui-settings-models` | Página Modelos: claves **write-only**, lista de modelos editable por proveedor y **rutas custom declaradas**; filas de proveedor + una tarjeta de edición. |
| Selección | `dsh-client-ui-model-selection` | Selector agrupado por proveedor con esfuerzo; la selección aplica a la **siguiente** petición; un paso en curso conserva su modelo. |
| Default | `dsh-agent-default-model` | Provider/modelo/esfuerzo por defecto para agentes nuevos; config viva. |
| Autorización | `dsh-authorization` | Login guiado o código para credenciales que no se pegan. |
| Reintentos | `dsh-llm-retry` | Reintentos acotados por `retryPolicy` del proveedor en límites de paso durables. |

## 2. Principios que conviene copiar (no el código)

1. **La credencial es una referencia, no un valor en config.** El nombre de la
   variable es lo que viaja; el secreto vive aparte.
2. **Almacén privado propio**, no almacenamiento del navegador, con precedencia
   clara y recarga en caliente.
3. **Write-only + redactado**: la UI nunca recibe de vuelta el secreto; solo
   metadatos (¿hay clave?, ¿de dónde viene?).
4. **Una tarjeta de edición por proveedor** y una fila de estado por proveedor.
5. **Rutas custom sin código**: endpoint + protocolo + catálogo declarables.
6. **Descubrimiento + admisión**: la lista de modelos es explícita, no “todo lo
   que devuelva `/models`”.
7. **Resolución por petición**: los cambios aplican en la siguiente llamada.
8. **Default de sesión**: provider/modelo/esfuerzo por defecto.
9. **Errores clasificados** (401/403 vs cuota vs red) y reintentos con política.

## 3. Qué tiene hoy Substanze (verificado en código)

- `model-catalog.ts` — 20 proveedores, ~30 modelos, `keyField`, `baseUrl`,
  `wireProtocol` y capacidades (contexto, visión, esfuerzos).
- `provider-router.ts` — resuelve proveedor → endpoint + clave + protocolo;
  locales sin clave.
- `ai-client.ts` — `complete()` con streaming, visión, razonamiento y
  `NoProviderError` (no finge respuestas).
- `probe-provider.ts` — prueba real: `GET /models` (OpenAI) o `POST /messages`
  mínimo (Anthropic) **antes** de guardar.
- `ModelsSettings.tsx` — filas de proveedor, editor catálogo/custom, clave,
  base URL, protocolo, **“Detectar y comprobar”** (descubre modelos), lista de
  modelos con capacidades, y modelo por defecto.
- `settings` store — `apiKeys` (localStorage), `apiBaseUrls`, `connections`,
  `customModels`, `defaultModel`, `orchestratorModel`.
- `keys-file.ts` + `env-keys.ts` — en escritorio lee `keys.env`/`.env` vía
  comando Rust (nunca del bundle).

## 4. Diferencias reales con DSH (lo que falta)

| Tema | DSH | Substanze |
|---|---|---|
| Dónde vive la clave | Archivo privado del home, con precedencia | localStorage (texto plano) o `keys.env` |
| Lectura del secreto | Write-only, metadatos redactados | La UI conserva y muestra la clave |
| Estado por proveedor | Fila con estado del catálogo | Solo “configurado / existente” sin probe |
| Admisión de modelos | Lista explícita por proveedor | Sí, vía editor de la conexión |
| Rutas custom | Declarables sin código | Sí (proveedor `custom` + conexiones) |
| Default por sesión | Provider + modelo + esfuerzo | Solo `defaultModel` |
| Errores/retry | Clasificados + `retryPolicy` | Mensajes genéricos |
| Autorización | Login guiado / device code | Solo API key |

## 5. Plan para los Ajustes de Substanze

**P0 — que conectar un proveedor sea claro y funcione**
1. Directorio de proveedores con **estado por fila**: sin clave · lista para
   probar · conectado · error (con mensaje), reutilizando `probeProvider`.
2. Editor con **clave write-only**: al guardar no se vuelve a mostrar; la UI
   solo indica “clave configurada”.
3. Botón **Probar** junto al de “Detectar modelos”, con resultado visible.
4. **Modelo por defecto + esfuerzo** para conversaciones nuevas.
5. Al guardar, invalidar `resetSeed()` y refrescar salud (ya existe).

**P1 — seguridad y robustez**
6. Mover claves de localStorage a **archivo privado** (`keys.env` o un
   `credentials.json` en app local data) vía comando Tauri, con redacción.
7. Clasificar 401/403/cuota en `ai-client` y mostrar acción concreta.
8. Retry acotado por proveedor.

**P2 — paridad**
9. Rutas custom como “proveedor declarado” con catálogo propio (ya casi).
10. Autorización guiada para proveedores sin API key pegable.

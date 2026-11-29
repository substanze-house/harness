# Proveedores y selección de modelos

Implementación solicitada para Depadua House el 25 de noviembre de 2026.

- Ajustes → Modelos: conexiones independientes, alta desde catálogo o API personalizada, edición, eliminación y detección explícita de modelos.
- Las conexiones existentes de `apiKeys` / `apiBaseUrls` siguen funcionando sin migración destructiva. Sus modelos pueden editarse como overrides del catálogo.
- `connections` guarda perfiles con un identificador estable; cada modelo nuevo se identifica como `connection-<id>/<modelId>`. Dos conexiones pueden servir el mismo modelId con distintas claves y direcciones.
- El cliente solo usa la dirección y credencial de la conexión seleccionada. Una conexión eliminada produce un error accionable, sin cambiar silenciosamente a otro servicio.
- Las conversaciones guardan su selección en `Conversation.model`. Cambiarla afecta a la próxima petición; cada envío captura el modelo al comenzar. La elección global solo se usa para nuevos chats.
- `settings.orchestratorModel` elige el coordinador para destilar, planificar y razonar las correcciones ReAct. El equipo de especialistas conserva su selección independiente.
- Un catálogo unificado deduplica por identificador; los overrides del usuario prevalecen sobre los modelos de fábrica.
- Las capacidades editables son entrada de imágenes, ventana de contexto y límite de salida. El límite de salida se respeta en cada petición; la ventana de contexto es metadato y no implementa truncado automático.
- Se admiten OpenAI Chat Completions y Anthropic Messages. Gemini puede utilizar su endpoint compatible con OpenAI del catálogo. No se anuncian OAuth de cuentas de terceros, OpenAI Responses, Gemini nativo, Bedrock ni niveles de razonamiento configurables.
- Las credenciales mantienen el almacenamiento local de Ajustes ya existente. Esta entrega no incorpora un almacén de secretos nativo ni reproduce el backend de credenciales de DeepSeek.
- Tener una credencial configurada no demuestra disponibilidad. La comprobación de la conexión consulta el listado de modelos y no genera conversaciones ni consume tokens de respuesta. Si el servicio no lista modelos, pueden declararse manualmente.

## Verificación

`pnpm exec tsc -b`

`pnpm exec vite build --configLoader runner --config vite.config.ts`

`pnpm exec tsx --tsconfig tsconfig.app.json --test tests/model-connections.test.ts tests/byok-providers.test.ts tests/harness.test.ts tests/no-provider.test.ts`

`node scripts/test-model-management.mjs` prueba la interfaz contra la previsualización en `http://127.0.0.1:4173` con servicios simulados e información de prueba. Comprueba alta y detección, envío por modelo de conversación, independencia de chats, selección del coordinador, persistencia y diseño móvil. Requiere Chrome instalado. No utiliza credenciales reales.

# Proveedores y legalidad del enrutado

> Resumen operativo para SUBSTANZE. No es asesoramiento jurídico: antes de
> comercializar, revisa los términos vigentes de cada proveedor y, si vendes a
> empresas de la UE, añade DPAs y control de región.

## Regla general

- **Construir un producto que llama a la API con TUS claves**: permitido por los
  proveedores (eres su cliente).
- **Revender claves o cuentas, o actuar como proxy crudo del proveedor**:
  normalmente prohibido. OpenAI lo prohíbe explícitamente; Anthropic y Google
  tienen restricciones equivalentes.
- **Enrutar entre proveedores** (OpenRouter y similares): es el propósito del
  servicio, pero cada Model Provider conserva el control de acceso a su modelo y
  debes cumplir sus *Model Terms* (países restringidos, entidades, contenido).

## OpenRouter

- Es un **agregador de enrutado**: una key, cientos de modelos.
- Sus [Terms](https://openrouter.ai/terms) dicen que cada proveedor conserva el
  control de acceso y que algunos son **Restricted Models** (por región o
  entidad); no puedes acceder a ellos a través del servicio.
- **BYOK** ([docs](https://openrouter.ai/docs/guides/overview/auth/byok)):
  puedes usar tus propias claves por proveedor; OpenRouter cobra el **5 %** del
  coste normal y gestiona los límites por proveedor.
- Conclusión: **usarlo es legal** para tu app; respeta los modelos restringidos
  y los términos de cada modelo.

## OpenAI, Anthropic, Google

- Permitido: tu producto llama a su API con tu clave.
- Prohibido: vender/transferir claves, revender acceso a la cuenta o ofrecer un
  proxy fino como si fueras el proveedor
  ([resumen](https://paywithlocus.com/guides/resell-api-access)).
- Ambos exigen cumplir sus políticas de uso y, para empresas, sus términos de
  servicio/DPA.

## Pesos abiertos (Llama, Gemma, Qwen, Mistral)

- **Llama**: licencia comercial, pero si superas **700 M de usuarios activos
  mensuales** necesitas licencia de Meta (irrelevante a nuestra escala).
- **Gemma**: términos con restricciones de uso; si distribuyes el modelo o
  derivados, debes incluir esas restricciones en tu acuerdo y avisar a los
  usuarios posteriores ([Gemma Terms](https://gemma.ai/resources/terms/)).
- **Qwen/Mistral**: licencias permisivas (Apache/MIT o propias) para uso
  comercial; revisa la ficha de cada peso.
- En la práctica: si usas un **agregador** (OpenRouter, Together, Fireworks…),
  el agregador ya asume la licencia del peso; tú cumples sus términos.

## Proveedores OpenAI-compatibles añadidos al catálogo

| Proveedor | Base URL | Nota |
|---|---|---|
| OpenRouter | `https://openrouter.ai/api/v1` | Agregador; BYOK con 5 % |
| Together | `https://api.together.xyz/v1` | Pesos abiertos |
| Fireworks | `https://api.fireworks.ai/inference/v1` | Pesos abiertos |
| DeepInfra | `https://api.deepinfra.com/v1/openai` | Pesos abiertos |
| Cerebras | `https://api.cerebras.ai/v1` | Inferencia rápida |
| Nebius AI Studio | `https://api.studio.nebius.com/v1` | Pesos abiertos |
| Scaleway (UE) | `https://api.scaleway.ai/v1` | Región UE (GDPR) |
| Groq, xAI, Mistral, Qwen, GLM | ya en catálogo | — |

Descubrimiento de modelos: al conectar, SUBSTANZE hace `GET /models` contra el
endpoint y añade los modelos disponibles (sin clave para endpoints locales).

## Recomendaciones para el producto

1. No revendas acceso crudo: vende **tu producto** (agentes, harness), no la API.
2. Muestra en la UI que las claves son del usuario (BYOK) y no se comparten.
3. Para clientes UE: prioriza proveedores con región UE (Scaleway, Mistral,
   Azure OpenAI con región) y documenta la transferencia de datos.
4. Los modelos con restricciones geográficas deben filtrarse por región del
   usuario (OpenRouter ya los bloquea; no los fuerces).

# Demo — Substance (El Despacho)

> Cómo correr la demo de punta a cabo en 30 segundos, y cómo saber si lo que
> ves es **verde real** o **falso verde**.
>
> El cableo que hace posible esta demo está en `src/lib/descriptor.ts`
> (lee el descriptor del auto-tuner) y `src/lib/ai-client.ts` (lo usa para
> encontrar el motor). Sin eso, la app cae silenciosamente a modo demo.

## Pre-requisitos

1. **Motor local arrancado**. Dos opciones:

   ```powershell
   # Opción A — auto-tuner completo (mide VRAM, calcula params, arranca, prueba)
   node scripts/auto-tune.ts
   #   → levanta llama-server en :8090 y escribe descriptors/phi4-mini.json

   # Opción B — a mano (recordar: --jinja NO es opcional)
   engine\bin\llama-server.exe -m <ruta-gguf> -ngl 99 -c 8192 --port 8090 --alias phi4-mini --jinja
   ```

   Alternativa sin motor propio: **Ollama** con `phi4-mini` instalado, en
   `http://localhost:11434`. SEED lo descubre solo; el `provider` será `ollama`.

2. **App en modo dev**:
   ```powershell
   pnpm dev     # o: pnpm tauri:dev
   ```

## La demo (30 segundos)

1. Abre la app → barra lateral → **El Despacho** (o escribe en el chat y pulsa
   el icono de *Activity* para ir a `/orchestrator`).
2. Escribe una idea, p.ej.:
   > *Escribe una landing de una cafetería con hero, horario y botón de reserva.*
3. **Destilar** → el orquestador convierte la idea en un prompt con propósito.
4. **Razonar** → propone análisis, tier y especialistas.
5. **Elegir equipo** → selecciona el tier (barato/mix/caro) y convoca.
6. **La Mesa** → ves el debate de los especialistas, la síntesis y el entregable.

## Verde real vs falso verde (lo más importante)

> **Coherente ≠ correcto.** La regla madre de este proyecto.

| Señal | Verde real | Falso verde |
|---|---|---|
| `provider` | `ollama` / `engine` / un cloud | **`demo`** |
| Qué pasa | El modelo real responde | Respuestas enlatadas en español |
| Cómo detectarlo | El script e2e lo aserta | En la UI no hay badge — cuidado |

**Si en cualquier momento ves `provider: demo`, el motor no se alcanzó — para.**
Estás viendo humo, no una demo. Arregla el motor antes de seguir.

El detector automático:
```bash
npx tsx scripts/test-despacho-e2e.ts
```
- Si `provider === "demo"` → FALLA ruidosamente con instrucciones de qué arreglar.
- Si `razonar()` no parsea JSON → FALLA pero el mensaje aclara que es **calidad
  del modelo**, no cableo (phi4-mini a veces no acierta el formato JSON).

## Límites honestos

- **~12 llamadas al modelo por run** del Despacho (rondas × especialistas +
  destilador + checkpoints + ejecutor). Con un modelo local pequeño, tarda.
- **Una sola GPU serializa**: las rondas "en paralelo" se turnan los mismos
  núcleos CUDA. Si parece colgado, no lo está — espera, o aborta con la X.
- **phi4-mini son 3.8B**: el debate será correcto pero poco profundo. Ningún
  cableo arregla la calidad del modelo (cuello = tamaño, no arquitectura).
- **Abortar** una run colgada: el botón de cancelar usa `AbortController`; el
  motivo queda registrado como `"abortado"` en las intervenciones.

## Script e2e (verificación completa)

```bash
# 1. Motor arrancado (ver pre-requisitos)
# 2. Correr el flujo completo con aserciones:
npx tsx scripts/test-despacho-e2e.ts
```

Salida esperada cuando todo funciona:
```
[despacho-e2e] Sondeando el motor (detector del falso verde)…
[despacho-e2e]   provider=ollama  ms=3933
[despacho-e2e] → DESTILAR…
[despacho-e2e] → RAZONAR…
[despacho-e2e]   tier=...  especialistas=N
[despacho-e2e] → CONVOCAR LA MESA (ejecutarPlan)…
✓ El Despacho completó e2e en Nms con provider real.
  Verde real: descriptor → ai-client → orquestador funciona de punta a punta.
```

## Tests offline (sin motor)

```bash
npx tsx --test tests/seed.test.ts tests/seed-project.test.ts tests/descriptor-answers.test.ts
```
33 tests en ~300ms. El último archivo (`descriptor-answers`) es el anti-regresión
del falso verde: garantiza que la alucinación de Godot nunca vuelva a dar `ok`.

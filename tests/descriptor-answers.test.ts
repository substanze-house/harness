/**
 * Tests anti-regresión del "falso verde".
 * Ejecutar:  npx tsx --test tests/descriptor-answers.test.ts
 *
 * Contexto (bitácora §2, HANDBOOK §4): el auto-tuner marcó `ok=true` a una
 * respuesta falsa de phi4-mini ("Un GGUF es un archivo de juego de Godot").
 * El test de entonces solo miraba la FORMA ("¿hay texto y no es código?"), no el
 * CONTENIDO. Coherente ≠ correcto.
 *
 * Este test clava el veredicto: la alucinación de Godot DEBE dar `ok=false` hoy
 * y siempre. Si alguien relaja la validación y vuelve a aceptarla, este test se
 * pone rojo. Es el guarda espaldas del descriptor.
 *
 * Sin red, sin modelos reales: ejerce la función pura exportada del auto-tuner.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { isLikelyCorrectGgufAnswer } from "../scripts/auto-tune.ts";

/* ------------------------------------------------------------------ */
/* El caso que DEBE fallar — la alucinación registrada                 */
/* ------------------------------------------------------------------ */

test("la alucinación de Godot se rechaza (no solo se valida la forma)", () => {
  // Texto textual del descriptor real (descriptors/phi4-mini.json → probe.note).
  const hallucination =
    "Un archivo GGUF es un archivo de juego de Godot, que contiene un juego " +
    "compilado en un formato único, incluyendo el código fuente, recursos y configuración";
  const v = isLikelyCorrectGgufAnswer(hallucination);
  assert.equal(v.ok, false, "Godot/juego nunca es una respuesta correcta sobre GGUF");
  assert.equal(v.reason, "wrong-content");
});

test("cualquier mención de 'Godot' o 'juego' se rechaza aunque el resto suene bien", () => {
  const sneaky =
    "Un GGUF es un archivo de pesos de modelo, similar a los assets de Godot.";
  const v = isLikelyCorrectGgufAnswer(sneaky);
  assert.equal(v.ok, false, "la marca de alucinación tumba el veredicto aunque haya marcas correctas");
});

/* ------------------------------------------------------------------ */
/* Los casos que DEBEN pasar — respuestas correctas                    */
/* ------------------------------------------------------------------ */

test("una respuesta correcta en español pasa", () => {
  const good =
    "Un archivo GGUF contiene los pesos cuantizados de un modelo de lenguaje, " +
    "listo para ejecutarse en llama.cpp.";
  const v = isLikelyCorrectGgufAnswer(good);
  assert.equal(v.ok, true);
  assert.equal(v.reason, "form-ok");
});

test("una respuesta correcta en inglés pasa", () => {
  const good =
    "GGUF is a file format for storing quantized model weights for inference " +
    "with llama.cpp.";
  const v = isLikelyCorrectGgufAnswer(good);
  assert.equal(v.ok, true);
});

test("respuesta breve que menciona 'pesos' y 'modelo' pasa", () => {
  const good = "Son los pesos del modelo, en formato cuantizado.";
  const v = isLikelyCorrectGgufAnswer(good);
  assert.equal(v.ok, true);
});

/* ------------------------------------------------------------------ */
/* Casos límite                                                        */
/* ------------------------------------------------------------------ */

test("texto vacío se rechaza por razón 'empty'", () => {
  assert.deepEqual(isLikelyCorrectGgufAnswer(""), { ok: false, reason: "empty" });
  assert.deepEqual(isLikelyCorrectGgufAnswer("   "), { ok: false, reason: "empty" });
});

test("texto que no alucina pero no menciona nada correcto se rechaza", () => {
  // Responde, pero sobre otra cosa — no es alucinación marcada, pero tampoco correcto.
  const offTopic = "Es un formato de imagen comprimida para la web.";
  const v = isLikelyCorrectGgufAnswer(offTopic);
  assert.equal(v.ok, false);
  assert.equal(v.reason, "wrong-content");
});

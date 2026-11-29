/**
 * Enmascara credenciales para mostrar el texto enviado sin exponerlas.
 * El contenido original se conserva: esto solo cambia lo que se dibuja
 * (inspirado en el secret-mask del chat de DSH, sin copiar su código).
 */

const TOKEN_PATTERNS: RegExp[] = [
  /\b(sk-[A-Za-z0-9]{8,})\b/g,          // OpenAI / Mistral / Anthropic
  /\b(gh[pousr]_[A-Za-z0-9]{16,})\b/g,  // GitHub
  /\b(AKIA[0-9A-Z]{16})\b/g,            // AWS access key
  /\b(AIzaSy[A-Za-z0-9_-]{20,})\b/g,     // Google
  /\b(xox[baprs]-[A-Za-z0-9-]{10,})\b/g, // Slack
  /\b(Bearer\s+)[A-Za-z0-9._-]{16,}/g,   // Bearer token
];

function maskValue(value: string): string {
  const keep = 8;
  if (value.length <= keep) return value;
  return value.slice(0, keep) + "•".repeat(Math.min(value.length - keep, 20));
}

export function maskSecrets(text: string): string {
  let out = text;
  for (const pattern of TOKEN_PATTERNS) {
    out = out.replace(pattern, (match) => maskValue(match));
  }
  return out;
}

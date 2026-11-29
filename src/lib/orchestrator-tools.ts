/**
 * Orchestrator Tools — ejecución real en el workspace.
 *
 * Los especialistas no escriben prosa sobre cómo harían algo. Escriben
 * bloques estructurados que nosotros parseamos y ejecutamos de verdad
 * sobre el workspace del Despacho.
 *
 * Protocolo basado en texto (funciona con cualquier LLM, sin depender
 * de function calling nativo que varía por provider):
 *
 *   ```WRITE: ruta/archivo.ext
 *   contenido
 *   ```
 *
 *   ```READ: ruta/archivo.ext
 *   ```
 *
 *   ```LIST
 *   ```
 *
 *   ```DELETE: ruta/archivo.ext
 *   ```
 *
 *   ```RUN_SKILL: accessibility
 *   ```
 */

import { runSkill, type SkillId, type SkillResult } from "@/lib/skills";
import type { WebsiteProject } from "@/stores/website-projects";

/* ------------------------------------------------------------------ */
/* Tipos                                                               */
/* ------------------------------------------------------------------ */

export type ToolAction =
  | { type: "write"; path: string; content: string }
  | { type: "read"; path: string }
  | { type: "list" }
  | { type: "delete"; path: string }
  | { type: "run_skill"; skill: SkillId }
  | { type: "web_read"; url: string }
  | { type: "web_search"; query: string }
  | { type: "github_search"; query: string }
  | { type: "run"; command: string }
  | { type: "agent_list" }
  | { type: "agent_create"; name: string; role: string; instructions: string }
  | { type: "agent_update"; id: string; patch: { name?: string; role?: string; instructions?: string } };

export interface ToolActionResult {
  action: ToolAction;
  ok: boolean;
  /** Output legible para inyectar como feedback al modelo. */
  output: string;
  /** Si fue un RUN_SKILL, el resultado de la skill. */
  skillResult?: SkillResult;
}

/* ------------------------------------------------------------------ */
/* Descripción de tools (se inyecta en el system prompt del ejecutor)  */
/* ------------------------------------------------------------------ */

export const TOOLS_DESCRIPTION = `## Tus herramientas (TOOLS)

Tienes herramientas para trabajar con archivos REALES. Úsalas escribiendo bloques de código con el formato exacto. Cada bloque se ejecuta de verdad.

### WRITE — crea o sobrescribe un archivo
\`\`\`WRITE: ruta/del/archivo.ext
<contenido completo del archivo>
\`\`\`
El contenido va entre los dos fences. Escribe el archivo COMPLETO, no fragmentos.

### READ — lee un archivo del workspace
\`\`\`READ: ruta/del/archivo.ext
\`\`\`
Te devuelve el contenido actual. Útil antes de modificar.

### LIST — lista todos los archivos del workspace
\`\`\`LIST
\`\`\`

### DELETE — borra un archivo
\`\`\`DELETE: ruta/del/archivo.ext
\`\`\`

### RUN_SKILL — ejecuta una auditoría sobre los archivos
\`\`\`RUN_SKILL: accessibility
\`\`\`
Skills disponibles: accessibility, performance, responsive, seo, content, brand.
Te devuelve el score (0-100) y los issues encontrados.

## Cómo trabajar

1. Escribe los archivos que tu especialidad requiere usando WRITE.
2. Si necesitas ver lo que ya existe, usa LIST o READ.
3. Si quieres verificar calidad, usa RUN_SKILL.
4. Puedes usar varias tools en una sola respuesta, en orden.
5. Después de tus tools, escribe 1-2 frases resumiendo qué hiciste.

REGLA: tu output debe contener bloques de tool. NO describas lo que harías — HAZLO escribiendo los archivos.

## CRÍTICO

Tu respuesta DEBE contener al menos un bloque WRITE. Si describes lo que harías sin escribir los archivos, tu respuesta es inútil.
Empieza por los bloques WRITE inmediatamente. La prosa explicativa va DESPUÉS de los archivos, no antes.`;

/* ------------------------------------------------------------------ */
/* Parser — extrae ToolActions del output del modelo                  */
/* ------------------------------------------------------------------ */

const SKILL_IDS = ["accessibility", "performance", "responsive", "seo", "content", "brand"];

/**
 * Detecta y parsea TODOS los bloques WRITE del output, tolerando los dos
 * formatos que producen los modelos en la práctica:
 *
 *   Formato A (estricto, el que pide el prompt):
 *     ```WRITE: ruta.html
 *     <contenido>
 *     ```
 *
 *   Formato B (lo que de hecho escriben DeepSeek y otros): el modelo omite
 *     los backticks antes de WRITE y envuelve el contenido en un fence de
 *     lenguaje (```html ... ```):
 *     WRITE: ruta.html
 *     ```html
 *     <contenido>
 *     ```
 *
 * La dificultad de B es que el contenido tiene fences anidados: hay que
 * casar el fence de apertura con el de cierre correcto. Lo hacemos buscando
 * el comando y luego emparejando fences balanceados a partir de ahí.
 *
 * Devuelve la lista de WRITE con {start, end, path, content} para que el
 * parser principal pueda descartar esas zonas del texto (extractProse).
 */
interface ParsedWrite {
  start: number; // índice del inicio del match (para extractProse)
  end: number; // índice justo después del cierre
  path: string;
  content: string;
}

function parseWrites(raw: string): ParsedWrite[] {
  const writes: ParsedWrite[] = [];
  // Comando WRITE opcionalmente precedido por ``` (grupo opcional de 3 backticks).
  // Acepta: "```WRITE: x", "WRITE: x", "```write: x" (case-insensitive).
  // Ojo: `(?:```)?` = cero o un grupo de 3 backticks. `` ```? `` sería "2 + 1 opcional".
  const cmdRe = /(?:```)?\s*WRITE\s*:\s*([^\n`]+)\n/gi;
  let m: RegExpExecArray | null;

  while ((m = cmdRe.exec(raw)) !== null) {
    const path = m[1].trim();
    if (!path) continue;
    const contentStart = m.index + m[0].length;
    const content = extractFencedContent(raw, contentStart);
    if (content == null) continue; // fence nunca cerró → no es un bloque válido
    writes.push({ start: m.index, end: content.endIndex, path, content: content.text });
  }
  return writes;
}

/**
 * Dada una posición de inicio, extrae el contenido hasta el fence de cierre
 * balanceado. Tolera:
 *  - fences de lenguaje anidados (```html ... ```) → devuelve lo de dentro
 *  - fences de tool explícitos (cualquier ``` final cierra)
 *  - ausencia de fence inicial (el contenido empieza directo)
 *
 * Si no hay ningún fence de cierre, devuelve null (no es un bloque válido).
 */
function extractFencedContent(
  raw: string,
  start: number
): { text: string; endIndex: number } | null {
  // ¿El contenido empieza con un fence de lenguaje? Si es así, lo saltamos
  // y buscamos su cierre emparejado (contando anidados).
  const rest = raw.slice(start);
  const openingFence = rest.match(/^```[a-zA-Z0-9]*\n?/);
  if (openingFence) {
    const innerStart = openingFence[0].length;
    // Buscar el fence de cierre emparejando anidados.
    let depth = 1;
    const fenceRe = /```[a-zA-Z0-9]*\n?/g;
    fenceRe.lastIndex = innerStart;
    let fm: RegExpExecArray | null;
    while ((fm = fenceRe.exec(rest)) !== null) {
      // Un fence con lenguaje (```lang) abre; un fence vacío (```) cierra.
      const isLang = /[a-zA-Z0-9]/.test(fm[0].replace(/```\s*/, "").trim());
      if (isLang) depth++;
      else depth--;
      if (depth === 0) {
        const text = rest.slice(innerStart, fm.index).replace(/\n$/, "");
        return { text, endIndex: start + fm.index + fm[0].length };
      }
    }
    return null; // nunca cerró
  }
  // Sin fence de apertura: el contenido va hasta el siguiente ``` o hasta
  // otro comando WRITE/fin de texto.
  const closeIdx = rest.indexOf("```");
  if (closeIdx === -1) {
    // Sin cierre: tomar hasta un nuevo comando WRITE o fin del texto.
    const nextCmd = rest.slice(1).search(/```?\s*(WRITE|READ|LIST|DELETE|RUN_SKILL)\b/i);
    const end = nextCmd === -1 ? rest.length : nextCmd + 1;
    return { text: rest.slice(0, end).replace(/\n$/, ""), endIndex: start + end };
  }
  return { text: rest.slice(0, closeIdx).replace(/\n$/, ""), endIndex: start + closeIdx + 3 };
}

/**
 * Parsea el output del modelo buscando bloques de tool.
 * Es tolerante: si no hay bloques válidos, devuelve [] (el texto se
 * trata como prosa normal, comportamiento fallback).
 *
 * WRITE usa el parser dedicado (tolerante a fences anidados). Los comandos
 * de una sola línea (READ/LIST/DELETE/RUN_SKILL) siguen el regex simple.
 */
export function parseToolActions(raw: string): ToolAction[] {
  const actions: ToolAction[] = [];

  // ---- WRITE: parser dedicado tolerante a formato ----
  const writes = parseWrites(raw);
  for (const w of writes) {
    actions.push({ type: "write", path: w.path, content: w.content });
  }

  // ---- READ/LIST/DELETE/RUN_SKILL: regex simple (no tienen fences anidados) ----
  // Solo se consideran si NO caen dentro de un bloque WRITE (para no
  // confundirlos con texto dentro del contenido de un archivo).
  const insideWrite = (idx: number) => writes.some((w) => idx >= w.start && idx < w.end);
  const simpleRe = /```(READ|LIST|DELETE|RUN_SKILL|RUN|WEB_READ|WEB_SEARCH|GITHUB_SEARCH)(?!_):?\s*([^\n]*)\s*```/g;
  let match: RegExpExecArray | null;
  while ((match = simpleRe.exec(raw)) !== null) {
    if (insideWrite(match.index)) continue;
    const cmd = match[1];
    const arg = (match[2] ?? "").trim();
    switch (cmd) {
      case "READ":
        if (arg) actions.push({ type: "read", path: arg });
        break;
      case "LIST":
        actions.push({ type: "list" });
        break;
      case "DELETE":
        if (arg) actions.push({ type: "delete", path: arg });
        break;
      case "RUN_SKILL":
        if (SKILL_IDS.includes(arg)) actions.push({ type: "run_skill", skill: arg as SkillId });
        break;
      case "RUN":
        if (arg) actions.push({ type: "run", command: arg });
        break;
      case "WEB_READ":
        if (arg) actions.push({ type: "web_read", url: arg });
        break;
      case "WEB_SEARCH":
        if (arg) actions.push({ type: "web_search", query: arg });
        break;
      case "GITHUB_SEARCH":
        if (arg) actions.push({ type: "github_search", query: arg });
        break;
    }
  }

  // ---- Agentes (modo creador): bloques JSON ----
  actions.push(...parseAgentBlocks(raw));

  return actions;
}

function parseAgentBlocks(raw: string): ToolAction[] {
  const out: ToolAction[] = [];
  if (/(?:^|\n)\s*(?:```)?\s*LIST_AGENTS\s*(?:```)?\s*(?:\n|$)/.test(raw)) out.push({ type: "agent_list" });
  const re = /(?:```)?\s*(CREATE_AGENT|UPDATE_AGENT)\b/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(raw)) !== null) {
    const rest = raw.slice(m.index + m[0].length);
    const json = extractJsonObject(rest);
    if (!json) continue;
    try {
      const data = JSON.parse(json);
      if (m[1] === "CREATE_AGENT" && data && typeof data.name === "string") {
        out.push({
          type: "agent_create",
          name: data.name,
          role: String(data.role ?? ""),
          instructions: String(data.instructions ?? ""),
        });
      } else if (m[1] === "UPDATE_AGENT" && data && typeof data.id === "string") {
        out.push({
          type: "agent_update",
          id: data.id,
          patch: {
            ...(typeof data.name === "string" ? { name: data.name } : {}),
            ...(typeof data.role === "string" ? { role: data.role } : {}),
            ...(typeof data.instructions === "string" ? { instructions: data.instructions } : {}),
          },
        });
      }
    } catch {
      /* JSON inválido: se ignora */
    }
    re.lastIndex = m.index + m[0].length + json.length;
  }
  return out;
}

/** Extrae el primer objeto JSON balanceado de un texto (tolera strings y escapes). */
function extractJsonObject(text: string): string | null {
  const start = text.indexOf("{");
  if (start < 0) return null;
  let depth = 0, inString = false, escaped = false;
  for (let i = start; i < text.length; i++) {
    const ch = text[i];
    if (inString) {
      if (escaped) escaped = false;
      else if (ch === "\\") escaped = true;
      else if (ch === '"') inString = false;
    } else if (ch === '"') inString = true;
    else if (ch === "{") depth++;
    else if (ch === "}") {
      depth--;
      if (depth === 0) return text.slice(start, i + 1);
    }
  }
  return null;
}

/**
 * Extrae el texto que NO es tool (la prosa del modelo entre tools).
 * Sirve para mostrar al usuario el razonamiento del especialista.
 *
 * Reusa parseWrites para saber qué zonas borrar (los bloques WRITE, que
 * pueden tener fences anidados y un regex simple no los pilla bien) y un
 * regex para los comandos de una sola línea.
 */
export function extractProse(raw: string): string {
  const writes = parseWrites(raw);
  // Construimos el texto sin las zonas WRITE, de atrás hacia adelante para
  // no desplazar índices.
  let out = raw;
  for (let i = writes.length - 1; i >= 0; i--) {
    const w = writes[i];
    out = out.slice(0, w.start) + out.slice(w.end);
  }
  // Quita los comandos simples restantes y restos de WRITE sin cerrar.
  return out
    .replace(/```(READ|LIST|DELETE|RUN_SKILL|RUN|WEB_READ|WEB_SEARCH|GITHUB_SEARCH):?\s*[^\n]*\s*```/g, "")
    .replace(/```(LIST_AGENTS|CREATE_AGENT|UPDATE_AGENT)[\s\S]*?```/g, "")
    .replace(/^(?:```)?\s*(?:CREATE_AGENT|UPDATE_AGENT)\s*\n?\s*\{[^\n]*\}\s*$/gm, "")
    .replace(/^(?:```)?\s*LIST_AGENTS\s*$/gm, "")
    .replace(/^(?:WEB_READ|WEB_SEARCH)\s*:\s*\S+\s*$/gm, "")
    .replace(/```?\s*WRITE\s*:\s*[^\n]+/gi, "")
    .trim();
}

/* ------------------------------------------------------------------ */
/* Executor — ejecuta las acciones sobre el workspace                 */
/* ------------------------------------------------------------------ */

interface WorkspaceLike {
  files: Record<string, { path: string; content: string; author: string }>;
  writeFile: (path: string, content: string, author: string) => void;
  readFile: (path: string) => { path: string; content: string; author: string } | null;
  listFiles: () => { path: string; content: string; author: string }[];
  deleteFile: (path: string) => void;
}

/**
 * Ejecuta las acciones sobre el workspace y devuelve los resultados
 * legibles (para feedback al modelo).
 *
 * Si hay RUN_SKILL, construye un WebsiteProject temporal con los archivos
 * actuales del workspace para que la skill pueda analizarlos.
 */
export async function executeActions(
  actions: ToolAction[],
  workspace: WorkspaceLike,
  author: string
): Promise<ToolActionResult[]> {
  const results: ToolActionResult[] = [];

  for (const action of actions) {
    switch (action.type) {
      case "write": {
        workspace.writeFile(action.path, action.content, author);
        results.push({
          action,
          ok: true,
          output: `✓ Escrito: ${action.path} (${action.content.length} bytes)`,
        });
        break;
      }
      case "read": {
        const file = workspace.readFile(action.path);
        if (file) {
          results.push({
            action,
            ok: true,
            output: `Contenido de ${action.path}:\n${file.content}`,
          });
        } else {
          results.push({
            action,
            ok: false,
            output: `✗ El archivo ${action.path} no existe en el workspace`,
          });
        }
        break;
      }
      case "list": {
        const files = workspace.listFiles();
        const list = files.length > 0
          ? files.map((f) => `  ${f.path} (${f.content.length} bytes, por ${f.author})`).join("\n")
          : "  (workspace vacío)";
        results.push({
          action,
          ok: true,
          output: `Archivos en el workspace (${files.length}):\n${list}`,
        });
        break;
      }
      case "delete": {
        const existed = workspace.readFile(action.path) !== null;
        workspace.deleteFile(action.path);
        results.push({
          action,
          ok: existed,
          output: existed
            ? `✓ Borrado: ${action.path}`
            : `✗ ${action.path} no existía`,
        });
        break;
      }
      case "run_skill": {
        try {
          // Construir un WebsiteProject temporal con los archivos actuales.
          const tempProject: WebsiteProject = {
            id: "temp-workspace",
            name: "workspace",
            description: "",
            type: "landing",
            style: "modern",
            status: "draft",
            brief: "",
            files: Object.values(workspace.files).map((f) => ({
              path: f.path,
              content: f.content,
            })),
            createdAt: Date.now(),
            updatedAt: Date.now(),
            deployments: [],
            tags: [],
          };
          const skillResult = await runSkill(action.skill, tempProject);
          const issuesSummary = skillResult.issues.length > 0
            ? skillResult.issues.map((i) => `  [${i.level}] ${i.message}`).join("\n")
            : "  Sin issues.";
          results.push({
            action,
            ok: true,
            output: `Skill ${action.skill}: score ${skillResult.score}, status ${skillResult.status}.\n${issuesSummary}`,
            skillResult,
          });
        } catch (e: any) {
          results.push({
            action,
            ok: false,
            output: `✗ Error ejecutando skill ${action.skill}: ${e?.message ?? String(e)}`,
          });
        }
        break;
      }
    }
  }

  return results;
}

/**
 * Formatea los resultados para inyectarlos como feedback al modelo
 * en una segunda llamada (para que pueda reaccionar a READ/RUN_SKILL).
 */
export function formatToolFeedback(results: ToolActionResult[]): string {
  if (results.length === 0) return "";
  const lines = results.map((r) => r.output);
  return `Resultado de tus tools:\n${lines.join("\n\n")}`;
}

/** ¿El output del modelo contiene bloques de tool? */
export function hasToolActions(raw: string): boolean {
  return parseToolActions(raw).length > 0;
}

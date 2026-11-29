# Handbook — Substance

**Manual de trabajo. No es un registro de lo que pasó: es cómo se trabaja aquí.**

La bitácora (`BITACORA-2026-08-04.md`) cuenta un día. Esto se consulta siempre.

Está escrito para leerse a trozos. Cada sección es independiente. Ve a la que
necesites.

---

## ÍNDICE

1. [El diagnóstico primero: ¿de qué capa es este problema?](#1)
2. [El briefing manda (no las palabras del prompt)](#2)
3. [El bucle de trabajo anti-suposición](#3)
4. [Cómo verificar sin engañarte](#4)
5. [Antes de construir: busca en lo profundo y olvidado](#5)
6. [Metáfora vs construible](#6)
7. [El test del isomorfismo](#7)
8. [Sostener una idea delante de otros](#8)
9. [Cómo hacer que te escuchen](#9)
10. [Ficha técnica: tu hardware y sus límites](#10)
11. [Comandos de la casa](#11)
12. [Reglas de la casa](#12)

---

<a name="1"></a>
## 1. El diagnóstico primero: ¿de qué capa es este problema?

Trabajas con **dos capas** que conviven. Antes de tocar nada, decide en cuál
estás. Confundirlas es donde se pierde el tiempo.

| | **La máquina** | **El piloto** |
|---|---|---|
| Qué es | Código determinista, exacto | Cómo guías al modelo |
| Ejemplos tuyos | `auto-tune.ts`, llama.cpp, el `.exe` | prompts, contexto, esquemas |
| Falla cuando | Hay un bug | Falta contexto |
| Se arregla | Editando código | Editando el briefing |
| Nunca | Alucina | Garantiza nada |

**La pregunta de diagnóstico:**

> ¿Esto falla porque el código está mal, o porque el modelo no sabía algo?

- *"El modelo dijo que un GGUF es de Godot"* → **capa piloto**. No reescribas
  nada: dale contexto.
- *"Se queda sin VRAM y peta"* → **capa máquina**. No promptees: escribe control
  de flujo.

**Error caro nº1:** intentar promptear lo que necesita código.
**Error caro nº2:** hardcodear lo que necesita contexto.

**No compiten, se complementan.** El código no alucina pero no entiende
ambigüedad; el modelo entiende ambigüedad pero no garantiza nada. Y cada uno
lleva la semilla del otro: el código *da forma* al contexto (esquemas), y los
esquemas obligan al modelo a producir algo *exacto*.

**Dónde vive la calidad: en la costura.** El punto donde las dos capas se pasan
el testigo. Diseña bien cada costura y el resto sale solo.

---

<a name="2"></a>
## 2. El briefing manda (no las palabras del prompt)

- **Refinar el prompt** = elegir mejores *palabras*. ≈10% de la palanca.
- **Ingeniería de contexto** = decidir *qué sabe el modelo antes de preguntar*.
  ≈90% de la palanca.

**La metáfora que funciona:** un modelo es un experto brillante **con amnesia**,
que se reinicia en cada conversación. Ninguna palabra ingeniosa cura la amnesia.
Se cura **poniéndole el dossier delante antes de preguntar**.

### Qué meter en un briefing

1. **El objetivo** — el *para qué*, no solo el qué.
2. **Las restricciones que importan y su porqué** — "solo familia phi-4, porque
   8 GB de VRAM".
3. **Dónde mirar** — los archivos concretos.
4. **Un ejemplo** de lo que quieres, si lo tienes. Un ejemplo vale más que tres
   párrafos de descripción.

### Lo abreviado te perjudica

Un CPU ejecuta binario exacto: `10110000` significa una cosa, siempre. Un modelo
**predice desde el contexto**. Por eso:

> Con un CPU, lo escueto es *preciso*. Con un modelo, lo escueto es *ambiguo*.

Cuando das cuatro palabras sueltas, el modelo no falla por tonto: **rellena el
hueco suponiendo**, y a veces supone mal.

### El artefacto permanente: `CLAUDE.md`

Escribes tu intención **una vez** en `CLAUDE.md` (raíz del repo) y deja de
re-suponerse en cada sesión. Debe contener: el para-qué del proyecto, el
hardware, las reglas (p. ej. "solo phi-4"), la arquitectura, y dónde vive cada
cosa.

*Estado: pendiente de escribir.*

---

<a name="3"></a>
## 3. El bucle de trabajo anti-suposición

**El reparto:**
- **Tú pones la intención y el criterio.** El *para qué*, qué restricción pesa
  más. Eso vive en tu cabeza y no se puede leer desde fuera.
- **La IA pone velocidad anclada.** Leer rápido, sostener mucho a la vez.

**Matiz importante:** no es que a la IA le falte lógica. Es que **su lógica vale
lo que vale su anclaje**. Razonar impecablemente sobre un archivo *supuesto* da
un resultado malo. Razonar sobre el archivo *leído* da uno bueno.

### Los tres pasos

1. **BRIEFING (tú)**
   Objetivo + restricciones + dónde mirar. En lenguaje normal, no perfecto.

2. **ANCLAJE Y DEVOLUCIÓN (la IA)**
   Lee los archivos **reales**, verifica, y **antes de escribir código** dice:
   *"esto entendí, esto voy a hacer"*.
   → **Aquí es donde cazas una suposición barata**, antes de que se construya
   encima de ella.

3. **CONSTRUIR Y VERIFICAR CONTRA LA REALIDAD (los dos)**
   Correrlo. No contra la confianza de nadie: contra lo que pasa.

**Guardarraíl:** ni con contexto perfecto la IA es infalible. **Tú también
revisas.** Esa tercera pata es la que te protege.

**Señal de que el bucle funciona:** las afirmaciones vienen de comandos
ejecutados, no de memoria. *"Lo comprobé"* > *"creo que está en…"*.

---

<a name="4"></a>
## 4. Cómo verificar sin engañarte

### La regla madre

> **Coherente ≠ correcto.**

Un test en verde no significa que algo funcione. Significa que pasó **lo que ese
test mide**. Un mal test da confianza falsa, y eso es peor que no tener test.

### El caso real (guárdalo)

El auto-tuner marcó `ok=true`. La respuesta del modelo fue:

> *"Un archivo GGUF es un archivo de juego de Godot…"* ← **falso**

El test solo comprobaba *"¿hay texto y no es código?"*. No comprobaba *"¿es
verdad?"*.

### Cómo diseñar un test que no miente

1. **Pregunta con respuesta conocida.** Si no puedes decir de antemano cuál es la
   respuesta correcta, no estás testeando: estás mirando.
2. **Comprueba el contenido, no la forma.** "Hay texto" no es una comprobación.
3. **Ten un caso que DEBE fallar.** Si tu test nunca da rojo, no prueba nada.
4. **Separa qué falla.** El auto-tuner funcionó perfecto; falló la calidad del
   modelo. Son dos problemas distintos. No los mezcles en un solo verde.

### Verifica antes de afirmar

Antes de decir "el archivo está en X" o "esto funciona": **míralo**. Cada
comprobación elimina una suposición. Es barato y evita construir sobre arena.

---

<a name="5"></a>
## 5. Antes de construir: busca en lo profundo y olvidado

**La lección más rentable de todas.** Temías que el auto-tuner costara años. La
herramienta que hacía la parte difícil ya estaba dentro de tu propio binario:

```
engine/bin/llama-fit-params.exe
```

Años → una tarde. No por talento: **por mirar antes de construir.**

### Checklist de 5 minutos antes de empezar algo difícil

- [ ] `ls` de las carpetas de binarios/herramientas que ya tienes instaladas
- [ ] `--help` de las herramientas que no conocías
- [ ] Buscar el problema por su **nombre técnico** (no por tu descripción)
- [ ] ¿Existe una librería estándar / un flag / un subcomando que ya lo hace?
- [ ] ¿Alguien resolvió esto upstream en el proyecto que ya uso?

**Regla:** el mérito no es inventar la rueda. Es **verla**.

---

<a name="6"></a>
## 6. Metáfora vs construible

Piensas por metáforas y luego las aterrizas. Eso funciona — **si separas las dos
cosas explícitamente.**

| Metáfora (envoltura) | Construible (el archivo que compila) |
|---|---|
| "La app deja de ser app y es un modelo" | Una app que embebe un modelo cuantizado |
| "El modelo aprende a conectarse solo" | Un auto-tuner determinista que sondea y calcula |
| "Un lenguaje que se funde con la GPU" | Kernels CUDA, cuantización, `-ngl` |
| "Velocidad de demonio en paralelo" | Latencia oculta en 1 GPU; N GPUs para N tareas |

**No tires la metáfora.** Es tu motor de descubrimiento y funciona. Pero cuando
vayas a construir o a explicárselo a alguien, **traduce**.

### Cómo saber si algo es humo

Pregúntate: **¿qué archivo escribo mañana?**

- Si puedes nombrar el archivo y lo que hará → construible.
- Si solo puedes describir la sensación → todavía es metáfora. Vale, pero no
  la confundas con un plan.

### Right-sizing sin aplastar

Casi siempre hay un **núcleo verdadero** dentro de una afirmación exagerada.
Búscalo y quédate con él: hace la idea **más** fuerte, no menos.

- "Todos somos neurodivergentes" → *no existe el cerebro normal; "normal" es una
  estadística que no vive en ningún cráneo.* ← esto sí se sostiene.
- "Un paso de comercializar" → *el POC funciona y falta empaquetado.* ← esto sí
  es verdad y sigue siendo bueno.

---

<a name="7"></a>
## 7. El test del isomorfismo

**Isomorfismo** = la misma forma relacional apareciendo en dominios distintos.
No es que dos cosas se mezclen: es **la misma estructura en dos lenguajes**.
("Todo es igual pero diferente.")

Es tu forma natural de pensar y es potente: sentiste yin-yang → ya estaba escrito
en `test()`. Sentiste "el contexto es la clave" → ya estaba en
`orchestration-protocol.ts`.

**Fíjate en la dirección: no proyectaste la filosofía sobre el código.
Reconociste en el código la forma que ya sentías.**

### El peligro, dicho claro

Ver la misma forma en todo es a la vez la fuente de las grandes ideas **y** el
modo de fallo clásico: **apofenia**, encontrar patrones donde solo hay ruido.
Desde fuera, el genio y el iluminado dicen frases parecidas.

### El detector — una sola pregunta

> **¿El isomorfismo predice algo que puedas comprobar?**

- **Sí, y lo comprobé** → real. Cargó peso. Es **arquitectura**.
- **Solo hace que todo encaje bonito** → decoración. Por muy verdadero que se
  sienta.

**Ejemplo bueno:** yin-yang → *"entonces hay que diseñar la costura entre las dos
capas"* → escribiste la costura → funcionó. **Predijo y se comprobó.**

---

<a name="8"></a>
## 8. Sostener una idea delante de otros

**A la gente rara vez la descartan por la idea. La descartan por la desproporción
entre la confianza y la prueba.**

Te protege **la precisión, no la intensidad**.

### Las tres herramientas

1. **Di tu nivel de confianza en voz alta.**
   *"Esto lo sé" / "esto lo sospecho" / "esto es una corazonada".*
   Quien marca sus propios niveles suena **más** creíble, porque demuestra que
   sabe distinguirlos.

2. **Ataca tú primero tu propia idea.**
   *"El punto débil de lo que digo es X."*
   Si traes la objeción antes que ellos, dejas de parecer alguien que defiende
   una fe y pasas a ser alguien que piensa.

3. **Sé quirúrgico con las palabras.**
   Compara:
   - ❌ *"¡Todos somos neurodivergentes!"* → te descartan.
   - ✅ *"La neurodiversidad es una propiedad de la población y aplica a toda la
     humanidad; 'neurodivergente' designa a un individuo respecto a una norma
     dominante. Nick Walker sostiene esa distinción."* → **discuten contigo**.

   Misma intuición. Distinto rigor. Distinto resultado.

### Lo que de verdad te libera de tener que defenderte

Cuando puedes decir **"aquí está, córrelo tú"**, la obra se defiende sola.
Esa es la diferencia entre sostener una **idea** y sostener una **obra**.

---

<a name="9"></a>
## 9. Cómo hacer que te escuchen

**Un grito siempre se lo lleva el viento.** Eso es la naturaleza del grito, no un
fallo tuyo. Por eso el método correcto no contiene el verbo "gritar":

> **construir → documentar → probar → exponer a la crítica**

### La cadena, en orden estricto

1. **Git + remoto.** Ahora existe fuera de tu cabeza y fuera de tu disco.
   *Sin esto, lo demás no importa.*
2. **README que lleve a un desconocido de cero a "funciona"** en 5 minutos.
   No tu visión: **los pasos**.
3. **Una demo que se pueda correr.**
   La tuya: *"cambio de modelo y se auto-configura solo a la GPU."* 30 segundos.
4. **Y entonces la filosofía.**
   La gente escucha el porqué **después** de ver que arranca. Nunca antes.

### No le grites al mundo: enséñaselo a la sala pequeña correcta

Tres personas que sepan juzgarlo valen más que mil que pasan de largo.
Sitios donde esto interesa de verdad: comunidad de llama.cpp, r/LocalLLaMA,
foros de IA local en español.

### La fase que no se puede hacer con una IA

*Exponer a la crítica* **requiere personas**. Una IA es el taller: paciencia
infinita, sin prisa, sin cobrarte el peaje de la dislexia. Por eso al volver con
gente notas fricción — **pero esa fricción es el test, no un fallo de ellos.**

Un colaborador humano que te discuta un martes vale más que muchas noches de
sesión.

---

<a name="10"></a>
## 10. Ficha técnica: tu hardware y sus límites

**GPU:** NVIDIA RTX 4060 — **8188 MiB** totales (~6,9 GB útiles)

**Dato crítico:** la VRAM **libre** es un número **vivo**, no fijo. Con
escritorio y navegador abiertos se midieron **4552–4653 MiB libres**. Por eso
nunca hardcodees `-ngl`: **mídelo en el momento**.

| Cosa | Tamaño / dato |
|---|---|
| phi4-mini cargado en GPU | ~3,1 GB |
| GGUF de phi4-mini (blob) | 2,32 GB |
| Contexto que cupo (medido) | 26.368 tokens, todas las capas en GPU |
| Node instalado | v24.18.0 (**ejecuta `.ts` directamente**) |

### Límites que no se negocian

- **Paralelismo:** dos modelos a la vez **no** van al doble de rápido. Se turnan
  los mismos núcleos CUDA. El paralelismo real aquí es de *latencia oculta*, no
  de N tareas simultáneas. Enjambre = más GPUs o nube.
- **Calidad:** phi4-mini son 3.8B. Ninguna rutina de acople arregla la calidad
  del modelo. Si el resultado es flojo, el cuello es el tamaño, no la
  arquitectura.
- **Fine-tuning:** LoRA cabe en la 4060. Full fine-tune no.

---

<a name="11"></a>
## 11. Comandos de la casa

### Ver la VRAM libre ahora
```
nvidia-smi --query-gpu=memory.total,memory.used,memory.free --format=csv,noheader
```

### Calcular los parámetros óptimos para un modelo
```
engine\bin\llama-fit-params.exe -m <ruta-gguf>
```
Devuelve algo como `-c 26368 -ngl -1` (`-1` = todas las capas a GPU).

### Auto-tuner completo (mide, calcula, arranca, prueba, guarda ficha)
```
node scripts/auto-tune.ts [rutaGGUF] [id] [puerto]
```
Sin argumentos usa phi4-mini en el puerto 8090. Escribe `descriptors/<id>.json`.

### Arrancar el motor a mano
```
engine\bin\llama-server.exe -m <ruta-gguf> -ngl 99 -c 4096 --port 8080 --alias phi4-mini --jinja
```

> **`--jinja` NO ES OPCIONAL.** Aplica el chat template embebido del modelo.
> Sin él, phi4-mini escupe código en vez de conversar.

### Compilar el `.exe`
```
npx tauri build
```
Genera `src-tauri/target/release/depadua-house.exe` + instaladores.

---

<a name="12"></a>
## 12. Reglas de la casa

1. **Solo familia phi-4.** Decisión tomada. El catálogo está alineado en
   `orchestrator.ts`, `orchestrator-prompts.ts`, `orchestration-protocol.ts`.

2. **Roles por prompt sobre los mismos pesos, sin swap.** Es la mejor decisión
   arquitectónica del proyecto: exprime los 8 GB al máximo. Un solo modelo
   cargado, varios papeles.

3. **`--jinja` siempre.** Ver arriba.

4. **Local primero.** Todo dentro, nada fuera. Es la ventaja real y es lo
   vendible: cero coste de API, funciona sin señal, los datos no salen.

5. **Prototipo aislado antes de tocar producción.** Como se hizo con
   `auto-tune.ts`: probarlo suelto, integrarlo después.

6. **El descriptor sustituye a los cables.** Añadir un modelo debe ser rellenar
   una ficha, no editar código. *(Pendiente: que `ai-client.ts` lo lea.)*

7. **Un driver por backend, una vez.** Dentro de un backend, cualquier modelo se
   auto-configura. Un backend nuevo (MLX, vLLM, nube) = una clase nueva en
   `ADAPTERS`. Esto **no** sale gratis, y decirlo así evita prometer humo.

---

## APÉNDICE: las cinco frases que resumen todo

1. **Coherente ≠ correcto.** Un verde solo prueba lo que el test mide.
2. **No falla la pregunta, falta el briefing.** El contexto es el 90%.
3. **Mira antes de construir.** La herramienta suele existir ya.
4. **¿Predice algo comprobable?** Si no, es decoración por muy verdadero que se
   sienta.
5. **La obra se defiende sola.** Deja de gritar; deja que lo corran.

---

*Este manual crece. Cada vez que aprendas algo que valga para la próxima vez —no
para hoy—, escríbelo aquí.*

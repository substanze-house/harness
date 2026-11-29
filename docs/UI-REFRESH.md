# Renovación visual del estudio — 2026-11-29

GATE: FAIL 16 (Taste Skill 2.5.1, ronda 2 de 3).

El evaluador de Taste Skill comprueba una landing promocional de pantalla completa. Esta entrega conserva una aplicación de escritorio con barra lateral, cabecera persistente y paneles de desplazamiento. No se ha modificado el evaluador ni se han ocultado hallazgos. Las comprobaciones específicas de la aplicación se describen abajo.

## Dirección

Estudio creativo con superficies de tinta y papel salvia, tipografía de mayor escala, líneas precisas y el monograma original. Sorteo de Taste Skill: soot-pale-lime / Funnel; adaptación a la tipografía ya cargada, el acento configurable de la house y los temas existentes. La portada funciona como un folio: marca, acciones principales, seis herramientas y acceso al orquestador local. Textos en español e inglés. Los contadores y el registro usan los datos reales de los stores.

El nuevo aspecto está en `src/styles/studio-direction.css`, cargado después de los estilos existentes. Se limita a `.workspace-shell`. La portada y el saludo del chat tienen una nueva composición; la cabecera y la navegación tienen jerarquía, contraste y nombres accesibles. Se conserva la configuración de fuentes y el color de acento del usuario. El papel salvia de la portada forma parte de esta composición.

Sin fotografías, imágenes externas, cifras inventadas, nuevas dependencias ni bucles de animación. El monograma es el SVG propio existente. Movimiento de entrada breve y respuestas al puntero, con respeto de `prefers-reduced-motion`.

## Verificación del prototipo

- TypeScript: correcto.
- Navegador: 9 rutas a 1440, 1024, 768, 390 y 320 píxeles (45 combinaciones). Sin desbordamiento horizontal del documento ni errores JavaScript sin capturar. Navegación lateral y compositor dentro del ancho disponible.
- Seis accesos de herramientas, creación de chat y proyecto, enlace al orquestador local y contracción de la barra lateral.
- Español/inglés: cambio sin perder el borrador; actualización de `html.lang`.
- Temas claro y oscuro; movimiento reducido.
- Revisión visual de capturas de inicio, chat, orquestador, estudios y ajustes en escritorio y móvil.
- Datos de navegador aislados y peticiones externas bloqueadas: no se han consumido créditos ni arrancado motores. Estas pruebas no validan inferencia real ni el ejecutable nativo Tauri.

## Resultado del evaluador de Taste Skill

Se corrigieron dos hallazgos reales: contraste del foco de teclado de la acción principal y rotación decorativa del monograma. No se añadieron exenciones. Permanecen 16 hallazgos:

| Regla | Hallazgos | Motivo de la limitación |
| --- | ---: | --- |
| no-visual | 1 | Espera un porcentaje de fotos o simulaciones de producto en una página que ya es la aplicación real. |
| copy-headline | 1 | Interpreta el título de ruta «Inicio» como un titular de venta. |
| moment-none | 1 | Exige una sección promocional animada. |
| hero-screen | 2 | Interpreta el panel desplazable de inicio y el acceso al orquestador como un único hero que debe caber en una pantalla. |
| section-height | 1 | Exige secciones de una o dos pantallas completas desde el borde de la ventana. |
| one-section | 2 | Exige la estructura de secciones del kit promocional en el contenedor de React. |
| one-heading | 1 | Cuenta los encabezados de los paneles como encabezados de un mismo hero. |
| container-edges | 6 | Interpreta la barra lateral y los márgenes del panel central como márgenes asimétricos de una landing. |
| container | 1 | Exige la clase `.wrap` del kit. |

El evaluador mantiene 16 avisos no bloqueantes sobre convenciones de copy, navegación y estructura promocional. No se declara que Taste Skill haya dado PASS. Su salida completa permanece en la carpeta de revisión del prototipo.

## Alcance y reversión

Cambian `src/main.tsx`, `src/views/WelcomeView.tsx`, el saludo de `src/views/ChatView.tsx`, `src/components/layout/TopBar.tsx`, los nombres de navegación de `src/components/layout/Sidebar.tsx` y la nueva hoja de estilos. No cambian proveedores, orquestación, inferencia, permisos de archivos ni persistencia.

La copia anterior a esta entrega se guardó en `C:/SubstanzeHouse/studio/harness-design-review/original-source`. La revisión y capturas están junto a esa carpeta. Se respetaron los cambios locales que ya existían en el repositorio.

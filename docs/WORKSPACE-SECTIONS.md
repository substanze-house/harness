# Estilo compartido del orquestador y Ajustes

`src/styles/workspace-sections.css` se importa después de `workspace.css`. Sus estilos quedan limitados a `.workspace-page`, `.settings-page` y `.orchestrator-page`. Estas vistas comparten las superficies, tipografía, radios y acento `--primary` con el chat. Los estados de error y éxito tienen contraste específico para tema claro y oscuro.

Los componentes Card exponen `data-slot` para aplicar el estilo de las secciones sin depender de cadenas de clases de Tailwind ni cambiar la apariencia de otras vistas.

## Orquestador

La cabecera muestra el progreso Idea → Plan → Equipo → Mesa. La elección explícita del coordinador y su estado están en una tarjeta propia; los detalles de conexión se abren en un diálogo. Las fases conservan sus acciones y permiten plegar su contenido con estado `aria-expanded`. Las opciones del equipo muestran su selección con `aria-pressed`; los modelos configurados se muestran antes que los no configurados, sin cambiar la lógica de asignación.

Las tarjetas de fase, controles principales, selección del equipo, resultado y streaming usan la misma jerarquía visual. Verde y rojo quedan reservados a estados; la elección activa usa el acento del house. El orquestador conserva su modelo independiente del chat.

## Ajustes

La navegación por secciones es vertical en escritorio y horizontal por debajo de 1100 px. La orientación de Radix se actualiza para conservar las teclas de navegación correctas. Modelos, Preferencias, Personalización, Datos y Acerca de mantienen sus acciones. Los interruptores de preferencias tienen etiquetas asociadas y los botones de tema indican su estado.

Los valores de conexión, modelos, autenticación, preferencias y datos no cambian por el rediseño. La barra técnica inferior se omite en chat, orquestador y Ajustes; sus estados siguen disponibles en la barra lateral.

## Comprobación

- `node scripts/test-uniform-sections.mjs`: secciones, persistencia de preferencias, temas, teclado, modelo independiente, comprobación de conexión, error 402 breve sin cambio automático, plan/equipo, plegado y adaptación a 1100/2560/390 px.
- `node scripts/test-model-management.mjs`: alta de proveedores y selección efectiva para chat y orquestador.
- `node scripts/test-workspace-design.mjs`: controles del chat, esfuerzo, colaboración, permisos, desplazamiento y temas.

Las pruebas de interfaz utilizan almacenamiento aislado y proveedores simulados, sin gastar saldo de cuentas personales.

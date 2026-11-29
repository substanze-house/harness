# Espacio de trabajo SUBSTANZE — 29 de noviembre de 2026

Esta iteración aplica al Harness las conclusiones del estudio de Hermes 0.23.5, conservando el monograma, nombre, tipografías de la house, acento configurable, temas e idiomas de SUBSTANZE. La referencia es su organización del trabajo: sesiones, pestañas, compositor próximo a los controles y paneles opcionales. No incorpora código de Hermes ni una simulación de terminal.

## Comportamiento

- La barra lateral mantiene todas las herramientas y añade acceso permanente a sesiones y proyectos, búsqueda y agrupación de conversaciones destacadas. Se conservan las acciones existentes para destacar y eliminar conversaciones.
- Las vistas visitadas, conversaciones y proyectos se abren como pestañas. Cerrar una pestaña solo cierra su acceso visual; no elimina datos. Las flechas izquierda/derecha, Inicio y Fin cambian entre pestañas y trasladan el foco. `Ctrl+N`/`Cmd+N` abre una conversación, y `Ctrl+K`/`Cmd+K` conserva la paleta existente.
- El chat ocupa el espacio principal y el compositor queda al pie. Se mantienen selección de proveedor/modelo, razonamiento, modos, colaboración, archivos, carpetas, permisos, voz y streaming.
- Cada conversación tiene su borrador independiente en memoria. Cambiar de pestaña o de herramienta no lo mezcla con otra conversación. Los borradores no se escriben en localStorage; cerrar o recargar la aplicación los descarta, al igual que ocurría con el borrador local anterior.
- El botón de panel de la cabecera abre Contexto: conversación activa, mensajes, proveedor/modelo, carpetas autorizadas y proyecto vinculado. Sus selectores de densidad y ancho usan el registro de ajustes existente. El acceso y el registro del orquestador local siguen disponibles.
- La nueva barra inferior muestra el modelo seleccionado y el estado registrado del motor del estudio. No declara una conexión lista por tener una credencial. El orquestador conserva su identidad local reservada.
- La portada conserva los accesos existentes con una composición más compacta; en las vistas de trabajo la prioridad es el contenido.

## Implementación

`src/stores/workspace-ui.ts` contiene solo estado de presentación. Persiste contracción de barra lateral, sección de biblioteca y visibilidad de Contexto bajo `substanze-workspace-ui`. Pestañas y borradores permanecen en memoria. No migra ni modifica los registros de conversaciones, proyectos, claves ni proveedores.

Los nuevos componentes son `WorkspaceTabs`, `WorkspaceInspector` y `WorkspaceStatus`, integrados en `AppLayout`. `src/styles/workbench.css` se limita a `.workbench` y se carga después de la dirección visual anterior. Los fondos grafito y papel complementan el color de acento existente. No hay nuevas dependencias.

No cambian los transportes, endpoints, selección de modelos, permisos de archivos, motor nativo ni arquitectura del orquestador. El panel es una vista de los datos existentes y las preferencias de lectura; no concede permisos ni selecciona colaboradores por sí mismo.

## Verificación

El prototipo se creó en `C:/SubstanzeHouse/studio/harness-workspace-prototype` a partir del estado actual del Harness. No se copiaron archivos `.env`.

La comprobación aislada recorre inicio, chat, orquestador, sitios, imágenes, vídeo, audio, archivos y ajustes a 1440, 1100, 768, 390 y 320 píxeles. Comprueba pestañas, conservación de conversaciones al cerrar pestañas, separación de borradores, búsqueda, proyectos, panel, ancho/densidad, español/inglés, ambos temas y dos envíos simulados con identificadores de modelo distintos. Las peticiones externas se bloquean y los datos de prueba no entran en el perfil real. El primer recorrido completó 45 combinaciones sin desbordamiento horizontal del documento o panel principal ni errores de JavaScript.

La comprobación se repitió sobre el Harness aplicado y pasó, incluida la navegación de pestañas con teclado. Una prueba adicional verifica el título y el contexto del proyecto abierto. TypeScript y la compilación web finalizaron correctamente.

Se compiló un ejecutable nativo con `tauri/custom-protocol`, incluyendo los recursos finales. El nombre alternativo `SUBSTANZE-workspace-final.exe` permite conservar los ejecutables y ventanas anteriores, que Windows mantenía bloqueados. Se comprobó su proceso y ventana titulada SUBSTANZE. El control visual de Windows no respondió al terminar, por lo que no se declara una inspección visual directa de esa ventana nativa. Las capturas y comprobaciones visuales descritas arriba proceden del navegador de prueba aislado. Las pruebas con respuestas simuladas validan el encaminamiento del modelo y la interfaz; no sustituyen una prueba de inferencia real.

Las capturas y resultados están en `C:/SubstanzeHouse/studio/harness-workspace-review`. La copia de los cinco archivos anteriores a esta iteración está en su subcarpeta `original-source`. Los archivos nuevos se pueden identificar en el apartado de implementación. Se respetan los demás cambios locales del repositorio.

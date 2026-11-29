# Chat y navegación de Depadua House

El chat vacío reúne bienvenida, compositor y sugerencias en un conjunto centrado. Al existir mensajes, el historial ocupa el espacio disponible y el compositor se acopla al pie. Las sugerencias preparan un borrador sin enviarlo.

## Componentes

- `src/views/ChatView.tsx`: distribución vacía/activa, adjuntos, entrada de texto, dictado, envío y cancelación. El desplazamiento se realiza sobre el viewport de Radix, no sobre su contenedor.
- `src/components/chat/ChatControls.tsx`: permisos y carpetas a la izquierda; modelo, esfuerzo/opciones y envío a la derecha. La colaboración y el modo de conversación están en un menú accesible. Carpetas, conexión y revisor conservan sus diálogos.
- `src/components/models/ModelPicker.tsx`: la variante `compact` solo modifica el disparador. Conserva la elección explícita de proveedor y modelo y la confirmación «Usar este modelo».
- `src/components/layout/Sidebar.tsx`: navegación y conversaciones. Actividades del orquestador y estado del sistema se consultan en secciones desplegables.
- `src/styles/workspace.css`: superficies claras/oscuras, composición, espaciado y adaptación del chat y la navegación. Los estilos están limitados a las clases del espacio de trabajo. El acento utiliza `--primary` del house.

Importar `workspace.css` después de `index.css` en `main.tsx`: las utilidades base de Tailwind no deben sobrescribir los ajustes del compositor.

El ancho del chat y compositor comparte `--chat-width` (900 px). En pantallas pequeñas los grupos de controles ocupan filas separadas. Los menús permiten navegación por teclado y los estilos respetan la preferencia de movimiento reducido. La barra técnica inferior permanece en las otras vistas y se omite en el chat.

La capa visual conserva los permisos nativos, las credenciales, el modelo por conversación y la ejecución real de colaboración. El estado «Proveedor accesible» corresponde a catálogo y «Modelo conectado» a una respuesta confirmada; no se presupone crédito disponible.

## Verificación

`node scripts/test-workspace-design.mjs` comprueba la posición de bienvenida/compositor, ausencia de solapamientos, elección exacta, esfuerzo enviado, permisos, colaboración, fallo 402, orquestador independiente, desplazamiento de respuestas largas, teclado y temas claro/oscuro a 1100, 2560 y 390 px.

`node scripts/test-model-management.mjs` comprueba el alta de proveedores y su uso en chat y orquestador. `test-explicit-chat.mjs` ejecuta el recorrido completo del diseño actual.

Las pruebas utilizan respuestas simuladas y almacenamiento aislado, sin credenciales personales ni llamadas de pago.

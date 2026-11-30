# Identidad Umbral de Substanze House

Umbral es la identidad elegida por Antonio para la aplicación y substanze.ai. Sustituye la dirección Plano y la combinación anterior. La marca utiliza dos umbrales abiertos; el arte desarrolla espacios conectados mediante luz cian y planos violetas.

Paleta: fondo #050D17, superficie #0D1C2A, texto #F4F8FB, cian #37D8F3, turquesa #16D1CF y violeta #8272E8 reservado al arte. Los estados que antes usaban rojo se presentan en azul conservando su texto e icono de error.

Tipografía: Georgia para marca y títulos editoriales, Inter para navegación y conversación, JetBrains Mono para código y datos auxiliares. Inter y JetBrains Mono se sirven localmente. Las respuestas utilizan Inter, incluidos sus títulos: la tipografía de marca no se impone a la lectura técnica.

La capa compartida es src/styles/umbral.css. Se carga al final de main.tsx y cubre navegación, chat, formularios, estudios creativos, archivos, ajustes, orquestador y componentes emergentes. Los fondos y el texto conservan una variante clara para la preferencia de tema existente. El arte aparece en bienvenida y estados vacíos; no se sitúa detrás de una conversación con mensajes.

La actualización de houseVersion 3 modifica marca y fuentes, conservando los datos del agente, sus instrucciones y los textos personales. No cambia conversaciones, modelos, claves ni la preferencia de tema. El identificador de escritorio com.depadua.house se conserva. El ejecutable de producción se llama substanze-house.exe.

## Lectura del chat

Párrafos y listas con espaciado propio; títulos proporcionados al texto; ancho de lectura acotado y adaptable a la preferencia del usuario. El código en bloque se separa del código en línea, incluidos los bloques sin lenguaje declarado. Cada bloque permite copiar el contenido completo y ampliar los fragmentos largos. Las tablas tienen desplazamiento horizontal dentro de su región y acceso por teclado. La actividad de colaboración se muestra en un desplegable independiente, sin ocupar el cuerpo principal de la respuesta. Se incorpora copiar respuesta.

Durante el streaming solo se sigue la respuesta cuando el lector permanece cerca del final. Al subir a revisar el texto se mantiene su posición y aparece Ver última respuesta. Una conversación nueva restablece el seguimiento. No se cambia el texto producido por el modelo.

## Comprobaciones

123 pruebas correctas, incluidas cuatro de renderizado de párrafos, listas, tablas, código y HTML no ejecutable, y una de conservación del agente al actualizar la identidad. Compilación TypeScript/Vite correcta. Revisadas las pantallas de inicio, chat, vídeo, imágenes, audio, archivos, ajustes, orquestador y sistema de diseño. La captura de lectura utiliza el componente MessageRow real con contenido de prueba, sin llamadas a proveedores ni conversaciones personales.

Se generaron instaladores Windows NSIS y MSI con el nuevo icono. Los instaladores se entregan preparados; no se ejecutaron automáticamente ni se cerró ninguna app del usuario.

## Referencias de investigación

Se estudió una selección de los paquetes instalados mediante REA y lectura estática de sus recursos. Codex aporta componentes que usan un ancho de conversación acotado y separaciones específicas de Markdown. El estudio previo de Hermes se reutilizó tras verificar que el SHA-256 del paquete instalado sigue siendo el mismo. El análisis de DeepSeek y Claude cubre sus recursos seleccionados de escritorio; no verifica cómo se presenta una respuesta remota completa. Los hallazgos no equivalen a una prueba dinámica de esos programas. No se copió su implementación ni se incorporaron sus recursos al producto.

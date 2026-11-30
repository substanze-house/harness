# Robot de SubstanzeHouse

La identidad actual es el robot cian de ojos grandes. Sustituye al oso y al monograma; se conserva el arte Umbral como fondo.

El símbolo estático para web e iconos está en `public/brand/robot-icon.svg`. `src/components/BrandMark.tsx` contiene la misma geometría y sus expresiones. La animación se activa solo en el chat. La barra lateral y los iconos de escritorio permanecen estáticos.

`src/components/chat/ChatRobot.tsx` obtiene el estado del último mensaje asistente: pendiente o streaming vacío → pensando; streaming con texto → respondiendo; error → confundido. Tras completar una respuesta muestra una sonrisa breve. Al escribir, el robot mira con curiosidad. El estado no interpreta el tono del texto ni modifica la inferencia.

El botón Gestos permite probar expresiones durante 4,5 segundos en el compañero del compositor. La bienvenida central muestra el nombre ampliado sin recuadro ni robot. Una respuesta activa tiene prioridad; cambiar de conversación no arrastra la expresión de prueba. Escape cierra el selector. Se respeta `prefers-reduced-motion`.

Validado en navegador con estados de chat controlados, sin peticiones a proveedores: sincronización entre robots, vencimiento de vista previa, vuelta al reposo, error, cambio de conversación y movimiento reducido. Revisado a 320, 390, 1100, 1440 y 3840 px. Compilaciones de interfaz y escritorio de Windows verificadas.

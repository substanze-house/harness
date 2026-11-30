# SubstanzeHouse

**Comprehensive Harness · Never Lost Context**

Estudio de IA de escritorio en desarrollo, creado por Antonio Jose De Padua Perez. Reúne conversación, herramientas, agentes, archivos y proveedores de modelos en un mismo espacio de trabajo.

![Chat de SubstanzeHouse](docs/images/robot-chat.webp)

## La interfaz actual

- Espacio de trabajo con pestañas, sesiones, proyectos y búsqueda.
- Borradores independientes por conversación y un compositor con controles al pie.
- Robot cian como identidad del producto y compañero del chat.
- Gestos ligados al estado del chat: curiosidad al escribir, pensamiento mientras espera, boca animada al recibir texto, sonrisa al terminar y confusión ante errores.
- Vista previa de expresiones desde **Gestos**, junto al área de escritura.
- Bienvenida sin recuadro ni robot central, con el nombre SubstanzeHouse ampliado.
- Temas claro y oscuro, incluida la barra nativa de Windows. Las animaciones respetan la preferencia de movimiento reducido.
- Lectura de respuestas con Markdown, tablas, bloques de código, copia y seguimiento de la respuesta.

![Vista previa de los gestos](docs/images/robot-gestures.webp)

Las capturas proceden de la aplicación con un perfil vacío de demostración. No contienen conversaciones personales ni respuestas inventadas.

## Capacidades

El chat permite seleccionar proveedores y modelos, adjuntar archivos y trabajar con carpetas autorizadas. La aplicación incorpora espacios para sitios web, imágenes, vídeo, audio y archivos, además de un orquestador local. Cada capacidad requiere su configuración y un motor o proveedor compatible. La presencia de un espacio en la interfaz no implica que todos sus flujos estén terminados.

El robot representa estados de la interfaz; no interpreta emociones ni cambia las respuestas del modelo. Los detalles de los proveedores y el orquestador se documentan en [docs/MODEL-PROVIDERS.md](docs/MODEL-PROVIDERS.md) y [docs/LOCAL-ORCHESTRATOR.md](docs/LOCAL-ORCHESTRATOR.md).

## Desarrollo

Requiere Node.js, Rust y los requisitos de compilación de Tauri para el sistema operativo.

```sh
git clone https://github.com/substanze-house/harness.git
cd harness
pnpm install
pnpm dev
```

Aplicación de escritorio:

```sh
pnpm tauri:dev
pnpm build
pnpm tauri:build
```

Los instaladores se generan en `src-tauri/target/release/bundle`. Las claves y configuraciones locales no se incluyen en el repositorio. El ejecutable de Windows se llama `substanze-house.exe`.

## Código y diseño

React · TypeScript · Tauri · Rust. La identidad conserva los fondos azul oscuro, el acento cian y la tipografía Inter. El símbolo está en [public/brand/robot-icon.svg](public/brand/robot-icon.svg); la versión animada vive en `src/components/BrandMark.tsx`. El estado y la vista previa se coordinan en `src/components/chat/ChatRobot.tsx`.

[substanze.ai](https://substanze.ai) · [Perfil de Substanze House](https://github.com/substanze-house)

## Licencia y autoría

Copyright © 2026 Antonio Jose De Padua Perez. Construido por su autor con ayuda de herramientas de IA.

Esta versión permite a empresas y evaluadores consultar, descargar, compilar y probar el proyecto para valorar una candidatura o posible colaboración profesional. Otros usos requieren autorización previa por escrito: substanze@substanze.ai. Consulta las condiciones completas en [LICENSE](LICENSE).

El repositorio es visible públicamente para facilitar la evaluación; las condiciones actuales no son una licencia de código abierto. **El historial contiene versiones bajo MIT: sus permisos no se revocan y el código de esas versiones sigue sujeto a MIT.** Las licencias de dependencias y otros componentes de terceros también se conservan.

# Diseño compartido de Inicio, Websites y estudios

Las seis vistas restantes usan `.workspace-page` y los mismos colores, tipografía, superficies y acento del chat. `workspace-studios.css` se carga después de los estilos de las otras secciones. La actividad y las estadísticas técnicas quedan accesibles en la barra lateral; la franja técnica inferior se omite en todas las vistas.

Inicio es un panel de accesos, proyectos recientes y actividad real. Los estudios comparten una cabecera, una tarjeta de controles y otra de resultados; en pantallas estrechas pasan a una sola columna. Websites y Archivos comparten búsqueda, filtros, tarjetas y estados vacíos. La edición de proyectos mantiene código, vista previa, auditorías y publicación; el código se edita en una única superficie, sin duplicar su contenido en un segundo panel de texto.

Las opciones de formato, estilo y modelo exponen `aria-pressed`; las áreas de descripción y código tienen etiquetas accesibles. La publicación y las llamadas de generación mantienen sus funciones existentes.

## Correcciones descubiertas durante la revisión

- La galería de Imágenes creaba un array nuevo dentro del selector de Zustand 5. Esto provocaba un ciclo de renderizado. Ahora se suscribe a `items` y deriva las imágenes con `useMemo`, manteniendo estable la dependencia del efecto que obtiene sus URL.
- La ruta `/websites` redirigía al primer proyecto cuando existían proyectos y ocultaba la lista. Ahora la ruta muestra la colección; `/websites/:projectId` sigue abriendo el detalle y seleccionando el proyecto.
- El acceso a un chat desde Inicio respeta el modelo configurado para conversaciones nuevas.

## Verificación

`node scripts/test-studio-design.mjs` recorre las seis secciones y el editor: temas claro/oscuro, escritorio y móvil, opciones de medios, avisos sin credencial, filtros y vistas de proyectos, carga de archivos de prueba, edición y creación de proyectos, navegación código/vista previa y vuelta a la lista.

El almacenamiento de la prueba es independiente. Las peticiones remotas se interceptan y no se realizan generaciones de pago. El inicializador de datos de prueba se limita a la ventana principal, sin ejecutarse dentro del iframe de vista previa.

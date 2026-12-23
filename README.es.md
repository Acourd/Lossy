<p align="center">
  <img src="docs/banner-es-v2.png" alt="Lossy: guarda tus conversaciones de ChatGPT y llévalas a otra IA" width="100%">
</p>

<p align="center">
  <img src="https://img.shields.io/badge/licencia-MIT-green" alt="Licencia MIT">
  <img src="https://img.shields.io/badge/versi%C3%B3n-1.6.1-blue" alt="Versión 1.6.1">
  <img src="https://img.shields.io/badge/navegador-Chrome%20%7C%20Edge-informational" alt="Funciona en Chrome y Edge">
  <img src="https://img.shields.io/badge/backend-ninguno-brightgreen" alt="Sin backend">
</p>

<p align="center">
  <a href="README.md">English</a> · <strong>Español</strong>
</p>

**Tus conversaciones de IA, listas para el siguiente modelo que uses.**

Lossy guarda tus conversaciones de **ChatGPT, Gemini y Claude** en tu navegador, las organiza en proyectos y prepara el contexto que necesitas para seguir en otro lugar. Cada exportación incluye enlaces a su origen y un recibo de integridad, así que siempre sabes qué llevaste contigo.

<p align="center">
  <img src="docs/showcase-es-v2.png" alt="Lossy en uso: la ventana emergente de captura, la biblioteca y una transferencia en preparación" width="100%">
</p>

## Qué puedes hacer

- Guardar conversaciones de **ChatGPT, Gemini y Claude** con un clic, incluidas imágenes, tablas, bloques de código y gráficas.
- Seleccionar mensajes específicos directo en ChatGPT, Gemini o Claude con el selector flotante en página (rango con Mayús+Clic, «Solo IA», copia limpia o exportación Markdown selectiva).
- Organizar las conversaciones en proyectos con objetivo, decisiones, preguntas abiertas y siguiente paso.
- Exportar a Markdown (archivo único o ZIP con `assets/`), Obsidian, HTML offline autónomo, PDF (rápido o Estudio de Documentos Crystal Obsidian con vista previa), Word (DOCX), PNG, JSON o TXT.
- Sincronizar el tema Claro, Oscuro o Sistema entre Popup, Workspace y Estudio de Documentos.
- Buscar en todo lo que guardaste. La búsqueda se hace en tu equipo.
- Preparar un paquete de contexto para Claude u otra IA, con resumen y recibo de integridad.

## Tus datos se quedan contigo

- Sin backend, sin telemetría y sin servidores que reciban tu historial.
- Lossy no tiene cuentas propias.
- Las imágenes se validan por firma binaria real (PNG de 8 bytes, JPEG, GIF, WebP y AVIF ISO-BMFF) y las capturas visuales verifican pestaña y URL exacta antes y después.
- Las credenciales de tu sesión solo se usan mientras se ejecuta una acción. Nunca se guardan ni se exportan.
- Todo lo que guardas vive en tu navegador.

## Empieza en minutos

1. Descarga este repositorio como ZIP o clónalo.
2. Abre `chrome://extensions` y activa el **Modo de desarrollador**.
3. Pulsa **Cargar descomprimida** y elige la carpeta `extension`.
4. Recarga tu pestaña de ChatGPT, Gemini o Claude y abre Lossy desde el menú de extensiones.

## Conviene saber

- Lossy está disponible en español e inglés (cámbialo cuando quieras en Configuración).
- Lossy es un proyecto independiente. No está afiliado a OpenAI, Google ni Anthropic.
- La captura en vivo funciona con ChatGPT, Gemini y Claude. Si ChatGPT cambia sus páginas internas, Lossy lee el DOM en su lugar, o puedes importar tu exportación oficial de ChatGPT.

## Licencia

Distribuido bajo la [licencia MIT](LICENSE).

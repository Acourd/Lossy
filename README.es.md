<p align="center">
  <img src="docs/banner-es-v3.png" alt="Lossy: guarda tus conversaciones de ChatGPT, Gemini y Claude y llévalas a otra IA" width="100%">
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
  <img src="docs/trailer-es-v3.webp" alt="Tráiler de Lossy Crystal Obsidian (vista previa animada): popup de captura, biblioteca, Estudio de Documentos e integridad offline" width="100%">
</p>

## Qué puedes hacer

- Guardar conversaciones de **ChatGPT, Gemini y Claude** con un clic, incluidas imágenes, tablas, bloques de código y gráficas.
- Seleccionar mensajes específicos directo en ChatGPT, Gemini o Claude con el selector flotante en página (rango con `Mayús+Clic`, «Solo IA», copia limpia o exportación Markdown selectiva).
- Organizar las conversaciones en proyectos con objetivo, decisiones, preguntas abiertas y siguiente paso.
- Exportar a Markdown (archivo único o ZIP con `assets/`), Obsidian, HTML offline autónomo, PDF (rápido o **Estudio de Documentos Crystal Obsidian** con vista previa), Word (DOCX), PNG, JSON o TXT.
- Sincronizar el tema **Oscuro, Claro o Sistema** automáticamente entre Popup, Workspace y Estudio de Documentos.
- Buscar en todo lo que guardaste. La búsqueda se hace en tu equipo.
- Preparar un paquete de contexto para Claude u otra IA, con resumen y recibo de integridad SHA-256.

## Crystal Obsidian en modo oscuro y claro

<table>
  <tr>
    <td align="center" width="50%"><img src="docs/screenshots/es/popup.png" alt="Popup de Lossy en modo oscuro Crystal Obsidian" width="320"><br><sub>Modo oscuro</sub></td>
    <td align="center" width="50%"><img src="docs/screenshots/es/popup-light.png" alt="Popup de Lossy en modo claro Crystal Obsidian" width="320"><br><sub>Modo claro</sub></td>
  </tr>
</table>

<p align="center">
  <img src="docs/screenshots/es/biblioteca.png" alt="Biblioteca de Lossy en Crystal Obsidian" width="100%">
</p>

<p align="center">
  <img src="docs/screenshots/es/documents.png" alt="Estudio de Documentos de Lossy con vista previa y aviso de captura parcial" width="100%">
</p>

## Tus datos se quedan contigo

- Sin backend, sin telemetría y sin servidores que reciban tu historial.
- Lossy no tiene cuentas propias ni dependencias externas de npm en tiempo de ejecución.
- Las imágenes se validan por firma binaria real (PNG de 8 bytes, JPEG, GIF, WebP y AVIF ISO-BMFF) y las capturas visuales verifican pestaña y URL exacta antes y después.
- Las capturas basadas solo en DOM (Gemini/Claude) se marcan honestamente como parciales en el popup, biblioteca, HTML autónomo, vista previa PDF y Markdown.
- Las credenciales de tu sesión solo se usan mientras se ejecuta una acción. Nunca se guardan ni se exportan.
- Matriz completa de permisos y controles de seguridad: [docs/SECURITY_AND_PERMISSIONS.md](docs/SECURITY_AND_PERMISSIONS.md).

## Empieza en minutos

1. Descarga este repositorio como ZIP o clónalo.
2. Abre `chrome://extensions` y activa el **Modo de desarrollador**.
3. Pulsa **Cargar descomprimida** y elige la carpeta `extension`.
4. Recarga tu pestaña de ChatGPT, Gemini o Claude y abre Lossy desde el menú de extensiones.

## Conviene saber

- Popup, Workspace y Estudio de Documentos están disponibles en español e inglés (cámbialo cuando quieras en Configuración).
- Lossy es un proyecto independiente. No está afiliado a OpenAI, Google ni Anthropic.
- La captura en vivo funciona con ChatGPT, Gemini y Claude. Si ChatGPT cambia sus páginas internas, Lossy lee el DOM en su lugar, o puedes importar tu exportación oficial de ChatGPT.

## Licencia

Distribuido bajo la [licencia MIT](LICENSE).

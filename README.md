<p align="center">
  <img src="docs/banner-en-v2.png" alt="Lossy: save your ChatGPT conversations and take them to any AI" width="100%">
</p>

<p align="center">
  <img src="https://img.shields.io/badge/license-MIT-green" alt="License: MIT">
  <img src="https://img.shields.io/badge/version-1.6.1-blue" alt="Version 1.6.1">
  <img src="https://img.shields.io/badge/browser-Chrome%20%7C%20Edge-informational" alt="Works in Chrome and Edge">
  <img src="https://img.shields.io/badge/backend-none-brightgreen" alt="No backend">
</p>

<p align="center">
  <strong>English</strong> · <a href="README.es.md">Español</a>
</p>

**Your AI conversations, ready for the next model you use.**

Lossy keeps your **ChatGPT, Gemini, and Claude** conversations in your browser, organizes them into projects, and packs the context you need to continue somewhere else. Every export includes links to its source and an integrity receipt, so you always know exactly what you carried over.

<p align="center">
  <img src="docs/showcase-en-v2.png" alt="Lossy in action: the capture popup, the library, and a transfer being prepared" width="100%">
</p>

## What you can do

- Save conversations from **ChatGPT, Gemini, and Claude** with one click, including images, tables, code blocks, and charts.
- Select specific turns directly inside ChatGPT, Gemini, or Claude with the floating in-page selector (Shift+Click range, "AI only", clean copy, or selective Markdown export).
- Keep every project in order: its goal, its decisions, its open questions, and a clear next step, all in one place.
- Export to Markdown (single file or ZIP with `assets/`), Obsidian, standalone offline HTML, PDF (quick PDF or Crystal Obsidian Document Studio with print preview), Word (DOCX), PNG, JSON, or TXT.
- Sync Light, Dark, or System appearance across Popup, Workspace, and Document Studio.
- Search runs entirely on your device.
- Send your context to Claude or another AI as a pack: a summary plus an integrity receipt that shows exactly what you carried over.

## Your data stays yours

- No backend, no telemetry, no servers that receive your history.
- Lossy has no accounts of its own.
- Images are validated by binary magic bytes (full 8-byte PNG, JPEG, GIF, WebP, ISO-BMFF AVIF) and visible-tab captures verify exact tab ID and URL before and after capture.
- Session credentials live in memory only while an action runs. They are never saved or exported.
- Everything you save stays in your browser.

## Get started

1. Download this repository as a ZIP, or clone it.
2. Open `chrome://extensions` and turn on **Developer mode**.
3. Click **Load unpacked** and choose the `extension` folder.
4. Refresh your ChatGPT, Gemini, or Claude tab and open Lossy from the extensions menu.

## Good to know

- Lossy supports English and Spanish (switch anytime in Workspace Settings).
- Lossy is an independent project. It is not affiliated with OpenAI, Google, or Anthropic.
- Live capture works with ChatGPT, Gemini, and Claude. If ChatGPT changes its internal pages, Lossy reads the DOM instead, or you can import your official ChatGPT export.

## License

Released under the [MIT license](LICENSE).

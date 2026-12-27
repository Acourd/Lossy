'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const i18n = require('../../extension/src/core/i18n/translator.js');
const { TEXT, PATTERNS } = require('../../extension/src/core/i18n/en_strings.js');

test('translates a known label and keeps the surrounding spaces', () => {
  assert.equal(i18n.translateText('  Biblioteca  '), '  Library  ');
});

test('leaves Spanish text without an entry unchanged', () => {
  assert.equal(i18n.translateText('Texto sin entrada registrada'), 'Texto sin entrada registrada');
});

test('translates variable messages through patterns and keeps their numbers', () => {
  assert.equal(i18n.translateText('2 mensajes capturados'), '2 messages captured');
  assert.equal(i18n.translateText('1 mensaje capturado'), '1 message captured');
  assert.equal(i18n.translateText('Exportación rápida TXT'), 'Quick TXT export');
  assert.equal(i18n.translateText('Actualizado: hace 5 min'), 'Updated 5 min ago');
  assert.equal(i18n.translateText('3 de 5 imágenes guardadas · Disponibles sin conexión.'), '3 of 5 images saved · Available offline.');
});

test('translates only when the browser language is English', () => {
  assert.equal(i18n.isEnglishLanguage('en-US'), true);
  assert.equal(i18n.isEnglishLanguage('en'), true);
  assert.equal(i18n.isEnglishLanguage('en_GB'), true);
  assert.equal(i18n.isEnglishLanguage('es-ES'), false);
  assert.equal(i18n.isEnglishLanguage('engl'), false);
  assert.equal(i18n.isEnglishLanguage(''), false);
  assert.equal(i18n.isEnglishLanguage(undefined), false);
});

test('English output is not translated again', () => {
  const english = i18n.translateText('Biblioteca');
  assert.equal(i18n.translateText(english), english);
});

test('English is the default language and Spanish is used only when chosen', () => {
  i18n.setLanguage('en');
  assert.equal(i18n.getLanguage(), 'en');
  assert.equal(i18n.translateText('Biblioteca'), 'Library');
  i18n.setLanguage('es');
  assert.equal(i18n.getLanguage(), 'es');
  assert.equal(i18n.translateText('Biblioteca'), 'Biblioteca');
  i18n.setLanguage('fr');
  assert.equal(i18n.getLanguage(), 'en', 'un idioma no soportado vuelve al inglés');
  i18n.setLanguage('en');
});

test('dictionary keys are trimmed, non-empty, and map to a different English text', () => {
  for (const [spanish, english] of Object.entries(TEXT)) {
    assert.equal(spanish, spanish.trim(), `La clave tiene espacios sobrantes: "${spanish}"`);
    assert.ok(spanish.length > 0);
    assert.equal(typeof english, 'string');
    assert.ok(english.trim().length > 0, `Sin traducción para "${spanish}"`);
  }
});

test('every pattern replacement only refers to groups its regular expression defines', () => {
  for (const [pattern, replacement] of PATTERNS) {
    const groups = new RegExp(`${pattern.source}|`).exec('').length - 1;
    const referenced = [...replacement.matchAll(/\$(\d)/g)].map(match => Number(match[1]));
    for (const index of referenced) {
      assert.ok(index >= 1 && index <= groups, `${pattern} usa $${index} sin grupo correspondiente`);
    }
  }
});

test('translates Document Studio controls and dynamic status messages to English', () => {
  i18n.setLanguage('en');
  assert.equal(i18n.translateText('Documentos'), 'Documents');
  assert.equal(i18n.translateText('En este navegador'), 'In this browser');
  assert.equal(i18n.translateText('Modo claro'), 'Light mode');
  assert.equal(i18n.translateText('Guardar PDF'), 'Save PDF');
  assert.equal(i18n.translateText('14 mensajes seleccionados'), '14 messages selected');
  assert.equal(i18n.translateText('14 mensajes · 3 imágenes incluidas'), '14 messages · 3 images included');
  assert.equal(i18n.translateText('Usuario · 1'), 'User · 1');
  assert.equal(i18n.translateText('A4 · Vertical'), 'A4 · Portrait');
  assert.equal(i18n.translateText('Una o más fuentes son capturas parciales (solo mensajes disponibles en el DOM).'), 'One or more sources are partial captures (only messages available in the DOM).');
});

test('manifest default_locale is en, _locales keys match, and claude/gemini inject i18n scripts', () => {
  const fs = require('node:fs');
  const path = require('node:path');
  const manifest = JSON.parse(fs.readFileSync(path.join(__dirname, '../../extension/manifest.json'), 'utf8'));
  const enMsgs = JSON.parse(fs.readFileSync(path.join(__dirname, '../../extension/_locales/en/messages.json'), 'utf8'));
  const esMsgs = JSON.parse(fs.readFileSync(path.join(__dirname, '../../extension/_locales/es/messages.json'), 'utf8'));

  assert.equal(manifest.default_locale, 'en');
  assert.deepEqual(Object.keys(enMsgs).sort(), Object.keys(esMsgs).sort());
  for (const key of Object.keys(enMsgs)) {
    assert.ok(enMsgs[key].message && enMsgs[key].message.trim().length > 0, `Missing EN message for ${key}`);
    assert.ok(esMsgs[key].message && esMsgs[key].message.trim().length > 0, `Missing ES message for ${key}`);
  }

  for (const entry of manifest.content_scripts) {
    assert.ok(entry.js.includes('src/core/i18n/en_strings.js'), `Missing en_strings.js for ${entry.matches.join(',')}`);
    assert.ok(entry.js.includes('src/core/i18n/translator.js'), `Missing translator.js for ${entry.matches.join(',')}`);
    assert.ok(entry.js.indexOf('src/core/i18n/en_strings.js') < entry.js.indexOf('src/core/i18n/translator.js'));
    assert.ok(entry.js.indexOf('src/core/i18n/translator.js') < entry.js.indexOf('src/content/inpage_selector.js'));
  }
});

test('inpage_selector translates visible labels cleanly in EN default and ES mode', () => {
  const selectorMod = require('../../extension/src/content/inpage_selector.js');
  i18n.setLanguage('en');
  selectorMod.setLanguage('en');
  assert.equal(i18n.translateText('Seleccionar'), 'Select');
  assert.equal(i18n.translateText('Seleccionado'), 'Selected');
  assert.equal(i18n.translateText('Solo IA'), 'AI only');
  assert.equal(i18n.translateText('Copiar limpio'), 'Copy clean');
  assert.equal(i18n.translateText('Exportar MD'), 'Export MD');
  assert.equal(i18n.translateText('2 de 5 mensajes'), '2 of 5 messages');
  assert.equal(i18n.translateText('Copiados 3 mensajes'), 'Copied 3 messages');
  assert.equal(i18n.translateText('Exportados 3 mensajes (.md)'), 'Exported 3 messages (.md)');
  assert.equal(i18n.translateText('Seleccionar mensaje 4'), 'Select message 4');

  const mdEn = selectorMod.buildSelectedMarkdown([{ role: 'user', text: 'Hello' }, { role: 'assistant', text: 'Hi' }], { platform: 'claude' });
  assert.ok(mdEn.includes('### 1. User'));
  assert.ok(mdEn.includes('# Selected conversation'));
  assert.ok(!mdEn.includes('Usuario'));

  selectorMod.setLanguage('es');
  i18n.setLanguage('es');
  const mdEs = selectorMod.buildSelectedMarkdown([{ role: 'user', text: 'Hola' }], { platform: 'gemini' });
  assert.ok(mdEs.includes('### 1. Usuario'));
  assert.ok(mdEs.includes('# Conversación seleccionada'));
  selectorMod.setLanguage('en');
  i18n.setLanguage('en');
});

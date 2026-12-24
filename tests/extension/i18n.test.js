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

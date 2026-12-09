/* eslint-disable @typescript-eslint/no-require-imports -- Node loads the TypeScript module without a separate runner. */
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const ts = require('typescript');
require.extensions['.ts'] = (module, filename) => {
  module._compile(ts.transpileModule(fs.readFileSync(filename, 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS } }).outputText, filename);
};
const { infographics, moveGalleryIndex } = require('./infographics.ts');

test('gallery brief: navigation stops at both ends and moves between entries', () => {
  assert.equal(moveGalleryIndex(0, -1, 2), 0);
  assert.equal(moveGalleryIndex(0, 1, 2), 1);
  assert.equal(moveGalleryIndex(1, 1, 2), 1);
  assert.equal(moveGalleryIndex(1, -1, 2), 0);
});

test('gallery brief: the first infographic provides its four takeaways', () => {
  assert.equal(infographics[0].title, 'How the Internet Moves Data: Layers 3, 4, & 7');
  assert.equal(infographics[0].takeaways.length, 4);
});

test('web request infographic follows the first gallery entry', () => {
  assert.equal(infographics[1].title, 'The Journey of a Web Request');
  assert.equal(infographics[1].filename, '02-journey-of-a-web-request.jpeg');
  assert.equal(infographics[1].takeaways.length, 4);
});

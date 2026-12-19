#!/usr/bin/env node
// Build script: inline CSS, body, Three.js r158 and all game modules into a single offline HTML file.
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = p => fs.readFileSync(path.join(root, p), 'utf8');
const template = read('src/index.template.html');
const styles = read('src/styles.css');
const body = read('src/body.html');
let three = read('vendor/three.min.js');

// The UMD build starts with: console.warn('... deprecated ...'),  followed by the factory expression.
// Strip the deprecation warning but keep the comma-expression intact (replace the call with `void 0`).
if (/^console\.warn\(/.test(three)) {
  const m = three.match(/^console\.warn\([^\n]*\),\n/);
  if (!m) throw new Error('three.min.js: unexpected deprecation header');
  three = 'void 0,\n' + three.slice(m[0].length);
}
if (!/function\(t,e\)/.test(three.slice(0, 800))) throw new Error('three.min.js unexpected header');
if (/<\/script/i.test(three)) throw new Error('three.min.js contains a closing script tag');

const jsDir = path.join(root, 'src/js');
const files = fs.readdirSync(jsDir).filter(f => /^\d\d_.+\.js$/.test(f)).sort();
const expected = ['00_core.js', '01_audio.js', '02_weapons.js', '03_level.js', '04_fx.js', '05_player.js', '06_ai.js', '07_strategy.js', '08_ui.js', '09_main.js', '10_vehicles.js', '11_jungle.js', '12_warfare.js', '13_command.js', '14_personas.js', '15_decisions.js', '16_battlefield.js', '17_aircraft.js', '18_airwar.js'];
if (files.join(',') !== expected.join(',')) throw new Error('Unexpected module list: ' + files.join(','));
let scripts = '';
for (const f of files) {
  scripts += `\n/* ===== ${f} ===== */\n` + fs.readFileSync(path.join(jsDir, f), 'utf8') + '\n';
  if (/<\/script/i.test(scripts)) throw new Error('Game scripts contain a closing script tag');
}

let html = template;
const put = (marker, value) => { if (!html.includes(marker)) throw new Error('Missing marker ' + marker); html = html.replace(marker, () => value); };

// i18n: runtime + dictionaries are inlined as one early <script> so the hooks are installed
// before any game module runs. Dictionaries are authored as JSON, emitted as one object literal.
const i18nRuntime = read('src/i18n/runtime.js');
if (!i18nRuntime.includes('/*__DICTS__*/')) throw new Error('i18n/runtime.js missing /*__DICTS__*/ marker');
const i18nLangs = ['en', 'fr', 'de', 'ja'];
const dicts = {};
for (const l of i18nLangs) {
  let d;
  try { d = JSON.parse(read('src/i18n/' + l + '.json')); } catch (e) { throw new Error('src/i18n/' + l + '.json is not valid JSON: ' + e.message); }
  if (!d || typeof d !== 'object' || Array.isArray(d)) throw new Error('src/i18n/' + l + '.json is not an object');
  dicts[l] = d;
}
const enKeys = Object.keys(dicts.en);
for (const l of i18nLangs) {
  if (l === 'en') continue;
  const miss = enKeys.filter(k => typeof dicts[l][k] !== 'string');
  if (miss.length) throw new Error('src/i18n/' + l + '.json missing ' + miss.length + ' keys, e.g. ' + JSON.stringify(miss.slice(0, 5)));
}
const dictJs = JSON.stringify(dicts);
if (/<\/script/i.test(dictJs)) throw new Error('Dictionary contains a closing script tag');
const i18n = i18nRuntime.replace('/*__DICTS__*/', () => dictJs);
if (/<\/script/i.test(i18n)) throw new Error('i18n bundle contains a closing script tag');

put('/*__STYLES__*/', styles);
put('<!--__BODY__-->', body);
put('/*__I18N__*/', i18n);
put('/*__THREE__*/', three);
put('/*__SCRIPTS__*/', scripts);

const outPath = path.join(root, 'BREACH_PROTOCOL.html');
fs.writeFileSync(outPath, html, 'utf8');
const st = fs.statSync(outPath);
const sha = crypto.createHash('sha256').update(html).digest('hex');
console.log(JSON.stringify({ out: outPath, bytes: st.size, kb: +(st.size / 1024).toFixed(1), mb: +(st.size / 1048576).toFixed(2), sha256: sha.slice(0, 16), modules: files.length, i18nLangs, i18nKeys: Object.fromEntries(i18nLangs.map(l => [l, Object.keys(dicts[l]).length])) }, null, 2));

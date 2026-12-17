// Bundles the game into one self-contained HTML file: dist/driver-legendz.html
// (CSS and all game modules inlined; only Three.js and the font load from CDNs).
// Usage: node tools/build-single.js
const fs = require('fs');
const path = require('path');
const root = path.join(__dirname, '..');
const read = (p) => fs.readFileSync(path.join(root, p), 'utf8');

// dependency order: every module appears after the modules it imports
const ORDER = [
  'js/config.js', 'js/data.js', 'js/save.js', 'js/audio/audio.js', 'js/game/input.js', 'js/cars/models.js', 'js/game/track.js',
  'js/game/effects.js', 'js/game/postfx.js', 'js/ui/icons.js', 'js/ui/fx.js', 'js/ui/ui.js', 'js/showroom.js', 'js/game/race.js', 'js/main.js',
];

const threeImports = new Set();
let code = '';
for (const file of ORDER) {
  const out = [];
  for (const line of read(file).split(/\r?\n/)) {
    const imp = line.match(/^import .* from ['"]([^'"]+)['"];?\s*$/);
    if (imp) {
      if (imp[1].startsWith('three')) threeImports.add(line.trim());
      else if (!imp[1].startsWith('.')) throw new Error(`${file}: unexpected import ${imp[1]}`);
      continue; // relative imports disappear: everything shares one module scope
    }
    if (/^export \{[^}]*\};?\s*$/.test(line)) continue;
    out.push(line.replace(/^export (default )?(?=(async )?(const|let|function|class)\b)/, ''));
  }
  code += `\n// ===== ${file} =====\n${out.join('\n')}\n`;
}
code = [...threeImports].join('\n') + '\n' + code;

const html = read('index.html');
const head = html.match(/<head>([\s\S]*?)<\/head>/)[1];
const body = html.match(/<body>([\s\S]*?)<\/body>/)[1].replace(/<script type="module" src="js\/main\.js[^"]*"><\/script>\s*/, '');
const importmap = head.match(/<script type="importmap">[\s\S]*?<\/script>/)[0];
const fonts = head.match(/<link href="https:\/\/fonts\.googleapis[^>]*>/)[0];
const css = read('css/style.css');

// keep the output pure ASCII so it renders right whatever charset the host assumes
const hex = (c) => c.codePointAt(0).toString(16).padStart(4, '0');
const asciiJs = (s) => s.replace(/[^\x00-\x7F]/gu, (c) => [...c].length && c.codePointAt(0) > 0xffff ? `\\u{${hex(c)}}` : `\\u${hex(c)}`);
const asciiHtml = (s) => s.replace(/[^\x00-\x7F]/gu, (c) => `&#x${hex(c)};`);
const asciiCss = (s) => s.replace(/[^\x00-\x7F]/gu, (c) => `\\${hex(c)} `);

const page = asciiHtml(`<title>DRIVER LEGENDZ</title>
<meta name="description" content="Original neon arcade racer">
${fonts}
<style>
`) + asciiCss(css) + asciiHtml(`
</style>
${importmap}
${body}
<script type="module">
`) + asciiJs(code.replace(/<\/script/gi, '<\\/script')) + `
</script>
`;

fs.mkdirSync(path.join(root, 'dist'), { recursive: true });
fs.writeFileSync(path.join(root, 'dist', 'driver-legendz.html'), page);
fs.writeFileSync(path.join(root, 'dist', 'bundle-check.mjs'), code); // for `node --check`
console.log(`dist/driver-legendz.html written (${(page.length / 1024).toFixed(0)} KB)`);

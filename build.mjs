// node build.mjs   joins src/ and the fonts into one index.html
import { readFileSync as read, writeFileSync } from 'fs';
const plain = f => read('src/' + f, 'utf8').replace(/^import .*$/gm, '').replace(/^export /gm, '');
const font = (name, file, w) => `@font-face{font-family:"${name}";font-weight:${w};src:url(data:font/woff2;base64,${read('font/' + file).toString('base64')})}`;
const css = font('Londrina Solid', 'londrina-solid.woff2', 400) + font('Karla', 'karla.woff2', '200 800') + read('src/style.css', 'utf8');
const solver = plain('solver.js');
const js = `const WORKER = ${JSON.stringify(solver + plain('worker.js'))};\n${solver}${plain('outline.js')}${plain('doodles.js')}${plain('picks.js')}{\n${plain('app.js')}\n}`;
writeFileSync('index.html', read('src/index.html', 'utf8').replace('/*STYLE*/', () => css).replace('/*SCRIPT*/', () => js.replace(/<\/script/g, '<\\/script')));

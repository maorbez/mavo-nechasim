// Static Pages serves the HTML directly. Embed the approved paths at build time,
// so scrolling never swaps image requests or depends on a browser SVG mask.
import {readFileSync, readdirSync} from 'node:fs';
import {join} from 'node:path';

export function* sitePages(dir = '.') {
  for (const entry of readdirSync(dir, {withFileTypes:true})) {
    if (entry.name.startsWith('.') || entry.name === 'node_modules') continue;
    const file = join(dir, entry.name);
    if (entry.isDirectory()) yield* sitePages(file);
    else if (entry.isFile() && file.endsWith('.html')) yield file;
  }
}

export function buildBrand(emit) {
  const source = readFileSync('assets/brand/mavo-inline.svg', 'utf8');
  const groups = Array.from(source.matchAll(/<g>(.*?)<\/g>/gs), match => match[1]);
  if (groups.length !== 2) throw Error('Expected the MAVO symbol and lettering');
  const [symbol, lettering] = groups;
  const mark = '<g id="mavo-symbol" fill-rule="evenodd">' + symbol + '</g>';
  const favicon = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 128 128" width="128" height="128">' +
    '<rect width="128" height="128" rx="24" fill="#F8F3E9"/>' +
    '<svg x="8" y="18" width="112" height="92" viewBox="13 4 676 433" fill="#242424" fill-rule="evenodd">' +
    symbol + '</svg></svg>\n';
  emit('assets/brand/favicon-v39.svg', favicon);
  for (const file of sitePages()) {
    const html = readFileSync(file, 'utf8');
    const updated = html.replace(/(<svg data-mavo="(mark|full|footer)"[^>]*>).*?<\/svg>/gs,
      (_, tag, kind) => {
        const key = kind === 'footer' ? '<use href="#mavo-symbol"></use>' : mark;
        return tag + key + (kind === 'mark' ? '' : lettering) + '</svg>';
      });
    if (updated !== html) emit(file, updated);
  }
}

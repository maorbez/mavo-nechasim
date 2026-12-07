'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const ROOT = path.resolve(__dirname, '..');
const EXPECTED_OG = 'https://mavorealestate.com/assets/brand/mavo-share-v38.png';
const PAGES = [
  'index.html',
  'search.html',
  'looking.html',
  'share.html',
  'wa.html',
  'bat-yam.html',
  'florentin.html',
  'kerem-hateimanim.html',
  'lev-hair.html',
  'neve-tzedek.html',
  'north-tel-aviv.html',
  'privacy.html',
  'accessibility.html',
  'en/index.html',
  'fr/index.html',
  'es/index.html',
  'de/index.html',
  'ar/index.html',
  'receipt/index.html',
  'receipt/office.html',
];

test('shared website OG image exists and is a 1200x630 PNG', () => {
  const file = path.join(ROOT, 'assets/brand/mavo-share-v38.png');
  const buf = fs.readFileSync(file);
  assert.equal(buf.subarray(0, 8).toString('hex'), '89504e470d0a1a0a');
  const width = buf.readUInt32BE(16);
  const height = buf.readUInt32BE(20);
  assert.equal(width, 1200);
  assert.equal(height, 630);
});

test('every public and shared HTML page declares complete 1200x630 OG and Twitter cards', () => {
  for (const rel of PAGES) {
    const html = fs.readFileSync(path.join(ROOT, rel), 'utf8');
    const head = html.split('</head>', 1)[0];
    assert.match(head, /property="og:type"\s+content="website"/, `${rel}: missing og:type`);
    assert.match(head, /property="og:site_name"\s+content="[^"]+"/, `${rel}: missing og:site_name`);
    assert.match(head, /property="og:title"\s+content="[^"]+"/, `${rel}: missing og:title`);
    assert.match(head, /property="og:description"\s+content="[^"]+"/, `${rel}: missing og:description`);
    assert.ok(head.includes(`property="og:image" content="${EXPECTED_OG}"`), `${rel}: og:image must point to ${EXPECTED_OG}`);
    assert.match(head, /property="og:image:type"\s+content="image\/png"/, `${rel}: missing og:image:type`);
    assert.match(head, /property="og:image:width"\s+content="1200"/, `${rel}: og:image:width must be 1200`);
    assert.match(head, /property="og:image:height"\s+content="630"/, `${rel}: og:image:height must be 630`);
    assert.match(head, /name="twitter:card"\s+content="summary_large_image"/, `${rel}: twitter:card must be summary_large_image`);
    assert.ok(head.includes(`name="twitter:image" content="${EXPECTED_OG}"`), `${rel}: twitter:image must point to ${EXPECTED_OG}`);
  }
});

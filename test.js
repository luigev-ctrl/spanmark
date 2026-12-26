// Run with: node --test
const test = require('node:test');
const assert = require('node:assert/strict');
const S = require('./core.js');

test('parses TSV, skips header and keeps literal quotes', () => {
  assert.deepEqual(S.parseTable('\uFEFFSource\tTarget\r\n"Hi" all\t"Hola"\r\n\r\n', '\t'),
    [{ source: '"Hi" all', target: '"Hola"' }]);
});

test('parses CSV with quotes, commas and line breaks', () => {
  assert.deepEqual(S.parseTable('"a, b","say ""x""\nnow"\n', ','),
    [{ source: 'a, b', target: 'say "x"\nnow' }]);
});

test('counts words in Latin and Armenian text', () => {
  assert.equal(S.countWords("Don't call 1-800-555 today."), 4);
  assert.equal(S.countWords('Բարև ձեզ։'), 2);
});

test('scores penalty points per source words', () => {
  const r = S.score([{ source: 'one two three four five six seven eight nine ten', target: '' }],
    [{ severity: 'Minor' }, { severity: 'Major' }]);
  assert.equal(r.points, 6);
  assert.equal(r.perThousand, 600);
  assert.equal(r.quality, 40);
});

test('splits overlapping labels without losing text', () => {
  const p = S.pieces('abcdef', [{ start: 1, end: 4 }, { start: 3, end: 5 }]);
  assert.equal(p.map(x => x.text).join(''), 'abcdef');
  assert.deepEqual(p.map(x => x.labels.length), [0, 1, 2, 1, 0]);
});

test('exports CSV and neutralises spreadsheet formulas', () => {
  const csv = S.toCSV([{ source: 's', target: '=1+1' }],
    [{ segment: 0, side: 'target', start: 0, end: 4, category: 'Accuracy', severity: 'Minor', comment: 'a,b' }]);
  assert.equal(csv.split('\r\n')[1], "1,s,'=1+1,target,'=1+1,Accuracy,Minor,\"a,b\"");
});

test('rejects project files with out-of-range labels', () => {
  const label = { segment: 0, side: 'target', start: 0, end: 9, category: 'Style', severity: 'Minor' };
  assert.equal(S.validProject({ segments: [{ source: 'a', target: 'b' }], labels: [label] }), false);
  assert.equal(S.validProject({ segments: [{ source: 'a', target: 'b' }], labels: [{ ...label, end: 1 }] }), true);
});

// Pure logic: parsing, scoring, export. Runs in the browser and in Node (tests).
(function (root) {
  'use strict';

  const CATEGORIES = ['Accuracy', 'Terminology', 'Fluency', 'Style', 'Locale', 'Formatting'];
  const SEVERITIES = { Minor: 1, Major: 5, Critical: 10 };

  // Delimited text with RFC 4180 quoting.
  function parseDelimited(text, delimiter) {
    const rows = [];
    let row = [], field = '', quoted = false;
    for (let i = 0; i < text.length; i++) {
      const c = text[i];
      if (quoted) {
        if (c === '"' && text[i + 1] === '"') { field += '"'; i++; }
        else if (c === '"') quoted = false;
        else field += c;
      } else if (c === '"' && field === '') quoted = true;
      else if (c === delimiter) { row.push(field); field = ''; }
      else if (c === '\n' || c === '\r') {
        if (c === '\r' && text[i + 1] === '\n') i++;
        row.push(field); rows.push(row); row = []; field = '';
      } else field += c;
    }
    if (field !== '' || row.length) { row.push(field); rows.push(row); }
    return rows.filter(r => r.some(f => f.trim() !== ''));
  }

  // Two columns: source, target. A "source,target" header row is skipped.
  // Tab-separated text is not unquoted, because CAT tool copies keep quotes literal.
  function parseTable(text, delimiter) {
    text = text.replace(/^\uFEFF/, '');
    const rows = delimiter === '\t'
      ? text.split(/\r\n|\r|\n/).filter(l => l.trim() !== '').map(l => l.split('\t'))
      : parseDelimited(text, delimiter);
    if (rows.length && /^source$/i.test(rows[0][0].trim()) && /^target$/i.test((rows[0][1] || '').trim())) rows.shift();
    return rows.map(r => ({ source: r[0] || '', target: r[1] || '' }));
  }

  function countWords(text) {
    return (text.match(/[\p{L}\p{N}]+(?:['’\-.,][\p{L}\p{N}]+)*/gu) || []).length;
  }

  // Penalty points per 1000 source words; quality = 100 - penalty / 10, floored at 0.
  function score(segments, labels) {
    const words = segments.reduce((n, s) => n + countWords(s.source), 0);
    const points = labels.reduce((n, l) => n + (SEVERITIES[l.severity] || 0), 0);
    const perThousand = words ? points * 1000 / words : 0;
    return { words, points, perThousand, quality: words ? Math.max(0, 100 - perThousand / 10) : null };
  }

  // Splits text into plain and highlighted pieces; overlapping labels are supported.
  function pieces(text, labels) {
    const cuts = new Set([0, text.length]);
    labels.forEach(l => { cuts.add(l.start); cuts.add(l.end); });
    const points = [...cuts].filter(p => p >= 0 && p <= text.length).sort((a, b) => a - b);
    return points.slice(0, -1).map((start, i) => ({
      text: text.slice(start, points[i + 1]),
      labels: labels.filter(l => l.start <= start && l.end >= points[i + 1])
    }));
  }

  function csvCell(value) {
    let s = String(value == null ? '' : value);
    // Stop spreadsheet apps from running a cell as a formula.
    if (/^[=+\-@\t\r]/.test(s)) s = "'" + s;
    return /[",\r\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
  }

  function toCSV(segments, labels) {
    const head = ['segment', 'source', 'target', 'side', 'marked_text', 'category', 'severity', 'comment'];
    const lines = [...labels]
      .sort((a, b) => a.segment - b.segment || a.start - b.start)
      .map(l => {
        const s = segments[l.segment];
        return [l.segment + 1, s.source, s.target, l.side, s[l.side].slice(l.start, l.end),
          l.category, l.severity, l.comment].map(csvCell).join(',');
      });
    return [head.join(','), ...lines].join('\r\n');
  }

  function validProject(p) {
    return !!p && Array.isArray(p.segments) && Array.isArray(p.labels)
      && p.segments.every(s => s && typeof s.source === 'string' && typeof s.target === 'string')
      && p.labels.every(l => l && p.segments[l.segment] && (l.side === 'source' || l.side === 'target')
        && Number.isInteger(l.start) && Number.isInteger(l.end) && l.start >= 0 && l.start < l.end
        && l.end <= p.segments[l.segment][l.side].length
        && CATEGORIES.includes(l.category) && l.severity in SEVERITIES);
  }

  const api = { CATEGORIES, SEVERITIES, parseDelimited, parseTable, countWords, score, pieces, toCSV, validProject };
  if (typeof module !== 'undefined') module.exports = api;
  else root.SpanMark = api;
})(this);

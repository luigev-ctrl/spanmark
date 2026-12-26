(function () {
  'use strict';
  const S = window.SpanMark;
  const STORE = 'spanmark-project';
  const $ = id => document.getElementById(id);

  let project = { name: '', segments: [], labels: [] };
  let severity = 'Minor';
  let selection = null; // { segment, side, start, end }

  function el(tag, props, ...children) {
    const node = Object.assign(document.createElement(tag), props);
    node.append(...children);
    return node;
  }

  function say(text) {
    $('message').textContent = text;
    $('message').hidden = !text;
  }

  function save() {
    try { localStorage.setItem(STORE, JSON.stringify(project)); }
    catch { say('Autosave failed (file too large for browser storage). Use "Save project".'); }
  }

  function renderText(segment, side) {
    const node = el('div', { className: 'text ' + side, dir: 'auto' });
    node.dataset.segment = segment;
    node.dataset.side = side;
    const mine = project.labels.filter(l => l.segment === segment && l.side === side);
    for (const p of S.pieces(project.segments[segment][side], mine)) {
      if (!p.labels.length) { node.append(p.text); continue; }
      const worst = p.labels.reduce((a, b) => S.SEVERITIES[a.severity] >= S.SEVERITIES[b.severity] ? a : b);
      node.append(el('mark', {
        className: worst.severity.toLowerCase(),
        title: p.labels.map(l => l.category + ' / ' + l.severity).join('\n'),
        textContent: p.text
      }));
    }
    return node;
  }

  function renderSegment(i) {
    const row = el('article', { id: 'segment-' + i },
      el('span', { className: 'number', textContent: i + 1 }),
      renderText(i, 'source'), renderText(i, 'target'));
    const old = $('segment-' + i);
    if (old) old.replaceWith(row); else $('segments').append(row);
  }

  function renderSide() {
    const has = project.segments.length > 0;
    $('exportCsv').disabled = $('exportJson').disabled = !has;
    const r = S.score(project.segments, project.labels);
    $('stats').textContent = has
      ? `${project.segments.length} segments · ${r.words} words · ${project.labels.length} labels · ${r.points} points`
        + (r.quality === null ? '' : ` · score ${(Math.floor(r.quality * 100) / 100).toFixed(2)}`)
      : '';

    const list = $('labels');
    list.replaceChildren();
    for (const l of [...project.labels].sort((a, b) => a.segment - b.segment || a.start - b.start)) {
      const jump = el('button', {
        className: 'jump',
        textContent: `#${l.segment + 1} “${project.segments[l.segment][l.side].slice(l.start, l.end)}”`
      });
      jump.onclick = () => $('segment-' + l.segment).scrollIntoView({ block: 'center', behavior: 'smooth' });
      const remove = el('button', { textContent: '✕', title: 'Delete label' });
      remove.onclick = () => {
        project.labels.splice(project.labels.indexOf(l), 1);
        renderSegment(l.segment); renderSide(); save();
      };
      const comment = el('input', { value: l.comment, placeholder: 'Comment or correction', dir: 'auto' });
      comment.oninput = () => { l.comment = comment.value; save(); };
      list.append(el('li', { className: l.severity.toLowerCase() },
        el('div', {}, jump, remove),
        el('small', { textContent: `${l.category} · ${l.severity} · ${l.side}` }),
        comment));
    }
  }

  function renderAll() {
    selection = null;
    $('segments').replaceChildren();
    project.segments.forEach((_, i) => renderSegment(i));
    renderSide();
  }

  // Remember the last selection made inside one segment cell.
  document.addEventListener('selectionchange', () => {
    const sel = getSelection();
    if (!sel.rangeCount || sel.isCollapsed) return;
    const range = sel.getRangeAt(0);
    const host = n => (n.nodeType === 1 ? n : n.parentElement).closest('.text');
    const box = host(range.startContainer);
    if (!box || box !== host(range.endContainer)) { selection = null; return; }
    const before = range.cloneRange();
    before.selectNodeContents(box);
    before.setEnd(range.startContainer, range.startOffset);
    const start = before.toString().length;
    selection = {
      segment: Number(box.dataset.segment), side: box.dataset.side,
      start, end: start + range.toString().length
    };
  });
  // A plain click drops the remembered selection, so keys never label stale text.
  $('segments').addEventListener('mousedown', () => { selection = null; });

  function addLabel(category) {
    if (!selection) { say('Select some text in a segment first.'); return; }
    say('');
    project.labels.push({ ...selection, category, severity, comment: '' });
    const { segment } = selection;
    selection = null;
    getSelection().removeAllRanges();
    renderSegment(segment); renderSide(); save();
  }

  function setSeverity(name) {
    severity = name;
    for (const b of $('severities').children) b.setAttribute('aria-pressed', b.dataset.name === name);
  }

  S.CATEGORIES.forEach((name, i) => {
    const b = el('button', {}, el('kbd', { textContent: i + 1 }), ' ' + name);
    b.onmousedown = e => e.preventDefault(); // keep the text selection
    b.onclick = () => addLabel(name);
    $('categories').append(b);
  });
  Object.keys(S.SEVERITIES).forEach((name, i) => {
    const b = el('button', { className: name.toLowerCase() }, el('kbd', { textContent: 'QWE'[i] }), ' ' + name);
    b.dataset.name = name;
    b.onmousedown = e => e.preventDefault();
    b.onclick = () => setSeverity(name);
    $('severities').append(b);
  });
  setSeverity(severity);

  document.addEventListener('keydown', e => {
    if (e.ctrlKey || e.metaKey || e.altKey || e.target.matches('input')) return;
    // e.code keeps shortcuts working with non-Latin keyboard layouts.
    const digit = /^(?:Digit|Numpad)([1-6])$/.exec(e.code);
    const sev = ['KeyQ', 'KeyW', 'KeyE'].indexOf(e.code);
    if (digit) { e.preventDefault(); addLabel(S.CATEGORIES[digit[1] - 1]); }
    else if (sev >= 0) { e.preventDefault(); setSeverity(Object.keys(S.SEVERITIES)[sev]); }
  });

  function parseXliff(text) {
    const doc = new DOMParser().parseFromString(text, 'application/xml');
    if (doc.querySelector('parsererror')) throw new Error('This XLIFF file is not valid XML.');
    const all = (node, name) => [...node.getElementsByTagNameNS('*', name)];
    // Inline codes hold formatting markup, not translatable text.
    const clean = node => {
      if (!node) return '';
      const copy = node.cloneNode(true);
      for (const tag of ['bpt', 'ept', 'ph', 'it']) all(copy, tag).forEach(n => n.remove());
      return copy.textContent;
    };
    const out = [];
    for (const unit of [...all(doc, 'trans-unit'), ...all(doc, 'unit')]) {
      // SDLXLIFF / XLIFF 1.2 segmented units use <mrk mtype="seg">; XLIFF 2 uses <segment>.
      const child = name => [...unit.children].find(c => c.localName === name);
      const seg = child('seg-source');
      const target = child('target');
      if (seg) {
        const targets = new Map(target ? all(target, 'mrk').filter(m => m.getAttribute('mtype') === 'seg')
          .map(m => [m.getAttribute('mid'), m]) : []);
        all(seg, 'mrk').filter(m => m.getAttribute('mtype') === 'seg').forEach(m =>
          out.push({ source: clean(m), target: clean(targets.get(m.getAttribute('mid'))) }));
      } else if (child('segment')) {
        for (const s of [...unit.children].filter(c => c.localName === 'segment')) {
          out.push({ source: clean(all(s, 'source')[0]), target: clean(all(s, 'target')[0]) });
        }
      } else out.push({ source: clean(child('source')), target: clean(target) });
    }
    return out.filter(s => s.source.trim());
  }

  function load(name, text) {
    const ext = name.split('.').pop().toLowerCase();
    let next;
    if (ext === 'json') {
      next = JSON.parse(text);
      if (!S.validProject(next)) throw new Error('This is not a SpanMark project file.');
      next.labels.forEach(l => { l.comment = String(l.comment || ''); });
    } else {
      const segments = /xlf|xliff/.test(ext) ? parseXliff(text)
        : S.parseTable(text, ext === 'csv' ? ',' : '\t');
      next = { name: name.replace(/\.[^.]+$/, ''), segments, labels: [] };
    }
    if (!next.segments.length) throw new Error('No segments found in this file.');
    if (project.labels.length && !confirm('Replace the current project and its labels? Save it first if you need it.')) return;
    project = next;
    say('');
    renderAll(); save();
  }

  // CAT tools sometimes write UTF-16.
  function decode(buffer) {
    const b = new Uint8Array(buffer);
    const encoding = b[0] === 0xFF && b[1] === 0xFE ? 'utf-16le'
      : b[0] === 0xFE && b[1] === 0xFF ? 'utf-16be' : 'utf-8';
    return new TextDecoder(encoding).decode(buffer);
  }

  $('file').onchange = async e => {
    const file = e.target.files[0];
    e.target.value = '';
    if (!file) return;
    try { load(file.name, decode(await file.arrayBuffer())); }
    catch (err) { say('Could not open the file: ' + err.message); }
  };

  $('sample').onclick = () => load('sample.tsv', [
    'Take one tablet twice a day with food.\tTome una tableta dos veces al día con comida.',
    'Do not exceed the recommended dose.\tExceda la dosis recomendada.',
    'Call us toll-free at 1-800-555-0100.\tLlámenos gratis al 1-800-555-0010.',
    'Your plan covers preventive care.\tSu plan cubre el cuidado preventiva.'
  ].join('\n'));

  function download(filename, text, type) {
    const a = el('a', { href: URL.createObjectURL(new Blob([text], { type })), download: filename });
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  }
  const base = () => project.name || 'spanmark';
  $('exportCsv').onclick = () => // BOM so Excel reads non-Latin scripts correctly.
    download(base() + '-labels.csv', '\uFEFF' + S.toCSV(project.segments, project.labels), 'text/csv');
  $('exportJson').onclick = () =>
    download(base() + '.spanmark.json', JSON.stringify(project, null, 2), 'application/json');

  try {
    const stored = JSON.parse(localStorage.getItem(STORE));
    if (S.validProject(stored) && stored.segments.length) { project = stored; renderAll(); }
  } catch { /* nothing to restore */ }
})();

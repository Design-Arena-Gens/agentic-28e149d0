'use strict';

// Keys for localStorage
const STORAGE_KEYS = {
  notes: 'wk_notes_v1',
  todos: 'wk_todos_v1'
};

// Utilities
function saveToStorage(key, value) {
  try { localStorage.setItem(key, JSON.stringify(value)); } catch (_) {}
}
function loadFromStorage(key, fallback) {
  try {
    const v = localStorage.getItem(key);
    return v ? JSON.parse(v) : fallback;
  } catch (_) { return fallback; }
}
function formatReadTime(words) {
  const minutes = words / 200; // ~200 wpm
  if (minutes < 1) return Math.max(5, Math.round(minutes * 60)) + 's';
  return Math.max(1, Math.round(minutes)) + 'm';
}

// Notepad
(function initNotepad() {
  const notesEl = document.getElementById('notes');
  const metaEl = document.getElementById('notes-meta');
  if (!notesEl || !metaEl) return;
  notesEl.value = loadFromStorage(STORAGE_KEYS.notes, '');
  metaEl.textContent = `${notesEl.value.length} Zeichen`;
  let saveTimer; 
  notesEl.addEventListener('input', () => {
    metaEl.textContent = `${notesEl.value.length} Zeichen`;
    clearTimeout(saveTimer);
    saveTimer = setTimeout(() => saveToStorage(STORAGE_KEYS.notes, notesEl.value), 250);
  });
})();

// Todos
(function initTodos() {
  const input = document.getElementById('todo-input');
  const addBtn = document.getElementById('todo-add');
  const list = document.getElementById('todo-list');
  const meta = document.getElementById('todo-meta');
  if (!input || !addBtn || !list || !meta) return;

  let todos = loadFromStorage(STORAGE_KEYS.todos, []);

  function render() {
    list.innerHTML = '';
    let openCount = 0;
    todos.forEach((t, idx) => {
      if (!t.done) openCount++;
      const li = document.createElement('li');
      li.className = 'flex items-center gap-3 py-2';
      li.innerHTML = `
        <input type="checkbox" ${t.done ? 'checked' : ''} class="h-5 w-5">
        <span class="flex-1 ${t.done ? 'line-through text-slate-400' : ''}">${escapeHtml(t.text)}</span>
        <button class="text-slate-500 hover:text-red-600" aria-label="L?schen">?</button>
      `;
      const [checkbox, , delBtn] = li.children;
      checkbox.addEventListener('change', () => { todos[idx].done = !todos[idx].done; persist(); });
      delBtn.addEventListener('click', () => { todos.splice(idx, 1); persist(); });
      list.appendChild(li);
    });
    meta.textContent = `${openCount} offen`;
  }

  function persist() { saveToStorage(STORAGE_KEYS.todos, todos); render(); }

  addBtn.addEventListener('click', () => {
    const text = input.value.trim();
    if (!text) return;
    todos.unshift({ text, done: false, createdAt: Date.now() });
    input.value = '';
    persist();
  });
  input.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') { e.preventDefault(); addBtn.click(); }
  });

  render();
})();

// Text tools
(function initTextTools() {
  const input = document.getElementById('text-input');
  const statChars = document.getElementById('stat-chars');
  const statWords = document.getElementById('stat-words');
  const statSents = document.getElementById('stat-sents');
  const statRead = document.getElementById('stat-read');
  const btnSumm = document.getElementById('btn-summarize');
  const btnCopy = document.getElementById('btn-copy');
  const btnClear = document.getElementById('btn-clear-text');
  const summary = document.getElementById('summary');
  if (!input) return;

  function updateStats() {
    const text = input.value;
    const words = (text.match(/\b\w+\b/gu) || []).length;
    const sentences = (text.match(/[.!??]+\s|.$/g) || []).length;
    statChars.textContent = String(text.length);
    statWords.textContent = String(words);
    statSents.textContent = String(Math.max(0, sentences));
    statRead.textContent = formatReadTime(words);
  }

  input.addEventListener('input', updateStats);
  updateStats();

  btnSumm?.addEventListener('click', () => {
    const text = input.value.trim();
    if (!text) { summary.textContent = ''; return; }
    // Simple heuristic summarizer: top 3 sentences by keyword score
    const sentences = text.split(/(?<=[.!??])\s+/);
    const tokens = (text.toLowerCase().match(/\b\p{L}{3,}\b/gu) || []);
    const stop = new Set('und der die das ein eine einem einen einer oder aber denn weil wenn dann doch noch nicht mit von f?r aus im am so wie sehr sehr viel mehr sehr'.split(/\s+/));
    const freq = Object.create(null);
    for (const t of tokens) { if (!stop.has(t)) freq[t] = (freq[t] || 0) + 1; }
    const scored = sentences.map((s) => {
      const sTokens = (s.toLowerCase().match(/\b\p{L}{3,}\b/gu) || []).filter(t => !stop.has(t));
      const score = sTokens.reduce((a, t) => a + (freq[t] || 0), 0) / Math.sqrt(s.length + 1);
      return { s, score };
    });
    scored.sort((a, b) => b.score - a.score);
    const top = scored.slice(0, Math.min(3, scored.length)).map(x => x.s.trim());
    // Preserve original order
    const ordered = sentences.filter(s => top.includes(s.trim())).join(' ');
    summary.textContent = ordered;
  });

  btnCopy?.addEventListener('click', async () => {
    try { await navigator.clipboard.writeText(input.value); btnCopy.textContent = 'Kopiert!'; setTimeout(() => btnCopy.textContent = 'In Zwischenablage', 1000); } catch (_) {}
  });
  btnClear?.addEventListener('click', () => { input.value = ''; summary.textContent = ''; updateStats(); });
})();

// Converters
(function initConverters() {
  const c = document.getElementById('celsius');
  const f = document.getElementById('fahrenheit');
  const m = document.getElementById('meter');
  const ft = document.getElementById('feet');
  const kg = document.getElementById('kg');
  const lb = document.getElementById('lb');

  function link(a, b, fwd, bwd) {
    if (!a || !b) return;
    let lock = false;
    a.addEventListener('input', () => {
      if (lock) return; lock = true;
      const v = parseFloat(a.value);
      b.value = isFinite(v) ? String(fwd(v)) : '';
      lock = false;
    });
    b.addEventListener('input', () => {
      if (lock) return; lock = true;
      const v = parseFloat(b.value);
      a.value = isFinite(v) ? String(bwd(v)) : '';
      lock = false;
    });
  }

  link(c, f, (x) => +(x * 9/5 + 32).toFixed(2), (y) => +((y - 32) * 5/9).toFixed(2));
  link(m, ft, (x) => +(x * 3.28084).toFixed(3), (y) => +(y / 3.28084).toFixed(3));
  link(kg, lb, (x) => +(x * 2.20462).toFixed(3), (y) => +(y / 2.20462).toFixed(3));
})();

// World clock
(function initClocks() {
  const tz = {
    berlin: 'Europe/Berlin',
    nyc: 'America/New_York',
    tokyo: 'Asia/Tokyo'
  };
  const els = {
    berlin: document.getElementById('time-berlin'),
    nyc: document.getElementById('time-nyc'),
    tokyo: document.getElementById('time-tokyo')
  };
  function tick() {
    const now = Date.now();
    for (const k of Object.keys(els)) {
      const el = els[k]; if (!el) continue;
      el.textContent = new Intl.DateTimeFormat('de-DE', {
        hour: '2-digit', minute: '2-digit', second: '2-digit',
        timeZone: tz[k], hour12: false
      }).format(now);
    }
  }
  tick();
  setInterval(tick, 1000);
})();

// File preview
(function initFilePreview() {
  const input = document.getElementById('file-input');
  const box = document.getElementById('file-preview');
  if (!input || !box) return;
  input.addEventListener('change', async () => {
    const file = input.files && input.files[0];
    if (!file) { box.textContent = 'Keine Datei ausgew?hlt.'; return; }
    if (file.type.startsWith('image/')) {
      const url = URL.createObjectURL(file);
      box.innerHTML = `<img alt="Vorschau" src="${url}" class="max-h-80 rounded-md" />`;
      return;
    }
    try {
      const text = await file.text();
      box.textContent = text.slice(0, 10000);
    } catch (e) {
      box.textContent = 'Datei konnte nicht gelesen werden.';
    }
  });
})();

// Backup / Import
(function initBackup() {
  const btnExport = document.getElementById('btn-export');
  const importFile = document.getElementById('import-file');
  const importText = document.getElementById('import-textarea');
  const btnReset = document.getElementById('btn-reset');

  function collectAll() {
    return {
      version: 1,
      exportedAt: new Date().toISOString(),
      notes: loadFromStorage(STORAGE_KEYS.notes, ''),
      todos: loadFromStorage(STORAGE_KEYS.todos, [])
    };
  }
  function applyAll(data) {
    if (typeof data !== 'object' || data === null) return;
    if ('notes' in data) saveToStorage(STORAGE_KEYS.notes, data.notes);
    if ('todos' in data) saveToStorage(STORAGE_KEYS.todos, data.todos);
    location.reload();
  }

  btnExport?.addEventListener('click', () => {
    const data = collectAll();
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url; a.download = `werkzeugkasten-backup-${new Date().toISOString().slice(0,10)}.json`;
    document.body.appendChild(a); a.click(); a.remove();
    URL.revokeObjectURL(url);
  });
  importFile?.addEventListener('change', async () => {
    const file = importFile.files && importFile.files[0];
    if (!file) return;
    try { const text = await file.text(); applyAll(JSON.parse(text)); } catch (_) {}
  });
  importText?.addEventListener('keydown', (e) => {
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'enter') {
      try { applyAll(JSON.parse(importText.value)); } catch (_) {}
    }
  });
  btnReset?.addEventListener('click', () => {
    if (!confirm('Alle lokalen Daten l?schen?')) return;
    try { localStorage.removeItem(STORAGE_KEYS.notes); localStorage.removeItem(STORAGE_KEYS.todos); } catch (_) {}
    location.reload();
  });
})();

function escapeHtml(s) { return s.replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;','\'':'&#39;'}[c])); }

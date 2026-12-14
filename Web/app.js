/* ==========================================================================
   Glass Tasks (PWA): app logic
   - CRUD for tasks, persisted in localStorage
   - Filter tabs, clear-completed, pending counter
   - Custom status dropdown (one shared menu, positioned next to its trigger)
   ========================================================================== */

(() => {
  'use strict';

  /* ---------- Constants ---------- */
  const STORAGE_KEY = 'tasks';
  const FILTER_KEY = 'filter';
  const FILTERS = ['all', 'pending', 'doing', 'completed'];
  const THEME_KEY = 'theme';

  // Themes: `color` colours the iOS status bar, `swatch` is the preview circle
  const THEMES = [
    { id: 'aurora',   name: 'Aurora',   color: '#0a0e2a', swatch: ['#6c8cff', '#ff6fd0'] },
    { id: 'sunset',   name: 'Sunset',   color: '#2a0c1c', swatch: ['#ff8a5c', '#ff3d81'] },
    { id: 'midnight', name: 'Midnight', color: '#03050d', swatch: ['#4a6cff', '#1a2250'] },
    { id: 'mint',     name: 'Mint',     color: '#042625', swatch: ['#24d6a2', '#2aa9e0'] }
  ];

  const STATUSES = [
    { value: 'pending',   label: 'Pending' },
    { value: 'doing',     label: 'Doing' },
    { value: 'completed', label: 'Completed' }
  ];

  const EMPTY_COPY = {
    all:       ['Nothing here yet',      'Tap + to add your first task.'],
    pending:   ['No pending tasks',      'Everything is started or finished.'],
    doing:     ['Nothing in progress',   'Move a task to Doing to see it here.'],
    completed: ['No completed tasks',    'Finished tasks will show up here.']
  };

  const CHEVRON = '<svg viewBox="0 0 24 24" width="12" height="12" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"><path d="M6 9l6 6 6-6"/></svg>';
  const TRASH   = '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 6h18M8 6V4h8v2M6 6l1 14h10l1-14M10 11v5M14 11v5"/></svg>';
  const CHECK   = '<svg class="check" viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12l5 5 9-10"/></svg>';

  /* ---------- State ---------- */
  let tasks = [];            // [{ id, text, status, createdAt }]
  let filter = 'all';
  let newestId = null;       // only the freshly added card gets the entrance animation
  let menuTaskId = null;     // task whose status menu is open
  let menuTrigger = null;    // the button that opened the menu
  let lastPending = null;    // to animate the counter only when it changes
  let theme = 'aurora';

  /* ---------- DOM refs ---------- */
  const $ = (sel) => document.querySelector(sel);
  const els = {
    today:      $('#today'),
    counter:    $('#counter'),
    counterNum: $('#counterNum'),
    filters:    $('#filters'),
    summary:    $('#summary'),
    clearDone:  $('#clearDone'),
    list:       $('#list'),
    empty:      $('#empty'),
    emptyTitle: $('#emptyTitle'),
    emptyHint:  $('#emptyHint'),
    fab:        $('#fab'),
    scrim:      $('#scrim'),
    sheet:      $('#sheet'),
    input:      $('#taskInput'),
    addBtn:     $('#addBtn'),
    cancelBtn:  $('#cancelBtn'),
    menu:       $('#statusMenu'),
    themeBtn:   $('#themeBtn'),
    themeScrim: $('#themeScrim'),
    themeGrid:  $('#themeGrid')
  };

  /* ==========================================================================
     Storage
     ========================================================================== */

  // Tasks, filter and theme are stored as JSON in the phone's localStorage
  function readJSON(key, fallback) {
    try {
      const raw = localStorage.getItem(key);
      return raw === null ? fallback : JSON.parse(raw);
    } catch (err) {
      return fallback;
    }
  }

  function writeJSON(key, value) {
    try {
      localStorage.setItem(key, JSON.stringify(value));
    } catch (err) {
      console.error('Could not save:', err);
    }
  }

  async function loadData() {
    const savedTasks = readJSON(STORAGE_KEY, []);
    tasks = Array.isArray(savedTasks) ? savedTasks : [];

    const savedFilter = readJSON(FILTER_KEY, 'all');
    filter = FILTERS.includes(savedFilter) ? savedFilter : 'all';

    const savedTheme = readJSON(THEME_KEY, 'aurora');
    theme = THEMES.some((t) => t.id === savedTheme) ? savedTheme : 'aurora';
  }

  async function saveTasks() { writeJSON(STORAGE_KEY, tasks); }
  function saveFilter()      { writeJSON(FILTER_KEY, filter); }

  /* ==========================================================================
     Helpers
     ========================================================================== */

  // "Added at 02:45 PM, Oct 24"
  function formatTimestamp(ts) {
    const d = new Date(ts);
    const time = d.toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' });
    const date = d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
    return `Added at ${time}, ${date}`;
  }

  function newId() {
    return (crypto.randomUUID && crypto.randomUUID()) || String(Date.now()) + Math.random().toString(16).slice(2);
  }

  const statusLabel = (value) => (STATUSES.find((s) => s.value === value) || STATUSES[0]).label;
  const findTask = (id) => tasks.find((t) => t.id === id);

  /* ==========================================================================
     Rendering
     ========================================================================== */

  // Build one task card with DOM APIs (textContent keeps user input safe from HTML injection)
  function createCard(task) {
    const card = document.createElement('article');
    card.className = 'card glass';
    card.dataset.id = task.id;
    card.dataset.status = task.status;
    if (task.id === newestId) card.classList.add('enter');

    // Left column: text + timestamp directly below it
    const main = document.createElement('div');
    main.className = 'card-main';

    const text = document.createElement('p');
    text.className = 'card-text';
    text.textContent = task.text;

    const time = document.createElement('p');
    time.className = 'card-time';
    time.textContent = formatTimestamp(task.createdAt);

    main.append(text, time);

    // Right column: status dropdown + delete
    const side = document.createElement('div');
    side.className = 'card-side';

    const statusBtn = document.createElement('button');
    statusBtn.className = 'status-btn';
    statusBtn.type = 'button';
    statusBtn.setAttribute('aria-haspopup', 'listbox');
    statusBtn.setAttribute('aria-expanded', 'false');
    statusBtn.innerHTML = `<span class="dot"></span><span class="status-label"></span>${CHEVRON}`;
    statusBtn.querySelector('.status-label').textContent = statusLabel(task.status);

    const delBtn = document.createElement('button');
    delBtn.className = 'icon-btn delete-btn';
    delBtn.type = 'button';
    delBtn.setAttribute('aria-label', 'Delete task');
    delBtn.title = 'Delete task';
    delBtn.innerHTML = TRASH;

    side.append(statusBtn, delBtn);
    card.append(main, side);
    return card;
  }

  // Re-draw the list for the current filter
  function renderList() {
    const visible = tasks.filter((t) => filter === 'all' || t.status === filter);

    els.list.replaceChildren(...visible.map(createCard));
    newestId = null;

    const [title, hint] = EMPTY_COPY[filter];
    els.emptyTitle.textContent = title;
    els.emptyHint.textContent = hint;
    els.empty.hidden = visible.length > 0;

    updateMeta();
  }

  // Counter, summary line, clear button, toolbar badge
  function updateMeta() {
    const pending = tasks.filter((t) => t.status === 'pending').length;
    const done = tasks.filter((t) => t.status === 'completed').length;

    els.counterNum.textContent = pending;
    if (lastPending !== null && lastPending !== pending) {
      els.counter.classList.remove('bump');
      void els.counter.offsetWidth;            // restart the animation
      els.counter.classList.add('bump');
    }
    lastPending = pending;

    const total = tasks.length;
    els.summary.textContent = total === 0
      ? 'No tasks yet'
      : `${total} ${total === 1 ? 'task' : 'tasks'}, ${done} completed`;

    els.clearDone.disabled = done === 0;

    // Show the pending count on the home-screen icon where the browser allows it
    try {
      if (navigator.setAppBadge) {
        (pending > 0 ? navigator.setAppBadge(pending) : navigator.clearAppBadge()).catch(() => {});
      }
    } catch (_) { /* optional nicety */ }
  }

  function renderFilters() {
    const index = FILTERS.indexOf(filter);
    els.filters.style.setProperty('--i', index);   // slides the glass thumb
    els.filters.querySelectorAll('.filter').forEach((btn) => {
      btn.setAttribute('aria-selected', String(btn.dataset.filter === filter));
    });
  }

  /* ==========================================================================
     Task actions (Create / Update / Delete)
     ========================================================================== */

  async function addTask(rawText) {
    const text = rawText.trim();
    if (!text) return;

    const task = { id: newId(), text, status: 'pending', createdAt: Date.now() };
    tasks.unshift(task);          // newest first
    newestId = task.id;

    // Make sure the new task is visible
    if (filter === 'doing' || filter === 'completed') {
      filter = 'all';
      saveFilter();
      renderFilters();
    }

    renderList();
    if (els.list.scrollTo) els.list.scrollTo({ top: 0, behavior: 'smooth' });
    await saveTasks();
  }

  // Animate a card out, then run a callback
  function animateOut(card, done) {
    if (!card) return done();
    card.classList.add('leaving');
    setTimeout(done, 230);
  }

  async function deleteTask(id) {
    const card = els.list.querySelector(`[data-id="${id}"]`);
    tasks = tasks.filter((t) => t.id !== id);
    await saveTasks();
    animateOut(card, renderList);
  }

  async function setStatus(id, status) {
    const task = findTask(id);
    if (!task || task.status === status) return;

    task.status = status;
    await saveTasks();

    const card = els.list.querySelector(`[data-id="${id}"]`);
    const stillVisible = filter === 'all' || filter === status;

    if (card && stillVisible) {
      // Patch in place so the badge colour cross-fades smoothly
      card.dataset.status = status;
      card.querySelector('.status-label').textContent = statusLabel(status);
      updateMeta();
    } else if (card) {
      // The task no longer matches the active filter, so slide it away
      updateMeta();
      animateOut(card, renderList);
    } else {
      renderList();
    }
  }

  async function clearCompleted() {
    const doneCards = [...els.list.querySelectorAll('.card[data-status="completed"]')];
    tasks = tasks.filter((t) => t.status !== 'completed');
    await saveTasks();
    doneCards.forEach((c) => c.classList.add('leaving'));
    setTimeout(renderList, doneCards.length ? 230 : 0);
  }

  /* ==========================================================================
     Status dropdown menu
     ========================================================================== */

  function buildMenu() {
    els.menu.replaceChildren(...STATUSES.map((s) => {
      const li = document.createElement('li');
      li.setAttribute('role', 'presentation');
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'menu-item';
      btn.dataset.value = s.value;
      btn.setAttribute('role', 'option');
      btn.innerHTML = `<span class="dot"></span><span></span>${CHECK}`;
      btn.children[1].textContent = s.label;
      li.append(btn);
      return li;
    }));
  }

  function openMenu(trigger, taskId) {
    const task = findTask(taskId);
    if (!task) return;

    closeMenu();
    menuTaskId = taskId;
    menuTrigger = trigger;
    trigger.setAttribute('aria-expanded', 'true');

    // Mark the current status
    els.menu.querySelectorAll('.menu-item').forEach((item) => {
      item.setAttribute('aria-selected', String(item.dataset.value === task.status));
    });

    // Position next to the trigger, flipping upward if there is no room below
    const rect = trigger.getBoundingClientRect();
    const menuW = els.menu.offsetWidth;
    const menuH = els.menu.offsetHeight;
    let top = rect.bottom + 6;
    let origin = 'top right';
    if (top + menuH > window.innerHeight - 8) {
      top = rect.top - menuH - 6;
      origin = 'bottom right';
    }
    const left = Math.max(8, Math.min(rect.right - menuW, window.innerWidth - menuW - 8));

    els.menu.style.top = `${top}px`;
    els.menu.style.left = `${left}px`;
    els.menu.style.transformOrigin = origin;
    els.menu.classList.add('open');
  }

  function closeMenu() {
    els.menu.classList.remove('open');
    if (menuTrigger) menuTrigger.setAttribute('aria-expanded', 'false');
    menuTaskId = null;
    menuTrigger = null;
  }

  /* ==========================================================================
     Add-task sheet
     ========================================================================== */

  function openSheet() {
    closeMenu();
    els.scrim.classList.add('open');
    els.scrim.setAttribute('aria-hidden', 'false');
    setTimeout(() => els.input.focus(), 120);
  }

  function closeSheet() {
    els.scrim.classList.remove('open');
    els.scrim.setAttribute('aria-hidden', 'true');
    els.input.value = '';
    els.addBtn.disabled = true;
    els.fab.focus();
  }

  const sheetIsOpen = () => els.scrim.classList.contains('open');

  /* ==========================================================================
     Themes
     ========================================================================== */

  function applyTheme(id) {
    theme = id;
    document.documentElement.dataset.theme = id;
    const meta = document.querySelector('meta[name="theme-color"]');
    const entry = THEMES.find((t) => t.id === id);
    if (meta && entry) meta.setAttribute('content', entry.color);
    els.themeGrid.querySelectorAll('.theme-opt').forEach((btn) => {
      btn.setAttribute('aria-pressed', String(btn.dataset.theme === id));
    });
  }

  function buildThemePicker() {
    els.themeGrid.replaceChildren(...THEMES.map((t) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'theme-opt';
      btn.dataset.theme = t.id;
      btn.innerHTML = '<span class="swatch"></span><span class="theme-name"></span>';
      btn.querySelector('.swatch').style.background = `linear-gradient(135deg, ${t.swatch[0]}, ${t.swatch[1]})`;
      btn.querySelector('.theme-name').textContent = t.name;
      return btn;
    }));
  }

  function openThemes() {
    closeMenu();
    els.themeScrim.classList.add('open');
    els.themeScrim.setAttribute('aria-hidden', 'false');
  }

  function closeThemes() {
    els.themeScrim.classList.remove('open');
    els.themeScrim.setAttribute('aria-hidden', 'true');
  }

  // iOS does not resize the page when the keyboard opens, so track it ourselves
  function watchKeyboard() {
    const vv = window.visualViewport;
    if (!vv) return;
    const update = () => {
      const kb = Math.max(0, window.innerHeight - vv.height - vv.offsetTop);
      document.documentElement.style.setProperty('--kb', `${kb}px`);
      if (kb > 0) window.scrollTo(0, 0);
    };
    vv.addEventListener('resize', update);
    vv.addEventListener('scroll', update);
  }

  /* ==========================================================================
     Event wiring
     ========================================================================== */

  function bindEvents() {
    // Filter tabs
    els.filters.addEventListener('click', (e) => {
      const btn = e.target.closest('.filter');
      if (!btn || btn.dataset.filter === filter) return;
      filter = btn.dataset.filter;
      saveFilter();
      renderFilters();
      closeMenu();
      renderList();
    });

    // Card actions (event delegation)
    els.list.addEventListener('click', (e) => {
      const card = e.target.closest('.card');
      if (!card) return;
      const id = card.dataset.id;

      const statusBtn = e.target.closest('.status-btn');
      if (statusBtn) {
        // Toggle: clicking the same trigger again closes the menu
        if (menuTrigger === statusBtn) closeMenu();
        else openMenu(statusBtn, id);
        return;
      }
      if (e.target.closest('.delete-btn')) deleteTask(id);
    });

    // Menu choice
    els.menu.addEventListener('click', (e) => {
      const item = e.target.closest('.menu-item');
      if (!item) return;
      const id = menuTaskId;
      closeMenu();
      setStatus(id, item.dataset.value);
    });

    // Click anywhere else closes the menu
    document.addEventListener('click', (e) => {
      if (!els.menu.classList.contains('open')) return;
      if (e.target.closest('.menu') || e.target.closest('.status-btn')) return;
      closeMenu();
    });
    els.list.addEventListener('scroll', closeMenu, { passive: true });

    // Clear completed
    els.clearDone.addEventListener('click', clearCompleted);

    // Add-task sheet
    els.fab.addEventListener('click', openSheet);
    els.cancelBtn.addEventListener('click', closeSheet);
    els.scrim.addEventListener('pointerdown', (e) => {
      if (e.target === els.scrim) closeSheet();   // click on the dimmed area
    });
    els.input.addEventListener('input', () => {
      els.addBtn.disabled = els.input.value.trim() === '';
    });
    els.sheet.addEventListener('submit', (e) => {
      e.preventDefault();
      const value = els.input.value;
      if (!value.trim()) return;
      closeSheet();
      addTask(value);
    });

    // Theme picker
    els.themeBtn.addEventListener('click', openThemes);
    els.themeScrim.addEventListener('pointerdown', (e) => {
      if (e.target === els.themeScrim) closeThemes();
    });
    els.themeGrid.addEventListener('click', (e) => {
      const btn = e.target.closest('.theme-opt');
      if (!btn) return;
      applyTheme(btn.dataset.theme);
      writeJSON(THEME_KEY, theme);
      setTimeout(closeThemes, 250);
    });

    // Keyboard: Esc closes the menu or sheet
    document.addEventListener('keydown', (e) => {
      if (e.key !== 'Escape') return;
      if (els.menu.classList.contains('open')) closeMenu();
      else if (els.themeScrim.classList.contains('open')) closeThemes();
      else if (sheetIsOpen()) closeSheet();
    });
  }

  /* ==========================================================================
     Init
     ========================================================================== */

  async function init() {
    els.today.textContent = new Date().toLocaleDateString('en-US', {
      weekday: 'long', month: 'long', day: 'numeric'
    });

    buildMenu();
    buildThemePicker();
    bindEvents();
    watchKeyboard();
    await loadData();
    applyTheme(theme);
    renderFilters();
    renderList();

    // Offline support
    if ('serviceWorker' in navigator) {
      navigator.serviceWorker.register('sw.js').catch(() => {});
    }
  }

  init();
})();

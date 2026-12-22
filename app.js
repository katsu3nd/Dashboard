(() => {
  'use strict';

  const STORAGE_KEY = 'minimal_dashboard_todos_v1';
  const THEME_STORAGE_KEY = 'minimal_dashboard_theme_v1';
  const WEEKDAYS = ['日', '月', '火', '水', '木', '金', '土'];
  const DEFAULT_TODOS = [
    'メールの確認',
    '資料の作成',
    'ミーティングの準備',
  ];

  const SVG_NS = 'http://www.w3.org/2000/svg';

  const clockDateEl = document.getElementById('clock-date');
  const clockTimeEl = document.getElementById('clock-time');
  const todoListEl = document.getElementById('todo-list');
  const todoAddRowEl = document.getElementById('todo-add-row');
  const editToggleBtn = document.getElementById('edit-toggle-btn');
  const settingsMorphEl = document.getElementById('settings-morph');
  const settingsOpenBtn = document.getElementById('settings-open-btn');
  const settingsPanelEl = document.getElementById('settings-panel');
  const settingsCloseBtn = document.getElementById('settings-close-btn');
  const themeToggleBtn = document.getElementById('theme-toggle-btn');
  const themeIconDarkEl = document.getElementById('theme-icon-dark');
  const themeIconLightEl = document.getElementById('theme-icon-light');
  const themeColorMetaEl = document.getElementById('theme-color-meta');

  let todos = loadTodos();
  let draftTodos = [];
  let isEditing = false;
  let isSettingsOpen = false;
  let themeTransitionTimer = null;
  let addInputEl = null;
  const completingIds = new Set();
  const completionTimers = new Map();

  function pad2(value) {
    return String(value).padStart(2, '0');
  }

  function createId() {
    return Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
  }

  function createSvgIcon(paths, viewBox = '0 0 24 24') {
    const svg = document.createElementNS(SVG_NS, 'svg');
    svg.setAttribute('viewBox', viewBox);
    svg.setAttribute('aria-hidden', 'true');
    for (const spec of paths) {
      const el = document.createElementNS(SVG_NS, spec.tag);
      for (const [key, value] of Object.entries(spec.attrs)) {
        el.setAttribute(key, value);
      }
      svg.appendChild(el);
    }
    return svg;
  }

  function createCheckIcon() {
    return createSvgIcon([
      { tag: 'polyline', attrs: { points: '2.5 8.5 6.5 12.5 13.5 3.5' } },
    ], '0 0 16 16');
  }

  function createPencilIcon() {
    return createSvgIcon([
      { tag: 'path', attrs: { d: 'M16.862 3.487a2.1 2.1 0 0 1 2.97 2.97L7.5 18.79l-4 1 1-4Z' } },
      { tag: 'line', attrs: { x1: '14.5', y1: '5.5', x2: '18.5', y2: '9.5' } },
    ]);
  }

  function createCloseIcon() {
    return createSvgIcon([
      { tag: 'line', attrs: { x1: '5', y1: '5', x2: '19', y2: '19' } },
      { tag: 'line', attrs: { x1: '19', y1: '5', x2: '5', y2: '19' } },
    ]);
  }

  function createPlusIcon() {
    return createSvgIcon([
      { tag: 'line', attrs: { x1: '12', y1: '4', x2: '12', y2: '20' } },
      { tag: 'line', attrs: { x1: '4', y1: '12', x2: '20', y2: '12' } },
    ]);
  }

  function createGearIcon() {
    return createSvgIcon([
      { tag: 'circle', attrs: { cx: '12', cy: '12', r: '3' } },
      {
        tag: 'path',
        attrs: {
          d: 'M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09a1.65 1.65 0 0 0-1-1.51 1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09a1.65 1.65 0 0 0 1.51-1 1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33h.09a1.65 1.65 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82v.09a1.65 1.65 0 0 0 1.51 1H21a2 2 0 1 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1Z',
        },
      },
    ]);
  }

  function createMoonIcon() {
    return createSvgIcon([
      { tag: 'path', attrs: { d: 'M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z' } },
    ]);
  }

  function createSunIcon() {
    return createSvgIcon([
      { tag: 'circle', attrs: { cx: '12', cy: '12', r: '4' } },
      { tag: 'line', attrs: { x1: '12', y1: '2', x2: '12', y2: '4' } },
      { tag: 'line', attrs: { x1: '12', y1: '20', x2: '12', y2: '22' } },
      { tag: 'line', attrs: { x1: '4.93', y1: '4.93', x2: '6.34', y2: '6.34' } },
      { tag: 'line', attrs: { x1: '17.66', y1: '17.66', x2: '19.07', y2: '19.07' } },
      { tag: 'line', attrs: { x1: '2', y1: '12', x2: '4', y2: '12' } },
      { tag: 'line', attrs: { x1: '20', y1: '12', x2: '22', y2: '12' } },
      { tag: 'line', attrs: { x1: '6.34', y1: '17.66', x2: '4.93', y2: '19.07' } },
      { tag: 'line', attrs: { x1: '19.07', y1: '4.93', x2: '17.66', y2: '6.34' } },
    ]);
  }

  function renderClock() {
    const now = new Date();
    const year = now.getFullYear();
    const month = pad2(now.getMonth() + 1);
    const day = pad2(now.getDate());
    const weekday = WEEKDAYS[now.getDay()];
    const hours = pad2(now.getHours());
    const minutes = pad2(now.getMinutes());
    const seconds = pad2(now.getSeconds());

    clockDateEl.textContent = `${year}/${month}/${day} (${weekday})`;
    clockTimeEl.textContent = `${hours}:${minutes}:${seconds}`;
  }

  function initClock() {
    const tick = () => {
      renderClock();
      const delay = 1000 - (Date.now() % 1000) + 15;
      window.setTimeout(tick, delay);
    };
    tick();
  }

  function loadTodos() {
    try {
      const raw = window.localStorage.getItem(STORAGE_KEY);
      if (raw === null) {
        const initial = DEFAULT_TODOS.map((text) => ({ id: createId(), text }));
        saveTodos(initial);
        return initial;
      }
      const parsed = JSON.parse(raw);
      if (!Array.isArray(parsed)) {
        return [];
      }
      return parsed
        .filter((item) => item && typeof item.text === 'string' && item.text.trim() !== '')
        .map((item) => ({
          id: typeof item.id === 'string' && item.id ? item.id : createId(),
          text: item.text.trim(),
        }));
    } catch {
      return [];
    }
  }

  function saveTodos(list) {
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(list));
    } catch {
      // Ignore storage errors (e.g., quota or restricted privacy mode)
    }
  }

  function clearCompletionTimers() {
    for (const ids of completionTimers.values()) {
      window.clearTimeout(ids.vanishTimer);
      window.clearTimeout(ids.removeTimer);
    }
    completionTimers.clear();
  }

  function flushCompletingTodos() {
    if (completingIds.size === 0) {
      return;
    }
    clearCompletionTimers();
    todos = todos.filter((todo) => !completingIds.has(todo.id));
    completingIds.clear();
    saveTodos(todos);
  }

  function setButtonViewMode() {
    editToggleBtn.classList.remove('is-editing');
    editToggleBtn.setAttribute('aria-label', '編集');
    editToggleBtn.replaceChildren(createPencilIcon());
  }

  function setButtonEditMode() {
    editToggleBtn.classList.add('is-editing');
    editToggleBtn.setAttribute('aria-label', '完了');
    editToggleBtn.textContent = '完了';
  }

  function handleCompleteTodo(id, li) {
    if (isEditing || li.dataset.completing === 'true') {
      return;
    }

    li.dataset.completing = 'true';
    completingIds.add(id);
    li.classList.add('is-completing');

    const vanishTimer = window.setTimeout(() => {
      li.style.maxHeight = `${li.offsetHeight}px`;
      void li.offsetHeight;
      li.classList.add('is-vanishing');

      const removeTimer = window.setTimeout(() => {
        todos = todos.filter((todo) => todo.id !== id);
        completingIds.delete(id);
        completionTimers.delete(id);
        saveTodos(todos);
        li.remove();
      }, 380);

      const entry = completionTimers.get(id);
      if (entry) {
        entry.removeTimer = removeTimer;
      }
    }, 240);

    completionTimers.set(id, { vanishTimer, removeTimer: null });
  }

  function renderViewMode() {
    todoListEl.replaceChildren();
    todoAddRowEl.hidden = true;
    todoAddRowEl.replaceChildren();
    addInputEl = null;

    const fragment = document.createDocumentFragment();
    for (const todo of todos) {
      const li = document.createElement('li');
      li.className = 'todo-item';
      li.dataset.id = todo.id;

      const checkbox = document.createElement('button');
      checkbox.type = 'button';
      checkbox.className = 'todo-checkbox';
      checkbox.setAttribute('aria-label', '完了');
      checkbox.appendChild(createCheckIcon());
      checkbox.addEventListener('click', () => handleCompleteTodo(todo.id, li));

      const textSpan = document.createElement('span');
      textSpan.className = 'todo-text';
      textSpan.textContent = todo.text;

      li.append(checkbox, textSpan);
      fragment.appendChild(li);
    }

    todoListEl.appendChild(fragment);
  }

  function createEditableRow(item) {
    const li = document.createElement('li');
    li.className = 'todo-item';
    li.dataset.id = item.id;

    const input = document.createElement('input');
    input.type = 'text';
    input.className = 'todo-edit-input';
    input.value = item.text;
    input.setAttribute('aria-label', 'タスク');
    input.addEventListener('input', () => {
      item.text = input.value;
    });

    const deleteBtn = document.createElement('button');
    deleteBtn.type = 'button';
    deleteBtn.className = 'todo-delete-btn';
    deleteBtn.setAttribute('aria-label', '削除');
    deleteBtn.appendChild(createCloseIcon());
    deleteBtn.addEventListener('click', () => {
      draftTodos = draftTodos.filter((entry) => entry.id !== item.id);
      li.remove();
    });

    li.append(input, deleteBtn);
    return li;
  }

  function appendDraftFromAddInput() {
    if (!addInputEl) {
      return;
    }
    const text = addInputEl.value.trim();
    if (!text) {
      addInputEl.focus();
      return;
    }
    const newItem = { id: createId(), text };
    draftTodos.push(newItem);
    todoListEl.appendChild(createEditableRow(newItem));
    addInputEl.value = '';
    addInputEl.focus();
  }

  function enterEditMode() {
    flushCompletingTodos();
    isEditing = true;
    draftTodos = todos.map((todo) => ({ ...todo }));
    setButtonEditMode();

    todoListEl.replaceChildren();
    const fragment = document.createDocumentFragment();
    for (const item of draftTodos) {
      fragment.appendChild(createEditableRow(item));
    }
    todoListEl.appendChild(fragment);

    todoAddRowEl.replaceChildren();
    const addBtn = document.createElement('button');
    addBtn.type = 'button';
    addBtn.className = 'todo-add-btn';
    addBtn.setAttribute('aria-label', '追加');
    addBtn.appendChild(createPlusIcon());
    addBtn.addEventListener('click', appendDraftFromAddInput);

    addInputEl = document.createElement('input');
    addInputEl.type = 'text';
    addInputEl.className = 'todo-edit-input';
    addInputEl.setAttribute('aria-label', '新しいタスク');
    addInputEl.addEventListener('keydown', (event) => {
      if (event.key === 'Enter' && !event.isComposing && event.keyCode !== 229) {
        event.preventDefault();
        appendDraftFromAddInput();
      }
    });

    todoAddRowEl.append(addBtn, addInputEl);
    todoAddRowEl.hidden = false;
  }

  function commitEdits() {
    if (addInputEl) {
      const pendingText = addInputEl.value.trim();
      if (pendingText) {
        draftTodos.push({ id: createId(), text: pendingText });
      }
    }

    todos = draftTodos
      .map((item) => ({ id: item.id, text: item.text.trim() }))
      .filter((item) => item.text !== '');

    saveTodos(todos);
    isEditing = false;
    draftTodos = [];
    setButtonViewMode();
    renderViewMode();
  }

  function openSettings() {
    if (isSettingsOpen) {
      return;
    }
    isSettingsOpen = true;
    settingsMorphEl.classList.add('is-open');
    settingsPanelEl.inert = false;
  }

  function closeSettings({ restoreFocus = false } = {}) {
    if (!isSettingsOpen) {
      return;
    }
    isSettingsOpen = false;
    settingsMorphEl.classList.remove('is-open');
    settingsPanelEl.inert = true;
    if (restoreFocus) {
      settingsOpenBtn.focus();
    }
  }

  function syncThemeSwitch() {
    const isLight = document.documentElement.dataset.theme === 'light';
    themeToggleBtn.setAttribute('aria-checked', String(isLight));
    if (themeColorMetaEl) {
      themeColorMetaEl.setAttribute('content', isLight ? '#f8f8f7' : '#070708');
    }
  }

  function toggleTheme() {
    const root = document.documentElement;
    if (themeTransitionTimer !== null) {
      window.clearTimeout(themeTransitionTimer);
    }
    root.classList.add('theme-transitioning');

    const nextTheme = root.dataset.theme === 'light' ? 'dark' : 'light';
    if (nextTheme === 'light') {
      root.dataset.theme = 'light';
    } else {
      delete root.dataset.theme;
    }

    syncThemeSwitch();
    try {
      window.localStorage.setItem(THEME_STORAGE_KEY, nextTheme);
    } catch {
      // Ignore storage errors
    }

    themeTransitionTimer = window.setTimeout(() => {
      root.classList.remove('theme-transitioning');
      themeTransitionTimer = null;
    }, 350);
  }

  function initSettings() {
    settingsOpenBtn.replaceChildren(createGearIcon());
    settingsCloseBtn.replaceChildren(createCloseIcon());
    themeIconDarkEl.replaceChildren(createMoonIcon());
    themeIconLightEl.replaceChildren(createSunIcon());
    syncThemeSwitch();

    settingsOpenBtn.addEventListener('click', openSettings);
    settingsCloseBtn.addEventListener('click', () => closeSettings({ restoreFocus: true }));
    themeToggleBtn.addEventListener('click', toggleTheme);

    document.addEventListener('pointerdown', (event) => {
      if (isSettingsOpen && !settingsMorphEl.contains(event.target)) {
        closeSettings();
      }
    });

    document.addEventListener('keydown', (event) => {
      if (isSettingsOpen && event.key === 'Escape') {
        closeSettings({ restoreFocus: true });
      }
    });
  }

  editToggleBtn.addEventListener('click', () => {
    if (isEditing) {
      commitEdits();
    } else {
      enterEditMode();
    }
  });

  function registerServiceWorker() {
    if (
      'serviceWorker' in navigator &&
      (window.location.protocol === 'https:' ||
        window.location.hostname === 'localhost' ||
        window.location.hostname === '127.0.0.1')
    ) {
      window.addEventListener('load', () => {
        navigator.serviceWorker.register('./sw.js').catch(() => {});
      });
    }
  }

  setButtonViewMode();
  initSettings();
  initClock();
  renderViewMode();
  registerServiceWorker();
})();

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

  const dashboardEl = document.querySelector('.dashboard');
  const clockPaneEl = document.querySelector('.pane--clock');
  const todoPaneEl = document.querySelector('.pane--todo');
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
  let clockFormatMode = 'full';
  let layoutRafId = null;
  let lastLayoutKey = '';
  let deviceEnv = detectEnvironment();
  const completingIds = new Set();
  const completionTimers = new Map();

  function setChildren(element, ...nodes) {
    element.textContent = '';
    for (const node of nodes) {
      if (node !== null && node !== undefined) {
        element.appendChild(node);
      }
    }
  }

  function clamp(value, min, max) {
    return Math.min(max, Math.max(min, value));
  }

  function isTextInputFocused() {
    const active = document.activeElement;
    if (!active) {
      return false;
    }
    const tag = active.tagName;
    return tag === 'INPUT' || tag === 'TEXTAREA';
  }

  function detectEnvironment() {
    const ua = navigator.userAgent || '';
    const isIPad = /iPad/i.test(ua) || (/Macintosh/i.test(ua) && navigator.maxTouchPoints > 1);
    const isIOS = /iPhone|iPod/i.test(ua) || isIPad;
    const isAndroid = /Android/i.test(ua);
    const isSilk = /Silk/i.test(ua);
    const isMobileUA =
      /iPhone|iPod|Android.*Mobile|Windows Phone|BlackBerry|Opera Mini|IEMobile/i.test(ua) ||
      Boolean(navigator.userAgentData && navigator.userAgentData.mobile === true);
    const isTabletUA = isIPad || (isAndroid && !/Mobile/i.test(ua)) || /Tablet|Silk|Kindle/i.test(ua);
    const isSafari = /Safari/i.test(ua) && !/CriOS|FxiOS|EdgiOS|Chrome|Chromium|Android|Silk/i.test(ua);
    const isStandalone =
      (window.matchMedia && window.matchMedia('(display-mode: standalone)').matches) ||
      window.navigator.standalone === true;
    const device = isMobileUA ? 'mobile' : (isTabletUA ? 'tablet' : 'desktop');
    const os = isIOS ? 'ios' : (isAndroid ? 'android' : 'other');
    const browser = isSilk ? 'silk' : (isSafari ? 'safari' : 'other');

    return {
      device,
      os,
      browser,
      isIOS,
      isIPad,
      isAndroid,
      isSilk,
      isSafari,
      isStandalone,
      isTouch: device !== 'desktop' || navigator.maxTouchPoints > 0,
    };
  }

  function getLayoutViewportSize() {
    const width = Math.round(
      document.documentElement.clientWidth || window.innerWidth || 1
    );
    const height = Math.round(
      document.documentElement.clientHeight || window.innerHeight || 1
    );
    return { width: Math.max(1, width), height: Math.max(1, height) };
  }

  function syncKeyboardHeight(root, layoutHeight) {
    const vv = window.visualViewport;
    const scale = vv && typeof vv.scale === 'number' ? vv.scale : 1;
    const keyboardLikelyOpen =
      isTextInputFocused() &&
      vv &&
      Math.abs(scale - 1) < 0.05 &&
      vv.height > 120 &&
      vv.height < layoutHeight * 0.85;

    if (keyboardLikelyOpen) {
      const kbHeight = Math.round(vv.height);
      root.classList.add('keyboard-open');
      root.style.setProperty('--app-height', `${kbHeight}px`);
      return kbHeight;
    }

    root.classList.remove('keyboard-open');
    root.style.removeProperty('--app-height');
    return layoutHeight;
  }

  function getClockFormatStrings(now, mode) {
    const year = now.getFullYear();
    const month = pad2(now.getMonth() + 1);
    const day = pad2(now.getDate());
    const weekday = WEEKDAYS[now.getDay()];
    const hours = pad2(now.getHours());
    const minutes = pad2(now.getMinutes());
    const seconds = pad2(now.getSeconds());

    if (mode === 'minimal') {
      return {
        date: `${month}/${day}(${weekday})`,
        time: `${hours}:${minutes}`,
      };
    }
    if (mode === 'short-date') {
      return {
        date: `${month}/${day}(${weekday})`,
        time: `${hours}:${minutes}:${seconds}`,
      };
    }
    if (mode === 'compact-date') {
      return {
        date: `${year}/${month}/${day}(${weekday})`,
        time: `${hours}:${minutes}:${seconds}`,
      };
    }
    return {
      date: `${year}/${month}/${day} (${weekday})`,
      time: `${hours}:${minutes}:${seconds}`,
    };
  }

  function applyAdaptiveLayout() {
    deviceEnv = detectEnvironment();
    const root = document.documentElement;
    const layoutSize = getLayoutViewportSize();
    const vw = layoutSize.width;
    const vh = syncKeyboardHeight(root, layoutSize.height);
    const isPortrait = layoutSize.height > vw;
    const minDim = Math.min(vw, vh);

    root.dataset.device = deviceEnv.device;
    root.dataset.os = deviceEnv.os;
    root.dataset.browser = deviceEnv.browser;
    root.dataset.standalone = String(deviceEnv.isStandalone);
    root.dataset.orientation = isPortrait ? 'portrait' : 'landscape';

    const layoutClass = minDim < 480 || vw < 600
      ? 'compact'
      : (vw >= 1280 && vh >= 720 ? 'wide' : 'regular');
    root.dataset.layout = layoutClass;

    const clockRect = clockPaneEl.getBoundingClientRect();
    const todoRect = todoPaneEl.getBoundingClientRect();
    const layoutKey = `${Math.round(clockRect.width)}x${Math.round(clockRect.height)}:${Math.round(todoRect.width)}x${Math.round(todoRect.height)}:${vw}x${vh}:${deviceEnv.device}:${deviceEnv.browser}`;
    lastLayoutKey = layoutKey;
    const clockStyle = window.getComputedStyle(clockPaneEl);
    const padX = (parseFloat(clockStyle.paddingLeft) || 0) + (parseFloat(clockStyle.paddingRight) || 0);
    const padY = (parseFloat(clockStyle.paddingTop) || 0) + (parseFloat(clockStyle.paddingBottom) || 0);
    const availW = Math.max(96, clockRect.width - padX);
    const availH = Math.max(72, clockRect.height - padY);

    const isMobile = deviceEnv.device === 'mobile';
    const isTablet = deviceEnv.device === 'tablet';

    const dateTracking = isMobile ? 0.04 : (isTablet ? 0.06 : 0.08);
    const timeTracking = isMobile ? 0.035 : (isTablet ? 0.05 : 0.06);

    const timeCap = isMobile ? 76 : (isTablet ? 104 : 120);
    const dateCap = isMobile ? 26 : (isTablet ? 32 : 38);

    // Choose the clock format based on available pane width while preserving the standard format whenever possible.
    let nextMode = 'full';
    if (availW < 125) {
      nextMode = 'minimal';
    } else if (availW < 170) {
      nextMode = 'short-date';
    } else if (availW < 235) {
      nextMode = 'compact-date';
    }

    const timeWidthFactor = (nextMode === 'minimal' ? 3.0 : 4.75) + (nextMode === 'minimal' ? 4 : 7) * timeTracking;
    const dateWidthFactor =
      (nextMode === 'full' ? 8.85 : (nextMode === 'compact-date' ? 8.45 : 5.75)) +
      (nextMode === 'full' ? 12 : (nextMode === 'compact-date' ? 11 : 7)) * dateTracking;

    let clockGap = clamp(Math.round(availH * 0.024), 4, 14);
    let timeSize = clamp(Math.min(availW / timeWidthFactor, availH * 0.44), 16, timeCap);
    let dateSize = clamp(Math.min(availW / dateWidthFactor, availH * 0.16, timeSize * 0.36), 11, dateCap);

    // Guarantee both lines fit comfortably inside availH.
    const totalClockHeight = dateSize * 1.4 + clockGap + timeSize * 1.05;
    if (totalClockHeight > availH) {
      const ratio = availH / totalClockHeight;
      timeSize = Math.max(14, timeSize * ratio);
      dateSize = Math.max(10, dateSize * ratio);
      clockGap = Math.max(2, Math.round(clockGap * ratio));
    }

    root.style.setProperty('--clock-date-tracking', `${dateTracking}em`);
    root.style.setProperty('--clock-time-tracking', `${timeTracking}em`);
    root.style.setProperty('--clock-gap', `${clockGap}px`);
    root.style.setProperty('--clock-date-size', `${dateSize.toFixed(1)}px`);
    root.style.setProperty('--clock-time-size', `${timeSize.toFixed(1)}px`);

    if (clockFormatMode !== nextMode) {
      clockFormatMode = nextMode;
    }
    renderClock();

    // Post-render exact glyph width safety fit (prevents clipping after web font loads or on unusual UAs).
    const dateScrollW = clockDateEl.scrollWidth;
    if (dateScrollW > availW && dateScrollW > 0) {
      const fittedDate = Math.max(10, dateSize * (availW / dateScrollW) * 0.96);
      root.style.setProperty('--clock-date-size', `${fittedDate.toFixed(1)}px`);
    }
    const timeScrollW = clockTimeEl.scrollWidth;
    if (timeScrollW > availW && timeScrollW > 0) {
      const fittedTime = Math.max(14, timeSize * (availW / timeScrollW) * 0.96);
      root.style.setProperty('--clock-time-size', `${fittedTime.toFixed(1)}px`);
    }

    // Calibrate ToDo typography & spacing from pane dimensions + UA class.
    const todoBasis = Math.min(todoRect.width || vw, vh);
    let todoFontSize = isMobile
      ? clamp(todoBasis * 0.043, 15, 18)
      : (isTablet ? clamp(todoBasis * 0.031, 16, 20) : clamp(todoBasis * 0.025, 15, 22));
    if (deviceEnv.isIOS && todoFontSize < 16) {
      todoFontSize = 16;
    }
    const todoItemGap = isMobile ? 14 : 16;
    const todoItemPy = deviceEnv.isTouch
      ? clamp(Math.round(todoFontSize * 0.85), 12, 16)
      : clamp(Math.round(todoFontSize * 0.72), 11, 15);
    const todoMaxWidth = isMobile ? 520 : (isTablet ? 640 : 560);

    root.style.setProperty('--todo-font-size', `${todoFontSize.toFixed(1)}px`);
    root.style.setProperty('--todo-item-gap', `${todoItemGap}px`);
    root.style.setProperty('--todo-item-py', `${todoItemPy}px`);
    root.style.setProperty('--todo-max-width', `${todoMaxWidth}px`);

    // Calibrate floating circular buttons & morphing settings panel rectangle.
    const fabSize = (isMobile || minDim < 400)
      ? 50
      : (vw >= 1600 && vh >= 900 ? 60 : 56);
    const fabOffset = Math.round(clamp(minDim * 0.042, 16, 40));

    const maxWidthWithoutFabOverlap = Math.max(160, vw - fabOffset * 2 - fabSize - 20);
    let settingsOpenWidth = clamp(vw * 0.25, 220, 480);
    if (isPortrait) {
      settingsOpenWidth = clamp(vw * 0.45, 200, maxWidthWithoutFabOverlap);
    } else if (settingsOpenWidth > maxWidthWithoutFabOverlap) {
      settingsOpenWidth = maxWidthWithoutFabOverlap;
    }

    const baseHeight = isPortrait || vh >= 480
      ? vh * 0.5 - fabOffset
      : vh * 0.68 - fabOffset;
    const settingsOpenHeight = Math.round(
      clamp(baseHeight, Math.min(150, Math.max(110, vh - fabOffset * 2)), 560)
    );

    root.style.setProperty('--fab-size', `${fabSize}px`);
    root.style.setProperty('--fab-offset', `${fabOffset}px`);
    root.style.setProperty('--settings-open-width', `${Math.round(settingsOpenWidth)}px`);
    root.style.setProperty('--settings-open-height', `${settingsOpenHeight}px`);
  }

  function scheduleAdaptiveLayout() {
    if (layoutRafId !== null) {
      return;
    }
    layoutRafId = window.requestAnimationFrame(() => {
      layoutRafId = null;
      applyAdaptiveLayout();
    });
  }

  function initAdaptiveLayout() {
    applyAdaptiveLayout();

    if (typeof ResizeObserver === 'function' && dashboardEl) {
      const resizeObserver = new ResizeObserver(() => {
        const layoutSize = getLayoutViewportSize();
        const clockRect = clockPaneEl.getBoundingClientRect();
        const todoRect = todoPaneEl.getBoundingClientRect();
        const nextKey = `${Math.round(clockRect.width)}x${Math.round(clockRect.height)}:${Math.round(todoRect.width)}x${Math.round(todoRect.height)}:${layoutSize.width}x${layoutSize.height}:${deviceEnv.device}:${deviceEnv.browser}`;
        if (nextKey !== lastLayoutKey) {
          scheduleAdaptiveLayout();
        }
      });
      resizeObserver.observe(dashboardEl);
    }

    const handleOrientationChange = () => {
      scheduleAdaptiveLayout();
      window.setTimeout(scheduleAdaptiveLayout, 120);
      window.setTimeout(scheduleAdaptiveLayout, 350);
    };

    window.addEventListener('resize', scheduleAdaptiveLayout, { passive: true });
    window.addEventListener('orientationchange', handleOrientationChange, { passive: true });
    document.addEventListener('focusin', scheduleAdaptiveLayout, { passive: true });
    document.addEventListener('focusout', () => {
      window.setTimeout(scheduleAdaptiveLayout, 120);
    }, { passive: true });

    if (window.visualViewport) {
      window.visualViewport.addEventListener('resize', scheduleAdaptiveLayout, { passive: true });
    }

    if (window.matchMedia) {
      const displayModeMq = window.matchMedia('(display-mode: standalone)');
      if (typeof displayModeMq.addEventListener === 'function') {
        displayModeMq.addEventListener('change', scheduleAdaptiveLayout);
      }
    }

    if (document.fonts && document.fonts.ready) {
      document.fonts.ready.then(scheduleAdaptiveLayout);
    }
  }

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
    const formatted = getClockFormatStrings(now, clockFormatMode);

    clockDateEl.textContent = formatted.date;
    clockTimeEl.textContent = formatted.time;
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
    setChildren(editToggleBtn, createPencilIcon());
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
    setChildren(todoListEl);
    todoAddRowEl.hidden = true;
    setChildren(todoAddRowEl);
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
    input.addEventListener('focus', () => {
      if (deviceEnv.isTouch) {
        window.setTimeout(() => input.scrollIntoView({ block: 'nearest' }), 150);
      }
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

    setChildren(todoListEl);
    const fragment = document.createDocumentFragment();
    for (const item of draftTodos) {
      fragment.appendChild(createEditableRow(item));
    }
    todoListEl.appendChild(fragment);

    setChildren(todoAddRowEl);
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
    addInputEl.addEventListener('focus', () => {
      if (deviceEnv.isTouch) {
        window.setTimeout(() => addInputEl.scrollIntoView({ block: 'nearest' }), 150);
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
    setChildren(settingsOpenBtn, createGearIcon());
    setChildren(settingsCloseBtn, createCloseIcon());
    setChildren(themeIconDarkEl, createMoonIcon());
    setChildren(themeIconLightEl, createSunIcon());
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
  initAdaptiveLayout();
  initClock();
  renderViewMode();
  registerServiceWorker();
})();

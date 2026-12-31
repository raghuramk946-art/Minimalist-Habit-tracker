/**
 * Minimalist Notion-Style Habit Tracker & Analytics Engine
 * Complete state management, dynamic calendar calculations, SVG chart rendering,
 * and Notion export utilities.
 */

(function() {
  'use strict';

  // --- Constants & Defaults ---
  const STORAGE_KEY = 'notion_habit_os_v2';
  const MONTH_NAMES = [
    'January', 'February', 'March', 'April', 'May', 'June',
    'July', 'August', 'September', 'October', 'November', 'December'
  ];
  const DAY_SHORT_NAMES = ['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa'];

  // Preset Habit Routines
  const PRESETS = {
    reference: [
      { id: 'h1', name: 'Wake up at 05:00', emoji: '⏰', category: 'Discipline', targetDays: 31 },
      { id: 'h2', name: 'Gym / Workout', emoji: '💪', category: 'Health', targetDays: 31 },
      { id: 'h3', name: 'Reading / Learning', emoji: '📖', category: 'Mind', targetDays: 31 },
      { id: 'h4', name: 'Day Planning', emoji: '📅', category: 'Work', targetDays: 31 },
      { id: 'h5', name: 'Stretching & Mobility', emoji: '🤸', category: 'Health', targetDays: 31 },
      { id: 'h6', name: 'Social Media Detox', emoji: '📵', category: 'Discipline', targetDays: 31 },
      { id: 'h7', name: 'Meditation & Breath', emoji: '🧘', category: 'Mind', targetDays: 31 },
      { id: 'h8', name: '2L Water Intake', emoji: '💧', category: 'Health', targetDays: 31 },
      { id: 'h9', name: 'No Added Sugar', emoji: '🥗', category: 'Health', targetDays: 31 },
      { id: 'h10', name: '8 Hours Sleep', emoji: '😴', category: 'Wellness', targetDays: 31 },
      { id: 'h11', name: 'Deep Work Sprint', emoji: '🧠', category: 'Work', targetDays: 31 },
      { id: 'h12', name: 'Evening Reflection', emoji: '✍️', category: 'Mind', targetDays: 31 }
    ],
    monk: [
      { id: 'm1', name: 'Wake up at 05:00', emoji: '⏰', category: 'Discipline', targetDays: 31 },
      { id: 'm2', name: 'Cold Shower', emoji: '🚿', category: 'Discipline', targetDays: 31 },
      { id: 'm3', name: 'Zero Social Media', emoji: '📵', category: 'Discipline', targetDays: 31 },
      { id: 'm4', name: 'Heavy Gym Session', emoji: '🏋️', category: 'Health', targetDays: 31 },
      { id: 'm5', name: '4 Hours Deep Work', emoji: '💻', category: 'Work', targetDays: 31 },
      { id: 'm6', name: 'Read 30 Pages', emoji: '📚', category: 'Mind', targetDays: 31 },
      { id: 'm7', name: 'Vipassana Meditation', emoji: '🧘', category: 'Mind', targetDays: 31 },
      { id: 'm8', name: '100% Clean Nutrition', emoji: '🥗', category: 'Health', targetDays: 31 }
    ],
    developer: [
      { id: 'd1', name: 'Morning Code Sprint', emoji: '💻', category: 'Work', targetDays: 31 },
      { id: 'd2', name: '0 Distractions Block', emoji: '🎯', category: 'Work', targetDays: 31 },
      { id: 'd3', name: 'Read Tech / Research Paper', emoji: '📑', category: 'Mind', targetDays: 31 },
      { id: 'd4', name: 'Git Commits & PR Reviews', emoji: '🚀', category: 'Work', targetDays: 31 },
      { id: 'd5', name: 'Gym / 10k Steps', emoji: '🏃', category: 'Health', targetDays: 31 },
      { id: 'd6', name: 'Eye & Posture Breaks', emoji: '👀', category: 'Wellness', targetDays: 31 },
      { id: 'd7', name: 'Review Architecture Notes', emoji: '📝', category: 'Mind', targetDays: 31 },
      { id: 'd8', name: 'Offline Sleep Routine', emoji: '🌙', category: 'Wellness', targetDays: 31 }
    ],
    health: [
      { id: 'w1', name: '10,000 Daily Steps', emoji: '👟', category: 'Health', targetDays: 31 },
      { id: 'w2', name: '8h Restorative Sleep', emoji: '😴', category: 'Wellness', targetDays: 31 },
      { id: 'w3', name: '3 Liters Water', emoji: '💧', category: 'Health', targetDays: 31 },
      { id: 'w4', name: 'Zero Processed Sugar', emoji: '🥑', category: 'Health', targetDays: 31 },
      { id: 'w5', name: 'Daily Mobility Routine', emoji: '🤸', category: 'Health', targetDays: 31 },
      { id: 'w6', name: 'Outdoor Morning Sunlight', emoji: '☀️', category: 'Wellness', targetDays: 31 },
      { id: 'w7', name: 'Breathwork / Pranayama', emoji: '🫁', category: 'Mind', targetDays: 31 },
      { id: 'w8', name: 'Intermittent Fasting', emoji: '⏳', category: 'Health', targetDays: 31 }
    ]
  };

  // --- State Object ---
  const today = new Date();
  let state = {
    year: Math.max(2026, Math.min(2100, today.getFullYear())),
    month: today.getMonth(),
    habits: [],
    monthlyHabits: {},
    logs: {},
    theme: 'dark'
  };

  // --- User Auth & Cloud Sync State ---
  let currentUser = null;
  let firebaseAuth = null;
  let firestoreDb = null;
  let cloudUnsubscribe = null;
  let cloudSyncTimeout = null;
  let isRemoteSyncInProgress = false;
  let currentAuthMode = 'signin'; // 'signin' or 'signup'

  const GUEST_STORAGE_KEY = 'notion_habit_os_guest';
  const LEGACY_LOCAL_AUTH_KEYS = ['notion_habit_local_auth_users', 'notion_habit_active_local_user'];
  const FORBIDDEN_KEYS = new Set(['__proto__', 'constructor', 'prototype']);
  const MONTH_KEY_REGEX = /^\d{4}-(0?[0-9]|1[0-1])$/;
  const SAFE_ID_REGEX = /^[A-Za-z0-9_-]{1,80}$/;

  function cleanupLegacyInsecureAuthStorage() {
    try {
      LEGACY_LOCAL_AUTH_KEYS.forEach(k => localStorage.removeItem(k));
    } catch (e) {}
  }

  function sanitizePlainText(val, maxLen, fallback = '') {
    if (typeof val !== 'string') return fallback;
    return val.trim().slice(0, maxLen);
  }

  function csvSafeCell(value) {
    let str = String(value == null ? '' : value);
    // Neutralize spreadsheet formula injection (=, +, -, @, tab, CR)
    if (/^[=+\-@\t\r]/.test(str)) {
      str = "'" + str;
    }
    return `"${str.replace(/"/g, '""')}"`;
  }

  function isValidFirebaseConfig(cfg) {
    if (!cfg || typeof cfg !== 'object') return false;
    if (typeof cfg.apiKey !== 'string' || !cfg.apiKey.trim()) return false;
    if (typeof cfg.projectId !== 'string' || !/^[a-z0-9-]{4,30}$/.test(cfg.projectId.trim())) return false;
    if (cfg.authDomain !== undefined && cfg.authDomain !== '') {
      if (typeof cfg.authDomain !== 'string') return false;
      const domain = cfg.authDomain.trim().toLowerCase();
      if (!/^[a-z0-9.-]+\.(firebaseapp\.com|web\.app)$/.test(domain)) return false;
    }
    return true;
  }

  function getActiveStorageKey() {
    if (currentUser && currentUser.uid) {
      return `notion_habit_os_user_${currentUser.uid}`;
    }
    return GUEST_STORAGE_KEY;
  }

  // --- Initialization ---
  function init() {
    cleanupLegacyInsecureAuthStorage();
    initCloudAndAuth();
    loadStateFromStorage();
    setupEventListeners();
    populateCalendarDropdowns();
    renderApp(true);
    updateAuthUi();
  }

  // --- State Persistence & Seeding ---
  function loadStateFromStorage() {
    try {
      const key = getActiveStorageKey();
      let saved = localStorage.getItem(key);
      // Backwards compatibility check for guest
      if (!saved && !currentUser) {
        saved = localStorage.getItem('notion_habit_os_v2');
      }
      if (saved) {
        state = validateAndSanitizeState(JSON.parse(saved));
        if (!state.year || state.year < 2026 || state.year > 2100) {
          state.year = 2026;
        }
      } else {
        seedInitialState();
      }
      syncCurrentMonthHabits();
    } catch (e) {
      console.warn('Could not read from local storage, using fresh state', e);
      seedInitialState();
      syncCurrentMonthHabits();
    }
  }

  function saveStateToStorage() {
    try {
      const key = getActiveStorageKey();
      localStorage.setItem(key, JSON.stringify(state));
      if (!isRemoteSyncInProgress) {
        triggerCloudSync();
      }
    } catch (e) {
      console.error('Failed to save to local storage', e);
    }
  }

  function seedInitialState() {
    const now = new Date();
    state = {
      year: Math.max(2026, Math.min(2100, now.getFullYear())),
      month: now.getMonth(),
      habits: [],
      monthlyHabits: {},
      logs: {},
      theme: 'dark'
    };
    try {
      localStorage.setItem(getActiveStorageKey(), JSON.stringify(state));
    } catch (e) {}
  }

  // --- Calendar & Month-Scoped Habit Helpers ---
  function getDaysInMonth(year, month) {
    return new Date(year, month + 1, 0).getDate();
  }

  function isDateBeforeCreation(year, month, day, createdAtISO) {
    if (!createdAtISO) return false;
    const renderDate = new Date(year, month, day);
    const creationDate = new Date(createdAtISO);
    creationDate.setHours(0, 0, 0, 0);
    renderDate.setHours(0, 0, 0, 0);
    return renderDate < creationDate;
  }

  function calculateTargetDaysForMonth(year, month, targetDaysOfWeek, createdAtISO = null) {
    if (!targetDaysOfWeek || targetDaysOfWeek.length === 0) return 0;
    let count = 0;
    const daysInMonth = getDaysInMonth(year, month);
    for (let day = 1; day <= daysInMonth; day++) {
      if (isDateBeforeCreation(year, month, day, createdAtISO)) continue;

      const dayOfWeek = new Date(year, month, day).getDay();
      if (targetDaysOfWeek.includes(dayOfWeek)) {
        count++;
      }
    }
    return count;
  }

  function getFirstDayOfWeek(year, month) {
    return new Date(year, month, 1).getDay(); // 0 = Sun
  }

  function getCurrentMonthKey(year = state.year, month = state.month) {
    return `${year}-${month}`;
  }

  function getPreviousMonthKey(year = state.year, month = state.month) {
    let prevM = month - 1;
    let prevY = year;
    if (prevM < 0) {
      prevM = 11;
      prevY = year - 1;
    }
    return `${prevY}-${prevM}`;
  }

  function getMonthHabits(monthKey = getCurrentMonthKey()) {
    if (!state.monthlyHabits) {
      state.monthlyHabits = {};
    }
    if (!state.monthlyHabits[monthKey]) {
      state.monthlyHabits[monthKey] = [];
    }
    return state.monthlyHabits[monthKey];
  }

  function syncCurrentMonthHabits() {
    const key = getCurrentMonthKey();
    state.habits = getMonthHabits(key);
  }

  function getMonthLogData(monthKey = getCurrentMonthKey()) {
    if (!state.logs[monthKey]) {
      state.logs[monthKey] = {
        habits: {},
        wellness: { mood: {}, sleep: {} }
      };
    }
    return state.logs[monthKey];
  }

  // --- Dynamic Calendar Dropdowns ---
  function populateCalendarDropdowns() {
    const monthSelect = document.getElementById('monthSelect');
    const yearSelect = document.getElementById('yearSelect');

    monthSelect.innerHTML = '';
    MONTH_NAMES.forEach((name, idx) => {
      const opt = document.createElement('option');
      opt.value = idx;
      opt.textContent = name;
      if (idx === state.month) opt.selected = true;
      monthSelect.appendChild(opt);
    });

    yearSelect.innerHTML = '';
    for (let y = 2026; y <= 2100; y++) {
      const opt = document.createElement('option');
      opt.value = y;
      opt.textContent = y;
      if (y === state.year) opt.selected = true;
      yearSelect.appendChild(opt);
    }
  }

  // --- Main Render Dispatcher ---
  function renderApp(isFullRefresh = false) {
    if (isFullRefresh) {
      document.getElementById('dailyBarsWrapper').innerHTML = '';
      document.getElementById('weeklyBarsWrapper').innerHTML = '';
    }
    applyTheme();
    updateHeaderDisplay();
    renderDailyProgressChart();
    renderWeeklyProgressChart();
    renderOverallStatsAndKpis(isFullRefresh);
    renderHabitMatrix();
    renderWellnessMatrix();
    renderAnalysisTable();
    renderTopHabitsList();
    renderWellnessTrendChart();
    renderMonthTabs();
    updateUndoRedoButtons();
  }

  // --- Header Display & Theme ---
  function updateHeaderDisplay() {
    const currentMonthDisplay = document.getElementById('currentMonthDisplay');
    const habitCountTag = document.getElementById('habitCountTag');
    const monthSelect = document.getElementById('monthSelect');
    const yearSelect = document.getElementById('yearSelect');

    currentMonthDisplay.textContent = `- ${MONTH_NAMES[state.month]} ${state.year} -`;
    habitCountTag.textContent = `${state.habits.length} Habits Active`;
    monthSelect.value = state.month;
    yearSelect.value = state.year;
  }

  function applyTheme() {
    document.body.className = state.theme === 'light' ? 'theme-light' : 'theme-dark';
  }

  // --- 1. Daily Progress Chart (31 dynamic bars) ---
  function renderDailyProgressChart() {
    const container = document.getElementById('dailyBarsWrapper');
    const avgBadge = document.getElementById('dailyAvgBadge');
    
    const isReusing = container.children.length === 31;
    if (!isReusing) {
      container.innerHTML = '';
    }

    const daysCount = getDaysInMonth(state.year, state.month);
    const monthLog = getMonthLogData();
    const totalHabits = state.habits.length;

    const todayObj = new Date();
    const isCurrentRealMonth = todayObj.getFullYear() === state.year && todayObj.getMonth() === state.month;
    const realDay = todayObj.getDate();

    let sumPct = 0;
    let daysWithEntries = 0;

    for (let day = 1; day <= 31; day++) {
      let col, fill, tooltip;
      
      if (isReusing) {
        col = container.children[day - 1];
        fill = col.querySelector('.daily-bar-fill');
        tooltip = col.querySelector('.bar-tooltip');
        col.className = 'daily-bar-col';
      } else {
        col = document.createElement('div');
        col.className = 'daily-bar-col';
        col.innerHTML = `
          <div class="bar-tooltip"></div>
          <div class="daily-bar-track">
            <div class="daily-bar-fill animate-bar-grow" style="height: 0%"></div>
          </div>
          <span class="daily-bar-label">${day}</span>
        `;
        fill = col.querySelector('.daily-bar-fill');
        tooltip = col.querySelector('.bar-tooltip');
        
        col.addEventListener('click', () => {
          highlightDayColumn(day);
        });
        container.appendChild(col);
      }

      if (isCurrentRealMonth && day === realDay) {
        col.classList.add('is-today');
      }

      if (day > daysCount) {
        col.style.opacity = '0.2';
        col.style.pointerEvents = 'none';
        if (tooltip) tooltip.textContent = '';
        if (fill) fill.style.height = '0%';
        continue;
      }

      col.style.opacity = '1';
      col.style.pointerEvents = 'auto';

      let completedToday = 0;
      let activeHabitsToday = 0;
      const dayOfWeek = new Date(state.year, state.month, day).getDay();

      state.habits.forEach(habit => {
        if (isDateBeforeCreation(state.year, state.month, day, habit.createdAt)) return;
        
        const activeDays = habit.targetDaysOfWeek || [0,1,2,3,4,5,6];
        if (activeDays.includes(dayOfWeek)) {
          activeHabitsToday++;
          if (monthLog.habits[habit.id] && monthLog.habits[habit.id][day]) {
            completedToday++;
          }
        }
      });

      const pct = activeHabitsToday > 0 ? Math.round((completedToday / activeHabitsToday) * 100) : 0;
      if (completedToday > 0) {
        sumPct += pct;
        daysWithEntries++;
      }

      if (tooltip) tooltip.textContent = `Day ${day}: ${completedToday}/${activeHabitsToday} (${pct}%)`;
      
      // Delay height application slightly on initial render to trigger CSS animation
      if (!isReusing) {
        setTimeout(() => { if (fill) fill.style.height = `${pct}%`; }, 10);
      } else {
        if (fill) fill.style.height = `${pct}%`;
      }
    }

    const avgPct = daysWithEntries > 0 ? Math.round(sumPct / daysWithEntries) : 0;
    avgBadge.textContent = `Avg: ${avgPct}%`;
  }

  // --- 2. Weekly Progress Chart (Weeks 1 to 5) ---
  function renderWeeklyProgressChart() {
    const container = document.getElementById('weeklyBarsWrapper');
    const bestWeekBadge = document.getElementById('bestWeekBadge');
    
    const isReusing = container.children.length === 5;
    if (!isReusing) {
      container.innerHTML = '';
    }

    const daysCount = getDaysInMonth(state.year, state.month);
    const monthLog = getMonthLogData();
    const totalHabits = state.habits.length;

    const weeks = [
      { name: 'Week 1', start: 1, end: 7 },
      { name: 'Week 2', start: 8, end: 14 },
      { name: 'Week 3', start: 15, end: 21 },
      { name: 'Week 4', start: 22, end: 28 },
      { name: 'Week 5', start: 29, end: daysCount }
    ];

    let bestWeekName = 'Week 1';
    let bestWeekPct = -1;

    weeks.forEach((w, idx) => {
      let col, fill, label;
      
      if (isReusing) {
        col = container.children[idx];
        fill = col.querySelector('.weekly-bar-fill');
        label = col.querySelector('.weekly-bar-label');
      } else {
        col = document.createElement('div');
        col.className = 'weekly-bar-col';
        col.innerHTML = `
          <div class="weekly-bar-track">
            <div class="weekly-bar-fill animate-bar-grow" style="height: 0%"></div>
          </div>
          <span class="weekly-bar-label"></span>
        `;
        fill = col.querySelector('.weekly-bar-fill');
        label = col.querySelector('.weekly-bar-label');
        container.appendChild(col);
      }

      if (w.start > daysCount) {
        col.style.opacity = '0.2';
        if (fill) fill.style.height = '0%';
        if (label) label.innerHTML = `${w.name}<br><small>0%</small>`;
        return;
      }
      
      col.style.opacity = '1';

      const actualEnd = Math.min(w.end, daysCount);
      let totalPossible = 0;
      let completedInWeek = 0;

      for (let day = w.start; day <= actualEnd; day++) {
        const dayOfWeek = new Date(state.year, state.month, day).getDay();
        state.habits.forEach(habit => {
          if (isDateBeforeCreation(state.year, state.month, day, habit.createdAt)) return;
          
          const activeDays = habit.targetDaysOfWeek || [0,1,2,3,4,5,6];
          if (activeDays.includes(dayOfWeek)) {
            totalPossible++;
            if (monthLog.habits[habit.id] && monthLog.habits[habit.id][day]) {
              completedInWeek++;
            }
          }
        });
      }

      const pct = totalPossible > 0 ? Math.round((completedInWeek / totalPossible) * 100) : 0;
      if (pct > bestWeekPct) {
        bestWeekPct = pct;
        bestWeekName = w.name;
      }

      if (label) label.innerHTML = `${w.name}<br><small>${pct}%</small>`;
      
      if (!isReusing) {
        setTimeout(() => { if (fill) fill.style.height = `${pct}%`; }, 10);
      } else {
        if (fill) fill.style.height = `${pct}%`;
      }
    });

    bestWeekBadge.textContent = `Best: ${bestWeekName} (${Math.max(0, bestWeekPct)}%)`;
  }

  // --- 3. Overall Stats & KPI Block Calculation ---
  function renderOverallStatsAndKpis(isFullRefresh = false) {
    const daysCount = getDaysInMonth(state.year, state.month);
    const monthLog = getMonthLogData();
    const totalHabits = state.habits.length;

    let totalGoal = 0;
    let totalCompleted = 0;

    state.habits.forEach(habit => {
      totalGoal += habit.targetDays || getDaysInMonth(state.year, state.month);
      if (monthLog.habits[habit.id]) {
        for (let day = 1; day <= daysCount; day++) {
          if (monthLog.habits[habit.id][day]) {
            totalCompleted++;
          }
        }
      }
    });

    const totalLeft = Math.max(0, totalGoal - totalCompleted);
    const overallPct = totalGoal > 0 ? Math.round((totalCompleted / totalGoal) * 100) : 0;

    // Update KPI numbers
    document.getElementById('kpiGoalValue').textContent = totalGoal.toLocaleString();
    document.getElementById('kpiCompletedValue').textContent = totalCompleted.toLocaleString();
    document.getElementById('kpiLeftValue').textContent = totalLeft.toLocaleString();

    // Update Donut Chart
    document.getElementById('donutPercentText').textContent = `${overallPct}%`;
    const circle = document.getElementById('donutFillCircle');
    const circumference = 2 * Math.PI * 54; // r=54 -> 339.292
    const offset = circumference - (overallPct / 100) * circumference;
    
    circle.style.strokeDasharray = `${circumference}`;
    
    if (isFullRefresh) {
      circle.style.transition = 'none';
      circle.style.strokeDashoffset = `${circumference}`;
      circle.offsetHeight; // trigger reflow
      circle.style.transition = ''; // restore CSS defined transition
    }
    
    circle.style.strokeDashoffset = `${offset}`;
  }

  // --- 4. Habit Matrix Grid (Table with week super-headers) ---
  function renderHabitMatrix() {
    const thead = document.getElementById('habitTableHead');
    const tbody = document.getElementById('habitTableBody');
    thead.innerHTML = '';
    tbody.innerHTML = '';

    const daysCount = getDaysInMonth(state.year, state.month);
    const firstDayIndex = getFirstDayOfWeek(state.year, state.month);
    const monthLog = getMonthLogData();

    const todayObj = new Date();
    const isCurrentRealMonth = todayObj.getFullYear() === state.year && todayObj.getMonth() === state.month;
    const realDay = todayObj.getDate();

    // Check previous month for import availability
    const prevKey = getPreviousMonthKey(state.year, state.month);
    const prevHabits = getMonthHabits(prevKey);
    const hasPrevHabits = prevHabits && prevHabits.length > 0;
    const [prevYearStr, prevMonthIdxStr] = prevKey.split('-');
    const prevMonthName = MONTH_NAMES[parseInt(prevMonthIdxStr, 10)];

    // Sync quick-action import button visibility
    const importQuickBtn = document.getElementById('importPrevMonthBtn');
    if (importQuickBtn) {
      if (hasPrevHabits) {
        importQuickBtn.classList.remove('hidden');
        importQuickBtn.title = `Import habits from ${prevMonthName} ${prevYearStr}`;
      } else {
        importQuickBtn.classList.add('hidden');
      }
    }

    // Row 1: Week Group Headers
    const weekRow = document.createElement('tr');
    weekRow.className = 'week-group-row';

    // Corner cell for Habit Title
    const habitTitleTh = document.createElement('th');
    habitTitleTh.className = 'th-habit-name-header';
    habitTitleTh.textContent = 'Habits';
    weekRow.appendChild(habitTitleTh);

    const weekDefs = [
      { label: 'Week 1', span: 7 },
      { label: 'Week 2', span: 7 },
      { label: 'Week 3', span: 7 },
      { label: 'Week 4', span: 7 },
      { label: 'Week 5', span: 31 - 28 }
    ];

    weekDefs.forEach(w => {
      const th = document.createElement('th');
      th.colSpan = w.span;
      th.textContent = w.label;
      weekRow.appendChild(th);
    });
    thead.appendChild(weekRow);

    // Row 2: Day of Week (Su, Mo...) + Day Numbers (1..31)
    const dayRow = document.createElement('tr');
    dayRow.className = 'day-header-row';

    const cornerSubTh = document.createElement('th');
    cornerSubTh.textContent = 'Day / Date';
    dayRow.appendChild(cornerSubTh);

    for (let day = 1; day <= 31; day++) {
      const th = document.createElement('th');
      th.id = `headerDayCol_${day}`;
      const dayOfWeekIdx = (firstDayIndex + (day - 1)) % 7;
      const dayName = DAY_SHORT_NAMES[dayOfWeekIdx];

      if (isCurrentRealMonth && day === realDay) {
        th.classList.add('is-today-col');
      }

      if (day > daysCount) {
        th.style.opacity = '0.2';
      }

      th.innerHTML = `
        <span class="day-name">${dayName}</span>
        <span class="day-num">${day}</span>
      `;
      dayRow.appendChild(th);
    }
    thead.appendChild(dayRow);

    // Body: Habit Rows
    if (state.habits.length === 0) {
      const emptyRow = document.createElement('tr');
      emptyRow.className = 'empty-habits-row';

      let importActionHtml = '';
      if (hasPrevHabits) {
        importActionHtml = `
          <button type="button" class="btn btn-sm btn-secondary" id="emptyImportPrevBtn" title="Copy habits from ${prevMonthName} ${prevYearStr}">
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"></path><polyline points="7 10 12 15 17 10"></polyline><line x1="12" y1="15" x2="12" y2="3"></line></svg>
            <span>Import Previous Month Habits</span>
          </button>
        `;
      }

      emptyRow.innerHTML = `
        <td colspan="32" class="empty-habits-cell">
          <div class="empty-habits-container">
            <div class="empty-habits-icon-box">✨</div>
            <div class="empty-habits-suggestion">Add habit to track</div>
            <div class="empty-habits-actions">
              <button type="button" class="btn btn-sm btn-primary" id="emptyAddHabitBtn">
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><line x1="12" y1="5" x2="12" y2="19"></line><line x1="5" y1="12" x2="19" y2="12"></line></svg>
                <span>Add Habit</span>
              </button>
              ${importActionHtml}
            </div>
          </div>
        </td>
      `;
      tbody.appendChild(emptyRow);

      const emptyAddBtn = document.getElementById('emptyAddHabitBtn');
      if (emptyAddBtn) emptyAddBtn.addEventListener('click', openAddHabitModal);

      const emptyImportBtn = document.getElementById('emptyImportPrevBtn');
      if (emptyImportBtn) emptyImportBtn.addEventListener('click', importPreviousMonthHabits);

      return;
    }

    state.habits.forEach(habit => {
      const tr = document.createElement('tr');
      tr.dataset.habitId = habit.id;

      // Habit Name Cell
      const nameTd = document.createElement('td');
      nameTd.className = 'habit-name-cell';
      const safeHabitName = escapeHtml(habit.name);
      const safeHabitEmoji = escapeHtml(habit.emoji || '✨');
      const safeHabitId = escapeHtml(habit.id);
      nameTd.innerHTML = `
        <div class="habit-title-wrapper" title="${safeHabitName}">
          <span class="habit-emoji">${safeHabitEmoji}</span>
          <span class="habit-name-text">${safeHabitName}</span>
        </div>
        <div class="habit-row-actions">
          <button class="action-icon-btn edit-habit-btn" title="Edit Habit" data-id="${safeHabitId}">
            <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"></path><path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z"></path></svg>
          </button>
          <button class="action-icon-btn delete delete-habit-btn" title="Delete Habit" data-id="${safeHabitId}">
            <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="3 6 5 6 21 6"></polyline><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"></path></svg>
          </button>
        </div>
      `;
      tr.appendChild(nameTd);

      // 31 Day Checkbox cells
      for (let day = 1; day <= 31; day++) {
        const checkTd = document.createElement('td');
        checkTd.className = 'habit-check-cell';
        checkTd.dataset.day = day;

        if (isCurrentRealMonth && day === realDay) {
          checkTd.classList.add('is-today-col');
        }

        if (day > daysCount) {
          checkTd.classList.add('disabled-day');
          tr.appendChild(checkTd);
          continue;
        }

        const dayOfWeek = new Date(state.year, state.month, day).getDay();
        const isBeforeCreation = isDateBeforeCreation(state.year, state.month, day, habit.createdAt);
        const activeDays = habit.targetDaysOfWeek || [0,1,2,3,4,5,6];
        const isNotActiveDay = !activeDays.includes(dayOfWeek);

        if (isBeforeCreation || isNotActiveDay) {
          checkTd.classList.add('disabled-day');
          // Add an X mark for unselected or before-creation days
          checkTd.innerHTML = '<span style="color: var(--text-muted); opacity: 0.6; font-size: 14px; font-weight: bold;">&#10005;</span>';
          tr.appendChild(checkTd);
          continue;
        }

        const isChecked = !!(monthLog.habits[habit.id] && monthLog.habits[habit.id][day]);

        const checkbox = document.createElement('input');
        checkbox.type = 'checkbox';
        checkbox.className = 'custom-checkbox';
        checkbox.checked = isChecked;
        checkbox.setAttribute('aria-label', `${habit.name} Day ${day}`);

        checkbox.addEventListener('change', (e) => {
          toggleHabitDay(habit.id, day, e.target.checked);
        });

        checkTd.appendChild(checkbox);
        tr.appendChild(checkTd);
      }

      tbody.appendChild(tr);
    });
  }

  // --- 5. Wellness Matrix (Mood & Sleep row) ---
  function renderWellnessMatrix() {
    const tbody = document.getElementById('wellnessTableBody');
    tbody.innerHTML = '';

    const daysCount = getDaysInMonth(state.year, state.month);
    const monthLog = getMonthLogData();

    const todayObj = new Date();
    const isCurrentRealMonth = todayObj.getFullYear() === state.year && todayObj.getMonth() === state.month;
    const realDay = todayObj.getDate();

    // Row 1: Mood (1-5 rating)
    const moodTr = document.createElement('tr');
    moodTr.innerHTML = `<td class="wellness-label-cell">😊 Mood (1–5)</td>`;

    for (let day = 1; day <= 31; day++) {
      const td = document.createElement('td');
      td.className = 'wellness-input-cell';
      if (isCurrentRealMonth && day === realDay) td.classList.add('is-today-col');

      if (day > daysCount) {
        td.style.opacity = '0.2';
        moodTr.appendChild(td);
        continue;
      }

      const currentScore = monthLog.wellness.mood[day] !== undefined ? monthLog.wellness.mood[day] : '';

      const input = document.createElement('input');
      input.type = 'text';
      input.maxLength = 1;
      input.placeholder = '-';
      input.value = currentScore;
      input.title = `Mood Day ${day} (1-5)`;

      input.addEventListener('change', (e) => {
        pushHistory();
        const val = parseInt(e.target.value, 10);
        if (!isNaN(val) && val >= 1 && val <= 5) {
          monthLog.wellness.mood[day] = val;
        } else if (e.target.value.trim() === '') {
          delete monthLog.wellness.mood[day];
        } else {
          e.target.value = monthLog.wellness.mood[day] || '';
        }
        saveStateToStorage();
        renderWellnessTrendChart();
      });

      td.appendChild(input);
      moodTr.appendChild(td);
    }
    tbody.appendChild(moodTr);

    // Row 2: Sleep Hours
    const sleepTr = document.createElement('tr');
    sleepTr.innerHTML = `<td class="wellness-label-cell">😴 Hours of Sleep</td>`;

    for (let day = 1; day <= 31; day++) {
      const td = document.createElement('td');
      td.className = 'wellness-input-cell';
      if (isCurrentRealMonth && day === realDay) td.classList.add('is-today-col');

      if (day > daysCount) {
        td.style.opacity = '0.2';
        sleepTr.appendChild(td);
        continue;
      }

      const currentSleep = monthLog.wellness.sleep[day] !== undefined ? monthLog.wellness.sleep[day] : '';

      const input = document.createElement('input');
      input.type = 'text';
      input.maxLength = 3;
      input.placeholder = '-';
      input.value = currentSleep;
      input.title = `Sleep Day ${day} (Hours)`;

      input.addEventListener('change', (e) => {
        pushHistory();
        const val = parseFloat(e.target.value);
        if (!isNaN(val) && val >= 0 && val <= 24) {
          monthLog.wellness.sleep[day] = Math.round(val * 10) / 10;
        } else if (e.target.value.trim() === '') {
          delete monthLog.wellness.sleep[day];
        } else {
          e.target.value = monthLog.wellness.sleep[day] || '';
        }
        saveStateToStorage();
        renderWellnessTrendChart();
      });

      td.appendChild(input);
      sleepTr.appendChild(td);
    }
    tbody.appendChild(sleepTr);
  }

  // --- 6. Analysis Sidebar Table ---
  function renderAnalysisTable() {
    const tbody = document.getElementById('analysisTableBody');
    tbody.innerHTML = '';

    const daysCount = getDaysInMonth(state.year, state.month);
    const monthLog = getMonthLogData();

    if (state.habits.length === 0) {
      tbody.innerHTML = `<tr><td colspan="6" style="text-align: center; color: var(--text-muted);">No habits</td></tr>`;
      return;
    }

    state.habits.forEach(habit => {
      let actual = 0;
      if (monthLog.habits[habit.id]) {
        for (let d = 1; d <= daysCount; d++) {
          if (monthLog.habits[habit.id][d]) actual++;
        }
      }

      const goal = habit.targetDays || daysCount;
      const left = Math.max(0, goal - actual);
      const pct = goal > 0 ? Math.round((actual / goal) * 100) : 0;

      const tr = document.createElement('tr');
      const safeName = escapeHtml(habit.name);
      const safeEmoji = escapeHtml(habit.emoji || '✨');
      tr.innerHTML = `
        <td class="td-habit-name" title="${safeName}">${safeEmoji} ${safeName}</td>
        <td>${goal}</td>
        <td>${actual}</td>
        <td>${left}</td>
        <td>
          <div class="mini-progress-track">
            <div class="mini-progress-fill" style="width: ${Math.min(100, pct)}%"></div>
          </div>
        </td>
        <td class="td-pct">${pct}%</td>
      `;
      tbody.appendChild(tr);
    });
  }

  // --- 7. Top 10 Habits Leaderboard ---
  function renderTopHabitsList() {
    const list = document.getElementById('topHabitsList');
    list.innerHTML = '';

    const daysCount = getDaysInMonth(state.year, state.month);
    const monthLog = getMonthLogData();

    if (state.habits.length === 0) {
      list.innerHTML = `<div style="text-align: center; color: var(--text-muted); font-size: 11px; padding: 12px;">No habits tracked yet.</div>`;
      return;
    }

    // Rank habits by completion count and current active streak
    const ranked = state.habits.map(habit => {
      let count = 0;
      let currentStreak = 0;
      let maxStreak = 0;

      if (monthLog.habits[habit.id]) {
        for (let d = 1; d <= daysCount; d++) {
          if (monthLog.habits[habit.id][d]) {
            count++;
            currentStreak++;
            if (currentStreak > maxStreak) maxStreak = currentStreak;
          } else {
            currentStreak = 0;
          }
        }
      }

      const goal = habit.targetDays || daysCount;
      const pct = goal > 0 ? Math.round((count / goal) * 100) : 0;

      return {
        ...habit,
        count,
        maxStreak,
        pct
      };
    });

    ranked.sort((a, b) => b.count - a.count || b.maxStreak - a.maxStreak);

    ranked.slice(0, 10).forEach((habit, idx) => {
      const item = document.createElement('div');
      item.className = `top-habit-item rank-${idx + 1}`;
      item.innerHTML = `
        <div class="top-habit-rank-group">
          <span class="top-habit-rank">${idx + 1}</span>
          <span class="top-habit-label">${escapeHtml(habit.emoji || '✨')} ${escapeHtml(habit.name)}</span>
        </div>
        <span class="top-habit-score-badge">${habit.pct}% (${habit.count}d)</span>
      `;
      list.appendChild(item);
    });
  }

  // --- 8. Wellness Trend SVG Line Graph (Mood & Sleep) ---
  function renderWellnessTrendChart() {
    const svg = document.getElementById('wellnessSvg');
    const avgSleepStat = document.getElementById('avgSleepStat');
    const avgMoodStat = document.getElementById('avgMoodStat');
    svg.innerHTML = '';

    const daysCount = getDaysInMonth(state.year, state.month);
    const monthLog = getMonthLogData();

    const width = 1000;
    const height = 150;
    const paddingX = 40;
    const paddingY = 20;

    const chartWidth = width - paddingX * 2;
    const chartHeight = height - paddingY * 2;

    // Background horizontal grid lines
    for (let i = 0; i <= 4; i++) {
      const y = paddingY + (chartHeight / 4) * i;
      const line = document.createElementNS('http://www.w3.org/2000/svg', 'line');
      line.setAttribute('x1', paddingX);
      line.setAttribute('x2', width - paddingX);
      line.setAttribute('y1', y);
      line.setAttribute('y2', y);
      line.setAttribute('class', 'chart-grid-line');
      svg.appendChild(line);
    }

    // Points calculation
    const moodPoints = [];
    const sleepPoints = [];
    let moodSum = 0;
    let moodCount = 0;
    let sleepSum = 0;
    let sleepCount = 0;

    for (let day = 1; day <= daysCount; day++) {
      const x = paddingX + ((day - 1) / (daysCount - 1)) * chartWidth;

      // Mood: scale 1 to 5 -> chartHeight down to 0
      const moodVal = monthLog.wellness.mood[day];
      if (moodVal !== undefined) {
        const moodY = paddingY + chartHeight - ((moodVal - 1) / 4) * chartHeight;
        moodPoints.push({ x, y: moodY, day, val: moodVal });
        moodSum += moodVal;
        moodCount++;
      }

      // Sleep: scale 4h to 10h -> chartHeight down to 0
      const sleepVal = monthLog.wellness.sleep[day];
      if (sleepVal !== undefined) {
        const clamped = Math.max(4, Math.min(10, sleepVal));
        const sleepY = paddingY + chartHeight - ((clamped - 4) / 6) * chartHeight;
        sleepPoints.push({ x, y: sleepY, day, val: sleepVal });
        sleepSum += sleepVal;
        sleepCount++;
      }
    }

    // Draw Mood Path (Green)
    if (moodPoints.length > 1) {
      const moodPathData = generateSvgPath(moodPoints);
      const path = document.createElementNS('http://www.w3.org/2000/svg', 'path');
      path.setAttribute('d', moodPathData);
      path.setAttribute('class', 'chart-line-mood');
      svg.appendChild(path);
    }

    // Draw Mood Points
    moodPoints.forEach(p => {
      const circle = document.createElementNS('http://www.w3.org/2000/svg', 'circle');
      circle.setAttribute('cx', p.x);
      circle.setAttribute('cy', p.y);
      circle.setAttribute('r', 3.5);
      circle.setAttribute('fill', 'var(--accent-green)');
      circle.setAttribute('class', 'chart-point');
      const title = document.createElementNS('http://www.w3.org/2000/svg', 'title');
      title.textContent = `Day ${p.day}: Mood ${p.val}/5`;
      circle.appendChild(title);
      svg.appendChild(circle);
    });

    // Draw Sleep Path (Blue)
    if (sleepPoints.length > 1) {
      const sleepPathData = generateSvgPath(sleepPoints);
      const path = document.createElementNS('http://www.w3.org/2000/svg', 'path');
      path.setAttribute('d', sleepPathData);
      path.setAttribute('class', 'chart-line-sleep');
      svg.appendChild(path);
    }

    // Draw Sleep Points
    sleepPoints.forEach(p => {
      const circle = document.createElementNS('http://www.w3.org/2000/svg', 'circle');
      circle.setAttribute('cx', p.x);
      circle.setAttribute('cy', p.y);
      circle.setAttribute('r', 3.5);
      circle.setAttribute('fill', 'var(--accent-blue)');
      circle.setAttribute('class', 'chart-point');
      const title = document.createElementNS('http://www.w3.org/2000/svg', 'title');
      title.textContent = `Day ${p.day}: Sleep ${p.val}h`;
      circle.appendChild(title);
      svg.appendChild(circle);
    });

    // Update Average Badges
    const avgMood = moodCount > 0 ? (moodSum / moodCount).toFixed(1) : '-';
    const avgSleep = sleepCount > 0 ? (sleepSum / sleepCount).toFixed(1) : '-';
    avgMoodStat.textContent = `Avg Mood: ${avgMood} / 5`;
    avgSleepStat.textContent = `Avg Sleep: ${avgSleep}h`;
  }

  function generateSvgPath(points) {
    if (points.length === 0) return '';
    return points.reduce((acc, point, i) => {
      return i === 0 ? `M ${point.x} ${point.y}` : `${acc} L ${point.x} ${point.y}`;
    }, '');
  }

  // --- 9. Footer Month Navigation Tabs ---
  function renderMonthTabs() {
    const nav = document.getElementById('monthTabsNav');
    nav.innerHTML = '';

    MONTH_NAMES.forEach((name, idx) => {
      const monthKey = `${state.year}-${idx}`;
      const monthHabits = getMonthHabits(monthKey);
      const log = state.logs[monthKey];
      const daysCount = getDaysInMonth(state.year, idx);
      const totalGoal = monthHabits.length * daysCount;
      let completed = 0;

      if (log && log.habits && monthHabits.length > 0) {
        monthHabits.forEach(h => {
          if (log.habits[h.id]) {
            for (let d = 1; d <= daysCount; d++) {
              if (log.habits[h.id][d]) completed++;
            }
          }
        });
      }

      const pct = totalGoal > 0 ? Math.round((completed / totalGoal) * 100) : 0;

      const btn = document.createElement('button');
      btn.className = `month-tab-btn ${idx === state.month ? 'active' : ''}`;
      btn.innerHTML = `
        <span>${name}</span>
        <span class="tab-pct-badge">${pct}%</span>
      `;

      btn.addEventListener('click', () => {
        switchMonth(idx);
      });

      nav.appendChild(btn);
    });
  }

  // --- Undo / Redo History Engine ---
  const MAX_HISTORY = 40;
  const undoStack = [];
  const redoStack = [];

  function cloneStateSnapshot(s = state) {
    return JSON.stringify({
      year: s.year,
      month: s.month,
      monthlyHabits: s.monthlyHabits || {},
      logs: s.logs,
      theme: s.theme
    });
  }

  function pushHistory() {
    undoStack.push(cloneStateSnapshot());
    if (undoStack.length > MAX_HISTORY) {
      undoStack.shift();
    }
    // Clear redo stack on new action
    redoStack.length = 0;
    updateUndoRedoButtons();
  }

  function handleUndo() {
    if (undoStack.length === 0) return;
    const currentSnapshot = cloneStateSnapshot();
    redoStack.push(currentSnapshot);

    const prevSnapshot = undoStack.pop();
    try {
      const parsed = JSON.parse(prevSnapshot);
      state.year = parsed.year;
      state.month = parsed.month;
      state.monthlyHabits = parsed.monthlyHabits || {};
      syncCurrentMonthHabits();
      state.logs = parsed.logs;
      state.theme = parsed.theme;
      saveStateToStorage();
      populateCalendarDropdowns();
      renderApp();
      showToast('Undone! ↩️');
    } catch (e) {
      console.error('Failed to undo state', e);
    }
    updateUndoRedoButtons();
  }

  function handleRedo() {
    if (redoStack.length === 0) return;
    const currentSnapshot = cloneStateSnapshot();
    undoStack.push(currentSnapshot);

    const nextSnapshot = redoStack.pop();
    try {
      const parsed = JSON.parse(nextSnapshot);
      state.year = parsed.year;
      state.month = parsed.month;
      state.monthlyHabits = parsed.monthlyHabits || {};
      syncCurrentMonthHabits();
      state.logs = parsed.logs;
      state.theme = parsed.theme;
      saveStateToStorage();
      populateCalendarDropdowns();
      renderApp();
      showToast('Redone! ↪️');
    } catch (e) {
      console.error('Failed to redo state', e);
    }
    updateUndoRedoButtons();
  }

  function updateUndoRedoButtons() {
    const undoBtn = document.getElementById('undoBtn');
    const redoBtn = document.getElementById('redoBtn');
    if (undoBtn) undoBtn.disabled = undoStack.length === 0;
    if (redoBtn) redoBtn.disabled = redoStack.length === 0;
  }

  // --- Actions & Event Handlers ---
  function toggleHabitDay(habitId, day, checked) {
    pushHistory();
    const monthLog = getMonthLogData();
    if (!monthLog.habits[habitId]) {
      monthLog.habits[habitId] = {};
    }

    if (checked) {
      monthLog.habits[habitId][day] = true;
    } else {
      delete monthLog.habits[habitId][day];
    }

    saveStateToStorage();

    // Partial re-renders for max performance
    renderDailyProgressChart();
    renderWeeklyProgressChart();
    renderOverallStatsAndKpis();
    renderAnalysisTable();
    renderTopHabitsList();
    renderMonthTabs();
    updateUndoRedoButtons();
  }

  function switchMonth(newMonth) {
    state.month = parseInt(newMonth, 10);
    syncCurrentMonthHabits();
    saveStateToStorage();
    renderApp(true);
  }

  function switchYear(newYear) {
    state.year = parseInt(newYear, 10);
    syncCurrentMonthHabits();
    saveStateToStorage();
    renderApp(true);
  }

  function highlightDayColumn(day) {
    const header = document.getElementById(`headerDayCol_${day}`);
    if (header) {
      header.scrollIntoView({ behavior: 'smooth', inline: 'center', block: 'nearest' });
      header.style.backgroundColor = 'var(--accent-white)';
      header.style.color = 'var(--text-inverse)';
      setTimeout(() => {
        header.style.backgroundColor = '';
        header.style.color = '';
      }, 700);
    }
  }

  function checkAllToday() {
    pushHistory();
    const todayObj = new Date();
    const day = todayObj.getDate();
    const monthLog = getMonthLogData();

    state.habits.forEach(habit => {
      if (isDateBeforeCreation(todayObj.getFullYear(), todayObj.getMonth(), day, habit.createdAt)) return;
      
      const dayOfWeek = todayObj.getDay();
      const activeDays = habit.targetDaysOfWeek || [0,1,2,3,4,5,6];
      if (!activeDays.includes(dayOfWeek)) return;

      if (!monthLog.habits[habit.id]) monthLog.habits[habit.id] = {};
      monthLog.habits[habit.id][day] = true;
    });

    saveStateToStorage();
    renderApp();
    showToast(`Checked off all habits for Today (Day ${day})! 🎉`);
  }

  function clearMonthData() {
    if (confirm(`Are you sure you want to reset all checked habits for ${MONTH_NAMES[state.month]} ${state.year}?`)) {
      pushHistory();
      const monthKey = getCurrentMonthKey();
      if (state.logs[monthKey]) {
        state.logs[monthKey].habits = {};
        saveStateToStorage();
        renderApp();
        showToast('Month data reset successfully.');
      }
    }
  }

  // --- Habit Form Modals (Add / Edit / Delete) ---
  function openAddHabitModal() {
    document.getElementById('modalHabitTitle').textContent = `Add Habit (${MONTH_NAMES[state.month]} ${state.year})`;
    document.getElementById('habitEditId').value = '';
    document.getElementById('habitNameInput').value = '';
    document.getElementById('habitEmojiInput').value = '✨';
    document.getElementById('habitCategoryInput').value = 'Health';
    
    // Reset day selector to no days active
    document.querySelectorAll('#habitDaySelector .day-pill').forEach(pill => pill.classList.remove('active'));
    document.getElementById('habitTargetDaysInput').value = 0;
    document.getElementById('habitModal').dataset.createdAt = new Date().toISOString();
    document.getElementById('saveHabitBtn').textContent = 'Save Habit';

    document.getElementById('habitModal').classList.remove('hidden');
    document.getElementById('habitNameInput').focus();
  }

  function openEditHabitModal(habitId) {
    const habit = state.habits.find(h => h.id === habitId);
    if (!habit) return;

    document.getElementById('modalHabitTitle').textContent = `Edit Habit (${MONTH_NAMES[state.month]} ${state.year})`;
    document.getElementById('habitEditId').value = habit.id;
    document.getElementById('habitNameInput').value = habit.name;
    document.getElementById('habitEmojiInput').value = habit.emoji || '✨';
    document.getElementById('habitCategoryInput').value = habit.category || 'Health';
    
    // Set active pills based on habit data
    const activeDays = habit.targetDaysOfWeek || [0,1,2,3,4,5,6];
    document.querySelectorAll('#habitDaySelector .day-pill').forEach(pill => {
      const d = parseInt(pill.getAttribute('data-day'), 10);
      if (activeDays.includes(d)) {
        pill.classList.add('active');
      } else {
        pill.classList.remove('active');
      }
    });
    
    document.getElementById('habitModal').dataset.createdAt = habit.createdAt || new Date().toISOString();
    document.getElementById('habitTargetDaysInput').value = calculateTargetDaysForMonth(state.year, state.month, activeDays, document.getElementById('habitModal').dataset.createdAt);
    document.getElementById('saveHabitBtn').textContent = 'Save Changes';

    document.getElementById('habitModal').classList.remove('hidden');
    document.getElementById('habitNameInput').focus();
  }

  function handleSaveHabit(e) {
    e.preventDefault();
    const editId = document.getElementById('habitEditId').value;
    const name = sanitizePlainText(document.getElementById('habitNameInput').value, 120);
    const emoji = sanitizePlainText(document.getElementById('habitEmojiInput').value, 16, '✨') || '✨';
    const category = sanitizePlainText(document.getElementById('habitCategoryInput').value, 60, 'Health') || 'Health';
    
    // Read selected days
    const targetDaysOfWeek = Array.from(document.querySelectorAll('#habitDaySelector .day-pill.active'))
                                  .map(pill => parseInt(pill.getAttribute('data-day'), 10));
                                  
    // Ensure at least one day is selected, fallback to all days
    if (targetDaysOfWeek.length === 0) {
      showToast('Please select at least one day to track.', 'warning');
      return;
    }

    const targetDays = calculateTargetDaysForMonth(state.year, state.month, targetDaysOfWeek, document.getElementById('habitModal').dataset.createdAt);

    if (!name) return;
    pushHistory();

    const currentKey = getCurrentMonthKey();
    if (!state.monthlyHabits) state.monthlyHabits = {};
    if (!state.monthlyHabits[currentKey]) state.monthlyHabits[currentKey] = [];

    if (editId) {
      const habit = state.monthlyHabits[currentKey].find(h => h.id === editId);
      if (habit) {
        habit.name = name;
        habit.emoji = emoji;
        habit.category = category;
        habit.targetDays = targetDays;
        habit.targetDaysOfWeek = targetDaysOfWeek;
      }
      showToast('Habit updated successfully!');
    } else {
      const newHabit = {
        id: 'h_' + Date.now() + '_' + Math.random().toString(36).substr(2, 4),
        name,
        emoji,
        category,
        targetDays,
        targetDaysOfWeek,
        createdAt: document.getElementById('habitModal').dataset.createdAt || new Date().toISOString()
      };
      state.monthlyHabits[currentKey].push(newHabit);
      showToast(`New habit added to ${MONTH_NAMES[state.month]} ${state.year}! ✨`);
    }

    syncCurrentMonthHabits();
    saveStateToStorage();
    document.getElementById('habitModal').classList.add('hidden');
    renderApp();
  }

  function deleteHabit(habitId) {
    const currentKey = getCurrentMonthKey();
    const monthHabits = getMonthHabits(currentKey);
    const habit = monthHabits.find(h => h.id === habitId);
    if (!habit) return;

    if (confirm(`Delete habit "${habit.name}" from ${MONTH_NAMES[state.month]} ${state.year}?`)) {
      pushHistory();
      state.monthlyHabits[currentKey] = monthHabits.filter(h => h.id !== habitId);
      syncCurrentMonthHabits();
      saveStateToStorage();
      renderApp();
      showToast(`Deleted "${habit.name}"`);
    }
  }

  function importPreviousMonthHabits() {
    const prevKey = getPreviousMonthKey(state.year, state.month);
    const prevHabits = getMonthHabits(prevKey);
    const [prevYearStr, prevMonthIdxStr] = prevKey.split('-');
    const prevMonthName = MONTH_NAMES[parseInt(prevMonthIdxStr, 10)];
    const prevYear = prevYearStr;

    if (!prevHabits || prevHabits.length === 0) {
      showToast(`No habits found in ${prevMonthName} ${prevYear} to import.`, 'warning');
      return;
    }

    pushHistory();
    const currentKey = getCurrentMonthKey();
    const currentDays = getDaysInMonth(state.year, state.month);

    const imported = prevHabits.map((h, idx) => ({
      id: 'h_' + Date.now() + '_' + idx + '_' + Math.random().toString(36).substr(2, 4),
      name: h.name,
      emoji: h.emoji || '✨',
      category: h.category || 'General',
      targetDaysOfWeek: h.targetDaysOfWeek || [0,1,2,3,4,5,6],
      targetDays: calculateTargetDaysForMonth(state.year, state.month, h.targetDaysOfWeek || [0,1,2,3,4,5,6], h.createdAt || new Date().toISOString())
    }));

    if (!state.monthlyHabits) state.monthlyHabits = {};
    state.monthlyHabits[currentKey] = imported;
    syncCurrentMonthHabits();

    saveStateToStorage();
    renderApp();
    showToast(`Imported ${imported.length} habits from ${prevMonthName} ${prevYear}! 🚀`, 'success');
  }

  function applyPreset(presetKey) {
    if (!PRESETS[presetKey]) return;
    if (confirm(`Load this routine into ${MONTH_NAMES[state.month]} ${state.year}?`)) {
      pushHistory();
      const currentKey = getCurrentMonthKey();
      const currentDays = getDaysInMonth(state.year, state.month);
      const presetList = JSON.parse(JSON.stringify(PRESETS[presetKey])).map((h, i) => {
        const activeDays = h.targetDaysOfWeek || [0,1,2,3,4,5,6];
        return {
          ...h,
          id: 'h_' + Date.now() + '_' + i + '_' + Math.random().toString(36).substr(2, 4),
          targetDaysOfWeek: activeDays,
          targetDays: calculateTargetDaysForMonth(state.year, state.month, activeDays, new Date().toISOString())
        };
      });

      if (!state.monthlyHabits) state.monthlyHabits = {};
      state.monthlyHabits[currentKey] = presetList;
      syncCurrentMonthHabits();
      saveStateToStorage();
      document.getElementById('presetsModal').classList.add('hidden');
      renderApp();
      showToast(`Preset routine applied to ${MONTH_NAMES[state.month]} ${state.year}! 🚀`);
    }
  }

  // --- Export & File Handlers (PDF & CSV) ---
  function exportMonthlyPdf() {
    document.getElementById('exportModal').classList.add('hidden');
    const prevTitle = document.title;
    document.title = `Habit_Tracker_${MONTH_NAMES[state.month]}_${state.year}`;
    setTimeout(() => {
      window.print();
      document.title = prevTitle;
    }, 150);
  }

  function downloadCsv() {
    const daysCount = getDaysInMonth(state.year, state.month);
    const monthLog = getMonthLogData();

    let csv = `Habit,Category,Goal,Actual,Percentage`;
    for (let d = 1; d <= daysCount; d++) csv += `,Day_${d}`;
    csv += `\n`;

    state.habits.forEach(h => {
      let actual = 0;
      let dayChecks = [];
      for (let d = 1; d <= daysCount; d++) {
        const isChecked = !!(monthLog.habits[h.id] && monthLog.habits[h.id][d]);
        if (isChecked) actual++;
        dayChecks.push(isChecked ? '1' : '0');
      }
      const goal = h.targetDays || daysCount;
      const pct = goal > 0 ? Math.round((actual / goal) * 100) : 0;
      csv += `${csvSafeCell(`${h.emoji || ''} ${h.name}`.trim())},${csvSafeCell(h.category)},${goal},${actual},${pct}%,${dayChecks.join(',')}\n`;
    });

    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `Habit_Tracker_${MONTH_NAMES[state.month]}_${state.year}.csv`;
    link.click();
    URL.revokeObjectURL(url);
    showToast('CSV report downloaded! 📊');
  }

  function isLegacyDefaultHabit(h) {
    if (!h || !h.name) return true;
    const legacyNames = [
      'wake up at 05:00',
      'gym / workout',
      'reading / learning',
      'day planning',
      'stretching & mobility',
      'social media detox',
      'meditation & breath',
      '2l water intake',
      'no added sugar',
      '8 hours sleep',
      'deep work sprint',
      'evening reflection'
    ];
    const lower = String(h.name).trim().toLowerCase();
    if (legacyNames.includes(lower) && h.id && /^h\d+$/.test(h.id)) {
      return true;
    }
    return false;
  }

  function validateAndSanitizeState(raw) {
    if (!raw || typeof raw !== 'object') {
      throw new Error('Invalid state format: expected an object.');
    }

    const cleanState = {
      version: 2,
      year: typeof raw.year === 'number' && raw.year >= 2026 && raw.year <= 2100 ? raw.year : 2026,
      month: typeof raw.month === 'number' && raw.month >= 0 && raw.month <= 11 ? raw.month : new Date().getMonth(),
      habits: [],
      monthlyHabits: {},
      logs: {},
      theme: raw.theme === 'light' ? 'light' : 'dark',
      lastSynced: new Date().toISOString()
    };

    // Sanitize Monthly Habits (guard against prototype pollution and enforce bounds)
    if (raw.monthlyHabits && typeof raw.monthlyHabits === 'object') {
      Object.keys(raw.monthlyHabits).slice(0, 240).forEach(key => {
        if (FORBIDDEN_KEYS.has(key) || !MONTH_KEY_REGEX.test(key)) return;
        const list = raw.monthlyHabits[key];
        if (Array.isArray(list)) {
          cleanState.monthlyHabits[key] = list
            .slice(0, 100)
            .filter(h => h && typeof h === 'object' && h.name && !isLegacyDefaultHabit(h))
            .map((h, i) => {
              const rawId = String(h.id || '');
              const safeId = SAFE_ID_REGEX.test(rawId) ? rawId : 'h_' + (Date.now() + i);
              const safeTargetDays = typeof h.targetDays === 'number' && Number.isFinite(h.targetDays) && h.targetDays >= 0 && h.targetDays <= 31
                ? Math.round(h.targetDays)
                : 31;
              const safeDaysOfWeek = Array.isArray(h.targetDaysOfWeek)
                ? Array.from(new Set(h.targetDaysOfWeek.filter(d => Number.isInteger(d) && d >= 0 && d <= 6))).slice(0, 7)
                : undefined;
              const safeCreatedAt = typeof h.createdAt === 'string' && h.createdAt.length <= 40 && !isNaN(Date.parse(h.createdAt))
                ? h.createdAt
                : undefined;
              return {
                id: safeId,
                name: sanitizePlainText(String(h.name), 120, 'Habit ' + (i + 1)) || ('Habit ' + (i + 1)),
                emoji: sanitizePlainText(String(h.emoji || '✨'), 16, '✨') || '✨',
                category: sanitizePlainText(String(h.category || 'General'), 60, 'General') || 'General',
                targetDays: safeTargetDays,
                targetDaysOfWeek: safeDaysOfWeek,
                createdAt: safeCreatedAt
              };
            });
        }
      });
    }

    const currentKey = `${cleanState.year}-${cleanState.month}`;
    cleanState.habits = cleanState.monthlyHabits[currentKey] || [];

    // Sanitize Logs (guard against prototype pollution and enforce bounds)
    if (raw.logs && typeof raw.logs === 'object') {
      Object.keys(raw.logs).slice(0, 240).forEach(key => {
        if (FORBIDDEN_KEYS.has(key) || !MONTH_KEY_REGEX.test(key)) return;
        const monthLog = raw.logs[key];
        if (monthLog && typeof monthLog === 'object') {
          cleanState.logs[key] = {
            habits: {},
            wellness: {
              mood: {},
              sleep: {}
            }
          };

          // Sanitize habit checks
          if (monthLog.habits && typeof monthLog.habits === 'object') {
            Object.keys(monthLog.habits).slice(0, 100).forEach(hId => {
              if (FORBIDDEN_KEYS.has(hId) || !SAFE_ID_REGEX.test(hId)) return;
              cleanState.logs[key].habits[hId] = {};
              if (monthLog.habits[hId] && typeof monthLog.habits[hId] === 'object') {
                Object.keys(monthLog.habits[hId]).slice(0, 31).forEach(day => {
                  const dayNum = Number(day);
                  if (FORBIDDEN_KEYS.has(day) || !Number.isInteger(dayNum) || dayNum < 1 || dayNum > 31) return;
                  if (monthLog.habits[hId][day]) {
                    cleanState.logs[key].habits[hId][String(dayNum)] = true;
                  }
                });
              }
            });
          }

          // Sanitize wellness
          if (monthLog.wellness && typeof monthLog.wellness === 'object') {
            if (monthLog.wellness.mood && typeof monthLog.wellness.mood === 'object') {
              Object.keys(monthLog.wellness.mood).slice(0, 31).forEach(day => {
                const dayNum = Number(day);
                if (FORBIDDEN_KEYS.has(day) || !Number.isInteger(dayNum) || dayNum < 1 || dayNum > 31) return;
                const score = parseInt(monthLog.wellness.mood[day], 10);
                if (!isNaN(score) && score >= 1 && score <= 5) {
                  cleanState.logs[key].wellness.mood[String(dayNum)] = score;
                }
              });
            }
            if (monthLog.wellness.sleep && typeof monthLog.wellness.sleep === 'object') {
              Object.keys(monthLog.wellness.sleep).slice(0, 31).forEach(day => {
                const dayNum = Number(day);
                if (FORBIDDEN_KEYS.has(day) || !Number.isInteger(dayNum) || dayNum < 1 || dayNum > 31) return;
                const hours = parseFloat(monthLog.wellness.sleep[day]);
                if (!isNaN(hours) && hours >= 0 && hours <= 24) {
                  cleanState.logs[key].wellness.sleep[String(dayNum)] = Math.round(hours * 10) / 10;
                }
              });
            }
          }
        }
      });
    }

    return cleanState;
  }

  // --- Modern SaaS UI Toast & Notifications ---
  function showToast(message, type = 'success') {
    const container = document.getElementById('toastContainer');
    if (!container) return;

    const toast = document.createElement('div');
    toast.className = `toast toast-${type}`;

    let iconSvg = '<span class="toast-icon">✓</span>';
    if (type === 'error') {
      iconSvg = '<span class="toast-icon" style="color:#ef4444;">✕</span>';
    } else if (type === 'info') {
      iconSvg = '<span class="toast-icon" style="color:#4F8CFF;">ℹ️</span>';
    } else if (type === 'warning') {
      iconSvg = '<span class="toast-icon" style="color:#f59e0b;">⚠️</span>';
    }

    toast.innerHTML = `
      ${iconSvg}
      <span class="toast-message">${escapeHtml(message)}</span>
    `;
    container.appendChild(toast);

    setTimeout(() => {
      toast.style.opacity = '0';
      toast.style.transform = 'translateY(10px) scale(0.95)';
      setTimeout(() => toast.remove(), 250);
    }, 3200);
  }

  function escapeHtml(str) {
    if (!str) return '';
    return String(str).replace(/&/g, '&amp;')
                      .replace(/</g, '&lt;')
                      .replace(/>/g, '&gt;')
                      .replace(/"/g, '&quot;')
                      .replace(/'/g, '&#039;');
  }

  // --- Global Event Listeners ---
  function setupEventListeners() {
    // Dropdown change handlers
    document.getElementById('monthSelect').addEventListener('change', (e) => switchMonth(e.target.value));
    document.getElementById('yearSelect').addEventListener('change', (e) => switchYear(e.target.value));

    // Today Button
    document.getElementById('todayBtn').addEventListener('click', () => {
      const now = new Date();
      state.year = now.getFullYear();
      state.month = now.getMonth();
      syncCurrentMonthHabits();
      saveStateToStorage();
      renderApp();
      setTimeout(() => highlightDayColumn(now.getDate()), 150);
    });

    // Theme Toggle Button
    document.getElementById('themeToggleBtn').addEventListener('click', () => {
      toggleTheme();
    });

    // Quick Matrix Actions
    const importPrevMonthBtn = document.getElementById('importPrevMonthBtn');
    if (importPrevMonthBtn) {
      importPrevMonthBtn.addEventListener('click', importPreviousMonthHabits);
    }
    document.getElementById('batchCheckTodayBtn').addEventListener('click', checkAllToday);
    document.getElementById('clearMonthBtn').addEventListener('click', clearMonthData);

    // Habit Modal Triggers
    document.getElementById('addHabitBtn').addEventListener('click', openAddHabitModal);
    document.getElementById('closeHabitModalBtn').addEventListener('click', () => {
      document.getElementById('habitModal').classList.add('hidden');
    });
    document.getElementById('cancelHabitBtn').addEventListener('click', () => {
      document.getElementById('habitModal').classList.add('hidden');
    });
    document.getElementById('habitForm').addEventListener('submit', handleSaveHabit);
    
    // Day Selector in Habit Modal
    document.querySelectorAll('#habitDaySelector .day-pill').forEach(pill => {
      pill.addEventListener('click', (e) => {
        e.target.classList.toggle('active');
        
        // Recalculate target days based on active pills
        const activeDays = Array.from(document.querySelectorAll('#habitDaySelector .day-pill.active'))
                                .map(p => parseInt(p.getAttribute('data-day'), 10));
        const createdAt = document.getElementById('habitModal').dataset.createdAt;
        document.getElementById('habitTargetDaysInput').value = calculateTargetDaysForMonth(state.year, state.month, activeDays, createdAt);
      });
    });

    // Presets Modal
    document.getElementById('presetTemplatesBtn').addEventListener('click', () => {
      document.getElementById('presetsModal').classList.remove('hidden');
    });
    document.getElementById('closePresetsModalBtn').addEventListener('click', () => {
      document.getElementById('presetsModal').classList.add('hidden');
    });
    document.querySelectorAll('.preset-card').forEach(card => {
      card.querySelector('.apply-preset-btn').addEventListener('click', () => {
        applyPreset(card.dataset.preset);
      });
    });

    // How to Use Modal
    document.getElementById('howToUseBtn').addEventListener('click', () => {
      document.getElementById('howToUseModal').classList.remove('hidden');
    });
    document.getElementById('closeHowToUseModalBtn').addEventListener('click', () => {
      document.getElementById('howToUseModal').classList.add('hidden');
    });

    // Export Modal (PDF & CSV)
    document.getElementById('exportModalBtn').addEventListener('click', () => {
      document.getElementById('exportModal').classList.remove('hidden');
    });
    document.getElementById('closeExportModalBtn').addEventListener('click', () => {
      document.getElementById('exportModal').classList.add('hidden');
    });
    document.getElementById('downloadPdfBtn').addEventListener('click', exportMonthlyPdf);
    document.getElementById('downloadCsvBtn').addEventListener('click', downloadCsv);

    // Table Event Delegation (Edit/Delete icons)
    document.getElementById('habitTableBody').addEventListener('click', (e) => {
      const editBtn = e.target.closest('.edit-habit-btn');
      if (editBtn) {
        openEditHabitModal(editBtn.dataset.id);
        return;
      }
      const deleteBtn = e.target.closest('.delete-habit-btn');
      if (deleteBtn) {
        deleteHabit(deleteBtn.dataset.id);
      }
    });

    // Undo & Redo Button Handlers
    document.getElementById('undoBtn').addEventListener('click', handleUndo);
    document.getElementById('redoBtn').addEventListener('click', handleRedo);

    // Global Keyboard Shortcuts
    window.addEventListener('keydown', (e) => {
      // Escape key closes account menu and any active modal dialogs
      if (e.key === 'Escape') {
        closeAccountMenu();
        [
          'habitModal', 'presetsModal', 'howToUseModal', 'exportModal',
          'saasAuthModal', 'subscriptionModal', 'profileModal',
          'shortcutsModal', 'cloudConfigModal'
        ].forEach(modalId => {
          const modal = document.getElementById(modalId);
          if (modal) modal.classList.add('hidden');
        });
        return;
      }

      if (['INPUT', 'TEXTAREA', 'SELECT'].includes(document.activeElement.tagName)) {
        return;
      }

      // Undo / Redo
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') {
        if (e.shiftKey) {
          e.preventDefault();
          handleRedo();
        } else {
          e.preventDefault();
          handleUndo();
        }
      } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'y') {
        e.preventDefault();
        handleRedo();
      } else if ((e.ctrlKey || e.metaKey) && e.key === '/') {
        // Keyboard shortcuts modal
        e.preventDefault();
        openShortcutsModal();
      } else if (e.key.toLowerCase() === 't') {
        // Jump today
        e.preventDefault();
        document.getElementById('todayBtn').click();
      } else if (e.key.toLowerCase() === 'n') {
        // Add new habit
        e.preventDefault();
        openAddHabitModal();
      } else if (e.key.toLowerCase() === 'd') {
        // Toggle dark / light theme
        e.preventDefault();
        toggleTheme();
      }
    });

    // --- SaaS Header Auth Buttons ---
    const openSignInBtn = document.getElementById('openSignInBtn');
    const openSignUpBtn = document.getElementById('openSignUpBtn');
    if (openSignInBtn) openSignInBtn.addEventListener('click', () => openSaasAuthModal('signin'));
    if (openSignUpBtn) openSignUpBtn.addEventListener('click', () => openSaasAuthModal('signup'));

    // Centered SaaS Auth Modal controls
    const closeSaasAuthBtn = document.getElementById('closeSaasAuthModalBtn');
    if (closeSaasAuthBtn) closeSaasAuthBtn.addEventListener('click', closeSaasAuthModal);

    const tabSignIn = document.getElementById('tabSignInBtn');
    const tabSignUp = document.getElementById('tabSignUpBtn');
    if (tabSignIn) tabSignIn.addEventListener('click', () => switchSaasAuthTab('signin'));
    if (tabSignUp) tabSignUp.addEventListener('click', () => switchSaasAuthTab('signup'));

    const authForm = document.getElementById('saasAuthForm');
    if (authForm) authForm.addEventListener('submit', handleSaasAuthFormSubmit);

    const forgotBtn = document.getElementById('forgotPasswordBtn');
    if (forgotBtn) forgotBtn.addEventListener('click', handleForgotPassword);

    const togglePasswordBtn = document.getElementById('togglePasswordBtn');
    if (togglePasswordBtn) togglePasswordBtn.addEventListener('click', togglePasswordVisibility);

    const passwordInput = document.getElementById('authPasswordInput');
    if (passwordInput) {
      passwordInput.addEventListener('input', (e) => {
        if (currentAuthMode === 'signup') {
          updatePasswordStrength(e.target.value);
        }
      });
    }

    // --- User Profile Pill & SaaS Account Dropdown Menu ---
    const userProfileBtn = document.getElementById('userProfileBtn');
    if (userProfileBtn) {
      userProfileBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        const menu = document.getElementById('saasAccountMenu');
        if (menu) {
          menu.classList.toggle('hidden');
        }
      });
    }

    const menuProfileBtn = document.getElementById('menuProfileBtn');
    if (menuProfileBtn) {
      menuProfileBtn.addEventListener('click', () => {
        closeAccountMenu();
        openProfileModal();
      });
    }

    const menuForceSyncBtn = document.getElementById('menuForceSyncBtn');
    if (menuForceSyncBtn) {
      menuForceSyncBtn.addEventListener('click', () => {
        closeAccountMenu();
        triggerCloudSync(true);
      });
    }

    const menuSubBtn = document.getElementById('menuSubscriptionBtn');
    if (menuSubBtn) {
      menuSubBtn.addEventListener('click', () => {
        closeAccountMenu();
        openSubscriptionModal();
      });
    }

    const menuLogoutBtn = document.getElementById('menuLogoutBtn');
    if (menuLogoutBtn) {
      menuLogoutBtn.addEventListener('click', handleSignOut);
    }

    // --- Pricing & Subscription Modal ---
    const closeSubModalBtn = document.getElementById('closeSubModalBtn');
    if (closeSubModalBtn) closeSubModalBtn.addEventListener('click', closeSubscriptionModal);

    const btnPlanFree = document.getElementById('btnPlanFree');
    const btnPlanPro = document.getElementById('btnPlanPro');
    const btnPlanPremium = document.getElementById('btnPlanPremium');

    if (btnPlanFree) btnPlanFree.addEventListener('click', () => handlePlanUpgrade('free'));
    if (btnPlanPro) btnPlanPro.addEventListener('click', () => handlePlanUpgrade('pro'));
    if (btnPlanPremium) btnPlanPremium.addEventListener('click', () => handlePlanUpgrade('premium'));

    // --- Profile Modal Controls ---
    const closeProfileBtn = document.getElementById('closeProfileModalBtn');
    const cancelProfileBtn = document.getElementById('cancelProfileBtn');
    const profileForm = document.getElementById('profileEditForm');
    if (closeProfileBtn) closeProfileBtn.addEventListener('click', closeProfileModal);
    if (cancelProfileBtn) cancelProfileBtn.addEventListener('click', closeProfileModal);
    if (profileForm) profileForm.addEventListener('submit', handleProfileUpdate);

    // --- Shortcuts Modal Controls ---
    const closeShortcutsBtn = document.getElementById('closeShortcutsModalBtn');
    if (closeShortcutsBtn) closeShortcutsBtn.addEventListener('click', closeShortcutsModal);

    // --- Cloud Config Modal Controls ---
    const closeCloudBtn = document.getElementById('closeCloudConfigModalBtn');
    const cloudForm = document.getElementById('cloudConfigForm');
    const resetCloudBtn = document.getElementById('resetDefaultCloudBtn');
    if (closeCloudBtn) closeCloudBtn.addEventListener('click', closeCloudConfigModal);
    if (cloudForm) cloudForm.addEventListener('submit', handleSaveCloudConfig);
    if (resetCloudBtn) resetCloudBtn.addEventListener('click', handleResetCloudConfig);

    // Close Modals and Dropdowns on background click
    window.addEventListener('click', (e) => {
      const profileWrapper = document.getElementById('userProfileDropdownWrapper');
      if (profileWrapper && !profileWrapper.contains(e.target)) {
        closeAccountMenu();
      }

      [
        'habitModal', 'presetsModal', 'howToUseModal', 'exportModal',
        'saasAuthModal', 'subscriptionModal', 'profileModal',
        'shortcutsModal', 'cloudConfigModal'
      ].forEach(modalId => {
        const modal = document.getElementById(modalId);
        if (modal && e.target === modal) {
          modal.classList.add('hidden');
        }
      });
    });
  }

  function closeAccountMenu() {
    const menu = document.getElementById('saasAccountMenu');
    if (menu) menu.classList.add('hidden');
  }

  function toggleTheme() {
    state.theme = state.theme === 'dark' ? 'light' : 'dark';
    saveStateToStorage();
    applyTheme();
    const shortcutLabel = document.getElementById('themeShortcutLabel');
    if (shortcutLabel) shortcutLabel.textContent = state.theme === 'dark' ? 'Dark' : 'Light';
  }

  // --- SaaS Authentication & Cloud Sync Engine ---

  function getFirebaseConfig() {
    try {
      const custom = localStorage.getItem('notion_habit_firebase_config');
      if (custom) {
        const parsed = JSON.parse(custom);
        if (isValidFirebaseConfig(parsed)) {
          return {
            apiKey: parsed.apiKey.trim(),
            authDomain: parsed.authDomain ? parsed.authDomain.trim() : `${parsed.projectId.trim()}.firebaseapp.com`,
            projectId: parsed.projectId.trim()
          };
        }
        // Discard tampered or invalid override
        localStorage.removeItem('notion_habit_firebase_config');
      }
    } catch (e) {
      try { localStorage.removeItem('notion_habit_firebase_config'); } catch (_) {}
    }

    // Public Firebase Web Client Configuration (protected by Firestore Security Rules & API key referrer restrictions)
    return {
      apiKey: "AIzaSyBJgHyWCi7WphbTr-osIIg5LlxJULoQsFc",
      authDomain: "myday-8a542.firebaseapp.com",
      projectId: "myday-8a542",
      storageBucket: "myday-8a542.firebasestorage.app",
      messagingSenderId: "583558493192",
      appId: "1:583558493192:web:3508478590846ff8b74dbd",
      measurementId: "G-QHXQ5LYF1Q"
    };
  }

  function initCloudAndAuth() {
    const config = getFirebaseConfig();

    if (typeof firebase !== 'undefined') {
      try {
        if (!firebase.apps.length) {
          firebase.initializeApp(config);
        }
        firebaseAuth = firebase.auth();
        firestoreDb = firebase.firestore();

        // Enable offline persistence for instantaneous local response
        firestoreDb.enablePersistence({ synchronizeTabs: true }).catch(err => {
          if (err.code === 'failed-precondition' || err.code === 'unimplemented') {
            // Ignore tab concurrency errors
          }
        });

        // Set persistent login by default (user can override via Remember Me checkbox)
        firebaseAuth.setPersistence(firebase.auth.Auth.Persistence.LOCAL).catch(() => {});

        // Listen for Authentication state changes
        firebaseAuth.onAuthStateChanged(handleAuthStateChange);
      } catch (err) {
        console.error('Firebase initialization failed; authentication disabled:', err);
        firebaseAuth = null;
        firestoreDb = null;
        currentUser = null;
      }
    } else {
      console.error('Firebase SDK unavailable; cloud authentication is disabled.');
      firebaseAuth = null;
      firestoreDb = null;
      currentUser = null;
    }
  }

  async function handleAuthStateChange(user) {
    if (user) {
      currentUser = {
        uid: user.uid,
        email: user.email || 'user@example.com',
        displayName: user.displayName || (user.email ? user.email.split('@')[0] : 'User'),
        photoURL: user.photoURL || null,
        metadata: user.metadata || {}
      };

      // Load user's isolated workspace
      loadStateFromStorage();
      attachCloudListener(user.uid);
    } else {
      currentUser = null;
      if (cloudUnsubscribe) {
        cloudUnsubscribe();
        cloudUnsubscribe = null;
      }
      loadStateFromStorage();
    }

    updateAuthUi();
    populateCalendarDropdowns();
    renderApp();
  }

  function updateAuthUi() {
    const unauthWrapper = document.getElementById('unauthButtonsWrapper');
    const profileWrapper = document.getElementById('userProfileDropdownWrapper');
    const nameDisplay = document.getElementById('userNameDisplay');
    const avatarLetter = document.getElementById('userAvatarLetter');
    const menuAvatar = document.getElementById('menuAvatarCircle');
    const menuDisplayName = document.getElementById('menuDisplayName');
    const menuEmail = document.getElementById('menuEmail');

    // Always ensure dropdown starts/stays closed by default
    closeAccountMenu();

    if (currentUser) {
      if (unauthWrapper) unauthWrapper.classList.add('hidden');
      if (profileWrapper) profileWrapper.classList.remove('hidden');

      const displayName = currentUser.displayName || (currentUser.email ? currentUser.email.split('@')[0] : 'User');
      const email = currentUser.email || 'user@example.com';
      const initial = (displayName || email).charAt(0).toUpperCase();

      if (nameDisplay) nameDisplay.textContent = displayName;
      if (avatarLetter) avatarLetter.textContent = initial;
      if (menuAvatar) menuAvatar.textContent = initial;
      if (menuDisplayName) menuDisplayName.textContent = displayName;
      if (menuEmail) menuEmail.textContent = email;

      updateSyncBadge('synced');
    } else {
      if (unauthWrapper) unauthWrapper.classList.remove('hidden');
      if (profileWrapper) profileWrapper.classList.add('hidden');
      updateSyncBadge('guest');
    }
  }

  function updateSyncBadge(status) {
    const dot = document.getElementById('syncStatusDot');
    const menuText = document.getElementById('menuSyncSubtext');
    if (!dot) return;

    dot.className = 'sync-status-dot';

    if (status === 'synced') {
      dot.classList.add('synced');
      dot.title = 'Cloud Synced';
      if (menuText) menuText.innerHTML = '🟢 Synced to Cloud';
    } else if (status === 'syncing') {
      dot.classList.add('syncing');
      dot.title = 'Syncing changes...';
      if (menuText) menuText.innerHTML = '🟡 Syncing...';
    } else if (status === 'offline') {
      dot.classList.add('offline');
      dot.title = 'Saved locally (Offline)';
      if (menuText) menuText.innerHTML = '🔴 Offline (Local)';
    } else {
      dot.classList.add('guest');
      dot.title = 'Guest Mode';
      if (menuText) menuText.innerHTML = '⚪ Local Guest';
    }
  }

  // --- Multi-Tenant Firestore Isolated Sync ---
  function triggerCloudSync(isManual = false) {
    if (!currentUser) {
      updateSyncBadge('guest');
      if (isManual) showToast('Sign in to sync your habits to the Cloud! ⚡', 'info');
      return;
    }

    updateSyncBadge('syncing');
    if (cloudSyncTimeout) clearTimeout(cloudSyncTimeout);

    const delay = isManual ? 0 : 400;
    cloudSyncTimeout = setTimeout(async () => {
      if (firestoreDb && currentUser) {
        try {
          // Store under partitioned user path: users/{uid}/habits/workspace
          const ownerName = sanitizePlainText(currentUser.displayName || currentUser.email.split('@')[0], 100, 'User') || 'User';
          await firestoreDb.collection('users').doc(currentUser.uid).collection('habits').doc('workspace').set({
            ownerEmail: currentUser.email,
            ownerName: ownerName,
            state: state,
            lastUpdated: firebase.firestore.FieldValue.serverTimestamp()
          }, { merge: true });

          updateSyncBadge('synced');
          if (isManual) showToast('Cloud sync complete! All changes backed up. ☁️', 'success');
        } catch (err) {
          console.warn('Cloud sync fallback to offline:', err);
          updateSyncBadge('offline');
          if (isManual) showToast('Saved locally. Will sync automatically when online.', 'warning');
        }
      } else {
        updateSyncBadge('synced');
        if (isManual) showToast('Private workspace updated! 🚀', 'success');
      }
    }, delay);
  }

  function attachCloudListener(uid) {
    if (cloudUnsubscribe) {
      cloudUnsubscribe();
      cloudUnsubscribe = null;
    }
    if (!firestoreDb) return;

    try {
      // Listen to isolated user habit workspace
      cloudUnsubscribe = firestoreDb.collection('users').doc(uid).collection('habits').doc('workspace').onSnapshot(doc => {
        if (doc.exists) {
          const remoteData = doc.data();
          if (remoteData && remoteData.state) {
            const remoteStr = JSON.stringify(remoteData.state);
            const localStr = JSON.stringify(state);

            if (remoteStr !== localStr) {
              isRemoteSyncInProgress = true;
              state = validateAndSanitizeState(remoteData.state);
              try {
                localStorage.setItem(getActiveStorageKey(), JSON.stringify(state));
              } catch (e) {}
              populateCalendarDropdowns();
              renderApp();
              updateSyncBadge('synced');
              isRemoteSyncInProgress = false;
            }
          }
        }
      }, err => {
        console.warn('Firestore snapshot listener offline mode:', err);
        updateSyncBadge('offline');
      });
    } catch (err) {
      console.warn('Snapshot listener attachment notice:', err);
    }
  }

  // --- Centered Glassmorphic SaaS Auth Modal ---
  function openSaasAuthModal(mode = 'signin') {
    switchSaasAuthTab(mode);
    clearAuthAlert();
    document.getElementById('authEmailInput').value = '';
    document.getElementById('authPasswordInput').value = '';
    const confirmInput = document.getElementById('authConfirmPasswordInput');
    if (confirmInput) confirmInput.value = '';
    const nameInput = document.getElementById('authFullNameInput');
    if (nameInput) nameInput.value = '';

    document.getElementById('saasAuthModal').classList.remove('hidden');
    setTimeout(() => {
      const emailField = document.getElementById('authEmailInput');
      if (emailField) emailField.focus();
    }, 100);
  }

  function closeSaasAuthModal() {
    document.getElementById('saasAuthModal').classList.add('hidden');
  }

  function switchSaasAuthTab(mode) {
    currentAuthMode = mode;
    clearAuthAlert();

    const tabSignIn = document.getElementById('tabSignInBtn');
    const tabSignUp = document.getElementById('tabSignUpBtn');
    const fullNameGroup = document.getElementById('fullNameGroup');
    const securitySection = document.getElementById('signUpSecuritySection');
    const rememberRow = document.getElementById('rememberMeRow');
    const forgotPasswordBtn = document.getElementById('forgotPasswordBtn');
    const submitText = document.getElementById('authSubmitBtnText');
    const modalTitle = document.getElementById('modalAuthTitle');
    const modalSubtitle = document.getElementById('modalAuthSubtitle');
    const confirmInput = document.getElementById('authConfirmPasswordInput');
    const passwordInput = document.getElementById('authPasswordInput');

    if (mode === 'signin') {
      if (tabSignIn) tabSignIn.classList.add('active');
      if (tabSignUp) tabSignUp.classList.remove('active');
      if (fullNameGroup) fullNameGroup.classList.add('hidden');
      if (securitySection) securitySection.classList.add('hidden');
      if (rememberRow) rememberRow.classList.remove('hidden');
      if (forgotPasswordBtn) forgotPasswordBtn.classList.remove('hidden');
      if (confirmInput) {
        confirmInput.required = false;
        confirmInput.value = '';
      }
      if (submitText) submitText.textContent = 'Sign In to Account';
      if (modalTitle) modalTitle.textContent = 'Welcome to MYDAY';
      if (modalSubtitle) modalSubtitle.textContent = 'Sign in to access your cloud-synced day tracker dashboard.';
    } else {
      if (tabSignUp) tabSignUp.classList.add('active');
      if (tabSignIn) tabSignIn.classList.remove('active');
      if (fullNameGroup) fullNameGroup.classList.remove('hidden');
      if (securitySection) securitySection.classList.remove('hidden');
      if (rememberRow) rememberRow.classList.add('hidden');
      if (forgotPasswordBtn) forgotPasswordBtn.classList.add('hidden');
      if (confirmInput) confirmInput.required = true;
      if (submitText) submitText.textContent = 'Create Free Account';
      if (modalTitle) modalTitle.textContent = 'Get Started with MYDAY';
      if (modalSubtitle) modalSubtitle.textContent = 'Join thousands of builders achieving their daily goals.';
      if (passwordInput && passwordInput.value) {
        updatePasswordStrength(passwordInput.value);
      }
    }
  }

  function showAuthAlert(message, type = 'error') {
    const banner = document.getElementById('authAlertBanner');
    if (!banner) return;
    banner.className = `auth-alert ${type}`;
    let icon = '⚠';
    if (type === 'success') icon = '✓';
    else if (type === 'info') icon = 'ℹ';
    else if (type === 'warning' || type === 'suggestion') icon = '💡';
    banner.innerHTML = `<span class="alert-icon">${icon}</span><div class="alert-msg">${escapeHtml(message)}</div>`;
    banner.classList.remove('hidden');
  }

  function clearAuthAlert() {
    const banner = document.getElementById('authAlertBanner');
    if (!banner) return;
    banner.textContent = '';
    banner.classList.add('hidden');
  }

  function togglePasswordVisibility() {
    const passwordInput = document.getElementById('authPasswordInput');
    const confirmInput = document.getElementById('authConfirmPasswordInput');
    const eyeIcon = document.getElementById('eyeIcon');
    if (!passwordInput) return;

    const isPassword = passwordInput.type === 'password';
    passwordInput.type = isPassword ? 'text' : 'password';
    if (confirmInput) confirmInput.type = isPassword ? 'text' : 'password';

    if (eyeIcon) {
      if (isPassword) {
        eyeIcon.innerHTML = '<path d="M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19m-6.72-1.07a3 3 0 1 1-4.24-4.24"></path><line x1="1" y1="1" x2="23" y2="23"></line>';
      } else {
        eyeIcon.innerHTML = '<path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"></path><circle cx="12" cy="12" r="3"></circle>';
      }
    }
  }

  function updatePasswordStrength(pwd) {
    const strengthText = document.getElementById('strengthText');
    const meterFill = document.getElementById('strengthMeterFill');

    const reqLength = document.getElementById('reqLength');
    const reqUpper = document.getElementById('reqUpper');
    const reqNumber = document.getElementById('reqNumber');
    const reqSymbol = document.getElementById('reqSymbol');

    const hasLength = pwd.length >= 8;
    const hasUpper = /[A-Z]/.test(pwd);
    const hasNumber = /[0-9]/.test(pwd);
    const hasSymbol = /[^A-Za-z0-9]/.test(pwd);

    setReqStatus(reqLength, hasLength);
    setReqStatus(reqUpper, hasUpper);
    setReqStatus(reqNumber, hasNumber);
    setReqStatus(reqSymbol, hasSymbol);

    let score = 0;
    if (hasLength) score++;
    if (hasUpper) score++;
    if (hasNumber) score++;
    if (hasSymbol) score++;

    let level = 'weak';
    let text = 'Weak';
    if (score === 2) {
      level = 'fair';
      text = 'Fair';
    } else if (score === 3) {
      level = 'good';
      text = 'Good';
    } else if (score === 4) {
      level = 'strong';
      text = 'Strong';
    }

    if (strengthText) {
      strengthText.className = `strength-badge ${level}`;
      strengthText.textContent = text;
    }

    if (meterFill) {
      meterFill.className = `meter-fill ${level}`;
    }
  }

  function setReqStatus(el, isValid) {
    if (!el) return;
    if (isValid) {
      el.classList.add('valid');
      el.querySelector('.req-icon').textContent = '✓';
    } else {
      el.classList.remove('valid');
      el.querySelector('.req-icon').textContent = '○';
    }
  }

  // Handle Form Submission (Sign In & Sign Up)
  async function handleSaasAuthFormSubmit(e) {
    e.preventDefault();
    clearAuthAlert();

    const email = document.getElementById('authEmailInput').value.trim();
    const password = document.getElementById('authPasswordInput').value;
    const confirmPassword = document.getElementById('authConfirmPasswordInput') ? document.getElementById('authConfirmPasswordInput').value : '';
    const fullName = document.getElementById('authFullNameInput') ? document.getElementById('authFullNameInput').value.trim() : '';
    const rememberMe = document.getElementById('rememberMeCheckbox') ? document.getElementById('rememberMeCheckbox').checked : true;

    const submitBtn = document.getElementById('authSubmitBtn');
    const submitText = document.getElementById('authSubmitBtnText');

    if (!email || !password) {
      showAuthAlert('Please enter your email and password.');
      return;
    }

    if (currentAuthMode === 'signup') {
      if (password.length < 8) {
        showAuthAlert('Password must be at least 8 characters long.');
        return;
      }
      if (password !== confirmPassword) {
        showAuthAlert('Passwords do not match. Please verify your confirm password.');
        return;
      }
    }

    submitBtn.disabled = true;
    submitText.textContent = currentAuthMode === 'signup' ? 'Creating Account...' : 'Authenticating...';

    try {
      if (firebaseAuth) {
        // Set persistence based on Remember Me
        const persistence = rememberMe ? firebase.auth.Auth.Persistence.LOCAL : firebase.auth.Auth.Persistence.SESSION;
        await firebaseAuth.setPersistence(persistence);

        if (currentAuthMode === 'signup') {
          const userCredential = await firebaseAuth.createUserWithEmailAndPassword(email, password);
          const user = userCredential.user;

          const safeDisplayName = sanitizePlainText(fullName || email.split('@')[0], 100, 'User') || 'User';

          if (fullName) {
            await user.updateProfile({ displayName: safeDisplayName });
          }

          // Initialize isolated Firestore document for new user (use normalized user.email from Firebase Auth)
          const normalizedEmail = user.email || email.toLowerCase();
          if (firestoreDb) {
            await firestoreDb.collection('users').doc(user.uid).collection('profile').doc('info').set({
              displayName: safeDisplayName,
              email: normalizedEmail,
              createdAt: firebase.firestore.FieldValue.serverTimestamp()
            });

            await firestoreDb.collection('users').doc(user.uid).collection('habits').doc('workspace').set({
              ownerEmail: normalizedEmail,
              ownerName: safeDisplayName,
              state: state,
              lastUpdated: firebase.firestore.FieldValue.serverTimestamp()
            });
          }

          closeSaasAuthModal();
          showToast(`Welcome aboard, ${safeDisplayName}! 🚀 Your private cloud workspace is ready.`, 'success');
        } else {
          await firebaseAuth.signInWithEmailAndPassword(email, password);
          closeSaasAuthModal();
          showToast(`Welcome back! ⚡ Workspace synced.`, 'success');
        }
      } else {
        // Fail closed: Firebase Authentication is the only trusted auth provider
        throw { code: 'auth/service-unavailable' };
      }
    } catch (err) {
      console.error('Auth submit error:', err.code || 'unknown');
      let msg = 'Authentication failed. Please check your connection and try again.';
      if (err.code === 'auth/wrong-password' || err.code === 'auth/user-not-found' || err.code === 'auth/invalid-credential') {
        msg = 'Incorrect email or password. Please try again.';
      } else if (err.code === 'auth/email-already-in-use') {
        msg = 'An account with this email already exists. Try signing in.';
      } else if (err.code === 'auth/weak-password') {
        msg = 'Password is too weak. Please use at least 8 characters.';
      } else if (err.code === 'auth/invalid-email') {
        msg = 'Please enter a valid email address.';
      } else if (err.code === 'auth/too-many-requests') {
        msg = 'Too many attempts. Please wait a few minutes before trying again.';
      } else if (err.code === 'auth/network-request-failed') {
        msg = 'Network error. Please check your internet connection and try again.';
      } else if (err.code === 'auth/user-disabled') {
        msg = 'This account has been disabled. Please contact support.';
      } else if (err.code === 'auth/service-unavailable') {
        msg = 'Authentication service is currently unavailable. Please check your connection and reload.';
      }
      showAuthAlert(msg);
    } finally {
      submitBtn.disabled = false;
      submitText.textContent = currentAuthMode === 'signup' ? 'Create Free Account' : 'Sign In to Account';
    }
  }

  let forgotPasswordCooldownTimer = null;

  function startForgotPasswordCooldown(seconds = 60) {
    const forgotBtn = document.getElementById('forgotPasswordBtn');
    if (!forgotBtn) return;

    if (forgotPasswordCooldownTimer) {
      clearInterval(forgotPasswordCooldownTimer);
      forgotPasswordCooldownTimer = null;
    }

    let remaining = seconds;
    forgotBtn.disabled = true;
    forgotBtn.textContent = `Resend in ${remaining}s`;

    forgotPasswordCooldownTimer = setInterval(() => {
      remaining--;
      if (remaining > 0) {
        forgotBtn.textContent = `Resend in ${remaining}s`;
      } else {
        clearInterval(forgotPasswordCooldownTimer);
        forgotPasswordCooldownTimer = null;
        forgotBtn.disabled = false;
        forgotBtn.textContent = 'Resend reset link';
      }
    }, 1000);
  }

  async function handleForgotPassword() {
    const forgotBtn = document.getElementById('forgotPasswordBtn');
    if (forgotBtn && forgotBtn.disabled) return;

    const emailInput = document.getElementById('authEmailInput');
    const email = emailInput ? emailInput.value.trim() : '';

    // Validate email format
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!email || !emailRegex.test(email)) {
      showAuthAlert('Please enter a valid email address above first.', 'error');
      if (emailInput) emailInput.focus();
      return;
    }

    // Set loading state on button
    if (forgotBtn) {
      forgotBtn.disabled = true;
      forgotBtn.textContent = 'Sending link...';
    }
    clearAuthAlert();

    try {
      if (!firebaseAuth) {
        throw new Error('Authentication service is currently unavailable. Please check your network connection or cloud database configuration.');
      }

      await firebaseAuth.sendPasswordResetEmail(email);

      // Security requirement: Generic enumeration-safe suggestion message (Yellow Alert)
      showAuthAlert(
        `If an account exists for ${email}, a password reset link has been sent. Please check your Inbox, Spam, Junk, and Promotions folders.`,
        'suggestion'
      );

      // Start 60-second cooldown timer
      startForgotPasswordCooldown(60);
    } catch (err) {
      console.error('Firebase password reset error:', err);
      let userMsg = 'Unable to send password reset email at this moment. Please try again.';

      if (err.code === 'auth/invalid-email') {
        userMsg = 'Please provide a valid email address.';
      } else if (err.code === 'auth/too-many-requests') {
        userMsg = 'Too many requests. Please wait a few minutes before trying again.';
        startForgotPasswordCooldown(60);
      } else if (err.code === 'auth/network-request-failed') {
        userMsg = 'Network connection issue. Please check your internet connection and try again.';
      } else if (err.code === 'auth/user-not-found') {
        // Enforce generic message in yellow suggestion style
        userMsg = `If an account exists for ${email}, a password reset link has been sent. Please check your Inbox, Spam, Junk, and Promotions folders.`;
        showAuthAlert(userMsg, 'suggestion');
        startForgotPasswordCooldown(60);
        return;
      } else if (err.message && !err.code) {
        userMsg = err.message;
      }

      showAuthAlert(userMsg, 'error');

      // Re-enable button if no active cooldown
      if (forgotBtn && !forgotPasswordCooldownTimer) {
        forgotBtn.disabled = false;
        forgotBtn.textContent = 'Forgot password?';
      }
    }
  }

  async function handleSignOut() {
    closeAccountMenu();
    if (confirm('Log out of your MYDAY account?')) {
      const prevUid = currentUser && currentUser.uid ? currentUser.uid : null;

      if (cloudSyncTimeout) {
        clearTimeout(cloudSyncTimeout);
        cloudSyncTimeout = null;
      }
      if (cloudUnsubscribe) {
        cloudUnsubscribe();
        cloudUnsubscribe = null;
      }

      try {
        if (firebaseAuth) {
          await firebaseAuth.signOut();
        }
      } catch (e) {}

      // Clear departing user's cached local state & undo history for shared-device privacy
      try {
        if (prevUid) {
          localStorage.removeItem(`notion_habit_os_user_${prevUid}`);
        }
        cleanupLegacyInsecureAuthStorage();
      } catch (e) {}
      undoStack.length = 0;
      redoStack.length = 0;

      currentUser = null;
      seedInitialState();
      updateAuthUi();
      populateCalendarDropdowns();
      renderApp();
      showToast('Logged out successfully. Switched to guest workspace.', 'info');
    }
  }

  // --- Profile Modal & Editing ---
  function openProfileModal() {
    if (!currentUser) {
      openSaasAuthModal('signin');
      return;
    }

    const name = currentUser.displayName || (currentUser.email ? currentUser.email.split('@')[0] : 'User');
    const email = currentUser.email || 'user@example.com';
    const initial = name.charAt(0).toUpperCase();

    document.getElementById('profileLargeAvatar').textContent = initial;
    document.getElementById('profileHeroName').textContent = name;
    document.getElementById('profileHeroEmail').textContent = email;
    document.getElementById('editDisplayNameInput').value = name;
    document.getElementById('profileEmailReadonly').value = email;

    document.getElementById('profileModal').classList.remove('hidden');
  }

  function closeProfileModal() {
    document.getElementById('profileModal').classList.add('hidden');
  }

  async function handleProfileUpdate(e) {
    e.preventDefault();
    if (!currentUser || !firebaseAuth || !firebaseAuth.currentUser) return;

    const newName = sanitizePlainText(document.getElementById('editDisplayNameInput').value, 100);
    if (!newName) {
      alert('Please enter a display name.');
      return;
    }

    try {
      await firebaseAuth.currentUser.updateProfile({ displayName: newName });
      if (firestoreDb) {
        const profileRef = firestoreDb.collection('users').doc(currentUser.uid).collection('profile').doc('info');
        const profileSnap = await profileRef.get();
        if (profileSnap.exists) {
          await profileRef.update({ displayName: newName });
        } else {
          await profileRef.set({
            displayName: newName,
            email: firebaseAuth.currentUser.email,
            createdAt: firebase.firestore.FieldValue.serverTimestamp()
          });
        }
      }
      currentUser.displayName = newName;
      updateAuthUi();
      closeProfileModal();
      showToast('Profile updated successfully! ✨', 'success');
    } catch (err) {
      console.warn('Profile update failed:', err.code || 'unknown');
      showToast('Could not update profile right now. Please try again.', 'error');
    }
  }



  // --- Keyboard Shortcuts Modal Controls ---
  function openShortcutsModal() {
    document.getElementById('shortcutsModal').classList.remove('hidden');
  }

  function closeShortcutsModal() {
    document.getElementById('shortcutsModal').classList.add('hidden');
  }

  // --- Cloud Config Modal Controls ---
  function openCloudConfigModal() {
    const config = getFirebaseConfig();
    document.getElementById('cfgApiKey').value = config.apiKey || '';
    document.getElementById('cfgAuthDomain').value = config.authDomain || '';
    document.getElementById('cfgProjectId').value = config.projectId || '';
    document.getElementById('cloudConfigModal').classList.remove('hidden');
  }

  function closeCloudConfigModal() {
    document.getElementById('cloudConfigModal').classList.add('hidden');
  }

  function handleSaveCloudConfig(e) {
    e.preventDefault();
    const apiKey = document.getElementById('cfgApiKey').value.trim();
    const authDomain = document.getElementById('cfgAuthDomain').value.trim();
    const projectId = document.getElementById('cfgProjectId').value.trim();

    const config = { apiKey, authDomain, projectId };
    if (!isValidFirebaseConfig(config)) {
      alert('Please provide a valid Firebase API Key, Project ID, and Auth Domain (*.firebaseapp.com or *.web.app).');
      return;
    }

    localStorage.setItem('notion_habit_firebase_config', JSON.stringify(config));
    closeCloudConfigModal();
    showToast('Database configuration saved! Reloading...', 'success');
    setTimeout(() => window.location.reload(), 600);
  }

  function handleResetCloudConfig() {
    if (confirm('Reset to default Cloud database configuration?')) {
      localStorage.removeItem('notion_habit_firebase_config');
      closeCloudConfigModal();
      showToast('Reset to default Cloud database. Reloading...', 'info');
      setTimeout(() => window.location.reload(), 600);
    }
  }

  // Run on DOM ready
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }

})();



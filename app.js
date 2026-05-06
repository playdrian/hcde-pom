const DEFAULTS = {
  durations: {
    focus: 25,
    short: 5,
    long: 15
  },
  roundsBeforeLong: 4,
  autoStart: false,
  theme: "light",
  completedFocusRounds: 0,
  todayMinutes: 0
};

const MODE_LABELS = {
  focus: "Focus",
  short: "Short break",
  long: "Long break"
};

const state = {
  settings: loadSettings(),
  mode: "focus",
  remaining: 0,
  total: 0,
  running: false,
  intervalId: null,
  lastTick: null
};

const els = {
  timeDisplay: document.querySelector("#timeDisplay"),
  modeLabel: document.querySelector("#modeLabel"),
  sessionCount: document.querySelector("#sessionCount"),
  progressValue: document.querySelector("#progressValue"),
  startPause: document.querySelector("#startPause"),
  resetTimer: document.querySelector("#resetTimer"),
  skipTimer: document.querySelector("#skipTimer"),
  resetStats: document.querySelector("#resetStats"),
  themeToggle: document.querySelector("#themeToggle"),
  todayMinutes: document.querySelector("#todayMinutes"),
  nextMode: document.querySelector("#nextMode"),
  autoStart: document.querySelector("#autoStart"),
  tabs: document.querySelectorAll("[data-mode]"),
  inputs: {
    focus: document.querySelector("#focusMinutes"),
    short: document.querySelector("#shortMinutes"),
    long: document.querySelector("#longMinutes"),
    rounds: document.querySelector("#roundsBeforeLong")
  }
};

init();

function init() {
  applyTheme();
  syncSettingsInputs();
  setMode("focus", { preserveRunState: false });
  bindEvents();
  render();
}

function bindEvents() {
  els.startPause.addEventListener("click", toggleTimer);
  els.resetTimer.addEventListener("click", resetCurrentTimer);
  els.skipTimer.addEventListener("click", () => completeMode({ skipped: true }));
  els.resetStats.addEventListener("click", resetStats);
  els.themeToggle.addEventListener("click", toggleTheme);
  els.autoStart.addEventListener("change", () => {
    state.settings.autoStart = els.autoStart.checked;
    saveSettings();
  });

  els.tabs.forEach((tab) => {
    tab.addEventListener("click", () => setMode(tab.dataset.mode, { preserveRunState: false }));
  });

  Object.entries(els.inputs).forEach(([key, input]) => {
    input.addEventListener("change", () => updateSetting(key, input));
  });
}

function loadSettings() {
  const saved = JSON.parse(localStorage.getItem("hcde-pom-settings") || "null");
  return {
    ...DEFAULTS,
    ...saved,
    durations: {
      ...DEFAULTS.durations,
      ...(saved?.durations || {})
    }
  };
}

function saveSettings() {
  localStorage.setItem("hcde-pom-settings", JSON.stringify(state.settings));
}

function syncSettingsInputs() {
  els.inputs.focus.value = state.settings.durations.focus;
  els.inputs.short.value = state.settings.durations.short;
  els.inputs.long.value = state.settings.durations.long;
  els.inputs.rounds.value = state.settings.roundsBeforeLong;
  els.autoStart.checked = state.settings.autoStart;
}

function updateSetting(key, input) {
  const value = clamp(Number(input.value), Number(input.min), Number(input.max));
  input.value = value;

  if (key === "rounds") {
    state.settings.roundsBeforeLong = value;
  } else {
    state.settings.durations[key] = value;
  }

  saveSettings();
  if (!state.running && (key === state.mode || key === "rounds")) {
    setMode(state.mode, { preserveRunState: false });
  }
  render();
}

function setMode(mode, { preserveRunState }) {
  stopTimer();
  state.mode = mode;
  state.total = state.settings.durations[mode] * 60;
  state.remaining = state.total;

  if (preserveRunState && state.settings.autoStart) {
    startTimer();
  }

  render();
}

function toggleTimer() {
  if (state.running) {
    stopTimer();
  } else {
    startTimer();
  }
  render();
}

function startTimer() {
  state.running = true;
  state.lastTick = Date.now();
  state.intervalId = window.setInterval(tick, 250);
}

function stopTimer() {
  state.running = false;
  state.lastTick = null;
  if (state.intervalId) {
    window.clearInterval(state.intervalId);
    state.intervalId = null;
  }
}

function tick() {
  const now = Date.now();
  const elapsed = Math.floor((now - state.lastTick) / 1000);

  if (elapsed <= 0) {
    return;
  }

  state.lastTick = now;
  state.remaining = Math.max(0, state.remaining - elapsed);

  if (state.remaining === 0) {
    completeMode({ skipped: false });
    return;
  }

  render();
}

function completeMode({ skipped }) {
  const finishedMode = state.mode;
  stopTimer();

  if (finishedMode === "focus" && !skipped) {
    state.settings.completedFocusRounds += 1;
    state.settings.todayMinutes += state.settings.durations.focus;
    saveSettings();
  }

  const next = getNextMode(finishedMode);
  setMode(next, { preserveRunState: state.settings.autoStart });
}

function getNextMode(currentMode) {
  if (currentMode !== "focus") {
    return "focus";
  }

  const completedRounds = state.settings.completedFocusRounds;
  const shouldTakeLongBreak = completedRounds > 0 && completedRounds % state.settings.roundsBeforeLong === 0;
  return shouldTakeLongBreak ? "long" : "short";
}

function resetCurrentTimer() {
  setMode(state.mode, { preserveRunState: false });
}

function resetStats() {
  state.settings.completedFocusRounds = 0;
  state.settings.todayMinutes = 0;
  saveSettings();
  render();
}

function toggleTheme() {
  state.settings.theme = state.settings.theme === "dark" ? "light" : "dark";
  saveSettings();
  applyTheme();
}

function applyTheme() {
  document.documentElement.dataset.theme = state.settings.theme;
}

function render() {
  const minutes = Math.floor(state.remaining / 60);
  const seconds = state.remaining % 60;
  const progress = state.total === 0 ? 0 : 1 - state.remaining / state.total;
  const circumference = 2 * Math.PI * 96;

  els.timeDisplay.textContent = `${minutes}:${String(seconds).padStart(2, "0")}`;
  els.modeLabel.textContent = MODE_LABELS[state.mode];
  els.startPause.textContent = state.running ? "Pause" : "Start";
  els.sessionCount.textContent = `${state.settings.completedFocusRounds} focus rounds completed`;
  els.todayMinutes.textContent = state.settings.todayMinutes;
  els.nextMode.textContent = MODE_LABELS[getNextMode("focus")].replace(" break", "");
  els.progressValue.style.strokeDashoffset = String(circumference * progress);

  els.tabs.forEach((tab) => {
    const isActive = tab.dataset.mode === state.mode;
    tab.classList.toggle("is-active", isActive);
    tab.setAttribute("aria-selected", String(isActive));
  });

  document.title = `${els.timeDisplay.textContent} - ${MODE_LABELS[state.mode]}`;
}

function clamp(value, min, max) {
  if (Number.isNaN(value)) {
    return min;
  }
  return Math.min(max, Math.max(min, Math.round(value)));
}

// ========== DOM 元素 ==========
const timerText = document.getElementById('timerText');
const timerStatus = document.getElementById('timerStatus');
const btnStart = document.getElementById('btnStart');
const btnPause = document.getElementById('btnPause');
const btnReset = document.getElementById('btnReset');
const todayCount = document.getElementById('todayCount');
const weeklyChart = document.getElementById('weeklyChart');
const progressFill = document.querySelector('.progress-ring-fill');

// 设置输入
const focusTimeInput = document.getElementById('focusTime');
const breakTimeInput = document.getElementById('breakTime');
const longBreakTimeInput = document.getElementById('longBreakTime');
const longBreakIntervalInput = document.getElementById('longBreakInterval');
const btnSave = document.getElementById('btnSave');

// ========== 常量 ==========
const CIRCUMFERENCE = 2 * Math.PI * 118; // ≈ 741.4

// ========== 设置 ==========
const DEFAULT_SETTINGS = {
  focusTime: 25,         // 专注时长 (分钟)
  breakTime: 5,          // 短休息时长 (分钟)
  longBreakTime: 15,     // 长休息时长 (分钟)
  longBreakInterval: 4,  // 每 N 个番茄后长休息
};

let settings = loadSettings();

function loadSettings() {
  try {
    const saved = localStorage.getItem('pomodoro-settings');
    if (saved) {
      return { ...DEFAULT_SETTINGS, ...JSON.parse(saved) };
    }
  } catch (e) { /* ignore */ }
  return { ...DEFAULT_SETTINGS };
}

function saveSettings() {
  localStorage.setItem('pomodoro-settings', JSON.stringify(settings));
}

// 初始化设置输入框
function initSettingsUI() {
  focusTimeInput.value = settings.focusTime;
  breakTimeInput.value = settings.breakTime;
  longBreakTimeInput.value = settings.longBreakTime;
  longBreakIntervalInput.value = settings.longBreakInterval;
}

btnSave.addEventListener('click', () => {
  const focusTime = parseInt(focusTimeInput.value, 10);
  const breakTime = parseInt(breakTimeInput.value, 10);
  const longBreakTime = parseInt(longBreakTimeInput.value, 10);
  const longBreakInterval = parseInt(longBreakIntervalInput.value, 10);

  if (focusTime < 1 || focusTime > 120 || isNaN(focusTime)) {
    showToast('专注时长需在 1-120 分钟之间');
    return;
  }
  if (breakTime < 1 || breakTime > 30 || isNaN(breakTime)) {
    showToast('短休息时长需在 1-30 分钟之间');
    return;
  }
  if (longBreakTime < 1 || longBreakTime > 60 || isNaN(longBreakTime)) {
    showToast('长休息时长需在 1-60 分钟之间');
    return;
  }
  if (longBreakInterval < 1 || longBreakInterval > 10 || isNaN(longBreakInterval)) {
    showToast('长休息间隔需在 1-10 之间');
    return;
  }

  settings.focusTime = focusTime;
  settings.breakTime = breakTime;
  settings.longBreakTime = longBreakTime;
  settings.longBreakInterval = longBreakInterval;
  saveSettings();

  // 如果当前未在计时，重置计时器以应用新设置
  if (!isRunning && !isPaused) {
    resetTimer();
  }

  showToast('设置已保存 ✅');
});

// ========== 计时器状态 ==========
let timeLeft = settings.focusTime * 60; // 当前剩余秒数
let totalTime = settings.focusTime * 60; // 当前阶段总秒数
let isRunning = false;
let isPaused = false;
let isBreak = false;        // 是否在休息阶段
let timerInterval = null;
let completedPomodoros = 0; // 本次会话的连续番茄数（用于判断长休息）

// ========== 计时器核心 ==========
function formatTime(seconds) {
  const m = Math.floor(seconds / 60);
  const s = seconds % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

function updateDisplay() {
  timerText.textContent = formatTime(timeLeft);
  const progress = timeLeft / totalTime;
  const offset = CIRCUMFERENCE * (1 - progress);
  progressFill.style.strokeDashoffset = offset;

  // 更新托盘时间
  if (window.electronAPI) {
    const icon = isBreak ? '☕' : '🍅';
    window.electronAPI.updateTray(`${icon} ${formatTime(timeLeft)}`);
  }
}

function updateProgressColor() {
  if (isBreak) {
    progressFill.classList.add('break-mode');
  } else {
    progressFill.classList.remove('break-mode');
  }
}

function startTimer() {
  if (isRunning) return;
  isRunning = true;
  isPaused = false;
  btnStart.disabled = true;
  btnPause.disabled = false;

  if (isBreak) {
    timerStatus.textContent = '休息中...';
  } else {
    timerStatus.textContent = '专注中...';
  }

  timerInterval = setInterval(() => {
    timeLeft--;
    updateDisplay();

    if (timeLeft <= 0) {
      timerComplete();
    }
  }, 1000);
}

function pauseTimer() {
  if (!isRunning) return;
  isRunning = false;
  isPaused = true;
  btnStart.disabled = false;
  btnPause.disabled = true;
  btnStart.textContent = '▶ 继续';

  clearInterval(timerInterval);
  timerInterval = null;

  if (isBreak) {
    timerStatus.textContent = '休息已暂停';
  } else {
    timerStatus.textContent = '已暂停';
  }
}

function resetTimer() {
  isRunning = false;
  isPaused = false;
  clearInterval(timerInterval);
  timerInterval = null;

  isBreak = false;
  timeLeft = settings.focusTime * 60;
  totalTime = settings.focusTime * 60;
  completedPomodoros = 0;

  btnStart.disabled = false;
  btnPause.disabled = true;
  btnStart.textContent = '▶ 开始';
  timerStatus.textContent = '准备开始';

  updateProgressColor();
  updateDisplay();

  // 重置进度环
  progressFill.style.strokeDashoffset = 0;

  // 更新托盘
  if (window.electronAPI) {
    window.electronAPI.updateTray('🍅');
  }
}

async function timerComplete() {
  clearInterval(timerInterval);
  timerInterval = null;
  isRunning = false;
  isPaused = false;
  btnStart.disabled = false;
  btnPause.disabled = true;

  if (!isBreak) {
    // 专注完成 → 记录番茄
    recordPomodoro();
    completedPomodoros++;
    renderTodayCount();
    renderWeeklyChart();
    renderPomodoroCount();

    // 通知
    if (window.electronAPI) {
      await window.electronAPI.sendNotification('🍅 专注完成！', '一个番茄已完成，休息一下吧～');
    }

    // 切换到休息
    isBreak = true;
    if (completedPomodoros % settings.longBreakInterval === 0) {
      timeLeft = settings.longBreakTime * 60;
      totalTime = settings.longBreakTime * 60;
      timerStatus.textContent = '长休息时间！';
    } else {
      timeLeft = settings.breakTime * 60;
      totalTime = settings.breakTime * 60;
      timerStatus.textContent = '休息时间';
    }
  } else {
    // 休息完成 → 切换到专注
    if (window.electronAPI) {
      await window.electronAPI.sendNotification('☕ 休息结束！', '开始下一个番茄吧～');
    }

    isBreak = false;
    timeLeft = settings.focusTime * 60;
    totalTime = settings.focusTime * 60;
    timerStatus.textContent = '准备开始';
    btnStart.textContent = '▶ 开始';
  }

  updateProgressColor();
  updateDisplay();

  // 自动开始下一阶段
  startTimer();
}

// ========== 按钮事件 ==========
btnStart.addEventListener('click', () => {
  if (isPaused) {
    // 继续
    btnStart.textContent = '▶ 开始';
    startTimer();
  } else {
    startTimer();
  }
});

btnPause.addEventListener('click', pauseTimer);
btnReset.addEventListener('click', resetTimer);

// ========== 统计数据 ==========
function getPomodoroHistory() {
  try {
    const raw = localStorage.getItem('pomodoro-history');
    return raw ? JSON.parse(raw) : [];
  } catch (e) {
    return [];
  }
}

function recordPomodoro() {
  const history = getPomodoroHistory();
  history.push({
    timestamp: new Date().toISOString(),
    focusMinutes: settings.focusTime,
  });
  // 只保留最近 90 天数据
  const cutoff = Date.now() - 90 * 24 * 60 * 60 * 1000;
  const filtered = history.filter((h) => new Date(h.timestamp).getTime() > cutoff);
  localStorage.setItem('pomodoro-history', JSON.stringify(filtered));
}

function getTodayPomodoros() {
  const history = getPomodoroHistory();
  const today = new Date().toDateString();
  return history.filter((h) => new Date(h.timestamp).toDateString() === today).length;
}

function getWeekStats() {
  const history = getPomodoroHistory();
  const now = new Date();
  const days = [];

  for (let i = 6; i >= 0; i--) {
    const d = new Date(now);
    d.setDate(d.getDate() - i);
    const dateStr = d.toDateString();
    const count = history.filter((h) => new Date(h.timestamp).toDateString() === dateStr).length;
    days.push({
      label: ['日', '一', '二', '三', '四', '五', '六'][d.getDay()],
      count,
      isToday: i === 0,
      date: d,
    });
  }
  return days;
}

function renderTodayCount() {
  todayCount.textContent = getTodayPomodoros();
}

function renderPomodoroCount() {
  // 更新连续番茄计数显示（在计时器状态中体现）
}

function renderWeeklyChart() {
  const stats = getWeekStats();
  const maxCount = Math.max(...stats.map((d) => d.count), 1);

  weeklyChart.innerHTML = stats
    .map((day) => {
      const heightPercent = Math.max((day.count / maxCount) * 100, 4);
      const barClass = day.isToday ? 'chart-bar today' : 'chart-bar';
      return `
        <div class="chart-bar-wrapper">
          <div class="chart-value">${day.count}</div>
          <div class="${barClass}" style="height: ${heightPercent}%"></div>
          <div class="chart-label">${day.label}</div>
        </div>
      `;
    })
    .join('');
}

// ========== Toast ==========
function showToast(message) {
  // 移除旧 toast
  const existing = document.querySelector('.toast');
  if (existing) existing.remove();

  const toast = document.createElement('div');
  toast.className = 'toast';
  toast.textContent = message;
  document.body.appendChild(toast);

  requestAnimationFrame(() => {
    toast.classList.add('show');
  });

  setTimeout(() => {
    toast.classList.remove('show');
    setTimeout(() => toast.remove(), 300);
  }, 2000);
}

// ========== 初始化 ==========
function init() {
  initSettingsUI();
  updateDisplay();
  renderTodayCount();
  renderWeeklyChart();
  updateProgressColor();

  // 初始托盘
  if (window.electronAPI) {
    window.electronAPI.updateTray('🍅');
  }
}

init();

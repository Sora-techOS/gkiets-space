'use strict';

/* =====================================================
   STATE & STORAGE MODULE (js/storage.js)
   ===================================================== */
const State = {
  now: new Date(),
  viewDate: new Date(),
  view: 'week',
  events: [],
  tasks: [],
  subjects: [],
  editingEventId: null,
  selectedColor: 'ev-purple',
  selectedCategory: 'school',
  selectedRecur: 'none',
  selectedDiff: 0,
  miniCalDate: new Date(),
};

function uid() {
  return Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
}

function fmtDate(d) {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

function escHtml(s) {
  const d = document.createElement('div');
  d.textContent = s == null ? '' : String(s);
  return d.innerHTML;
}

function saveToStorage() {
  try {
    localStorage.setItem('ls_events', JSON.stringify(State.events));
    localStorage.setItem('ls_tasks', JSON.stringify(State.tasks));
    localStorage.setItem('ls_subjects', JSON.stringify(State.subjects));
  } catch (e) {}
}

function loadFromStorage() {
  try {
    State.events = JSON.parse(localStorage.getItem('ls_events') || '[]');
    State.tasks = JSON.parse(localStorage.getItem('ls_tasks') || '[]');
    State.subjects = JSON.parse(localStorage.getItem('ls_subjects') || '[]');
  } catch (e) {
    State.events = [];
    State.tasks = [];
    State.subjects = [];
  }
}

function getEventsForDate(dateStr) {
  return State.events.filter((e) => {
    if (e.until && dateStr > e.until) return false;
    if (e.date === dateStr) return true;
    if (!e.recur || e.recur === 'none') return false;

    const eD = new Date(e.date + 'T00:00:00');
    const tD = new Date(dateStr + 'T00:00:00');
    if (tD < eD) return false;

    const interval = Math.max(1, Number(e.interval) || 1);

    if (e.recur === 'daily') {
      const daysDiff = Math.round((tD - eD) / 86400000);
      return daysDiff % interval === 0;
    }
    if (e.recur === 'weekly') {
      if (eD.getDay() !== tD.getDay()) return false;
      const weeksDiff = Math.round((tD - eD) / (7 * 86400000));
      return weeksDiff % interval === 0;
    }
    if (e.recur === 'monthly') {
      if (eD.getDate() !== tD.getDate()) return false;
      const monthsDiff = (tD.getFullYear() - eD.getFullYear()) * 12 + (tD.getMonth() - eD.getMonth());
      return monthsDiff % interval === 0;
    }
    if (e.recur === 'yearly') {
      return eD.getDate() === tD.getDate() && eD.getMonth() === tD.getMonth();
    }
    return false;
  });
}

const StorageBackup = {
  exportJson() {
    const payload = {
      app: "gkiet's space",
      version: '1.5.0',
      exportedAt: new Date().toISOString(),
      events: State.events,
      tasks: State.tasks,
      subjects: State.subjects,
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `gkiets-space-backup-${fmtDate(new Date())}.json`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
    showToast('📤', 'Đã xuất dữ liệu', 'File sao lưu .json đã được tải xuống.', 'success');
  },

  importJson(file) {
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (e) => {
      try {
        const data = JSON.parse(e.target.result || '{}');
        if (!Array.isArray(data.events) && !Array.isArray(data.tasks) && !Array.isArray(data.subjects)) {
          showToast('⚠️', 'File không hợp lệ', 'Không đúng định dạng sao lưu .json.', 'warn');
          return;
        }
        if (Array.isArray(data.events)) State.events = data.events;
        if (Array.isArray(data.tasks)) State.tasks = data.tasks;
        if (Array.isArray(data.subjects)) State.subjects = data.subjects;
        saveToStorage();
        renderCalendar();
        renderMiniCal();
        renderTasks();
        SubjectsModule.render();
        updateWorkload();
        updateUpcoming();
        showToast('📥', 'Đã khôi phục dữ liệu', 'Lịch, Tasks và Tủ Môn Học đã được nhập.', 'success');
      } catch (err) {
        showToast('⚠️', 'Lỗi đọc file', 'File .json bị lỗi cú pháp.', 'warn');
      }
    };
    reader.readAsText(file, 'UTF-8');
  },
};

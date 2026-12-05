'use strict';

/* =====================================================
   MINI-MODE MODULE (js/minimode.js)
   ===================================================== */
const MiniMode = {
  active: false,
  subjectName: "gkiet's space",
  note: 'Đang tập trung',

  enter(info = {}) {
    this.active = true;
    this.subjectName = info.subjectName || "gkiet's space";
    this.note = info.note || 'Đang tập trung';
    document.body.classList.add('mini-mode');
    this.render();
    if (window.electronAPI && typeof window.electronAPI.setMiniMode === 'function') {
      window.electronAPI.setMiniMode(true);
    }
  },

  exit() {
    if (!this.active) return;
    this.active = false;
    document.body.classList.remove('mini-mode');
    if (window.electronAPI && typeof window.electronAPI.setMiniMode === 'function') {
      window.electronAPI.setMiniMode(false);
    }
  },

  completeCurrentTask() {
    const pending = State.tasks.find((t) => !t.done);
    if (!pending) {
      showToast('✅', 'Hoàn thành!', 'Không còn task nào đang chờ.', 'success');
      return;
    }
    pending.done = true;
    saveToStorage();
    renderTasks();
    this.render();
  },

  togglePlayPause() {
    if (typeof sendSpotifyMedia === 'function') {
      sendSpotifyMedia('playpause');
    }
  },

  render() {
    const nameEl = document.getElementById('mini-subj-name');
    const noteEl = document.getElementById('mini-subj-note');
    const taskBtn = document.getElementById('mini-task-btn');
    if (!nameEl || !noteEl || !taskBtn) return;

    nameEl.textContent = this.subjectName;
    nameEl.title = this.subjectName;
    noteEl.textContent = this.note;
    noteEl.title = this.note;

    const pending = State.tasks.find((t) => !t.done);
    if (pending) {
      taskBtn.textContent = `✓ ${pending.text}`;
      taskBtn.title = `Tick xong: ${pending.text}`;
      taskBtn.disabled = false;
    } else {
      taskBtn.textContent = '✓ Xong hết';
      taskBtn.title = 'Không còn việc cần làm';
      taskBtn.disabled = true;
    }
  },
};

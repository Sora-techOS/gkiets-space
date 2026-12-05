'use strict';

/* =====================================================
   SUBJECTS LOCKER MODULE (js/subjects.js)
   ===================================================== */
const SubjectsModule = {
  editingId: null,

  buildDefaultLinks(subjectName, subjectCode) {
    const query = encodeURIComponent(subjectCode || subjectName);
    return [
      { label: 'Courses UIT', url: `https://courses.uit.edu.vn/course/search.php?q=${query}` },
      { label: 'NotebookLM', url: 'https://notebooklm.google.com' },
    ];
  },

  upsertFromIcs(items) {
    let added = 0;
    items.forEach(({ name, code, location, until }) => {
      const cleanName = (name || '').trim();
      if (!cleanName) return;
      const existing = State.subjects.find(
        (s) =>
          (code && s.code && s.code.toLowerCase() === code.toLowerCase()) ||
          s.name.toLowerCase() === cleanName.toLowerCase()
      );
      if (existing) {
        if (until && (!existing.until || until > existing.until)) existing.until = until;
        if (location && !existing.location) existing.location = location;
        if (!existing.links || !existing.links.length) {
          existing.links = this.buildDefaultLinks(existing.name, existing.code);
        }
      } else {
        State.subjects.push({
          id: uid(),
          name: cleanName,
          code: code || '',
          location: location || '',
          until: until || '',
          note: '',
          links: this.buildDefaultLinks(cleanName, code),
        });
        added++;
      }
    });
    saveToStorage();
    this.render();
    return added;
  },

  openLink(url) {
    if (!url) return;
    if (window.electronAPI && typeof window.electronAPI.openExternal === 'function') {
      window.electronAPI.openExternal(url);
    } else {
      window.open(url, '_blank', 'noopener,noreferrer');
    }
  },

  startStudy(id) {
    const subj = State.subjects.find((s) => s.id === id);
    if (!subj) return;
    const links = (subj.links || []).filter((l) => l && l.url);
    if (links.length) {
      links.forEach((l) => this.openLink(l.url));
    } else {
      this.openLink('https://notebooklm.google.com');
    }
    if (typeof MiniMode !== 'undefined') {
      MiniMode.enter({
        subjectName: subj.name,
        note: subj.note || (subj.location ? `Phòng ${subj.location}` : 'Đang tập trung học'),
      });
    }
  },

  startStudyByEvent(ev) {
    if (!ev) return;
    const titleLower = (ev.title || '').toLowerCase();
    const subj = State.subjects.find(
      (s) =>
        (ev.subjectCode && s.code && s.code.toLowerCase() === ev.subjectCode.toLowerCase()) ||
        (ev.subjectName && s.name.toLowerCase() === ev.subjectName.toLowerCase()) ||
        titleLower.includes(s.name.toLowerCase())
    );
    if (subj) {
      this.startStudy(subj.id);
      return;
    }
    this.openLink('https://notebooklm.google.com');
    if (typeof MiniMode !== 'undefined') {
      MiniMode.enter({
        subjectName: ev.title,
        note: ev.location ? `Phòng ${ev.location}` : (ev.note || 'Đang tập trung học'),
      });
    }
  },

  openEditModal(id) {
    const subj = State.subjects.find((s) => s.id === id);
    if (!subj) return;
    this.editingId = id;
    document.getElementById('subj-edit-name').value = subj.name || '';
    document.getElementById('subj-edit-loc').value = subj.location || '';
    document.getElementById('subj-edit-note').value = subj.note || '';

    const linksWrap = document.getElementById('subj-edit-links');
    linksWrap.innerHTML = '';
    const links = subj.links && subj.links.length ? subj.links : [{ label: 'NotebookLM', url: 'https://notebooklm.google.com' }];
    links.forEach((l) => this.appendLinkRow(l.label, l.url));

    document.getElementById('subject-modal-overlay').classList.add('open');
  },

  closeEditModal() {
    document.getElementById('subject-modal-overlay').classList.remove('open');
    this.editingId = null;
  },

  appendLinkRow(label = '', url = '') {
    const linksWrap = document.getElementById('subj-edit-links');
    if (!linksWrap) return;
    const row = document.createElement('div');
    row.className = 'subj-link-edit-row';
    row.innerHTML = `
      <input class="form-input subj-lnk-label" placeholder="Tên (VD: NotebookLM)" value="${escHtml(label)}" style="flex:0.9">
      <input class="form-input subj-lnk-url" placeholder="https://..." value="${escHtml(url)}" style="flex:1.6">
      <button type="button" class="cal-nav-btn" onclick="this.parentElement.remove()" title="Xóa link">✕</button>
    `;
    linksWrap.appendChild(row);
  },

  saveEditModal() {
    const subj = State.subjects.find((s) => s.id === this.editingId);
    if (!subj) return;
    const name = document.getElementById('subj-edit-name').value.trim();
    if (!name) return;
    subj.name = name;
    subj.location = document.getElementById('subj-edit-loc').value.trim();
    subj.note = document.getElementById('subj-edit-note').value.trim();

    const rows = document.querySelectorAll('#subj-edit-links .subj-link-edit-row');
    const newLinks = [];
    rows.forEach((r) => {
      const lbl = r.querySelector('.subj-lnk-label').value.trim();
      const url = r.querySelector('.subj-lnk-url').value.trim();
      if (url && /^https?:\/\//i.test(url)) {
        newLinks.push({ label: lbl || 'Tài liệu', url });
      }
    });
    subj.links = newLinks;

    saveToStorage();
    this.render();
    this.closeEditModal();
    showToast('📚', 'Đã cập nhật môn', `"${subj.name}" đã được lưu.`, 'success');
  },

  addManualSubject() {
    const inp = document.getElementById('subject-quick-input');
    if (!inp) return;
    const name = inp.value.trim();
    if (!name) return;
    const exists = State.subjects.some((s) => s.name.toLowerCase() === name.toLowerCase());
    if (!exists) {
      State.subjects.push({
        id: uid(),
        name,
        code: '',
        location: '',
        until: '',
        note: '',
        links: this.buildDefaultLinks(name, ''),
      });
      saveToStorage();
      this.render();
      showToast('📚', 'Đã thêm môn học', `"${name}" đã vào Tủ Môn Học.`, 'success');
    }
    inp.value = '';
  },

  removeSubject(id) {
    State.subjects = State.subjects.filter((s) => s.id !== id);
    saveToStorage();
    this.render();
  },

  render() {
    const list = document.getElementById('subject-locker-list');
    if (!list) return;
    list.innerHTML = '';

    const badge = document.getElementById('subject-badge');
    if (badge) badge.textContent = State.subjects.length;

    if (!State.subjects.length) {
      list.innerHTML =
        '<div style="font-size:0.72rem;color:var(--text-muted);text-align:center;padding:10px 0">Chưa có môn học. Nhập file .ics để tự trích xuất!</div>';
      return;
    }

    const todayStr = fmtDate(State.now);

    State.subjects.forEach((subj) => {
      const card = document.createElement('div');
      card.className = 'subject-card';

      let untilBadge = '';
      if (subj.until) {
        const daysLeft = Math.ceil(
          (new Date(subj.until + 'T00:00:00') - new Date(todayStr + 'T00:00:00')) / 86400000
        );
        if (daysLeft >= 0 && daysLeft <= 7) {
          untilBadge = `<span class="subj-warn-pill">⚠️ Tuần cuối (${subj.until})</span>`;
        } else if (daysLeft > 7) {
          untilBadge = `<span class="subj-meta-pill">Đến ${subj.until}</span>`;
        }
      }

      const linksHtml = (subj.links || [])
        .map(
          (lnk) =>
            `<button class="subj-link-btn" data-url="${escHtml(lnk.url)}" title="Mở ${escHtml(lnk.label)}">${escHtml(lnk.label)}</button>`
        )
        .join('');

      card.innerHTML = `
        <div class="subj-head">
          <div class="subj-name" title="${escHtml(subj.name)}">${escHtml(subj.name)}</div>
          <div style="display:flex;gap:4px;flex-shrink:0">
            <button class="subj-edit-btn" title="Sửa ghi chú & link">✏️</button>
            <button class="subj-del-btn" title="Xóa môn">✕</button>
          </div>
        </div>
        ${subj.location || untilBadge ? `<div class="subj-sub">${subj.location ? `📍 ${escHtml(subj.location)} ` : ''}${untilBadge}</div>` : ''}
        ${subj.note ? `<div class="subj-note-preview">📝 ${escHtml(subj.note)}</div>` : ''}
        <div class="subj-links">
          <button class="subj-start-btn" title="Mở toàn bộ link & vào Mini-Mode">▶ Bắt đầu học</button>
          ${linksHtml}
        </div>
      `;

      card.querySelector('.subj-start-btn').addEventListener('click', () => this.startStudy(subj.id));
      card.querySelector('.subj-edit-btn').addEventListener('click', () => this.openEditModal(subj.id));
      card.querySelector('.subj-del-btn').addEventListener('click', () => this.removeSubject(subj.id));
      card.querySelectorAll('.subj-link-btn').forEach((btn) => {
        btn.addEventListener('click', () => this.openLink(btn.dataset.url));
      });
      list.appendChild(card);
    });
  },
};

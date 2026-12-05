'use strict';

/* =====================================================
   UIT .ICS PARSER & STUDY SLOT SUGGESTER (js/ics-parser.js)
   ===================================================== */
const IcsParser = {
  unfold(raw) {
    return raw.replace(/\r\n[ \t]/g, '').replace(/\n[ \t]/g, '');
  },

  unescapeText(txt) {
    return (txt || '')
      .replace(/\\n/gi, '\n')
      .replace(/\\,/g, ',')
      .replace(/\\;/g, ';')
      .replace(/\\\\/g, '\\')
      .trim();
  },

  parseIcsDate(val) {
    if (!val) return null;
    const clean = val.trim();
    // Format: YYYYMMDDTHHMMSSZ or YYYYMMDDTHHMMSS or YYYYMMDD
    const m = clean.match(/^(\d{4})(\d{2})(\d{2})(?:T(\d{2})(\d{2})(\d{2})(Z)?)?$/);
    if (!m) return null;
    const [, y, mo, d, hh, mm, ss, isUtc] = m;
    if (hh === undefined) {
      return { date: `${y}-${mo}-${d}`, time: '07:30', allDay: true };
    }
    if (isUtc) {
      const dt = new Date(Date.UTC(+y, +mo - 1, +d, +hh, +mm, +(ss || 0)));
      return {
        date: fmtDate(dt),
        time: `${String(dt.getHours()).padStart(2, '0')}:${String(dt.getMinutes()).padStart(2, '0')}`,
        allDay: false,
      };
    }
    return {
      date: `${y}-${mo}-${d}`,
      time: `${hh}:${mm}`,
      allDay: false,
    };
  },

  parseRRule(rruleStr) {
    const res = { recur: 'none', interval: 1, until: '' };
    if (!rruleStr) return res;
    const parts = rruleStr.split(';');
    parts.forEach((p) => {
      const [k, v] = p.split('=');
      if (!k || !v) return;
      const key = k.trim().toUpperCase();
      const val = v.trim().toUpperCase();
      if (key === 'FREQ') {
        if (val === 'DAILY') res.recur = 'daily';
        else if (val === 'WEEKLY') res.recur = 'weekly';
        else if (val === 'MONTHLY') res.recur = 'monthly';
        else if (val === 'YEARLY') res.recur = 'yearly';
      } else if (key === 'INTERVAL') {
        res.interval = Math.max(1, parseInt(val, 10) || 1);
      } else if (key === 'UNTIL') {
        const parsed = this.parseIcsDate(val);
        if (parsed) res.until = parsed.date;
      }
    });
    return res;
  },

  classifyEvent(summary, description) {
    const text = `${summary} ${description}`.toLowerCase();
    if (/(\bthi\b|kiểm tra|kiem tra|midterm|final|quiz|vấn đáp)/.test(text)) {
      return { category: 'exam', color: 'ev-red', diff: 5 };
    }
    if (/(deadline|nộp|nop bai|bài tập|bai tap|đồ án|do an|assignment|lab)/.test(text)) {
      return { category: 'deadline', color: 'ev-amber', diff: 4 };
    }
    // Alternate school colors nicely (purple / blue) based on summary hash
    let hash = 0;
    for (let i = 0; i < summary.length; i++) hash = (hash * 31 + summary.charCodeAt(i)) | 0;
    const schoolColor = Math.abs(hash) % 2 === 0 ? 'ev-purple' : 'ev-blue';
    return { category: 'school', color: schoolColor, diff: 2 };
  },

  extractSubjectInfo(summary) {
    const raw = (summary || '').trim();
    // Common UIT patterns: "IT001.O11 - Nhập môn lập trình" or "Nhập môn lập trình (IT001)"
    const codeMatch = raw.match(/\b([A-Z]{2,5}\d{2,4}(?:\.[A-Z0-9]+)?)\b/);
    const code = codeMatch ? codeMatch[1] : '';
    let name = raw
      .replace(/^\[.*?\]\s*/, '')
      .replace(/\s*-\s*(?:Lý thuyết|Thực hành|LT|TH)$/i, '')
      .trim();
    if (code && name.startsWith(code)) {
      const stripped = name.slice(code.length).replace(/^[\s\-:]+/, '').trim();
      if (stripped) name = stripped;
    }
    return { name: name || raw, code };
  },

  parseIcs(icsText) {
    const unfolded = this.unfold(icsText);
    const lines = unfolded.split(/\r?\n/);
    const parsedEvents = [];
    let cur = null;

    for (const line of lines) {
      if (line === 'BEGIN:VEVENT') {
        cur = {};
        continue;
      }
      if (line === 'END:VEVENT') {
        if (cur && cur.summary && cur.dtstart) {
          parsedEvents.push(cur);
        }
        cur = null;
        continue;
      }
      if (!cur) continue;

      const colonIdx = line.indexOf(':');
      if (colonIdx === -1) continue;
      const rawKey = line.slice(0, colonIdx);
      const val = line.slice(colonIdx + 1);
      const propName = rawKey.split(';')[0].toUpperCase();

      if (propName === 'SUMMARY') cur.summary = this.unescapeText(val);
      else if (propName === 'LOCATION') cur.location = this.unescapeText(val);
      else if (propName === 'DESCRIPTION') cur.description = this.unescapeText(val);
      else if (propName === 'DTSTART') cur.dtstart = this.parseIcsDate(val);
      else if (propName === 'DTEND') cur.dtend = this.parseIcsDate(val);
      else if (propName === 'RRULE') cur.rrule = this.parseRRule(val);
    }

    return parsedEvents;
  },

  importIcsText(icsText) {
    const rawEvents = this.parseIcs(icsText);
    if (!rawEvents.length) {
      showToast('⚠️', 'File .ics trống', 'Không tìm thấy sự kiện VEVENT hợp lệ.', 'warn');
      return;
    }

    // Remove previous ICS-imported events so re-importing stays clean
    State.events = State.events.filter((e) => e.source !== 'ics');

    const extractedSubjects = [];
    let importedCount = 0;

    rawEvents.forEach((ev) => {
      const start = ev.dtstart;
      let end = ev.dtend;
      if (!end || end.time <= start.time) {
        const [sh, sm] = start.time.split(':').map(Number);
        const eh = Math.min(23, sh + 2);
        end = { date: start.date, time: `${String(eh).padStart(2, '0')}:${String(sm).padStart(2, '0')}` };
      }
      const rrule = ev.rrule || { recur: 'none', interval: 1, until: '' };
      const cls = this.classifyEvent(ev.summary, ev.description || '');
      const subj = this.extractSubjectInfo(ev.summary);

      const noteParts = [];
      if (ev.location) noteParts.push(`Phòng: ${ev.location}`);
      if (ev.description) noteParts.push(ev.description);
      if (rrule.until) noteParts.push(`Kết thúc môn: ${rrule.until}`);

      State.events.push({
        id: uid(),
        title: ev.summary,
        date: start.date,
        start: start.time,
        end: end.time,
        color: cls.color,
        category: cls.category,
        recur: rrule.recur,
        interval: rrule.interval,
        until: rrule.until,
        location: ev.location || '',
        note: noteParts.join('\n'),
        subjectName: subj.name,
        subjectCode: subj.code,
        diff: cls.diff,
        source: 'ics',
      });

      if (cls.category === 'school') {
        extractedSubjects.push({
          name: subj.name,
          code: subj.code,
          location: ev.location || '',
          until: rrule.until || '',
        });
      }
      importedCount++;
    });

    const addedSubjects = SubjectsModule.upsertFromIcs(extractedSubjects);

    // Jump calendar view to the first imported event if current week has no events
    if (State.events.length > 0) {
      const firstIcs = State.events.find((e) => e.source === 'ics');
      if (firstIcs && firstIcs.date) {
        const todayStr = fmtDate(State.now);
        const weekStart = getWeekMon(State.viewDate);
        const hasThisWeek = Array.from({ length: 7 }, (_, i) => {
          const d = new Date(weekStart);
          d.setDate(weekStart.getDate() + i);
          return getEventsForDate(fmtDate(d)).length > 0;
        }).some(Boolean);
        if (!hasThisWeek && firstIcs.date > todayStr) {
          State.viewDate = new Date(firstIcs.date + 'T00:00:00');
        }
      }
    }

    saveToStorage();
    renderCalendar();
    renderMiniCal();
    renderTasks();
    updateWorkload();
    updateUpcoming();

    showToast(
      '📅',
      'Nhập lịch .ics thành công!',
      `Đã thêm ${importedCount} lịch học & ${addedSubjects} môn vào Tủ Môn Học.`,
      'success'
    );
  },

  handleFileSelect(file) {
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (e) => {
      this.importIcsText(e.target.result || '');
    };
    reader.readAsText(file, 'UTF-8');
  },

  suggestStudySlots() {
    const ws = getWeekMon(State.viewDate);
    const suggestions = [];
    const MIN_START = 8 * 60;  // 08:00
    const MAX_END = 21 * 60;   // 21:00
    const SLOT_LEN = 90;       // 1h30m self-study slot

    const subjNames = State.subjects.map((s) => s.name);
    let subjIdx = 0;

    for (let i = 0; i < 7; i++) {
      const d = new Date(ws);
      d.setDate(ws.getDate() + i);
      const dateStr = fmtDate(d);
      if (dateStr < fmtDate(State.now)) continue;

      const dayEvs = getEventsForDate(dateStr)
        .map((e) => {
          const [sh, sm] = e.start.split(':').map(Number);
          const [eh, em] = e.end.split(':').map(Number);
          return { s: sh * 60 + sm, e: eh * 60 + em };
        })
        .sort((a, b) => a.s - b.s);

      // Merge overlapping intervals
      const busy = [];
      dayEvs.forEach((iv) => {
        if (!busy.length || iv.s > busy[busy.length - 1].e) {
          busy.push({ ...iv });
        } else {
          busy[busy.length - 1].e = Math.max(busy[busy.length - 1].e, iv.e);
        }
      });

      // Find gaps >= SLOT_LEN
      let cursor = MIN_START;
      const daySlots = [];
      for (const b of busy) {
        if (b.s - cursor >= SLOT_LEN) {
          daySlots.push({ s: cursor, e: cursor + SLOT_LEN });
        }
        cursor = Math.max(cursor, b.e + 15); // 15m buffer after class
      }
      if (MAX_END - cursor >= SLOT_LEN) {
        daySlots.push({ s: cursor, e: cursor + SLOT_LEN });
      }

      if (daySlots.length > 0) {
        // Pick the best slot (prefer afternoon/evening 14:00-20:00 if available)
        const preferred = daySlots.find((sl) => sl.s >= 14 * 60 && sl.s <= 19 * 60) || daySlots[0];
        const subj = subjNames.length ? subjNames[subjIdx % subjNames.length] : 'Môn học';
        subjIdx++;
        suggestions.push({
          date: dateStr,
          dayLabel: `${DOW_VI[d.getDay()]} (${d.getDate()}/${d.getMonth() + 1})`,
          start: `${String(Math.floor(preferred.s / 60)).padStart(2, '0')}:${String(preferred.s % 60).padStart(2, '0')}`,
          end: `${String(Math.floor(preferred.e / 60)).padStart(2, '0')}:${String(preferred.e % 60).padStart(2, '0')}`,
          title: `📚 Tự học: ${subj}`,
          subjectName: subj,
        });
      }
      if (suggestions.length >= 5) break;
    }

    this.openSuggestModal(suggestions);
  },

  openSuggestModal(suggestions) {
    const overlay = document.getElementById('suggest-modal-overlay');
    const body = document.getElementById('suggest-list');
    if (!overlay || !body) return;

    if (!suggestions.length) {
      body.innerHTML =
        '<div style="font-size:0.8rem;color:var(--text-muted);text-align:center;padding:18px">Không tìm thấy khung giờ trống phù hợp trong tuần này.</div>';
    } else {
      body.innerHTML = '';
      suggestions.forEach((sg, idx) => {
        const row = document.createElement('div');
        row.className = 'suggest-item';
        row.innerHTML = `
          <div class="suggest-info">
            <div class="suggest-title">${escHtml(sg.title)}</div>
            <div class="suggest-time">${sg.dayLabel} • ${sg.start} – ${sg.end}</div>
          </div>
          <button class="btn-save" style="padding:5px 11px;font-size:0.72rem" data-idx="${idx}">+ Thêm</button>
        `;
        row.querySelector('button').addEventListener('click', (e) => {
          this.addSuggestedSlot(sg);
          e.target.textContent = '✓ Đã thêm';
          e.target.disabled = true;
          e.target.style.opacity = '0.6';
        });
        body.appendChild(row);
      });
    }
    this._lastSuggestions = suggestions;
    overlay.classList.add('open');
  },

  addSuggestedSlot(sg) {
    State.events.push({
      id: uid(),
      title: sg.title,
      date: sg.date,
      start: sg.start,
      end: sg.end,
      color: 'ev-green',
      category: 'self',
      recur: 'none',
      interval: 1,
      until: '',
      location: '',
      note: 'Khung giờ tự học gợi ý',
      subjectName: sg.subjectName,
      diff: 2,
      source: 'manual',
    });
    saveToStorage();
    renderCalendar();
    renderMiniCal();
    updateWorkload();
    updateUpcoming();
    showToast('📚', 'Đã thêm giờ tự học', `${sg.title} (${sg.start}–${sg.end})`, 'success');
  },

  addAllSuggestedSlots() {
    if (!this._lastSuggestions || !this._lastSuggestions.length) return;
    this._lastSuggestions.forEach((sg) => this.addSuggestedSlot(sg));
    document.getElementById('suggest-modal-overlay').classList.remove('open');
  },
};

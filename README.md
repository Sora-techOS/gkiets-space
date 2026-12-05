# gkiet's space (v1.5.0)

My very first desktop app — a simple, personal study planner and Pomodoro timer built to keep me focused while listening to Spotify.

**A dark glassmorphism study planner & UIT schedule manager with Windows Spotify SMTC integration, Subject Locker, Mini-Mode, and smart reminders.**

[![Electron](https://img.shields.io/badge/Electron-33-47848F?style=for-the-badge&logo=electron&logoColor=white)](https://www.electronjs.org/)
[![HTML5](https://img.shields.io/badge/HTML5-E34F26?style=for-the-badge&logo=html5&logoColor=white)](https://developer.mozilla.org/en-US/docs/Web/HTML)
[![CSS3](https://img.shields.io/badge/CSS3-1572B6?style=for-the-badge&logo=css3&logoColor=white)](https://developer.mozilla.org/en-US/docs/Web/CSS)
[![JavaScript](https://img.shields.io/badge/JavaScript-F7DF1E?style=for-the-badge&logo=javascript&logoColor=black)](https://developer.mozilla.org/en-US/docs/Web/JavaScript)

[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg?style=flat-square)](./LICENSE)
[![Version](https://img.shields.io/badge/Release-v1.5.0-c084fc?style=flat-square)](./package.json)

</div>

---

## ✨ What's New in v1.5.0

- **📅 UIT `.ics` Schedule Import (`js/ics-parser.js`)**: Parses `VEVENT` (`SUMMARY`, `LOCATION`, `DESCRIPTION`, `DTSTART`/`DTEND`) and `RRULE` (`INTERVAL=1`, `INTERVAL=2`, `UNTIL`). Automatically categorizes School, Self-Study, Deadline, and Exam events.
- **✨ Smart Study Slot Suggester**: Scans free gaps in your current week and lets you add 90-minute self-study blocks in one click.
- **📚 Subject Locker (`js/subjects.js`)**: Automatically extracts unique subjects from `.ics`, attaches `Courses UIT` & `NotebookLM` links, stores lecturer notes & custom links in `localStorage`, and provides **"▶ Bắt đầu học"** to launch all links in your browser and enter Mini-Mode.
- **🪟 Mini-Mode (`js/minimode.js`)**: Collapses the app into a `380x75px` `alwaysOnTop` floating bar with current subject, quick note, 1-click task completion, Spotify Play/Pause, and Expand.
- **🔔 Reliable Native Windows Notifications**: Uses `app.setAppUserModelId("com.gkiets.space")`, `backgroundThrottling: false`, and 10-second `Date.now()` checks (30-min advance reminder for classes; on-time reminder for self-study/deadlines).
- **💾 JSON Backup (`js/storage.js`)**: Export & import all events, tasks, and subjects as `.json`.
- **🎵 Windows Spotify SMTC Widget**: Displays live track title (with marquee), artist, album art, and media controls (`⏮`, `⏯`, `⏭`).

---

## 📁 Project Structure

```
lofi-scheduler/
├── index.html          # Main UI (dark glassmorphism + snowy mountain backdrop)
├── main.js             # Electron main process, Tray, SMTC, Notifications, Mini-Mode
├── preload.js          # Safe IPC bridge (window.electronAPI)
├── js/
│   ├── storage.js      # State, localStorage, RRULE recurrence, JSON backup
│   ├── ics-parser.js   # UIT .ics parser & study slot suggester
│   ├── subjects.js     # Subject Locker, notes, multi-link launcher
│   └── minimode.js     # 380x75px always-on-top Mini-Mode controller
├── package.json        # Electron & electron-builder NSIS config
├── bg.jpg              # Background image
├── icon.ico / icon.png # App & Tray icons
└── README.md
```

---

## 🚀 Development & Build

```powershell
# Install dependencies
npm install

# Run in development
npm start

# Build Windows NSIS installer (dist/gkiet's space Setup.exe)
npm run build
```

---

## 📝 License

MIT © 2026 Gia Kiet

const { app, BrowserWindow, Tray, Menu, nativeImage, ipcMain, Notification, shell, screen } = require('electron');
const path = require('path');
const fs = require('fs');
const { exec } = require('child_process');

let mainWindow = null;
let tray = null;
let isQuitting = false;
let isMiniMode = false;
let normalBounds = null;
let spotifyTimer = null;

const stateFile = path.join(app.getPath('userData'), 'window-state.json');

function loadWindowState() {
  const def = { width: 1360, height: 840 };
  try {
    if (fs.existsSync(stateFile)) {
      const parsed = JSON.parse(fs.readFileSync(stateFile, 'utf8'));
      const width = Math.max(800, parsed.width || 1360);
      const height = Math.max(560, parsed.height || 840);
      if (typeof parsed.x === 'number' && typeof parsed.y === 'number') {
        const displays = screen.getAllDisplays();
        const visible = displays.some((d) => {
          const wa = d.workArea;
          return parsed.x >= wa.x - 100 && parsed.x < wa.x + wa.width - 50 && parsed.y >= wa.y - 40 && parsed.y < wa.y + wa.height - 50;
        });
        if (visible) return { width, height, x: parsed.x, y: parsed.y };
      }
      return { width, height };
    }
  } catch (e) {}
  return def;
}

function saveWindowState() {
  if (!mainWindow || mainWindow.isDestroyed() || isMiniMode) return;
  try {
    const bounds = mainWindow.getBounds();
    fs.writeFileSync(stateFile, JSON.stringify(bounds));
  } catch (e) {}
}

function getAppIcon() {
  const icoPath = path.join(__dirname, 'icon.ico');
  if (fs.existsSync(icoPath)) {
    return nativeImage.createFromPath(icoPath);
  }
  const pngPath = path.join(__dirname, 'icon.png');
  if (fs.existsSync(pngPath)) {
    return nativeImage.createFromPath(pngPath);
  }
  return nativeImage.createEmpty();
}

function createWindow() {
  const state = loadWindowState();
  mainWindow = new BrowserWindow({
    title: "gkiet's space",
    width: state.width || 1360,
    height: state.height || 840,
    x: state.x,
    y: state.y,
    minWidth: 800,
    minHeight: 560,
    show: true,
    autoHideMenuBar: true,
    backgroundColor: '#0a0c12',
    icon: path.join(__dirname, 'icon.ico'),
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      backgroundThrottling: false,
    },
  });

  mainWindow.loadFile(path.join(__dirname, 'index.html'));
  mainWindow.once('ready-to-show', () => {
    if (mainWindow && !mainWindow.isDestroyed()) {
      mainWindow.show();
      mainWindow.focus();
    }
  });

  mainWindow.on('resize', saveWindowState);
  mainWindow.on('move', saveWindowState);

  mainWindow.on('close', (e) => {
    if (!isQuitting) {
      e.preventDefault();
      saveWindowState();
      mainWindow.hide();
    }
  });
}

function createTray() {
  const icon = getAppIcon().resize({ width: 16, height: 16 });
  tray = new Tray(icon);
  tray.setToolTip("gkiet's space");

  const contextMenu = Menu.buildFromTemplate([
    {
      label: 'Mở lại',
      click: () => {
        if (mainWindow) {
          mainWindow.show();
          mainWindow.focus();
        }
      },
    },
    { type: 'separator' },
    {
      label: 'Thoát hẳn',
      click: () => {
        isQuitting = true;
        saveWindowState();
        app.quit();
      },
    },
  ]);

  tray.setContextMenu(contextMenu);
  tray.on('double-click', () => {
    if (mainWindow) {
      mainWindow.show();
      mainWindow.focus();
    }
  });
}

const SMTC_PS_SCRIPT = `
$ProgressPreference = 'SilentlyContinue'
[Console]::OutputEncoding = [System.Text.Encoding]::UTF8
Add-Type -AssemblyName System.Runtime.WindowsRuntime
$null = [Windows.Media.Control.GlobalSystemMediaTransportControlsSessionManager, Windows.Media.Control, ContentType=WindowsRuntime]
$null = [Windows.Storage.Streams.IRandomAccessStreamWithContentType, Windows.Storage.Streams, ContentType=WindowsRuntime]

$asTaskGeneric = ([System.WindowsRuntimeSystemExtensions].GetMethods() | Where-Object {
  $_.Name -eq 'AsTask' -and $_.GetParameters().Count -eq 1 -and $_.GetParameters()[0].ParameterType.Name -eq 'IAsyncOperation\`1'
})[0]

function Await($WinRtTask, $ResultType) {
  $asTask = $asTaskGeneric.MakeGenericMethod($ResultType)
  $netTask = $asTask.Invoke($null, @($WinRtTask))
  $netTask.Wait(-1) | Out-Null
  $netTask.Result
}

try {
  $mgr = Await ([Windows.Media.Control.GlobalSystemMediaTransportControlsSessionManager]::RequestAsync()) ([Windows.Media.Control.GlobalSystemMediaTransportControlsSessionManager])
  $sp = $mgr.GetSessions() | Where-Object { $_.SourceAppUserModelId -match 'Spotify' } | Select-Object -First 1
  if (-not $sp) {
    Write-Output '{"found":false,"playing":false}'
    exit 0
  }
  $pb = $sp.GetPlaybackInfo()
  $status = $pb.PlaybackStatus.ToString()
  $props = Await ($sp.TryGetMediaPropertiesAsync()) ([Windows.Media.Control.GlobalSystemMediaTransportControlsSessionMediaProperties])
  $thumb = ""
  if ($props.Thumbnail -and ($status -eq 'Playing')) {
    try {
      $ras = Await ($props.Thumbnail.OpenReadAsync()) ([Windows.Storage.Streams.IRandomAccessStreamWithContentType])
      $netStream = [System.IO.WindowsRuntimeStreamExtensions]::AsStreamForRead($ras)
      $ms = New-Object System.IO.MemoryStream
      $netStream.CopyTo($ms)
      $bytes = $ms.ToArray()
      if ($bytes.Length -gt 0) {
        $thumb = "data:image/png;base64," + [Convert]::ToBase64String($bytes)
      }
      $ms.Dispose()
      $netStream.Dispose()
    } catch {}
  }
  @{
    found = $true
    playing = ($status -eq 'Playing')
    title = [string]$props.Title
    artist = [string]$props.Artist
    thumbnail = $thumb
  } | ConvertTo-Json -Compress
} catch {
  Write-Output '{"found":false,"playing":false}'
}
`;

const SMTC_ENCODED = Buffer.from(SMTC_PS_SCRIPT, 'utf16le').toString('base64');

function pollSpotify() {
  exec(
    `powershell -NoProfile -NonInteractive -EncodedCommand ${SMTC_ENCODED}`,
    { encoding: 'utf8', windowsHide: true, maxBuffer: 4 * 1024 * 1024 },
    (err, stdout) => {
      if (!mainWindow || mainWindow.isDestroyed()) return;
      if (err || !stdout) {
        mainWindow.webContents.send('spotify-update', {
          playing: false,
          track: 'Spotify đang tạm dừng',
          artist: '',
          thumbnail: '',
        });
        return;
      }
      try {
        const line = stdout.trim().split(/\r?\n/).pop();
        const data = JSON.parse(line);
        if (!data.found || !data.playing || !data.title) {
          mainWindow.webContents.send('spotify-update', {
            playing: false,
            track: 'Spotify đang tạm dừng',
            artist: '',
            thumbnail: '',
          });
          return;
        }
        mainWindow.webContents.send('spotify-update', {
          playing: true,
          track: data.title,
          artist: data.artist || 'Spotify',
          thumbnail: data.thumbnail || '',
        });
      } catch (e) {
        mainWindow.webContents.send('spotify-update', {
          playing: false,
          track: 'Spotify đang tạm dừng',
          artist: '',
          thumbnail: '',
        });
      }
    }
  );
}

function sendWindowsMediaKey(vkCode) {
  const psScript = `
$code = @"
using System;
using System.Runtime.InteropServices;
public class MediaKey {
  [DllImport("user32.dll")]
  public static extern void keybd_event(byte bVk, byte bScan, uint dwFlags, UIntPtr dwExtraInfo);
}
"@
Add-Type -TypeDefinition $code -ErrorAction SilentlyContinue
[MediaKey]::keybd_event(${vkCode}, 0, 0, [UIntPtr]::Zero)
[MediaKey]::keybd_event(${vkCode}, 0, 2, [UIntPtr]::Zero)
`;
  const encoded = Buffer.from(psScript, 'utf16le').toString('base64');
  exec(
    `powershell -NoProfile -NonInteractive -EncodedCommand ${encoded}`,
    { windowsHide: true },
    () => {
      setTimeout(pollSpotify, 350);
    }
  );
}

ipcMain.on('media-key', (_event, action) => {
  const vkMap = {
    prev: 0xB1,
    playpause: 0xB3,
    next: 0xB0,
  };
  const code = vkMap[action];
  if (code) sendWindowsMediaKey(code);
});

ipcMain.on('show-notification', (_event, payload) => {
  if (!Notification.isSupported()) return;
  const title = (payload && payload.title) || "gkiet's space";
  const body = (payload && payload.body) || '';
  const icon = getAppIcon();
  const notif = new Notification({
    title,
    body,
    icon: icon.isEmpty() ? undefined : icon,
    silent: false,
  });
  notif.on('click', () => {
    if (mainWindow && !mainWindow.isDestroyed()) {
      if (!mainWindow.isVisible()) mainWindow.show();
      mainWindow.focus();
    }
    if (payload && payload.actionUrl && /^https?:\/\//i.test(payload.actionUrl)) {
      shell.openExternal(payload.actionUrl);
    }
  });
  notif.show();
});

ipcMain.on('open-external', (_event, url) => {
  if (typeof url === 'string' && /^https?:\/\//i.test(url)) {
    shell.openExternal(url);
  }
});

ipcMain.on('set-mini-mode', (_event, flag) => {
  if (!mainWindow || mainWindow.isDestroyed()) return;
  const enable = Boolean(flag);
  if (enable === isMiniMode) return;
  isMiniMode = enable;

  if (enable) {
    normalBounds = mainWindow.getBounds();
    if (mainWindow.isMaximized()) mainWindow.unmaximize();
    mainWindow.setMinimumSize(360, 70);
    mainWindow.setSize(380, 75);
    mainWindow.setAlwaysOnTop(true, 'floating');
    const wa = screen.getPrimaryDisplay().workArea;
    mainWindow.setPosition(wa.x + wa.width - 396, wa.y + wa.height - 92);
    mainWindow.show();
  } else {
    mainWindow.setAlwaysOnTop(false);
    mainWindow.setMinimumSize(800, 560);
    const b = normalBounds || loadWindowState();
    mainWindow.setBounds({
      width: Math.max(800, b.width || 1360),
      height: Math.max(560, b.height || 840),
      x: typeof b.x === 'number' ? b.x : undefined,
      y: typeof b.y === 'number' ? b.y : undefined,
    });
    mainWindow.show();
    mainWindow.focus();
  }
});

const gotLock = app.requestSingleInstanceLock();
if (!gotLock) {
  app.quit();
} else {
  app.on('second-instance', () => {
    if (mainWindow) {
      if (mainWindow.isMinimized()) mainWindow.restore();
      if (!mainWindow.isVisible()) mainWindow.show();
      mainWindow.focus();
    }
  });

  app.setAppUserModelId('com.gkiets.space');
  app.whenReady().then(() => {
    if (app.isPackaged) {
      app.setLoginItemSettings({ openAtLogin: true });
    }
    createWindow();
    createTray();
    pollSpotify();
    spotifyTimer = setInterval(pollSpotify, 2000);
  });
}

app.on('before-quit', () => {
  isQuitting = true;
  if (spotifyTimer) clearInterval(spotifyTimer);
  saveWindowState();
});

// Storage & Native Desktop Bridge (Dual GitHub Pages Web + Local Desktop App)

const STORAGE_KEY = 'evergreen_run_planner_state_v1';

let desktopDetected = false;

export function isDesktopMode() {
  return desktopDetected;
}

export async function probeDesktopServer() {
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 500);
    const res = await fetch('./api/health', { signal: controller.signal, cache: 'no-store' });
    clearTimeout(timer);
    if (res.ok) {
      const data = await res.json();
      desktopDetected = Boolean(data && data.ok && data.mode === 'desktop');
      return desktopDetected;
    }
  } catch {
    desktopDetected = false;
  }
  return false;
}

export async function loadPersistedState(defaultState) {
  let localData = null;
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) localData = JSON.parse(raw);
  } catch {
    localData = null;
  }

  if (desktopDetected) {
    try {
      const res = await fetch('./api/state', { cache: 'no-store' });
      if (res.ok) {
        const payload = await res.json();
        if (payload && payload.state && typeof payload.state === 'object') {
          const merged = { ...defaultState, ...payload.state };
          try {
            localStorage.setItem(STORAGE_KEY, JSON.stringify(merged));
          } catch {
            // ignore storage quota errors
          }
          return merged;
        }
      }
    } catch {
      // fall back to localData
    }
  }

  if (localData && typeof localData === 'object') {
    return { ...defaultState, ...localData };
  }
  return defaultState;
}

let saveTimer = null;

export function savePersistedState(state) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch {
    // ignore storage quota errors
  }

  if (desktopDetected) {
    if (saveTimer) clearTimeout(saveTimer);
    saveTimer = setTimeout(async () => {
      try {
        await fetch('./api/state', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(state)
        });
      } catch {
        // localStorage already updated
      }
    }, 180);
  }
}

export async function downloadFile(filename, content, mimeType = 'text/plain;charset=utf-8') {
  if (desktopDetected) {
    try {
      const res = await fetch('./api/save-file', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ filename, content })
      });
      if (res.ok) {
        const result = await res.json();
        if (result.saved) return { ok: true, method: 'desktop_dialog', path: result.path };
        if (result.cancelled) return { ok: false, cancelled: true };
      }
    } catch {
      // fallback to browser download
    }
  }

  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
  return { ok: true, method: 'browser_download' };
}

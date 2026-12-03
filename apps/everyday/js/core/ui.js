// UI helpers — toasts, loading states, no innerHTML with user content.

function ensureToastContainer() {
  let c = document.getElementById('toast-container');
  if (!c) {
    c = document.createElement('div');
    c.id = 'toast-container';
    c.className = 'toast-container';
    c.setAttribute('aria-live', 'polite');
    c.setAttribute('aria-atomic', 'true');
    document.body.appendChild(c);
  }
  return c;
}

const recentToasts = new Map();

// action: optional { label, onClick } shown as a button inside the toast.
function spawnToast(message, type, action = null) {
  const key = `${type || 'info'}:${String(message)}`;
  const now = Date.now();
  if (!action && (recentToasts.get(key) || 0) + 1800 > now) return;
  recentToasts.set(key, now);

  const container = ensureToastContainer();
  while (container.children.length >= 2) {
    container.firstElementChild?.remove();
  }
  const toast = document.createElement('div');
  toast.className = `toast ${type || ''}`.trim();
  const text = document.createElement('span');
  text.textContent = String(message);
  toast.appendChild(text);
  let timer = 0;
  const dismiss = () => {
    clearTimeout(timer);
    toast.style.opacity = '0';
    setTimeout(() => toast.remove(), 300);
  };
  if (action) {
    toast.classList.add('has-action');
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'toast-action';
    btn.textContent = action.label;
    btn.addEventListener('click', () => { dismiss(); action.onClick(); });
    toast.appendChild(btn);
  }
  container.appendChild(toast);

  const ttl = action ? 6000 : type === 'error' || type === 'warning' ? 4500 : 2800;
  timer = setTimeout(dismiss, ttl);
}

let storageWarned = false;

export const UI = {
  showToast(message, type = 'info') { spawnToast(message, type); },
  showError(message) { spawnToast(message, 'error'); },
  showSuccess(message) { spawnToast(message, 'success'); },
  // "Cleared. Undo" style message: onUndo runs if the button is pressed.
  showUndo(message, onUndo) { spawnToast(message, 'info', { label: 'Undo', onClick: onUndo }); },
  // Call when saving to browser storage fails (private mode, storage full).
  // Warns once per page load.
  storageFailed() {
    if (storageWarned) return;
    storageWarned = true;
    spawnToast("This browser isn't letting Pocket Tools save (private mode or storage full). Your work stays until you close this tab.", 'warning');
  },
  clearToasts() {
    document.getElementById('toast-container')?.replaceChildren();
  },

  async copyText(text, successMessage = 'Copied to clipboard.') {
    const value = String(text || '');
    if (!value.trim()) {
      spawnToast('Nothing to copy yet.', 'error');
      return false;
    }

    try {
      if (navigator.clipboard && window.isSecureContext) {
        await navigator.clipboard.writeText(value);
      } else {
        throw new Error('Clipboard API unavailable');
      }
    } catch {
      const ta = document.createElement('textarea');
      ta.value = value;
      ta.setAttribute('readonly', '');
      ta.style.position = 'fixed';
      ta.style.top = '-1000px';
      ta.style.left = '-1000px';
      document.body.appendChild(ta);
      ta.focus();
      ta.select();
      try {
        if (!document.execCommand('copy')) throw new Error('Copy command failed');
      } catch {
        ta.remove();
        spawnToast('Failed to copy', 'error');
        return false;
      }
      ta.remove();
    }

    spawnToast(successMessage, 'success');
    return true;
  },

  // Accepts a button element OR an id string.
  setLoading(target, isLoading, originalText) {
    const btn = typeof target === 'string' ? document.getElementById(target) : target;
    if (!btn) return;
    if (isLoading) {
      if (!btn.dataset._origText) btn.dataset._origText = btn.textContent;
      btn.disabled = true;
      btn.setAttribute('aria-busy', 'true');
      btn.textContent = 'Processing…';
    } else {
      btn.disabled = false;
      btn.removeAttribute('aria-busy');
      btn.textContent = originalText || btn.dataset._origText || btn.textContent;
      delete btn.dataset._origText;
    }
  },
};

// Last line of defence: an error no tool caught still gets a friendly message
// instead of a button that silently does nothing.
export function installErrorSafetyNet(show = (msg) => UI.showError(msg)) {
  const ignore = (err, file) => {
    const msg = String(err?.message || err || '');
    if (err?.name === 'AbortError') return true;
    if (/ResizeObserver loop|^Script error\.?$/.test(msg)) return true;
    // Browser extensions and other origins are not ours to report.
    if (file && !file.startsWith(window.location.origin)) return true;
    return false;
  };
  window.addEventListener('error', (event) => {
    if (event.target && event.target !== window) return; // failed <img>/<script>: handled where loaded
    if (ignore(event.error || event.message, event.filename)) return;
    show('Something went wrong. Try again, or reload the page.');
  });
  window.addEventListener('unhandledrejection', (event) => {
    if (ignore(event.reason)) return;
    show('Something went wrong. Try again, or reload the page.');
  });
}

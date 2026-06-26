import { UI } from '../core/ui.js';
import { FileHelper } from '../core/file.js';
import { loadPdfLib } from '../core/lazy.js';

const MAX_MB = 200;
const DEFAULT_OUTPUT_NAME = 'Protected-PDF.pdf';
const COMMON_PASSWORDS = new Set([
  'password',
  'password123',
  '123456',
  '12345678',
  'qwerty',
  'admin',
  'letmein',
  'welcome',
  'iloveyou',
]);

let qpdfPromise = null;

async function loadQpdf() {
  if (!qpdfPromise) {
    qpdfPromise = import('../../lib/qpdf.js').then(({ default: createModule }) => createModule({
      locateFile: () => new URL('../../lib/qpdf.wasm', import.meta.url).href,
      noInitialRun: true,
    })).catch((error) => {
      qpdfPromise = null;
      throw error;
    });
  }
  return qpdfPromise;
}

const formatBytes = (bytes) => {
  const value = Number(bytes) || 0;
  if (value >= 1024 * 1024) return (value / (1024 * 1024)).toFixed(value >= 10 * 1024 * 1024 ? 1 : 2) + ' MB';
  if (value >= 1024) return Math.round(value / 1024) + ' KB';
  return value + ' B';
};

const cleanBase = (value, fallback = 'Protected-PDF') => (
  String(value || fallback)
    .trim()
    .replace(/[\u0000-\u001f\\/:*?"<>|]+/g, '-')
    .replace(/\.pdf$/i, '')
    .replace(/^\.+$/, '') || fallback
);

const cleanPdfName = (name, fallback = DEFAULT_OUTPUT_NAME) => {
  const base = cleanBase(name, fallback.replace(/\.pdf$/i, ''));
  return `${base}.pdf`;
};

const protectedName = (name) => `${cleanBase(name, 'Protected-PDF')}-Protected.pdf`;

const hasLower = (value) => /[a-z]/.test(value);
const hasUpper = (value) => /[A-Z]/.test(value);
const hasNumber = (value) => /\d/.test(value);
const hasSymbol = (value) => /[^A-Za-z0-9]/.test(value);

const passwordStats = (password) => {
  const value = String(password || '');
  const lowerValue = value.toLowerCase();
  let score = 0;
  if (value.length >= 8) score += 1;
  if (value.length >= 12) score += 1;
  if (hasLower(value) && hasUpper(value)) score += 1;
  if (hasNumber(value)) score += 1;
  if (hasSymbol(value)) score += 1;
  if (COMMON_PASSWORDS.has(lowerValue)) score = Math.min(score, 1);

  const normalized = value ? Math.max(1, Math.min(score, 4)) : 0;
  const label = !value ? 'Not set' : normalized <= 1 ? 'Weak' : normalized === 2 ? 'Fair' : normalized === 3 ? 'Strong' : 'Excellent';
  const guidance = [];
  if (!value || value.length < 8) guidance.push('Use at least 8 characters.');
  if (value && value.length < 12) guidance.push('12+ characters is stronger.');
  if (value && !(hasLower(value) && hasUpper(value))) guidance.push('Use uppercase and lowercase letters.');
  if (value && !hasNumber(value)) guidance.push('Add a number.');
  if (value && !hasSymbol(value)) guidance.push('Add a symbol.');
  if (COMMON_PASSWORDS.has(lowerValue)) guidance.push('Avoid common passwords.');

  return {
    label,
    score: normalized,
    common: !COMMON_PASSWORDS.has(lowerValue),
    guidance: guidance[0] || 'Good password. Store it somewhere safe.',
  };
};

const generatePassword = () => {
  const groups = [
    'ABCDEFGHJKLMNPQRSTUVWXYZ',
    'abcdefghijkmnopqrstuvwxyz',
    '23456789',
    '!@#$%*?+-',
  ];
  const all = groups.join('');
  const bytes = new Uint8Array(24);
  crypto.getRandomValues(bytes);
  const chars = groups.map((group, index) => group[bytes[index] % group.length]);
  for (let i = chars.length; i < 18; i += 1) chars.push(all[bytes[i] % all.length]);
  for (let i = chars.length - 1; i > 0; i -= 1) {
    const j = bytes[i] % (i + 1);
    [chars[i], chars[j]] = [chars[j], chars[i]];
  }
  bytes.fill(0);
  return chars.join('');
};

const errorText = (error) => String(error?.message || error || '').toLowerCase();

const encryptedMessage = (error) => {
  const text = errorText(error);
  return text.includes('encrypted') || text.includes('password');
};

export default {
  async init() {
    const upload = document.getElementById('ppr-upload');
    const dropZone = document.getElementById('ppr-drop-zone');
    const passEl = document.getElementById('ppr-pass');
    const confirmEl = document.getElementById('ppr-confirm');
    const outputNameEl = document.getElementById('ppr-output-name');
    const hintEl = document.getElementById('ppr-hint');
    const hintPreviewEl = document.getElementById('ppr-hint-preview');
    const toggleBtn = document.getElementById('ppr-toggle');
    const suggestBtn = document.getElementById('ppr-suggest');
    const copyBtn = document.getElementById('ppr-copy');
    const generateBtn = document.getElementById('ppr-generate');
    const statusEl = document.getElementById('ppr-status');
    const strengthLabelEl = document.getElementById('ppr-strength-label');
    const strengthBarEl = document.getElementById('ppr-strength-bar');
    const guidanceEl = document.getElementById('ppr-strength-guidance');
    const validationEl = document.getElementById('ppr-validation');
    const resultEl = document.getElementById('ppr-result');
    const resultSummaryEl = document.getElementById('ppr-result-summary');
    const resultFileEl = document.getElementById('ppr-result-file');

    if (!upload || !dropZone || !passEl || !confirmEl || !generateBtn || !statusEl || !validationEl) return;

    let currentFile = null;
    let showPasswords = false;
    let loadingFile = false;
    let protecting = false;
    let pdfLibPromise = null;

    const getPdfLib = () => {
      if (!pdfLibPromise) pdfLibPromise = loadPdfLib();
      return pdfLibPromise;
    };

    const setStatus = (message, tone = '') => {
      statusEl.textContent = message;
      statusEl.dataset.tone = tone;
    };

    const clearResult = () => {
      resultEl?.classList.add('hidden');
      if (resultSummaryEl) resultSummaryEl.textContent = '';
      if (resultFileEl) resultFileEl.textContent = '';
    };

    const showResult = (filename, size) => {
      if (!resultEl) return;
      resultEl.classList.remove('hidden');
      if (resultSummaryEl) {
        resultSummaryEl.textContent = `Protected PDF downloaded (${formatBytes(size)}). Password fields were cleared for privacy.`;
      }
      if (resultFileEl) resultFileEl.textContent = filename;
    };

    const clearPasswords = () => {
      passEl.value = '';
      confirmEl.value = '';
      validate();
    };

    const validate = () => {
      const password = passEl.value;
      const confirm = confirmEl.value;
      const stats = passwordStats(password);
      const busy = loadingFile || protecting;

      if (strengthLabelEl) strengthLabelEl.textContent = stats.label;
      if (strengthBarEl) {
        strengthBarEl.style.width = `${stats.score * 25}%`;
        strengthBarEl.dataset.level = stats.label.toLowerCase();
      }
      if (guidanceEl) guidanceEl.textContent = stats.guidance;

      const messages = [];
      if (!currentFile) messages.push('Select a PDF.');
      if (!password) messages.push('Enter a password.');
      else if (password.length < 8) messages.push('Use at least 8 characters.');
      if (password && confirm && password !== confirm) messages.push('Passwords must match.');
      if (password && !confirm) messages.push('Confirm the password.');
      if (password && !stats.common) messages.push('Avoid common passwords.');
      if (password && currentFile && password.toLowerCase() === currentFile.name.toLowerCase()) {
        messages.push('Do not use the file name as the password.');
      }

      const valid = !messages.length;
      generateBtn.disabled = busy || !valid;
      if (copyBtn) copyBtn.disabled = busy || !password;
      if (suggestBtn) suggestBtn.disabled = busy;
      if (toggleBtn) toggleBtn.disabled = busy;
      if (outputNameEl) outputNameEl.disabled = busy;
      if (hintEl) hintEl.disabled = busy;
      upload.disabled = busy;
      dropZone.classList.toggle('is-disabled', busy);

      validationEl.textContent = valid ? 'Ready to protect this PDF.' : messages.join(' ');
      validationEl.classList.toggle('valid', valid);
      return valid;
    };

    const resetFile = () => {
      currentFile = null;
      upload.value = '';
      if (outputNameEl) outputNameEl.value = DEFAULT_OUTPUT_NAME;
      clearResult();
      setStatus('No PDF selected yet.');
      validate();
    };

    const loadFile = async (file) => {
      try {
        if (loadingFile || protecting) return;
        loadingFile = true;
        clearResult();
        validate();
        setStatus('Reading PDF locally...', 'busy');

        const validation = await FileHelper.validatePdf(file, MAX_MB);
        if (!validation.ok) {
          resetFile();
          setStatus(validation.error, 'error');
          UI.showError(validation.error);
          return;
        }

        const PDFLib = await getPdfLib();
        const pdf = await PDFLib.PDFDocument.load(await file.arrayBuffer());
        if (!pdf.getPageCount()) {
          const message = 'This PDF has no pages to protect.';
          resetFile();
          setStatus(message, 'error');
          UI.showError(message);
          return;
        }

        currentFile = file;
        if (outputNameEl) outputNameEl.value = protectedName(file.name);
        setStatus(`${file.name} selected. Enter and confirm a password.`, 'ready');
        validate();
      } catch (error) {
        console.error(error);
        resetFile();
        const message = encryptedMessage(error)
          ? 'This PDF is already password-protected. Remove the password first, then protect it again.'
          : 'Could not read this PDF. It may be corrupted or too large for this browser.';
        setStatus(message, 'error');
        UI.showError(message);
      } finally {
        loadingFile = false;
        upload.value = '';
        validate();
      }
    };

    const handleDrop = (event) => {
      event.preventDefault();
      dropZone.classList.remove('dragging');
      const file = Array.from(event.dataTransfer?.files || []).find((entry) => (
        entry.type === 'application/pdf' || /\.pdf$/i.test(entry.name)
      ));
      if (!file) {
        UI.showError('Drop one PDF file.');
        return;
      }
      loadFile(file);
    };

    upload.onchange = (event) => {
      const file = event.target.files?.[0];
      if (file) loadFile(file);
      else upload.value = '';
    };

    dropZone.addEventListener('dragover', (event) => {
      event.preventDefault();
      if (!loadingFile && !protecting) dropZone.classList.add('dragging');
    });
    dropZone.addEventListener('dragleave', () => dropZone.classList.remove('dragging'));
    dropZone.addEventListener('drop', handleDrop);

    [passEl, confirmEl, outputNameEl].filter(Boolean).forEach((input) => {
      input.addEventListener('input', () => {
        clearResult();
        validate();
      });
    });

    hintEl?.addEventListener('input', () => {
      const hint = hintEl.value.trim();
      if (hintPreviewEl) {
        hintPreviewEl.textContent = hint
          ? `Temporary hint: ${hint}`
          : 'Hint is only shown on this screen and is not saved into the PDF.';
      }
    });

    toggleBtn?.addEventListener('click', () => {
      showPasswords = !showPasswords;
      passEl.type = showPasswords ? 'text' : 'password';
      confirmEl.type = showPasswords ? 'text' : 'password';
      toggleBtn.textContent = showPasswords ? 'Hide Password' : 'Show Password';
    });

    suggestBtn?.addEventListener('click', () => {
      const password = generatePassword();
      passEl.value = password;
      confirmEl.value = password;
      clearResult();
      validate();
      setStatus('Secure password generated. Copy it before sharing the protected PDF.', 'ready');
      UI.showSuccess('Secure password generated.');
    });

    copyBtn?.addEventListener('click', async () => {
      if (!passEl.value) {
        UI.showError('Generate or enter a password first.');
        return;
      }
      const copied = await UI.copyText(passEl.value, 'Password copied.');
      if (!copied) UI.showError('Could not copy password. Select and copy it manually.');
    });

    generateBtn.addEventListener('click', async () => {
      if (!validate()) {
        UI.showError(validationEl.textContent);
        return;
      }

      let password = passEl.value;
      const inputPath = `/input-${Date.now()}.pdf`;
      const outputPath = `/output-${Date.now()}.pdf`;
      let protectedFilename = cleanPdfName(outputNameEl?.value, protectedName(currentFile.name));
      let protectedSize = 0;
      let succeeded = false;

      protecting = true;
      clearResult();
      validate();
      UI.setLoading(generateBtn, true, 'Protect PDF');
      setStatus('Applying password protection locally...', 'busy');

      try {
        const qpdf = await loadQpdf();
        const inputBytes = new Uint8Array(await currentFile.arrayBuffer());
        qpdf.FS.writeFile(inputPath, inputBytes);
        inputBytes.fill(0);

        const exitCode = qpdf.callMain([
          '--encrypt',
          password,
          password,
          '256',
          '--',
          inputPath,
          outputPath,
        ]);

        if (exitCode) throw new Error(`qpdf exited with ${exitCode}`);

        const outputBytes = qpdf.FS.readFile(outputPath);
        protectedSize = outputBytes.byteLength || outputBytes.length || 0;
        const blob = new Blob([outputBytes], { type: 'application/pdf' });
        FileHelper.downloadBlob(protectedFilename, blob);
        outputBytes.fill(0);
        succeeded = true;
        setStatus('Protected PDF downloaded. Password fields were cleared for privacy.', 'ready');
        UI.showSuccess('Protected PDF downloaded.');
      } catch (error) {
        console.error(error);
        const message = encryptedMessage(error)
          ? 'Could not protect this PDF because it is already encrypted. Remove the password first.'
          : 'Could not protect this PDF. It may be corrupted, damaged, or unsupported.';
        setStatus(message, 'error');
        UI.showError(message);
      } finally {
        password = '';
        try {
          const qpdf = await qpdfPromise;
          try { qpdf.FS.unlink(inputPath); } catch {}
          try { qpdf.FS.unlink(outputPath); } catch {}
        } catch {}
        if (succeeded) {
          clearPasswords();
          showResult(protectedFilename, protectedSize);
        }
        protecting = false;
        UI.setLoading(generateBtn, false, 'Protect PDF');
        validate();
      }
    });

    resetFile();
  },
};

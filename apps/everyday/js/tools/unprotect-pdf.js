import { UI } from '../core/ui.js';
import { FileHelper } from '../core/file.js';
import { unlockPdf as removePassword } from '../core/qpdf.js';

const MAX_MB = 200;
const DEFAULT_OUTPUT_NAME = 'Unlocked-PDF.pdf';

// What to say for each kind of failure from core/qpdf.js.
const PROBLEMS = {
  password: 'That password did not open this PDF. Check capital letters and try again.',
  open: 'This PDF already opens without a password. It only limits things like printing or editing, and removing those limits needs the owner password.',
  none: 'This PDF has no password, so there is nothing to remove. You can use it as it is.',
  unsupported: 'This PDF is locked in a way this tool cannot read, such as with a certificate instead of a password.',
  damaged: 'This PDF has a fault that this tool cannot repair, so it could not be unlocked. This is not about your password.',
  engine: 'The PDF engine could not start in this browser. Check your connection, reload the page and try again.',
};

const cleanPdfName = (name, fallback = DEFAULT_OUTPUT_NAME) => {
  const cleaned = String(name || fallback)
    .replace(/[\\/:*?"<>|]+/g, '-')
    .trim() || fallback;
  return /\.pdf$/i.test(cleaned) ? cleaned : `${cleaned}.pdf`;
};

export default {
  async init() {
    const upload = document.getElementById('up-upload');
    const dropZone = document.getElementById('up-drop-zone');
    const passEl = document.getElementById('up-pass');
    const outputNameEl = document.getElementById('up-output-name');
    const toggleBtn = document.getElementById('up-toggle');
    const generateBtn = document.getElementById('up-generate');
    const validationEl = document.getElementById('up-validation');
    const statusEl = document.getElementById('up-status');
    const fileLabelEl = document.getElementById('up-file-label');
    const resultEl = document.getElementById('up-result');
    const resultNameEl = document.getElementById('up-result-name');

    let currentFile = null;
    let showPassword = false;
    let processing = false;
    let validationLocked = false;

    const setStatus = (message, tone = '') => {
      statusEl.textContent = message;
      statusEl.dataset.tone = tone;
    };

    const setValidation = (message, valid = false, locked = false) => {
      validationLocked = locked;
      validationEl.textContent = message;
      validationEl.classList.toggle('valid', valid);
    };

    const clearResult = () => {
      resultNameEl.textContent = DEFAULT_OUTPUT_NAME;
      resultEl.classList.add('hidden');
    };

    const updateControls = () => {
      const hasFile = Boolean(currentFile);
      const hasPassword = Boolean(passEl.value);
      const ready = hasFile && hasPassword && !processing;

      upload.disabled = processing;
      dropZone.classList.toggle('is-disabled', processing);
      passEl.disabled = processing;
      outputNameEl.disabled = processing;
      toggleBtn.disabled = processing;
      generateBtn.disabled = !ready;
      fileLabelEl.textContent = currentFile ? currentFile.name : 'No PDF selected';

      if (processing || validationLocked) return;
      if (!hasFile) {
        setValidation('Select a PDF and enter the current password.');
      } else if (!hasPassword) {
        setValidation('Enter the current PDF password.');
      } else {
        setValidation('Ready to unlock this PDF.', true);
      }
    };

    const resetFile = () => {
      currentFile = null;
      upload.value = '';
      passEl.value = '';
      passEl.type = 'password';
      showPassword = false;
      validationLocked = false;
      toggleBtn.textContent = 'Show Password';
      outputNameEl.value = DEFAULT_OUTPUT_NAME;
      clearResult();
      setStatus('Select a PDF to begin.');
      updateControls();
    };

    const loadFile = async (file) => {
      if (processing) return;
      upload.value = '';
      validationLocked = false;
      clearResult();
      setStatus('Checking PDF locally...');
      updateControls();

      const validation = await FileHelper.validatePdf(file, MAX_MB);
      if (!validation.ok) {
        resetFile();
        setStatus(validation.error, 'error');
        UI.showError(validation.error);
        return;
      }

      currentFile = file;
      passEl.value = '';
      setStatus(`${file.name} selected. Enter the current password.`, 'ready');
      updateControls();
      passEl.focus();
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

    const unlockPdf = async () => {
      updateControls();
      if (!currentFile) {
        UI.showError('Select a protected PDF first.');
        return;
      }
      if (!passEl.value) {
        UI.showError('Enter the current PDF password.');
        passEl.focus();
        return;
      }

      const currentPassword = passEl.value;

      processing = true;
      clearResult();
      UI.setLoading(generateBtn, true, 'Unlock PDF');
      setStatus('Checking password and creating unlocked copy locally...');
      setValidation('Checking password...', false, true);
      updateControls();

      try {
        const result = await removePassword(new Uint8Array(await currentFile.arrayBuffer()), currentPassword);
        const filename = cleanPdfName(outputNameEl.value, DEFAULT_OUTPUT_NAME);
        FileHelper.downloadBlob(filename, new Blob([result.bytes], { type: 'application/pdf' }));

        passEl.value = '';
        passEl.type = 'password';
        showPassword = false;
        toggleBtn.textContent = 'Show Password';
        resultNameEl.textContent = filename;
        resultEl.classList.remove('hidden');
        setStatus(result.warnings
          ? 'Unlocked PDF downloaded. The original has a small fault in how it was made, so check that every page looks right.'
          : 'Unlocked PDF downloaded.', 'ready');
        setValidation('Password accepted. The unlocked PDF was downloaded.', true, true);
        UI.showSuccess('Unlocked PDF downloaded.');
      } catch (error) {
        console.warn(error);
        const message = PROBLEMS[error?.kind] || 'Could not unlock this PDF. Your browser may be low on memory; close other tabs and try again.';
        setStatus('This PDF was not unlocked.', 'error');
        setValidation(message, false, true);
        UI.showError(message);
      } finally {
        processing = false;
        UI.setLoading(generateBtn, false, 'Unlock PDF');
        updateControls();
      }
    };

    upload.onchange = (event) => {
      const file = event.target.files?.[0];
      if (file) loadFile(file);
      else upload.value = '';
    };

    dropZone.addEventListener('dragover', (event) => {
      event.preventDefault();
      dropZone.classList.add('dragging');
    });
    dropZone.addEventListener('dragleave', () => dropZone.classList.remove('dragging'));
    dropZone.addEventListener('drop', handleDrop);

    passEl.addEventListener('input', () => {
      validationLocked = false;
      clearResult();
      updateControls();
    });

    outputNameEl.addEventListener('input', () => {
      validationLocked = false;
      clearResult();
      updateControls();
    });

    toggleBtn.onclick = () => {
      showPassword = !showPassword;
      passEl.type = showPassword ? 'text' : 'password';
      toggleBtn.textContent = showPassword ? 'Hide Password' : 'Show Password';
    };

    generateBtn.onclick = unlockPdf;

    resetFile();
  },
};

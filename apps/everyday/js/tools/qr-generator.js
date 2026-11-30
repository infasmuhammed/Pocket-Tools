import { UI } from '../core/ui.js';
import { FileHelper } from '../core/file.js';

const TYPE_META = {
  url: { label: 'URL', form: 'Website URL' },
  text: { label: 'Text', form: 'Plain text' },
  email: { label: 'Email', form: 'Email details' },
  phone: { label: 'Phone Number', form: 'Phone number' },
  sms: { label: 'SMS', form: 'Phone and message' },
  wifi: { label: 'Wi-Fi', form: 'Network details' },
  vcard: { label: 'Contact Card', form: 'vCard details' },
  location: { label: 'Location', form: 'Coordinates or map link' },
  upi: { label: 'UPI Payment', form: 'UPI payment details' },
  custom: { label: 'Custom', form: 'Custom payload' },
};

const TEMPLATES = {
  website: {
    type: 'url',
    values: {
      url: 'https://pockettools.in',
    },
  },
  wifi: {
    type: 'wifi',
    values: {
      wifiName: 'Pocket Guest WiFi',
      wifiPassword: 'PocketGuest2026',
      wifiSecurity: 'WPA',
      wifiHidden: false,
    },
  },
  upi: {
    type: 'upi',
    values: {
      upiId: 'infas@upi',
      upiName: 'Infas',
      upiAmount: '500',
      upiNote: 'Trip expense',
    },
  },
  business: {
    type: 'vcard',
    values: {
      vName: 'Infas Muhammed',
      vPhone: '+91 98765 43210',
      vEmail: 'hello@example.com',
      vCompany: 'Pocket Everyday',
      vWebsite: 'https://pockettools.in',
    },
  },
  event: {
    type: 'text',
    values: {
      text: 'Pocket Everyday Meetup\nSaturday, 7:00 PM\nCalicut Beach\nBring your friends.',
    },
  },
  location: {
    type: 'location',
    values: {
      locationLat: '11.2588',
      locationLng: '75.7804',
      locationLink: '',
    },
  },
};

const CORRECTION_LEVELS = {
  L: () => QRCode.CorrectLevel.L,
  M: () => QRCode.CorrectLevel.M,
  Q: () => QRCode.CorrectLevel.Q,
  H: () => QRCode.CorrectLevel.H,
};

function loadQRCodeLibrary() {
  if (window.QRCode) return Promise.resolve();

  return new Promise((resolve, reject) => {
    const script = document.createElement('script');
    script.src = './lib/qrcode.min.js';
    script.onload = resolve;
    script.onerror = () => reject(new Error('Failed to load QR library.'));
    document.head.appendChild(script);
  });
}

function escapeWifi(value) {
  return String(value || '').replace(/([\\;,:"])/g, '\\$1');
}

function ensureUrl(value) {
  const text = String(value || '').trim();
  if (!text) return '';
  if (/^(https?:|mailto:|tel:|sms:|smsto:|geo:|upi:)/i.test(text)) return text;
  return `https://${text}`;
}

function parseLocationFromLink(value) {
  const text = String(value || '').trim();
  if (!text) return null;

  const direct = text.match(/@(-?\d+(?:\.\d+)?),(-?\d+(?:\.\d+)?)/);
  if (direct) return { lat: direct[1], lng: direct[2] };

  const query = text.match(/[?&]q=(-?\d+(?:\.\d+)?),(-?\d+(?:\.\d+)?)/);
  if (query) return { lat: query[1], lng: query[2] };

  return null;
}

function formatTime() {
  return new Date().toLocaleTimeString([], {
    hour: 'numeric',
    minute: '2-digit',
  });
}

function sanitizeFileName(value) {
  return String(value || 'qr-code')
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    || 'qr-code';
}

function bytesToDataUrl(svgString) {
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svgString)}`;
}

function createImageFromUrl(url) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('Could not render image.'));
    img.src = url;
  });
}

async function svgToPngBlob(svgString, size) {
  const svgBlob = new Blob([svgString], { type: 'image/svg+xml;charset=utf-8' });
  const svgUrl = URL.createObjectURL(svgBlob);

  try {
    const img = await createImageFromUrl(svgUrl);
    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext('2d');
    ctx.clearRect(0, 0, size, size);
    ctx.drawImage(img, 0, 0, size, size);

    const blob = await new Promise((resolve) => canvas.toBlob(resolve, 'image/png'));
    if (!blob) throw new Error('Could not export PNG.');
    return blob;
  } finally {
    URL.revokeObjectURL(svgUrl);
  }
}

function svgFromModel(model, options) {
  const moduleCount = model.getModuleCount();
  const margin = Number(options.margin) || 4;
  const viewSize = moduleCount + (margin * 2);
  const path = [];

  for (let row = 0; row < moduleCount; row += 1) {
    for (let col = 0; col < moduleCount; col += 1) {
      if (!model.isDark(row, col)) continue;
      const x = col + margin;
      const y = row + margin;
      path.push(`M${x} ${y}h1v1H${x}z`);
    }
  }

  return [
    `<svg xmlns="http://www.w3.org/2000/svg" width="${options.size}" height="${options.size}" viewBox="0 0 ${viewSize} ${viewSize}" shape-rendering="crispEdges">`,
    `<rect width="${viewSize}" height="${viewSize}" fill="#ffffff"/>`,
    `<path d="${path.join(' ')}" fill="#111111"/>`,
    '</svg>',
  ].join('');
}

function createModel(text, correction) {
  const ghost = document.createElement('div');
  const instance = new QRCode(ghost, {
    text,
    width: 64,
    height: 64,
    colorDark: '#111111',
    colorLight: '#ffffff',
    correctLevel: CORRECTION_LEVELS[correction](),
  });
  return instance._oQRCode;
}

export default {
  async init() {
    try {
      await loadQRCodeLibrary();
    } catch (error) {
      UI.showError('Could not load QR module offline.');
      console.error(error);
      return;
    }

    const els = {
      typeLabel: document.getElementById('qr-type-label'),
      formLabel: document.getElementById('qr-form-label'),
      settingsLabel: document.getElementById('qr-settings-label'),
      statusLabel: document.getElementById('qr-status-label'),
      previewFrame: document.getElementById('qr-preview-frame'),
      emptyState: document.getElementById('qr-empty-state'),
      previewType: document.getElementById('qr-preview-type'),
      previewTitle: document.getElementById('qr-preview-title'),
      previewSubtitle: document.getElementById('qr-preview-subtitle'),
      payloadPreview: document.getElementById('qr-payload-preview'),
      statType: document.getElementById('qr-stat-type'),
      statLength: document.getElementById('qr-stat-length'),
      statTime: document.getElementById('qr-stat-time'),
      statFormat: document.getElementById('qr-stat-format'),
      size: document.getElementById('qr-size'),
      margin: document.getElementById('qr-margin'),
      correction: document.getElementById('qr-correction'),
      format: document.getElementById('qr-download-format'),
      generate: document.getElementById('btn-qr-generate'),
      reset: document.getElementById('btn-qr-reset'),
      download: document.getElementById('btn-qr-download'),
      copyImage: document.getElementById('btn-qr-copy-image'),
      share: document.getElementById('btn-qr-share'),
      regenerate: document.getElementById('btn-qr-regenerate'),
      url: document.getElementById('qr-url'),
      text: document.getElementById('qr-text'),
      emailTo: document.getElementById('qr-email-to'),
      emailSubject: document.getElementById('qr-email-subject'),
      emailBody: document.getElementById('qr-email-body'),
      phone: document.getElementById('qr-phone'),
      smsPhone: document.getElementById('qr-sms-phone'),
      smsMessage: document.getElementById('qr-sms-message'),
      wifiName: document.getElementById('qr-wifi-name'),
      wifiPassword: document.getElementById('qr-wifi-password'),
      wifiSecurity: document.getElementById('qr-wifi-security'),
      wifiHidden: document.getElementById('qr-wifi-hidden'),
      vName: document.getElementById('qr-v-name'),
      vPhone: document.getElementById('qr-v-phone'),
      vEmail: document.getElementById('qr-v-email'),
      vCompany: document.getElementById('qr-v-company'),
      vWebsite: document.getElementById('qr-v-website'),
      locationLat: document.getElementById('qr-location-lat'),
      locationLng: document.getElementById('qr-location-lng'),
      locationLink: document.getElementById('qr-location-link'),
      upiId: document.getElementById('qr-upi-id'),
      upiName: document.getElementById('qr-upi-name'),
      upiAmount: document.getElementById('qr-upi-amount'),
      upiNote: document.getElementById('qr-upi-note'),
      custom: document.getElementById('qr-custom'),
    };

    const typeButtons = Array.from(document.querySelectorAll('[data-qr-type]'));
    const templateButtons = Array.from(document.querySelectorAll('[data-qr-template]'));
    const panels = Array.from(document.querySelectorAll('[data-qr-panel]'));
    let currentType = 'url';
    let currentSvg = '';
    let currentPayload = '';
    let currentFileBase = 'qr-code';

    function setButtonState(enabled) {
      els.download.disabled = !enabled;
      els.copyImage.disabled = !enabled;
      els.share.disabled = !enabled;
      els.regenerate.disabled = !enabled;
    }

    function updateSettingsLabel() {
      const sizeLabel = els.size.options[els.size.selectedIndex].text;
      const marginLabel = els.margin.options[els.margin.selectedIndex].text.toLowerCase();
      const correctionLabel = els.correction.options[els.correction.selectedIndex].text.toLowerCase();
      els.settingsLabel.textContent = `${sizeLabel} size, ${marginLabel} margin, ${correctionLabel} correction`;
      els.statFormat.textContent = els.format.value.toUpperCase();
    }

    function clearPreview(message = 'No QR generated yet', subtitle = 'PNG export recommended for everyday sharing.') {
      els.previewFrame.querySelectorAll('img').forEach((img) => img.remove());
      els.emptyState.classList.remove('hidden');
      els.previewTitle.textContent = message;
      els.previewSubtitle.textContent = subtitle;
      els.payloadPreview.value = '';
      els.statLength.textContent = '0';
      els.statTime.textContent = '-';
      currentSvg = '';
      currentPayload = '';
      setButtonState(false);
    }

    function setType(nextType) {
      currentType = nextType;
      typeButtons.forEach((button) => button.classList.toggle('is-active', button.dataset.qrType === nextType));
      panels.forEach((panel) => panel.classList.toggle('hidden', panel.dataset.qrPanel !== nextType));
      els.typeLabel.textContent = TYPE_META[nextType].label;
      els.formLabel.textContent = TYPE_META[nextType].form;
      els.previewType.textContent = TYPE_META[nextType].label;
      els.statType.textContent = TYPE_META[nextType].label;
      els.statusLabel.textContent = `Ready for ${TYPE_META[nextType].label}`;
    }

    function assignValues(values) {
      Object.entries(values).forEach(([key, value]) => {
        const element = els[key];
        if (!element) return;
        if (element.type === 'checkbox') {
          element.checked = Boolean(value);
        } else {
          element.value = String(value);
        }
      });
    }

    function resetAll() {
      [
        'url', 'text', 'emailTo', 'emailSubject', 'emailBody', 'phone', 'smsPhone', 'smsMessage',
        'wifiName', 'wifiPassword', 'vName', 'vPhone', 'vEmail', 'vCompany', 'vWebsite',
        'locationLat', 'locationLng', 'locationLink', 'upiId', 'upiName', 'upiAmount', 'upiNote', 'custom',
      ].forEach((key) => {
        if (els[key]) els[key].value = '';
      });
      els.wifiSecurity.value = 'WPA';
      els.wifiHidden.checked = false;
      els.size.value = '256';
      els.margin.value = '4';
      els.correction.value = 'M';
      els.format.value = 'png';
      updateSettingsLabel();
      setType('url');
      clearPreview();
      els.statusLabel.textContent = 'Ready to generate';
    }

    function escapeVCard(value) {
      return String(value || '').replace(/\n/g, '\\n').replace(/,/g, '\\,').replace(/;/g, '\\;');
    }

    function buildPayload() {
      switch (currentType) {
        case 'url': {
          const url = ensureUrl(els.url.value);
          if (!url) throw new Error('Enter a website URL.');
          return { payload: url, fileBase: sanitizeFileName(url.replace(/^https?:\/\//, '')), subtitle: 'Website QR ready for sharing.' };
        }
        case 'text': {
          const text = String(els.text.value || '').trim();
          if (!text) throw new Error('Enter some text to encode.');
          return { payload: text, fileBase: 'text-qr', subtitle: 'Plain text QR ready.' };
        }
        case 'email': {
          const to = String(els.emailTo.value || '').trim();
          if (!to) throw new Error('Enter an email address.');
          const subject = encodeURIComponent(String(els.emailSubject.value || '').trim());
          const body = encodeURIComponent(String(els.emailBody.value || '').trim());
          const payload = `mailto:${encodeURIComponent(to)}${subject || body ? `?subject=${subject}&body=${body}` : ''}`;
          return { payload, fileBase: 'email-qr', subtitle: 'Email QR ready for scanning.' };
        }
        case 'phone': {
          const phone = String(els.phone.value || '').trim();
          if (!phone) throw new Error('Enter a phone number.');
          return { payload: `tel:${phone}`, fileBase: 'phone-qr', subtitle: 'Phone QR ready for quick calling.' };
        }
        case 'sms': {
          const phone = String(els.smsPhone.value || '').trim();
          if (!phone) throw new Error('Enter a phone number for SMS.');
          const message = String(els.smsMessage.value || '').trim();
          return { payload: `SMSTO:${phone}:${message}`, fileBase: 'sms-qr', subtitle: 'SMS QR ready for sharing.' };
        }
        case 'wifi': {
          const name = String(els.wifiName.value || '').trim();
          if (!name) throw new Error('Enter the Wi-Fi network name.');
          const security = els.wifiSecurity.value;
          const password = String(els.wifiPassword.value || '').trim();
          if (security !== 'nopass' && !password) throw new Error('Enter the Wi-Fi password.');
          const hidden = els.wifiHidden.checked ? 'true' : 'false';
          const payload = `WIFI:T:${security};S:${escapeWifi(name)};P:${escapeWifi(password)};H:${hidden};;`;
          return { payload, fileBase: 'wifi-qr', subtitle: 'Wi-Fi QR ready for guest access.' };
        }
        case 'vcard': {
          const name = String(els.vName.value || '').trim();
          if (!name) throw new Error('Enter the contact name.');
          const lines = [
            'BEGIN:VCARD',
            'VERSION:3.0',
            // N (structured name) is required by vCard 3.0; some phones ignore cards without it.
            `N:${(() => {
              const parts = name.split(/\s+/);
              const last = parts.length > 1 ? parts.pop() : '';
              return `${escapeVCard(last)};${escapeVCard(parts.join(' '))};;;`;
            })()}`,
            `FN:${escapeVCard(name)}`,
          ];
          if (els.vPhone.value.trim()) lines.push(`TEL:${escapeVCard(els.vPhone.value.trim())}`);
          if (els.vEmail.value.trim()) lines.push(`EMAIL:${escapeVCard(els.vEmail.value.trim())}`);
          if (els.vCompany.value.trim()) lines.push(`ORG:${escapeVCard(els.vCompany.value.trim())}`);
          if (els.vWebsite.value.trim()) lines.push(`URL:${ensureUrl(els.vWebsite.value.trim())}`);
          lines.push('END:VCARD');
          return { payload: lines.join('\n'), fileBase: 'contact-card-qr', subtitle: 'Contact card QR ready for saving.' };
        }
        case 'location': {
          const parsed = parseLocationFromLink(els.locationLink.value);
          const lat = parsed?.lat || String(els.locationLat.value || '').trim();
          const lng = parsed?.lng || String(els.locationLng.value || '').trim();
          if (!lat || !lng) throw new Error('Enter latitude and longitude or paste a map link.');
          return { payload: `geo:${lat},${lng}`, fileBase: 'location-qr', subtitle: 'Location QR ready for navigation.' };
        }
        case 'upi': {
          const upiId = String(els.upiId.value || '').trim();
          const name = String(els.upiName.value || '').trim();
          if (!upiId || !name) throw new Error('Enter the UPI ID and name.');
          const amount = String(els.upiAmount.value || '').trim();
          const note = String(els.upiNote.value || '').trim();
          if (!/^[a-zA-Z0-9.\-_]{2,256}@[a-zA-Z][a-zA-Z0-9.\-]{1,63}$/.test(upiId)) {
            throw new Error('Enter a valid UPI ID, for example name@bank.');
          }
          if (amount && !(Number(amount) > 0)) throw new Error('Enter a valid amount greater than 0.');
          // UPI apps expect the "@" in the VPA and %20 for spaces (not "+"),
          // so build the query by hand instead of using URLSearchParams.
          const encode = (value) => encodeURIComponent(value).replace(/%40/g, '@');
          const parts = [`pa=${encode(upiId)}`, `pn=${encode(name)}`];
          if (amount) parts.push(`am=${encode(Number(amount).toFixed(2))}`);
          parts.push('cu=INR');
          if (note) parts.push(`tn=${encode(note)}`);
          return { payload: `upi://pay?${parts.join('&')}`, fileBase: 'upi-payment-qr', subtitle: 'Payment-ready UPI QR generated locally.' };
        }
        case 'custom': {
          const payload = String(els.custom.value || '').trim();
          if (!payload) throw new Error('Enter a custom QR payload.');
          return { payload, fileBase: 'custom-qr', subtitle: 'Custom payload QR ready.' };
        }
        default:
          throw new Error('Unsupported QR type.');
      }
    }

    function renderPreview(svgString) {
      const img = document.createElement('img');
      img.src = bytesToDataUrl(svgString);
      img.alt = `${TYPE_META[currentType].label} QR code preview`;
      img.className = 'qr-generator-preview-image';
      els.previewFrame.querySelectorAll('img').forEach((oldImg) => oldImg.remove());
      els.previewFrame.appendChild(img);
      els.emptyState.classList.add('hidden');
    }

    async function generateQRCode() {
      try {
        UI.setLoading(els.generate, true, 'Generate QR');
        const { payload, fileBase, subtitle } = buildPayload();
        const size = Number(els.size.value) || 256;
        const model = createModel(payload, els.correction.value);
        const svg = svgFromModel(model, {
          size,
          margin: Number(els.margin.value) || 4,
        });

        currentPayload = payload;
        currentSvg = svg;
        currentFileBase = fileBase;

        renderPreview(svg);
        els.previewTitle.textContent = `${TYPE_META[currentType].label} QR generated`;
        els.previewSubtitle.textContent = subtitle;
        els.payloadPreview.value = payload;
        els.statusLabel.textContent = 'QR generated';
        els.statType.textContent = TYPE_META[currentType].label;
        els.statLength.textContent = String(payload.length);
        els.statTime.textContent = formatTime();
        els.statFormat.textContent = els.format.value.toUpperCase();
        setButtonState(true);
        UI.showSuccess('QR code generated.');
      } catch (error) {
        UI.showError(error.message || 'Could not generate QR code.');
      } finally {
        UI.setLoading(els.generate, false, 'Generate QR');
      }
    }

    async function downloadCurrent() {
      if (!currentSvg || !currentPayload) return UI.showError('Generate a QR code first.');

      const fileName = `${currentFileBase}.${els.format.value}`;
      if (els.format.value === 'svg') {
        FileHelper.downloadBlob(fileName, new Blob([currentSvg], { type: 'image/svg+xml;charset=utf-8' }));
        UI.showSuccess('SVG downloaded.');
        return;
      }

      try {
        UI.setLoading(els.download, true, 'Download');
        const blob = await svgToPngBlob(currentSvg, Number(els.size.value) || 256);
        FileHelper.downloadBlob(fileName, blob);
        UI.showSuccess('PNG downloaded.');
      } catch (error) {
        UI.showError(error.message || 'Could not download PNG.');
      } finally {
        UI.setLoading(els.download, false, 'Download');
      }
    }

    async function copyImage() {
      if (!currentSvg) return UI.showError('Generate a QR code first.');
      if (!navigator.clipboard?.write || typeof ClipboardItem === 'undefined') {
        return UI.showError('Image copy is not supported in this browser.');
      }

      try {
        UI.setLoading(els.copyImage, true, 'Copy Image');
        const blob = await svgToPngBlob(currentSvg, Number(els.size.value) || 256);
        await navigator.clipboard.write([new ClipboardItem({ 'image/png': blob })]);
        UI.showSuccess('QR image copied.');
      } catch (error) {
        UI.showError(error.message || 'Could not copy image.');
      } finally {
        UI.setLoading(els.copyImage, false, 'Copy Image');
      }
    }

    async function shareImage() {
      if (!currentSvg) return UI.showError('Generate a QR code first.');
      if (!navigator.share) return UI.showError('Sharing is not supported in this browser.');

      try {
        UI.setLoading(els.share, true, 'Share QR');
        const blob = await svgToPngBlob(currentSvg, Number(els.size.value) || 256);
        const file = new File([blob], `${currentFileBase}.png`, { type: 'image/png' });

        if (navigator.canShare && !navigator.canShare({ files: [file] })) {
          throw new Error('This browser cannot share image files.');
        }

        await navigator.share({
          title: 'QR Code',
          text: `${TYPE_META[currentType].label} QR code generated with Pocket Everyday.`,
          files: [file],
        });
      } catch (error) {
        if (error?.name !== 'AbortError') UI.showError(error.message || 'Could not share QR image.');
      } finally {
        UI.setLoading(els.share, false, 'Share QR');
      }
    }

    typeButtons.forEach((button) => {
      button.addEventListener('click', () => setType(button.dataset.qrType || 'url'));
    });

    templateButtons.forEach((button) => {
      button.addEventListener('click', () => {
        const template = TEMPLATES[button.dataset.qrTemplate];
        if (!template) return;
        setType(template.type);
        assignValues(template.values);
        generateQRCode();
      });
    });

    [els.size, els.margin, els.correction, els.format].forEach((input) => {
      input.addEventListener('change', updateSettingsLabel);
    });

    els.generate.addEventListener('click', generateQRCode);
    els.regenerate.addEventListener('click', generateQRCode);
    els.download.addEventListener('click', downloadCurrent);
    els.copyImage.addEventListener('click', copyImage);
    els.share.addEventListener('click', shareImage);
    els.reset.addEventListener('click', resetAll);

    updateSettingsLabel();
    clearPreview();
    setType('url');
    els.url.value = 'https://pockettools.in';
  },
};

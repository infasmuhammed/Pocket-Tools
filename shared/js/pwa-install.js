// Install button, banner and "how to install" guide for both apps.
//
// Loaded as a plain script in <head>, before the app modules, so the
// beforeinstallprompt event can't fire before we listen for it.
//
// - Chrome, Edge and Samsung Internet on Android and desktop: the Install button
//   opens the browser's own install dialog.
// - iPhone and iPad (no install API): the button opens Share > Add to Home Screen steps.
// - Anywhere else, or when the browser hasn't offered installing yet: steps for
//   the browser menu.
// - Pages link to /apps/<app>/?install to open the guide on arrival.
(function () {
  'use strict';

  var script = document.currentScript;
  var APP_NAME = (script && script.dataset.appName) || 'Pocket Tools';
  var DISMISS_KEY = 'pt-install-banner-dismissed';
  var DISMISS_DAYS = 14;

  var deferredPrompt = null;
  var installed = false;
  var sheet = null;

  function isStandalone() {
    return window.matchMedia('(display-mode: standalone)').matches ||
      window.matchMedia('(display-mode: window-controls-overlay)').matches ||
      window.navigator.standalone === true;
  }

  // Don't call preventDefault(): the browser may still show its own install
  // prompt, and we keep the event so our buttons can open it too.
  window.addEventListener('beforeinstallprompt', function (event) {
    deferredPrompt = event;
  });

  window.addEventListener('appinstalled', function () {
    deferredPrompt = null;
    installed = true;
    hideAll();
  });

  function storageGet(key) {
    try { return window.localStorage.getItem(key); } catch (e) { return null; }
  }
  function storageSet(key, value) {
    try { window.localStorage.setItem(key, value); } catch (e) { /* private mode */ }
  }

  function platform() {
    var ua = navigator.userAgent || '';
    var iOS = /iPad|iPhone|iPod/.test(ua) ||
      (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1);
    if (iOS) return 'ios';
    if (/Android/.test(ua)) return 'android';
    if (/Firefox\//.test(ua)) return 'firefox-desktop';
    if (/Safari\//.test(ua) && !/Chrome\/|Chromium\/|Edg\//.test(ua)) return 'safari-mac';
    return 'desktop';
  }

  // In-app browsers (WhatsApp, Instagram, Facebook, LinkedIn...) can't install.
  function inAppBrowser() {
    var ua = navigator.userAgent || '';
    return /FBAN|FBAV|FB_IAB|Instagram|Line\/|LinkedInApp|Snapchat|; wv\)|WhatsApp/i.test(ua);
  }

  function steps() {
    switch (platform()) {
      case 'ios':
        return [
          'Tap the <strong>Share</strong> button. In Safari it is in the toolbar; in Chrome it is at the right of the address bar.',
          'Scroll down and tap <strong>Add to Home Screen</strong>.',
          'Tap <strong>Add</strong>. ' + APP_NAME + ' opens from your home screen like an app.'
        ];
      case 'android':
        return [
          'Open the browser menu (<strong>&#8942;</strong> at the top right in Chrome).',
          'Tap <strong>Install app</strong> or <strong>Add to Home screen</strong>.',
          'Tap <strong>Install</strong>. ' + APP_NAME + ' opens from your home screen like an app.'
        ];
      case 'safari-mac':
        return [
          'In the menu bar, choose <strong>File</strong> then <strong>Add to Dock</strong> (macOS Sonoma or later).',
          'Click <strong>Add</strong>. ' + APP_NAME + ' opens from the Dock in its own window.'
        ];
      case 'firefox-desktop':
        return null;
      default:
        return [
          'Click the <strong>install icon</strong> at the right end of the address bar.',
          'Or open the browser menu and choose <strong>Install ' + APP_NAME + '</strong> (in Chrome it can be under <strong>Cast, save and share</strong>).',
          APP_NAME + ' then opens in its own window, even offline.'
        ];
    }
  }

  function buildSheet() {
    var dialog = document.createElement('dialog');
    dialog.className = 'pwa-sheet';
    dialog.setAttribute('aria-labelledby', 'pwa-sheet-title');

    var list = steps();
    var body;
    if (inAppBrowser()) {
      body = '<p>This page is open inside another app, which can\'t install web apps. ' +
        'Open the menu (<strong>&#8942;</strong> or <strong>&hellip;</strong>) and choose <strong>Open in browser</strong> ' +
        '(Safari on iPhone, Chrome on Android). Then tap Install again.</p>';
    } else if (!list) {
      body = '<p>Firefox on computers can\'t install web apps yet. Open this page in Chrome, Edge or Safari to install it. ' +
        'You can keep using ' + APP_NAME + ' in this tab.</p>';
    } else {
      body = '<ol class="pwa-steps">' + list.map(function (s) { return '<li>' + s + '</li>'; }).join('') + '</ol>';
    }

    dialog.innerHTML =
      '<div class="pwa-sheet-inner">' +
        '<h2 id="pwa-sheet-title">Install ' + APP_NAME + '</h2>' +
        '<p class="pwa-sheet-lead">Open it from your home screen and use it offline. Free, no app store, nothing uploaded.</p>' +
        '<button type="button" class="pwa-sheet-install hidden">Install now</button>' +
        body +
        '<button type="button" class="pwa-sheet-close">Close</button>' +
      '</div>';

    dialog.querySelector('.pwa-sheet-close').addEventListener('click', closeSheet);
    dialog.querySelector('.pwa-sheet-install').addEventListener('click', function () {
      closeSheet();
      runPrompt();
    });
    // Click on the backdrop closes it.
    dialog.addEventListener('click', function (event) {
      if (event.target === dialog) closeSheet();
    });
    document.body.appendChild(dialog);
    return dialog;
  }

  function openSheet() {
    if (!sheet) sheet = buildSheet();
    sheet.querySelector('.pwa-sheet-install').classList.toggle('hidden', !deferredPrompt);
    if (typeof sheet.showModal === 'function') {
      if (!sheet.open) sheet.showModal();
    } else {
      sheet.setAttribute('open', '');
    }
  }

  function closeSheet() {
    if (!sheet) return;
    if (typeof sheet.close === 'function' && sheet.open) sheet.close();
    else sheet.removeAttribute('open');
  }

  function runPrompt() {
    var promptEvent = deferredPrompt;
    deferredPrompt = null; // an event can only be prompted once
    promptEvent.prompt();
    if (promptEvent.userChoice) {
      promptEvent.userChoice.then(function (choice) {
        if (choice && choice.outcome === 'accepted') {
          installed = true;
          hideAll();
        }
      }, function () {});
    }
  }

  function install() {
    if (deferredPrompt) runPrompt();
    else openSheet();
  }

  function hideAll() {
    var btn = document.getElementById('pwa-install-btn');
    if (btn) btn.classList.add('hidden');
    var banner = document.querySelector('.pwa-banner');
    if (banner) banner.remove();
    closeSheet();
  }

  function bannerDismissed() {
    var at = Number(storageGet(DISMISS_KEY));
    return at && Date.now() - at < DISMISS_DAYS * 86400000;
  }

  function addBanner() {
    var hero = document.querySelector('#view-home .hero');
    if (!hero || bannerDismissed()) return;

    var banner = document.createElement('div');
    banner.className = 'pwa-banner';
    banner.setAttribute('role', 'region');
    banner.setAttribute('aria-label', 'Install the app');
    banner.innerHTML =
      `<img src="${document.querySelector('link[rel="icon"]').getAttribute('href')}" alt="" width="40" height="40">` +
      '<p><strong>Install ' + APP_NAME + '</strong><span>Open it from your home screen. Works offline.</span></p>' +
      '<button type="button" class="pwa-banner-install">Install</button>' +
      '<button type="button" class="pwa-banner-close" aria-label="Not now">' +
        '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg>' +
      '</button>';

    banner.querySelector('.pwa-banner-install').addEventListener('click', install);
    banner.querySelector('.pwa-banner-close').addEventListener('click', function () {
      storageSet(DISMISS_KEY, String(Date.now()));
      banner.remove();
    });
    hero.insertAdjacentElement('afterend', banner);
  }

  function init() {
    if (isStandalone() || installed) return;

    var btn = document.getElementById('pwa-install-btn');
    if (btn) {
      btn.classList.remove('hidden');
      btn.addEventListener('click', install);
    }
    addBanner();

    // Links from the home page and tool pages: /apps/everyday/?install
    var params = new URLSearchParams(window.location.search);
    if (params.has('install')) {
      params.delete('install');
      var query = params.toString();
      window.history.replaceState(window.history.state, '',
        window.location.pathname + (query ? '?' + query : '') + window.location.hash);
      openSheet();
    }
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();

export const ZONES = [
  { id: 'America/New_York', label: 'New York (EST/EDT)', city: 'New York' },
  { id: 'Europe/London', label: 'London (GMT/BST)', city: 'London' },
  { id: 'Asia/Dubai', label: 'Dubai (GST)', city: 'Dubai' },
  { id: 'Australia/Sydney', label: 'Sydney (AEST/AEDT)', city: 'Sydney' },
  { id: 'Asia/Singapore', label: 'Singapore (SGT)', city: 'Singapore' },
  { id: 'Asia/Kolkata', label: 'India (IST)', city: 'India' },
  { id: 'America/Toronto', label: 'Toronto (EST/EDT)', city: 'Toronto' },
  { id: 'America/Vancouver', label: 'Vancouver (PST/PDT)', city: 'Vancouver' },
  { id: 'Europe/Berlin', label: 'Berlin (CET/CEST)', city: 'Berlin' },
  { id: 'Asia/Tokyo', label: 'Tokyo (JST)', city: 'Tokyo' },
  { id: 'Australia/Adelaide', label: 'Adelaide (ACST/ACDT)', city: 'Adelaide' },
  { id: 'Asia/Kathmandu', label: 'Kathmandu (NPT)', city: 'Kathmandu' },
  { id: 'Pacific/Chatham', label: 'Chatham Islands (CHAST/CHADT)', city: 'Chatham Islands' },
  { id: 'UTC', label: 'UTC', city: 'UTC' },
];

const DAY_MS = 24 * 60 * 60 * 1000;
const STEP_MS = 15 * 60 * 1000;
const DEFAULT_WINDOW = { start: 7 * 60, end: 22 * 60 };
const MEETING_MINUTES = 90;

// The visitor's own IANA timezone (e.g. "Europe/Paris"); UTC if the browser won't say.
// Old IANA names some browsers still report, mapped to their current names.
const ZONE_ALIASES = {
  'Asia/Calcutta': 'Asia/Kolkata',
  'Asia/Katmandu': 'Asia/Kathmandu',
  'Asia/Saigon': 'Asia/Ho_Chi_Minh',
  'Asia/Rangoon': 'Asia/Yangon',
  'Europe/Kiev': 'Europe/Kyiv',
  'America/Buenos_Aires': 'America/Argentina/Buenos_Aires',
  'Pacific/Truk': 'Pacific/Chuuk',
  'Atlantic/Faeroe': 'Atlantic/Faroe',
};

export function localTimeZone() {
  try {
    const reported = Intl.DateTimeFormat().resolvedOptions().timeZone;
    const zone = ZONE_ALIASES[reported] || reported;
    if (zone) {
      new Intl.DateTimeFormat('en', { timeZone: zone });
      return zone;
    }
  } catch { /* unsupported */ }
  return 'UTC';
}

export function zoneMeta(id) {
  return ZONES.find((zone) => zone.id === id) || ZONES.find((zone) => zone.id === 'UTC');
}

export function dateIso(date = new Date()) {
  const local = new Date(date);
  local.setMinutes(local.getMinutes() - local.getTimezoneOffset());
  return local.toISOString().slice(0, 10);
}

export function parseTimeValue(value) {
  const match = /^([01]\d|2[0-3]):([0-5]\d)$/.exec(String(value || ''));
  if (!match) return null;
  return Number(match[1]) * 60 + Number(match[2]);
}

function dateParts(value) {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(value || ''));
  if (!match) return null;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const date = new Date(Date.UTC(year, month - 1, day));
  if (date.getUTCFullYear() !== year || date.getUTCMonth() !== month - 1 || date.getUTCDate() !== day) {
    return null;
  }
  return { year, month, day };
}

export function formatDateInZone(date, timeZone) {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(date);
}

export function formatTimeInZone(date, timeZone) {
  return new Intl.DateTimeFormat('en-US', {
    timeZone,
    hour: 'numeric',
    minute: '2-digit',
    hour12: true,
  }).format(date);
}

export function zonedParts(date, timeZone) {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
    hourCycle: 'h23',
  }).formatToParts(date);
  const pick = (type) => parts.find((part) => part.type === type)?.value || '00';
  const hour = Number(pick('hour'));
  return {
    year: Number(pick('year')),
    month: Number(pick('month')),
    day: Number(pick('day')),
    hour: hour === 24 ? 0 : hour,
    minute: Number(pick('minute')),
  };
}

export function offsetMinutes(timeZone, date) {
  const local = zonedParts(date, timeZone);
  const asUtc = Date.UTC(local.year, local.month - 1, local.day, local.hour, local.minute);
  return Math.round((asUtc - date.getTime()) / 60000);
}

export function zonedTimeToUtc(dateValue, timeValue, timeZone) {
  const date = dateParts(dateValue);
  const minutes = parseTimeValue(timeValue);
  if (!date || minutes === null) return null;

  const hour = Math.floor(minutes / 60);
  const minute = minutes % 60;
  const localUtc = Date.UTC(date.year, date.month - 1, date.day, hour, minute);
  let utcMillis = localUtc;

  for (let i = 0; i < 4; i += 1) {
    const offset = offsetMinutes(timeZone, new Date(utcMillis));
    const next = localUtc - offset * 60000;
    if (Math.abs(next - utcMillis) < 1000) break;
    utcMillis = next;
  }

  return new Date(utcMillis);
}

export function localMinutes(date, timeZone) {
  const parts = zonedParts(date, timeZone);
  return parts.hour * 60 + parts.minute;
}

function withinWindow(minute, start, end) {
  if (start === end) return true;
  if (end > start) return minute >= start && minute < end;
  return minute >= start || minute < end;
}

function availabilityWindow(options = {}) {
  if (!options.businessOnly) return DEFAULT_WINDOW;
  const start = parseTimeValue(options.workStart) ?? 9 * 60;
  const end = parseTimeValue(options.workEnd) ?? 17 * 60;
  return { start, end };
}

function allZonesAvailable(date, zones, options = {}) {
  const window = availabilityWindow(options);
  return zones.every((zone) => withinWindow(localMinutes(date, zone), window.start, window.end));
}

function timePenalty(minute) {
  if (minute < 8 * 60) return 100 + ((8 * 60 - minute) / 15);
  if (minute < 10 * 60) return (10 * 60 - minute) / 15;
  if (minute <= 17 * 60) return 0;
  if (minute <= 21 * 60) return (minute - 17 * 60) / 30;
  return 100 + ((minute - 21 * 60) / 15);
}

function scoreStart(date, zones) {
  return zones.reduce((score, zone, index) => {
    const minute = localMinutes(date, zone);
    const idealStart = index === 1 ? 10 * 60 : 13 * 60;
    return score + timePenalty(minute) + Math.abs(minute - idealStart) / 600;
  }, 0);
}

function formatWindow(startUtc, endUtc, zone) {
  return `${formatTimeInZone(startUtc, zone)} - ${formatTimeInZone(endUtc, zone)}`;
}

export function convertMeetingTime(dateValue, timeValue, zoneA, zoneB, zoneC = '') {
  const utc = zonedTimeToUtc(dateValue, timeValue, zoneA);
  if (!utc) return null;
  return {
    utc,
    sourceTime: formatTimeInZone(utc, zoneA),
    targetTime: formatTimeInZone(utc, zoneB),
    sourceDate: formatDateInZone(utc, zoneA),
    targetDate: formatDateInZone(utc, zoneB),
    thirdTime: zoneC ? formatTimeInZone(utc, zoneC) : '',
    thirdDate: zoneC ? formatDateInZone(utc, zoneC) : '',
  };
}

export function findOverlapWindow(dateValue, zones, options = {}) {
  const activeZones = zones.filter(Boolean);
  if (activeZones.length < 2) return null;

  const dayStart = zonedTimeToUtc(dateValue, '00:00', activeZones[0]);
  if (!dayStart) return null;

  const scanEnd = dayStart.getTime() + DAY_MS;
  const availableStarts = [];
  for (let time = dayStart.getTime(); time < scanEnd; time += STEP_MS) {
    const candidate = new Date(time);
    if (allZonesAvailable(candidate, activeZones, options)) {
      availableStarts.push(time);
    }
  }

  if (!availableStarts.length) return null;

  const spans = [];
  let spanStart = availableStarts[0];
  let previous = availableStarts[0];
  for (let index = 1; index < availableStarts.length; index += 1) {
    const current = availableStarts[index];
    if (current - previous > STEP_MS) {
      spans.push({ start: spanStart, end: previous + STEP_MS });
      spanStart = current;
    }
    previous = current;
  }
  spans.push({ start: spanStart, end: previous + STEP_MS });

  let best = null;
  spans.forEach((span) => {
    const spanMinutes = Math.round((span.end - span.start) / 60000);
    const durationMinutes = Math.min(MEETING_MINUTES, spanMinutes);
    const latestStart = span.end - durationMinutes * 60000;
    for (let start = span.start; start <= latestStart; start += STEP_MS) {
      const startUtc = new Date(start);
      const score = scoreStart(startUtc, activeZones);
      if (!best || score < best.score) {
        best = {
          score,
          startUtc,
          endUtc: new Date(start + durationMinutes * 60000),
          overlapMinutes: spanMinutes,
          durationMinutes,
        };
      }
    }
  });

  if (!best) return null;
  return {
    ...best,
    windows: activeZones.map((zone) => ({
      zone,
      city: zoneMeta(zone).city,
      window: formatWindow(best.startUtc, best.endUtc, zone),
    })),
  };
}

export default {
  init() {
    const els = {
      zoneA: document.getElementById('tz-zone-a'),
      zoneB: document.getElementById('tz-zone-b'),
      zoneC: document.getElementById('tz-zone-c'),
      thirdGroup: document.getElementById('tz-third-group'),
      thirdEnabled: document.getElementById('tz-third-enabled'),
      meetingDate: document.getElementById('tz-meeting-date'),
      meetingTime: document.getElementById('tz-meeting-time'),
      workStart: document.getElementById('tz-work-start'),
      workEnd: document.getElementById('tz-work-end'),
      businessOnly: document.getElementById('tz-business-only'),
      routeLabel: document.getElementById('tz-route-label'),
      error: document.getElementById('tz-error'),
      convertedZone: document.getElementById('tz-converted-zone'),
      convertedLabel: document.getElementById('tz-converted-label'),
      convertedTime: document.getElementById('tz-converted-time'),
      convertedDetail: document.getElementById('tz-converted-detail'),
      overlapLabel: document.getElementById('tz-overlap-label'),
      bestWindow: document.getElementById('tz-best-window'),
      bestWindowDetail: document.getElementById('tz-best-window-detail'),
    };

    function populateZones() {
      const local = localTimeZone();
      if (!ZONES.some((zone) => zone.id === local)) {
        const city = local.split('/').pop().replace(/_/g, ' ');
        ZONES.unshift({ id: local, label: `${city} (your time)`, city });
      }
      [els.zoneA, els.zoneB, els.zoneC].forEach((select) => {
        select.replaceChildren();
        ZONES.forEach((zone) => select.add(new Option(zone.label, zone.id)));
      });
      // Start from the visitor's own timezone, then pick two others that differ from it.
      const others = ['America/New_York', 'Europe/London', 'Asia/Tokyo'].filter((id) => id !== local);
      els.zoneA.value = local;
      els.zoneB.value = others[0];
      els.zoneC.value = others[1];
    }

    function activeZones() {
      const zones = [els.zoneA.value, els.zoneB.value];
      if (els.thirdEnabled.checked) zones.push(els.zoneC.value);
      return zones;
    }

    function renderError() {
      els.error.classList.remove('hidden');
      els.convertedTime.textContent = '-';
      els.convertedDetail.textContent = 'Choose a valid date and time.';
      els.bestWindow.textContent = '-';
      els.bestWindowDetail.textContent = 'Overlap cannot be calculated until the inputs are valid.';
    }

    function render() {
      const zoneA = els.zoneA.value;
      const zoneB = els.zoneB.value;
      const zoneC = els.thirdEnabled.checked ? els.zoneC.value : '';
      const metaA = zoneMeta(zoneA);
      const metaB = zoneMeta(zoneB);
      const metaC = zoneC ? zoneMeta(zoneC) : null;
      const conversion = convertMeetingTime(els.meetingDate.value, els.meetingTime.value, zoneA, zoneB, zoneC);

      els.thirdGroup.classList.toggle('hidden', !els.thirdEnabled.checked);
      els.routeLabel.textContent = `${metaA.city} to ${metaB.city}`;
      els.convertedZone.textContent = metaB.city;

      if (!conversion) {
        renderError();
        return;
      }

      els.error.classList.add('hidden');
      els.convertedLabel.textContent = `${metaB.city} Time`;
      els.convertedTime.textContent = conversion.targetTime;
      const thirdText = metaC ? ` · ${metaC.city}: ${conversion.thirdTime}` : '';
      els.convertedDetail.textContent = `${conversion.sourceTime} ${metaA.city} → ${conversion.targetTime} ${metaB.city}${thirdText}`;

      const overlap = findOverlapWindow(els.meetingDate.value, activeZones(), {
        businessOnly: els.businessOnly.checked,
        workStart: els.workStart.value,
        workEnd: els.workEnd.value,
      });

      if (!overlap) {
        els.overlapLabel.textContent = 'No overlap';
        els.bestWindow.textContent = 'No overlap';
        els.bestWindowDetail.textContent = 'Try widening work hours or turning off Business Hours Only.';
        return;
      }

      const primary = overlap.windows[0];
      const rest = overlap.windows.slice(1);
      els.overlapLabel.textContent = `${overlap.durationMinutes} minute suggestion`;
      els.bestWindow.textContent = `${primary.city}: ${primary.window}`;
      els.bestWindowDetail.textContent = rest.map((entry) => `${entry.city}: ${entry.window}`).join(' · ');
    }

    populateZones();
    els.meetingDate.value = dateIso(new Date());
    render();

    [
      els.zoneA,
      els.zoneB,
      els.zoneC,
      els.meetingDate,
      els.meetingTime,
      els.workStart,
      els.workEnd,
      els.businessOnly,
      els.thirdEnabled,
    ].forEach((input) => {
      input.addEventListener('input', render);
      input.addEventListener('change', render);
    });
  },
};

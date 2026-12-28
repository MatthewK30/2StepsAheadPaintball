// Player settings, shared by the home page and the game, kept in this browser only.
const KEY = 'pbSettings';
export const DEFAULTS = Object.freeze({ sens: 1, fov: 64, volume: 0.8, quality: 'auto', invert: false, crouch: 'hold', aim: 'hold', adsSens: 1, assist: true, perf: false });
const RANGE = { sens: [0.2, 3], fov: [55, 80], adsSens: [0.3, 2], volume: [0, 1] };
export function loadSettings() {
  let saved = {};
  try { saved = JSON.parse(localStorage.getItem(KEY) || '{}') || {}; } catch (_) { saved = {}; }
  const out = { ...DEFAULTS };
  for (const k of Object.keys(DEFAULTS)) {
    const v = saved[k];
    if (RANGE[k]) { if (Number.isFinite(v)) out[k] = Math.max(RANGE[k][0], Math.min(RANGE[k][1], v)); }
    else if (typeof v === typeof DEFAULTS[k]) out[k] = v;
  }
  if (!['auto', 'high', 'low'].includes(out.quality)) out.quality = 'auto';
  if (!['hold', 'toggle'].includes(out.crouch)) out.crouch = 'hold';
  if (!['hold', 'toggle'].includes(out.aim)) out.aim = 'hold';
  return out;
}
export function saveSettings(s) { try { localStorage.setItem(KEY, JSON.stringify(s)); } catch (_) { /* private mode */ } }

// Wires every control that has data-setting="name" inside `root`. Works for range, checkbox and segmented buttons.
export function bindSettings(root, settings, onChange) {
  const show = (el) => {
    const k = el.dataset.setting, v = settings[k];
    if (el.type === 'range') {
      el.value = v; const f = (v - el.min) / (el.max - el.min); el.style.setProperty('--fill', (f * 100).toFixed(1) + '%');
      const out = root.querySelector('[data-value-for="' + k + '"]');
      if (out) out.textContent = k === 'volume' ? Math.round(v * 100) + '%' : k === 'fov' ? Math.round(v) + '°' : v.toFixed(2);
    } else if (el.type === 'checkbox') el.checked = !!v;
    else el.querySelectorAll('[data-option]').forEach((b) => { const on = b.dataset.option === v; b.classList.toggle('selected', on); b.setAttribute('aria-pressed', on); });
  };
  const all = [...root.querySelectorAll('[data-setting]')];
  const set = (k, v) => { settings[k] = v; saveSettings(settings); all.forEach(show); onChange?.(k, v); };
  all.forEach((el) => {
    const k = el.dataset.setting;
    if (el.type === 'range') el.addEventListener('input', () => set(k, Number(el.value)));
    else if (el.type === 'checkbox') el.addEventListener('change', () => set(k, el.checked));
    else el.addEventListener('click', (e) => { const b = e.target.closest('[data-option]'); if (b) set(k, b.dataset.option); });
    show(el);
  });
}

// Translation helpers. All user-facing text comes from _locales/<lang>/messages.json.
const ORDER = ['domain', 'brand', 'official', 'target', 'host'];

export function evidenceText(ev) {
  const key = `ev_${ev.code.replaceAll('-', '_')}`;
  return chrome.i18n.getMessage(key, ORDER.map((k) => String(ev.params?.[k] ?? '')));
}

export function localize(root = document) {
  for (const el of root.querySelectorAll('[data-i18n]')) el.textContent = chrome.i18n.getMessage(el.dataset.i18n);
}

export function listAgeText(createdIso) {
  const minutes = Math.max(0, Math.round((Date.now() - Date.parse(createdIso)) / 60000));
  if (minutes < 60) return chrome.i18n.getMessage('ageMinutes', [String(minutes)]);
  const hours = Math.round(minutes / 60);
  if (hours < 48) return chrome.i18n.getMessage('ageHours', [String(hours)]);
  return chrome.i18n.getMessage('ageDays', [String(Math.round(hours / 24))]);
}

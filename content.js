// Runs inside every page. The brands/ files and checks.js load first, so BRANDS, checkUrl,
// baseDomain and officialBrand exist here.

const escapeRegex = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

function checkPage() {
  const findings = checkUrl(location.href);
  const add = (points, reason) => findings.push({ points, reason });
  const pageBase = baseDomain(location.hostname);
  const pageBrand = officialBrand(location.hostname);
  const passwordFields = document.querySelectorAll('input[type="password"]');

  if (passwordFields.length) {
    // localhost counts as secure, so local test pages don't trip this.
    if (!window.isSecureContext) {
      add(25, 'Asks for a password over an unencrypted (http) connection');
    }

    for (const field of passwordFields) {
      if (!field.form) continue;
      // getAttribute, not form.action: an input named "action" would shadow the property.
      const target = new URL(field.form.getAttribute('action') || location.href, location.href);
      const sameBrand = pageBrand && officialBrand(target.hostname) === pageBrand; // e.g. microsoftonline.com -> live.com
      if (target.protocol.startsWith('http') && baseDomain(target.hostname) !== pageBase && !sameBrand) {
        add(40, `Password form sends your data to ${target.hostname}`);
      }
    }

    // Whole words only, so "Chase" doesn't match "purchase". \b only knows English letters,
    // so the boundaries are spelled out with \p{L} to work for Arabic names (أبشر) too.
    const titleHas = (word) =>
      new RegExp(`(?<![\\p{L}\\p{N}])${escapeRegex(word)}(?![\\p{L}\\p{N}])`, 'iu').test(document.title);
    const brand = Object.entries(BRANDS).find(([key, b]) =>
      key !== pageBrand && [b.name, ...(b.aliases ?? [])].some(titleHas));
    if (brand) {
      add(25, `Page title says "${brand[1].name}", but ${pageBase} isn't an official ${brand[1].name} site`);
    }
  }

  // Several password fields in one form would repeat a reason; keep each reason once.
  const unique = [...new Map(findings.map((f) => [f.reason, f])).values()];
  const score = Math.min(100, unique.reduce((sum, f) => sum + f.points, 0));
  return { score, findings: unique };
}

const report = checkPage();
chrome.runtime.sendMessage({ type: 'report', report });

chrome.runtime.onMessage.addListener((msg, _sender, sendResponse) => {
  if (msg === 'getReport') sendResponse(report);
});

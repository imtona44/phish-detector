const verdict = document.getElementById('verdict');
const reasons = document.getElementById('reasons');

const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });

try {
  const { score, findings } = await chrome.tabs.sendMessage(tab.id, 'getReport');
  const level = score >= 70 ? 'high' : score >= 40 ? 'medium' : 'low';
  verdict.textContent = { low: 'Looks OK', medium: 'Suspicious', high: 'Likely phishing' }[level] + ` (${score}/100)`;
  verdict.className = level;

  for (const f of findings) {
    const li = document.createElement('li');
    li.textContent = `${f.reason} (+${f.points})`; // textContent, never innerHTML: reasons contain page data
    reasons.append(li);
  }
} catch {
  // No content script: a browser page (chrome://, Web Store) or a tab opened before install.
  verdict.textContent = "Can't check this page. If it's a normal website, reload it.";
}

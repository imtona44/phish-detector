// Collects evidence for a URL (and page facts at moment 2), adds list matches, decides.
import { urlEvidence, pageEvidence, formTarget } from '../engine/evidence.js';
import { decide } from '../engine/verdict.js';
import { registrableDomain, normalizeHost } from '../engine/domain.js';

export async function evaluate({ href, facts = null, moment, lists }) {
  const host = new URL(href).hostname.toLowerCase();
  const popular = await lists.isPopular(host);
  const evidence = urlEvidence(href, { popular });
  const listedResult = await lists.isListed(href);
  if (listedResult) {
    // A listed URL can be one page on a big site (docs.google.com/forms/…), so the message
    // names "this address", never the whole domain.
    evidence.unshift({ code: 'listed', kind: 'hard', params: { domain: registrableDomain(host) ?? host, match: listedResult } });
  }
  if (facts) {
    // A form posting to a popular site (a big shop platform, a payment page) is not suspicious.
    const target = formTarget(facts, href);
    const targetHost = target ? normalizeHost(target.hostname) : null;
    const popularTarget = targetHost ? await lists.isPopular(targetHost) : false;
    evidence.push(...pageEvidence(facts, href, { isPopularTarget: (h) => popularTarget && h === targetHost }));
  }
  return decide({ evidence, popular, moment });
}

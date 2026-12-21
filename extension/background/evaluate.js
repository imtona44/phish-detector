// Collects evidence for a URL (and page facts at moment 2), adds list matches, decides.
import { urlEvidence, pageEvidence, formTargets } from '../engine/evidence.js';
import { decide } from '../engine/verdict.js';
import { registrableDomain } from '../engine/domain.js';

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
    const popularTargets = new Set();
    for (const target of new Set(formTargets(facts, href))) if (await lists.isPopular(target)) popularTargets.add(target);
    evidence.push(...pageEvidence(facts, href, { isPopularTarget: (target) => popularTargets.has(target) }));
  }
  return decide({ evidence, popular, moment });
}

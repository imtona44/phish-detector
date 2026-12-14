// Block or allow. Moment 1 = page opening, moment 2 = a sensitive field was focused.
export function decide({ evidence, popular, moment }) {
  const listed = evidence.filter((e) => e.code === 'listed');
  if (listed.length) return { action: 'block', evidence: listed };
  if (popular) return { action: 'allow', evidence: [] };

  const hard = evidence.filter((e) => e.kind === 'hard');
  if (hard.length) return { action: 'block', evidence: hard };

  if (moment === 2) {
    const risk = evidence.filter((e) => e.kind === 'risk');
    if (risk.length) return { action: 'block', evidence: risk };
  }
  return { action: 'allow', evidence: [] };
}

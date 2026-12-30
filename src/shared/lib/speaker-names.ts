/** Peta label pembicara ("P1") → nama, hanya untuk yang namanya diketahui. */
export function namesOf(people: { speakerLabel: string | null; name: string | null }[]) {
  const names: Record<string, string> = {};
  for (const p of people) if (p.speakerLabel && p.name) names[p.speakerLabel] = p.name;
  return names;
}

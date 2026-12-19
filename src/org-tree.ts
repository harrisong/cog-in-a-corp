import type { Role } from './data';

/** Balance both direct reports and the people those reports bring with them. */
export function reportingTree<T extends { id: string; role?: Role }>(people: T[]) {
  const reports = new Map<string, T[]>();
  const size = new Map<string, number>();
  const compareId = (a: T, b: T) => a.id.localeCompare(b.id, 'en', { numeric: true });
  let roots: T[] = [];
  for (const rank of ['ic', 'middle', 'senior', 'vp', 'ceo'] as const) {
    const managers = people.filter(p => p.role === rank).sort(compareId);
    if (!managers.length) continue;
    for (const manager of managers) { reports.set(manager.id, []); size.set(manager.id, 1); }
    // Give each manager one report per pass. Within that pass, place the
    // largest incoming teams under the managers with the smallest subtrees.
    roots.sort((a, b) => size.get(b.id)! - size.get(a.id)! || compareId(a, b));
    for (let start = 0; start < roots.length; start += managers.length) {
      managers.sort((a, b) => size.get(a.id)! - size.get(b.id)! || compareId(a, b));
      roots.slice(start, start + managers.length).forEach((report, index) => {
        const parent = managers[index];
        reports.get(parent.id)!.push(report);
        size.set(parent.id, size.get(parent.id)! + size.get(report.id)!);
      });
    }
    roots = managers;
  }
  roots.sort(compareId);
  roots.push(...people.filter(p => !p.role).sort(compareId));
  return { roots, reports, size };
}

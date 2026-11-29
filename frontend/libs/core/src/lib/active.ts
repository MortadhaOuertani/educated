/** The records still in use: what forms offer (a deactivated one stays where it was already chosen). */
export function activeOnly<T>(list: T[]): T[] {
  return list.filter((x) => (x as { active?: boolean }).active ?? true);
}

/** How urgent a point to handle is. */
export type Severity = 'critical' | 'watch' | 'info';

/** One thing to handle on the home: its module, how urgent, how many, and the screen that settles it. */
export interface Point {
  key: string;
  module: string;
  severity: Severity;
  title: string;
  detail: string;
  count: number;
  link: string;
}

const ORDER: Record<Severity, number> = { critical: 0, watch: 1, info: 2 };

/** The points worth showing (count above 0), the most urgent first, then the biggest. */
export function sortPoints(points: Point[]): Point[] {
  return points.filter((p) => p.count > 0).sort((a, b) => ORDER[a.severity] - ORDER[b.severity] || b.count - a.count);
}

/** Per module: how many critical and to-watch points, for the module cards. */
export function moduleStates(
  points: Point[],
  modules: string[],
): { module: string; critical: number; watch: number; info: number }[] {
  return modules.map((module) => {
    const of = (severity: Severity) => points.filter((p) => p.module === module && p.severity === severity).length;
    return { module, critical: of('critical'), watch: of('watch'), info: of('info') };
  });
}

import { Component, computed, input, signal } from '@angular/core';

/** One line of the chart: its name and a value per label (null where there is no data). */
export interface ChartSeries {
  name: string;
  values: (number | null)[];
}

const WIDTH = 640;
const HEIGHT = 220;
const PAD = { top: 12, right: 44, bottom: 26, left: 34 };

/**
 * A line chart for percentages (0 to 100) over a few periods: one axis, a recessive grid, 2px lines with 8px points,
 * the last value written at the end of each line, a legend, a crosshair with the values on hover, and the same
 * figures as a table for screen readers. Series take --edu-chart-1, --edu-chart-2 in order.
 */
@Component({
  selector: 'edu-line-chart',
  templateUrl: './line-chart.component.html',
})
export class LineChartComponent {
  readonly labels = input.required<string[]>();
  readonly series = input.required<ChartSeries[]>();
  readonly caption = input('');

  protected readonly width = WIDTH;
  protected readonly height = HEIGHT;
  protected readonly pad = PAD;
  protected readonly grid = [0, 25, 50, 75, 100];
  protected readonly hovered = signal<number | null>(null);

  protected x(index: number): number {
    const count = Math.max(1, this.labels().length - 1);
    return PAD.left + (index / count) * (WIDTH - PAD.left - PAD.right);
  }

  protected y(value: number): number {
    return PAD.top + (1 - Math.min(100, Math.max(0, value)) / 100) * (HEIGHT - PAD.top - PAD.bottom);
  }

  /** Each series as its points and an SVG path through them (gaps where a value is missing). */
  protected readonly lines = computed(() =>
    this.series().map((s, i) => {
      const points = s.values
        .map((v, index) => (v === null ? null : { index, x: this.x(index), y: this.y(v), v }))
        .filter((p): p is { index: number; x: number; y: number; v: number } => p !== null);
      const path = linePath(s.values.map((v, index) => (v === null ? null : [this.x(index), this.y(v)])));
      const last = points[points.length - 1] ?? null;
      return { name: s.name, color: `var(--edu-chart-${i + 1})`, points, path, last };
    }),
  );

  protected readonly columnWidth = computed(
    () => (WIDTH - PAD.left - PAD.right) / Math.max(1, this.labels().length - 1),
  );
}

/** "M x y L x y …", starting again after each missing value. */
export function linePath(points: ([number, number] | null)[]): string {
  let path = '';
  let open = false;
  for (const p of points) {
    if (!p) {
      open = false;
      continue;
    }
    path += `${open ? 'L' : 'M'}${p[0].toFixed(1)} ${p[1].toFixed(1)} `;
    open = true;
  }
  return path.trim();
}

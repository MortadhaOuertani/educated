import { NgTemplateOutlet } from '@angular/common';
import {
  Component,
  Directive,
  TemplateRef,
  computed,
  contentChild,
  inject,
  input,
  linkedSignal,
  signal,
} from '@angular/core';
import { RouterLink } from '@angular/router';
import { EmptyStateComponent } from '../empty-state/empty-state.component';
import { FilterBarComponent } from '../filter-bar/filter-bar.component';
import { IconComponent, IconName } from '../icon/icon.component';
import {
  RECORD_VIEW_LABEL,
  RecordCard,
  RecordItem,
  RecordTone,
  RecordTreeLevel,
  RecordView,
  recordLanes,
  recordTimeline,
  recordTree,
} from './record-views.model';

/** The actions of one record, in every view: <ng-template eduRecordActions let-row>…</ng-template>. */
@Directive({ selector: 'ng-template[eduRecordActions]' })
export class RecordActionsDirective {
  readonly template = inject<TemplateRef<{ $implicit: unknown }>>(TemplateRef);
}

/** Records shown at once outside the table; « Afficher plus » adds as many. */
const STEP = 60;

/**
 * One list shown in the way that fits the question: the table, columns by state, tiles by
 * group, bars from most to least, a feed by hour, or a timeline. The filters and the table go inside; `card` says what
 * a row shows elsewhere. The view chosen is remembered on this device.
 *
 *   <edu-record-views name="classes" [rows]="shown()" [card]="card" [views]="['ladder', 'table']">
 *     <edu-filter-bar … />
 *     <div recordTable><div class="table-scroll"><table class="data">…</table></div></div>
 *   </edu-record-views>
 */
@Component({
  selector: 'edu-record-views',
  imports: [EmptyStateComponent, IconComponent, NgTemplateOutlet, RouterLink],
  templateUrl: './record-views.component.html',
})
export class RecordViewsComponent<T> {
  /** Where the chosen view is remembered; one name per list. */
  readonly name = input.required<string>();
  readonly rows = input.required<T[]>();
  readonly card = input.required<(row: T) => RecordCard>();
  readonly views = input.required<RecordView[]>();
  /** Rows still being fetched: grey lines instead of « Aucun résultat ». */
  readonly loading = input(false);
  /** What an empty list says ("Aucune inscription"), its icon and what to do next. */
  readonly emptyText = input('Aucun élément');
  readonly emptyIcon = input<IconName>('inbox');
  readonly emptyHint = input<string | null>(null);
  /** The page filters above this list by itself (no filter bar inside the tag). */
  readonly filtered = input(false);
  /** The columns of the 'tree' view. */
  readonly tree = input<RecordTreeLevel[]>([]);
  /** The column holding this list's rows (same ids): filtered with them, and carrying their actions. */
  readonly treeFocus = input(0);

  protected readonly labels = RECORD_VIEW_LABEL;
  protected readonly actions = contentChild(RecordActionsDirective);
  private readonly bar = contentChild(FilterBarComponent);
  protected readonly empty = computed(() => !this.loading() && this.rows().length === 0);
  protected readonly filtering = computed(() => this.filtered() || (this.bar()?.count() ?? 0) > 0);

  protected readonly view = linkedSignal<RecordView>(() => {
    const saved = this.saved();
    return this.views().find((v) => v === saved) ?? this.views()[0];
  });
  private readonly limit = linkedSignal({ source: this.rows, computation: () => STEP });
  protected readonly items = computed<RecordItem<T>[]>(() => {
    const card = this.card();
    return this.rows()
      .slice(0, this.limit())
      .map((row) => ({ row, card: card(row) }));
  });
  protected readonly more = computed(() => this.rows().length - this.items().length);
  protected readonly lanes = computed(() => recordLanes(this.items()));
  protected readonly ladder = computed(() =>
    [...this.items()].sort((a, b) => (b.card.measure?.value ?? 0) - (a.card.measure?.value ?? 0)),
  );
  private readonly max = computed(() => Math.max(1, ...this.items().map((i) => i.card.measure?.value ?? 0)));
  protected readonly timeline = computed(() => recordTimeline(this.items()));

  private readonly path = signal<Record<number, string>>({});
  private readonly byId = computed(() => new Map(this.rows().map((row) => [(row as { id?: string }).id, row])));
  protected readonly columns = computed(() => {
    const focus = this.treeFocus();
    const levels = this.tree().map((level, depth) =>
      depth === focus ? { ...level, nodes: level.nodes.filter((n) => this.byId().has(n.id)) } : level,
    );
    return recordTree(levels, this.path());
  });
  /** The chosen row of the list's own column. */
  protected readonly focused = computed(() => this.byId().get(this.columns()[this.treeFocus()]?.selected ?? undefined));

  protected open(depth: number, id: string): void {
    // A new choice starts the columns after it again from their first entry.
    this.path.update((path) => ({
      ...Object.fromEntries(Object.entries(path).filter(([d]) => Number(d) < depth)),
      [depth]: id,
    }));
  }

  protected choose(view: RecordView): void {
    this.view.set(view);
    try {
      localStorage.setItem(this.key(), view);
    } catch {
      // Storage refused: the choice lasts until the page is left.
    }
  }

  protected showMore(): void {
    this.limit.update((n) => n + STEP);
  }

  protected facts(card: RecordCard): [string, string | number][] {
    return (card.facts ?? []).filter(
      (f): f is [string, string | number] => f[1] !== null && f[1] !== undefined && f[1] !== '',
    );
  }

  protected badge(tone: RecordTone): string {
    return tone ? `badge badge-${tone}` : 'badge';
  }

  protected percent(card: RecordCard): number {
    const m = card.measure;
    return m ? Math.min(100, Math.max(0, (m.value / (m.max || this.max())) * 100)) : 0;
  }

  private key(): string {
    return `edu-view-${this.name()}`;
  }

  private saved(): string | null {
    try {
      return localStorage.getItem(this.key());
    } catch {
      return null;
    }
  }
}

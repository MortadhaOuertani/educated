// Adds a selection column to every `table.data` of the management space: a checkbox per row, one in the head that
// ticks every row, and a bar with the count, a CSV export of the ticked rows and « Désélectionner ».
// Done once from the shell on the rendered tables, so the ~60 list tables need no per-page code.
// shortcut: a row Angular re-creates (new data, not a filter) loses its tick; move to a per-page model if that matters.

const DONE = 'selReady';

export function startTableSelection(root: HTMLElement): () => void {
  let queued = false;
  const scan = () => {
    queued = false;
    observer.disconnect();
    root.querySelectorAll<HTMLTableElement>('table.data:not(.dt)').forEach(enhance);
    observer.observe(root, { childList: true, subtree: true });
  };
  const observer = new MutationObserver(() => {
    if (!queued) {
      queued = true;
      requestAnimationFrame(scan);
    }
  });
  scan();
  return () => observer.disconnect();
}

function enhance(table: HTMLTableElement): void {
  // A page that already has its own selection (Étudiants) keeps it.
  if (table.tHead?.querySelector('th:not(.dt-check) input[type="checkbox"]')) return;
  const headRows = table.tHead ? [...table.tHead.rows] : [];
  headRows.forEach((tr, i) => {
    if (tr.dataset[DONE]) return;
    tr.dataset[DONE] = '1';
    if (i > 0) return; // the first head cell spans every head row
    const th = document.createElement('th');
    th.className = 'dt-check';
    th.scope = 'col';
    if (headRows.length > 1) th.rowSpan = headRows.length;
    const box = checkbox('Sélectionner toutes les lignes');
    box.addEventListener('change', () => {
      bodyBoxes(table).forEach((b) => tick(b, box.checked));
      refresh(table);
    });
    th.append(box);
    tr.prepend(th);
  });

  for (const section of [...table.tBodies, ...(table.tFoot ? [table.tFoot] : [])]) {
    for (const tr of section.rows) {
      if (tr.dataset[DONE]) continue;
      tr.dataset[DONE] = '1';
      const only = tr.cells.length === 1 ? tr.cells[0] : null;
      if (only && only.colSpan > 1) {
        only.colSpan += 1; // empty or loading line
        continue;
      }
      const td = document.createElement('td');
      td.className = 'dt-check';
      // A tick must not open the row (many rows navigate on click).
      td.addEventListener('click', (e) => e.stopPropagation());
      if (section !== table.tFoot) {
        const box = checkbox('Sélectionner la ligne');
        box.addEventListener('change', () => {
          tick(box, box.checked);
          refresh(table);
        });
        td.append(box);
      }
      tr.prepend(td);
    }
  }
  refresh(table);
}

function checkbox(label: string): HTMLInputElement {
  const box = document.createElement('input');
  box.type = 'checkbox';
  box.setAttribute('aria-label', label);
  return box;
}

function tick(box: HTMLInputElement, on: boolean): void {
  box.checked = on;
  box.closest('tr')?.classList.toggle('row-selected', on);
}

function bodyBoxes(table: HTMLTableElement): HTMLInputElement[] {
  return [...table.tBodies].flatMap((b) => [...b.querySelectorAll<HTMLInputElement>(':scope > tr > td.dt-check > input')]);
}

function refresh(table: HTMLTableElement): void {
  const boxes = bodyBoxes(table);
  const count = boxes.filter((b) => b.checked).length;
  const all = table.tHead?.querySelector<HTMLInputElement>('th.dt-check > input');
  if (all) {
    all.checked = boxes.length > 0 && count === boxes.length;
    all.indeterminate = count > 0 && count < boxes.length;
    all.disabled = boxes.length === 0;
  }
  bar(table, count);
}

function bar(table: HTMLTableElement, count: number): void {
  const host = (table.closest('.table-scroll, .st-table-scroll, .ax-scroll, .sd-scroll') as HTMLElement) ?? table;
  let el = host.previousElementSibling as HTMLElement | null;
  if (!el?.classList.contains('dt-bulk')) {
    if (count === 0) return;
    el = document.createElement('div');
    el.className = 'dt-bulk sel-bulk';
    el.setAttribute('role', 'region');
    el.setAttribute('aria-label', 'Lignes sélectionnées');
    el.innerHTML =
      '<span class="dt-bulk-count" aria-live="polite"></span>' +
      '<button type="button" class="btn btn-sm" data-act="csv">Exporter (CSV)</button>' +
      '<button type="button" class="btn btn-sm btn-ghost" data-act="clear">Désélectionner</button>';
    el.querySelector('[data-act="csv"]')!.addEventListener('click', () => exportCsv(table));
    el.querySelector('[data-act="clear"]')!.addEventListener('click', () => {
      bodyBoxes(table).forEach((b) => tick(b, false));
      refresh(table);
    });
    host.before(el);
  }
  el.hidden = count === 0;
  el.querySelector('.dt-bulk-count')!.textContent = `${count} ligne${count > 1 ? 's' : ''} sélectionnée${count > 1 ? 's' : ''}`;
}

export function exportCsv(table: HTMLTableElement): void {
  const text = (c: Element) => (c as HTMLElement).innerText.replace(/\s+/g, ' ').trim();
  const headCells = [...(table.tHead?.rows[table.tHead.rows.length - 1]?.cells ?? [])].filter((c) => !c.classList.contains('dt-check'));
  const rows = bodyBoxes(table)
    .filter((b) => b.checked)
    .map((b) => [...(b.closest('tr') as HTMLTableRowElement).cells].filter((c) => !c.classList.contains('dt-check')).map(text));
  const lines = [headCells.map(text), ...rows].map((r) => r.map((v) => `"${v.replace(/"/g, '""')}"`).join(';'));
  const blob = new Blob(['﻿' + lines.join('\r\n')], { type: 'text/csv;charset=utf-8' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = `${(document.querySelector('.edu-main h1')?.textContent ?? 'export').trim()}.csv`;
  a.click();
  URL.revokeObjectURL(a.href);
}

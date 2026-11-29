import { Component, ElementRef, effect, input, model, viewChild } from '@angular/core';
import { IconComponent, IconName } from '../icon/icon.component';

/**
 * A pop-up (native <dialog>, modal): a title (with an optional icon and subtitle) and a close button, the content, and the buttons at the bottom
 * (put them in an element with the `modalFoot` attribute). Open it by setting `open` to true; Échap, the close
 * button or a click on the dimmed area set it back to false.
 *
 *   <edu-modal title="Nouvel utilisateur" [(open)]="creating">
 *     <form id="new-user" (ngSubmit)="create()">…</form>
 *     <div modalFoot><button class="btn" form="new-user">Créer</button></div>
 *   </edu-modal>
 */
@Component({
  selector: 'edu-modal',
  imports: [IconComponent],
  templateUrl: './modal.component.html',
})
export class ModalComponent {
  readonly title = input.required<string>();
  /** A line under the title (what the pop-up acts on). */
  readonly subtitle = input<string | null>(null);
  /** An icon in a tinted tile before the title. */
  readonly icon = input<IconName | null>(null);
  /** 'danger' paints the icon tile red (deleting, cancelling). */
  readonly tone = input<'primary' | 'danger'>('primary');
  readonly open = model(false);
  /** 'wide' for forms with many fields (two columns), 'xl' for a form with a large picker (weeks, calendar). */
  readonly size = input<'normal' | 'wide' | 'xl'>('normal');

  private static count = 0;
  protected readonly titleId = `edu-modal-title-${++ModalComponent.count}`;
  private readonly dialog = viewChild.required<ElementRef<HTMLDialogElement>>('dialog');

  constructor() {
    effect(() => {
      const dialog = this.dialog().nativeElement;
      if (this.open() && !dialog.open) {
        dialog.showModal?.();
      } else if (!this.open() && dialog.open) {
        dialog.close();
      }
    });
  }

  protected onBackdrop(event: MouseEvent): void {
    if (event.target === this.dialog().nativeElement) {
      this.open.set(false);
    }
  }
}

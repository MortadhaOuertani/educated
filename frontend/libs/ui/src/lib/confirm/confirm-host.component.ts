import { Component, computed, inject } from '@angular/core';
import { IconComponent } from '../icon/icon.component';
import { ModalComponent } from '../modal/modal.component';
import { ConfirmService } from './confirm.service';

/** The confirmation pop-up of ConfirmService; the shell draws it once. */
@Component({
  selector: 'edu-confirm-host',
  imports: [ModalComponent, IconComponent],
  templateUrl: './confirm-host.component.html',
})
export class ConfirmHostComponent {
  protected readonly confirm = inject(ConfirmService);
  protected readonly open = computed(() => this.confirm.request() !== null);
}

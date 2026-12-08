import { Component, input } from '@angular/core';
import { RouterLink } from '@angular/router';
import { IconComponent } from '../icon/icon.component';
import {
  MINUTES_LABEL,
  MeetingRow,
  RESPONSE_LABEL,
  STATUS_LABEL,
  minutesTone,
  responseTone,
  statusTone,
  when,
} from './reunions.model';

/** One meeting in a list: its type, title, date, place, state, my answer and its minutes. Opens the meeting. */
@Component({
  selector: 'edu-meeting-line',
  imports: [RouterLink, IconComponent],
  templateUrl: './meeting-line.component.html',
})
export class MeetingLineComponent {
  readonly meeting = input.required<MeetingRow>();
  readonly showOrganizer = input(true);

  protected readonly when = when;
  protected readonly statusTone = statusTone;
  protected readonly responseTone = responseTone;
  protected readonly minutesTone = minutesTone;
  protected readonly statusLabel = STATUS_LABEL;
  protected readonly responseLabel = RESPONSE_LABEL;
  protected readonly minutesLabel = MINUTES_LABEL;
}

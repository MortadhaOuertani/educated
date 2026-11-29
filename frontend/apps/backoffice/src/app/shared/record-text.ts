import { RecordTone } from '@edu/ui';

/** "12 nov. 2026", or an empty text without a date. */
export function day(iso: string | null | undefined): string {
  return iso ? new Date(iso).toLocaleDateString('fr-FR', { day: 'numeric', month: 'short', year: 'numeric' }) : '';
}

/** "12 nov. 2026, 08:30". */
export function dayTime(iso: string | null | undefined): string {
  return iso ? `${day(iso)}, ${hour(iso)}` : '';
}

/** "08:30" from a moment, or from a "08:30:00" time of day. */
export function hour(iso: string | null | undefined): string {
  if (!iso) {
    return '';
  }
  return iso.includes('T')
    ? new Date(iso).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' })
    : iso.slice(0, 5);
}

/** "1 250,500 TND". */
export function money(amount: number | null | undefined): string {
  return amount === null || amount === undefined
    ? ''
    : `${amount.toLocaleString('fr-FR', { minimumFractionDigits: 3, maximumFractionDigits: 3 })} TND`;
}

/** The tone of a "badge-success" class. */
export function toneOfBadge(badge: string | undefined): RecordTone {
  return (badge ?? '').replace(/^badge-?/, '') as RecordTone;
}

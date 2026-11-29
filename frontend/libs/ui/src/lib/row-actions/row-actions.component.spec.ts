import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { RowActionsComponent } from './row-actions.component';

describe('row actions', () => {
  it('keeps an impossible action in place, disabled with its reason, and leaves out a forbidden one', () => {
    TestBed.configureTestingModule({ providers: [provideRouter([])] });
    const fixture = TestBed.createComponent(RowActionsComponent);
    const run = vi.fn();
    fixture.componentRef.setInput('of', 'A-101');
    fixture.componentRef.setInput('actions', [{ kind: 'edit', run }, null, { kind: 'delete', run, off: 'en cours' }]);
    fixture.detectChanges();
    const buttons = [...fixture.nativeElement.querySelectorAll('button')] as HTMLButtonElement[];
    expect(buttons.map((b) => [b.getAttribute('aria-label'), b.disabled])).toEqual([
      ['Modifier : A-101', false],
      ['Supprimer : A-101', true],
    ]);
    expect(buttons[1].title).toBe('Supprimer : en cours');
    buttons.forEach((b) => b.click());
    expect(run).toHaveBeenCalledOnce();
  });
});

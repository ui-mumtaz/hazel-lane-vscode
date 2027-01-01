import { HttpErrorResponse } from '@angular/common/http';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Router } from '@angular/router';
import { Observable, Subject, of, throwError } from 'rxjs';
import { addDays, dayOf } from '../../../shared/order-rules';
import type { SavedOrder } from '../../../shared/order-rules';
import { AuthService } from '../auth.service';
import { OrdersService } from '../orders.service';
import { Admin } from './admin';

function order(number: number, name: string): SavedOrder {
  return {
    number,
    name,
    phone: '555 0100',
    pickupDay: addDays(dayOf(new Date()), 1),
    note: '',
    status: 'new',
    items: [{ productId: 'country-loaf', quantity: 1, cents: 550 }],
  };
}

const ada = order(1, 'Ada');
const bert = order(2, 'Bert');

describe('the admin page stays up to date', () => {
  let answer: () => Observable<SavedOrder[]>;
  let calls: number;
  let fixture: ComponentFixture<Admin>;
  let page: HTMLElement;

  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['setInterval', 'clearInterval'] });
    answer = () => of([ada]);
    calls = 0;
    TestBed.configureTestingModule({
      providers: [
        {
          provide: OrdersService,
          useValue: {
            list: () => (calls++, answer()),
            change: () => of(ada),
            remove: () => of(undefined),
          },
        },
        { provide: AuthService, useValue: { logout: () => of(undefined) } },
      ],
    });
    fixture = TestBed.createComponent(Admin);
    page = fixture.nativeElement;
    fixture.detectChanges();
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  function afterOneMinute(): void {
    vi.advanceTimersByTime(60_000);
    fixture.detectChanges();
  }

  function comeBack(state: DocumentVisibilityState): void {
    vi.spyOn(document, 'visibilityState', 'get').mockReturnValue(state);
    document.dispatchEvent(new Event('visibilitychange'));
    fixture.detectChanges();
  }

  function click(label: string): void {
    const buttons = [...page.querySelectorAll('button')];
    buttons.find((button) => button.textContent!.trim() === label)!.click();
    fixture.detectChanges();
  }

  it('loads the orders again every minute', () => {
    answer = () => of([ada, bert]);
    afterOneMinute();
    expect(page.textContent).toContain('Bert');
  });

  it('loads the orders again when Nora comes back', () => {
    answer = () => of([ada, bert]);
    comeBack('hidden');
    expect(calls).toBe(1);
    comeBack('visible');
    expect(page.textContent).toContain('Bert');
  });

  it('keeps what Nora is typing', () => {
    click('Change');
    const input = page.querySelector<HTMLInputElement>('#country-loaf-1')!;
    input.value = '7';
    input.dispatchEvent(new Event('input'));
    input.focus();

    answer = () => of([ada, bert]);
    afterOneMinute();

    expect(page.textContent).toContain('Bert');
    expect(page.querySelector('#country-loaf-1')).toBe(input);
    expect(input.value).toBe('7');
    expect(document.activeElement).toBe(input);
  });

  it('does not pull Nora back to "Saved" again', () => {
    click('Change');
    click('Save');
    const saved = page.querySelector<HTMLElement>('.saved')!;
    expect(document.activeElement).toBe(saved);
    saved.blur();

    answer = () => of([ada, bert]);
    afterOneMinute();
    TestBed.tick();

    expect(page.textContent).toContain('Bert');
    expect(document.activeElement).not.toBe(saved);
  });

  it('keeps the old list and says that it may be old', () => {
    answer = () => throwError(() => new HttpErrorResponse({ status: 0 }));
    afterOneMinute();
    expect(page.textContent).toContain('Ada');
    expect(page.textContent).toContain('may be old');

    answer = () => of([ada]);
    afterOneMinute();
    expect(page.textContent).not.toContain('may be old');
  });

  it('ignores an answer that is older than a change by Nora', () => {
    const slow = new Subject<SavedOrder[]>();
    answer = () => slow;
    afterOneMinute();
    expect(calls).toBe(2);

    click('Delete');
    click('Yes, delete');
    slow.next([ada]);
    fixture.detectChanges();

    expect(page.textContent).not.toContain('Ada');
  });

  it('does not bring the orders back after logout', () => {
    vi.spyOn(TestBed.inject(Router), 'navigateByUrl').mockResolvedValue(true);
    const slow = new Subject<SavedOrder[]>();
    answer = () => slow;
    afterOneMinute();
    expect(calls).toBe(2);

    click('Log out');
    slow.next([ada]);
    fixture.detectChanges();

    expect(page.textContent).not.toContain('Ada');
  });

  it('stops loading when Nora leaves the page', () => {
    fixture.destroy();
    vi.advanceTimersByTime(180_000);
    comeBack('visible');
    expect(calls).toBe(1);
  });
});

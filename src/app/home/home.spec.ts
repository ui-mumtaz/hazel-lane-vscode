import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { Home } from './home';

async function buttonAt(now: Date): Promise<string> {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(now);
  TestBed.configureTestingModule({ providers: [provideRouter([])] });
  const fixture = TestBed.createComponent(Home);
  await fixture.whenStable();
  return fixture.nativeElement.querySelector('.button').textContent.trim();
}

describe('the order button on the home page', () => {
  afterEach(() => vi.useRealTimers());

  // January 2027: the 2nd is a Saturday, the 5th a Tuesday.
  it('says tomorrow if that is possible', async () => {
    expect(await buttonAt(new Date(2027, 0, 5, 17, 59))).toBe('Order for tomorrow');
  });

  it('names Tuesday on a Saturday, because we are closed on Sunday and Monday', async () => {
    expect(await buttonAt(new Date(2027, 0, 2, 10, 0))).toBe('Order for Tuesday');
  });

  it('names the day after tomorrow from 18:00', async () => {
    expect(await buttonAt(new Date(2027, 0, 5, 18, 0))).toBe('Order for Thursday');
  });
});

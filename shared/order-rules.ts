// Used by the page and by the server. A day is always a text like "2027-01-05".
import closedDates from './closed-dates.json' with { type: 'json' };
import products from './products.json' with { type: 'json' };

export const MAX_PER_PRODUCT = 20;
export const MAX_DAYS_AHEAD = 28;
export const LAST_ORDER_HOUR = 18;
export const MAX_NAME_LENGTH = 80;
export const MAX_NOTE_LENGTH = 300;

export interface OrderItem {
  productId: string;
  quantity: number;
  cents: number;
}

export interface NewOrder {
  name: string;
  phone: string;
  pickupDay: string;
  note: string;
  items: OrderItem[];
}

export const STATUSES = ['new', 'ready', 'collected'] as const;
export type OrderStatus = (typeof STATUSES)[number];

export interface SavedOrder extends NewOrder {
  number: number;
  status: OrderStatus;
}

export interface Confirmation {
  number: number;
  pickupDay: string;
  totalCents: number;
  items: (OrderItem & { name: string })[];
}

/** Keys: name, phone, pickupDay, note, items, and items.<productId> */
export type Errors = Record<string, string>;

export type Result = { ok: true; order: NewOrder } | { ok: false; errors: Errors };

/** The day on the clock of the computer that runs this. */
export function dayOf(date: Date): string {
  const two = (n: number) => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${two(date.getMonth() + 1)}-${two(date.getDate())}`;
}

export function addDays(day: string, count: number): string {
  const date = new Date(`${day}T00:00:00Z`);
  date.setUTCDate(date.getUTCDate() + count);
  return date.toISOString().slice(0, 10);
}

export function formatDay(day: string): string {
  return new Intl.DateTimeFormat('en-GB', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    timeZone: 'UTC',
  }).format(new Date(`${day}T00:00:00Z`));
}

export function isOpenDay(day: string): boolean {
  const weekday = new Date(`${day}T00:00:00Z`).getUTCDay(); // 0 is Sunday, 1 is Monday
  return weekday !== 0 && weekday !== 1 && !closedDates.includes(day);
}

/** Orders for a day close at 18:00 the day before. */
function firstPossibleDay(now: Date): string {
  return addDays(dayOf(now), now.getHours() < LAST_ORDER_HOUR ? 1 : 2);
}

export function pickupDays(now: Date): string[] {
  const days: string[] = [];
  const last = addDays(dayOf(now), MAX_DAYS_AHEAD);
  for (let day = firstPossibleDay(now); day <= last; day = addDays(day, 1)) {
    if (isOpenDay(day)) days.push(day);
  }
  return days;
}

export function totalCents(items: readonly { quantity: number; cents: number }[]): number {
  return items.reduce((sum, item) => sum + item.quantity * item.cents, 0);
}

function asObject(value: unknown): Record<string, unknown> {
  return typeof value === 'object' && value !== null ? (value as Record<string, unknown>) : {};
}

function asText(value: unknown): string {
  return typeof value === 'string' ? value.trim() : '';
}

function pickupError(day: string, now: Date): string {
  if (!day) return 'Please choose a pickup day.';
  if (pickupDays(now).includes(day)) return '';
  const valid = /^\d{4}-\d{2}-\d{2}$/.test(day) && !Number.isNaN(Date.parse(`${day}T00:00:00Z`));
  if (!valid) return 'Please choose a pickup day.';
  if (day < firstPossibleDay(now)) {
    return 'It is too late to order for this day. Orders close at 18:00 the day before.';
  }
  if (day > addDays(dayOf(now), MAX_DAYS_AHEAD)) {
    return `You can order at most ${MAX_DAYS_AHEAD} days ahead.`;
  }
  return 'We are closed on this day. Please choose another day.';
}

/**
 * Checks an order that may come from anybody. Prices are taken from products.json,
 * never from the input.
 */
export function checkOrder(input: unknown, now: Date): Result {
  const data = asObject(input);
  const errors: Errors = {};

  const name = asText(data['name']);
  if (!name) errors['name'] = 'Please type your name.';
  else if (name.length > MAX_NAME_LENGTH) {
    errors['name'] = `Please use at most ${MAX_NAME_LENGTH} letters.`;
  }

  const phone = asText(data['phone']);
  const digits = phone.replace(/\D/g, '').length;
  if (!phone) errors['phone'] = 'Please type your phone number.';
  else if (!/^\+?[\d ()/.-]+$/.test(phone) || digits < 7 || digits > 15 || phone.length > 30) {
    errors['phone'] = 'Please type a phone number with at least 7 digits, for example 555 0142.';
  }

  const pickupDay = asText(data['pickupDay']);
  const dayError = pickupError(pickupDay, now);
  if (dayError) errors['pickupDay'] = dayError;

  const note = asText(data['note']);
  if (data['note'] !== undefined && typeof data['note'] !== 'string') {
    errors['note'] = 'The note must be text.';
  } else if (note.length > MAX_NOTE_LENGTH) {
    errors['note'] = `Please use at most ${MAX_NOTE_LENGTH} letters.`;
  }

  const items = checkItems(data['items'], errors);

  return Object.keys(errors).length
    ? { ok: false, errors }
    : { ok: true, order: { name, phone, pickupDay, note, items } };
}

/**
 * Writes what is wrong into errors. Every item gets the price of today.
 * hasOthers: the order has products besides these, so the list may be empty.
 */
function checkItems(input: unknown, errors: Errors, hasOthers = false): OrderItem[] {
  const items: OrderItem[] = [];
  const seen = new Set<string>();
  const list: unknown[] = Array.isArray(input) ? input : [];
  for (const entry of list) {
    const { productId, quantity } = asObject(entry);
    const product = products.find((p) => p.id === productId);
    if (!product || seen.has(product.id)) {
      errors['items'] = 'Something is wrong with the products. Please load the page again.';
      continue;
    }
    seen.add(product.id);
    if (
      typeof quantity !== 'number' ||
      !Number.isInteger(quantity) ||
      quantity < 0 ||
      quantity > MAX_PER_PRODUCT
    ) {
      errors[`items.${product.id}`] = `Please type a whole number from 0 to ${MAX_PER_PRODUCT}.`;
    } else if (quantity > 0) {
      items.push({ productId: product.id, quantity, cents: product.cents });
    }
  }
  const badQuantity = Object.keys(errors).some((key) => key.startsWith('items.'));
  if (!items.length && !hasOthers && !badQuantity) {
    errors['items'] ??= 'Please choose at least one product.';
  }
  return items;
}

export type Change = { status: OrderStatus } | { pickupDay: string; items: OrderItem[] };

export type ChangeResult = { ok: true; change: Change } | { ok: false; errors: Errors };

/**
 * Checks what Nora wants to change: either the status, or pickup day and products.
 * A day that stays the same is always allowed, so today's orders can still be corrected.
 * A product that was already ordered keeps its price.
 * A product that is no longer on the menu stays in the order as it is.
 */
export function checkChange(input: unknown, current: SavedOrder, now: Date): ChangeResult {
  const data = asObject(input);

  if (data['status'] !== undefined) {
    const status = STATUSES.find((s) => s === data['status']);
    return status && data['pickupDay'] === undefined && data['items'] === undefined
      ? { ok: true, change: { status } }
      : { ok: false, errors: { status: 'Please choose new, ready or collected.' } };
  }

  const errors: Errors = {};
  const pickupDay = asText(data['pickupDay']);
  const dayError = pickupDay === current.pickupDay ? '' : pickupError(pickupDay, now);
  if (dayError) errors['pickupDay'] = dayError;

  const offMenu = current.items.filter((old) => !products.some((p) => p.id === old.productId));
  const items = checkItems(data['items'], errors, offMenu.length > 0).map((item) => ({
    ...item,
    cents: current.items.find((old) => old.productId === item.productId)?.cents ?? item.cents,
  }));

  return Object.keys(errors).length
    ? { ok: false, errors }
    : { ok: true, change: { pickupDay, items: [...items, ...offMenu] } };
}

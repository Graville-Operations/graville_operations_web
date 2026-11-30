import type { ModeOfTransport } from '@/types/transport';

/**
 * One consistent label for a vehicle: "<number plate> · <category>".
 * A vehicle has no name of its own (its `name` is just the category), so the
 * plate leads and the category is added once — never repeated, never missing.
 */
export function transportLabel(t: Pick<ModeOfTransport, 'name' | 'number_plate' | 'category_name'>): string {
  const plate = (t.number_plate ?? '').trim();
  const category = (t.category_name ?? t.name ?? '').trim();
  const parts = [plate, category].filter(Boolean);
  const unique = parts.filter((p, i) => parts.findIndex((q) => q.toLowerCase() === p.toLowerCase()) === i);
  return unique.join(' · ') || 'Unnamed vehicle';
}

import { tr, type Locale } from './tr';

export { tr, type Locale };

/** Replaces {placeholders} in a template. */
export function format(template: string, params: Record<string, string | number> = {}): string {
  return template.replace(/\{(\w+)\}/g, (m, k: string) => (k in params ? String(params[k]) : m));
}

/** Translates an error id into Turkish (falls back to the id). */
export function errorText(code: string): string {
  return tr.errors[code] ?? code;
}

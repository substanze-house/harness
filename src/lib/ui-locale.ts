import copy from './ui-copy.json';
export type UiLanguage = 'es' | 'en';
let language: UiLanguage = 'es';
try { const saved = JSON.parse(localStorage.getItem('substanze-settings') || localStorage.getItem('mavis-settings') || '{}'); language = saved.state?.lang === 'en' ? 'en' : 'es'; } catch { /* Spanish is the default. */ }
export function setUiLanguage(next: UiLanguage) { language = next; }
export function currentUiLanguage(): UiLanguage { return language; }
/** Exact static interface copy only. Never translate user-authored content. */
export function uiText(text: string, lang: UiLanguage = language): string {
 const dictionary = copy as Record<string, string[]>;
 const exact = Object.hasOwn(dictionary, text);
 const pair = exact ? dictionary[text] : Object.hasOwn(dictionary, text.trim()) ? dictionary[text.trim()] : undefined;
 if (!pair) return text;
 const result = pair[lang === 'es' ? 0 : 1];
 if (exact) return result;
 return text.replace(text.trim(), result);
}
export function uiFormat(pattern: string, values: (string | number)[], lang: UiLanguage = language): string {
 return uiText(pattern, lang).replace(/\{(\d+)\}/g, (_, index: string) => String(values[Number(index)] ?? ''));
}

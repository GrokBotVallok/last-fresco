import type { I18nTree } from './schemas';

export function t(tree: I18nTree, key: string, vars?: Record<string, string | number>): string {
  const parts = key.split('.');
  let cur: string | I18nTree | undefined = tree;
  for (const part of parts) {
    if (cur == null || typeof cur === 'string') return key;
    cur = cur[part];
  }
  if (typeof cur !== 'string') return key;
  if (!vars) return cur;
  return cur.replace(/\{(\w+)\}/g, (_all, name: string) => {
    const value = vars[name];
    return value == null ? `{${name}}` : String(value);
  });
}

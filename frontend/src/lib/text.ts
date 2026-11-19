// Text helpers without dependencies (safe to import from every lib module).

/** The one name key for matching foods: lowercase, accents removed, inner spaces collapsed, trimmed. */
export function normName(s: string | null | undefined): string {
  return (s ?? '').toLowerCase().normalize('NFKD').replace(/[̀-ͯ]/g, '').replace(/\s+/g, ' ').trim()
}

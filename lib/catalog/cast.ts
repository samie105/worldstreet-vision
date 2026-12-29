/**
 * A cast credit is stored as one line, "Name" or "Name as Character", so older
 * films (plain names) and enriched ones keep working unchanged.
 */
export interface CastMember {
  name: string
  role: string
}

export const MAX_CAST = 100

export function parseCastMember(line: string): CastMember {
  const m = /^(.+?)\s+as\s+(.+)$/i.exec(line.trim())
  return m ? { name: m[1].trim(), role: m[2].trim() } : { name: line.trim(), role: "" }
}

export function formatCastMember({ name, role }: CastMember): string {
  return role.trim() ? `${name.trim()} as ${role.trim()}` : name.trim()
}

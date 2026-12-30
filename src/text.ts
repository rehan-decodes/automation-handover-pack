export const quote = (name: string) => `"${name}"`;

export function join(parts: string[], word = 'and'): string {
  return parts.length < 2 ? (parts[0] ?? '') : `${parts.slice(0, -1).join(', ')} ${word} ${parts.at(-1)}`;
}

/** `"A", "B" and 3 more` keeps one page one page. */
export function names(list: string[], most = 6): string {
  const unique = [...new Set(list)];
  if (unique.length <= most) return join(unique.map(quote));
  return `${unique.slice(0, most - 1).map(quote).join(', ')} and ${unique.length - most + 1} more`;
}

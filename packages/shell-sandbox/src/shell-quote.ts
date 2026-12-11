/** Quote a path/command for safe single-shell-word embedding (POSIX). */
export function shellQuote(s: string): string {
  return `'${s.replace(/'/g, `'\\''`)}'`;
}

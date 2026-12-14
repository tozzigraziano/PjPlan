/** Cartelle consentite: una per riga nella textarea, senza righe vuote né doppioni. */
export function rootsFromText(text: string): string[] {
  const roots: string[] = [];
  for (const line of text.split(/\r?\n/)) {
    const root = line.trim();
    if (root && !roots.includes(root)) roots.push(root);
  }
  return roots;
}

export const rootsToText = (roots: readonly string[]): string => roots.join('\n');

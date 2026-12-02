// Sorgenti della guida in inglese (un file Markdown per sezione): caricati insieme in un solo chunk.
const files = import.meta.glob('./en/*.md', { query: '?raw', import: 'default', eager: true }) as Record<string, string>;
export default files;

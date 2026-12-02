// Sorgenti della guida in italiano (un file Markdown per sezione): caricati insieme in un solo chunk.
const files = import.meta.glob('./it/*.md', { query: '?raw', import: 'default', eager: true }) as Record<string, string>;
export default files;

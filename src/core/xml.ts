/** Makes any value safe as text or as an attribute of HTML, SVG and XML. */
export function escapeXml(value: unknown): string {
  return String(value).replace(/[&<>"']/g, character => `&#${character.charCodeAt(0)};`);
}

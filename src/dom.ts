export const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;

/** Text only ever goes in as text, so nothing in a file can become part of the page. */
export function el<K extends keyof HTMLElementTagNameMap>(tag: K, props: Partial<HTMLElementTagNameMap[K]> & { cls?: string } = {}, ...children: (Node | string)[]): HTMLElementTagNameMap[K] {
  const { cls, ...rest } = props;
  const node = Object.assign(document.createElement(tag), rest);
  if (cls) node.className = cls;
  node.append(...children);
  return node;
}
/** A name from the file. Keeps right-to-left names from turning the sentence around. */
export const named = (text: string) => el('bdi', {}, text);

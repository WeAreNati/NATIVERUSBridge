// Tiny DOM builder. Text is always set with textContent, never innerHTML, so nothing a
// user or a wallet supplies can inject markup.

type Child = Node | string | null | undefined | false;
type Attrs = Record<string, string | boolean | undefined | ((event: Event) => void)>;

export const h = <K extends keyof HTMLElementTagNameMap>(
  tag: K,
  attrs: Attrs = {},
  ...children: Child[]
): HTMLElementTagNameMap[K] => {
  const element = document.createElement(tag);
  for (const [key, value] of Object.entries(attrs)) {
    if (value === undefined || value === false) continue;
    if (typeof value === 'function') element.addEventListener(key.replace(/^on/, '').toLowerCase(), value);
    else if (value === true) element.setAttribute(key, '');
    else element.setAttribute(key, value);
  }
  for (const child of children) {
    if (child === null || child === undefined || child === false) continue;
    element.append(typeof child === 'string' ? document.createTextNode(child) : child);
  }
  return element;
};

export const shortAddress = (address: string): string => `${address.slice(0, 6)}…${address.slice(-4)}`;

/** An address shown in full, monospace, with a copy button. */
export const addressCode = (address: string): HTMLElement => {
  const button = h('button', { type: 'button', class: 'copy', 'aria-label': `Copy ${address}` }, 'Copy');
  button.addEventListener('click', () => {
    navigator.clipboard?.writeText(address).then(
      () => { button.textContent = 'Copied'; setTimeout(() => { button.textContent = 'Copy'; }, 1500); },
      () => { button.textContent = 'Select it'; }
    );
  });
  return h('span', { class: 'addr' }, h('code', {}, address), button);
};

export const externalLink = (href: string, text: string): HTMLAnchorElement => (
  h('a', { href, target: '_blank', rel: 'noopener noreferrer' }, text)
);

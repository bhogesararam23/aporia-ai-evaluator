import { html, type Html } from './html.ts';

export interface Paging {
  /** 1-based. */
  readonly page: number;
  readonly pages: number;
  readonly offset: number;
  readonly size: number;
  readonly total: number;
}

/** Reads a page number from the address. Anything unusable or out of range becomes the nearest real page. */
export function pageOf(raw: string | null, total: number, size: number): Paging {
  const pages = Math.max(1, Math.ceil(total / size));
  const requested = raw !== null && /^\d{1,9}$/.test(raw) ? Number(raw) : 1;
  const page = Math.min(Math.max(requested, 1), pages);
  return { page, pages, offset: (page - 1) * size, size, total };
}

export function pagination(paging: Paging, href: (page: number) => string): Html {
  const { page, pages, offset, size, total } = paging;
  if (total === 0) {
    return html``;
  }
  const summary = `${String(offset + 1)}–${String(Math.min(offset + size, total))} of ${String(total)}`;
  return pages === 1
    ? html`<p class="small muted">Showing ${summary}.</p>`
    : html`
        <nav class="pagination" aria-label="Pages">
          <span>Showing ${summary}</span>
          ${page > 1 ? html`<a rel="prev" href="${href(page - 1)}">Newer</a>` : ''}
          <span>Page ${page} of ${pages}</span>
          ${page < pages ? html`<a rel="next" href="${href(page + 1)}">Older</a>` : ''}
        </nav>
      `;
}

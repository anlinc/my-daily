import { marked } from 'marked';
import DOMPurify from 'dompurify';

export function renderMarkdown(source) {
  const html = marked.parse(source, { gfm: true, breaks: true, async: false });
  const fragment = DOMPurify.sanitize(html, {
    ALLOWED_TAGS: ['p', 'br', 'strong', 'b', 'em', 'i', 'del', 's', 'h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'ul', 'ol', 'li', 'a', 'blockquote', 'pre', 'code', 'hr', 'table', 'thead', 'tbody', 'tr', 'th', 'td', 'input'],
    ALLOWED_ATTR: ['href', 'title', 'start', 'checked', 'disabled', 'type', 'align'],
    ALLOW_DATA_ATTR: false,
    RETURN_DOM_FRAGMENT: true,
  });
  for (const link of fragment.querySelectorAll('a[href]')) {
    let url;
    try { url = new URL(link.getAttribute('href'), 'https://local.invalid'); }
    catch { link.removeAttribute('href'); continue; }
    if (!['http:', 'https:', 'mailto:'].includes(url.protocol)) {
      link.removeAttribute('href');
      continue;
    }
    link.target = '_blank';
    link.rel = 'noopener noreferrer';
  }
  for (const checkbox of fragment.querySelectorAll('input')) {
    checkbox.type = 'checkbox';
    checkbox.disabled = true;
  }
  return fragment;
}

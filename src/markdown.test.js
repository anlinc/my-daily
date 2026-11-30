import { expect, test } from 'vitest';
import { renderMarkdown } from './markdown.js';

test('renders Markdown formatting, links, tables and disabled checklists', () => {
  const result = renderMarkdown('# Notes\n\n**Bold** and *italic*\n\n[PR](https://github.com/anlinc/my-daily)\n\n- [x] Reviewed\n\n| Task | State |\n| --- | --- |\n| Build | Ready |\n\n```js\nconst done = true;\n```');
  for (const tag of ['h1', 'strong', 'em', 'a', 'table', 'pre', 'code']) expect(result.querySelector(tag)).not.toBeNull();
  expect(result.querySelector('input').disabled).toBe(true);
  expect(result.querySelector('input').checked).toBe(true);
  expect(result.querySelector('a').getAttribute('rel')).toBe('noopener noreferrer');
});
test('removes scripts, embedded content, remote images and unsafe links', () => {
  const result = renderMarkdown('<script>alert(1)</script><iframe src="https://example.com"></iframe><img src="https://example.com/image"><a href="javascript:alert(1)">unsafe</a>');
  expect(result.querySelector('script, iframe, img')).toBeNull();
  expect(result.querySelector('a').hasAttribute('href')).toBe(false);
});
test('handles malformed links without breaking the preview', () => {
  expect(() => renderMarkdown('[broken](http://)')).not.toThrow();
  expect(renderMarkdown('[broken](http://)').querySelector('a').hasAttribute('href')).toBe(false);
});

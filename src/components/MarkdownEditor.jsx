import { useLayoutEffect, useRef, useState } from 'react';
import { renderMarkdown } from '../markdown.js';

export function MarkdownEditor({ value, onChange }) {
  const [view, setView] = useState('markdown');
  const previewRef = useRef(null);
  const writeRef = useRef(null);
  const readRef = useRef(null);
  const preview = view === 'preview';
  useLayoutEffect(() => {
    if (!preview) return;
    if (value.trim()) previewRef.current.replaceChildren(renderMarkdown(value));
    else previewRef.current.textContent = 'No description.';
  }, [preview, value]);
  function onKeyDown(event) {
    if (!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key)) return;
    event.preventDefault();
    const nextPreview = event.key === 'End' || (event.key !== 'Home' && !preview);
    setView(nextPreview ? 'preview' : 'markdown');
    (nextPreview ? readRef : writeRef).current.focus();
  }
  return <div className="description-field">
    <div className="description-heading"><label htmlFor="task-description">Description</label>
      <div className="description-tabs" id="description-tabs" role="tablist" aria-label="Description view" onKeyDown={onKeyDown}>
        <button ref={writeRef} type="button" id="description-write" role="tab" aria-selected={!preview} aria-controls="description-source" tabIndex={preview ? -1 : 0} onClick={() => setView('markdown')}>Markdown</button>
        <button ref={readRef} type="button" id="description-read" role="tab" aria-selected={preview} aria-controls="description-preview" tabIndex={preview ? 0 : -1} onClick={() => setView('preview')}>Preview</button>
      </div>
    </div>
    <div id="description-source" role="tabpanel" aria-labelledby="description-write" hidden={preview}>
      <textarea id="task-description" name="description" rows={3} maxLength={5000} placeholder="Description (Markdown supported)" value={value} onChange={event => onChange(event.target.value)} />
    </div>
    <div ref={previewRef} className="markdown-body" id="description-preview" role="tabpanel" aria-labelledby="description-read" tabIndex={0} hidden={!preview} />
  </div>;
}

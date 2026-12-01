import { useState } from 'react';
import { LINK_TYPES, validateLink } from '../model.js';
import { Icon } from './Icon.jsx';

export function TaskLinksEditor({ links, onChange }) {
  const [draft, setDraft] = useState(null);
  const [editing, setEditing] = useState(null);
  const [error, setError] = useState('');
  function open(index = null) {
    setEditing(index);
    setDraft(index === null ? { type: 'github', label: '', url: '' } : { ...links[index] });
    setError('');
  }
  function update(key, value) { setDraft(previous => ({ ...previous, [key]: value })); setError(''); }
  function apply() {
    try {
      const link = validateLink(draft);
      onChange(editing === null ? [...links, link] : links.map((value, index) => index === editing ? link : value));
      setDraft(null); setError('');
    } catch (failure) { setError(failure.message); }
  }
  return <fieldset className="task-link-fields">
    <legend>Links</legend>
    {links.length > 0 && <ul className="editor-link-list" aria-label="Task links">
      {links.map((link, index) => <li key={index}>
        <a href={link.url} target="_blank" rel="noopener noreferrer" title={link.url}><Icon name={link.type} /><span>{link.label}</span></a>
        <button type="button" className="button secondary" disabled={Boolean(draft)} aria-label={`Edit link ${link.label}`} onClick={() => open(index)}>Edit</button>
        <button type="button" className="icon-button" disabled={Boolean(draft)} aria-label={`Remove link ${link.label}`} onClick={() => onChange(links.filter((_, item) => item !== index))}>×</button>
      </li>)}
    </ul>}
    {draft ? <div className="link-composer" onKeyDown={event => { if (event.key === 'Enter' && event.target.tagName === 'INPUT' && !event.nativeEvent.isComposing) { event.preventDefault(); apply(); } }}>
      <div className="form-row">
        <label>Link category<select value={draft.type} onChange={event => update('type', event.target.value)}>{LINK_TYPES.map(({ id, label }) => <option key={id} value={id}>{label}</option>)}</select></label>
        <label>Link label<input autoFocus value={draft.label} maxLength={80} placeholder={LINK_TYPES.find(({ id }) => id === draft.type).label} onChange={event => update('label', event.target.value)} /></label>
      </div>
      <label>Link URL<input type="url" value={draft.url} maxLength={2048} placeholder={LINK_TYPES.find(({ id }) => id === draft.type).placeholder} onChange={event => update('url', event.target.value)} /></label>
      {error && <p className="form-error" role="alert">{error}</p>}
      <div className="link-composer-actions">
        <button type="button" className="button secondary" onClick={() => { setDraft(null); setError(''); }}>Cancel link</button>
        <button type="button" className="button primary" disabled={!draft.url.trim() || (editing === null && links.length >= 20)} onClick={apply}>{editing === null ? 'Add link' : 'Update link'}</button>
      </div>
    </div> : <button type="button" className="button secondary add-link" disabled={links.length >= 20} onClick={() => open()}>+link</button>}
  </fieldset>;
}

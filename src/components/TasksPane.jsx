import { useState } from 'react';
import { STATUSES, groupTasksByTag } from '../model.js';
import { Icon } from './Icon.jsx';
import { TaskCard } from './TaskCard.jsx';

export function TasksPane({ tasks, allTaskCount, cardProps, collapsed, onToggle, collapsedGroups, onToggleGroup, onClear, toggleRef }) {
  const [statusCollapse, setStatusCollapse] = useState(() => new Map());
  function toggleStatus(key, initial) {
    setStatusCollapse(previous => { const next = new Map(previous); next.set(key, !(previous.get(key) ?? initial)); return next; });
  }
  const label = collapsed ? 'Expand Tasks' : 'Collapse Tasks';
  return <section className="pane tasks-pane" id="tasks-pane" aria-labelledby="tasks-title">
    <header className="pane-heading">
      <div className="pane-title"><span className="pane-icon"><Icon name="list" /></span><h2 id="tasks-title">Tasks</h2></div>
      <div className="task-heading-actions"><span className="count" id="task-count">{tasks.length} task{tasks.length === 1 ? '' : 's'}</span><button type="button" className="button danger clear-all" id="clear-all" disabled={cardProps.readOnly || allTaskCount === 0} onClick={onClear}>Clear all</button></div>
      <button ref={toggleRef} type="button" className="icon-button pane-toggle" id="toggle-tasks" aria-label={label} title={label} aria-expanded={!collapsed} aria-controls="task-groups" onClick={onToggle}>
        <svg className="folder-tab-shape" viewBox="0 0 64 176" preserveAspectRatio="none" aria-hidden="true"><path d="M63 1H22C14 1 9 6 9 14v10L1 34v126c0 9 6 15 15 15h47Z" /></svg>
        <svg className="toggle-chevron" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="m9 5 7 7-7 7" /></svg>
      </button>
    </header>
    <div id="task-groups" hidden={collapsed}>{STATUSES.map(status => {
      const items = tasks.filter(task => task.status === status.id);
      const statusCollapsed = statusCollapse.get(status.id) ?? !items.length;
      const statusId = `status-${status.id}`;
      const { active, ...events } = cardProps.drag.zone({ status: status.id });
      return <section key={status.id} className={`status-group ${status.id}${statusCollapsed ? ' is-collapsed' : ''}${active ? ' drag-over' : ''}`} data-status={status.id} aria-label={`${status.label} tasks`} {...events}>
        <header className="status-heading"><h3><button className="group-toggle" type="button" aria-expanded={!statusCollapsed} aria-controls={statusId} onClick={() => toggleStatus(status.id, !items.length)}>
          <span className="status-dot" /><span>{status.label}</span><span className="group-count">{items.length}</span><svg className="group-chevron" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden="true"><path d="m4 6 4 4 4-4" /></svg>
        </button></h3></header>
        <div className="status-tags" id={statusId} hidden={statusCollapsed}>
          {items.length ? groupTasksByTag(items).map((group, index) => {
            const collapseKey = JSON.stringify([status.id, group.key]);
            const groupCollapsed = collapsedGroups.has(collapseKey);
            const listId = `${statusId}-tag-${index}`;
            const { active: tagActive, ...tagEvents } = cardProps.drag.zone({ status: status.id, tag: group.key === 'untagged' ? null : group.label });
            return <section key={group.key} className={`tag-group${groupCollapsed ? ' is-collapsed' : ''}${tagActive ? ' drag-over' : ''}`} data-tag-group={group.key} aria-label={`${status.label}: ${group.label}`} {...tagEvents}>
              <header className="group-heading"><h4><button className="group-toggle" type="button" aria-expanded={!groupCollapsed} aria-controls={listId} onClick={() => onToggleGroup(collapseKey)}>
                <Icon name="tag" /><span className="tag-group-label">{group.label}</span><span className="group-count">{group.tasks.length}</span><svg className="group-chevron" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden="true"><path d="m4 6 4 4 4-4" /></svg>
              </button></h4></header>
              <div className="group-tasks" id={listId} tabIndex={0} role="region" aria-label={`${status.label}: ${group.label} task list`} hidden={groupCollapsed}>
                {group.tasks.map(task => <TaskCard key={task.id} task={task} {...cardProps} />)}
              </div>
            </section>;
          }) : <p className="empty-group">No tasks</p>}
        </div>
      </section>;
    })}</div>
  </section>;
}

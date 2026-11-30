import { STATUSES } from '../model.js';
import { Icon } from './Icon.jsx';
import { TaskCard } from './TaskCard.jsx';

export function TasksPane({ tasks, allTaskCount, cardProps, collapsed, onToggle, collapsedGroups, onToggleGroup, onClear, toggleRef }) {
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
      const items = tasks.filter(task => task.status === status.id).sort((a, b) => a.priority - b.priority);
      const groupCollapsed = collapsedGroups.has(status.id);
      const { active, ...events } = cardProps.drag.zone({ status: status.id });
      return <section key={status.id} className={`status-group ${status.id}${groupCollapsed ? ' is-collapsed' : ''}${active ? ' drag-over' : ''}`} data-status={status.id} aria-label={`${status.label} tasks`} {...events}>
        <header className="group-heading"><h3><button className="group-toggle" type="button" data-toggle-status={status.id} aria-expanded={!groupCollapsed} aria-controls={`group-${status.id}`} onClick={() => onToggleGroup(status.id)}>
          <span className="status-dot" /><span>{status.label}</span><span className="group-count">{items.length}</span><svg className="group-chevron" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden="true"><path d="m4 6 4 4 4-4" /></svg>
        </button></h3></header>
        <div className="group-tasks" id={`group-${status.id}`} tabIndex={0} role="region" aria-label={`${status.label} task list`} hidden={groupCollapsed}>
          {items.length ? items.map(task => <TaskCard key={task.id} task={task} {...cardProps} />) : <p className="empty-group">No tasks</p>}
        </div>
      </section>;
    })}</div>
  </section>;
}

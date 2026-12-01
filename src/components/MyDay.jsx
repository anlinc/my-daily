import { PERIODS } from '../model.js';
import { Icon } from './Icon.jsx';
import { TaskCard } from './TaskCard.jsx';

function DaySection({ period, tasks, cardProps }) {
  const { active, ...events } = cardProps.drag.zone({ period: period.id });
  return <section className={`day-slot ${period.id}${active ? ' drag-over' : ''}`} data-period={period.id} aria-label={`${period.label} schedule`} {...events}>
    <header className="slot-heading"><span className="slot-icon"><Icon name={period.icon} /></span><h3>{period.label}</h3><span className="slot-count">{tasks.length ? `${tasks.length} task${tasks.length === 1 ? '' : 's'}` : ''}</span></header>
    <div className="slot-tasks">{tasks.length ? tasks.map(task => <TaskCard key={task.id} task={task} scheduled {...cardProps} />) : <div className="drop-placeholder"><span><Icon name="plus" /></span><p>Drop tasks here</p></div>}</div>
  </section>;
}

export function MyDay({ tasks, cardProps, onImportYesterday, importMessage }) {
  const done = tasks.filter(task => task.status === 'done').length;
  const allDay = PERIODS.find(period => period.id === 'all-day');
  const periods = PERIODS.filter(period => period.id !== 'all-day');
  const section = period => <DaySection period={period} tasks={tasks.filter(task => task.schedule.period === period.id).sort((a, b) => a.priority - b.priority)} cardProps={cardProps} />;
  return <section className="pane day-pane" aria-labelledby="day-title">
    <header className="pane-heading"><div className="pane-title"><span className="pane-icon"><Icon name="sun" /></span><h2 id="day-title">My Day</h2></div><div className="day-heading-actions"><span className="count" id="day-count">{tasks.length} planned</span><button type="button" className="button secondary import-yesterday" disabled={cardProps.readOnly} onClick={onImportYesterday}>Import yesterday</button></div></header>
    {importMessage && <p className="field-hint day-import-message">{importMessage}</p>}
    <div className="progress-label"><span id="progress-label">Completed</span><span id="progress-count">{done} / {tasks.length}</span></div>
    <progress id="day-progress" max={tasks.length || 1} value={done} aria-label="Scheduled tasks completed" />
    <div id="schedule"><div className="day-layout">{section(allDay)}<div className="day-periods">{periods.map((period, index) => <div key={period.id}>
      {index > 0 && <div className="break"><span />{index === 1 ? 'Lunch' : 'Dinner'}<span /></div>}{section(period)}
    </div>)}</div></div></div>
    <p className="day-tip"><Icon name="drag" /> Drag tasks here to schedule. Use × to remove.</p>
  </section>;
}

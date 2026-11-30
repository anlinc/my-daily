import { useLayoutEffect, useRef } from 'react';
import flatpickr from 'flatpickr';

// Flatpickr owns the DOM inside this host; React owns its value and lifecycle.
export function DatePicker({ value, onChange }) {
  const hostRef = useRef(null);
  const pickerRef = useRef(null);
  const onChangeRef = useRef(onChange);
  const valueRef = useRef(value);
  onChangeRef.current = onChange;
  valueRef.current = value;

  useLayoutEffect(() => {
    const host = hostRef.current;
    const input = document.createElement('input');
    Object.assign(input, { type: 'text', id: 'due-date', name: 'dueDate', placeholder: 'Select date', autocomplete: 'off' });
    host.appendChild(input);
    let picker;
    function position() {
      if (!picker?.isOpen) return;
      const anchor = picker.altInput.getBoundingClientRect();
      const calendar = picker.calendarContainer;
      const bounds = calendar.getBoundingClientRect();
      const gutter = 8;
      const left = Math.max(gutter, Math.min(anchor.left, document.documentElement.clientWidth - bounds.width - gutter));
      const below = anchor.bottom + 6;
      const above = anchor.top - bounds.height - 6;
      const top = below + bounds.height <= window.innerHeight - gutter ? below : above >= gutter ? above : Math.max(gutter, window.innerHeight - bounds.height - gutter);
      calendar.style.left = `${left}px`;
      calendar.style.top = `${top}px`;
    }
    picker = flatpickr(input, {
      dateFormat: 'Y-m-d', altInput: true, altFormat: 'M j, Y', ariaDateFormat: 'F j, Y',
      disableMobile: true, animate: false, static: true, monthSelectorType: 'static',
      onChange: (_, date) => onChangeRef.current(date),
      onOpen: () => { picker.altInput.setAttribute('aria-expanded', 'true'); position(); },
      onClose: () => picker.altInput.setAttribute('aria-expanded', 'false'),
      onMonthChange: position, onYearChange: position,
    });
    pickerRef.current = picker;
    picker.altInput.id = 'due-date-display';
    picker.altInput.setAttribute('aria-haspopup', 'dialog');
    picker.altInput.setAttribute('aria-expanded', 'false');
    picker.altInput.setAttribute('aria-controls', 'due-date-calendar');
    Object.assign(picker.calendarContainer, { id: 'due-date-calendar' });
    picker.calendarContainer.setAttribute('role', 'dialog');
    picker.calendarContainer.setAttribute('aria-label', 'Choose due date');
    picker.altInput.addEventListener('keydown', event => {
      if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); picker.open(); }
    });
    for (const [selector, label, step] of [['.flatpickr-prev-month', 'Previous month', -1], ['.flatpickr-next-month', 'Next month', 1]]) {
      const control = picker.calendarContainer.querySelector(selector);
      control.setAttribute('role', 'button');
      control.setAttribute('aria-label', label);
      control.tabIndex = 0;
      control.addEventListener('keydown', event => {
        if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); picker.changeMonth(step); }
      });
    }
    const actions = document.createElement('div');
    actions.className = 'calendar-actions';
    for (const label of ['Today', 'Clear']) {
      const button = document.createElement('button');
      button.type = 'button';
      button.textContent = label;
      button.addEventListener('click', () => {
        if (label === 'Today') picker.setDate(new Date(), true);
        else picker.clear();
        picker.altInput.focus();
        picker.close();
      });
      actions.appendChild(button);
    }
    picker.calendarContainer.appendChild(actions);
    picker.setDate(valueRef.current || '', false);
    const dialog = host.closest('dialog');
    window.addEventListener('resize', position);
    window.addEventListener('scroll', position, { passive: true });
    dialog?.addEventListener('scroll', position, { passive: true });
    return () => {
      window.removeEventListener('resize', position);
      window.removeEventListener('scroll', position);
      dialog?.removeEventListener('scroll', position);
      picker.destroy();
      pickerRef.current = null;
      host.replaceChildren();
    };
  }, []);

  useLayoutEffect(() => { pickerRef.current?.setDate(value || '', false); }, [value]);
  return <div className="due-date-field"><label htmlFor="due-date-display">Due date</label><div ref={hostRef} /></div>;
}

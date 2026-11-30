const paths = {
  tag: <><path d="M20 13 12 21 3 12V3h9l8 8a1.4 1.4 0 0 1 0 2Z" /><circle cx="7.5" cy="7.5" r="1" /></>,
  github: <path d="M9 19c-4.3 1.3-4.3-2.2-6-2.7m12 5v-3.5a3 3 0 0 0-.8-2.3c2.7-.3 5.5-1.3 5.5-6A4.7 4.7 0 0 0 18.4 6a4.3 4.3 0 0 0-.1-3.5s-1-.3-3.6 1.3a12.3 12.3 0 0 0-6.4 0C5.7 2.2 4.7 2.5 4.7 2.5A4.3 4.3 0 0 0 4.6 6a4.7 4.7 0 0 0-1.3 3.5c0 4.7 2.8 5.7 5.5 6A3 3 0 0 0 8 17.8v3.5" />,
  confluence: <><path d="m4 5 4-2 3 5c2 3 4 4 8 2l2 4c-7 4-11 1-14-4Z" fill="currentColor" stroke="none" /><path d="m20 19-4 2-3-5c-2-3-4-4-8-2l-2-4c7-4 11-1 14 4Z" fill="currentColor" stroke="none" /></>,
  other: <><path d="m10 13 4-4M8 16l-1 1a4.2 4.2 0 0 1-6-6l4-4a4.2 4.2 0 0 1 6 0M16 8l1-1a4.2 4.2 0 0 1 6 6l-4 4a4.2 4.2 0 0 1-6 0" transform="translate(1 0) scale(.92)" /></>,
  codex: <><rect x="2" y="3" width="20" height="18" rx="4" /><path d="m7 8 4 4-4 4m7 0h4" /></>,
  plus: <path d="M12 5v14M5 12h14" />,
  calendar: <><rect x="3" y="5" width="18" height="16" rx="2" /><path d="M7 3v4m10-4v4M3 11h18" /></>,
  sun: <><circle cx="12" cy="12" r="4" /><path d="M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1.5 1.5m11 11L19 19M5 19l1.5-1.5m11-11L19 5" /></>,
  sunrise: <path d="M3 18h18M5 14a7 7 0 0 1 14 0M12 2v3M3 6l2 2m14-2-2 2M2 13h2m16 0h2M5 22h14" />,
  moon: <path d="M20 14.5A8.5 8.5 0 0 1 9.5 4 8.5 8.5 0 1 0 20 14.5Z" />,
  list: <path d="M9 6h12M9 12h12M9 18h12M3 6h.01M3 12h.01M3 18h.01" />,
  drag: <><circle cx="9" cy="5" r="1" /><circle cx="15" cy="5" r="1" /><circle cx="9" cy="12" r="1" /><circle cx="15" cy="12" r="1" /><circle cx="9" cy="19" r="1" /><circle cx="15" cy="19" r="1" /></>,
};

export function Icon({ name }) {
  return <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{paths[name]}</svg>;
}

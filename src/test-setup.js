import '@testing-library/jest-dom/vitest';
import { cleanup } from '@testing-library/react';
import { afterEach, vi } from 'vitest';

if (typeof HTMLDialogElement !== 'undefined') HTMLDialogElement.prototype.showModal = function () { this.open = true; };
if (typeof HTMLDialogElement !== 'undefined') HTMLDialogElement.prototype.close = function () { this.open = false; };
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  if (typeof localStorage !== 'undefined') localStorage.clear();
});

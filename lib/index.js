/**
 * Host half of dsh-shell-terminal-card.
 *
 * The visual toolviews live in lib/client.js. Keeping the host half inert
 * makes the package safe to load in profiles that do not expose client slots.
 */
export const name = 'dsh-shell-terminal-card';
export const version = '0.1.1';

export function apply() {
  // Client registration is performed by the web bundle.
}

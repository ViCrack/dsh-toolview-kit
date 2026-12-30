/**
 * Host half of dsh-toolview-kit.
 *
 * The visual toolviews live in lib/client.js. Keeping the host half inert
 * makes the package safe to load in profiles that do not expose client slots.
 */
export const name = 'dsh-toolview-kit';
export const version = '0.3.10';

export function apply() {
  // Client registration is performed by the web bundle.
}

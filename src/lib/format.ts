// How the site writes dates, counts, and sizes.

// "30 January 2026". UTC, so that a build machine west of Greenwich does not
// put a release a day before it happened.
const date = new Intl.DateTimeFormat('en-GB', {
  day: 'numeric',
  month: 'long',
  year: 'numeric',
  timeZone: 'UTC',
});

// "09:51 UTC".
const time = new Intl.DateTimeFormat('en-GB', {
  hour: '2-digit',
  minute: '2-digit',
  timeZone: 'UTC',
  timeZoneName: 'short',
});

// "30 Jan 2026", for a table column.
const shortDate = new Intl.DateTimeFormat('en-GB', {
  day: 'numeric',
  month: 'short',
  year: 'numeric',
  timeZone: 'UTC',
});

const number = new Intl.NumberFormat('en-US');

export const formatDate = (iso: string) => date.format(new Date(iso));

export const formatShortDate = (iso: string) => shortDate.format(new Date(iso));

/** "09:51 UTC on 30 January 2026": the time first, so that it reads after "at". */
export const formatDateTime = (iso: string) =>
  `${time.format(new Date(iso))} on ${date.format(new Date(iso))}`;

export const formatNumber = (n: number) => number.format(n);

/** "24.6 kB". Decimal units, as GitHub shows the size of a release asset. */
export function formatBytes(bytes: number): string {
  if (bytes < 1000) return `${bytes} B`;
  if (bytes < 1_000_000) return `${(bytes / 1000).toFixed(1)} kB`;
  return `${(bytes / 1_000_000).toFixed(1)} MB`;
}

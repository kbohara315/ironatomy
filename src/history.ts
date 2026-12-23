// Reading the workout history: [{ day, label, at, seconds, sets }], newest first.
// An entry from an older plan only counts for a day that still has the same place and name.
export const lastSession = <T extends { day: number; label: string }>(plan: { days: { label: string }[] }, history: T[], day: number) => history.find(entry => entry.day === day && plan.days[day]?.label === entry.label)

export function nextDay(plan: { days: { label: string }[] }, history: { day: number; label: string }[]) {
  const last = history.find(entry => plan.days[entry.day]?.label === entry.label)
  return last ? (last.day + 1) % plan.days.length : 0
}

// Calendar days, rounded so that a 23 or 25 hour day still counts as one.
export const daysAgo = (at: number, now = Date.now()) => Math.round((new Date(now).setHours(0, 0, 0, 0) - new Date(at).setHours(0, 0, 0, 0)) / 864e5)

export function whenText(at: number, now = Date.now()) {
  const days = daysAgo(at, now)
  if (days <= 0) return 'today'
  if (days === 1) return 'yesterday'
  if (days < 7) return `${days} days ago`
  const year = new Date(at).getFullYear() === new Date(now).getFullYear() ? undefined : 'numeric' as const
  return new Date(at).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year })
}

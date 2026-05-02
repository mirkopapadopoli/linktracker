const ROME_TZ = 'Europe/Rome'

export function romeStartOfDay(date: Date = new Date()): Date {
  const [y, m, d] = date
    .toLocaleDateString('sv', { timeZone: ROME_TZ })
    .split('-')
    .map(Number)
  const utcMidnight = new Date(Date.UTC(y, m - 1, d))
  const romeHourAtUTCMidnight = Number(
    new Intl.DateTimeFormat('en', {
      timeZone: ROME_TZ,
      hour: 'numeric',
      hour12: false,
    }).format(utcMidnight)
  )
  return new Date(utcMidnight.getTime() - romeHourAtUTCMidnight * 3_600_000)
}

export function getRomeHour(date: Date): number {
  const h = Number(
    new Intl.DateTimeFormat('en', {
      timeZone: ROME_TZ,
      hour: 'numeric',
      hour12: false,
    }).format(date)
  )
  // Some Intl implementations return 24 for midnight rather than 0
  return h === 24 ? 0 : h
}

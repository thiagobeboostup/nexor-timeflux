export function vacationYear(date = new Date()): number {
  return Number(new Intl.DateTimeFormat('en', { year: 'numeric', timeZone: 'Europe/Madrid' }).format(date));
}

export function annualVacationTotal(entitlements: Record<string, number>, year: number): number {
  return entitlements[String(year)] ?? 22;
}

export function vacationRemaining(total: number, used: number): number {
  return Math.max(total - used, 0);
}

export function exceedsAnnualVacationLimit(total: number, used: number, requested: number): boolean {
  return used + requested > total;
}
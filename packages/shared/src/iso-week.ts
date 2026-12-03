const millisecondsPerWeek = 7 * 24 * 60 * 60 * 1000

type IsoWeek = { year: number; week: number }

// UTC holds calendar dates here so week arithmetic is independent of daylight saving time.
export function isoWeekDate({ year, week }: IsoWeek, day = 0): Date {
  const january4 = new Date(0)
  january4.setUTCFullYear(year, 0, 4)
  january4.setUTCDate(5 - (january4.getUTCDay() || 7) + (week - 1) * 7 + day)
  return january4
}

export function isoWeekOfDate(date: Date): IsoWeek {
  const thursday = new Date(date)
  thursday.setUTCHours(0, 0, 0, 0)
  thursday.setUTCDate(thursday.getUTCDate() + 4 - (thursday.getUTCDay() || 7))
  const year = thursday.getUTCFullYear()
  const firstThursday = isoWeekDate({ year, week: 1 }, 3)
  const week = 1 + (thursday.getTime() - firstThursday.getTime()) / millisecondsPerWeek
  return { year, week }
}

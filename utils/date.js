export function addMinutes(date, minutes) {
  return new Date(date.getTime() + minutes * 60000)
}

export function parseISO(str) {
  // date only: YYYY-MM-DD
  if (/^\d{4}-\d{2}-\d{2}$/.test(str)) {
    const [y, m, d] = str.split('-').map(Number)
    return new Date(y, m - 1, d)
  }
  // datetime: YYYY-MM-DDTHH:MM
  if (/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(str)) {
    const [datePart, timePart] = str.split('T')
    const [y, m, d] = datePart.split('-').map(Number)
    const [h, min] = timePart.split(':').map(Number)
    return new Date(y, m - 1, d, h, min)
  }
  return new Date(str)
}
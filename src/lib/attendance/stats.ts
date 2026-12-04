export type AttendanceRate = {
  present: number;
  total: number;
  // Procent rotunjit; null cand nu exista nicio sesiune marcata.
  percent: number | null;
};

// Rata de prezenta din sesiunile marcate (prezent/absent). Sesiunile nemarcate nu exista in DB,
// deci nu intra nici la numarator, nici la numitor.
export function attendanceRate(records: readonly { present: boolean }[]): AttendanceRate {
  return attendanceRateFromCounts(records.filter((record) => record.present).length, records.length);
}

// Acelasi calcul, cand numerele vin deja agregate din SQL.
export function attendanceRateFromCounts(present: number, total: number): AttendanceRate {
  return { present, total, percent: total > 0 ? Math.round((present / total) * 100) : null };
}

export function formatAttendanceRate(rate: AttendanceRate): string {
  return rate.percent === null ? "—" : `${rate.percent}% · ${rate.present} din ${rate.total}`;
}

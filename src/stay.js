// Number of nights between router-state check-in / check-out dates ('YYYY-MM-DD'). Minimum 1.
export function nightsFromState(state) {
  const { checkIn, checkOut } = state || {};
  if (!checkIn || !checkOut) return 1;
  const n = Math.round((Date.parse(`${checkOut}T00:00:00Z`) - Date.parse(`${checkIn}T00:00:00Z`)) / 86400000);
  return Number.isFinite(n) && n >= 1 ? n : 1;
}

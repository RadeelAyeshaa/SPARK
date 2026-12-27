export function calculateAgeInMonths(dob) {
  if (!dob) return null;

  const birth = new Date(dob + "T00:00:00");
  const today = new Date();

  let months =
    (today.getFullYear() - birth.getFullYear()) * 12 +
    (today.getMonth() - birth.getMonth());

  if (today.getDate() < birth.getDate()) {
    months--;
  }

  return months;
}

export function isEligibleForScreening(dob) {
  const age = calculateAgeInMonths(dob);

  return age !== null && age >= 12 && age <= 36;
}
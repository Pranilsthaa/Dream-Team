export function integerBetween(min: number, max: number) {
  return (value: string) =>
    (/^\d+$/.test(value) && Number(value) >= min && Number(value) <= max) ||
    `Enter a whole number from ${min} to ${max}.`;
}

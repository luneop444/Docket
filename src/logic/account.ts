/**
 * Signing in with a phone number and a texted code. Drivers have a phone on them, not always an
 * email they check. US numbers only, like the carriers in Docket's list.
 */

/** Just the digits, without a leading US 1. At most 10. */
export function phoneDigits(input: string): string {
  let d = input.replace(/\D/g, '');
  if (d.length === 11 && d.startsWith('1')) d = d.slice(1);
  return d.slice(0, 10);
}

/** As typed: "412", "(412) 555", "(412) 555-0134". */
export function formatPhone(input: string): string {
  const d = phoneDigits(input);
  if (d.length <= 3) return d;
  if (d.length <= 6) return `(${d.slice(0, 3)}) ${d.slice(3)}`;
  return `(${d.slice(0, 3)}) ${d.slice(3, 6)}-${d.slice(6)}`;
}

/** A full US number: 10 digits, not starting with 0 or 1. */
export function isPhone(input: string): boolean {
  const d = phoneDigits(input);
  return d.length === 10 && !/^[01]/.test(d);
}

/** "•••-•••-0134": enough to recognise, not the whole number on screen. */
export function maskPhone(digits: string): string {
  return `•••-•••-${digits.slice(-4)}`;
}

export const CODE_LENGTH = 6;

/** Keep the code to digits, at most six. */
export function cleanCode(input: string): string {
  return input.replace(/\D/g, '').slice(0, CODE_LENGTH);
}

/** Prototype: any six digits sign in (there's no server sending real texts). */
export function codeAccepted(code: string): boolean {
  return cleanCode(code).length === CODE_LENGTH;
}

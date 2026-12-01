import { describe, expect, it } from '@jest/globals';
import { cleanCode, codeAccepted, formatPhone, isPhone, maskPhone, phoneDigits } from '../account';
import { freshState, parseState, setupAllows, setupStep } from '../state';

describe('phone numbers', () => {
  it('formats as you type and drops a leading 1', () => {
    expect(formatPhone('412')).toBe('412');
    expect(formatPhone('412555')).toBe('(412) 555');
    expect(formatPhone('4125550134')).toBe('(412) 555-0134');
    expect(formatPhone('+1 412-555-0134')).toBe('(412) 555-0134');
    expect(phoneDigits('41255501349999')).toBe('4125550134');
  });
  it('accepts only full US numbers', () => {
    expect(isPhone('(412) 555-0134')).toBe(true);
    expect(isPhone('412 555 013')).toBe(false);
    expect(isPhone('012 555 0134')).toBe(false);
  });
  it('masks all but the last four', () => {
    expect(maskPhone('4125550134')).toBe('•••-•••-0134');
  });
});

describe('codes', () => {
  it('keeps six digits and accepts any six (prototype)', () => {
    expect(cleanCode('12a34 5678')).toBe('123456');
    expect(codeAccepted('12345')).toBe(false);
    expect(codeAccepted('000000')).toBe(true);
  });
});

describe('setup with sign-in', () => {
  it('signs in first, then the code, then name, company, rules', () => {
    const s = freshState();
    expect(setupStep(s)).toBe('/sign-in');
    expect(setupStep({ ...s, phone: '4125550134' })).toBe('/verify');
    expect(setupStep({ ...s, phone: '4125550134', signedIn: true })).toBe('/account');
  });
  it('lets you go back to change the number, but not skip the code', () => {
    const pending = { ...freshState(), phone: '4125550134' };
    expect(setupAllows(pending, '/sign-in')).toBe(true);
    expect(setupAllows(pending, '/verify')).toBe(true);
    expect(setupAllows(pending, '/account')).toBe(false);
  });
  it('keeps drivers who set up before sign-in existed signed in', () => {
    const old = JSON.stringify({ ...freshState(), name: 'Marcus', signedIn: undefined, phone: undefined });
    expect(parseState(old).signedIn).toBe(true);
    expect(parseState(JSON.stringify({ ...freshState() })).signedIn).toBe(false);
  });
});

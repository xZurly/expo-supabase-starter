import {
  isCompleteOtp,
  isValidEmail,
  normalizeEmail,
  normalizeTaskTitle,
  sanitizeOtp,
  TASK_TITLE_MAX_LENGTH,
} from '../validation';

describe('email validation', () => {
  it.each(['person@example.com', '  Person@Example.COM ', 'a.b+tag@sub.example.co.uk'])(
    'accepts %p',
    (email) => {
      expect(isValidEmail(email)).toBe(true);
    },
  );

  it.each([
    '',
    'person',
    'person@',
    '@example.com',
    'person@example',
    'a b@example.com',
    'person@example..com',
  ])('rejects %p', (email) => {
    expect(isValidEmail(email)).toBe(false);
  });

  it('normalises case and whitespace', () => {
    expect(normalizeEmail('  Person@Example.COM ')).toBe('person@example.com');
  });
});

describe('OTP helpers', () => {
  it('keeps digits only and caps the length', () => {
    expect(sanitizeOtp('12 34-56', 6)).toBe('123456');
    expect(sanitizeOtp('1234567890', 6)).toBe('123456');
    expect(sanitizeOtp('abc', 6)).toBe('');
  });

  it('detects a complete code of the configured length', () => {
    expect(isCompleteOtp('123456', 6)).toBe(true);
    expect(isCompleteOtp('12345', 6)).toBe(false);
    expect(isCompleteOtp('12345678', 8)).toBe(true);
    expect(isCompleteOtp('12345a', 6)).toBe(false);
  });
});

describe('normalizeTaskTitle', () => {
  it('collapses whitespace and trims', () => {
    expect(normalizeTaskTitle('  Buy \n  milk  ')).toBe('Buy milk');
  });

  it('caps the length to match the database constraint', () => {
    expect(normalizeTaskTitle('x'.repeat(500))).toHaveLength(TASK_TITLE_MAX_LENGTH);
  });
});

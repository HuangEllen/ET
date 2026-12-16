/**
 * Tests for Validators utility
 */

const {
  required,
  filePattern,
  minLength,
  maxLength,
  min,
  max,
  pattern,
  email,
  url,
  integer,
  positive,
  compose,
  validateForm,
  hasErrors,
} = require('../../src/utils/validators');

describe('validators', () => {
  describe('required', () => {
    test('should return error for null', () => {
      expect(required(null)).toBe('This field is required');
    });

    test('should return error for undefined', () => {
      expect(required(undefined)).toBe('This field is required');
    });

    test('should return error for empty string', () => {
      expect(required('')).toBe('This field is required');
    });

    test('should return error for whitespace-only string', () => {
      expect(required('   ')).toBe('This field is required');
    });

    test('should return error for empty array', () => {
      expect(required([])).toBe('This field is required');
    });

    test('should return null for valid string', () => {
      expect(required('value')).toBeNull();
    });

    test('should return null for valid number', () => {
      expect(required(0)).toBeNull();
      expect(required(123)).toBeNull();
    });

    test('should return null for non-empty array', () => {
      expect(required([1, 2, 3])).toBeNull();
    });
  });

  describe('filePattern', () => {
    test('should return null for empty input', () => {
      expect(filePattern('')).toBeNull();
      expect(filePattern(null)).toBeNull();
    });

    test('should return null for valid patterns', () => {
      expect(filePattern('*.txt')).toBeNull();
      expect(filePattern('*.{js,jsx}')).toBeNull();
      expect(filePattern('**/*.py')).toBeNull();
      expect(filePattern('file?.log')).toBeNull();
    });

    test('should return null for simple filenames', () => {
      expect(filePattern('README.md')).toBeNull();
      expect(filePattern('package.json')).toBeNull();
    });
  });

  describe('minLength', () => {
    test('should return null for empty input', () => {
      const validator = minLength(3);
      expect(validator('')).toBeNull();
      expect(validator(null)).toBeNull();
    });

    test('should return null for valid length', () => {
      const validator = minLength(3);
      expect(validator('abc')).toBeNull();
      expect(validator('abcd')).toBeNull();
    });

    test('should return error for short strings', () => {
      const validator = minLength(3);
      expect(validator('ab')).toBe('Must be at least 3 characters');
    });
  });

  describe('maxLength', () => {
    test('should return null for empty input', () => {
      const validator = maxLength(10);
      expect(validator('')).toBeNull();
      expect(validator(null)).toBeNull();
    });

    test('should return null for valid length', () => {
      const validator = maxLength(10);
      expect(validator('abc')).toBeNull();
      expect(validator('abcdefghij')).toBeNull();
    });

    test('should return error for long strings', () => {
      const validator = maxLength(10);
      expect(validator('abcdefghijk')).toBe('Must be no more than 10 characters');
    });
  });

  describe('min', () => {
    test('should return null for empty input', () => {
      const validator = min(5);
      expect(validator('')).toBeNull();
      expect(validator(null)).toBeNull();
      expect(validator(undefined)).toBeNull();
    });

    test('should return null for valid values', () => {
      const validator = min(5);
      expect(validator(5)).toBeNull();
      expect(validator(10)).toBeNull();
      expect(validator('15')).toBeNull();
    });

    test('should return error for values below minimum', () => {
      const validator = min(5);
      expect(validator(4)).toBe('Must be at least 5');
      expect(validator(0)).toBe('Must be at least 5');
    });

    test('should return error for non-numeric values', () => {
      const validator = min(5);
      expect(validator('abc')).toBe('Must be a valid number');
    });
  });

  describe('max', () => {
    test('should return null for empty input', () => {
      const validator = max(100);
      expect(validator('')).toBeNull();
      expect(validator(null)).toBeNull();
    });

    test('should return null for valid values', () => {
      const validator = max(100);
      expect(validator(50)).toBeNull();
      expect(validator(100)).toBeNull();
    });

    test('should return error for values above maximum', () => {
      const validator = max(100);
      expect(validator(101)).toBe('Must be no more than 100');
    });
  });

  describe('pattern', () => {
    test('should return null for empty input', () => {
      const validator = pattern(/^[A-Z]+$/);
      expect(validator('')).toBeNull();
      expect(validator(null)).toBeNull();
    });

    test('should return null for matching values', () => {
      const validator = pattern(/^[A-Z]+$/);
      expect(validator('ABC')).toBeNull();
    });

    test('should return error for non-matching values', () => {
      const validator = pattern(/^[A-Z]+$/, 'Must be uppercase');
      expect(validator('abc')).toBe('Must be uppercase');
    });

    test('should use default error message', () => {
      const validator = pattern(/^[A-Z]+$/);
      expect(validator('abc')).toBe('Invalid format');
    });
  });

  describe('email', () => {
    test('should return null for empty input', () => {
      expect(email('')).toBeNull();
      expect(email(null)).toBeNull();
    });

    test('should return null for valid emails', () => {
      expect(email('test@example.com')).toBeNull();
      expect(email('user.name@domain.co.uk')).toBeNull();
    });

    test('should return error for invalid emails', () => {
      expect(email('invalid')).toBe('Invalid email address');
      expect(email('missing@domain')).toBe('Invalid email address');
      expect(email('@nodomain.com')).toBe('Invalid email address');
    });
  });

  describe('url', () => {
    test('should return null for empty input', () => {
      expect(url('')).toBeNull();
      expect(url(null)).toBeNull();
    });

    test('should return null for valid URLs', () => {
      expect(url('https://example.com')).toBeNull();
      expect(url('http://localhost:3000')).toBeNull();
      expect(url('ftp://files.example.com/path')).toBeNull();
    });

    test('should return error for invalid URLs', () => {
      expect(url('not-a-url')).toBe('Invalid URL');
      expect(url('example.com')).toBe('Invalid URL');
    });
  });

  describe('integer', () => {
    test('should return null for empty input', () => {
      expect(integer('')).toBeNull();
      expect(integer(null)).toBeNull();
    });

    test('should return null for valid integers', () => {
      expect(integer(0)).toBeNull();
      expect(integer(42)).toBeNull();
      expect(integer(-10)).toBeNull();
      expect(integer('123')).toBeNull();
    });

    test('should return error for non-integers', () => {
      expect(integer(3.14)).toBe('Must be an integer');
      expect(integer('3.14')).toBe('Must be an integer');
      expect(integer('abc')).toBe('Must be an integer');
    });
  });

  describe('positive', () => {
    test('should return null for empty input', () => {
      expect(positive('')).toBeNull();
      expect(positive(null)).toBeNull();
    });

    test('should return null for positive numbers', () => {
      expect(positive(1)).toBeNull();
      expect(positive(100)).toBeNull();
      expect(positive(0.5)).toBeNull();
    });

    test('should return error for non-positive numbers', () => {
      expect(positive(0)).toBe('Must be a positive number');
      expect(positive(-1)).toBe('Must be a positive number');
    });

    test('should return error for non-numeric values', () => {
      expect(positive('abc')).toBe('Must be a valid number');
    });
  });

  describe('compose', () => {
    test('should return null if all validators pass', () => {
      const validator = compose(required, minLength(3));
      expect(validator('abc')).toBeNull();
    });

    test('should return first error encountered', () => {
      const validator = compose(required, minLength(3));
      expect(validator('')).toBe('This field is required');
      expect(validator('ab')).toBe('Must be at least 3 characters');
    });
  });

  describe('validateForm', () => {
    test('should return empty object for valid form', () => {
      const values = { name: 'John', email: 'john@example.com' };
      const rules = { name: required, email: [required, email] };
      expect(validateForm(values, rules)).toEqual({});
    });

    test('should return errors for invalid form', () => {
      const values = { name: '', email: 'invalid' };
      const rules = { name: required, email: [required, email] };
      const errors = validateForm(values, rules);
      expect(errors.name).toBe('This field is required');
      expect(errors.email).toBe('Invalid email address');
    });

    test('should only return first error per field', () => {
      const values = { email: 'x' };
      const rules = { email: [minLength(5), email] };
      const errors = validateForm(values, rules);
      expect(errors.email).toBe('Must be at least 5 characters');
    });
  });

  describe('hasErrors', () => {
    test('should return false for empty errors object', () => {
      expect(hasErrors({})).toBe(false);
    });

    test('should return true for non-empty errors object', () => {
      expect(hasErrors({ name: 'Error' })).toBe(true);
    });
  });
});

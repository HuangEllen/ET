/**
 * Form validation utilities
 * Provides common validators for form inputs
 */

import { isAbsolutePath, validateUncPath, validatePathCharacters } from './pathUtils';

/**
 * Required field validator
 * @param {any} value - Value to validate
 * @returns {string|null} Error message or null if valid
 */
export function required(value) {
  if (value === null || value === undefined) {
    return 'This field is required';
  }
  if (typeof value === 'string' && !value.trim()) {
    return 'This field is required';
  }
  if (Array.isArray(value) && value.length === 0) {
    return 'This field is required';
  }
  return null;
}

/**
 * Path validator
 * @param {string} value - Path to validate
 * @returns {string|null} Error message or null if valid
 */
export function path(value) {
  if (!value) {return null;}

  const charValidation = validatePathCharacters(value);
  if (!charValidation.valid) {
    return `Path contains invalid characters: ${charValidation.invalidChars.join(', ')}`;
  }

  return null;
}

/**
 * Absolute path validator
 * @param {string} value - Path to validate
 * @returns {string|null} Error message or null if valid
 */
export function absolutePath(value) {
  if (!value) {return null;}

  const pathError = path(value);
  if (pathError) {return pathError;}

  if (!isAbsolutePath(value)) {
    return 'Path must be an absolute path';
  }

  return null;
}

/**
 * UNC path validator
 * @param {string} value - Path to validate
 * @returns {string|null} Error message or null if valid
 */
export function uncPath(value) {
  if (!value) {return null;}

  const validation = validateUncPath(value);
  if (!validation.valid) {
    return validation.message;
  }

  return null;
}

/**
 * File pattern validator (glob pattern)
 * @param {string} value - Pattern to validate
 * @returns {string|null} Error message or null if valid
 */
export function filePattern(value) {
  if (!value) {return null;}

  try {
    // Try to convert glob to regex for validation
    const regexPattern = value
      .replace(/[.+^${}()|[\]\\]/g, '\\$&') // Escape special regex chars
      .replace(/\*/g, '.*') // Convert * to .*
      .replace(/\?/g, '.'); // Convert ? to .

    new RegExp(regexPattern);
    return null;
  } catch {
    return 'Invalid file pattern';
  }
}

/**
 * Minimum length validator
 * @param {number} min - Minimum length
 * @returns {function} Validator function
 */
export function minLength(min) {
  return (value) => {
    if (!value) {return null;}
    if (String(value).length < min) {
      return `Must be at least ${min} characters`;
    }
    return null;
  };
}

/**
 * Maximum length validator
 * @param {number} max - Maximum length
 * @returns {function} Validator function
 */
export function maxLength(max) {
  return (value) => {
    if (!value) {return null;}
    if (String(value).length > max) {
      return `Must be no more than ${max} characters`;
    }
    return null;
  };
}

/**
 * Minimum value validator (for numbers)
 * @param {number} min - Minimum value
 * @returns {function} Validator function
 */
export function min(minValue) {
  return (value) => {
    if (value === null || value === undefined || value === '') {return null;}
    const num = Number(value);
    if (isNaN(num)) {return 'Must be a valid number';}
    if (num < minValue) {
      return `Must be at least ${minValue}`;
    }
    return null;
  };
}

/**
 * Maximum value validator (for numbers)
 * @param {number} max - Maximum value
 * @returns {function} Validator function
 */
export function max(maxValue) {
  return (value) => {
    if (value === null || value === undefined || value === '') {return null;}
    const num = Number(value);
    if (isNaN(num)) {return 'Must be a valid number';}
    if (num > maxValue) {
      return `Must be no more than ${maxValue}`;
    }
    return null;
  };
}

/**
 * Regex pattern validator
 * @param {RegExp} pattern - Pattern to match
 * @param {string} message - Error message
 * @returns {function} Validator function
 */
export function pattern(regex, message = 'Invalid format') {
  return (value) => {
    if (!value) {return null;}
    if (!regex.test(String(value))) {
      return message;
    }
    return null;
  };
}

/**
 * Email validator
 * @param {string} value - Email to validate
 * @returns {string|null} Error message or null if valid
 */
export function email(value) {
  if (!value) {return null;}
  const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
  if (!emailRegex.test(value)) {
    return 'Invalid email address';
  }
  return null;
}

/**
 * URL validator
 * @param {string} value - URL to validate
 * @returns {string|null} Error message or null if valid
 */
export function url(value) {
  if (!value) {return null;}
  try {
    new URL(value);
    return null;
  } catch {
    return 'Invalid URL';
  }
}

/**
 * Integer validator
 * @param {any} value - Value to validate
 * @returns {string|null} Error message or null if valid
 */
export function integer(value) {
  if (value === null || value === undefined || value === '') {return null;}
  const num = Number(value);
  if (isNaN(num) || !Number.isInteger(num)) {
    return 'Must be an integer';
  }
  return null;
}

/**
 * Positive number validator
 * @param {any} value - Value to validate
 * @returns {string|null} Error message or null if valid
 */
export function positive(value) {
  if (value === null || value === undefined || value === '') {return null;}
  const num = Number(value);
  if (isNaN(num)) {return 'Must be a valid number';}
  if (num <= 0) {
    return 'Must be a positive number';
  }
  return null;
}

/**
 * Compose multiple validators
 * @param {...function} validators - Validators to compose
 * @returns {function} Composed validator function
 */
export function compose(...validators) {
  return (value) => {
    for (const validator of validators) {
      const error = validator(value);
      if (error) {return error;}
    }
    return null;
  };
}

/**
 * Conditional validator
 * @param {function} condition - Condition function (receives form values)
 * @param {function} validator - Validator to apply if condition is true
 * @returns {function} Conditional validator function
 */
export function when(condition, validator) {
  return (value, formValues) => {
    if (condition(formValues)) {
      return validator(value);
    }
    return null;
  };
}

/**
 * Validate an entire form
 * @param {Object} values - Form values
 * @param {Object} rules - Validation rules (field -> validator or array of validators)
 * @returns {Object} Errors object (field -> error message)
 */
export function validateForm(values, rules) {
  const errors = {};

  for (const [field, fieldValidators] of Object.entries(rules)) {
    const validators = Array.isArray(fieldValidators)
      ? fieldValidators
      : [fieldValidators];

    for (const validator of validators) {
      const error = validator(values[field], values);
      if (error) {
        errors[field] = error;
        break;
      }
    }
  }

  return errors;
}

/**
 * Check if form has any errors
 * @param {Object} errors - Errors object from validateForm
 * @returns {boolean} True if there are errors
 */
export function hasErrors(errors) {
  return Object.keys(errors).length > 0;
}

// Export all validators as an object for convenience
export const validators = {
  required,
  path,
  absolutePath,
  uncPath,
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
  when,
};

export default validators;

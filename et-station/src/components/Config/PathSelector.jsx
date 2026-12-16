import React, { useCallback } from 'react';
import PropTypes from 'prop-types';
import { TextField, InputAdornment, IconButton, Tooltip, Box } from '@mui/material';
import {
  FolderOpen,
  InsertDriveFile,
  Clear,
  CheckCircle,
  Error as ErrorIcon,
} from '@mui/icons-material';

/**
 * Path selector input with browse button
 * Supports directory and file selection via native dialogs
 */
function PathSelector({
  value,
  onChange,
  label,
  placeholder,
  type = 'directory',
  filters,
  helperText,
  error,
  errorText,
  disabled,
  required,
  fullWidth = true,
  size = 'medium',
  showValidation = true,
}) {
  // Handle browse button click
  const handleBrowse = useCallback(async () => {
    try {
      let result;
      if (type === 'directory') {
        result = await window.electronAPI?.selectDirectory();
      } else {
        result = await window.electronAPI?.selectFile({ filters });
      }

      if (result?.success && result.path) {
        onChange(result.path);
      }
    } catch (err) {
      console.error('Path selection failed:', err);
    }
  }, [type, filters, onChange]);

  // Handle clear button click
  const handleClear = useCallback(() => {
    onChange('');
  }, [onChange]);

  // Handle text input change
  const handleInputChange = useCallback(
    (event) => {
      onChange(event.target.value);
    },
    [onChange]
  );

  // Determine validation status icon
  const getValidationIcon = () => {
    if (!showValidation || !value) {
      return null;
    }
    if (error) {
      return <ErrorIcon color="error" sx={{ fontSize: 20 }} />;
    }
    return <CheckCircle color="success" sx={{ fontSize: 20 }} />;
  };

  return (
    <TextField
      fullWidth={fullWidth}
      label={label}
      value={value || ''}
      onChange={handleInputChange}
      placeholder={placeholder || (type === 'directory' ? 'Select folder...' : 'Select file...')}
      helperText={error ? errorText : helperText}
      error={error}
      disabled={disabled}
      required={required}
      size={size}
      InputProps={{
        sx: {
          fontFamily: 'monospace',
          fontSize: '14px',
        },
        startAdornment:
          showValidation && value ? (
            <InputAdornment position="start">{getValidationIcon()}</InputAdornment>
          ) : null,
        endAdornment: (
          <InputAdornment position="end">
            <Box sx={{ display: 'flex', gap: 0.5 }}>
              {/* Clear button */}
              {value && !disabled && (
                <Tooltip title="Clear">
                  <IconButton size="small" onClick={handleClear} edge="end">
                    <Clear fontSize="small" />
                  </IconButton>
                </Tooltip>
              )}
              {/* Browse button */}
              <Tooltip title={type === 'directory' ? 'Select folder' : 'Select file'}>
                <IconButton onClick={handleBrowse} disabled={disabled} edge="end">
                  {type === 'directory' ? <FolderOpen /> : <InsertDriveFile />}
                </IconButton>
              </Tooltip>
            </Box>
          </InputAdornment>
        ),
      }}
    />
  );
}

PathSelector.propTypes = {
  value: PropTypes.string,
  onChange: PropTypes.func.isRequired,
  label: PropTypes.string,
  placeholder: PropTypes.string,
  type: PropTypes.oneOf(['directory', 'file']),
  filters: PropTypes.arrayOf(
    PropTypes.shape({
      name: PropTypes.string,
      extensions: PropTypes.arrayOf(PropTypes.string),
    })
  ),
  helperText: PropTypes.string,
  error: PropTypes.bool,
  errorText: PropTypes.string,
  disabled: PropTypes.bool,
  required: PropTypes.bool,
  fullWidth: PropTypes.bool,
  size: PropTypes.oneOf(['small', 'medium']),
  showValidation: PropTypes.bool,
};

export default React.memo(PathSelector);

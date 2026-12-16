import React, { useCallback } from 'react';
import PropTypes from 'prop-types';
import {
  Box,
  Paper,
  Typography,
  Button,
  Divider,
  TextField,
  Switch,
  FormControlLabel,
  Select,
  MenuItem,
  InputLabel,
  FormControl,
  FormHelperText,
  Chip,
} from '@mui/material';
import { useForm, Controller } from 'react-hook-form';
import { Save, Refresh, PlayArrow } from '@mui/icons-material';
import PathSelector from './PathSelector';

/**
 * Generic configuration form editor
 * Renders form fields based on field configuration
 */
function ConfigEditor({
  title,
  description,
  fields,
  defaultValues = {},
  onSubmit,
  onReset,
  onExecute,
  loading = false,
  showExecuteButton = false,
  submitLabel = 'Save',
  resetLabel = 'Reset',
  executeLabel = 'Execute',
}) {
  const {
    control,
    handleSubmit,
    reset,
    formState: { errors, isDirty },
  } = useForm({
    defaultValues,
    mode: 'onChange',
  });

  // Handle form submission
  const handleFormSubmit = useCallback(
    (data) => {
      if (onSubmit) {
        onSubmit(data);
      }
    },
    [onSubmit]
  );

  // Handle reset
  const handleReset = useCallback(() => {
    reset(defaultValues);
    if (onReset) {
      onReset();
    }
  }, [reset, defaultValues, onReset]);

  // Handle execute
  const handleExecute = useCallback(() => {
    handleSubmit((data) => {
      if (onExecute) {
        onExecute(data);
      }
    })();
  }, [handleSubmit, onExecute]);

  // Render field based on type
  const renderField = (field) => {
    const commonProps = {
      name: field.name,
      control,
      rules: field.rules || {},
    };

    switch (field.type) {
      case 'path':
        return (
          <Controller
            {...commonProps}
            render={({ field: { value, onChange }, fieldState: { error } }) => (
              <PathSelector
                value={value || ''}
                onChange={onChange}
                label={field.label}
                placeholder={field.placeholder}
                type={field.pathType || 'directory'}
                filters={field.filters}
                helperText={field.helperText}
                error={!!error}
                errorText={error?.message}
                required={field.required}
                disabled={field.disabled || loading}
              />
            )}
          />
        );

      case 'text':
        return (
          <Controller
            {...commonProps}
            render={({ field: { value, onChange }, fieldState: { error } }) => (
              <TextField
                fullWidth
                value={value || ''}
                onChange={onChange}
                label={field.label}
                placeholder={field.placeholder}
                helperText={error?.message || field.helperText}
                error={!!error}
                required={field.required}
                disabled={field.disabled || loading}
                multiline={field.multiline}
                rows={field.rows}
              />
            )}
          />
        );

      case 'number':
        return (
          <Controller
            {...commonProps}
            render={({ field: { value, onChange }, fieldState: { error } }) => (
              <TextField
                fullWidth
                type="number"
                value={value ?? ''}
                onChange={(e) => onChange(e.target.value ? Number(e.target.value) : '')}
                label={field.label}
                placeholder={field.placeholder}
                helperText={error?.message || field.helperText}
                error={!!error}
                required={field.required}
                disabled={field.disabled || loading}
                inputProps={{
                  min: field.min,
                  max: field.max,
                  step: field.step,
                }}
              />
            )}
          />
        );

      case 'select':
        return (
          <Controller
            {...commonProps}
            render={({ field: { value, onChange }, fieldState: { error } }) => (
              <FormControl fullWidth error={!!error} disabled={field.disabled || loading}>
                <InputLabel required={field.required}>{field.label}</InputLabel>
                <Select value={value || ''} onChange={onChange} label={field.label}>
                  {field.options?.map((option) => (
                    <MenuItem key={option.value} value={option.value}>
                      {option.label}
                    </MenuItem>
                  ))}
                </Select>
                {(error?.message || field.helperText) && (
                  <FormHelperText>{error?.message || field.helperText}</FormHelperText>
                )}
              </FormControl>
            )}
          />
        );

      case 'switch':
        return (
          <Controller
            {...commonProps}
            render={({ field: { value, onChange } }) => (
              <FormControlLabel
                control={
                  <Switch
                    checked={!!value}
                    onChange={(e) => onChange(e.target.checked)}
                    disabled={field.disabled || loading}
                  />
                }
                label={field.label}
              />
            )}
          />
        );

      case 'chips':
        return (
          <Controller
            {...commonProps}
            render={({ field: { value, onChange }, fieldState: { error } }) => (
              <Box>
                <Typography variant="caption" color="text.secondary" gutterBottom>
                  {field.label}
                </Typography>
                <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 1, mt: 1 }}>
                  {field.options?.map((option) => {
                    const isSelected = Array.isArray(value) && value.includes(option.value);
                    return (
                      <Chip
                        key={option.value}
                        label={option.label}
                        onClick={() => {
                          const currentValues = Array.isArray(value) ? value : [];
                          if (isSelected) {
                            onChange(currentValues.filter((v) => v !== option.value));
                          } else {
                            onChange([...currentValues, option.value]);
                          }
                        }}
                        color={isSelected ? 'primary' : 'default'}
                        variant={isSelected ? 'filled' : 'outlined'}
                        disabled={field.disabled || loading}
                      />
                    );
                  })}
                </Box>
                {(error?.message || field.helperText) && (
                  <FormHelperText error={!!error}>
                    {error?.message || field.helperText}
                  </FormHelperText>
                )}
              </Box>
            )}
          />
        );

      default:
        return <Typography color="error">Unknown field type: {field.type}</Typography>;
    }
  };

  return (
    <Paper sx={{ p: 3 }}>
      {/* Header */}
      {title && (
        <Typography variant="h6" gutterBottom>
          {title}
        </Typography>
      )}
      {description && (
        <Typography variant="body2" color="text.secondary" sx={{ mb: 3 }}>
          {description}
        </Typography>
      )}

      {/* Form */}
      <form onSubmit={handleSubmit(handleFormSubmit)}>
        <Box sx={{ display: 'flex', flexDirection: 'column', gap: 2.5 }}>
          {fields.map((field) => (
            <Box key={field.name}>{renderField(field)}</Box>
          ))}
        </Box>

        <Divider sx={{ my: 3 }} />

        {/* Actions */}
        <Box sx={{ display: 'flex', gap: 2, justifyContent: 'flex-end' }}>
          <Button
            variant="outlined"
            onClick={handleReset}
            disabled={loading || !isDirty}
            startIcon={<Refresh />}
          >
            {resetLabel}
          </Button>
          <Button
            variant="contained"
            type="submit"
            disabled={loading || !isDirty || Object.keys(errors).length > 0}
            startIcon={<Save />}
          >
            {submitLabel}
          </Button>
          {showExecuteButton && (
            <Button
              variant="contained"
              color="success"
              onClick={handleExecute}
              disabled={loading || Object.keys(errors).length > 0}
              startIcon={<PlayArrow />}
            >
              {executeLabel}
            </Button>
          )}
        </Box>
      </form>
    </Paper>
  );
}

ConfigEditor.propTypes = {
  title: PropTypes.string,
  description: PropTypes.string,
  fields: PropTypes.arrayOf(
    PropTypes.shape({
      name: PropTypes.string.isRequired,
      type: PropTypes.oneOf(['path', 'text', 'number', 'select', 'switch', 'chips']).isRequired,
      label: PropTypes.string,
      placeholder: PropTypes.string,
      helperText: PropTypes.string,
      required: PropTypes.bool,
      disabled: PropTypes.bool,
      rules: PropTypes.object,
      // Path specific
      pathType: PropTypes.oneOf(['directory', 'file']),
      filters: PropTypes.array,
      // Text specific
      multiline: PropTypes.bool,
      rows: PropTypes.number,
      // Number specific
      min: PropTypes.number,
      max: PropTypes.number,
      step: PropTypes.number,
      // Select/Chips specific
      options: PropTypes.arrayOf(
        PropTypes.shape({
          value: PropTypes.any.isRequired,
          label: PropTypes.string.isRequired,
        })
      ),
    })
  ).isRequired,
  defaultValues: PropTypes.object,
  onSubmit: PropTypes.func,
  onReset: PropTypes.func,
  onExecute: PropTypes.func,
  loading: PropTypes.bool,
  showExecuteButton: PropTypes.bool,
  submitLabel: PropTypes.string,
  resetLabel: PropTypes.string,
  executeLabel: PropTypes.string,
};

export default ConfigEditor;

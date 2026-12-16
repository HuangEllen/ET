import React from 'react';
import PropTypes from 'prop-types';
import { Box, LinearProgress, Typography, Chip } from '@mui/material';
import {
  CheckCircle,
  Error as ErrorIcon,
  HourglassEmpty,
  PlayCircleFilled,
} from '@mui/icons-material';

/**
 * Progress bar with status text and icon
 */
function ProgressBar({
  value,
  status = 'idle', // 'idle' | 'running' | 'success' | 'error'
  statusText,
  showPercentage = true,
  height = 8,
  animated = true,
}) {
  const isIndeterminate = value === undefined || value === null;

  // Get color based on status
  const getColor = () => {
    switch (status) {
      case 'success':
        return 'success';
      case 'error':
        return 'error';
      case 'running':
        return 'primary';
      default:
        return 'inherit';
    }
  };

  // Get status icon
  const getStatusIcon = () => {
    switch (status) {
      case 'success':
        return <CheckCircle fontSize="small" color="success" />;
      case 'error':
        return <ErrorIcon fontSize="small" color="error" />;
      case 'running':
        return <PlayCircleFilled fontSize="small" color="primary" />;
      default:
        return <HourglassEmpty fontSize="small" color="action" />;
    }
  };

  return (
    <Box sx={{ width: '100%' }}>
      {/* Status row */}
      <Box
        sx={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          mb: 0.5,
        }}
      >
        <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
          {getStatusIcon()}
          {statusText && (
            <Typography variant="caption" color="text.secondary">
              {statusText}
            </Typography>
          )}
        </Box>
        {showPercentage && !isIndeterminate && (
          <Typography variant="caption" color="text.secondary" fontWeight="medium">
            {Math.round(value)}%
          </Typography>
        )}
      </Box>

      {/* Progress bar */}
      <LinearProgress
        variant={isIndeterminate && status === 'running' ? 'indeterminate' : 'determinate'}
        value={isIndeterminate ? 0 : value}
        color={getColor()}
        sx={{
          height,
          borderRadius: 1,
          backgroundColor: 'action.hover',
          '& .MuiLinearProgress-bar': {
            borderRadius: 1,
            ...(animated &&
              status === 'running' && {
                transition: 'transform 0.4s ease',
              }),
          },
        }}
      />
    </Box>
  );
}

ProgressBar.propTypes = {
  value: PropTypes.number,
  status: PropTypes.oneOf(['idle', 'running', 'success', 'error']),
  statusText: PropTypes.string,
  showPercentage: PropTypes.bool,
  height: PropTypes.number,
  animated: PropTypes.bool,
};

/**
 * Execution progress card with detailed status
 */
export function ExecutionProgress({ title, progress, status = 'idle', startTime, endTime, error }) {
  // Calculate elapsed time
  const getElapsedTime = () => {
    if (!startTime) {
      return null;
    }
    const end = endTime || Date.now();
    const elapsed = Math.floor((end - startTime) / 1000);
    const minutes = Math.floor(elapsed / 60);
    const seconds = elapsed % 60;
    return minutes > 0 ? `${minutes}m ${seconds}s` : `${seconds}s`;
  };

  // Get status label
  const getStatusLabel = () => {
    switch (status) {
      case 'running':
        return 'Running';
      case 'success':
        return 'Completed';
      case 'error':
        return 'Failed';
      default:
        return 'Ready';
    }
  };

  // Get status color for chip
  const getStatusColor = () => {
    switch (status) {
      case 'running':
        return 'primary';
      case 'success':
        return 'success';
      case 'error':
        return 'error';
      default:
        return 'default';
    }
  };

  const elapsed = getElapsedTime();

  return (
    <Box sx={{ width: '100%' }}>
      {/* Header */}
      <Box
        sx={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          mb: 1,
        }}
      >
        {title && <Typography variant="subtitle2">{title}</Typography>}
        <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
          {elapsed && (
            <Typography variant="caption" color="text.secondary">
              {elapsed}
            </Typography>
          )}
          <Chip
            label={getStatusLabel()}
            size="small"
            color={getStatusColor()}
            variant={status === 'idle' ? 'outlined' : 'filled'}
          />
        </Box>
      </Box>

      {/* Progress bar */}
      <ProgressBar value={progress} status={status} statusText={error || undefined} />

      {/* Error message */}
      {error && status === 'error' && (
        <Typography variant="caption" color="error" sx={{ display: 'block', mt: 0.5 }}>
          {error}
        </Typography>
      )}
    </Box>
  );
}

ExecutionProgress.propTypes = {
  title: PropTypes.string,
  progress: PropTypes.number,
  status: PropTypes.oneOf(['idle', 'running', 'success', 'error']),
  startTime: PropTypes.number,
  endTime: PropTypes.number,
  error: PropTypes.string,
};

export default ProgressBar;

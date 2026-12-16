/**
 * Tests for TerminalToolbar component
 */

import React from 'react';
import { render, screen, fireEvent } from '@testing-library/react';
import TerminalToolbar from '../../../src/components/Terminal/TerminalToolbar';

describe('TerminalToolbar', () => {
  const defaultProps = {
    onCopy: jest.fn(),
    onClear: jest.fn(),
    onScrollToBottom: jest.fn(),
    filterTypes: ['stdout', 'stderr', 'info'],
    onFilterChange: jest.fn(),
    lineCount: 100,
    isAutoScroll: true,
    onAutoScrollToggle: jest.fn(),
  };

  beforeEach(() => {
    jest.clearAllMocks();
  });

  describe('rendering', () => {
    test('should render toolbar', () => {
      const { container } = render(<TerminalToolbar {...defaultProps} />);
      expect(container).toBeInTheDocument();
    });

    test('should display line count', () => {
      render(<TerminalToolbar {...defaultProps} lineCount={42} />);
      expect(screen.getByText('42 lines')).toBeInTheDocument();
    });

    test('should display zero line count', () => {
      render(<TerminalToolbar {...defaultProps} lineCount={0} />);
      expect(screen.getByText('0 lines')).toBeInTheDocument();
    });
  });

  describe('filter toggles', () => {
    test('should render stdout filter button', () => {
      render(<TerminalToolbar {...defaultProps} />);
      expect(screen.getByText('stdout')).toBeInTheDocument();
    });

    test('should render stderr filter button', () => {
      render(<TerminalToolbar {...defaultProps} />);
      expect(screen.getByText('stderr')).toBeInTheDocument();
    });

    test('should render info filter button', () => {
      render(<TerminalToolbar {...defaultProps} />);
      expect(screen.getByText('info')).toBeInTheDocument();
    });

    test('should call onFilterChange when filter is toggled', () => {
      render(<TerminalToolbar {...defaultProps} />);
      const stdoutButton = screen.getByText('stdout');
      fireEvent.click(stdoutButton);
      expect(defaultProps.onFilterChange).toHaveBeenCalled();
    });
  });

  describe('action buttons', () => {
    test('should call onCopy when copy button is clicked', () => {
      render(<TerminalToolbar {...defaultProps} />);
      const copyButton = screen.getByLabelText('Copy all output');
      fireEvent.click(copyButton);
      expect(defaultProps.onCopy).toHaveBeenCalledTimes(1);
    });

    test('should call onClear when clear button is clicked', () => {
      render(<TerminalToolbar {...defaultProps} />);
      const clearButton = screen.getByLabelText('Clear output');
      fireEvent.click(clearButton);
      expect(defaultProps.onClear).toHaveBeenCalledTimes(1);
    });

    test('should call onScrollToBottom when scroll button is clicked', () => {
      render(<TerminalToolbar {...defaultProps} />);
      const scrollButton = screen.getByLabelText('Scroll to bottom');
      fireEvent.click(scrollButton);
      expect(defaultProps.onScrollToBottom).toHaveBeenCalledTimes(1);
    });

    test('should call onAutoScrollToggle when auto-scroll button is clicked', () => {
      render(<TerminalToolbar {...defaultProps} />);
      const autoScrollButton = screen.getByLabelText('Auto-scroll ON');
      fireEvent.click(autoScrollButton);
      expect(defaultProps.onAutoScrollToggle).toHaveBeenCalledTimes(1);
    });
  });

  describe('auto-scroll indicator', () => {
    test('should show Auto-scroll ON when enabled', () => {
      render(<TerminalToolbar {...defaultProps} isAutoScroll={true} />);
      expect(screen.getByLabelText('Auto-scroll ON')).toBeInTheDocument();
    });

    test('should show Auto-scroll OFF when disabled', () => {
      render(<TerminalToolbar {...defaultProps} isAutoScroll={false} />);
      expect(screen.getByLabelText('Auto-scroll OFF')).toBeInTheDocument();
    });
  });

  describe('with missing handlers', () => {
    test('should render without onCopy handler', () => {
      const props = { ...defaultProps, onCopy: undefined };
      const { container } = render(<TerminalToolbar {...props} />);
      expect(container).toBeInTheDocument();
    });

    test('should render without onClear handler', () => {
      const props = { ...defaultProps, onClear: undefined };
      const { container } = render(<TerminalToolbar {...props} />);
      expect(container).toBeInTheDocument();
    });
  });
});

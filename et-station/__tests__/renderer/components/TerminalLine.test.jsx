/**
 * Tests for TerminalLine component
 */

import React from 'react';
import { render, screen } from '@testing-library/react';
import TerminalLine from '../../../src/components/Terminal/TerminalLine';

describe('TerminalLine', () => {
  const defaultLine = {
    id: '1',
    content: 'Hello World',
    timestamp: Date.now(),
    type: 'stdout',
  };

  describe('basic rendering', () => {
    test('should render plain text content', () => {
      render(<TerminalLine line={defaultLine} />);
      expect(screen.getByText('Hello World')).toBeInTheDocument();
    });

    test('should render empty content gracefully', () => {
      const line = { ...defaultLine, content: '' };
      const { container } = render(<TerminalLine line={line} />);
      expect(container).toBeInTheDocument();
    });

    test('should render with null content', () => {
      const line = { ...defaultLine, content: null };
      const { container } = render(<TerminalLine line={line} />);
      expect(container).toBeInTheDocument();
    });
  });

  describe('line numbers', () => {
    test('should not show line number by default', () => {
      render(<TerminalLine line={defaultLine} lineNumber={1} />);
      expect(screen.queryByText('1')).not.toBeInTheDocument();
    });

    test('should show line number when enabled', () => {
      render(<TerminalLine line={defaultLine} showLineNumber={true} lineNumber={42} />);
      expect(screen.getByText('42')).toBeInTheDocument();
    });
  });

  describe('timestamps', () => {
    test('should not show timestamp by default', () => {
      const line = { ...defaultLine, timestamp: new Date('2024-01-15T10:30:45').getTime() };
      render(<TerminalLine line={line} />);
      expect(screen.queryByText(/10:30:45/)).not.toBeInTheDocument();
    });

    test('should show timestamp when enabled', () => {
      const line = { ...defaultLine, timestamp: new Date('2024-01-15T10:30:45').getTime() };
      render(<TerminalLine line={line} showTimestamp={true} />);
      expect(screen.getByText(/10:30:45/)).toBeInTheDocument();
    });

    test('should not show timestamp if no timestamp provided', () => {
      const line = { ...defaultLine, timestamp: null };
      render(<TerminalLine line={line} showTimestamp={true} />);
      expect(screen.queryByText(/\d{2}:\d{2}:\d{2}/)).not.toBeInTheDocument();
    });
  });

  describe('line types', () => {
    test('should render stdout type', () => {
      const line = { ...defaultLine, type: 'stdout' };
      const { container } = render(<TerminalLine line={line} />);
      expect(container.querySelector('span')).toBeInTheDocument();
    });

    test('should render stderr type', () => {
      const line = { ...defaultLine, type: 'stderr', content: 'Error message' };
      render(<TerminalLine line={line} />);
      expect(screen.getByText('Error message')).toBeInTheDocument();
    });

    test('should render info type', () => {
      const line = { ...defaultLine, type: 'info', content: 'Info message' };
      render(<TerminalLine line={line} />);
      expect(screen.getByText('Info message')).toBeInTheDocument();
    });
  });

  describe('ANSI color parsing', () => {
    test('should render text with ANSI codes', () => {
      const line = { ...defaultLine, content: '\x1B[32mGreen text\x1B[0m' };
      render(<TerminalLine line={line} />);
      expect(screen.getByText('Green text')).toBeInTheDocument();
    });

    test('should render multiple ANSI segments', () => {
      const line = { ...defaultLine, content: '\x1B[31mRed\x1B[0m Normal \x1B[34mBlue\x1B[0m' };
      render(<TerminalLine line={line} />);
      expect(screen.getByText('Red')).toBeInTheDocument();
      expect(screen.getByText(/Normal/)).toBeInTheDocument();
      expect(screen.getByText('Blue')).toBeInTheDocument();
    });
  });

  describe('styling', () => {
    test('should apply custom style', () => {
      const customStyle = { backgroundColor: 'red' };
      const { container } = render(<TerminalLine line={defaultLine} style={customStyle} />);
      expect(container.firstChild).toHaveStyle({ backgroundColor: 'red' });
    });
  });
});

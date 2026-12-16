require('@testing-library/jest-dom');

// Mock electron
jest.mock('electron', () => ({
  ipcRenderer: {
    invoke: jest.fn(),
    on: jest.fn(),
    removeListener: jest.fn(),
  },
}));

// Mock window.electronAPI for jsdom environment
Object.defineProperty(window, 'electronAPI', {
  value: {
    executePython: jest.fn(),
    onPythonOutput: jest.fn(() => jest.fn()), // Returns cleanup function
    onPythonError: jest.fn(() => jest.fn()),
    onPythonExit: jest.fn(() => jest.fn()),
    cancelPython: jest.fn(),
    saveConfig: jest.fn(),
    loadConfig: jest.fn(),
    loadCredential: jest.fn().mockResolvedValue(null),
    saveCredential: jest.fn().mockResolvedValue({ success: true }),
    clearCredential: jest.fn().mockResolvedValue({ success: true }),
    selectDirectory: jest.fn(),
    selectFile: jest.fn(),
    getHistory: jest.fn(),
    addHistory: jest.fn(),
    clearHistory: jest.fn(),
  },
  writable: true,
});

// Suppress console warnings in tests
const originalError = console.error;
beforeAll(() => {
  console.error = (...args) => {
    if (
      typeof args[0] === 'string' &&
      (args[0].includes('Warning: ReactDOM.render is no longer supported') ||
       args[0].includes('Warning: An update to'))
    ) {
      return;
    }
    originalError.call(console, ...args);
  };
});

afterAll(() => {
  console.error = originalError;
});

import { useState, useEffect, useCallback, useRef } from 'react';
import { useLocation } from 'react-router-dom';
import { getComponentInfo } from '../config/componentMap';

/**
 * Custom hook for developer inspector functionality
 *
 * Keyboard shortcut: Ctrl+Alt+S to toggle inspector mode
 * When inspector mode is active, right-click opens the component info dialog
 *
 * 開發者檢查器 Hook
 * 快捷鍵: Ctrl+Alt+S 開啟/關閉檢查模式
 * 檢查模式啟用時，右鍵點擊會顯示組件資訊對話框
 *
 * @returns {Object} Inspector state and controls
 */
export function useDevInspector() {
  const location = useLocation();
  const [isInspectorMode, setIsInspectorMode] = useState(false);
  const [isDialogOpen, setIsDialogOpen] = useState(false);
  const [clickPosition, setClickPosition] = useState({ x: 0, y: 0 });
  const [hoveredElement, setHoveredElement] = useState(null);
  const inspectorModeRef = useRef(false);

  // Get current page component info
  const componentInfo = getComponentInfo(location.pathname);

  // Handle keyboard shortcut (Ctrl+Alt+S)
  const handleKeyDown = useCallback((event) => {
    // Check for Ctrl+Alt+S
    if (
      (event.ctrlKey || event.metaKey) &&
      event.altKey &&
      event.key.toLowerCase() === 's'
    ) {
      event.preventDefault();
      setIsInspectorMode((prev) => {
        const newMode = !prev;
        inspectorModeRef.current = newMode;
        return newMode;
      });
    }

    // Escape to close dialog or exit inspector mode
    if (event.key === 'Escape') {
      if (isDialogOpen) {
        setIsDialogOpen(false);
      } else if (isInspectorMode) {
        setIsInspectorMode(false);
        inspectorModeRef.current = false;
      }
    }
  }, [isDialogOpen, isInspectorMode]);

  // Handle right-click in inspector mode
  const handleContextMenu = useCallback((event) => {
    if (inspectorModeRef.current) {
      event.preventDefault();
      setClickPosition({ x: event.clientX, y: event.clientY });
      setIsDialogOpen(true);
    }
  }, []);

  // Handle mouse move for element highlighting
  const handleMouseMove = useCallback((event) => {
    if (!inspectorModeRef.current) {
      return;
    }

    const element = event.target;
    const elementInfo = {
      tagName: element.tagName.toLowerCase(),
      className: element.className,
      id: element.id,
      dataTestId: element.getAttribute('data-testid'),
      muiClass: extractMuiClass(element.className),
    };

    setHoveredElement(elementInfo);
  }, []);

  // Extract MUI component class name
  function extractMuiClass(className) {
    if (!className || typeof className !== 'string') {
      return null;
    }
    const muiMatch = className.match(/Mui[A-Z][a-zA-Z]+-root/);
    return muiMatch ? muiMatch[0].replace('-root', '') : null;
  }

  // Set up event listeners
  useEffect(() => {
    window.addEventListener('keydown', handleKeyDown);
    window.addEventListener('contextmenu', handleContextMenu);
    window.addEventListener('mousemove', handleMouseMove);

    return () => {
      window.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('contextmenu', handleContextMenu);
      window.removeEventListener('mousemove', handleMouseMove);
    };
  }, [handleKeyDown, handleContextMenu, handleMouseMove]);

  // Add/remove inspector mode visual indicator
  useEffect(() => {
    if (isInspectorMode) {
      document.body.style.cursor = 'crosshair';
      document.body.classList.add('dev-inspector-mode');
    } else {
      document.body.style.cursor = '';
      document.body.classList.remove('dev-inspector-mode');
      setHoveredElement(null);
    }

    return () => {
      document.body.style.cursor = '';
      document.body.classList.remove('dev-inspector-mode');
    };
  }, [isInspectorMode]);

  // Close dialog handler
  const closeDialog = useCallback(() => {
    setIsDialogOpen(false);
  }, []);

  // Toggle inspector mode handler
  const toggleInspectorMode = useCallback(() => {
    setIsInspectorMode((prev) => {
      const newMode = !prev;
      inspectorModeRef.current = newMode;
      return newMode;
    });
  }, []);

  // Open dialog directly (without right-click)
  const openDialog = useCallback(() => {
    setIsDialogOpen(true);
  }, []);

  return {
    // State
    isInspectorMode,
    isDialogOpen,
    clickPosition,
    hoveredElement,
    componentInfo,
    currentPath: location.pathname,

    // Actions
    closeDialog,
    openDialog,
    toggleInspectorMode,
  };
}

export default useDevInspector;

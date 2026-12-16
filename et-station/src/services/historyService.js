/**
 * History Service - Wrapper for Electron IPC calls to history management
 */

/**
 * Get all history entries
 * @param {object} options - Query options
 * @returns {Promise<array>} Array of history entries
 */
export async function getHistory(options = {}) {
  if (!window.electronAPI) {
    throw new Error('Electron API not available');
  }

  return window.electronAPI.getHistory(options);
}

/**
 * Add a history entry
 * @param {object} entry - History entry
 * @returns {Promise<void>}
 */
export async function addHistory(entry) {
  if (!window.electronAPI) {
    throw new Error('Electron API not available');
  }

  return window.electronAPI.addHistory({
    ...entry,
    timestamp: Date.now(),
  });
}

/**
 * Clear all history
 * @returns {Promise<void>}
 */
export async function clearHistory() {
  if (!window.electronAPI) {
    throw new Error('Electron API not available');
  }

  return window.electronAPI.clearHistory();
}

/**
 * Delete a specific history entry
 * @param {string} id - Entry ID to delete
 * @returns {Promise<void>}
 */
export async function deleteHistoryEntry(id) {
  if (!window.electronAPI) {
    throw new Error('Electron API not available');
  }

  return window.electronAPI.deleteHistoryEntry(id);
}

/**
 * Get history entries filtered by tool
 * @param {string} tool - Tool name
 * @returns {Promise<array>} Filtered history entries
 */
export async function getHistoryByTool(tool) {
  const history = await getHistory();
  return history.filter((entry) => entry.tool === tool);
}

/**
 * Get history entries filtered by date range
 * @param {Date} startDate - Start date
 * @param {Date} endDate - End date
 * @returns {Promise<array>} Filtered history entries
 */
export async function getHistoryByDateRange(startDate, endDate) {
  const history = await getHistory();
  const startTime = startDate.getTime();
  const endTime = endDate.getTime();

  return history.filter((entry) => {
    return entry.timestamp >= startTime && entry.timestamp <= endTime;
  });
}

/**
 * Get the most recent history entries
 * @param {number} limit - Number of entries to return
 * @returns {Promise<array>} Recent history entries
 */
export async function getRecentHistory(limit = 10) {
  const history = await getHistory();
  return history
    .sort((a, b) => b.timestamp - a.timestamp)
    .slice(0, limit);
}

/**
 * Get history statistics
 * @returns {Promise<object>} Statistics object
 */
export async function getHistoryStats() {
  const history = await getHistory();

  const stats = {
    total: history.length,
    byTool: {},
    byStatus: {},
    averageDuration: 0,
    successRate: 0,
  };

  let totalDuration = 0;
  let successCount = 0;

  history.forEach((entry) => {
    // Count by tool
    stats.byTool[entry.tool] = (stats.byTool[entry.tool] || 0) + 1;

    // Count by status
    stats.byStatus[entry.status] = (stats.byStatus[entry.status] || 0) + 1;

    // Sum duration
    if (entry.duration) {
      totalDuration += entry.duration;
    }

    // Count successes
    if (entry.status === 'success') {
      successCount++;
    }
  });

  if (history.length > 0) {
    stats.averageDuration = Math.round(totalDuration / history.length);
    stats.successRate = Math.round((successCount / history.length) * 100);
  }

  return stats;
}

export default {
  getHistory,
  addHistory,
  clearHistory,
  deleteHistoryEntry,
  getHistoryByTool,
  getHistoryByDateRange,
  getRecentHistory,
  getHistoryStats,
};

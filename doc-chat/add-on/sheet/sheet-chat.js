/**
 * Get sheet data in markdown format
 * Check if user select ranges, if none, select all sheet data
 */
function getSheetDataInMarkdown() {
  const range = _getActiveRange();
  return _convertRangeToMarkdown(range);
}

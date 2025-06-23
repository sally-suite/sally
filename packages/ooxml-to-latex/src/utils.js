/**
 * Utility functions for the OOXML to LaTeX parser
 */

/**
 * Replaces the last occurrence of a substring in a string
 *
 * @param {string} str - The string to modify
 * @param {string} oldSubstr - The substring to replace
 * @param {string} newSubstr - The replacement substring
 * @param {number} occurrence - The number of occurrences to replace (default: 1)
 * @returns {string} The modified string
 */
function replaceLastSubstring(str, oldSubstr, newSubstr, occurrence = 1) {
  const parts = str.split(oldSubstr);
  const lastParts = parts.splice(-occurrence);
  return [...parts, newSubstr, ...lastParts.slice(1)].join("");
}

export default {
  replaceLastSubstring,
};

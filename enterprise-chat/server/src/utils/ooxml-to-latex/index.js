/**
 * OOXML to LaTeX parser
 *
 * This module provides functionality to convert OOXML math markup to LaTeX.
 * Browser-compatible version.
 */
import OOXMLtoLatexParser from "./ooxml_to_latex";
import unicodeToLatex from "./unicode_to_latex";

/**
 * Parses OOXML string to LaTeX
 *
 * @param {string} xmlString - The OOXML string to parse
 * @param {Object} options - Parser options
 * @param {Object} options.mathSymbols - Custom math symbols mapping (optional)
 * @returns {string} The LaTeX string
 */
function parse(xmlString, options = {}) {
  const parser = OOXMLtoLatexParser.parse(xmlString, options);
  return parser.getResult();
}

// Export for browser and ES modules
export { parse, OOXMLtoLatexParser, unicodeToLatex };

// Export for UMD/CommonJS compatibility
export default {
  parse,
  OOXMLtoLatexParser,
  unicodeToLatex,
};

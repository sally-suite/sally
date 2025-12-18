/**
 * OOXML to LaTeX parser
 */
import { DOMParser } from "@xmldom/xmldom";
import utils from "./utils";
import Tag from "./tag";
import unicodeToLatex from "./unicode_to_latex";

/**
 * Parser for converting OOXML math to LaTeX
 */
class OOXMLtoLatexParser {
  /**
   * Creates a new OOXMLtoLatexParser instance
   *
   * @param {Object} options - Parser options
   * @param {Object} options.mathSymbols - Custom math symbols mapping (optional)
   */
  constructor(options = {}) {
    this.mathSymbols = options.mathSymbols || unicodeToLatex;
    this.result = "";
    this.insertBefore = "";
    this.insertAfter = "";
    this.text = "";
    this.previousTag = "";
    this.spacing = "";
    this.parsedTags = "";
    this.isUnderset = false;
    this.actualTagIsEqarrChild = false;
    this.level = 0;
    this.naryChar = ""; // Store the nary operator character

    // Tag start evaluators
    this.tagStartEvaluator = {
      type: this._parseStartType.bind(this),
      begChr: this._parseStartBegchr.bind(this),
      endChr: this._parseStartEndchr.bind(this),
      chr: this._parseAttrs.bind(this),
      pos: this._parseAttrs.bind(this),
      sub: this._parseStartSub.bind(this),
      sup: this._parseStartSup.bind(this),
      f: this._parseStartF.bind(this),
      e: this._parseStartE.bind(this),
      m: this._parseStartM.bind(this),
      mr: this._parseStartMr.bind(this),
      lim: this._parseStartLim.bind(this),
      limLow: this._parseStartLimlow.bind(this),
      rad: this._parseStartRad.bind(this),
      deg: this._parseStartDeg.bind(this),
      den: this._parseStartDen.bind(this),
      d: this._parseStartD.bind(this),
      eqArr: this._parseStartEqarr.bind(this),
    };

    // Tag end evaluators
    this.tagEndEvaluator = {
      lim: this._parseEndLim.bind(this),
      limLow: this._parseEndLimlow.bind(this),
      sub: this._parseCommonTagClose.bind(this),
      sup: this._parseCommonTagClose.bind(this),
      den: this._parseCommonTagClose.bind(this),
      num: this._parseCommonTagClose.bind(this),
      rad: this._parseCommonTagClose.bind(this),
      r: this._parseEndR.bind(this),
      m: this._parseEndM.bind(this),
      d: this._parseEndD.bind(this),
      mr: this._parseEndMr.bind(this),
      deg: this._parseEndDeg.bind(this),
      naryPr: this._parseEndNaryPr.bind(this),
      eqArr: this._parseEndEqarr.bind(this),
    };
  }

  /**
   * Finds and replaces Unicode symbols with their LaTeX equivalents
   *
   * @param {string} text - The text to process
   * @returns {string} The processed text with LaTeX commands
   * @private
   */
  _findSymbols(text) {
    if (!text) {
      return "";
    }
    let result = "";
    for (let i = 0; i < text.length; i++) {
      const char = text[i];
      let found = false;

      if (this.mathSymbols[char]) {
        // Don't add extra space after LaTeX commands
        result += this.mathSymbols[char];
        found = true;
      }

      if (!found) {
        result += char;
      }
    }
    return result;
  }

  /**
   * Checks if parentheses should be inserted
   *
   * @returns {boolean} True if parentheses should be inserted
   * @private
   */
  shouldInsertParenthesis() {
    const parenthesisWeirdPatterns = "<d><dPr><ctrlPr><rPr><rFonts></rFonts>";

    if (this.parsedTags.includes(parenthesisWeirdPatterns)) {
      this.parsedTags = this.parsedTags.replace(parenthesisWeirdPatterns, "");
      return true;
    }
    return false;
  }

  /**
   * Removes self-closing tags from XML string
   *
   * @param {string} xmlString - The XML string to process
   * @returns {string} The processed XML string
   * @private
   */
  static _removeSelfClosingTags(xmlString) {
    return xmlString.replace("<m:deg/>", "").replace("<deg />", "");
  }

  /**
   * Gets attribute value
   *
   * @param {Object} attr - The attribute object
   * @returns {string} The attribute value
   * @private
   */
  static getAttr(attr) {
    try {
      // Try to get the value with namespace prefix first (e.g., m:val)
      if (attr["m:val"] !== undefined) {
        return attr["m:val"];
      }
      // Fall back to non-namespaced attribute
      return attr["val"];
    } catch (error) {
      return "";
    }
  }

  /**
   * Parses OOXML string to LaTeX
   *
   * @param {string} xmlString - The OOXML string to parse
   * @param {Object} options - Parser options
   * @returns {OOXMLtoLatexParser} The parser instance
   * @static
   */
  static parse(xmlString, options = {}) {
    xmlString = OOXMLtoLatexParser.changeXmlDoubleOpenTagToLeftArrow(xmlString);
    xmlString = OOXMLtoLatexParser._removeSelfClosingTags(xmlString);

    const parser = new OOXMLtoLatexParser(options);

    // if (typeof xmlString === "string") {
    // try {
    // Use browser's DOMParser or xmldom's DOMParser for Node.js compatibility
    const domParser = new DOMParser();

    // Try parsing the XML as is
    let doc = domParser.parseFromString(xmlString, "text/xml");

    // Check if parsing was successful
    if (doc.documentElement) {
      parser._processNode(doc.documentElement);
    }
    // else {
    //   throw new Error("Failed to parse XML");
    // }
    // } catch (error) {
    //   // If parsing fails, try wrapping the content in a root element
    //   try {
    //     const wrappedXml = `<root>${xmlString}</root>`;
    //     const domParser = new DOMParser();
    //     const doc = domParser.parseFromString(wrappedXml, "text/xml");

    //     // Process each child of the root element
    //     const rootElement = doc.documentElement;
    //     if (rootElement) {
    //       for (let i = 0; i < rootElement.childNodes.length; i++) {
    //         parser._processNode(rootElement.childNodes[i]);
    //       }
    //     }
    //   } catch (wrappedError) {
    //     throw new Error(`Failed to parse XML: ${error.message || error}`);
    //   }
    // }

    return parser;
    // } else {
    //   throw new TypeError("XML string parameter must be a string");
    // }
  }

  /**
   * Process a DOM node recursively
   *
   * @param {Node} node - The DOM node to process
   * @private
   */
  _processNode(node) {
    if (!node) return;

    // Process element nodes
    if (node.nodeType === 1) {
      // ELEMENT_NODE
      const tagName = node.localName || node.nodeName.split(":").pop();
      const attrs = {};

      // Extract attributes
      if (node.attributes) {
        for (let i = 0; i < node.attributes.length; i++) {
          const attr = node.attributes[i];
          attrs[attr.name] = attr.value;
        }
      }

      // Start element
      this.startElementNS([null, tagName], tagName, attrs);

      // Process child nodes
      for (let i = 0; i < node.childNodes.length; i++) {
        this._processNode(node.childNodes[i]);
      }

      // End element
      this.endElementNS([null, tagName], tagName);
    }
    // Process text nodes
    else if (node.nodeType === 3) {
      // TEXT_NODE
      this.characters(node.nodeValue);
    }
  }

  /**
   * Changes double open tag to left arrow
   *
   * @param {string} xmlString - The XML string to process
   * @returns {string} The processed XML string
   * @static
   */
  static changeXmlDoubleOpenTagToLeftArrow(xmlString) {
    return xmlString.replace(/<</, "left<");
  }

  /**
   * Parses start of eqArr tag
   *
   * @private
   */
  _parseStartEqarr() {
    this.actualTagIsEqarrChild = true;
    this.insertAfter = "\\\\";
    const latex = "\\begin{array}{l}";
    if (this.insertBefore) {
      this.result += this.insertBefore + latex;
      this.insertBefore = "";
    } else {
      this.result += latex;
    }
  }

  /**
   * Parses end of eqArr tag
   *
   * @private
   */
  _parseEndEqarr() {
    const latex = "\\end{array}";
    if (this.insertAfter) {
      this.result += latex + this.insertAfter;
    } else {
      this.result += latex + "\\right .";
    }
    this.actualTagIsEqarrChild = false;
  }

  /**
   * Parses start of m tag (matrix)
   *
   * @private
   */
  _parseStartM() {
    if (this.insertBefore) {
      this.result += this.insertBefore + "\\begin{matrix}";
      this.insertBefore = "";
    } else {
      this.result += "\\begin{matrix}";
    }
  }

  /**
   * Parses start of begChr tag (delimiter beginning character)
   *
   * @param {Object} attrs - The tag attributes
   * @private
   */
  _parseStartBegchr(attrs) {
    let attr = OOXMLtoLatexParser.getAttr(attrs);
    attr = this._findSymbols(attr);
    if (attr === "{") {
      // escape {
      attr = "\\" + attr;
    }
    this.insertBefore = "\\left " + attr;
  }

  /**
   * Parses start of endChr tag (delimiter ending character)
   *
   * @param {Object} attrs - The tag attributes
   * @private
   */
  _parseStartEndchr(attrs) {
    let attr = OOXMLtoLatexParser.getAttr(attrs);
    attr = this._findSymbols(attr);
    if (attr === "}") {
      attr = "\\" + attr;
    }
    this.insertAfter = "\\right " + attr;
  }

  /**
   * Parses start of type tag
   *
   * @param {Object} attrs - The tag attributes
   * @private
   */
  _parseStartType(attrs) {
    if (this.previousTag === "fPr") {
      const type = OOXMLtoLatexParser.getAttr(attrs);
      if (type === "noBar") {
        this.result = this.result.replace("frac", "binom", 1);
      }
    }
  }

  /**
   * Parses attributes
   *
   * @param {Object} attrs - The tag attributes
   * @private
   */
  _parseAttrs(attrs) {
    const attr = OOXMLtoLatexParser.getAttr(attrs);
    // If we're processing chr inside naryPr, store it instead of adding to result
    if (
      this.previousTag === "naryPr" ||
      this.parsedTags.includes("<naryPr><chr>")
    ) {
      this.naryChar = this._findSymbols(attr);
    } else {
      this.result += this._findSymbols(attr);
    }
  }

  /**
   * Parses start of sub tag (lower limit)
   *
   * @private
   */
  _parseStartSub() {
    this.result += "_{";
  }

  /**
   * Parses start of sup tag (upper limit)
   *
   * @private
   */
  _parseStartSup() {
    this.result += "^{";
  }

  /**
   * Parses start of f tag (fraction function)
   *
   * @private
   */
  _parseStartF() {
    this.result += "\\frac{";
  }

  /**
   * Parses start of e tag (base)
   *
   * @private
   */
  _parseStartE() {
    this.result += this.insertBefore;
    this.insertBefore = "";
  }

  /**
   * Parses start of d tag
   *
   * @private
   */
  _parseStartD() {
    this.result += this.insertBefore;
    this.insertBefore = "";
  }

  /**
   * Parses start of mr tag (matrix row)
   *
   * @private
   */
  _parseStartMr() {
    this.spacing = "&";
  }

  /**
   * Parses end of naryPr tag
   *
   * @private
   */
  _parseEndNaryPr() {
    const pattern = "<nary><naryPr><chr>";
    // Use the stored nary character if available, otherwise default to \int
    if (this.naryChar) {
      this.result += this.naryChar;
      this.naryChar = ""; // Reset for next nary
    } else if (!this.parsedTags.includes(pattern)) {
      this.result += "\\int";
    }
    this.parsedTags = this.parsedTags.replace(pattern, "");
  }

  /**
   * Parses end of limLow tag
   *
   * @private
   */
  _parseEndLimlow() {
    if (!this.isUnderset) {
      this.result += "}";
    }
  }

  /**
   * Parses start of limLow tag (lower-limit function)
   *
   * @private
   */
  _parseStartLimlow() {
    this.result += "\\underbrace{";
  }

  /**
   * Parses start of rad tag (radical function)
   *
   * @private
   */
  _parseStartRad() {
    this.result += "\\sqrt";
    this.insertBefore = "{";
  }

  /**
   * Parses start of deg tag (degree)
   *
   * @private
   */
  _parseStartDeg() {
    this.result += "[";
  }

  /**
   * Parses start of den tag (denominator)
   *
   * @private
   */
  _parseStartDen() {
    this.result += "{";
  }

  /**
   * Parses common tag close
   *
   * @private
   */
  _parseCommonTagClose() {
    this.result += "}";
  }

  /**
   * Parses start of lim tag
   *
   * @private
   */
  _parseStartLim() {
    if (!this.isUnderset) {
      this.result += "}_{";
    }
  }

  /**
   * Parses end of lim tag
   *
   * @private
   */
  _parseEndLim() {
    if (this.isUnderset) {
      this.result += "{lim}";
    }
  }

  /**
   * Parses end of r tag
   *
   * @private
   */
  _parseEndR() {
    this.result += this.text;
    this.text = "";
  }

  /**
   * Parses end of m tag
   *
   * @private
   */
  _parseEndM() {
    if (this.result.endsWith("\\\\")) {
      this.result = this.result.slice(0, -2);
    }
    this.result += "\\end{matrix}";
  }

  /**
   * Parses end of d tag
   *
   * @param {Object} tag - The tag object
   * @private
   */
  _parseEndD(tag) {
    if (this.level === tag.level) {
      this.result += tag.closeChar;
    }
  }

  /**
   * Parses end of mr tag
   *
   * @private
   */
  _parseEndMr() {
    this.spacing = "";
    if (this.result.endsWith("&")) {
      this.result = this.result.slice(0, -1);
    }
    this.result += "\\\\";
  }

  /**
   * Parses end of deg tag
   *
   * @private
   */
  _parseEndDeg() {
    this.result += "]";
  }

  /**
   * Handles start of an element
   *
   * @param {Array} name - The namespace and local name
   * @param {string} tag - The tag name
   * @param {Object} attrs - The tag attributes
   */
  startElementNS(name, tag, attrs) {
    this.level += 1;
    if (this.shouldInsertParenthesis()) {
      this.insertBefore = "\\left (";
      this.insertAfter = "\\right )";
    }

    const tagObj = new Tag(tag, this.level, this.insertBefore);
    const handler = this.tagStartEvaluator[tag];
    if (typeof handler === "function") {
      handler(attrs);
    }

    this.parsedTags += tagObj.toString();
    this.previousTag = tag;
  }

  /**
   * Handles end of an element
   *
   * @param {Array} name - The namespace and local name
   * @param {string} tag - The tag name
   */
  endElementNS(name, tag) {
    if (this.level !== 0) {
      this.level -= 1;
    }

    const tagObj = new Tag(tag, this.level, "", this.insertAfter, false);
    const handler = this.tagEndEvaluator[tag];
    if (typeof handler === "function") {
      handler({ tag: tagObj });
    }
    this.parsedTags += tagObj.toString();
  }

  /**
   * Handles text content
   *
   * @param {string} data - The text content
   */
  characters(data) {
    if (data === "lim") {
      this.isUnderset = true;
      this.result = utils.replaceLastSubstring(
        this.result,
        "\\underbrace{",
        "\\underset"
      );
    } else {
      if (data.trim() === "left") {
        this.text = "<";
      } else {
        // Special handling for math functions
        const mathFunctions = [
          "sin",
          "cos",
          "tan",
          "log",
          "ln",
          "exp",
          "lim",
          "max",
          "min",
        ];
        if (mathFunctions.includes(data)) {
          this.text += "\\" + data;
        } else {
          // Process the text without adding extra braces and spaces
          this.text += this._findSymbols(data);
        }
      }

      if (this.spacing) {
        this.text += this.spacing;
      }
    }
  }

  /**
   * Gets the LaTeX result
   *
   * @returns {string} The LaTeX result
   */
  getResult() {
    // Clean up the result by removing extra spaces and newlines
    let cleanResult = this.result;

    // Replace multiple spaces with a single space
    cleanResult = cleanResult.replace(/\s+/g, " ");

    // Trim leading and trailing spaces
    cleanResult = cleanResult.trim();

    return cleanResult;
  }
}

export default OOXMLtoLatexParser;

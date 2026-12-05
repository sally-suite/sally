/**
 * Represents an XML tag in the OOXML document
 */
class Tag {
  /**
   * Creates a new Tag instance
   *
   * @param {string} name - The name of the tag
   * @param {number} level - The nesting level of the tag
   * @param {string} openChar - Character to insert before the tag (default: "")
   * @param {string} closeChar - Character to insert after the tag (default: "")
   * @param {boolean} isOpenTag - Whether this is an opening tag (default: true)
   * @param {boolean} isSelfClosing - Whether this is a self-closing tag (default: false)
   */
  constructor(
    name,
    level,
    openChar = "",
    closeChar = "",
    isOpenTag = true,
    isSelfClosing = false
  ) {
    this.name = name;
    this.openChar = openChar;
    this.closeChar = closeChar;
    this.isOpenTag = isOpenTag;
    this.isCloseTag = !isOpenTag;
    this.isSelfClosing = isSelfClosing;
    this.level = level;
  }

  /**
   * Returns a string representation of the tag
   *
   * @returns {string} The string representation of the tag
   */
  toString() {
    return this._buildTag();
  }

  /**
   * Builds the tag string
   *
   * @returns {string} The tag string
   * @private
   */
  _buildTag() {
    if (this.isSelfClosing) {
      return `<${this.name}/>`;
    }
    if (this.isCloseTag) {
      return `</${this.name}>`;
    }
    return `<${this.name}>`;
  }
}

export default Tag;

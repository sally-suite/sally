# OOXML to LaTeX Parser (JavaScript)

A JavaScript library for converting Office Open XML (OOXML) math markup to LaTeX.

## Installation

```bash
npm install ooxml_to_latex
```

## Usage

```javascript
const { parse } = require("ooxml_to_latex");

// Example OOXML math markup
const ooxmlString = `<m:oMath xmlns:m="http://schemas.openxmlformats.org/officeDocument/2006/math">
  <m:r>
    <m:t>sin</m:t>
  </m:r>
  <m:r>
    <m:t>θ</m:t>
  </m:r>
</m:oMath>`;

// Convert to LaTeX
const latexResult = parse(ooxmlString);
console.log(latexResult); // Output: \sin \theta
```

## API

### parse(xmlString, options)

Parses an OOXML math string and returns the LaTeX representation.

- `xmlString` (string): The OOXML math markup to parse
- `options` (object, optional): Parser options
  - `mathSymbols` (object, optional): Custom math symbols mapping

Returns: LaTeX string

### OOXMLtoLatexParser

The main parser class. You can use this directly for more advanced usage:

```javascript
const { OOXMLtoLatexParser } = require("ooxml_to_latex");

const parser = OOXMLtoLatexParser.parse(ooxmlString);
const result = parser.getResult();
```

### unicodeToLatex

A mapping of Unicode characters to their LaTeX equivalents. You can extend this for custom symbols:

```javascript
const { unicodeToLatex, parse } = require("ooxml_to_latex");

// Add custom symbol
const customSymbols = { ...unicodeToLatex, "♥": "\\heartsuit" };

// Use custom symbols in parsing
const result = parse(ooxmlString, { mathSymbols: customSymbols });
```

## Features

- Converts OOXML math markup to LaTeX
- Handles common mathematical notations:
  - Fractions
  - Subscripts and superscripts
  - Matrices
  - Radicals (square roots)
  - Integrals and other operators
  - Greek letters and mathematical symbols
- Customizable symbol mapping

## Development

### Prerequisites

- Node.js (v12 or higher)
- npm

### Setup

```bash
git clone https://github.com/yourusername/ooxml_to_latex.git
cd ooxml_to_latex
npm install
```

### Running Tests

```bash
npm test
```

## License

MIT

## Acknowledgments

This is a JavaScript port of the Python [ooxml_to_latex](https://github.com/originalrepo/ooxml_to_latex) library.

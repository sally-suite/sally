const { parse } = require("./src");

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

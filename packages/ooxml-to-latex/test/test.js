/**
 * Test file for OOXML to LaTeX parser
 */
const fs = require("fs");
const path = require("path");
const { parse } = require("../src");

// Function to read XML test files
function readXmlFile(filePath) {
  return fs.readFileSync(filePath, "utf8");
}

// Function to run a test
function runTest(xmlFilePath) {
  console.log(`Testing file: ${path.basename(xmlFilePath)}`);
  const xmlContent = readXmlFile(xmlFilePath);
  const latexResult = parse(xmlContent);
  console.log(`LaTeX result: ${latexResult}`);
  console.log("-----------------------------------");
  return latexResult;
}

// Example usage with a test file
// You can replace this with any XML file from the original Python project's test directory
try {
  // Check if the file exists
  const testFilePath = path.join(__dirname, "../../test/fixtures/sin.xml");
  if (fs.existsSync(testFilePath)) {
    runTest(testFilePath);
  } else {
    console.error(`Test file not found: ${testFilePath}`);
    console.log(
      "Please provide a valid OOXML math file path to test the parser."
    );
  }
} catch (error) {
  console.error("Error running test:", error);
}

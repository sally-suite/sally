import fs from 'fs';

const extractExpressionFromMd = (inputText) => {
  // Regular expression to extract JSON data
  const regex = /```.*\n([\s\S]+?)```/;
  const match = regex.exec(inputText);

  if (match && match[1]) {
    const exp = match[1];
    return exp;
  }

  return;
};

const content = fs.readFileSync('./prompts/return.md');
const cont = `\`\`\`
=SUM(B2:B)
\`\`\``;
const result = extractExpressionFromMd(cont);
console.log(result);

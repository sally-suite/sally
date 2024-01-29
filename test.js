const code1 = `
function main() {
    console.log('hello')
}
`;
const code2 = `
function main() {
    console.log('hello')
    one();
}
function one() {
    console.log('one')
}
`;
const code3 = `
function xxx() {
    console.log('xxx')
}
function one() {
    console.log('nonw')
}
`;

function detectMainFunctionName(code) {
  const functionDeclarationRegex = /function\s+([a-zA-Z_$][a-zA-Z0-9_$]*)\s*\(/;
  const matches = code.match(functionDeclarationRegex);

  if (matches && matches.length >= 2) {
    // 如果匹配到 main 函数，则返回 'main'
    if (matches[1] === "main") {
      return "main";
    }
  }

  // 如果没有匹配到 main 函数，则返回第一个函数的名字
  const firstFunctionNameMatch = code.match(functionDeclarationRegex);
  return firstFunctionNameMatch && firstFunctionNameMatch[1];
}

const initFunc = (code, functionName = "main") => {
  const fun = eval(`(function() {${code}; \n return ${functionName};})`);
  return fun();
};
function executeCode(code) {
  const functionName = detectMainFunctionName(code);
  const func = initFunc(code, functionName);
  func();
}

// executeCode(code1);
// executeCode(code2);
// executeCode(code3);

let current = 0;
const positions = [
  // [2, 2],
  // [2, 7],
  // [15, 2],
  // [15, 7],
  // [29, 2],
  // [29, 7],
  // [43, 2],
  // [43, 7],
  // [57, 2],
  // [57, 7],
];
const x = 5,
  y = 3;
for (let i = 0; i < x; i++) {
  for (let j = 0; j < y; j++) {
    positions.push([i * 14 + 2, j * 5 + 2]);
  }
}
console.log(positions);

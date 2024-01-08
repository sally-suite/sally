const initFunc = (code, functionName) => {
  const fun = eval(`(function() {${code}; \n return ${functionName};})`);
  return fun();
};
function runScript(code, functionName) {
  const func = initFunc(code, functionName);
  func();
}

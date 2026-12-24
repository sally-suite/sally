/// <reference types="office-js" />
// 检测代码中是否包含指定函数名
const hasFunctionName = (code: string, functionName: string): boolean => {
  // 使用正则表达式匹配函数声明
  const functionRegex = new RegExp(`function\\s+${functionName}\\s*\\(`);
  const arrowFunctionRegex = new RegExp(`(const|let|var)\\s+${functionName}\\s*=\\s*\\(`);
  return functionRegex.test(code) || arrowFunctionRegex.test(code);
};

// 检测代码是否包含 await Excel.run
const hasAwaitExcelRun = (code: string): boolean => {
  const regex = /\bawait\s+Excel\.run\s*\(/;
  return regex.test(code);
};

const initFunc = (code: string, functionName = 'main') => {
  try {
    let funcName = functionName;
    let codeToEval = code;
    let isAsync = false;

    // 检查是否存在指定函数
    if (!hasFunctionName(code, functionName)) {
      // 如果没有找到指定函数,将代码封装到 main 函数中
      // 检测代码中是否包含 await，如果包含则使用 async 函数
      isAsync = hasAwaitExcelRun(code) || code.includes('await ');
      
      if (isAsync) {
        codeToEval = `async function main() {
  return await (async () => {
    ${code}
  })();
}`;
      } else {
        codeToEval = `function main() {
  ${code}
}`;
      }
      funcName = 'main';
    } else {
      // 如果有指定函数，检测函数是否为 async
      isAsync = code.includes('async function ' + functionName) || 
                 code.includes(`const ${functionName} = async`) ||
                 code.includes(`let ${functionName} = async`) ||
                 code.includes(`var ${functionName} = async`);
    }

    const fun = eval(`(function() {
  try {
    ${codeToEval};
    return ${funcName};
  } catch (e) {
    throw new Error('Failed to execute code: ' + e.message);
  }
})`);

    return { func: fun(), isAsync };
  } catch (error) {
    throw new Error(`Failed to initialize function: ${error.message}`);
  }
};

export async function runCode(code: string) {
  // 启用 Office JS 的扩展错误日志，可以提供更多调试信息
  if (typeof OfficeExtension !== 'undefined' && OfficeExtension.config) {
    OfficeExtension.config.extendedErrorLogging = true;
  }

  try {
    const { func, isAsync } = await initFunc(code, 'main');
    
    // 保存原始的 console.log
    const originalConsoleLog = console.log;
    
    // 存储日志数组
    const logs: any[] = [];
    
    // 重写 console.log 来捕获日志
    console.log = (...args: any[]) => {
      // 调用原始 console.log 保持控制台输出
      originalConsoleLog.apply(console, args);
      
      // 将参数转换为字符串并存入数组
      const logMessages = args.map(arg => {
        if (typeof arg === 'object') {
          try {
            return JSON.stringify(arg, null, 2);
          } catch (e) {
            return String(arg);
          }
        }
        return String(arg);
      });
      logs.push(logMessages.join(' '));
    };
    
    try {
      let result;
      
      // 如果是异步函数，使用 await
      if (isAsync) {
        result = await func();
      } else {
        // 如果是同步函数，直接调用
        result = await func();
      }
      
      // 恢复原始的 console.log
      console.log = originalConsoleLog;
      
      // 返回结果和日志
      return {
        result,
        logs: logs.length > 0 ? logs : undefined
      };
    } catch (error: any) {
      // 恢复原始的 console.log
      console.log = originalConsoleLog;
      
      let errorMessage = error.message || String(error);
      
      // 如果是 OfficeExtension.Error，提取更多调试信息
      if (error.debugInfo) {
        const debugInfo = error.debugInfo;
        const details = [];
        
        if (debugInfo.errorLocation) {
          details.push(`Location: ${debugInfo.errorLocation}`);
        }
        if (debugInfo.surroundingCode) {
          details.push(`Surrounding Code: ${debugInfo.surroundingCode}`);
        }
        if (debugInfo.fullStackTrace) {
          details.push(`Full Stack Trace: ${debugInfo.fullStackTrace}`);
        }
        
        if (details.length > 0) {
          errorMessage += '\n\nOffice Debug Details:\n' + details.join('\n');
        }
      } else if (error.stack) {
        errorMessage += '\n\nStack Trace:\n' + error.stack;
      }
      
      throw new Error(errorMessage);
    }
  } catch (error: any) {
    throw new Error(`Failed to run code: ${error.message}`);
  }
}

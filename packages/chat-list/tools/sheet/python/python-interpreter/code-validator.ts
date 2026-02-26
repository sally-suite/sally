/**
 * 代码完整性检测器
 * 用于检测 Python 代码是否完整，避免因输出截断导致的不完整代码
 */
export class CodeValidator {
  /**
   * 检测代码是否完整
   */
  static isCodeComplete(code: string): boolean {
    // 1. 检查括号是否匹配
    if (!this.checkParenthesesBalance(code)) {
      return false;
    }
    
    // 2. 检查字符串是否闭合
    if (!this.checkStringClosure(code)) {
      return false;
    }
    
    // 3. 检查是否有未完成的控制结构
    if (this.hasIncompleteControlStructures(code)) {
      return false;
    }
    
    // 4. 检查函数定义是否合理
    if (!this.checkFunctionCompleteness(code)) {
      return false;
    }
    
    return true;
  }
  
  /**
   * 检查括号平衡
   */
  private static checkParenthesesBalance(code: string): boolean {
    const stack: string[] = [];
    const pairs = { '(': ')', '[': ']', '{': '}' };
    const open = Object.keys(pairs);
    const close = Object.values(pairs);
    
    // 忽略字符串和注释中的括号
    const cleanCode = this.removeStringsAndComments(code);
    
    for (const char of cleanCode) {
      if (open.includes(char)) {
        stack.push(char);
      } else if (close.includes(char)) {
        const last = stack.pop();
        if (!last || pairs[last as keyof typeof pairs] !== char) {
          return false;
        }
      }
    }
    
    return stack.length === 0;
  }
  
  /**
   * 检查函数完整性
   */
  private static checkFunctionCompleteness(code: string): boolean {
    // 检查是否有未闭合的函数定义
    const functionDefs = code.match(/^def\s+\w+\s*\(/gm) || [];
    
    // 如果有函数定义，检查是否有合理的结构
    if (functionDefs.length > 0) {
      // 检查是否有 return 语句或者函数体内容
      const returnStatements = (code.match(/^\s*return\s+/gm) || []).length;
      const hasBody = code.includes(':') && code.includes('\n');
      
      // 如果有函数定义但没有返回语句也没有函数体，可能不完整
      if (functionDefs.length > 0 && !hasBody) {
        return false;
      }
    }
    
    return true;
  }
  
  /**
   * 检查字符串闭合
   */
  private static checkStringClosure(code: string): boolean {
    let inSingle = false;
    let inDouble = false;
    let inTripleSingle = false;
    let inTripleDouble = false;
    let i = 0;
    
    while (i < code.length) {
      // 检查三引号
      if (code.substr(i, 3) === "'''") {
        inTripleSingle = !inTripleSingle;
        i += 3;
        continue;
      }
      if (code.substr(i, 3) === '"""') {
        inTripleDouble = !inTripleDouble;
        i += 3;
        continue;
      }
      
      // 如果不在三引号中，检查普通引号
      if (!inTripleSingle && !inTripleDouble) {
        if (code[i] === "'" && !inDouble) {
          inSingle = !inSingle;
        }
        if (code[i] === '"' && !inSingle) {
          inDouble = !inDouble;
        }
      }
      
      i++;
    }
    
    return !(inSingle || inDouble || inTripleSingle || inTripleDouble);
  }
  
  /**
   * 检查未完成的控制结构
   */
  private static hasIncompleteControlStructures(code: string): boolean {
    // 移除注释和字符串
    const cleanCode = this.removeStringsAndComments(code);
    
    // 检查最后几行是否有未完成的控制结构
    const lines = cleanCode.split('\n');
    
    // 检查最后 5 行
    const lastLines = lines.slice(-5);
    
    for (const line of lastLines) {
      const trimmed = line.trim();
      // 如果以冒号结尾，表示可能有未完成的控制结构
      if (trimmed.endsWith(':')) {
        // 检查下一行是否有缩进
        const lineIndex = lines.indexOf(line);
        if (lineIndex < lines.length - 1) {
          const nextLine = lines[lineIndex + 1].trim();
          // 下一行是空行，可能不完整
          if (nextLine === '') {
            // 再检查下一行
            if (lineIndex < lines.length - 2) {
              const nextNextLine = lines[lineIndex + 2].trim();
              if (nextNextLine === '') {
                return true;
              }
            }
          }
        }
      }
    }
    
    // 检查是否有未闭合的类定义
    const classDefs = (cleanCode.match(/^class\s+\w+/gm) || []).length;
    const classEnds = (cleanCode.match(/^\s*def\s+/gm) || []).length;
    
    // 简单检查：如果有类定义但没有方法定义，可能不完整
    if (classDefs > 0 && classEnds === 0) {
      return false; // 允许空类
    }
    
    return false;
  }
  
  /**
   * 移除字符串和注释，用于语法检查
   */
  private static removeStringsAndComments(code: string): string {
    let result = code;
    
    // 移除单行注释
    result = result.replace(/#.*/g, '');
    
    // 移除多行注释（Python风格）
    result = result.replace(/'''[\s\S]*?'''/g, '');
    result = result.replace(/"""[\s\S]*?"""/g, '');
    
    // 移除普通字符串 - 使用状态机正确处理转义引号
    result = this.removeSimpleStrings(result);
    
    return result;
  }
  
  /**
   * 移除简单的字符串（单引号和双引号），正确处理转义引号
   * 返回时将字符串完全移除，不保留任何引号
   */
  private static removeSimpleStrings(code: string): string {
    let result = '';
    let i = 0;
    
    while (i < code.length) {
      // 检查双引号字符串
      if (code[i] === '"') {
        // 检查是否是三引号
        if (code.substr(i, 3) === '"""') {
          i += 3;
          // 跳过三引号内容
          while (i < code.length - 2) {
            if (code.substr(i, 3) === '"""') {
              i += 3;
              break;
            }
            i++;
          }
          continue;
        }
        
        // 处理单行双引号字符串
        i++;
        
        // 跳过字符串内容，直到找到未转义的结束引号
        while (i < code.length) {
          if (code[i] === '\\' && i + 1 < code.length) {
            // 转义字符，跳过下一个字符
            i += 2;
          } else if (code[i] === '"') {
            // 找到结束引号
            i++;
            break;
          } else {
            i++;
          }
        }
        continue;
      }
      
      // 检查单引号字符串
      if (code[i] === "'") {
        // 检查是否是三引号
        if (code.substr(i, 3) === "'''") {
          i += 3;
          // 跳过三引号内容
          while (i < code.length - 2) {
            if (code.substr(i, 3) === "'''") {
              i += 3;
              break;
            }
            i++;
          }
          continue;
        }
        
        // 处理单行单引号字符串
        i++;
        
        // 跳过字符串内容，直到找到未转义的结束引号
        while (i < code.length) {
          if (code[i] === '\\' && i + 1 < code.length) {
            // 转义字符，跳过下一个字符
            i += 2;
          } else if (code[i] === "'") {
            // 找到结束引号
            i++;
            break;
          } else {
            i++;
          }
        }
        continue;
      }
      
      result += code[i];
      i++;
    }
    
    return result;
  }
  
  /**
   * 尝试修复不完整的代码
   */
  static tryFixIncompleteCode(code: string): { fixed: boolean; code: string } {
    let fixedCode = code;
    let hasFix = false;
    
    // 1. 尝试补全括号
    if (!this.checkParenthesesBalance(fixedCode)) {
      const openNeeded = this.countOpenBrackets(fixedCode);
      if (openNeeded.parentheses > 0) {
        fixedCode += ')'.repeat(openNeeded.parentheses);
        hasFix = true;
      }
      if (openNeeded.brackets > 0) {
        fixedCode += ']'.repeat(openNeeded.brackets);
        hasFix = true;
      }
      if (openNeeded.braces > 0) {
        fixedCode += '}'.repeat(openNeeded.braces);
        hasFix = true;
      }
    }
    
    // 2. 尝试补全字符串
    if (!this.checkStringClosure(fixedCode)) {
      const cleanCode = this.removeStringsAndComments(fixedCode);
      const singleQuoteCount = (cleanCode.match(/'/g) || []).length;
      const doubleQuoteCount = (cleanCode.match(/"/g) || []).length;
      
      if (singleQuoteCount % 2 === 1) {
        fixedCode += "'";
        hasFix = true;
      }
      if (doubleQuoteCount % 2 === 1) {
        fixedCode += '"';
        hasFix = true;
      }
    }
    
    return {
      fixed: hasFix,
      code: fixedCode
    };
  }
  
  private static countOpenBrackets(code: string): {
    parentheses: number;
    brackets: number;
    braces: number;
  } {
    const stack: string[] = [];
    const counts = { parentheses: 0, brackets: 0, braces: 0 };
    const pairs = { '(': ')', '[': ']', '{': '}' };
    const open = Object.keys(pairs);
    const close = Object.values(pairs);
    
    const cleanCode = this.removeStringsAndComments(code);
    
    for (const char of cleanCode) {
      if (open.includes(char)) {
        stack.push(char);
      } else if (close.includes(char)) {
        stack.pop();
      }
    }
    
    for (const char of stack) {
      if (char === '(') counts.parentheses++;
      if (char === '[') counts.brackets++;
      if (char === '{') counts.braces++;
    }
    
    return counts;
  }
}
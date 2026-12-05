/**
 * Code completeness checker.
 * Detects whether Python code is complete, e.g. when output was truncated mid-generation.
 */
export class CodeValidator {
  /**
   * Check whether the code appears complete.
   */
  static isCodeComplete(code: string): boolean {
    // 1. Balanced parentheses/brackets/braces
    if (!this.checkParenthesesBalance(code)) {
      return false;
    }

    // 2. Closed string literals
    if (!this.checkStringClosure(code)) {
      return false;
    }

    // 3. No dangling control structures
    if (this.hasIncompleteControlStructures(code)) {
      return false;
    }

    // 4. Reasonable function definitions
    if (!this.checkFunctionCompleteness(code)) {
      return false;
    }

    return true;
  }

  /**
   * Check bracket balance.
   */
  private static checkParenthesesBalance(code: string): boolean {
    const stack: string[] = [];
    const pairs = { '(': ')', '[': ']', '{': '}' };
    const open = Object.keys(pairs);
    const close = Object.values(pairs);

    // Ignore brackets inside strings and comments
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
   * Check function body completeness heuristics.
   */
  private static checkFunctionCompleteness(code: string): boolean {
    const functionDefs = code.match(/^def\s+\w+\s*\(/gm) || [];

    if (functionDefs.length > 0) {
      const returnStatements = (code.match(/^\s*return\s+/gm) || []).length;
      const hasBody = code.includes(':') && code.includes('\n');

      if (functionDefs.length > 0 && !hasBody) {
        return false;
      }
    }

    return true;
  }

  /**
   * Check string literal closure.
   */
  private static checkStringClosure(code: string): boolean {
    let inSingle = false;
    let inDouble = false;
    let inTripleSingle = false;
    let inTripleDouble = false;
    let i = 0;

    while (i < code.length) {
      // Triple-quoted strings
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
   * Detect incomplete control structures near the end of the file.
   */
  private static hasIncompleteControlStructures(code: string): boolean {
    const cleanCode = this.removeStringsAndComments(code);

    const lines = cleanCode.split('\n');

    const lastLines = lines.slice(-5);

    for (const line of lastLines) {
      const trimmed = line.trim();
      if (trimmed.endsWith(':')) {
        const lineIndex = lines.indexOf(line);
        if (lineIndex < lines.length - 1) {
          const nextLine = lines[lineIndex + 1].trim();
          if (nextLine === '') {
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

    const classDefs = (cleanCode.match(/^class\s+\w+/gm) || []).length;
    const classEnds = (cleanCode.match(/^\s*def\s+/gm) || []).length;

    if (classDefs > 0 && classEnds === 0) {
      return false; // allow empty class
    }

    return false;
  }

  /**
   * Remove strings and comments for syntax checks.
   */
  private static removeStringsAndComments(code: string): string {
    let result = code;

    result = result.replace(/#.*/g, '');

    result = result.replace(/'''[\s\S]*?'''/g, '');
    result = result.replace(/"""[\s\S]*?"""/g, '');

    result = this.removeSimpleStrings(result);

    return result;
  }

  /**
   * Remove single- and double-quoted strings; handles escaped quotes.
   */
  private static removeSimpleStrings(code: string): string {
    let result = '';
    let i = 0;

    while (i < code.length) {
      if (code[i] === '"') {
        if (code.substr(i, 3) === '"""') {
          i += 3;
          while (i < code.length - 2) {
            if (code.substr(i, 3) === '"""') {
              i += 3;
              break;
            }
            i++;
          }
          continue;
        }

        i++;

        while (i < code.length) {
          if (code[i] === '\\' && i + 1 < code.length) {
            i += 2;
          } else if (code[i] === '"') {
            i++;
            break;
          } else {
            i++;
          }
        }
        continue;
      }

      if (code[i] === "'") {
        if (code.substr(i, 3) === "'''") {
          i += 3;
          while (i < code.length - 2) {
            if (code.substr(i, 3) === "'''") {
              i += 3;
              break;
            }
            i++;
          }
          continue;
        }

        i++;

        while (i < code.length) {
          if (code[i] === '\\' && i + 1 < code.length) {
            i += 2;
          } else if (code[i] === "'") {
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
   * Try to repair incomplete code (brackets, strings).
   */
  static tryFixIncompleteCode(code: string): { fixed: boolean; code: string } {
    let fixedCode = code;
    let hasFix = false;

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
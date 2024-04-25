export const isEmpty = (rows: string[][][]) => {
  return rows.every((row) => {
    return row.every((item) => {
      return item.every((p) => !p);
    });
  });
};

export const incldueFirstLine = (rows: string[]) => {
  const rowStart = rows[0].split(':')[0];
  if (rows.length === 1 && rowStart == 'A1') return true;
  return false;
};

/**
 * 把列号码转成字母，如 7=>H （从0开始计算以方便数组操作）
 * @param {number} n
 * @return {string}
 * @private
 */
export function columnNum2letter(n: number) {
  return String.fromCharCode('A'.charCodeAt(0) + n);
}

/**
 * 把字母转成列号，如 H=>7 （从0开始计算以方便数组操作）
 * @param {string} l
 * @return {number}
 * @private
 */
export function letter2columnNum(l: string) {
  return l.charCodeAt(0) - 'A'.charCodeAt(0);
}

export function parseCellAddress(address: string): { row: number, column: number } | null {
  // 判断如果只是字母
  if (/^[A-Z]+$/.test(address)) {
    return { row: undefined, column: letter2columnNum(address) + 1 };
  }
  // 判断如果只是数字
  if (/^\d+$/.test(address)) {
    return { row: parseInt(address, 10), column: undefined };
  }

  // 正则表达式匹配字母和数字部分
  const match = address.match(/^([A-Z]+)(\d+)$/);

  if (match) {
    const columnLetters = match[1];
    const rowNumber = parseInt(match[2], 10);

    // 将字母部分转换为列数字
    const column = columnLetters.split('').reduce((acc, letter) => {
      return acc * 26 + letter2columnNum(letter);
    }, 0);

    // 返回结果
    return { row: rowNumber, column: column + 1 };
  }

  // 匹配失败时返回null
  return null;
}

export function numberToLetter(i: number) {
  if (i - 1 < 0) {
    return "";
  }
  const m = (i - 1) % 26; //1
  const v = (i - 1) / 26; //1.11
  let pre = "";
  if (v >= 1) {
    pre = numberToLetter(Number(v.toFixed(0)));
  }
  const char = columnNum2letter(m);
  return pre + char;
}

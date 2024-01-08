export function parseCellAddress(
address: string
): { row: number, column: number } | null {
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
    return { row: rowNumber, column: column - 1 }; // 减1因为数组索引从0开始

}

// 匹配失败时返回 null
return null;
}

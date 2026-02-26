

/**
 * 把列号码转成字母，如 27 => AA （从0开始计算以方便数组操作）
 * @param {number} n
 * @return {string}
 * @private
 */
export function columnNum2letter(n: number): string {
    let result = '';
    while (n >= 0) {
        result = String.fromCharCode((n % 26) + 'A'.charCodeAt(0)) + result;
        n = Math.floor(n / 26) - 1;
    }
    return result;
}

/**
 * 把字母转成列号，如 AA => 27 （从0开始计算以方便数组操作）
 * @param {string} l
 * @return {number}
 * @private
 */
export function letter2columnNum(l: string): number {
    let result = 0;
    for (let i = 0; i < l.length; i++) {
        result = result * 26 + (l.charCodeAt(i) - 'A'.charCodeAt(0) + 1);
    }
    return result - 1;
}


/**
 * Transpost Array
 * @param array 
 * @returns 
 */
export function transposeArray(array: string[][]): string[][] {
    var newArray = [];
    for (var i = 0; i < array[0].length; i++) {
        newArray.push([]);
        for (var j = 0; j < array.length; j++) {
            newArray[i].push(array[j][i]);
        }
    }
    return newArray;
}

export function pixelsToPoints(pixels: number) {
    const dpi = 96
    return pixels / (dpi / 72);
}

/**
 * 检查数字格式是否为日期格式
 * @param format 数字格式字符串
 * @returns 是否为日期格式
 */
export function isDateFormat(format: string | string[][]): boolean {
    if (!format || typeof format !== 'string') {
        return false;
  }
  
  const dateFormats = [
    'yyyy', 'yy', 'mmmm', 'mmm', 'mm', 'm',
    'dd', 'd', 'h', 'hh', 'ss', 's', 'AM/PM', 'am/pm'
  ];
  
  const lowerFormat = format.toLowerCase();
  return dateFormats.some(df => lowerFormat.includes(df));
}

/**
 * 将Excel日期序列号转换为JavaScript Date对象
 * Excel使用1900日期系统，1 = 1900年1月1日
 * @param serialNumber Excel日期序列号
 * @returns JavaScript Date对象
 */
export function excelSerialToDate(serialNumber: number): Date | null {
  if (typeof serialNumber !== 'number' || isNaN(serialNumber)) {
    return null;
  }
  
  // Excel 1900日期系统
  // 1 = 1900年1月1日（实际上Excel将1900年视为闰年，这是一个bug）
  // JavaScript Date从1970年1月1日开始
  // 1900年1月1日到1970年1月1日之间相差25568天
  
  // 由于Excel的1900年2月29日bug（实际上不存在这一天），需要减去2天
  const excelEpoch = new Date(1900, 0, 1);
  const daysFromExcelEpoch = serialNumber - 1;
  
  // 创建日期对象（毫秒）
  const millisecondsPerDay = 24 * 60 * 60 * 1000;
  const milliseconds = daysFromExcelEpoch * millisecondsPerDay;
  
  const date = new Date(excelEpoch.getTime() + milliseconds);
  
  // 处理Excel的小数部分（时间）
  const fractionalDays = serialNumber - Math.floor(serialNumber);
  if (fractionalDays > 0) {
    const timeMilliseconds = fractionalDays * millisecondsPerDay;
    date.setTime(date.getTime() + timeMilliseconds);
  }
  
  return date;
}

/**
 * 格式化日期为ISO字符串或其他可读格式
 * @param date Date对象
 * @returns 格式化的日期字符串
 */
export function formatDateToString(date: Date): string {
  if (!date || isNaN(date.getTime())) {
    return '';
  }
  
  // 返回ISO格式，也可以根据需要改为其他格式
  return date.toISOString().split('T')[0]; // YYYY-MM-DD
}

/**
 * 转换单元格值为可读格式（处理日期）
 * @param value 单元格值
 * @param numberFormat 数字格式
 * @returns 转换后的值
 */
export function convertCellValue(value: any, numberFormat: any): any {
  // 如果值为null、undefined或非数字，直接返回
  if (value === null || value === undefined || typeof value !== 'number') {
    return value;
  }
  
  // 检查是否为日期格式
  if (isDateFormat(numberFormat)) {
    const date = excelSerialToDate(value);
    if (date) {
      return formatDateToString(date);
    }
  }
  
  // 非日期格式，返回原值
  return value;
}

/**
 * 转换整个范围的值数组（处理日期）
 * @param values 值数组
 * @param numberFormats 数字格式数组（与values维度相同）
 * @returns 转换后的值数组
 */
export function convertRangeValues(values: any[][], numberFormats: any[][]): any[][] {
  if (!values || !Array.isArray(values)) {
    return values;
  }
  
  // 如果没有numberFormats，返回原值
  if (!numberFormats || !Array.isArray(numberFormats)) {
    return values;
  }
  
  return values.map((row, rowIndex) => {
    if (!Array.isArray(row)) return row;
    return row.map((cell, colIndex) => {
      const format = numberFormats[rowIndex] && numberFormats[rowIndex][colIndex];
      return convertCellValue(cell, format);
    });
  });
}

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


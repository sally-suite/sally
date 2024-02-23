// 创建一个上下文，匹配 locales 目录下所有的 JSON 文件
// eslint-disable-next-line no-undef
const context = require.context('./', true, /\.json$/);

// 获取所有匹配的文件路径
const keys = context.keys();

const languageFiles = keys.reduce((pre, key) => {
  const content = context(key);
  // 获取文件名，可以根据实际需要进行调整
  const names = key.replace('./', '').replace('.json', '').split('/');
  //   console.log(fileName);

  const lng = names[0];
  const ns = names[1];
  const obj = pre[lng];
  if (obj) {
    return {
      ...pre,
      [lng]: {
        ...obj,
        [ns]: content,
      },
    };
  }
  return {
    ...pre,
    [lng]: {
      [ns]: content,
    },
  };
}, {});

export default languageFiles;

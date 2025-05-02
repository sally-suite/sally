
function loadPromptAsync() {
  
  // 正确配置的 glob 导入
  const modules = import.meta.glob('./**/*.md', {
    eager: true,
    // query: { raw: true },
    as: 'raw'
  });

  const result:any = {};

  for (const [path, content] of Object.entries(modules)) {
    // 提取文件名 - 根据你的实际路径结构调整
    const match = path.match(/\/([^\/]+)\.md$/);
    if (match) {
      const fileName = match[1];
      console.log('fileName', fileName);
      result[fileName] = content;
    }
  }
  return result;
}

const prompts = loadPromptAsync();
export default prompts;
function loadLanguageAsync() {
    // 导入所有JSON文件
    const jsonModules = import.meta.glob('./**/*.json', {
      eager: true,
      import: 'default' // 导入默认导出
    });
  
    // 导入所有MD文件
    const mdModules = import.meta.glob('./**/*.md', {
      eager: true,
      as: 'raw' // 作为原始文本导入
    });
  
    const languageFiles: Record<string, any> = {};
  
    // 处理JSON文件
    for (const [path, content] of Object.entries(jsonModules)) {
      // 移除前缀'./'并分割路径
      const names = path.replace(/^\.\//, '').replace(/\.json$/, '').split('/');
      const lng = names[0];
      const ns = names[1];
  
      if (!languageFiles[lng]) {
        languageFiles[lng] = {};
      }
      
      languageFiles[lng][ns] = content;
    }
  
    // 处理MD文件
    for (const [path, content] of Object.entries(mdModules)) {
      // 移除前缀'./'并分割路径
      const names = path.replace(/^\.\//, '').replace(/\.md$/, '').split('/');
      const lng = names[0];
      const ns = names[1];
      const k = names[2];
  
      if (!languageFiles[lng]) {
        languageFiles[lng] = {};
      }
      
      if (!languageFiles[lng][ns]) {
        languageFiles[lng][ns] = {};
      }
      
      languageFiles[lng][ns][k] = content;
    }
  
    return languageFiles;
  }
  
  const languageSet = loadLanguageAsync();
  export default languageSet;
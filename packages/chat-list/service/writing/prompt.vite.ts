
function loadPromptAsync() {
  
  // Vite glob import for prompt markdown files
  const modules = import.meta.glob('./**/*.md', {
    eager: true,
    // query: { raw: true },
    as: 'raw'
  });

  const result:any = {};

  for (const [path, content] of Object.entries(modules)) {
    // Extract filename from the module path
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
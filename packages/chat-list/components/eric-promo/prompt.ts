
// eslint-disable-next-line @typescript-eslint/ban-ts-comment
//@ts-nocheck

// 创建一个上下文，匹配 locales 目录下所有的 JSON 文件
// eslint-disable-next-line no-undef
function loadPromptAsync() {
    const context = require.context('./', true, /\.html$/);

    // 获取所有匹配的文件路径
    const keys = context.keys();
    const languageFiles = keys.reduce((pre, key: string) => {
        const content = context(key);
        if (key.endsWith('.html')) {
            const names = key.replace('./', '').replace('.html', '').split('/');
            const fileName = names[1];
            return {
                ...pre,
                [fileName]: content.default
            };
        }

    }, {});
    return languageFiles;
}

const prompts = loadPromptAsync();
export default prompts;

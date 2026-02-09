
// eslint-disable-next-line @typescript-eslint/ban-ts-comment
//@ts-nocheck

// eslint-disable-next-line no-undef
function loadPromptAsync() {
    const context = require.context('./', true, /\.md$/);

    // 获取所有匹配的文件路径
    const keys = context.keys();
    const languageFiles = keys.reduce((pre, key: string) => {
        const content = context(key);
        if (key.endsWith('.md')) {
            const names = key.replace('./', '').replace('.md', '').split('/');
            const fileName = names[0];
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

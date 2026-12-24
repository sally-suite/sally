
// eslint-disable-next-line @typescript-eslint/ban-ts-comment
//@ts-nocheck

// require.context for all .md files under this directory
// eslint-disable-next-line no-undef
function loadPromptAsync() {
    const context = require.context('./', true, /\.md$/);

    // Collect matched module paths
    const keys = context.keys();
    const languageFiles = keys.reduce((pre, key: string) => {
        const content = context(key);
        if (key.endsWith('.md')) {
            const names = key.replace('./', '').replace('.md', '').split('/');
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

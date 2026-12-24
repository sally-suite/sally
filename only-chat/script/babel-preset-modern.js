/**
 * OnlyOffice 插件运行在 Chromium；preset-env 使用现代目标，
 * 避免 callCommand 序列化函数里出现 @babel/runtime helper。
 */
const babelPresetEnvModern = ['@babel/preset-env', { targets: { chrome: '80' } }];

const babelPresetsJs = [babelPresetEnvModern, '@babel/preset-react'];

const babelPresetsTs = [babelPresetEnvModern, '@babel/preset-typescript', '@babel/preset-react'];

/** 与 chat-list 相同：仅跳过 node_modules；workspace 软链解析到 packages/* 时会正常走 babel */
function babelLoaderExclude(modulePath) {
  return /[\\/]node_modules[\\/]/.test(modulePath) || /[\\/]bower_components[\\/]/.test(modulePath);
}

module.exports = {
  babelPresetsJs,
  babelPresetsTs,
  babelLoaderExclude,
};

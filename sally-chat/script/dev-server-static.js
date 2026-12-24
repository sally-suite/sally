const path = require('path');
const { FILE_VIEWER_PUBLIC_URL_PATH } = require('./file-viewer-constants.mjs');

/** Dev server: whole static tree + map `_file-viewer` → `/lib/file-viewer/`. */
function getDevServerStatic(sallyRoot = path.join(__dirname, '..')) {
  return [
    { directory: path.join(sallyRoot, 'static') },
    {
      directory: path.join(sallyRoot, 'static', '_file-viewer'),
      publicPath: FILE_VIEWER_PUBLIC_URL_PATH,
      watch: false,
    },
  ];
}

module.exports = { getDevServerStatic };
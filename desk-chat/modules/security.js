const { session } = require('electron');

// 设置证书验证和其他安全策略
function setupSecurity(logMessage) {
  logMessage('INFO', 'Setting up security policies...');

  // 信任localhost的所有证书
  session.defaultSession.setCertificateVerifyProc(function (request, callback) {
    if (request.hostname === 'localhost' || request.hostname === '127.0.0.1') {
      callback(0); // 接受证书
    } else {
      callback(-3); // 使用默认验证
    }
  });

  // 允许不安全的localhost连接
  session.defaultSession.setPermissionRequestHandler(function (
    webContents,
    permission,
    callback
  ) {
    callback(true);
  });

  // 设置忽略证书错误
  session.defaultSession.setPermissionCheckHandler(function () {
    return true;
  });

  logMessage('INFO', 'Security policies configured');
}

module.exports = {
  setupSecurity: setupSecurity,
};

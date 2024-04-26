const Drive = {
  saveImageToDrive() {
    // 获取要保存的图片URL
    var imageUrl = 'https://example.com/path/to/your/image.jpg';

    // 获取当前日期时间，用于创建唯一的文件名
    var timestamp = new Date().getTime();

    // 创建文件名，这里使用时间戳
    var fileName = 'image_' + timestamp + '.jpg';

    try {
      // 获取要保存的图片
      var imageBlob = UrlFetchApp.fetch(imageUrl).getBlob();

      // 在Google Drive中创建文件夹（如果不存在的话）
      var folder = DriveApp.createFolder('ImageFolder');

      // 在文件夹中创建图片文件
      var file = folder.createFile(imageBlob);

      // 获取文件的URL
      var fileUrl = file.getUrl();

      // 打印文件链接
      Logger.log('Image saved to Google Drive. URL: ' + fileUrl);

      // 返回文件链接
      return fileUrl;
    } catch (e) {
      // 处理错误
      Logger.log('Error: ' + e.toString());
      return 'Error saving image.';
    }
  },
};

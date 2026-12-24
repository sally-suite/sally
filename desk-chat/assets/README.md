# 应用图标说明

为了完成应用打包，你需要在这个目录下放置以下图标文件：

## 必需的图标文件：

### macOS:

- `icon.icns` - macOS 应用图标 (推荐尺寸: 1024x1024)

### Windows:

- `icon.ico` - Windows 应用图标 (推荐尺寸: 256x256)

### Linux:

- `icon.png` - Linux 应用图标 (推荐尺寸: 512x512)

## 图标制作建议：

1. 使用正方形的高质量图片
2. 建议使用矢量图形或高分辨率位图
3. 确保图标在小尺寸下仍然清晰可见
4. 可以使用在线工具将 PNG 转换为 ICO 和 ICNS 格式

## 在线转换工具：

- https://convertio.co/png-ico/
- https://convertio.co/png-icns/
- https://www.icoconverter.com/

## 临时解决方案：

如果暂时没有图标，可以注释掉 package.json 中的 icon 配置行，应用仍然可以正常打包，只是会使用默认图标。

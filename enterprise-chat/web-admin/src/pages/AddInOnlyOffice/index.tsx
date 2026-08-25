import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Button } from '@/components/ui/button';
import React, { useEffect, useState } from 'react';
import { Download, Package } from 'lucide-react';

export default function AddInOnlyOffice() {
  const [serverUrl, setServerUrl] = useState('');

  // Default to the current site origin so the packaged plugin points at the
  // correct domain; the user may edit it before downloading.
  useEffect(() => {
    setServerUrl(window.location.origin);
  }, []);

  const handleDownload = (ext?: string) => {
    const domain = serverUrl.trim() || window.location.origin;
    const query = ext ? `&ext=${ext}` : '';
    window.location.href = `/api/onlyoffice-addin/download?domain=${encodeURIComponent(domain)}${query}`;
  };

  return (
    <div className="flex flex-col w-full">
      <div className="container mx-auto py-8 max-w-4xl px-4">
        <div className="flex justify-between items-center mb-4">
          <h1 className="text-2xl font-bold">安装 OnlyOffice 插件</h1>
        </div>

        {/* Download Plugin Section */}
        <div className="bg-blue-50 border border-blue-200 rounded-lg p-6 mb-6">
          <h2 className="text-xl font-semibold text-blue-800 mb-2">{'\u{1F4E6}'} 下载插件压缩包</h2>
          <p className="text-blue-600 text-sm mb-4">
            一键打包 OnlyOffice 插件（Sally）为 ZIP 压缩包。压缩包内文件直接放在根目录，包含{' '}
            <code className="font-mono bg-blue-100 px-1.5 py-0.5 rounded">index.html</code>{' '}
            与{' '}
            <code className="font-mono bg-blue-100 px-1.5 py-0.5 rounded">config.json</code>
            ，并已将内置的服务器地址替换为下方填写的域名。
          </p>
          <div className="space-y-2 mb-4">
            <Label htmlFor="server-url">服务器域名 / IP</Label>
            <Input
              id="server-url"
              placeholder="例如：https://addin.example.com"
              value={serverUrl}
              onChange={(e) => setServerUrl(e.target.value)}
              className="max-w-md"
            />
            <p className="text-xs text-blue-500">
              已默认使用当前访问地址，可修改为服务器 IP 或内网域名。打包后插件将指向该地址。
            </p>
          </div>
          <div className="flex flex-wrap gap-3">
            <Button
              onClick={() => handleDownload()}
              disabled={!serverUrl.trim()}
              className="bg-blue-600 hover:bg-blue-700 text-white"
            >
              <Download className="mr-2 h-4 w-4" />
              下载 OnlyOffice 插件 (.zip)
            </Button>
            <Button
              onClick={() => handleDownload('plugin')}
              disabled={!serverUrl.trim()}
              className="bg-blue-600 hover:bg-blue-700 text-white"
            >
              <Download className="mr-2 h-4 w-4" />
              下载 OnlyOffice 插件 (.plugin)
            </Button>
          </div>
        </div>

        {/* Usage Guide */}
        <details className="mb-6">
          <summary className="text-lg font-semibold cursor-pointer text-gray-600 hover:text-gray-900">
            部署说明
          </summary>

          <div className="mt-4 space-y-6">
            {/* Method 1: OnlyOffice Client (Desktop) */}
            <div className="border rounded-lg p-4">
              <h3 className="font-semibold text-lg mb-3 flex items-center gap-2">
                <Package className="h-5 w-5 text-blue-600" />
                方式一：OnlyOffice 客户端版本部署（插件管理器）
              </h3>
              <p className="text-sm text-muted-foreground mb-3">
                适用于 OnlyOffice 桌面版（Desktop Editors）等客户端版本。
              </p>
              <ol className="list-decimal list-inside space-y-2 text-sm">
                <li>
                  点击上方
                  <code className="font-mono bg-muted px-1.5 py-0.5 rounded">下载 OnlyOffice 插件 (.plugin)</code>{' '}
                  按钮，得到 <code className="font-mono bg-muted px-1.5 py-0.5 rounded">doc-chat.plugin</code>。
                </li>
                <li>
                  打开 OnlyOffice 客户端，进入「插件」（Plugins）面板，点击「插件管理器」
                  （Manage Plugins）。
                </li>
                <li>
                  在插件管理器中选择「安装 / Add」并选择下载的
                  <code className="font-mono bg-muted px-1.5 py-0.5 rounded">.plugin</code> 文件进行安装。
                </li>
                <li>安装完成后，菜单栏中将出现 Sally 插件。</li>
              </ol>
            </div>

            {/* Method 2: OnlyOffice Document Server */}
            <div className="border rounded-lg p-4">
              <h3 className="font-semibold text-lg mb-3 flex items-center gap-2">
                <Package className="h-5 w-5 text-blue-600" />
                方式二：Document Server 部署（服务器端）
              </h3>
              <p className="text-sm text-muted-foreground mb-3">
                适用于自建的 OnlyOffice Document Server，将插件放到服务器插件目录中。
              </p>
              <ol className="list-decimal list-inside space-y-2 text-sm">
                <li>
                  下载插件包（<code className="font-mono bg-muted px-1.5 py-0.5 rounded">.zip</code>{' '}
                  或 <code className="font-mono bg-muted px-1.5 py-0.5 rounded">.plugin</code> 均可），解压后得到一个
                  包含 <code className="font-mono bg-muted px-1.5 py-0.5 rounded">config.json</code>、
                  <code className="font-mono bg-muted px-1.5 py-0.5 rounded">index.html</code>{' '}
                  等文件的目录。
                </li>
                <li>
                  将该目录拷贝到 Document Server 的插件目录：
                  <code className="font-mono bg-muted px-1.5 py-0.5 rounded">
                    /var/www/onlyoffice/documentserver/sdkjs-plugins
                  </code>
                </li>
                <li>
                  使用插件的 GUID 作为文件夹名：
                  <code className="font-mono bg-muted px-1.5 py-0.5 rounded">
                    {'{2EAF5639-897A-499F-9E18-BC7849C8005F}'}
                  </code>
                </li>
                <li>重启 OnlyOffice Document Server（及编辑器），菜单栏中将出现 Sally 插件。</li>
              </ol>
            </div>
          </div>
        </details>
      </div>
    </div>
  );
}

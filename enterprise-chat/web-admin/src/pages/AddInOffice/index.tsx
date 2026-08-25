import { Input } from '@/components/ui/input';
import { RadioGroup, RadioGroupItem } from '@/components/ui/radio-group';
import { Label } from '@/components/ui/label';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';
import React, { useState, useEffect } from 'react';
import officeManifest from './office-manifest.txt?raw';
import outlookManifest from './outlook-manifest.txt?raw';
import { Apple, Monitor } from 'lucide-react';
import officeMacosScript from './scripts/office-macos.sh.txt?raw';
import officeWindowsScript from './scripts/office-windows.ps1.txt?raw';

const manifest = {
  office: officeManifest,
  outlook: outlookManifest,
};

export default function Manifest() {
  const [type, setType] = useState<'office' | 'outlook'>('office');
  const [hostname, setHostname] = useState('');
  const [preview, setPreview] = useState('');
  const [ports, setPorts] = useState({ httpPort: 5893, httpsPort: 5894 });
  const [serverHost, setServerHost] = useState(window.location.origin);

  // Discover active ports from the server at startup
  useEffect(() => {
    fetch('/api/server-config')
      .then((r) => r.json())
      .then((config) => {
        setPorts({
          httpPort: config.httpPort || 5893,
          httpsPort: config.httpsPort || (config.httpPort || 5893) + 1,
        });
      })
      .catch(() => {
        // Fallback: derive ports from current window location
        const currentPort = window.location.port ? parseInt(window.location.port, 10) : 0;
        if (window.location.protocol === 'https:') {
          // Loaded inside Office add-in via HTTPS proxy
          setPorts({ httpsPort: currentPort || 5894, httpPort: (currentPort || 5894) - 1 });
        } else {
          // Loaded in Electron / browser via HTTP
          setPorts({ httpPort: currentPort || 5893, httpsPort: (currentPort || 5893) + 1 });
        }
      });
  }, []);

  useEffect(() => {
    const content = manifest[type].replace(/{hostname}/g, hostname || '{hostname}');
    setPreview(content);
  }, [type, hostname]);

  // Initialize hostname once ports are known
  useEffect(() => {
    if (ports.httpsPort) {
      const host = window.location.hostname;
      setHostname(`https://${host}:${ports.httpsPort}`);
    }
  }, [ports]);

  const handleDownload = () => {
    const content = manifest[type].replace(/{hostname}/g, hostname);
    const blob = new Blob([content], { type: 'text/plain' });
    const url = window.URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `manifest.xml`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    window.URL.revokeObjectURL(url);
  };

  const addinName = 'Sally Suite';

  const downloadOfficeScript = (platform: 'macos' | 'windows') => {
    const rawHost = serverHost
      .trim()
      .replace(/^https?:\/\//i, '')
      .replace(/\/.*$/, '')
      .replace(/:\d+$/, '');
    const host = rawHost || window.location.hostname;
    const manifestUrl = `http://${host}:${ports.httpPort}/api/manifest/office-addin.xml`;
    const httpsBase = `https://${host}:${ports.httpsPort}`;

    const template = platform === 'macos' ? officeMacosScript : officeWindowsScript;

    const content = template
      .replace(/__ADDIN_NAME__/g, addinName)
      .replace(/__MANIFEST_URL__/g, manifestUrl)
      .replace(/__HTTPS_BASE__/g, httpsBase);

    const filename =
      platform === 'macos' ? 'install-office-macos.sh' : 'install-office-windows.ps1';

    const blob = new Blob([content], { type: 'text/plain' });
    const url = window.URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    window.URL.revokeObjectURL(url);
  };

  return (
    <div className="flex flex-col w-full">
      <div className="container mx-auto py-8 max-w-4xl px-4">
        <div className="flex justify-between items-center mb-4">
          <h1 className="text-2xl font-bold">安装 Office 加载项</h1>
        </div>

        {/* Download Script Section */}
        <div className="bg-blue-50 border border-blue-200 rounded-lg p-6 mb-6">
          <h2 className="text-xl font-semibold text-blue-800 mb-2">{'\u{1F680}'} 下载安装脚本</h2>
          <p className="text-blue-600 text-sm mb-4">
            根据您的操作系统下载对应的安装脚本，然后以管理员 / root 权限在本地执行，即可自动完成加载项清单的下载与注册（HTTPS 证书由企业内部统一分配）。
          </p>
          <div className="space-y-2 mb-4">
            <Label htmlFor="server-host">服务器域名 / IP</Label>
            <Input
              id="server-host"
              placeholder="例如：http://192.168.1.10 或 https://addin.example.com"
              value={serverHost}
              onChange={(e) => setServerHost(e.target.value)}
              className="max-w-md"
            />
            <p className="text-xs text-blue-500">
              已默认使用当前访问地址，可修改为服务器 IP 或内网域名。
            </p>
          </div>
          <div className="flex flex-wrap gap-3">
            <Button
              onClick={() => downloadOfficeScript('macos')}
              className="bg-blue-600 hover:bg-blue-700 text-white"
            >
              <Apple className="mr-2 h-4 w-4" />
              下载 macOS 脚本 (.sh)
            </Button>
            <Button
              onClick={() => downloadOfficeScript('windows')}
              className="bg-blue-600 hover:bg-blue-700 text-white"
            >
              <Monitor className="mr-2 h-4 w-4" />
              下载 Windows 脚本 (.ps1)
            </Button>
          </div>
          <div className="mt-4 text-sm text-blue-600 space-y-1">
            <p>
              • macOS：在终端中运行{' '}
              <code className="font-mono bg-blue-100 px-1.5 py-0.5 rounded">
                sudo bash install-office-macos.sh
              </code>
            </p>
            <p>
              • Windows：以「管理员身份」运行 PowerShell，然后执行{' '}
              <code className="font-mono bg-blue-100 px-1.5 py-0.5 rounded">
                .\install-office-windows.ps1
              </code>
            </p>
          </div>
        </div>

        {/* Manual Install Section */}
        <details className="mb-6">
          <summary className="text-lg font-semibold cursor-pointer text-gray-600 hover:text-gray-900">
            手动安装步骤（备用）
          </summary>

          <div className="flex justify-between items-center mb-4 mt-4">
            <h2 className="text-xl font-bold">安装证书</h2>
          </div>
          <div className="space-y-4">
            <p>1. 下载根 CA 证书文件到本地计算机</p>
            <a
              className="flex items-center gap-2 text-blue-600 hover:underline"
              href="/certificates/rootCA.crt"
              target="_blank"
            >
              下载 rootCA.crt
            </a>
          </div>
          <div className="space-y-6 mt-6">
            <p>2. 根据操作系统执行以下操作</p>
            {/* Windows Instructions */}
            <div className="border rounded-lg p-4">
              <h3 className="font-semibold text-lg mb-3">Windows</h3>
              <ol className="list-decimal list-inside space-y-2 text-sm">
                <li
                  dangerouslySetInnerHTML={{
                    __html: '双击下载的 <code>rootCA.crt</code> 文件',
                  }}
                ></li>
                <li dangerouslySetInnerHTML={{ __html: '点击 <strong>安装证书...</strong> 按钮' }}></li>
                <li
                  dangerouslySetInnerHTML={{
                    __html: '选择 <strong>本地计算机</strong>，然后点击 <strong>下一步</strong>',
                  }}
                ></li>
                <li
                  dangerouslySetInnerHTML={{
                    __html: '选择 <strong>将所有证书放入下列存储区</strong>',
                  }}
                ></li>
                <li
                  dangerouslySetInnerHTML={{
                    __html:
                      '点击 <strong>浏览</strong>，选择 <strong>受信任的根证书颁发机构</strong>',
                  }}
                ></li>
                <li
                  dangerouslySetInnerHTML={{
                    __html: '点击 <strong>下一步</strong>，然后点击 <strong>完成</strong>',
                  }}
                ></li>
                <li
                  dangerouslySetInnerHTML={{
                    __html: '在安全警告对话框中点击 <strong>是</strong>',
                  }}
                ></li>
              </ol>
            </div>

            {/* macOS Instructions */}
            <div className="border rounded-lg p-4">
              <h3 className="font-semibold text-lg mb-3 text-gray-600">macOS</h3>
              <ol className="list-decimal list-inside space-y-2 text-sm">
                <li
                  dangerouslySetInnerHTML={{
                    __html: '双击下载的 <code>rootCA.crt</code> 文件',
                  }}
                ></li>
                <li>钥匙串访问将自动打开</li>
                <li>按提示输入管理员密码</li>
                <li
                  dangerouslySetInnerHTML={{
                    __html: '在 <strong>系统</strong> 钥匙串中找到该证书',
                  }}
                ></li>
                <li>双击证书打开详细信息</li>
                <li dangerouslySetInnerHTML={{ __html: '展开 <strong>信任</strong> 部分' }}></li>
                <li
                  dangerouslySetInnerHTML={{
                    __html: '将 <strong>使用此证书时</strong> 设置为 <strong>始终信任</strong>',
                  }}
                ></li>
                <li>关闭对话框，输入密码保存更改</li>
              </ol>
            </div>
          </div>


          <div className="flex justify-between items-center mb-4 mt-6">
            <h2 className="text-xl font-bold">部署清单</h2>
          </div>
          <div className="flex flex-col space-y-4">
            <div className="space-y-2">
              <Label>选择客户端</Label>
              <RadioGroup
                defaultValue="office"
                onValueChange={(value) => setType(value as 'office' | 'outlook')}
                className="flex space-x-4"
              >
                <div className="flex items-center space-x-2">
                  <RadioGroupItem value="office" id="office" />
                  <Label htmlFor="office">Office</Label>
                </div>
                <div className="flex items-center space-x-2">
                  <RadioGroupItem value="outlook" id="outlook" />
                  <Label htmlFor="outlook">Outlook</Label>
                </div>
              </RadioGroup>
            </div>

            <div className="space-y-2">
              <Label htmlFor="hostname">域名或 IP 地址</Label>
              <Input
                id="hostname"
                placeholder="请输入域名或 IP 地址"
                value={hostname}
                onChange={(e) => setHostname(e.target.value)}
              />
            </div>

            <div className="space-y-2">
              <Label>预览</Label>
              <Textarea value={preview} readOnly className="min-h-[200px] font-mono" />
            </div>
          </div>

          <div className="py-2">
            <Button onClick={handleDownload} disabled={!hostname}>
              下载
            </Button>
          </div>
        </details>
      </div>
    </div>
  );
}


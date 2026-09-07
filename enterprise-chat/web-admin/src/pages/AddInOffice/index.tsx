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

/**
 * Normalize the manifest domain input.
 * - Bare hostnames / IPs get an `https://` prefix (Office add-ins require HTTPS).
 * - Trailing slashes are stripped.
 * - Returns null for `http://` input, which Office does not support.
 */
function normalizeHttpsDomain(raw: string): string | null {
  const trimmed = raw.trim().replace(/\/+$/, '');
  if (!trimmed) return null;
  if (/^http:\/\//i.test(trimmed)) return null;
  if (/^https:\/\//i.test(trimmed)) return trimmed;
  return `https://${trimmed}`;
}

export default function Manifest() {
  const [type, setType] = useState<'office' | 'outlook'>('office');
  const [hostname, setHostname] = useState('');
  const [preview, setPreview] = useState('');
  const [httpPort, setHttpPort] = useState(3000);
  const [serverHost, setServerHost] = useState(window.location.origin);

  // Discover the HTTP download port from the server at startup.
  // Note: only the manifest/script download channel uses HTTP; the runtime
  // addresses embedded in the manifest are always HTTPS.
  useEffect(() => {
    fetch('/api/server-config')
      .then((r) => r.json())
      .then((config) => {
        setHttpPort(config.httpPort || 3000);
        // Default manifest domain: enterprise-configured https base first,
        // then the current origin upgraded to https when needed.
        if (config.httpsBase) {
          setHostname(config.httpsBase);
        } else if (window.location.protocol === 'https:') {
          setHostname(window.location.origin);
        } else {
          setHostname(`https://${window.location.hostname}`);
        }
      })
      .catch(() => {
        const currentPort = window.location.port ? parseInt(window.location.port, 10) : 0;
        setHttpPort(currentPort || 3000);
        setHostname(
          window.location.protocol === 'https:'
            ? window.location.origin
            : `https://${window.location.hostname}`
        );
      });
  }, []);

  const isHttpInput = /^http:\/\//i.test(hostname.trim());
  const normalizedHostname = normalizeHttpsDomain(hostname);
  const canDownload = !!normalizedHostname && !isHttpInput;

  useEffect(() => {
    const domain = normalizedHostname || hostname || '{hostname}';
    setPreview(manifest[type].replace(/{hostname}/g, domain));
  }, [type, hostname, normalizedHostname]);

  const handleDownload = () => {
    const domain = normalizeHttpsDomain(hostname);
    if (!domain) return;
    const content = manifest[type].replace(/{hostname}/g, domain);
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
    const input = serverHost.trim().replace(/\/+$/, '');
    const host =
      input.replace(/^https?:\/\//i, '').replace(/:\d+$/, '') || window.location.hostname;

    // The manifest download channel may use HTTP — only the add-in runtime
    // addresses embedded in the manifest must be HTTPS.
    const manifestUrl = /^https:\/\//i.test(input)
      ? `${input}/api/manifest/office-addin.xml`
      : `http://${host}:${httpPort}/api/manifest/office-addin.xml`;

    // Runtime base is always https: use the entered https domain as-is, or
    // upgrade a bare host to https (default port 443).
    const httpsBase = /^https:\/\//i.test(input) ? input : `https://${host}`;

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
            根据您的操作系统下载对应的安装脚本，然后以管理员 / root 权限在本地执行，即可自动完成加载项清单的下载与注册（加载项运行地址必须为 HTTPS，证书由企业自行准备；清单与脚本的下载地址可使用 HTTP）。
          </p>
          <div className="space-y-2 mb-4">
            <Label htmlFor="server-host">服务器域名 / IP</Label>
            <Input
              id="server-host"
              placeholder="例如：192.168.1.10 或 https://addin.example.com"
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
            <h2 className="text-xl font-bold">证书要求</h2>
          </div>
          <div className="bg-blue-50 border border-blue-200 rounded-lg p-4 text-sm text-blue-700 space-y-2">
            <p>• 加载项运行地址必须为 HTTPS，请企业自行准备受信任的 TLS 证书（企业 CA 或公共 CA 签发）。</p>
            <p>• 推荐通过反向代理（如 Nginx）为服务域名终结 TLS，服务器本身无需开启 HTTPS。</p>
            <p>• 员工电脑必须信任所用证书的签发机构（CA），否则 Office 将拒绝加载加载项。</p>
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

            <div className="bg-amber-50 border border-amber-300 rounded-lg p-4">
              <p className="font-semibold text-amber-800">⚠️ Office 加载项必须使用 HTTPS 接口</p>
              <ul className="mt-1 space-y-1 text-sm text-amber-700 list-disc list-inside">
                <li>Office 强制校验加载项地址，HTTP 接口的加载项无法加载，下方域名必须以 https:// 开头。</li>
                <li>HTTPS 方案：企业自行准备受信任的 TLS 证书（推荐通过反向代理终结 TLS），并确保员工电脑信任其签发机构。</li>
                <li>manifest 与安装脚本的下载地址可使用 HTTP，manifest 内容会自动生成 HTTPS 运行地址。</li>
              </ul>
            </div>

            <div className="space-y-2">
              <Label htmlFor="hostname">域名或 IP 地址（必须为 https:// 开头）</Label>
              <Input
                id="hostname"
                placeholder="例如：https://addin.example.com"
                value={hostname}
                onChange={(e) => setHostname(e.target.value)}
                onBlur={() => {
                  const normalized = normalizeHttpsDomain(hostname);
                  if (normalized) setHostname(normalized);
                }}
              />
              {isHttpInput && (
                <p className="text-sm text-red-600">
                  Office 加载项不支持 HTTP 地址，请填写 https:// 开头的域名。
                </p>
              )}
            </div>

            <div className="space-y-2">
              <Label>预览</Label>
              <Textarea value={preview} readOnly className="min-h-[200px] font-mono" />
            </div>
          </div>

          <div className="py-2">
            <Button onClick={handleDownload} disabled={!canDownload}>
              下载
            </Button>
          </div>
        </details>
      </div>
    </div>
  );
}


import { Input } from 'chat-list/components/ui/input'
import { RadioGroup, RadioGroupItem } from "chat-list/components/ui/radio-group"
import { Label } from "chat-list/components/ui/label"
import { Button } from "chat-list/components/ui/button"
import { Textarea } from "chat-list/components/ui/textarea"
import React, { useState, useEffect } from 'react'
import officeManifest from './office-manifest.txt'
import outlookManifest from './outlook-manifest.txt'
import { Alert, AlertTitle, AlertDescription } from 'chat-list/components/ui/alert'
import { Loader2, CheckCircle2, XCircle } from 'lucide-react'
import { SHEET_CHAT_SITE } from 'chat-list/config/site'

const manifest = {
  office: officeManifest,
  outlook: outlookManifest,
}

type InstallStatus = 'idle' | 'installing' | 'success' | 'error'

export default function Manifest() {
    const [type, setType] = useState<'office' | 'outlook'>('office')
    const [hostname, setHostname] = useState('')
    const [preview, setPreview] = useState('')
    const [installStatus, setInstallStatus] = useState<InstallStatus>('idle')
    const [installMessage, setInstallMessage] = useState('')
    const [ports, setPorts] = useState({ httpPort: 5893, httpsPort: 5894 })

    // Discover active ports from the server at startup
    useEffect(() => {
        fetch('/api/server-config')
            .then(r => r.json())
            .then(config => {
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
        const content = manifest[type].replace(/{hostname}/g, hostname || '{hostname}')
        setPreview(content)
    }, [type, hostname])

    // Initialize hostname once ports are known
    useEffect(() => {
        if (ports.httpsPort) {
            const host = window.location.hostname;
            setHostname(`https://${host}:${ports.httpsPort}`);
        }
    }, [ports])

    const handleDownload = () => {
        const content = manifest[type].replace(/{hostname}/g, hostname)
        const blob = new Blob([content], { type: 'text/plain' })
        const url = window.URL.createObjectURL(blob)
        const a = document.createElement('a')
        a.href = url
        a.download = `manifest.xml`
        document.body.appendChild(a)
        a.click()
        document.body.removeChild(a)
        window.URL.revokeObjectURL(url)
    }

    const handleOneClickInstall = async () => {
        setInstallStatus('installing')
        setInstallMessage('')

        try {
            const host = window.location.hostname;
            const res = await fetch(`${SHEET_CHAT_SITE}/api/office-addin/install`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    certUrl: `http://${host}:${ports.httpPort}/certificates/rootCA.crt`,
                    manifestUrl: `http://${host}:${ports.httpPort}/manifest/office-addin.xml`,
                    addinName: type === 'outlook' ? 'Sally for Outlook' : 'Sally Suite',
                }),
            })

            const result = await res.json()

            if (result.data?.result === 'success') {
                setInstallStatus('success')
                setInstallMessage(result.data?.message || '安装完成！')
            } else if (result.data?.result === 'script_required') {
                setInstallStatus('error')
                setInstallMessage(result.data?.message || '此平台不支持自动安装，请按照下面的手动步骤进行安装。')
            } else {
                setInstallStatus('error')
                setInstallMessage(result.message || '安装失败，请尝试下面的手动步骤。')
            }
        } catch (err: any) {
            setInstallStatus('error')
            setInstallMessage(err.message || '网络错误，请确保服务器正在运行，然后尝试下面的手动步骤。')
        }
    }

    return (
        <div className="flex flex-col w-full h-screen">
            <div className="flex-1 overflow-auto">
                <div className="container mx-auto py-8 max-w-4xl px-4">
                    <div className="flex justify-between items-center mb-4">
                        <h1 className="text-2xl font-bold">安装 Office 加载项</h1>
                    </div>

                    {/* One-click Install Section */}
                    <div className="bg-blue-50 border border-blue-200 rounded-lg p-6 mb-6">
                        <h2 className="text-xl font-semibold text-blue-800 mb-2">{'\u{1F680}'} 一键安装</h2>
                        <p className="text-blue-600 text-sm mb-4">
                            自动安装根证书并注册清单。
                            macOS 会提示 Touch ID / 密码；Windows 会显示 UAC 对话框。
                        </p>
                        <Button
                            onClick={handleOneClickInstall}
                            disabled={installStatus === 'installing'}
                            className="bg-blue-600 hover:bg-blue-700 text-white"
                        >
                            {installStatus === 'installing' ? (
                                <>
                                    <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                                    正在安装...
                                </>
                            ) : (
                                '立即安装'
                            )}
                        </Button>

                        {installStatus === 'installing' && (
                            <div className="mt-4 text-sm text-blue-600">
                                <Loader2 className="inline mr-1 h-3 w-3 animate-spin" />
                                正在下载证书并安装...
                            </div>
                        )}

                        {installStatus === 'success' && (
                            <Alert className="mt-4 bg-green-50 border-green-200">
                                <CheckCircle2 className="h-4 w-4 text-green-600" />
                                <AlertTitle className="text-green-800">安装成功</AlertTitle>
                                <AlertDescription className="text-green-700 text-sm whitespace-pre-line">
                                    {installMessage}
                                </AlertDescription>
                            </Alert>
                        )}

                        {installStatus === 'error' && (
                            <Alert className="mt-4 bg-yellow-50 border-yellow-200">
                                <XCircle className="h-4 w-4 text-yellow-600" />
                                <AlertTitle className="text-yellow-800">自动安装不可用</AlertTitle>
                                <AlertDescription className="text-yellow-700 text-sm">
                                    {installMessage}
                                </AlertDescription>
                            </Alert>
                        )}
                    </div>

                    {/* Manual Install Section */}
                    <details className="mb-6">
                        <summary className="text-lg font-semibold cursor-pointer text-gray-600 hover:text-gray-900">
                            手动安装步骤（备用）
                        </summary>

                    <div className="flex justify-between items-center mb-4 mt-4">
                        <h2 className="text-xl font-bold">安装证书
                        </h2>
                    </div>
                    <div className="space-y-4">
                        <p>
                            1. 下载根 CA 证书文件到本地计算机
                        </p>
                        <a
                            className="flex items-center gap-2 text-blue-600 hover:underline"
                            href='/certificates/rootCA.crt'
                            target='_blank'
                        >
                            下载 rootCA.crt
                        </a>
                    </div>
                    <div className="space-y-6 mt-6">
                        <p>
                            2. 根据操作系统执行以下操作
                        </p>
                        {/* Windows Instructions */}
                        <div className="border rounded-lg p-4">
                            <h3 className="font-semibold text-lg mb-3">Windows</h3>
                            <ol className="list-decimal list-inside space-y-2 text-sm">
                                <li>双击下载的 <code className="bg-gray-100 px-1 rounded">rootCA.crt</code> 文件</li>
                                <li>点击 <strong>{'\u201C'}安装证书...{'\u201D'}</strong> 按钮</li>
                                <li>选择 <strong>本地计算机</strong>，然后点击 <strong>下一步</strong></li>
                                <li>选择 <strong>将所有证书放入下列存储区</strong></li>
                                <li>点击 <strong>浏览</strong>，选择 <strong>受信任的根证书颁发机构</strong></li>
                                <li>点击 <strong>下一步</strong>，然后点击 <strong>完成</strong></li>
                                <li>在安全警告对话框中点击 <strong>是</strong></li>
                            </ol>
                        </div>

                        {/* macOS Instructions */}
                        <div className="border rounded-lg p-4">
                            <h3 className="font-semibold text-lg mb-3 text-gray-600">macOS</h3>
                            <ol className="list-decimal list-inside space-y-2 text-sm">
                                <li>双击下载的 <code className="bg-gray-100 px-1 rounded">rootCA.crt</code> 文件</li>
                                <li>钥匙串访问将自动打开</li>
                                <li>按提示输入管理员密码</li>
                                <li>在 <strong>系统</strong> 钥匙串中找到该证书</li>
                                <li>双击证书打开详细信息</li>
                                <li>展开 <strong>信任</strong> 部分</li>
                                <li>将 <strong>使用此证书时</strong> 设置为 <strong>始终信任</strong></li>
                                <li>关闭对话框，输入密码保存更改</li>
                            </ol>
                        </div>
                    </div>
                    <div className="flex justify-between items-center mb-4 mt-6">
                        <h2 className="text-xl font-bold">部署清单</h2>
                    </div>
                    <div className='flex flex-col space-y-4'>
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
                            <Textarea
                                value={preview}
                                readOnly
                                className="min-h-[200px] font-mono"
                            />
                        </div>
                    </div>

                    <div className="py-2">
                        <Button
                            onClick={handleDownload}
                            disabled={!hostname}
                        >
                            下载
                        </Button>
                    </div>
                    </details>
                </div>
            </div>
        </div>
    )
}
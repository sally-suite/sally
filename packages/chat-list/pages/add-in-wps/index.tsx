import React, { useEffect, useState } from 'react'
import { Copy, Check, Loader2, CheckCircle2, XCircle } from "lucide-react"
import { Button } from "chat-list/components/ui/button"
import { Card, CardContent, CardHeader, CardTitle } from "chat-list/components/ui/card"
import { Input } from "chat-list/components/ui/input"
import { Label } from "chat-list/components/ui/label"
import { Alert, AlertTitle, AlertDescription } from "chat-list/components/ui/alert"
import Header from 'chat-list/components/header';
import { useNavigate } from 'react-router-dom';
import macCmdTemplate from './mac-cmd.txt'
import winCmdTemplate from './win-cmd.txt'
import { SHEET_CHAT_SITE } from 'chat-list/config/site'

const CopyableCode = ({ code }: { code: string }) => {
    const [copied, setCopied] = useState(false)
    const handleCopy = () => {
        navigator.clipboard.writeText(code)
        setCopied(true)
        setTimeout(() => setCopied(false), 2000)
    }
    return (
        <div className="relative group">
            <pre className="p-4 bg-muted rounded-lg overflow-x-auto text-sm font-mono whitespace-pre-wrap break-all">
                <code>{code}</code>
            </pre>
            <Button
                variant="outline"
                size="icon"
                className="absolute top-2 right-2 h-8 w-8 opacity-0 group-hover:opacity-100 transition-opacity bg-background/80 backdrop-blur-sm"
                onClick={handleCopy}
            >
                {copied ? <Check className="h-4 w-4 text-green-500" /> : <Copy className="h-4 w-4" />}
            </Button>
        </div>
    )
}

type InstallStatus = 'idle' | 'installing' | 'success' | 'error'

export default function WpsAddinPage(props: { hideBack?: boolean }) {
    const { hideBack } = props;
    const navigate = useNavigate();
    const [displayBack] = useState(!hideBack);
    const [hostname, setHostname] = useState('http://localhost:3000')
    const [installStatus, setInstallStatus] = useState<InstallStatus>('idle')
    const [installMessage, setInstallMessage] = useState('')

    useEffect(() => {
        const hostname = window.location.hostname;
        const port = window.location.port;
        const protocol = window.location.protocol;
        const url = `${protocol}//${hostname}${port ? `:${port}` : ''}`;
        setHostname(url)
    }, [])

    const macCommand = macCmdTemplate.trim().replace(/https:\/\/www\.sally\.bot/g, hostname)

    const winCommand = winCmdTemplate.trim().replace(/https:\/\/www\.sally\.bot/g, hostname)

    const handleOneClickInstall = async () => {
        setInstallStatus('installing')
        setInstallMessage('')

        try {
            const res = await fetch(`${SHEET_CHAT_SITE}/api/wps-addin/install`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ hostname }),
            })

            const result = await res.json()

            if (result.data?.result === 'success') {
                setInstallStatus('success')
                setInstallMessage(result.data?.message || '安装完成！')
            } else if (result.data?.result === 'script_required') {
                setInstallStatus('error')
                setInstallMessage(result.data?.message || '此平台不支持自动安装，请使用下方的脚本手动安装。')
            } else {
                setInstallStatus('error')
                setInstallMessage(result.message || '安装失败，请尝试下方的手动安装步骤。')
            }
        } catch (err: any) {
            setInstallStatus('error')
            setInstallMessage(err.message || '网络错误，请确保服务器正在运行，然后尝试下方的手动安装步骤。')
        }
    }

    return (
        <div className="flex flex-col w-full h-screen">
            <div className="flex-1 overflow-auto">
                <div className="container mx-auto py-8 max-w-4xl px-4">
                    <div className="flex justify-between items-center mb-8">
                        <div>
                            <h1 className="text-3xl font-bold tracking-tight">WPS 加载项</h1>
                            <p className="text-muted-foreground mt-1">在本地或服务器上配置并安装 WPS Office 加载项。</p>
                        </div>
                    </div>

                    <div className='flex flex-col space-y-8'>

                        {/* One-click Install Section */}
                        <div className="bg-blue-50 border border-blue-200 rounded-lg p-6">
                            <h2 className="text-xl font-semibold text-blue-800 mb-2">{'\u{1F680}'} 一键安装</h2>
                            <p className="text-blue-600 text-sm mb-4">
                                自动将 WPS 加载项写入 publish.xml。请先确认上方的域名/端口配置正确。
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
                                    正在写入 publish.xml ...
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

                        <Card className="shadow-sm">
                            <CardHeader>
                                <CardTitle className="text-xl">在线安装</CardTitle>
                            </CardHeader>
                            <CardContent className="space-y-6">
                                <div className="space-y-2">
                                    <Label htmlFor="hostname" className="text-sm font-semibold text-foreground/80">域名或 IP 地址</Label>
                                    <Input
                                        id="hostname"
                                        placeholder="例如：http://localhost:3000 或 https://your-domain.com"
                                        value={hostname}
                                        onChange={(e) => setHostname(e.target.value)}
                                        className="max-w-md"
                                    />
                                </div>

                                <div className="space-y-2 pt-2 border-t">
                                    <Label className="text-sm font-semibold text-foreground/80">安装链接：</Label>
                                    <div className="p-3 bg-secondary/30 rounded-md border text-sm break-all font-mono">
                                        <a className='text-primary hover:underline hover:text-primary/80 transition-colors' href={`${hostname}/wps-doc/entry/publish.html`} target='_blank' rel="noreferrer">
                                            {`${hostname}/wps-doc/entry/publish.html`}
                                        </a>
                                    </div>
                                </div>
                            </CardContent>
                        </Card>

                        <Card className="shadow-sm overflow-hidden">
                            <CardHeader className="bg-muted/30 border-b">
                                <CardTitle className="text-xl">脚本安装 （Windows/Mac）</CardTitle>
                            </CardHeader>
                            <CardContent className="space-y-8 py-6">
                                <div className="flex items-center gap-2 p-3 bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-900/50 rounded-lg text-amber-800 dark:text-amber-200 text-sm">
                                    <span className="flex-shrink-0 text-lg">💡</span>
                                    <p>在终端或 CMD 中复制并粘贴以下命令即可：</p>
                                </div>

                                <div className="space-y-6">
                                    <div className="space-y-3">
                                        <div className="flex items-center gap-2">
                                            <span className="w-8 h-8 rounded-full bg-primary/10 flex items-center justify-center text-primary font-bold text-xs">01</span>
                                            <h3 className="text-lg font-semibold capitalize">macOS (终端)</h3>
                                        </div>
                                        <p className="text-sm text-muted-foreground ml-10">拷贝并粘贴以下命令到终端中：</p>
                                        <div className="ml-10">
                                            <CopyableCode code={macCommand} />
                                        </div>
                                    </div>

                                    <div className="space-y-3">
                                        <div className="flex items-center gap-2">
                                            <span className="w-8 h-8 rounded-full bg-primary/10 flex items-center justify-center text-primary font-bold text-xs">02</span>
                                            <h3 className="text-lg font-semibold capitalize">Windows (CMD)</h3>
                                        </div>
                                        <div className="ml-10 space-y-3">
                                            <p className="text-sm text-muted-foreground">
                                                使用快捷键 <kbd className="px-2 py-1 rounded border bg-muted text-xs font-sans font-bold shadow-sm">Win + R</kbd> 打开运行窗口，输入 <code className="text-xs font-mono bg-muted-foreground/10 px-1.5 py-0.5 rounded font-bold">cmd</code> 并回车。
                                            </p>
                                            <p className="text-sm">拷贝并粘贴以下命令到 CMD 中：</p>
                                            <CopyableCode code={winCommand} />
                                        </div>
                                    </div>
                                </div>

                                <div className="bg-blue-50 dark:bg-blue-950/40 p-5 rounded-xl border border-blue-100 dark:border-blue-900/50 text-blue-900 dark:text-blue-100 text-sm relative overflow-hidden">
                                    <div className="absolute top-0 left-0 w-1 h-full bg-blue-500" />
                                    <p className="leading-relaxed">
                                        命令执行完成以后，重新启动 <strong>WPS</strong>，如果出现授权弹窗，点击 <strong>确认</strong> 即可。稍等片刻，菜单栏中将出现 <strong>Sally</strong>。
                                    </p>
                                </div>
                            </CardContent>
                        </Card>
                    </div>
                </div>
            </div>
        </div>
    )
}

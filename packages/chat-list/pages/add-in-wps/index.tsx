import React, { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Copy, Check, Loader2, CheckCircle2, XCircle } from "lucide-react"
import { Button } from "chat-list/components/ui/button"
import { Card, CardContent, CardHeader, CardTitle } from "chat-list/components/ui/card"
import { Input } from "chat-list/components/ui/input"
import { Label } from "chat-list/components/ui/label"
import { Alert, AlertTitle, AlertDescription } from "chat-list/components/ui/alert"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "chat-list/components/ui/tabs"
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

// ─────────────────────────────────────────────
// WPS 2020+ Tab Content
// ─────────────────────────────────────────────
function Wps2020Tab({ hostname, onHostnameChange }: { hostname: string; onHostnameChange: (v: string) => void }) {
    const { t, i18n } = useTranslation(['admin'])
    const [installStatus, setInstallStatus] = useState<InstallStatus>('idle')
    const [installMessage, setInstallMessage] = useState('')

    const macCommand = macCmdTemplate.trim().replace(/https:\/\/www\.sally\.bot/g, hostname)
    const winCommand = winCmdTemplate.trim().replace(/https:\/\/www\.sally\.bot/g, hostname)

    const handleOneClickInstall = async () => {
        setInstallStatus('installing')
        setInstallMessage('')

        try {
            const res = await fetch(`${SHEET_CHAT_SITE}/api/wps-addin/install`, {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    'x-lang': i18n.language,
                },
                body: JSON.stringify({ hostname }),
            })

            const result = await res.json()

            if (result.data?.result === 'success') {
                setInstallStatus('success')
                setInstallMessage(result.data?.message || t('add_in_wps.install_complete'))
            } else if (result.data?.result === 'script_required') {
                setInstallStatus('error')
                setInstallMessage(result.data?.message || t('add_in_wps.platform_not_supported'))
            } else {
                setInstallStatus('error')
                setInstallMessage(result.message || t('add_in_wps.install_failed'))
            }
        } catch (err: any) {
            setInstallStatus('error')
            setInstallMessage(err.message || t('add_in_wps.network_error'))
        }
    }

    return (
        <div className='flex flex-col space-y-8'>
            {/* One-click Install Section */}
            <div className="bg-blue-50 border border-blue-200 rounded-lg p-6">
                <h2 className="text-xl font-semibold text-blue-800 mb-2">{'\u{1F680}'} {t('add_in_wps.one_click_install')}</h2>
                <p className="text-blue-600 text-sm mb-4">
                    {t('add_in_wps.one_click_install_desc')}
                </p>
                <Button
                    onClick={handleOneClickInstall}
                    disabled={installStatus === 'installing'}
                    className="bg-blue-600 hover:bg-blue-700 text-white"
                >
                    {installStatus === 'installing' ? (
                        <>
                            <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                            {t('add_in_wps.installing')}
                        </>
                    ) : (
                        t('add_in_wps.install_now')
                    )}
                </Button>

                {installStatus === 'installing' && (
                    <div className="mt-4 text-sm text-blue-600">
                        <Loader2 className="inline mr-1 h-3 w-3 animate-spin" />
                        {t('add_in_wps.writing_publish_xml')}
                    </div>
                )}

                {installStatus === 'success' && (
                    <Alert className="mt-4 bg-green-50 border-green-200">
                        <CheckCircle2 className="h-4 w-4 text-green-600" />
                        <AlertTitle className="text-green-800">{t('add_in_wps.install_success')}</AlertTitle>
                        <AlertDescription className="text-green-700 text-sm whitespace-pre-line">
                            {installMessage}
                        </AlertDescription>
                    </Alert>
                )}

                {installStatus === 'error' && (
                    <Alert className="mt-4 bg-yellow-50 border-yellow-200">
                        <XCircle className="h-4 w-4 text-yellow-600" />
                        <AlertTitle className="text-yellow-800">{t('add_in_wps.auto_install_unavailable')}</AlertTitle>
                        <AlertDescription className="text-yellow-700 text-sm">
                            {installMessage}
                        </AlertDescription>
                    </Alert>
                )}
            </div>

            <Card className="shadow-sm">
                <CardHeader>
                    <CardTitle className="text-xl">{t('add_in_wps.online_install')}</CardTitle>
                </CardHeader>
                <CardContent className="space-y-6">
                    <div className="space-y-2">
                        <Label htmlFor="hostname" className="text-sm font-semibold text-foreground/80">{t('add_in_wps.hostname_label')}</Label>
                        <Input
                            id="hostname"
                            placeholder={t('add_in_wps.hostname_placeholder')}
                            value={hostname}
                            onChange={(e) => onHostnameChange(e.target.value)}
                            className="max-w-md"
                        />
                    </div>

                    <div className="space-y-2 pt-2 border-t">
                        <Label className="text-sm font-semibold text-foreground/80">{t('add_in_wps.install_link')}</Label>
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
                    <CardTitle className="text-xl">{t('add_in_wps.script_install')}</CardTitle>
                </CardHeader>
                <CardContent className="space-y-8 py-6">
                    <div className="flex items-center gap-2 p-3 bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-900/50 rounded-lg text-amber-800 dark:text-amber-200 text-sm">
                        <span className="flex-shrink-0 text-lg">💡</span>
                        <p>{t('add_in_wps.script_tip')}</p>
                    </div>

                    <div className="space-y-6">
                        <div className="space-y-3">
                            <div className="flex items-center gap-2">
                                <span className="w-8 h-8 rounded-full bg-primary/10 flex items-center justify-center text-primary font-bold text-xs">01</span>
                                <h3 className="text-lg font-semibold capitalize">{t('add_in_wps.macos_terminal')}</h3>
                            </div>
                            <p className="text-sm text-muted-foreground ml-10">{t('add_in_wps.copy_paste_terminal')}</p>
                            <div className="ml-10">
                                <CopyableCode code={macCommand} />
                            </div>
                        </div>

                        <div className="space-y-3">
                            <div className="flex items-center gap-2">
                                <span className="w-8 h-8 rounded-full bg-primary/10 flex items-center justify-center text-primary font-bold text-xs">02</span>
                                <h3 className="text-lg font-semibold capitalize">{t('add_in_wps.windows_cmd')}</h3>
                            </div>
                            <div className="ml-10 space-y-3">
                                <p className="text-sm text-muted-foreground">
                                    <span dangerouslySetInnerHTML={{ __html: t('add_in_wps.win_run_hint') }}></span>
                                </p>
                                <p className="text-sm">{t('add_in_wps.copy_paste_cmd')}</p>
                                <CopyableCode code={winCommand} />
                            </div>
                        </div>
                    </div>

                    <div className="bg-blue-50 dark:bg-blue-950/40 p-5 rounded-xl border border-blue-100 dark:border-blue-900/50 text-blue-900 dark:text-blue-100 text-sm relative overflow-hidden">
                        <div className="absolute top-0 left-0 w-1 h-full bg-blue-500" />
                        <p className="leading-relaxed" dangerouslySetInnerHTML={{ __html: t('add_in_wps.restart_wps_tip') }}></p>
                    </div>
                </CardContent>
            </Card>
        </div>
    )
}

// ─────────────────────────────────────────────
// WPS 2019+ Tab Content
// ─────────────────────────────────────────────
function Wps2019Tab({ hostname }: { hostname: string }) {
    const { t, i18n } = useTranslation(['admin'])
    const [installStatus, setInstallStatus] = useState<InstallStatus>('idle')
    const [installMessage, setInstallMessage] = useState('')
    const [jspluginsXml, setJspluginsXml] = useState('')
    const [oemIni, setOemIni] = useState('')

    // Fetch generated content on mount / hostname change
    useEffect(() => {
        const fetchContent = async () => {
            try {
                const res = await fetch(`${SHEET_CHAT_SITE}/api/wps-addin/jsplugins-xml?hostname=${encodeURIComponent(hostname)}`, {
                    headers: {
                        'x-lang': i18n.language,
                    },
                })
                const result = await res.json()
                if (result.data) {
                    setJspluginsXml(result.data.jspluginsXml)
                    setOemIni(result.data.oemIni)
                }
            } catch {
                // Silently fail; user can still use manual install
            }
        }
        fetchContent()
    }, [hostname])

    const handleOneClickInstall = async () => {
        setInstallStatus('installing')
        setInstallMessage('')

        try {
            const res = await fetch(`${SHEET_CHAT_SITE}/api/wps-addin/install-wps2019`, {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    'x-lang': i18n.language,
                },
                body: JSON.stringify({ hostname }),
            })

            const result = await res.json()

            if (result.data?.result === 'success') {
                setInstallStatus('success')
                setInstallMessage(result.data?.message || t('add_in_wps.install_complete'))
            } else if (result.data?.result === 'script_required') {
                setInstallStatus('error')
                setInstallMessage(result.data?.message || t('add_in_wps.platform_not_supported'))
            } else {
                setInstallStatus('error')
                setInstallMessage(result.message || t('add_in_wps.install_failed'))
            }
        } catch (err: any) {
            setInstallStatus('error')
            setInstallMessage(err.message || t('add_in_wps.network_error'))
        }
    }

    // Manual install commands
    const jspluginsUrl = `${hostname}/api/wps-addin/jsplugins.xml`
    const macManualCommand = `# 1. 创建 oem.ini 文件
cat > "/Applications/WPS Office.app/Contents/Resources/office6/cfgs/oem.ini" << 'EOF'
[Setup]
JSPluginsServer=${jspluginsUrl}
EOF

echo "[SUCCESS] WPS 2019+ 插件配置完成！请重启 WPS Office"`

    const winManualCommand = `@echo off
chcp 65001 > nul

:: 查找 WPS 安装目录下的 cfgs 文件夹
set "WPS_CFGS="
for /d %%i in ("%ProgramFiles%\\Kingsoft\\WPS Office\\*") do (
    if exist "%%i\\office6\\cfgs" set "WPS_CFGS=%%i\\office6\\cfgs"
)
for /d %%i in ("%ProgramFiles(x86)%\\Kingsoft\\WPS Office\\*") do (
    if exist "%%i\\office6\\cfgs" set "WPS_CFGS=%%i\\office6\\cfgs"
)

if "%WPS_CFGS%"=="" (
    echo [ERROR] 未找到 WPS Office 安装目录，请确认已安装 WPS Office。
    pause
    exit /b 1
)

:: 写入 oem.ini
echo [Setup]> "%WPS_CFGS%\\oem.ini"
echo JSPluginsServer=${jspluginsUrl}>> "%WPS_CFGS%\\oem.ini"

echo [SUCCESS] WPS 2019+ 插件配置完成！请重启 WPS Office
pause`

    return (
        <div className='flex flex-col space-y-8'>
            {/* Description */}
            <div className="bg-purple-50 border border-purple-200 rounded-lg p-6">
                <h2 className="text-xl font-semibold text-purple-800 mb-2">{t('add_in_wps.wps2019_title')}</h2>
                <p className="text-purple-600 text-sm mb-2">
                    {t('add_in_wps.wps2019_desc')}
                </p>
                <p className="text-purple-600 text-sm">
                    {t('add_in_wps.wps2019_config')}
                </p>
            </div>

            {/* One-click Install Section */}
            <div className="bg-purple-50 border border-purple-200 rounded-lg p-6">
                <h2 className="text-xl font-semibold text-purple-800 mb-2">{'\u{1F680}'} {t('add_in_wps.one_click_install')}</h2>
                <p className="text-purple-600 text-sm mb-4">
                    {t('add_in_wps.wps2019_auto_desc')}
                </p>
                <Button
                    onClick={handleOneClickInstall}
                    disabled={installStatus === 'installing'}
                    className="bg-purple-600 hover:bg-purple-700 text-white"
                >
                    {installStatus === 'installing' ? (
                        <>
                            <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                            {t('add_in_wps.installing')}
                        </>
                    ) : (
                        t('add_in_wps.install_now')
                    )}
                </Button>

                {installStatus === 'installing' && (
                    <div className="mt-4 text-sm text-purple-600">
                        <Loader2 className="inline mr-1 h-3 w-3 animate-spin" />
                        {t('add_in_wps.writing_oem_ini')}
                    </div>
                )}

                {installStatus === 'success' && (
                    <Alert className="mt-4 bg-green-50 border-green-200">
                        <CheckCircle2 className="h-4 w-4 text-green-600" />
                        <AlertTitle className="text-green-800">{t('add_in_wps.install_success')}</AlertTitle>
                        <AlertDescription className="text-green-700 text-sm whitespace-pre-line">
                            {installMessage}
                        </AlertDescription>
                    </Alert>
                )}

                {installStatus === 'error' && (
                    <Alert className="mt-4 bg-yellow-50 border-yellow-200">
                        <XCircle className="h-4 w-4 text-yellow-600" />
                        <AlertTitle className="text-yellow-800">{t('add_in_wps.auto_install_unavailable')}</AlertTitle>
                        <AlertDescription className="text-yellow-700 text-sm">
                            {installMessage}
                        </AlertDescription>
                    </Alert>
                )}
            </div>

            {/* Preview: jsplugins.xml */}
            <Card className="shadow-sm overflow-hidden">
                <CardHeader className="bg-muted/30 border-b">
                    <CardTitle className="text-xl">{t('add_in_wps.jsplugins_preview')}</CardTitle>
                </CardHeader>
                <CardContent className="py-4">
                    <p className="text-sm text-muted-foreground mb-3">
                        {t('add_in_wps.jsplugins_desc')}
                    </p>
                    <div className="p-3 bg-secondary/30 rounded-md border text-sm break-all font-mono mb-4">
                        <a className='text-primary hover:underline hover:text-primary/80 transition-colors' href={`${hostname}/api/wps-addin/jsplugins.xml`} target='_blank' rel="noreferrer">
                            {`${hostname}/api/wps-addin/jsplugins.xml`}
                        </a>
                    </div>
                    {jspluginsXml && <CopyableCode code={jspluginsXml} />}
                </CardContent>
            </Card>

            {/* Preview: oem.ini */}
            <Card className="shadow-sm overflow-hidden">
                <CardHeader className="bg-muted/30 border-b">
                    <CardTitle className="text-xl">{t('add_in_wps.oem_ini_config')}</CardTitle>
                </CardHeader>
                <CardContent className="py-4">
                    <p className="text-sm text-muted-foreground mb-3">
                        {t('add_in_wps.oem_ini_desc')}
                    </p>
                    {oemIni && <CopyableCode code={oemIni} />}
                </CardContent>
            </Card>

            {/* Manual Script Installation */}
            <Card className="shadow-sm overflow-hidden">
                <CardHeader className="bg-muted/30 border-b">
                    <CardTitle className="text-xl">{t('add_in_wps.script_install')}</CardTitle>
                </CardHeader>
                <CardContent className="space-y-8 py-6">
                    <div className="flex items-center gap-2 p-3 bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-900/50 rounded-lg text-amber-800 dark:text-amber-200 text-sm">
                        <span className="flex-shrink-0 text-lg">💡</span>
                        <p>{t('add_in_wps.script_alt_tip')}</p>
                    </div>

                    <div className="space-y-6">
                        <div className="space-y-3">
                            <div className="flex items-center gap-2">
                                <span className="w-8 h-8 rounded-full bg-primary/10 flex items-center justify-center text-primary font-bold text-xs">01</span>
                                <h3 className="text-lg font-semibold capitalize">{t('add_in_wps.macos_terminal')}</h3>
                            </div>
                            <p className="text-sm text-muted-foreground ml-10">{t('add_in_wps.copy_paste_terminal')}</p>
                            <div className="ml-10">
                                <CopyableCode code={macManualCommand} />
                            </div>
                        </div>

                        <div className="space-y-3">
                            <div className="flex items-center gap-2">
                                <span className="w-8 h-8 rounded-full bg-primary/10 flex items-center justify-center text-primary font-bold text-xs">02</span>
                                <h3 className="text-lg font-semibold capitalize">{t('add_in_wps.windows_cmd')}</h3>
                            </div>
                            <div className="ml-10 space-y-3">
                                <p className="text-sm text-muted-foreground">
                                    <span dangerouslySetInnerHTML={{ __html: t('add_in_wps.win_run_hint') }}></span>
                                </p>
                                <p className="text-sm">{t('add_in_wps.copy_paste_cmd')}</p>
                                <CopyableCode code={winManualCommand} />
                            </div>
                        </div>
                    </div>

                    <div className="bg-purple-50 dark:bg-purple-950/40 p-5 rounded-xl border border-purple-100 dark:border-purple-900/50 text-purple-900 dark:text-purple-100 text-sm relative overflow-hidden">
                        <div className="absolute top-0 left-0 w-1 h-full bg-purple-500" />
                        <p className="leading-relaxed" dangerouslySetInnerHTML={{ __html: t('add_in_wps.restart_wps2019_tip') }}></p>
                    </div>
                </CardContent>
            </Card>
        </div>
    )
}

// ─────────────────────────────────────────────
// Main Page
// ─────────────────────────────────────────────
export default function WpsAddinPage(props: { hideBack?: boolean }) {
    const { t } = useTranslation(['admin'])
    const { hideBack } = props;
    const navigate = useNavigate();
    const [displayBack] = useState(!hideBack);
    const [hostname, setHostname] = useState('http://localhost:3000')

    useEffect(() => {
        const hostname = window.location.hostname;
        const port = window.location.port;
        const protocol = window.location.protocol;
        const url = `${protocol}//${hostname}${port ? `:${port}` : ''}`;
        setHostname(url)
    }, [])

    return (
        <div className="flex flex-col w-full h-screen">
            <div className="flex-1 overflow-auto">
                <div className="container mx-auto py-8 max-w-4xl px-4">
                    <div className="flex justify-between items-center mb-8">
                        <div>
                            <h1 className="text-3xl font-bold tracking-tight">{t('add_in_wps.title')}</h1>
                            <p className="text-muted-foreground mt-1">{t('add_in_wps.description')}</p>
                        </div>
                    </div>
                     <Wps2020Tab hostname={hostname} onHostnameChange={setHostname} />
                </div>
            </div>
        </div>
    )
}
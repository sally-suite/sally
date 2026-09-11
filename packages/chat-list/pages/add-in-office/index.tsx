import { Input } from 'chat-list/components/ui/input'
import { RadioGroup, RadioGroupItem } from "chat-list/components/ui/radio-group"
import { Label } from "chat-list/components/ui/label"
import { Button } from "chat-list/components/ui/button"
import { Textarea } from "chat-list/components/ui/textarea"
import React, { useState, useEffect } from 'react'
import { useTranslation } from 'react-i18next'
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
    const { t, i18n } = useTranslation(['admin', 'base'])
    const [type, setType] = useState<'office' | 'outlook'>('office')
    const [hostname, setHostname] = useState('')
    const [siteName, setSiteName] = useState('Sally Suite')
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
        const content = manifest[type]
            .replace(/{hostname}/g, hostname || '{hostname}')
            .replace(/{site_name}/g, siteName || '{site_name}')
        setPreview(content)
    }, [type, hostname, siteName])

    // Initialize hostname once ports are known
    useEffect(() => {
        if (ports.httpsPort) {
            const host = window.location.hostname;
            setHostname(`https://${host}:${ports.httpsPort}`);
        }
    }, [ports])

    const handleDownload = () => {
        const content = manifest[type]
            .replace(/{hostname}/g, hostname)
            .replace(/{site_name}/g, siteName)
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
                headers: {
                    'Content-Type': 'application/json',
                    'x-lang': i18n.language,
                },
                body: JSON.stringify({
                    certUrl: `http://${host}:${ports.httpPort}/certificates/rootCA.crt`,
                    manifestUrl: `http://${host}:${ports.httpPort}/api/manifest/office-addin.xml`,
                    addinName: 'Sally Suite'
                }),
            })

            const result = await res.json()

            if (result.data?.result === 'success') {
                setInstallStatus('success')
                setInstallMessage(result.data?.message || t('add_in_office.install_complete'))
            } else if (result.data?.result === 'script_required') {
                setInstallStatus('error')
                setInstallMessage(result.data?.message || t('add_in_office.platform_not_supported'))
            } else {
                setInstallStatus('error')
                setInstallMessage(result.message || t('add_in_office.install_failed'))
            }
        } catch (err: any) {
            setInstallStatus('error')
            setInstallMessage(err.message || t('add_in_office.network_error'))
        }
    }

    return (
        <div className="flex flex-col w-full h-screen">
            <div className="flex-1 overflow-auto">
                <div className="container mx-auto py-8 max-w-4xl px-4">
                    <div className="flex justify-between items-center mb-4">
                        <h1 className="text-2xl font-bold">{t('add_in_office.title')}</h1>
                    </div>

                    {/* One-click Install Section */}
                    <div className="bg-blue-50 border border-blue-200 rounded-lg p-6 mb-6">
                        <h2 className="text-xl font-semibold text-blue-800 mb-2">{'\u{1F680}'} {t('add_in_office.one_click_install')}</h2>
                        <p className="text-blue-600 text-sm mb-4">
                            {t('add_in_office.one_click_install_desc')}
                        </p>
                        <Button
                            onClick={handleOneClickInstall}
                            disabled={installStatus === 'installing'}
                            className="bg-blue-600 hover:bg-blue-700 text-white"
                        >
                            {installStatus === 'installing' ? (
                                <>
                                    <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                                    {t('add_in_office.installing')}
                                </>
                            ) : (
                                t('add_in_office.install_now')
                            )}
                        </Button>

                        {installStatus === 'installing' && (
                            <div className="mt-4 text-sm text-blue-600">
                                <Loader2 className="inline mr-1 h-3 w-3 animate-spin" />
                                {t('add_in_office.installing_cert')}
                            </div>
                        )}

                        {installStatus === 'success' && (
                            <Alert className="mt-4 bg-green-50 border-green-200">
                                <CheckCircle2 className="h-4 w-4 text-green-600" />
                                <AlertTitle className="text-green-800">{t('add_in_office.install_success')}</AlertTitle>
                                <AlertDescription className="text-green-700 text-sm whitespace-pre-line">
                                    {installMessage}
                                </AlertDescription>
                            </Alert>
                        )}

                        {installStatus === 'error' && (
                            <Alert className="mt-4 bg-yellow-50 border-yellow-200">
                                <XCircle className="h-4 w-4 text-yellow-600" />
                                <AlertTitle className="text-yellow-800">{t('add_in_office.auto_install_unavailable')}</AlertTitle>
                                <AlertDescription className="text-yellow-700 text-sm">
                                    {installMessage}
                                </AlertDescription>
                            </Alert>
                        )}
                    </div>

                    {/* Manual Install Section */}
                    <details className="mb-6">
                        <summary className="text-lg font-semibold cursor-pointer text-gray-600 hover:text-gray-900">
                            {t('add_in_office.manual_install_steps')}
                        </summary>

                    <div className="flex justify-between items-center mb-4 mt-4">
                        <h2 className="text-xl font-bold">{t('add_in_office.install_certificate')}
                        </h2>
                    </div>
                    <div className="space-y-4">
                        <p>
                            1. {t('add_in_office.download_ca_cert')}
                        </p>
                        <a
                            className="flex items-center gap-2 text-blue-600 hover:underline"
                            href='/certificates/rootCA.crt'
                            target='_blank'
                        >
                            {t('add_in_office.download_ca_file')}
                        </a>
                    </div>
                    <div className="space-y-6 mt-6">
                        <p>
                            2. {t('add_in_office.follow_os_instructions')}
                        </p>
                        {/* Windows Instructions */}
                        <div className="border rounded-lg p-4">
                            <h3 className="font-semibold text-lg mb-3">{t('add_in_office.windows')}</h3>
                            <ol className="list-decimal list-inside space-y-2 text-sm">
                                <li dangerouslySetInnerHTML={{ __html: t('add_in_office.win_step1') }}></li>
                                <li dangerouslySetInnerHTML={{ __html: t('add_in_office.win_step2') }}></li>
                                <li dangerouslySetInnerHTML={{ __html: t('add_in_office.win_step3') }}></li>
                                <li dangerouslySetInnerHTML={{ __html: t('add_in_office.win_step4') }}></li>
                                <li dangerouslySetInnerHTML={{ __html: t('add_in_office.win_step5') }}></li>
                                <li dangerouslySetInnerHTML={{ __html: t('add_in_office.win_step6') }}></li>
                                <li dangerouslySetInnerHTML={{ __html: t('add_in_office.win_step7') }}></li>
                            </ol>
                        </div>

                        {/* macOS Instructions */}
                        <div className="border rounded-lg p-4">
                            <h3 className="font-semibold text-lg mb-3 text-gray-600">{t('add_in_office.macos')}</h3>
                            <ol className="list-decimal list-inside space-y-2 text-sm">
                                <li dangerouslySetInnerHTML={{ __html: t('add_in_office.mac_step1') }}></li>
                                <li>{t('add_in_office.mac_step2')}</li>
                                <li>{t('add_in_office.mac_step3')}</li>
                                <li dangerouslySetInnerHTML={{ __html: t('add_in_office.mac_step4') }}></li>
                                <li>{t('add_in_office.mac_step5')}</li>
                                <li dangerouslySetInnerHTML={{ __html: t('add_in_office.mac_step6') }}></li>
                                <li dangerouslySetInnerHTML={{ __html: t('add_in_office.mac_step7') }}></li>
                                <li>{t('add_in_office.mac_step8')}</li>
                            </ol>
                        </div>
                    </div>
                    <div className="flex justify-between items-center mb-4 mt-6">
                        <h2 className="text-xl font-bold">{t('add_in_office.deploy_manifest')}</h2>
                    </div>
                    <div className='flex flex-col space-y-4'>
                        <div className="space-y-2">
                            <Label>{t('add_in_office.select_client')}</Label>
                            <RadioGroup
                                defaultValue="office"
                                onValueChange={(value) => setType(value as 'office' | 'outlook')}
                                className="flex space-x-4"
                            >
                                <div className="flex items-center space-x-2">
                                    <RadioGroupItem value="office" id="office" />
                                    <Label htmlFor="office">{t('add_in_office.office')}</Label>
                                </div>
                                <div className="flex items-center space-x-2">
                                    <RadioGroupItem value="outlook" id="outlook" />
                                    <Label htmlFor="outlook">{t('add_in_office.outlook')}</Label>
                                </div>
                            </RadioGroup>
                        </div>

                        <div className="space-y-2">
                            <Label htmlFor="hostname">{t('add_in_office.hostname_label')}</Label>
                            <Input
                                id="hostname"
                                placeholder={t('add_in_office.hostname_placeholder')}
                                value={hostname}
                                onChange={(e) => setHostname(e.target.value)}
                            />
                        </div>

                        <div className="space-y-2">
                            <Label htmlFor="site-name">{t('add_in_office.site_name_label')}</Label>
                            <Input
                                id="site-name"
                                placeholder={t('add_in_office.site_name_placeholder')}
                                value={siteName}
                                onChange={(e) => setSiteName(e.target.value)}
                            />
                        </div>

                        <div className="space-y-2">
                            <Label>{t('add_in_office.preview')}</Label>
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
                            {t('base:common.download')}
                        </Button>
                    </div>
                    </details>
                </div>
            </div>
        </div>
    )
}
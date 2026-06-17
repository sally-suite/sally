import { Input } from 'chat-list/components/ui/input'
import { RadioGroup, RadioGroupItem } from "chat-list/components/ui/radio-group"
import { Label } from "chat-list/components/ui/label"
import { Button } from "chat-list/components/ui/button"
import { Textarea } from "chat-list/components/ui/textarea"
import React, { useState, useEffect } from 'react'
import formulaManifest from './formula-manifest.txt'
import officeManifest from './office-manifest.txt'
import outlookManifest from './outlook-manifest.txt'

const manifest = {
  office: officeManifest,
  outlook: outlookManifest,
  formula: formulaManifest
}


export default function Manifest() {
    const [type, setType] = useState<'office' | 'outlook' | 'formula'>('office')
    const [hostname, setHostname] = useState('')
    const [preview, setPreview] = useState('')

    useEffect(() => {
        const content = manifest[type].replace(/{hostname}/g, hostname || '{hostname}')
        setPreview(content)
    }, [type, hostname])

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
    useEffect(() => {
        const hostname = window.location.hostname;
        const port = 5894;
        // const protocol = window.location.protocol;
        const url = `https://${hostname}${port ? `:${port}` : ''}`;
        setHostname(url)
    }, [])

    return (
        <div className="flex flex-col w-full h-screen">
            <div className="flex-1 overflow-auto">
                <div className="container mx-auto py-8 max-w-4xl px-4">
                    <div className="flex justify-between items-center mb-4">
                        <h1 className="text-2xl font-bold">Install Office Add-in</h1>
                    </div>

                    <div className="flex justify-between items-center mb-4">
                        <h2 className="text-xl font-bold">Install Certificate
                        </h2>
                    </div>
                    <div className="space-y-4">
                        <p>
                            1. Download the root CA certificate file to your local machine
                        </p>
                        <a
                            className="flex items-center gap-2 text-blue-600 hover:underline"
                            href='/rootCA.crt'
                            target='_blank'
                        >
                            Download rootCA.crt
                        </a>
                    </div>
                    <div className="space-y-6 mt-6">
                        <p>
                            2. Follow the instructions for your operating system
                        </p>
                        {/* Windows Instructions */}
                        <div className="border rounded-lg p-4">
                            <h3 className="font-semibold text-lg mb-3">Windows</h3>
                            <ol className="list-decimal list-inside space-y-2 text-sm">
                                <li>Double-click the downloaded <code className="bg-gray-100 px-1 rounded">rootCA.crt</code> file</li>
                                <li>Click <strong>&quot;Install Certificate...&quot;</strong> button</li>
                                <li>Select <strong>&quot;Local Machine&quot;</strong> and click <strong>&quot;Next&quot;</strong></li>
                                <li>Choose <strong>&quot;Place all certificates in the following store&quot;</strong></li>
                                <li>Click <strong>&quot;Browse&quot;</strong> and select <strong>&quot;Trusted Root Certification Authorities&quot;</strong></li>
                                <li>Click <strong>&quot;Next&quot;</strong> and then <strong>&quot;Finish&quot;</strong></li>
                                <li>Click <strong>&quot;Yes&quot;</strong> on the security warning dialog</li>
                            </ol>
                        </div>

                        {/* macOS Instructions */}
                        <div className="border rounded-lg p-4">
                            <h3 className="font-semibold text-lg mb-3 text-gray-600">macOS</h3>
                            <ol className="list-decimal list-inside space-y-2 text-sm">
                                <li>Double-click the downloaded <code className="bg-gray-100 px-1 rounded">rootCA.crt</code> file</li>
                                <li>Keychain Access will open automatically</li>
                                <li>Enter your admin password when prompted</li>
                                <li>Find the certificate in the <strong>&quot;System&quot;</strong> keychain</li>
                                <li>Double-click the certificate to open its details</li>
                                <li>Expand the <strong>&quot;Trust&quot;</strong> section</li>
                                <li>Set <strong>&quot;When using this certificate&quot;</strong> to <strong>&quot;Always Trust&quot;</strong></li>
                                <li>Close the dialog and enter your password to save changes</li>
                            </ol>
                        </div>
                    </div>
                    <div className="flex justify-between items-center mb-4 mt-6">
                        <h2 className="text-xl font-bold">Deploy Manifest</h2>
                    </div>
                    <div className='flex flex-col space-y-4'>
                        <div className="space-y-2">
                            <Label>Select Client</Label>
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
                                <div className="flex items-center space-x-2">
                                    <RadioGroupItem value="formula" id="formula" />
                                    <Label htmlFor="outlook">AI Formula</Label>
                                </div>
                            </RadioGroup>
                        </div>

                        <div className="space-y-2">
                            <Label htmlFor="hostname">Domain name of IP address</Label>
                            <Input
                                id="hostname"
                                placeholder="Plesese enter your domain name or IP address"
                                value={hostname}
                                onChange={(e) => setHostname(e.target.value)}
                            />
                        </div>

                        <div className="space-y-2">
                            <Label>Preview</Label>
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
                            Download
                        </Button>
                    </div>
                </div>
            </div>
        </div>
    )
}

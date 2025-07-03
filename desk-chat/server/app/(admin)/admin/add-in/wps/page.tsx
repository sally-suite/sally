"use client"

import { Input } from '@/components/ui/input'
import { Label } from "@/components/ui/label"
import React, { useEffect, useState } from 'react'



export default function Manifest() {
  const [hostname, setHostname] = useState('http://localhost:3000')
  useEffect(() => {
    const hostname = window.location.hostname;
    const port = window.location.port;
    const protocol = window.location.protocol;
    const url = `${protocol}//${hostname}${port ? `:${port}` : ''}`;
    setHostname(url)
  }, [])
  return (
    <div className="container mx-auto py-2">
      <div className="flex justify-between items-center mb-4">
        <h1 className="text-2xl font-bold">WPS Add-in</h1>
      </div>
      <div className='flex flex-col space-y-4'>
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
          <Label>Installation link: </Label>
          <p>
            <a className='link' href={`${hostname}/wps-doc/entry/publish.html`} target='_blank'>
              {`${hostname}/wps-doc/entry/publish.html`}
            </a>
          </p>

        </div>
      </div>
    </div>
  )
}

"use client"

import Button from "@/components/Button";
import { iniDatabase } from '@/service/database'
import { toast } from "sonner"

export default function Database() {
    const initDatabase = async () => {
        await iniDatabase();
        toast.success("Database initialized successfully")
    }
    const downloadCrt = async () => {
        window.open('/rootCA.crt', '_blank');
    }
    return (
        <div className="container mx-auto py-2">
            <div className="flex justify-between items-center mb-4">
                <h1 className="text-2xl font-bold">Setting</h1>
            </div>
            <div className="mb-6">
                <div className="flex justify-between items-center mb-4">
                    <h1 className="text-xl font-bold">Database</h1>
                </div>
                <Button variant='outline' onClick={initDatabase}>
                    Reset Database
                </Button>
            </div>
            <div className="mb-6">
                <div className="flex justify-between items-center mb-4">
                    <h1 className="text-xl font-bold">SSL Certificate</h1>
                </div>
                <Button variant='outline' onClick={downloadCrt} >
                    Install SSL Certificate
                </Button>
            </div>

        </div>

    )
}
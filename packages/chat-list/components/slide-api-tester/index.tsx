
import React, { useState, useEffect } from 'react';
import slideApi from '@api/slide';
import { Card, CardContent, CardHeader, CardTitle } from 'chat-list/components/ui/card';
import Button from 'chat-list/components/button';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from 'chat-list/components/ui/select';
import { Textarea } from 'chat-list/components/ui/textarea';
import { ScrollArea } from 'chat-list/components/ui/scroll-area';
import { Play, RotateCcw, Copy, Check, Terminal, ListTree, Zap } from 'lucide-react';
import { TABLE_CASES } from './table-case';
import {
  invokeSlideApiMethod,
  runSlideApiBatch,
  SLIDE_API_METHOD_DEFAULTS,
  SLIDE_API_SMOKE_CASES,
} from './run-slide-api';

const METHODS = SLIDE_API_METHOD_DEFAULTS;

export interface SlideApiTesterProps {
    /** 嵌入文档工作区窄侧栏时使用单列紧凑布局 */
    embedded?: boolean;
    className?: string;
}

export default function SlideApiTester({ embedded = false, className }: SlideApiTesterProps) {
    const [selectedMethod, setSelectedMethod] = useState(METHODS[0].name);
    const [paramsStr, setParamsStr] = useState(JSON.stringify(METHODS[0].args, null, 2));
    const [result, setResult] = useState<any>(null);
    const [isLoading, setIsLoading] = useState(false);
    const [logs, setLogs] = useState<{ time: string, msg: string, type: 'info' | 'error' | 'success' }[]>([]);
    const [copied, setCopied] = useState(false);

    const addLog = (msg: string, type: 'info' | 'error' | 'success' = 'info') => {
        setLogs(prev => [{ time: new Date().toLocaleTimeString(), msg, type }, ...prev]);
    };

    useEffect(() => {
        const method = METHODS.find(m => m.name === selectedMethod);
        if (method) {
            setParamsStr(JSON.stringify(method.args, null, 2));
        }
    }, [selectedMethod]);

    const handleRun = async () => {
        setIsLoading(true);
        setResult(null);
        addLog(`Executing ${selectedMethod}...`, 'info');

        try {
            const params = JSON.parse(paramsStr);
            const res = await invokeSlideApiMethod(slideApi, selectedMethod, params);
            setResult(res);
            addLog(`${selectedMethod} executed successfully`, 'success');
        } catch (err: any) {
            addLog(`Error: ${err.message}`, 'error');
            setResult({ error: err.message, stack: err.stack });
        } finally {
            setIsLoading(false);
        }
    };

    const handleSmoke = async () => {
        setIsLoading(true);
        setResult(null);
        addLog('Running smoke batch...', 'info');
        try {
            const batch = await runSlideApiBatch(slideApi, SLIDE_API_SMOKE_CASES, (msg) =>
                addLog(msg, msg.startsWith('✗') ? 'error' : msg.startsWith('✓') ? 'success' : 'info')
            );
            setResult(batch);
            addLog('Smoke batch finished', 'success');
        } catch (err: any) {
            addLog(`Smoke error: ${err.message}`, 'error');
            setResult({ error: err.message });
        } finally {
            setIsLoading(false);
        }
    };

    const handleCopy = () => {
        if (result) {
            navigator.clipboard.writeText(JSON.stringify(result, null, 2));
            setCopied(true);
            setTimeout(() => setCopied(false), 2000);
        }
    };

    return (
        <div
            className={[
                'flex flex-col flex-1 bg-slate-50 overflow-hidden',
                embedded ? 'p-2 space-y-2 min-h-0' : 'max-h-screen p-6 space-y-6',
                className,
            ].filter(Boolean).join(' ')}
        >
            {!embedded && (
            <header className="flex justify-between items-center border-b pb-4 bg-white -mx-6 -mt-6 px-6 pt-4 shadow-sm">
                <div>
                    <h1 className="text-2xl font-bold text-slate-800 flex items-center gap-2">
                        <Terminal className="text-blue-600" />
                        Slide API Tester
                    </h1>
                    <p className="text-slate-500 text-sm">
                        调用 <code className="text-xs bg-slate-100 px-1 rounded">import slideApi from &apos;@api/slide&apos;</code>（sally-chat / OnlyOffice host）
                    </p>
                </div>
                <div className="flex gap-2">
                    <Button variant="outline" onClick={handleSmoke} size="sm" disabled={isLoading}>
                        <Zap className="w-4 h-4 mr-1" /> Smoke
                    </Button>
                    <Button variant="ghost" onClick={() => setLogs([])} size="sm">
                        Clear Logs
                    </Button>
                </div>
            </header>
            )}

            {embedded && (
                <div className="flex gap-1 shrink-0">
                    <Button variant="outline" onClick={handleSmoke} size="sm" className="h-7 text-xs" disabled={isLoading}>
                        <Zap className="w-3 h-3 mr-1" /> Smoke
                    </Button>
                    <Button variant="ghost" onClick={() => setLogs([])} size="sm" className="h-7 text-xs">
                        清日志
                    </Button>
                </div>
            )}

            <div className={embedded ? 'flex flex-col gap-2 flex-1 min-h-0 overflow-auto' : 'grid grid-cols-1 lg:grid-cols-2 gap-6 flex-1 overflow-scroll'}>
                <Card className="flex flex-col shadow-md border-slate-200">
                    <CardHeader className="bg-slate-50 border-b py-3">
                        <CardTitle className="text-base font-semibold flex items-center gap-2">
                            Request Configuration
                        </CardTitle>
                    </CardHeader>
                    <CardContent className="p-4 space-y-4 flex-1 flex flex-col">
                        <div className="space-y-2">
                            <label className="text-sm font-medium text-slate-700">Select Method</label>
                            <Select value={selectedMethod} onValueChange={setSelectedMethod}>
                                <SelectTrigger className="w-full bg-white border-slate-300">
                                    <SelectValue placeholder="Select an API method" />
                                </SelectTrigger>
                                <SelectContent>
                                    {METHODS.map(m => (
                                        <SelectItem key={m.name} value={m.name}>
                                            {m.name}
                                        </SelectItem>
                                    ))}
                                </SelectContent>
                            </Select>
                        </div>

                        <div className="space-y-2 flex-1 flex flex-col min-h-[200px]">
                            <div className="flex justify-between items-center">
                                <label className="text-sm font-medium text-slate-700">
                                    Parameters (JSON)
                                </label>
                                <div className="flex gap-2">
                                    <Select
                                        onValueChange={(val) => {
                                            const testCase = TABLE_CASES.find(c => c.name === val);
                                            if (testCase) {
                                                setSelectedMethod(testCase.method as typeof selectedMethod);
                                                setParamsStr(JSON.stringify(testCase.args, null, 2));
                                            }
                                        }}
                                    >
                                        <SelectTrigger className="h-7 text-xs bg-white border-slate-300 w-[180px]">
                                            <div className="flex items-center gap-1">
                                                <ListTree className="w-3 h-3" />
                                                <span>Table Samples</span>
                                            </div>
                                        </SelectTrigger>
                                        <SelectContent>
                                            {TABLE_CASES.map(tc => (
                                                <SelectItem key={tc.name} value={tc.name}>
                                                    {tc.name}
                                                </SelectItem>
                                            ))}
                                        </SelectContent>
                                    </Select>
                                    <Button
                                        variant="ghost"
                                        size="sm"
                                        className="h-7 text-xs text-blue-600 hover:text-blue-700 p-1"
                                        onClick={() => {
                                            const method = METHODS.find(m => m.name === selectedMethod);
                                            if (method) setParamsStr(JSON.stringify(method.args, null, 2));
                                        }}
                                    >
                                        <RotateCcw className="w-3 h-3 mr-1" /> Reset
                                    </Button>
                                </div>
                            </div>
                            <Textarea
                                className="flex-1 font-mono text-sm bg-slate-900 text-slate-100 border-none resize-none focus-visible:ring-blue-500 p-4"
                                value={paramsStr}
                                onChange={(e) => setParamsStr(e.target.value)}
                                placeholder="{}"
                            />
                        </div>

                        <Button
                            className={embedded
                                ? 'w-full bg-blue-600 hover:bg-blue-700 text-white py-2 text-sm font-semibold'
                                : 'w-full bg-blue-600 hover:bg-blue-700 text-white py-6 text-lg font-bold shadow-lg transition-all active:scale-[0.98]'}
                            onClick={handleRun}
                            disabled={isLoading}
                        >
                            {isLoading ? (
                                <RotateCcw className="w-5 h-5 animate-spin mr-2" />
                            ) : (
                                <Play className="w-5 h-5 mr-2 fill-current" />
                            )}
                            RUN INTERFACE
                        </Button>
                    </CardContent>
                </Card>

                <div className="flex flex-col space-y-6 ">
                    <Card className="flex flex-col flex-[2] shadow-md border-slate-200">
                        <CardHeader className="bg-slate-50 border-b py-3 flex flex-row items-center justify-between">
                            <CardTitle className="text-base font-semibold">Response Output</CardTitle>
                            {result && (
                                <Button variant="outline" size="sm" onClick={handleCopy} className="h-8 gap-1 border-slate-300">
                                    {copied ? <Check className="w-4 h-4 text-green-600" /> : <Copy className="w-4 h-4" />}
                                    {copied ? 'Copied' : 'Copy'}
                                </Button>
                            )}
                        </CardHeader>
                        <CardContent className="p-0 flex-1 bg-slate-900 relative min-h-[240px]">
                            {result ? (
                                <ScrollArea className="h-full w-full p-4">
                                    <pre className="text-green-400 font-mono text-sm whitespace-pre-wrap">
                                        {JSON.stringify(result, null, 2)}
                                    </pre>
                                </ScrollArea>
                            ) : (
                                <div className="h-full flex items-center justify-center text-slate-500 italic text-sm">
                                    Response will appear here after execution...
                                </div>
                            )}
                        </CardContent>
                    </Card>

                    <Card className="flex flex-col flex-1 shadow-md border-slate-200">
                        <CardHeader className="bg-slate-50 border-b py-2">
                            <CardTitle className="text-xs uppercase tracking-wider text-slate-500 font-bold">Execution Logs</CardTitle>
                        </CardHeader>
                        <CardContent className="p-0 flex-1 bg-slate-950 min-h-[120px]">
                            <ScrollArea className="h-full w-full p-3">
                                <div className="space-y-1 font-mono text-xs">
                                    {logs.map((log, i) => (
                                        <div key={i} className="flex gap-2">
                                            <span className="text-slate-500">[{log.time}]</span>
                                            <span className={`
                                                ${log.type === 'error' ? 'text-red-400' : ''}
                                                ${log.type === 'success' ? 'text-blue-400' : ''}
                                                ${log.type === 'info' ? 'text-slate-300' : ''}
                                            `}>
                                                {log.msg}
                                            </span>
                                        </div>
                                    ))}
                                    {logs.length === 0 && <div className="text-slate-600 italic">No activity recorded...</div>}
                                </div>
                            </ScrollArea>
                        </CardContent>
                    </Card>
                </div>
            </div>
        </div>
    );
}

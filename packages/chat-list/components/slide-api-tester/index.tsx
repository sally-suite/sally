
import React, { useState, useEffect } from 'react';
import slideApi from '@api/slide';
import { Card, CardContent, CardHeader, CardTitle } from 'chat-list/components/ui/card';
import Button from 'chat-list/components/button';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from 'chat-list/components/ui/select';
import { Textarea } from 'chat-list/components/ui/textarea';
import { ScrollArea } from 'chat-list/components/ui/scroll-area';
import { Play, RotateCcw, Copy, Check, Terminal, ListTree } from 'lucide-react';
import { TABLE_CASES } from './table-case';

const METHODS = [
    { name: 'get_slides_overview', args: {} },
    { name: 'get_slide_detail', args: { slideId: '' } },
    { name: 'get_selection', args: {} },
    { name: 'add_slide', args: { layoutName: 'Title Slide' } },
    { name: 'delete_slide', args: { slideId: '' } },
    { name: 'reorder_slides', args: { slideIds: [] } },
    {
        name: 'add_shape', args: {
            slideId: '',
            params: {
                type: 'rectangle',
                left: 1, top: 1, width: 2, height: 1,
                text: 'New Shape',
                style: {
                    fillColor: '#0078D4',
                    fillType: 'solid',
                    borderColor: '#000000',
                    borderWidth: 1,
                    borderStyle: 'solid',
                    opacity: 0.5
                }
            }
        }
    },
    {
        name: 'update_shape', args: {
            "slideId": "257",
            "shapeId": "46",
            "params": {
                "left": 1,
                "top": 1,
                "width": 10,
                "height": 1,
                "text": "New Shape 1",
                "style": {
                    "fillColor": "#0FFF00",
                    "fillType": "solid",
                    "borderColor": "#FFFF00",
                    "borderWidth": 4,
                    "borderStyle": "dash",
                    "opacity": 0.5,
                    "shadow": true,
                    "align": "right",
                    "font": {
                        "name": "宋体",
                        "color": "#00FF00",
                        "size": 120,
                        "bold": true,
                        "italic": true,
                        "underline": true
                    }
                }
            }
        }
    },
    {
        name: 'get_table_style',
        args: {
            slideId: '256',
            shapeId: '4'
        }
    },
    { name: 'delete_shape', args: { slideId: '', shapeId: '' } },
    { name: 'set_text', args: { slideId: '', shapeId: '', text: 'Updated Text' } },
    { name: 'set_text_style', args: { slideId: '', shapeId: '', params: { font: { size: 24, bold: true, color: '#FF0000', italic: true }, align: 'center' } } },
    { name: 'find_replace_text', args: { find: 'text', replace: 'content' } },
    { name: 'set_shape_style', args: { slideId: '', shapeId: '', params: { fillColor: '#0078D4', opacity: 0.9, borderColor: '#000000', borderWidth: 2 } } },
    { name: 'set_shape_geometry', args: { slideId: '', shapeId: '', params: { left: 4, top: 4, width: 3, height: 2 } } },
    { name: 'set_slide_background', args: { slideId: '', params: { type: 'color', color: '#E5E5E5' } } },
    { name: 'insert_image', args: { slideId: '', params: { url: 'https://picsum.photos/400/300', left: 1, top: 1, width: 4, height: 3 } } },
    { name: 'add_table', args: { slideId: '', params: { rows: 4, cols: 3, left: 0.5, top: 2, width: 6, height: 3 } } },
    { name: 'update_table', args: { slideId: '', shapeId: '', options: { rows: 4, cols: 3, left: 0.5, top: 2, width: 6, height: 3, data: [] } } },
    { name: 'apply_theme', args: { slideIds: [], primaryColor: '#1A1A2E', fontFamily: 'Arial' } },
];

export default function SlideApiTester() {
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
            const apiFunc = (slideApi as any)[selectedMethod];

            if (typeof apiFunc !== 'function') {
                throw new Error(`Method ${selectedMethod} not found on slideApi`);
            }

            // Call the API
            // Some methods take multiple arguments, others take one object
            // Based on our implementation, most take individual arguments or one object
            let res;
            if (selectedMethod === 'add_shape' || selectedMethod === 'update_shape' || selectedMethod == 'get_slide_detail' ||
                selectedMethod === 'set_text' || selectedMethod === 'set_text_style' || selectedMethod == 'delete_slide' ||
                selectedMethod === 'set_shape_style' || selectedMethod === 'set_shape_geometry' || selectedMethod == 'reorder_slides' ||
                selectedMethod === 'set_slide_background' || selectedMethod === 'insert_image' || selectedMethod === 'delete_shape' ||
                selectedMethod === 'add_table' || selectedMethod === 'get_table_style' || selectedMethod === 'update_table' || selectedMethod === 'apply_theme') {
                // These take (id, params) or similar
                const args = Object.values(params);
                res = await apiFunc(...args);
            } else {
                // These take a single params object or no args
                res = await apiFunc(params);
            }

            setResult(res);
            addLog(`${selectedMethod} executed successfully`, 'success');
        } catch (err: any) {
            addLog(`Error: ${err.message}`, 'error');
            addLog(JSON.stringify(err, null, 2));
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
        <div className="flex flex-col flex-1 max-h-screen bg-slate-50 p-6 space-y-6 overflow-hidden">
            <header className="flex justify-between items-center border-b pb-4 bg-white -mx-6 -mt-6 px-6 pt-4 shadow-sm">
                <div>
                    <h1 className="text-2xl font-bold text-slate-800 flex items-center gap-2">
                        <Terminal className="text-blue-600" />
                        Slide API Tester
                    </h1>
                    <p className="text-slate-500 text-sm">Test agent tools and Office JS interactions</p>
                </div>
                <div className="flex gap-2">
                    <Button variant="ghost" onClick={() => setLogs([])} size="sm">
                        Clear Logs
                    </Button>
                </div>
            </header>

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 flex-1 overflow-scroll ">
                {/* Control Panel */}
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
                                                setSelectedMethod(testCase.method);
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
                            className="w-full bg-blue-600 hover:bg-blue-700 text-white py-6 text-lg font-bold shadow-lg transition-all active:scale-[0.98]"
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

                {/* Result Panel */}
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
                        <CardContent className="p-0 flex-1 bg-slate-900 relative">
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

                    {/* Logs Panel */}
                    <Card className="flex flex-col flex-1 shadow-md border-slate-200">
                        <CardHeader className="bg-slate-50 border-b py-2">
                            <CardTitle className="text-xs uppercase tracking-wider text-slate-500 font-bold">Execution Logs</CardTitle>
                        </CardHeader>
                        <CardContent className="p-0 flex-1 bg-slate-950">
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

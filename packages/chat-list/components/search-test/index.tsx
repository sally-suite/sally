import React, { useState } from 'react';
import { Card, CardContent, CardHeader, CardTitle } from 'chat-list/components/ui/card';
import { Button } from 'chat-list/components/ui/button';
import { Input } from 'chat-list/components/ui/input';
import { Textarea } from 'chat-list/components/ui/textarea';
import { Tabs, TabsContent, TabsList, TabsTrigger } from 'chat-list/components/ui/tabs';
import { Search, FileText, Loader2, Globe, Newspaper } from 'lucide-react';
import api from '@api/index'
export default function SearchTest() {
    const [keyword, setKeyword] = useState('');
    const [searchType, setSearchType] = useState('1'); // 1: pages, 2: news
    const [page, setPage] = useState('1');
    const [pageSize, setPageSize] = useState('10');
    const [url, setUrl] = useState('');
    const [isLoading, setIsLoading] = useState(false);
    const [logs, setLogs] = useState<string[]>([]);
    const [results, setResults] = useState<any>(null);

    const addLog = (msg: string) => {
        setLogs(prev => [`[${new Date().toLocaleTimeString()}] ${msg}`, ...prev]);
    };

    const handleSearch = async () => {
        if (!keyword) {
            addLog('Keyword is required');
            return;
        }
        setIsLoading(true);
        addLog(`Searching keyword: ${keyword}, type: ${searchType}...`);
        try {
            // const response = await fetch('/api/search/web_pages', {
            //     method: 'POST',
            //     headers: {
            //         'Content-Type': 'application/json',
            //         'version': 'pro' // Set version to pro to avoid 'free' restriction
            //     },
            //     body: JSON.stringify({
            //         keyword,
            //         type: parseInt(searchType),
            //         page: parseInt(page),
            //         pageSize: parseInt(pageSize)
            //     })
            // });
            const data = await api.search({
                keyword,
                type: parseInt(searchType),
                page: parseInt(page),
                pageSize: parseInt(pageSize)
            })
            setResults(data);
            addLog(`Search completed. Code: ${data.code}, Message: ${data.message || 'Success'}`);
        } catch (error: any) {
            addLog(`Search failed: ${error.message}`);
        } finally {
            setIsLoading(false);
        }
    };

    const handleGetContent = async () => {
        if (!url) {
            addLog('URL is required');
            return;
        }
        setIsLoading(true);
        addLog(`Fetching content for URL: ${url}...`);
        try {
            // const response = await fetch('/api/search/page_content', {
            //     method: 'POST',
            //     headers: {
            //         'Content-Type': 'application/json',
            //         'version': 'pro'
            //     },
            //     body: JSON.stringify({ url })
            // });
            // const data = await response.json();
            const data = await api.getPageContent({ url })
            setResults(data);
            addLog(`Fetch content completed. Code: ${data.code}, Message: ${data.message || 'Success'}`);
        } catch (error: any) {
            addLog(`Fetch content failed: ${error.message}`);
        } finally {
            setIsLoading(false);
        }
    };

    return (
        <div className="flex flex-col h-full bg-gray-50 min-h-[600px] p-6 space-y-6">
            <h1 className="text-2xl font-bold text-gray-800">Search API Tester</h1>

            <Tabs defaultValue="search" className="w-full">
                <TabsList className="grid w-full grid-cols-2">
                    <TabsTrigger value="search" className="flex items-center gap-2">
                        <Search size={16} /> Search Web Pages
                    </TabsTrigger>
                    <TabsTrigger value="content" className="flex items-center gap-2">
                        <FileText size={16} /> Get Page Content
                    </TabsTrigger>
                </TabsList>

                <TabsContent value="search">
                    <Card>
                        <CardHeader>
                            <CardTitle>Search Parameters</CardTitle>
                        </CardHeader>
                        <CardContent className="space-y-4">
                            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                                <div className="space-y-2">
                                    <label className="text-sm font-medium">Keyword</label>
                                    <Input
                                        placeholder="Enter search keyword"
                                        value={keyword}
                                        onChange={(e) => setKeyword(e.target.value)}
                                        onKeyDown={(e) => e.key === 'Enter' && handleSearch()}
                                    />
                                </div>
                                <div className="space-y-2">
                                    <label className="text-sm font-medium">Search Type</label>
                                    <div className="flex gap-4 p-1 bg-gray-100 rounded-md">
                                        <button
                                            className={`flex-1 flex items-center justify-center gap-2 py-1.5 rounded-sm text-sm transition-all ${searchType === '1' ? 'bg-white shadow-sm font-medium' : 'text-gray-500 hover:bg-gray-200'}`}
                                            onClick={() => setSearchType('1')}
                                        >
                                            <Globe size={14} /> Web Pages
                                        </button>
                                        <button
                                            className={`flex-1 flex items-center justify-center gap-2 py-1.5 rounded-sm text-sm transition-all ${searchType === '2' ? 'bg-white shadow-sm font-medium' : 'text-gray-500 hover:bg-gray-200'}`}
                                            onClick={() => setSearchType('2')}
                                        >
                                            <Newspaper size={14} /> News
                                        </button>
                                    </div>
                                </div>
                            </div>
                            <div className="grid grid-cols-2 gap-4">
                                <div className="space-y-2">
                                    <label className="text-sm font-medium">Page</label>
                                    <Input
                                        type="number"
                                        value={page}
                                        onChange={(e) => setPage(e.target.value)}
                                    />
                                </div>
                                <div className="space-y-2">
                                    <label className="text-sm font-medium">Page Size</label>
                                    <Input
                                        type="number"
                                        value={pageSize}
                                        onChange={(e) => setPageSize(e.target.value)}
                                    />
                                </div>
                            </div>
                            <Button
                                className="w-full"
                                onClick={handleSearch}
                                disabled={isLoading}
                            >
                                {isLoading ? <Loader2 className="animate-spin mr-2" size={18} /> : <Search className="mr-2" size={18} />}
                                Search Now
                            </Button>
                        </CardContent>
                    </Card>
                </TabsContent>

                <TabsContent value="content">
                    <Card>
                        <CardHeader>
                            <CardTitle>Content Parameters</CardTitle>
                        </CardHeader>
                        <CardContent className="space-y-4">
                            <div className="space-y-2">
                                <label className="text-sm font-medium">Page URL</label>
                                <Input
                                    placeholder="https://example.com"
                                    value={url}
                                    onChange={(e) => setUrl(e.target.value)}
                                    onKeyDown={(e) => e.key === 'Enter' && handleGetContent()}
                                />
                            </div>
                            <Button
                                className="w-full"
                                onClick={handleGetContent}
                                disabled={isLoading}
                            >
                                {isLoading ? <Loader2 className="animate-spin mr-2" size={18} /> : <FileText className="mr-2" size={18} />}
                                Get Content
                            </Button>
                        </CardContent>
                    </Card>
                </TabsContent>
            </Tabs>

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 flex-1">
                <Card className="flex flex-col">
                    <CardHeader>
                        <CardTitle className="text-sm font-semibold text-gray-500 uppercase tracking-wider">Results JSON</CardTitle>
                    </CardHeader>
                    <CardContent className="flex-1 overflow-auto">
                        <pre className="bg-gray-900 text-green-400 p-4 rounded-md text-xs font-mono h-[400px] overflow-auto">
                            {results ? JSON.stringify(results, null, 2) : 'No data yet...'}
                        </pre>
                    </CardContent>
                </Card>

                <Card className="flex flex-col">
                    <CardHeader>
                        <CardTitle className="text-sm font-semibold text-gray-500 uppercase tracking-wider">Activity Logs</CardTitle>
                    </CardHeader>
                    <CardContent className="flex-1 overflow-auto">
                        <div className="bg-gray-900 text-blue-300 p-4 rounded-md text-xs font-mono h-[400px] overflow-auto space-y-1">
                            {logs.map((log, i) => (
                                <div key={i} className="border-b border-gray-800 pb-1 last:border-0">{log}</div>
                            ))}
                            {logs.length === 0 && <span className="opacity-50">Waiting for actions...</span>}
                        </div>
                    </CardContent>
                </Card>
            </div>
        </div>
    );
}

import React, { useState } from 'react';
import { Settings, Hash, AlignLeft, AlignRight, Plus, RefreshCw } from 'lucide-react';
import { Tabs, TabsContent, TabsList, TabsTrigger } from 'chat-list/components/ui/tabs';
import { Button } from 'chat-list/components/ui/button';
import { Label } from 'chat-list/components/ui/label';
import { Input } from 'chat-list/components/ui/input';
import { Switch } from 'chat-list/components/ui/switch';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from 'chat-list/components/ui/card';
import { Badge } from 'chat-list/components/ui/badge';
import { Separator } from 'chat-list/components/ui/separator';

export default function FormulaNumberingAddin() {
    const [numberFormat, setNumberFormat] = useState('(1)');
    const [alignment, setAlignment] = useState('right');
    const [chapterMode, setChapterMode] = useState(false);
    const [startNumber, setStartNumber] = useState(1);
    const [autoUpdate, setAutoUpdate] = useState(true);
    const [useTable, setUseTable] = useState(true);

    const formatOptions = [
        { value: '(1)', label: '(1)' },
        { value: '[1]', label: '[1]' },
        { value: '1.', label: '1.' },
        { value: '1-', label: '1-' },
    ];

    return (
        <div className="flex-1 bg-background flex flex-col">
            {/* 标题栏 */}
            {/* <div className="bg-primary text-primary-foreground p-4">
                <h1 className="text-lg font-semibold flex items-center gap-2">
                    <Hash size={20} />
                    公式编号工具
                </h1>
            </div> */}

            {/* 标签页 */}
            <Tabs defaultValue="insert" className="flex-1 flex flex-col">
                <TabsList className="grid w-full grid-cols-3 rounded-none border-b">
                    <TabsTrigger value="insert">插入编号</TabsTrigger>
                    <TabsTrigger value="manage">管理编号</TabsTrigger>
                    <TabsTrigger value="settings">
                        <Settings size={16} />
                    </TabsTrigger>
                </TabsList>

                <div className="flex-1 overflow-y-auto">
                    <TabsContent value="insert" className="p-4 space-y-4 mt-0">
                        {/* 编号格式 */}
                        <div className="space-y-2">
                            <Label>编号格式</Label>
                            <div className="grid grid-cols-4 gap-2">
                                {formatOptions.map((option) => (
                                    <Button
                                        key={option.value}
                                        variant={numberFormat === option.value ? 'default' : 'outline'}
                                        size="sm"
                                        onClick={() => setNumberFormat(option.value)}
                                        className="font-mono"
                                    >
                                        {option.label}
                                    </Button>
                                ))}
                            </div>
                        </div>

                        {/* 位置对齐 */}
                        <div className="space-y-2">
                            <Label>编号位置</Label>
                            <div className="grid grid-cols-2 gap-2">
                                <Button
                                    variant={alignment === 'left' ? 'default' : 'outline'}
                                    size="sm"
                                    onClick={() => setAlignment('left')}
                                    className="flex items-center gap-2"
                                >
                                    <AlignLeft size={16} />
                                    左侧
                                </Button>
                                <Button
                                    variant={alignment === 'right' ? 'default' : 'outline'}
                                    size="sm"
                                    onClick={() => setAlignment('right')}
                                    className="flex items-center gap-2"
                                >
                                    <AlignRight size={16} />
                                    右侧
                                </Button>
                            </div>
                        </div>

                        {/* 章节编号 */}
                        <Card>
                            <CardHeader className="p-4 pb-3">
                                <div className="flex items-center justify-between">
                                    <Label htmlFor="chapter-mode" className="font-medium cursor-pointer">
                                        启用章节编号
                                    </Label>
                                    <Switch
                                        id="chapter-mode"
                                        checked={chapterMode}
                                        onCheckedChange={setChapterMode}
                                    />
                                </div>
                            </CardHeader>
                            {chapterMode && (
                                <CardContent className="px-4 pb-4 pt-0">
                                    <Separator className="mb-3" />
                                    <p className="text-xs text-muted-foreground">
                                        格式示例: (1.1), (1.2)
                                    </p>
                                </CardContent>
                            )}
                        </Card>

                        {/* 预览 */}
                        <Card>
                            <CardHeader className="p-4 pb-2">
                                <CardDescription className="text-xs">预览效果</CardDescription>
                            </CardHeader>
                            <CardContent className="px-4 pb-4">
                                <div className="bg-muted rounded-md p-3 flex items-center justify-between font-mono text-sm">
                                    {alignment === 'left' && <span>{numberFormat.replace('1', '1')}</span>}
                                    <span className="italic text-muted-foreground mx-4">E = mc²</span>
                                    {alignment === 'right' && <span>{numberFormat.replace('1', '1')}</span>}
                                </div>
                            </CardContent>
                        </Card>

                        {/* 操作按钮 */}
                        <div className="space-y-2">
                            <Button className="w-full" size="lg">
                                <Plus size={18} className="mr-2" />
                                为选中公式添加编号
                            </Button>
                            <Button variant="outline" className="w-full" size="sm">
                                批量添加编号
                            </Button>
                        </div>
                    </TabsContent>

                    <TabsContent value="manage" className="p-4 space-y-4 mt-0">
                        <Card>
                            <CardContent className="p-4">
                                <p className="text-sm">
                                    文档中共有 <Badge variant="secondary">12</Badge> 个已编号公式
                                </p>
                            </CardContent>
                        </Card>

                        <div className="space-y-2">
                            <Button variant="outline" className="w-full justify-start" size="lg">
                                <RefreshCw size={18} className="mr-2" />
                                更新所有编号
                            </Button>
                            <Button variant="outline" className="w-full justify-start" size="lg">
                                删除所有编号
                            </Button>
                            <Button variant="outline" className="w-full justify-start" size="lg">
                                重新排序编号
                            </Button>
                        </div>

                        <Separator />

                        <div>
                            <h3 className="text-sm font-medium mb-3">最近编号的公式</h3>
                            <div className="space-y-2">
                                {[1, 2, 3].map((item) => (
                                    <Card key={item} className="cursor-pointer hover:bg-accent transition-colors">
                                        <CardContent className="p-3">
                                            <div className="flex justify-between items-center">
                                                <span className="text-sm text-muted-foreground">公式 {item}</span>
                                                <Badge variant="outline" className="font-mono">
                                                    ({item})
                                                </Badge>
                                            </div>
                                        </CardContent>
                                    </Card>
                                ))}
                            </div>
                        </div>
                    </TabsContent>

                    <TabsContent value="settings" className="p-4 space-y-4 mt-0">
                        <div className="space-y-2">
                            <Label htmlFor="start-number">起始编号</Label>
                            <Input
                                id="start-number"
                                type="number"
                                value={startNumber}
                                onChange={(e) => setStartNumber(parseInt(e.target.value) || 1)}
                            />
                        </div>

                        <div className="space-y-2">
                            <Label htmlFor="prefix">自定义格式前缀</Label>
                            <Input id="prefix" placeholder="例如: 式" />
                        </div>

                        <div className="space-y-2">
                            <Label htmlFor="suffix">自定义格式后缀</Label>
                            <Input id="suffix" placeholder="留空则无后缀" />
                        </div>

                        <Separator />

                        <Card>
                            <CardContent className="p-4 space-y-4">
                                <div className="flex items-center justify-between">
                                    <Label htmlFor="auto-update" className="cursor-pointer">
                                        自动更新交叉引用
                                    </Label>
                                    <Switch
                                        id="auto-update"
                                        checked={autoUpdate}
                                        onCheckedChange={setAutoUpdate}
                                    />
                                </div>

                                <div className="flex items-center justify-between">
                                    <Label htmlFor="use-table" className="cursor-pointer">
                                        使用表格布局（推荐）
                                    </Label>
                                    <Switch
                                        id="use-table"
                                        checked={useTable}
                                        onCheckedChange={setUseTable}
                                    />
                                </div>
                            </CardContent>
                        </Card>

                        <Button className="w-full" size="lg">
                            保存设置
                        </Button>
                    </TabsContent>
                </div>
            </Tabs>
        </div>
    );
}
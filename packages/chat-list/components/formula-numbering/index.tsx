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
import docApi from '@api/doc';
import { useTranslation } from 'react-i18next';

export default function FormulaNumberingAddin() {
    const { t } = useTranslation('formula');
    const [numberFormat, setNumberFormat] = useState('(1)');
    const [alignment, setAlignment] = useState('right');
    const [label, setLabel] = useState(t('equation') || 'Equation');
    const [chapterMode, setChapterMode] = useState(false);
    const [startNumber, setStartNumber] = useState(1);
    const [autoUpdate, setAutoUpdate] = useState(true);
    const [useTable, setUseTable] = useState(true);

    const formatOptions = [
        { value: '(1)', label: '(1)' },
        { value: '[1]', label: '[1]' },
        { value: 'Eq. 1', label: 'Eq. 1' },
        { value: t('equation') + '-1', label: t('equation') + '-1' },
    ];
    const addEquationNumbering = () => {
        docApi.addEquationNumbering({
            numberFormat,
            chapterMode,
            label
        });
    };

    const batchAddEquationNumbering = () => {
        docApi.batchAddEquationNumbering({
            numberFormat,
            chapterMode,
            label
        });
    };

    return (
        <div className="flex-1 bg-background flex flex-col p-4 space-y-4 mt-0">
            <div className="space-y-2">
                <Label>{t('number_format')}</Label>
                <div className="grid grid-cols-2 gap-2">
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
            <div className="space-y-2">
                <Input
                    value={numberFormat}
                    onChange={(e) => setNumberFormat(e.target.value)}
                    placeholder={t('custom_number_format') || 'Custom format, e.g. Eq. 1'}
                />
            </div>

            <div className="space-y-2">
                <Label htmlFor="formula-label">{t('label')}</Label>
                <Input
                    id="formula-label"
                    value={label}
                    onChange={(e) => setLabel(e.target.value)}
                    placeholder={t('equation')}
                />
            </div>

            {/* 章节编号 */}
            <Card>
                <CardHeader className="p-4 pb-3">
                    <div className="flex items-center justify-between">
                        <Label htmlFor="chapter-mode" className="font-medium cursor-pointer">
                            {t('enable_chapter_numbering')}
                        </Label>
                        <Switch
                            id="chapter-mode"
                            checked={chapterMode}
                            onCheckedChange={setChapterMode}
                        />
                    </div>
                </CardHeader>
            </Card>

            <Card>
                <CardHeader className="p-4 pb-2">
                    <CardDescription className="text-xs">{t('preview')}</CardDescription>
                </CardHeader>
                <CardContent className="px-4 pb-4">
                    <div className="bg-muted rounded-md p-3 flex items-center justify-between font-mono text-sm">
                        <span className="italic text-muted-foreground mx-4">E = mc²</span>
                        {
                            !chapterMode && (
                                <span>{numberFormat.replace('1', '1')}</span>
                            )
                        }
                        {
                            chapterMode && (
                                <span>{numberFormat.replace('1', '1.1')}</span>
                            )
                        }
                    </div>
                </CardContent>
            </Card>

            <div className="space-y-2">
                <Button className="w-full" size="lg" onClick={addEquationNumbering}>
                    <Plus size={18} className="mr-2" />
                    {t('add_to_selected')}
                </Button>
                <Button variant="outline" className="w-full" size="sm" onClick={batchAddEquationNumbering}>
                    {t('batch_add')}
                </Button>
            </div>
        </div >
    );
}
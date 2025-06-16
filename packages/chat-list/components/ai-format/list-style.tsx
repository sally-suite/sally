import React, { useState } from 'react';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from 'chat-list/components/ui/select';
import { Input } from 'chat-list/components/ui/input';
import { Label } from 'chat-list/components/ui/label';
import { Tabs, TabsContent, TabsList, TabsTrigger } from 'chat-list/components/ui/tabs';

// 类型定义
export type ListNumberFormat =
    | 'arabic'          // 阿拉伯数字：1, 2, 3...
    | 'upperRoman'      // 大写罗马数字：I, II, III...
    | 'lowerRoman'      // 小写罗马数字：i, ii, iii...
    | 'upperLetter'     // 大写字母：A, B, C...
    | 'lowerLetter';    // 小写字母：a, b, c...

export type ListBulletFormat =
    | 'bullet'          // 实心圆点 •
    | 'none'            // 无符号
    | 'square'          // 方形 ■
    | 'diamond'         // 菱形 ♦
    | 'arrow'           // 箭头 →
    | 'checkmark';      // 复选标记 ✓

export type ListType = 'numbered' | 'bulleted';

type CustomNumberFormat = {
    format: ListNumberFormat;
    prefix?: string;
    suffix?: string;
};

interface ListStyle {

    levelFormat?: {
        [level: number]: {
            numberFormat?: CustomNumberFormat;
            bulletFormat?: ListBulletFormat;
        };
    };
}

interface ListStyleConfigProps {
    value?: ListStyle;
    onChange?: (value: ListStyle) => void;
}

const ListStyleConfigComponent = ({ value, onChange }: ListStyleConfigProps) => {
    const [listStyle, setListStyle] = useState<ListStyle>(value || {
        levelFormat: {
            0: {
                numberFormat: {
                    format: 'arabic',
                    suffix: '.'
                }
            },
            1: {
                numberFormat: {
                    format: 'lowerLetter',
                    suffix: '.'
                }
            },
            2: {
                bulletFormat: 'bullet'
            }
        }
    });

    const [listTypes, setListTypes] = useState<any>({
        0: 'numbered' as ListType,
        1: 'numbered' as ListType,
        2: 'bulleted' as ListType
    });

    // 数字格式选项
    const numberFormatOptions = [
        { value: 'arabic', label: '阿拉伯数字 (1, 2, 3...)', example: '1' },
        { value: 'upperRoman', label: '大写罗马数字 (I, II, III...)', example: 'I' },
        { value: 'lowerRoman', label: '小写罗马数字 (i, ii, iii...)', example: 'i' },
        { value: 'upperLetter', label: '大写字母 (A, B, C...)', example: 'A' },
        { value: 'lowerLetter', label: '小写字母 (a, b, c...)', example: 'a' }
    ];

    // 符号格式选项
    const bulletFormatOptions = [
        { value: 'bullet', label: '实心圆点', symbol: '•' },
        { value: 'square', label: '方形', symbol: '■' },
        { value: 'diamond', label: '菱形', symbol: '♦' },
        { value: 'arrow', label: '箭头', symbol: '→' },
        { value: 'checkmark', label: '复选标记', symbol: '✓' },
        { value: 'none', label: '无符号', symbol: '' }
    ];

    // 更新级别列表类型
    const updateLevelListType = (level: number, type: ListType) => {
        setListTypes((prev: any) => ({
            ...prev,
            [level]: type
        }));

        setListStyle(prev => ({
            ...prev,
            levelFormat: {
                ...prev.levelFormat,
                [level]: type === 'numbered' ?
                    { numberFormat: { format: 'arabic', suffix: '.' } } :
                    { bulletFormat: 'bullet' }
            }
        }));
        if (onChange) {
            onChange({
                ...listStyle,
                levelFormat: {
                    ...listStyle.levelFormat,
                    [level]: type === 'numbered' ?
                        { numberFormat: { format: 'arabic', suffix: '.' } } :
                        { bulletFormat: 'bullet' }
                }
            })
        }
    };

    // 更新数字格式
    const updateNumberFormat = (level: number, format: ListNumberFormat) => {
        setListStyle(prev => ({
            ...prev,
            levelFormat: {
                ...prev.levelFormat,
                [level]: {
                    numberFormat: {
                        ...prev.levelFormat?.[level]?.numberFormat,
                        format: format
                    }
                }
            }
        }));
        if (onChange) {
            onChange({
                ...listStyle,
                levelFormat: {
                    ...listStyle.levelFormat,
                    [level]: {
                        numberFormat: {
                            ...listStyle.levelFormat?.[level]?.numberFormat,
                            format: format
                        }
                    }
                }
            })
        }
    };

    // 更新符号格式
    const updateBulletFormat = (level: number, format: ListBulletFormat) => {
        setListStyle(prev => ({
            ...prev,
            levelFormat: {
                ...prev.levelFormat,
                [level]: {
                    bulletFormat: format
                }
            }
        }));
        if (onChange) {
            onChange({
                ...listStyle,
                levelFormat: {
                    ...listStyle.levelFormat,
                    [level]: {
                        bulletFormat: format
                    }
                }
            })
        }
    };

    // 更新前缀后缀
    const updateFormatFix = (level: number, field: 'prefix' | 'suffix', value: string) => {
        setListStyle(prev => ({
            ...prev,
            levelFormat: {
                ...prev.levelFormat,
                [level]: {
                    numberFormat: {
                        ...prev.levelFormat?.[level]?.numberFormat,
                        format: prev.levelFormat?.[level]?.numberFormat?.format || 'arabic',
                        [field]: value || undefined
                    }
                }
            }
        }));
        if (onChange) {
            onChange({
                ...listStyle,
                levelFormat: {
                    ...listStyle.levelFormat,
                    [level]: {
                        numberFormat: {
                            ...listStyle.levelFormat?.[level]?.numberFormat,
                            format: listStyle.levelFormat?.[level]?.numberFormat?.format || 'arabic',
                            [field]: value || undefined
                        }
                    }
                }
            })
        }
    };

    // 生成预览文本
    const generatePreview = (level: number) => {
        const levelConfig = listStyle.levelFormat?.[level];
        if (!levelConfig) return '';

        if (levelConfig.bulletFormat) {
            const option = bulletFormatOptions.find(opt => opt.value === levelConfig.bulletFormat);
            return option?.symbol || '•';
        } else if (levelConfig.numberFormat) {
            const { format, prefix = '', suffix = '' } = levelConfig.numberFormat;
            let example = '';

            switch (format) {
                case 'arabic': example = '1'; break;
                case 'upperRoman': example = 'I'; break;
                case 'lowerRoman': example = 'i'; break;
                case 'upperLetter': example = 'A'; break;
                case 'lowerLetter': example = 'a'; break;
                default: example = '1';
            }

            return `${prefix}${example}${suffix}`;
        }

        return '';
    };

    return (
        <div>
            <Tabs defaultValue="0" className="w-full">
                <TabsList className="grid w-full grid-cols-3">
                    <TabsTrigger value="0">一级列表</TabsTrigger>
                    <TabsTrigger value="1">二级列表</TabsTrigger>
                    <TabsTrigger value="2">三级列表</TabsTrigger>
                </TabsList>
                {[0, 1, 2].map(level => (
                    <TabsContent key={level} value={level.toString()} className="space-y-2">
                        <div className="p-2 space-y-2 ">
                            {/* <div className="flex items-center justify-between">
                                <h4 className="font-medium">{level === 0 ? '一' : level === 1 ? '二' : '三'}级列表设置</h4>
                                <Badge variant="outline">
                                    预览: {generatePreview(level)}
                                </Badge>
                            </div> */}

                            {/* 列表类型选择 */}
                            <div className="space-y-2">
                                <Label>列表类型</Label>
                                <Select
                                    value={listTypes[level]}
                                    onValueChange={(value: ListType) => {
                                        updateLevelListType(level, value);
                                    }}
                                >
                                    <SelectTrigger>
                                        <SelectValue />
                                    </SelectTrigger>
                                    <SelectContent>
                                        <SelectItem value="numbered">编号列表</SelectItem>
                                        <SelectItem value="bulleted">符号列表</SelectItem>
                                    </SelectContent>
                                </Select>
                            </div>

                            {/* 根据列表类型显示不同的配置选项 */}
                            {listTypes[level] === 'numbered' ? (
                                <div className="space-y-2">
                                    <div className="space-y-2">
                                        <Label>数字格式</Label>
                                        <Select
                                            value={listStyle.levelFormat?.[level]?.numberFormat?.format || 'arabic'}
                                            onValueChange={(value: ListNumberFormat) => updateNumberFormat(level, value)}
                                        >
                                            <SelectTrigger>
                                                <SelectValue />
                                            </SelectTrigger>
                                            <SelectContent>
                                                {numberFormatOptions.map(option => (
                                                    <SelectItem key={option.value} value={option.value}>
                                                        {option.label}
                                                    </SelectItem>
                                                ))}
                                            </SelectContent>
                                        </Select>
                                    </div>

                                    <div className="grid grid-cols-2 gap-4">
                                        <div className="space-y-2">
                                            <Label>前缀</Label>
                                            <Input
                                                value={listStyle.levelFormat?.[level]?.numberFormat?.prefix || ''}
                                                onChange={(e) => updateFormatFix(level, 'prefix', e.target.value)}
                                                placeholder="如: ("
                                            />
                                        </div>
                                        <div className="space-y-2">
                                            <Label>后缀</Label>
                                            <Input
                                                value={listStyle.levelFormat?.[level]?.numberFormat?.suffix || ''}
                                                onChange={(e) => updateFormatFix(level, 'suffix', e.target.value)}
                                                placeholder="如: ."
                                            />
                                        </div>
                                    </div>
                                </div>
                            ) : (
                                <div className="space-y-2">
                                    <Label>符号格式</Label>
                                    <Select
                                        value={listStyle.levelFormat?.[level]?.bulletFormat || 'bullet'}
                                        onValueChange={(value: ListBulletFormat) => updateBulletFormat(level, value)}
                                    >
                                        <SelectTrigger>
                                            <SelectValue />
                                        </SelectTrigger>
                                        <SelectContent>
                                            {bulletFormatOptions.map(option => (
                                                <SelectItem key={option.value} value={option.value}>
                                                    <div className="flex items-center gap-2">
                                                        <span className="text-lg">{option.symbol}</span>
                                                        <span>{option.label}</span>
                                                    </div>
                                                </SelectItem>
                                            ))}
                                        </SelectContent>
                                    </Select>
                                </div>
                            )}
                        </div>
                    </TabsContent>
                ))}
            </Tabs>

            {/* 预览区域 */}
            <div className='p-2'>
                <Label>预览</Label>
                <div className="space-y-2 font-mono text-sm p-4">
                    <div className="flex items-center">
                        <span className="w-8">{generatePreview(0)}</span>
                        <span>第一级列表项</span>
                    </div>
                    <div className="flex items-center ml-6">
                        <span className="w-8">{generatePreview(1)}</span>
                        <span>第二级列表项</span>
                    </div>
                    <div className="flex items-center ml-12">
                        <span className="w-8">{generatePreview(2)}</span>
                        <span>第三级列表项</span>
                    </div>
                </div>
            </div>


            {/* 配置输出 */}
            {/* <Card>
                <CardHeader>
                    <CardTitle className="text-lg">配置输出</CardTitle>
                </CardHeader>
                <CardContent>
                    <pre className="bg-gray-100 p-4 rounded-lg text-sm overflow-auto">
                        {JSON.stringify(listStyle, null, 2)}
                    </pre>
                </CardContent>
            </Card> */}
        </div>
    );
};

export default ListStyleConfigComponent;
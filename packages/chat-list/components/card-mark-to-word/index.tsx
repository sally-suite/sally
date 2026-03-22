import React, { useState } from 'react';
import { Button } from "chat-list/components/ui/button";
import { Textarea } from "chat-list/components/ui/textarea";
import { useTranslation } from 'react-i18next';
import { getToken } from 'chat-list/local/local';
import LicenseSetting from '../license-setting';
import FileSelector from 'chat-list/components/file-selector';
import FileList from 'chat-list/components/composer/Composer/FileList';
import { Download, FileOutput, Paperclip, XCircle } from 'lucide-react';
import { parseDocument } from 'chat-list/utils/file';
import { SHEET_CHAT_SITE } from 'chat-list/config/site';
import WordStyleConfigDialog from 'chat-list/components/word-style-config';
import useLocalStore from 'chat-list/hook/useLocalStore';
import { WordStyleConfig } from 'chat-list/types/word-style';
import { WORD_STYLE_CONFIG_KEY } from 'chat-list/config/word-style';
import { markdownToWordOOXML } from 'chat-list/utils/mark-to-ooxml';
import { ooxmlToWordBuffer } from 'chat-list/utils/ooxml-to-word';
import { useAlert } from '../ui/use-alert';
import docApi from '@api/doc';
import { Checkbox } from '../ui/checkbox';

const MarkToWordConverter = () => {
    const [input, setInput] = useState('');
    const [error, setError] = useState('');
    const [fileList, setFileList] = useState<File[]>([]);
    const [running, setRunning] = useState(false);
    const { t } = useTranslation(['mark', 'base']);
    const alert = useAlert();
    const { value: wordStyleConfig, setValue: setWordStyleConfig } = useLocalStore<WordStyleConfig>(WORD_STYLE_CONFIG_KEY, null)
    const [dataUrls, setDataUrls] = useState<{ name: string, ooxml: string, dataUrl?: string }[]>([]);
    const [downloading, setDownloading] = useState<{ [x: string]: boolean }>({});
    const { value: isShowNumberingAlert, setValue: setIsShowNumberingAlert } = useLocalStore('is-show-numbering-alert', true);


    const checkContentType = (content: string): 'markdown' | 'latex' | 'unknown' => {
        // Remove leading/trailing whitespace and check if empty
        const trimmedContent = content.trim();
        if (trimmedContent.length === 0) {
            return 'unknown';
        }

        // LaTeX detection patterns
        const latexPatterns = [
            // Document class and begin/end document
            /\\documentclass\{.*\}/,
            /\\begin\{document\}/,
            /\\end\{document\}/,

            // Common LaTeX commands
            /\\section\{.*\}/,
            /\\subsection\{.*\}/,
            /\\textbf\{.*\}/,
            /\\textit\{.*\}/,
            /\\usepackage\{.*\}/,

            // Math environments
            /\$\$[^$]*\$\$/,
            /\$[^$]*\$/,
            /\\begin\{equation\}/,
            /\\begin\{align\}/,

            // LaTeX specific characters
            /\\[a-zA-Z]+\{/,
            /%.*$/m, // LaTeX comments
        ];

        // Markdown detection patterns
        const markdownPatterns = [
            // Headers
            /^#{1,6}\s+.+$/m,

            // Lists
            /^[-*+]\s+.+$/m,
            /^\d+\.\s+.+$/m,

            // Links and images
            /\[.*\]\(.*\)/,
            /!\[.*\]\(.*\)/,

            // Code blocks
            /^```.*$/m,
            /^~~~.*$/m,
            /^ {4,}.+$/m, // Indented code (4+ spaces)

            // Blockquotes
            /^>\s+.+$/m,

            // Horizontal rules
            /^[-*_]{3,}$/m,

            // Emphasis
            /\*\*.+\*\*/,
            /\*.+\*/,
            /__.+\__/,
            /_.+_/,
            /~~.+~~/,
        ];

        // Count matches for each type
        let latexScore = 0;
        let markdownScore = 0;

        // Check for LaTeX patterns
        latexPatterns.forEach(pattern => {
            const matches = trimmedContent.match(pattern);
            if (matches) {
                latexScore += matches.length;
            }
        });

        // Check for Markdown patterns
        markdownPatterns.forEach(pattern => {
            const matches = trimmedContent.match(pattern);
            if (matches) {
                markdownScore += matches.length;
            }
        });

        // Additional heuristic checks
        if (trimmedContent.includes('\\') && !trimmedContent.includes('```')) {
            latexScore += 2;
        }

        if (trimmedContent.includes('# ') && !trimmedContent.includes('\\#')) {
            markdownScore += 2;
        }

        // Determine result based on scores
        if (latexScore > markdownScore && latexScore > 0) {
            return 'latex';
        } else if (markdownScore > latexScore && markdownScore > 0) {
            return 'markdown';
        }

        // Fallback: check for common patterns when scores are equal
        if (latexScore === markdownScore && latexScore > 0) {
            // If both have same score, prioritize based on stronger indicators
            if (trimmedContent.includes('\\begin{document}') || trimmedContent.includes('\\documentclass')) {
                return 'latex';
            }
            if (trimmedContent.includes('```') || trimmedContent.match(/^#{1,6}\s/)) {
                return 'markdown';
            }
        }

        return 'unknown';
    };


    const onFileSelect = async (files: File[]) => {
        const oldFiles = fileList.filter((file: File) => !files.some((item: File) => item.name === file.name && item.size === file.size));
        const newFiles = oldFiles.concat(files);
        setFileList(newFiles);
    };
    const onFileRemove = (index: number) => {
        const newFiles = fileList.filter((item, i) => i !== index);
        setFileList(newFiles);
    };

    const onInputChange = (e: React.ChangeEvent<HTMLTextAreaElement>) => {
        const value = e.target.value || "";
        setInput(value);
    }
    const uploadFile = async (blob: Blob, name: string) => {
        const file = new File([blob], `${name}.docx`, { type: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' });
        const formData = new FormData();
        formData.append('file', file);
        const token = await getToken();
        const response = await fetch(SHEET_CHAT_SITE + '/api/file/upload', {
            method: 'POST',
            headers: {
                Authorization: `Bearer ${token}`,
            },
            body: formData,
        });

        const data = await response.json();

        if (!response.ok) {
            throw new Error(data.error || '上传失败');
        }
        return data.downloadUrl;
    }
    const extractFileName = (content: string) => {
        // 尝试从内容中提取主标题作为文件名，比如 # 标题 
        const titleMatch = content.match(/^#\s+(.*)$/m);
        if (titleMatch && titleMatch[1]) {
            return titleMatch[1].trim().substring(0, 50); // 限制文件名长度
        }
        // 如果没有标题，使用默认文件名
        return 'document';
    }
    const onExportWord = async (config: WordStyleConfig) => {
        try {
            setWordStyleConfig(config);
            setRunning(true);
            setDataUrls([]);
            const texts = [];

            if (input) {
                const contentType = checkContentType(input);
                let name, type;
                if (contentType === 'markdown') {
                    name = extractFileName(input) + '.md';
                    type = 'text/markdown';
                } else {
                    name = extractFileName(input) + '.txt';
                    type = 'text/plain';
                }
                const file = new File([input], name, { type });
                texts.push({
                    name: name,
                    file,
                    content: input
                })
            }

            if (fileList.length > 0) {
                for (let i = 0; i < fileList.length; i++) {
                    const file = fileList[i];
                    const text = await parseDocument(file)
                    texts.push({
                        name: `${i + 1}. ${file.name}`,
                        file: file,
                        content: text
                    });
                }
            }

            for (const text of texts) {
                const ooxmls = await markdownToWordOOXML(text.content, config);
                for (let i = 0; i < ooxmls.length; i++) {
                    const item = ooxmls[i];
                    try {
                        const name = `${text.name.replace(/\.[^/.]+$/, "")}_${i + 1}`;
                        setDataUrls((prevDataUrls) => ([
                            ...prevDataUrls, {
                                name,
                                ooxml: item.ooxml
                            }]));
                    } catch (e) {
                        console.log(e);
                    }
                }
            }
            setRunning(false);
        } catch (e) {
            setRunning(false);
            console.log(e);
            setError('Error:' + e.message);
        }
    }
    const onInsert = async (item: { name: string, ooxml: string, dataUrl?: string }) => {
        if (wordStyleConfig.numbering.scheme == 'none') {
            await docApi.insertText(item.ooxml, {
                type: 'ooxml'
            })
            return;
        }
        if (!isShowNumberingAlert) {
            await docApi.insertText(item.ooxml, {
                type: 'ooxml'
            })
            return;
        }
        alert.showAlert({
            title: t('mark:numbering_alert_title', 'Numbering Style Reminder'),
            description: (
                <div>
                    <p>{t('numbering_alert_description')}</p>
                    <div className='flex flex-row items-center space-x-2 mt-2'>
                        <Checkbox id='donotShowAgain' onCheckedChange={(v) => setIsShowNumberingAlert(!v)} />
                        <label htmlFor='donotShowAgain' className='text-sm cursor-pointer'>
                            {t('donot_show_again', 'Don’t show this reminder again')}
                        </label>
                    </div>
                </div>
            ),
            confirmText: t('base:common.confirm', 'Confirm'),
            cancelText: t('base:common.cancel', 'Cancel'),
            onConfirm: async () => {
                await docApi.insertText(item.ooxml, {
                    type: 'ooxml'
                })
            }
        });
    }

    const onDownload = async (index: number, e: React.MouseEvent) => {
        e.stopPropagation();
        const item = dataUrls[index];
        if (!item) return;

        if (item.dataUrl) {
            const a = document.createElement('a');
            a.href = item.dataUrl;
            a.target = '_blank';
            a.download = `${item.name}.docx`;
            a.click();
            return;
        }

        try {
            setDownloading((prev) => ({ ...prev, [item.name]: true }));
            const buffer = await ooxmlToWordBuffer(item.ooxml);
            const blob = new Blob([buffer], { type: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' });
            const dataUrl = await uploadFile(blob, item.name);
            
            setDataUrls((prev) => {
                const arr = [...prev];
                arr[index] = { ...arr[index], dataUrl };
                return arr;
            });

            const a = document.createElement('a');
            a.href = dataUrl;
            a.target = '_blank';
            a.download = `${item.name}.docx`;
            a.click();
        } catch (err: any) {
            console.error('Download failed:', err);
            setError(err.message || 'Download failed');
        } finally {
            setDownloading((prev) => ({ ...prev, [item.name]: false }));
        }
    };

    return (
        <div className="w-full flex-1 flex flex-col  mx-auto px-2 space-y-2 overflow-auto">
            <div className='flex flex-row items-center justify-between pt-2 px-0'>
                <LicenseSetting className="text-sm rounded-sm" />
            </div>
            <div className='relative w-full'>
                <Textarea
                    value={input}
                    onChange={onInputChange}
                    placeholder={t('mark_to_word_tip')}
                    className="h-[100px] w-full p-2"
                />
                {
                    input && <XCircle className='absolute top-2 right-2 text-gray-500 cursor-pointer' onClick={() => setInput('')} />
                }
            </div>
            <FileList
                fileList={fileList}
                onFileRemove={onFileRemove}
            />
            <div className='flex flex-row items-center justify-start mt-2'>
                <FileSelector
                    icon={Paperclip} config={{
                        maxSize: 20 * 1014 * 1024,
                        maxFiles: 20,
                        multiple: true,
                        accept: {
                            image: false,
                            text: true,
                            xlsx: false
                        }
                    }}
                    onSelect={onFileSelect}
                >
                    {t('base:common.attach_file', 'Attach File')}
                </FileSelector>
            </div>
            <div className='flex flex-row items-center justify-start pt-2 px-0 space-x-2'>
                <WordStyleConfigDialog loading={running} initConfig={wordStyleConfig} onExport={onExportWord} />
            </div>
            <div className="space-y-2">
                {dataUrls.map((item, index) => (
                    <div
                        key={index}
                        className="flex items-center justify-between gap-4 rounded-lg border bg-card p-2 hover:bg-accent/50 transition-colors"
                    >
                        <div className="flex-1 min-w-0">
                            <p className="font-medium truncate">{item.name}</p>
                        </div>
                        <div className='flex flex-row items-center space-x-2'>
                            <Button
                                size='icon'
                                variant='ghost'
                                className="h-6 w-6 shrink-0"
                                onClick={onInsert.bind(null, item)}
                            >
                                <FileOutput className="h-4 w-4" />
                            </Button>
                            <Button
                                size='icon'
                                variant='ghost'
                                className="h-6 w-6 shrink-0"
                                onClick={(e) => onDownload(index, e)}
                                loading={downloading[item.name]}
                            >
                                <Download className="h-4 w-4" />
                            </Button>
                        </div>
                    </div>
                ))}
            </div>
            <div className='mt-2'>
                {error && <p className="text-red-500">{error}</p>}
            </div>
        </div >
    );
};

export default MarkToWordConverter;
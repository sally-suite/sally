import React, { useState, useRef, useEffect } from 'react';
import Button from "chat-list/components/button";
import { Textarea } from "chat-list/components/ui/textarea";
import { StreamingMarkdownProcessor } from 'chat-list/utils';
import { chatByTemplate } from 'chat-list/service/message';
import prompt from './prompt.md';
import Markdown from 'chat-list/components/markdown';
import { useTranslation } from 'react-i18next';
import { getCurrentModelConfig, getToken } from 'chat-list/local/local';
import LicenseSetting from '../license-setting';
import FileSelector from 'chat-list/components/file-selector';
import FileList from 'chat-list/components/composer/Composer/FileList';
import { ChevronDown, ChevronUp, Download, FileOutput, Paperclip, XCircle } from 'lucide-react';
import { cn } from 'chat-list/lib/utils';
import { DEFAULT_MODEL } from 'chat-list/config/llm';
import { parseDocument } from 'chat-list/utils/file';
import { SHEET_CHAT_SITE } from 'chat-list/config/site';
import { Label } from '../ui/label';
import { RadioGroup, RadioGroupItem } from '../ui/radio-group';
import AlertLocal from 'chat-list/components/alert-local';
import Tooltip from 'chat-list/components/tooltip';
import { markdownToWordOOXML } from 'chat-list/utils/mark-to-ooxml';
import { ooxmlToWordBuffer } from 'chat-list/utils/ooxml-to-word';
import { WordStyleConfig } from 'chat-list/types/word-style';
import { mergeLatexFiles } from './latex-merger';
import { Input } from '../ui/input';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '../ui/tabs';
import { Archive } from 'lucide-react';
import useLocalStore from 'chat-list/hook/useLocalStore';
import docApi from '@api/doc';

type Status = 'Pending' | 'Processing' | 'Success' | 'Failed';

interface TaskResult {
    name: string;
    content: string;
    ooxml?: string;
    base64?: string;
    dataUrl?: string;
}

function b64toBlob(b64Data: string, ext: string) {
    const byteCharacters = atob(b64Data);
    const byteArrays = [];
    for (let offset = 0; offset < byteCharacters.length; offset += 512) {
        const slice = byteCharacters.slice(offset, offset + 512);
        const bytes = new Array(slice.length);
        for (let i = 0; i < slice.length; i++) bytes[i] = slice.charCodeAt(i);
        byteArrays.push(new Uint8Array(bytes));
    }
    const mimeMap: any = {
        docx: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
        pdf: "application/pdf",
        html: "text/html",
        txt: "text/plain",
        rtf: "application/rtf",
        odt: "application/vnd.oasis.opendocument.text",
        md: "text/markdown",
        epub: "application/epub+zip"
    };
    return new Blob(byteArrays, { type: mimeMap[ext] || "application/octet-stream" });
}

const LatexToWordConverter = () => {
    const [input, setInput] = useState('');
    const [marksMap, setMarksMap] = useState<{ [x: string]: string }>({});
    const [marksExpand, setMarksExpand] = useState<{ [x: string]: boolean }>({});
    const [error, setError] = useState('');
    const [status, setStatus] = useState<{ [x: string]: Status }>({});
    const [fileList, setFileList] = useState<File[]>([]);
    const [tasks, setTasks] = useState<{ name: string, content: string }[]>([]);
    const [running, setRunning] = useState(false);
    const [taskResults, setTaskResults] = useState<{ [name: string]: TaskResult }>({});
    const [downloading, setDownloading] = useState<{ [x: string]: boolean }>({});
    const { t } = useTranslation(['paper', 'base']);
    const [engine, setEngine] = useState('sally');
    const { value: wordStyleConfig } = useLocalStore<WordStyleConfig>('wordStyleConfig', null);
    const [entryPoint, setEntryPoint] = useState('main.tex');
    const [merging, setMerging] = useState(false);
    const [activeTab, setActiveTab] = useState('tex');
    const [zipFile, setZipFile] = useState<File | null>(null);

    const setTaskStatus = (key: string, s: Status) => {
        setStatus((prev) => ({ ...prev, [key]: s }));
    };

    function splitBySection(latexText: string) {
        const sectionRegex = /\\section\{[^}]+\}/g;
        const sections = [];
        let match;
        let lastIndex = 0;
        while ((match = sectionRegex.exec(latexText)) !== null) {
            if (match.index > 0) {
                const prevSection = latexText.substring(lastIndex, match.index).trim();
                if (prevSection) sections.push(prevSection);
            }
            lastIndex = match.index;
        }
        if (lastIndex < latexText.length) {
            const lastSection = latexText.substring(lastIndex).trim();
            if (lastSection) sections.push(lastSection);
        }
        return sections;
    }

    const convertParagraphs = async (paragraph: string, name: string): Promise<string> => {
        const markdownProcessor = new StreamingMarkdownProcessor();
        let accumulated = '';

        const { apiKey } = await getCurrentModelConfig();

        await chatByTemplate(prompt, { input: paragraph }, {
            model: apiKey ? undefined : DEFAULT_MODEL,
            stream: true,
            temperature: 0.1,
            max_tokens: 8000
        }, async (done, result) => {
            if (done) {
                const finalParagraphs = await markdownProcessor.finalize();
                for (const p of finalParagraphs) {
                    if (p.trim()) {
                        accumulated += '\n\n' + p;
                        setMarksExpand((prev) => ({ ...prev, [name]: true }));
                        setMarksMap((prev) => ({
                            ...prev,
                            [name]: (prev?.[name] || '') + '\n\n' + p,
                        }));
                        moveMarkInView(name);
                    }
                }
                return;
            }
            if (result?.delta?.content) {
                const { newParagraphs } = await markdownProcessor.processStream(result.delta.content);
                for (const p of newParagraphs) {
                    if (p.trim()) {
                        accumulated += '\n\n' + p;
                        setMarksExpand((prev) => ({ ...prev, [name]: true }));
                        setMarksMap((prev) => ({
                            ...prev,
                            [name]: (prev?.[name] || '') + '\n\n' + p,
                        }));
                        moveMarkInView(name);
                    }
                }
            }
        });

        return accumulated;
    };

    const convertToMarkdown = async (content: string, name: string): Promise<string> => {
        const paragraphs = splitBySection(content);
        let fullMarkdown = '';
        for (const paragraph of paragraphs) {
            const md = await convertParagraphs(paragraph, name);
            fullMarkdown += md;
        }
        return fullMarkdown;
    };

    const convertByPandoc = async (file: File, name: string): Promise<string | null> => {
        const fd = new FormData();
        fd.append('document', file);
        fd.append('outputFormat', 'docx');
        const token = await getToken();
        const res = await fetch(`${SHEET_CHAT_SITE}/api/pandoc/convert`, {
            method: 'POST',
            body: fd,
            headers: { Authorization: `Bearer ${token}` }
        });
        const json = await res.json();
        if (!res.ok) throw new Error(json.error || 'Conversion failed');
        if (!json.data) throw new Error('No data returned from conversion');
        return json.data; // base64 docx
    };

    const uploadFile = async (blob: Blob, name: string): Promise<string> => {
        const file = new File([blob], `${name}.docx`, {
            type: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
        });
        const formData = new FormData();
        formData.append('file', file);
        const token = await getToken();
        const response = await fetch(SHEET_CHAT_SITE + '/api/file/upload', {
            method: 'POST',
            headers: { Authorization: `Bearer ${token}` },
            body: formData,
        });
        const data = await response.json();
        if (!response.ok) throw new Error(data.error || 'Upload failed');
        return data.downloadUrl;
    };

    // After streaming is done, convert the markdown to OOXML and save in task results
    const buildWordFromMarkdown = async (markdown: string, name: string) => {
        try {
            const ooxmls = await markdownToWordOOXML(markdown, wordStyleConfig);
            if (!ooxmls?.length) return;
            const item = ooxmls[0];
            setTaskResults((prev) => ({
                ...prev,
                [name]: { name, content: markdown, ooxml: item.ooxml }
            }));
        } catch (e) {
            console.error('Failed to build word from markdown:', e);
        }
    };

    const checkContentType = (content: string): 'markdown' | 'latex' | 'unknown' => {
        const trimmedContent = content.trim();
        if (!trimmedContent.length) return 'unknown';

        const latexPatterns = [
            /\\documentclass\{.*\}/, /\\begin\{document\}/, /\\end\{document\}/,
            /\\section\{.*\}/, /\\subsection\{.*\}/, /\\textbf\{.*\}/,
            /\\textit\{.*\}/, /\\usepackage\{.*\}/, /\$\$[^$]*\$\$/,
            /\$[^$]*\$/, /\\begin\{equation\}/, /\\begin\{align\}/,
            /\\[a-zA-Z]+\{/, /%.*$/m,
        ];
        const markdownPatterns = [
            /^#{1,6}\s+.+$/m, /^[-*+]\s+.+$/m, /^\d+\.\s+.+$/m,
            /\[.*\]\(.*\)/, /!\[.*\]\(.*\)/, /^```.*$/m,
            /^~~~.*$/m, /^ {4,}.+$/m, /^>\s+.+$/m,
            /^[-*_]{3,}$/m, /\*\*.+\*\*/, /\*.+\*/, /__.+\__/, /_.+_/, /~~.+~~/,
        ];

        let latexScore = 0, markdownScore = 0;
        latexPatterns.forEach(p => { const m = trimmedContent.match(p); if (m) latexScore += m.length; });
        markdownPatterns.forEach(p => { const m = trimmedContent.match(p); if (m) markdownScore += m.length; });

        if (trimmedContent.includes('\\') && !trimmedContent.includes('```')) latexScore += 2;
        if (trimmedContent.includes('# ') && !trimmedContent.includes('\\#')) markdownScore += 2;

        if (latexScore > markdownScore && latexScore > 0) return 'latex';
        if (markdownScore > latexScore && markdownScore > 0) return 'markdown';
        if (latexScore === markdownScore && latexScore > 0) {
            if (trimmedContent.includes('\\begin{document}') || trimmedContent.includes('\\documentclass')) return 'latex';
            if (trimmedContent.includes('```') || trimmedContent.match(/^#{1,6}\s/)) return 'markdown';
        }
        return 'unknown';
    };

    const startConvert = async () => {
        setRunning(true);
        setError('');
        setMarksMap({});
        setTasks([]);
        setStatus({});
        setMarksExpand({});
        setTaskResults({});

        let currentInput = input;
        if (activeTab === 'zip') {
            if (!zipFile) {
                setError(t('please_select_zip'));
                setRunning(false);
                return;
            }
            setMerging(true);
            try {
                currentInput = await mergeLatexFiles(zipFile, entryPoint);
                setInput(currentInput);
            } catch (e: any) {
                setError(t('merge_failed') + ': ' + e.message);
                setMerging(false);
                setRunning(false);
                return;
            } finally {
                setMerging(false);
            }
        }

        const texts = [];
        if (currentInput) {
            const contentType = checkContentType(currentInput);
            let name, type;
            if (contentType === 'latex') { name = 'input.tex'; type = 'application/x-tex'; }
            else if (contentType === 'markdown') { name = 'input.md'; type = 'text/markdown'; }
            else { name = 'input.txt'; type = 'text/plain'; }
            const file = new File([currentInput], name, { type });
            texts.push({ name: 'Input', file, content: currentInput });
        }

        if (fileList.length > 0) {
            for (let i = 0; i < fileList.length; i++) {
                const file = fileList[i];
                const text = await parseDocument(file);
                texts.push({ name: `${i + 1}. ${file.name}`, file, content: text });
            }
        }

        setTasks(texts);
        setStatus(texts.reduce((acc, t) => ({ ...acc, [t.name]: 'Pending' }), {}));

        for (const text of texts) {
            setTaskStatus(text.name, 'Processing');
            try {
                if (engine === 'pandoc') {
                    try {
                        const base64 = await convertByPandoc(text.file, text.name);
                        if (base64) {
                            setTaskResults((prev) => ({
                                ...prev,
                                [text.name]: { name: text.name, content: '', base64 }
                            }));
                            setTaskStatus(text.name, 'Success');
                            continue;
                        }
                    } catch (e) {
                        // Pandoc failed, fall through to Sally
                    }
                }
                // Sally engine (or pandoc fallback)
                const markdown = await convertToMarkdown(text.content, text.name);
                await buildWordFromMarkdown(markdown, text.name);
                setTaskStatus(text.name, 'Success');
            } catch (e: any) {
                setTaskStatus(text.name, 'Failed');
                setError(e.message);
            }
        }

        setRunning(false);
    };

    const handleStop = () => {
        if ((window as any).abort) (window as any).abort();
        setRunning(false);
    };

    const onZipSelect = async (files: File[]) => {
        if (files.length === 0) return;
        setMerging(true);
        setError('');
        try {
            const merged = await mergeLatexFiles(files[0], entryPoint);
            setInput(merged);
        } catch (err: any) {
            console.error('Merge failed:', err);
            setError(t('merge_failed') + ': ' + err.message);
        } finally {
            setMerging(false);
        }
    };

    const onFileSelect = (files: File[]) => {
        const oldFiles = fileList.filter((f) => !files.some((item) => item.name === f.name && item.size === f.size));
        setFileList(oldFiles.concat(files));
    };

    const onFileRemove = (index: number) => {
        setFileList(fileList.filter((_, i) => i !== index));
    };

    const expand = (name: string) => {
        setMarksExpand((prev) => ({ ...prev, [name]: !prev[name] }));
        setTimeout(() => {
            document.getElementById(name)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
        }, 500);
    };

    const moveMarkInView = (name: string) => {
        setTimeout(() => {
            const el = document.getElementById(`mark_${name}`);
            if (el) {
                el.scrollIntoView({ behavior: 'smooth', block: 'end' });
            }
        }, 200);
    };

    const onInsert = async (name: string) => {
        const result = taskResults[name];
        if (!result?.ooxml) return;
        await docApi.insertText(result.ooxml, { type: 'ooxml' });
    };

    const onDownload = async (name: string, e: React.MouseEvent) => {
        e.stopPropagation();
        const result = taskResults[name];
        if (!result) return;

        if (result.dataUrl) {
            const a = document.createElement('a');
            a.href = result.dataUrl;
            a.target = '_blank';
            a.download = `${name}.docx`;
            a.click();
            return;
        }

        try {
            setDownloading((prev) => ({ ...prev, [name]: true }));
            let blob: Blob;
            if (result.base64) {
                blob = b64toBlob(result.base64, 'docx');
            } else if (result.ooxml) {
                const buffer = await ooxmlToWordBuffer(result.ooxml);
                blob = new Blob([buffer], {
                    type: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
                });
            } else {
                return;
            }

            const dataUrl = await uploadFile(blob, name);
            setTaskResults((prev) => ({
                ...prev,
                [name]: { ...prev[name], dataUrl }
            }));

            const a = document.createElement('a');
            a.href = dataUrl;
            a.target = '_blank';
            a.download = `${name}.docx`;
            a.click();
        } catch (err: any) {
            console.error('Download failed:', err);
            setError(err.message || 'Download failed');
        } finally {
            setDownloading((prev) => ({ ...prev, [name]: false }));
        }
    };

    return (
        <div className="w-full flex-1 flex flex-col mx-auto px-2 space-y-2 overflow-auto">
            <div className='flex flex-row items-center justify-between pt-2 px-0'>
                <LicenseSetting className="text-sm rounded-sm" />
            </div>

            <Tabs value={activeTab} onValueChange={setActiveTab} className="w-full">
                <TabsList className="grid w-full grid-cols-2">
                    <TabsTrigger value="tex">{t('tex_content')}</TabsTrigger>
                    <TabsTrigger value="zip">{t('zip_package')}</TabsTrigger>
                </TabsList>

                <TabsContent value="tex" className="space-y-2 mt-2">
                    <div className='relative w-full'>
                        <Textarea
                            value={input}
                            onChange={(e) => setInput(e.target.value || '')}
                            placeholder={t('latext_to_word_tip')}
                            className="h-[150px] w-full p-2"
                        />
                        {input && (
                            <XCircle className='absolute top-2 right-2 text-gray-500 cursor-pointer' onClick={() => setInput('')} />
                        )}
                    </div>
                    <FileList fileList={fileList} onFileRemove={onFileRemove} />
                    <div className='flex flex-row items-center justify-start'>
                        <FileSelector
                            icon={Paperclip}
                            config={{ maxSize: 20 * 1024 * 1024, maxFiles: 20, multiple: true, accept: { image: false, text: true, xlsx: false } }}
                            onSelect={onFileSelect}
                        >
                            {t('base:common.attach_file', 'Attach File')}
                        </FileSelector>
                    </div>
                </TabsContent>

                <TabsContent value="zip" className="space-y-4 mt-2">
                    <div className="flex flex-col space-y-3 p-4 border-2 border-dashed rounded-lg bg-muted/30">
                        <div className="flex flex-row items-center justify-between">
                            <div className="flex flex-col">
                                <span className="text-sm font-semibold">{t('step_1_upload_archive')}</span>
                                <span className="text-xs text-muted-foreground">{t('step_1_description')}</span>
                            </div>
                            <FileSelector
                                icon={Archive}
                                config={{
                                    maxSize: 100 * 1024 * 1024,
                                    maxFiles: 1,
                                    multiple: false,
                                    accept: { zip: true }
                                }}
                                onSelect={(files) => setZipFile(files[0])}
                                className="h-9"
                            >
                                {zipFile ? t('change_zip') : t('select_zip')}
                            </FileSelector>
                        </div>

                        {zipFile && (
                            <div className="flex items-center p-2 bg-background border rounded-md">
                                <Archive className="h-4 w-4 mr-2 text-primary" />
                                <span className="text-xs truncate">{zipFile.name}</span>
                                <XCircle
                                    className="h-4 w-4 ml-auto text-muted-foreground cursor-pointer hover:text-destructive"
                                    onClick={() => setZipFile(null)}
                                />
                            </div>
                        )}

                        <div className="flex flex-col space-y-1.5">
                            <Label htmlFor="entry-point" className="text-sm font-semibold">{t('step_2_entry_point')}</Label>
                            <Input
                                id="entry-point"
                                value={entryPoint}
                                onChange={(e) => setEntryPoint(e.target.value)}
                                placeholder={t('entry_point_placeholder')}
                                className="h-9"
                            />
                            <p className="text-[10px] text-muted-foreground">{t('entry_point_tip')}</p>
                        </div>
                    </div>
                </TabsContent>
            </Tabs>

            <div className="flex flex-col space-y-2 pt-2 px-0">
                <Label className="text-sm font-medium">{t('conversion_engine')}</Label>
                <RadioGroup defaultValue={engine} onValueChange={setEngine} className="flex flex-row items-center space-x-2">
                    <Tooltip tip={t('sally_description')}>
                        <div className='flex flex-row items-center space-x-2 cursor-pointer'>
                            <RadioGroupItem className='cursor-pointer' value="sally" id="sally" />
                            <Label className='cursor-pointer' htmlFor="sally">{t('sally')}</Label>
                        </div>
                    </Tooltip>
                    <Tooltip tip={t('pandoc_description')}>
                        <div className='flex flex-row items-center space-x-2 cursor-pointer'>
                            <RadioGroupItem className='cursor-pointer' value="pandoc" id="pandoc" />
                            <Label className='cursor-pointer' htmlFor="pandoc">{t('pandoc')}</Label>
                        </div>
                    </Tooltip>
                </RadioGroup>
                <AlertLocal hideIcon={true} storeKey='latex_to_word_tip'>
                    <div>
                        <p>
                            <span className="font-medium">{t('sally')}</span>
                            <span className="text-muted-foreground ml-2">{t('sally_description')}</span>
                        </p>
                        <p>
                            <span className="font-medium">{t('pandoc')}</span>
                            <span className="text-muted-foreground ml-2">{t('pandoc_description')}</span>
                        </p>
                    </div>
                </AlertLocal>
            </div>
            <div className='flex flex-row items-center justify-start pt-2 px-0 space-x-2'>
                <Button loading={running} className="w-auto sm:w-auto px-4" onClick={startConvert}>
                    {t('convert')}
                </Button>
                {running && (
                    <Button variant='secondary' disabled={!running} className="w-auto sm:w-auto px-4" onClick={handleStop}>
                        {t('base:common.stop_output')}
                    </Button>
                )}
            </div>

            <div className='w-full px-0 py-2 space-y-1'>
                {tasks.filter(p => status[p.name]).map((file, index) => {
                    const isDone = status[file.name] === 'Success' || status[file.name] === 'Failed';
                    const result = taskResults[file.name];
                    const hasMarkdown = !!marksMap[file.name];

                    return (
                        <div key={index} className='flex flex-col' id={file.name}>
                            <div
                                className="flex items-center justify-between p-2 border rounded-md cursor-pointer hover:bg-accent/50 transition-colors"
                                onClick={() => expand(file.name)}
                            >
                                <span className='flex flex-row items-center flex-1 whitespace-nowrap overflow-hidden text-sm text-ellipsis'>
                                    {hasMarkdown && (
                                        marksExpand[file.name]
                                            ? <ChevronUp className='mr-1 h-5 w-5 text-gray-400' />
                                            : <ChevronDown className='mr-1 h-5 w-5 text-gray-400' />
                                    )}
                                    <span>{file.name}</span>
                                </span>
                                <div className='flex flex-row items-center space-x-1' onClick={(e) => e.stopPropagation()}>
                                    {/* Insert button - shown when conversion succeeded and ooxml is available */}
                                    {isDone && result?.ooxml && (
                                        <Button
                                            size='icon'
                                            variant='ghost'
                                            className="h-6 w-6 shrink-0"
                                            onClick={() => onInsert(file.name)}
                                            title={t('base:common.insert', 'Insert')}
                                        >
                                            <FileOutput className="h-4 w-4" />
                                        </Button>
                                    )}
                                    {/* Download button - shown when conversion succeeded and result has base64 or ooxml */}
                                    {isDone && (result?.ooxml || result?.base64) && (
                                        <Button
                                            size='icon'
                                            variant='ghost'
                                            className="h-6 w-6 shrink-0"
                                            onClick={(e) => onDownload(file.name, e)}
                                            loading={downloading[file.name]}
                                            title={t('base:common.download', 'Download')}
                                        >
                                            <Download className="h-4 w-4" />
                                        </Button>
                                    )}
                                    <span className={cn(
                                        "px-2 py-1 text-xs font-medium bg-gray-100 rounded",
                                        status?.[file.name] === 'Success' ? 'text-green-700' : 'text-red-700'
                                    )}>
                                        {status?.[file.name]}
                                    </span>
                                </div>
                            </div>

                            {marksExpand[file.name] && marksMap[file.name] && (
                                <div id={`mark_${file.name}`}>
                                    <Markdown className='bubble text mt-2 mb-8 px-0'>
                                        {marksMap[file.name]}
                                    </Markdown>
                                </div>
                            )}
                        </div>
                    );
                })}
            </div>

            {error && (
                <div className='w-full p-2 overflow-auto text-sm text-red-500'>
                    {error}
                </div>
            )}
        </div>
    );
};

export default LatexToWordConverter;
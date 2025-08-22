import React, { useState } from 'react';
import Button from "chat-list/components/button";
import { Textarea } from "chat-list/components/ui/textarea";
import { sleep, StreamingMarkdownProcessor } from 'chat-list/utils';
import { chatByTemplate } from 'chat-list/service/message';
import prompt from './prompt.md';
import docApi from '@api/doc';
import Markdown from 'chat-list/components/markdown';
import { useTranslation } from 'react-i18next';
import { getCurrentModelConfig, getToken } from 'chat-list/local/local';
import LicenseSetting from '../license-setting';
import FileSelector from 'chat-list/components/file-selector';
import FileList from 'chat-list/components/composer/Composer/FileList';
import { ChevronDown, ChevronUp, Paperclip, XCircle } from 'lucide-react';
import { cn } from 'chat-list/lib/utils';
import { DEFAULT_MODEL } from 'chat-list/config/llm';
import { parseDocument } from 'chat-list/utils/file';
import { SHEET_CHAT_SITE } from 'chat-list/config/site';
import { Label } from '../ui/label';
import { RadioGroup, RadioGroupItem } from '../ui/radio-group';
import AlertLocal from 'chat-list/components/alert-local';
import Tooltip from 'chat-list/components/tooltip';

type Status = 'Pending' | 'Processing' | 'Success' | 'Failed';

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
    const [marks, setMarks] = useState([]);
    const [marksMap, setMarksMap] = useState<{ [x: string]: string }>({});
    const [linksMap, setLinksMap] = useState<{ [x: string]: string }>({});
    const [marksExpand, setMarksExpand] = useState<{ [x: string]: boolean }>({})
    const [error, setError] = useState('');
    const [status, setStatus] = useState<{ [x: string]: Status }>({});
    const [fileList, setFileList] = useState<File[]>([]);
    const [tasks, setTasks] = useState<{ name: string, content: string }[]>([]);
    const [running, setRunning] = useState(false);
    const { t } = useTranslation(['paper', 'base']);
    const [engine, setEngine] = useState('sally'); // 'sally' or 'pandoc'
    const setTaskStatus = (key: string, status: Status) => {
        setStatus((prevStatus) => ({
            ...prevStatus,
            [key]: status,
        }));
    }
    function splitBySection(latexText: string) {
        const sectionRegex = /\\section\{[^}]+\}/g;
        const sections = [];
        let match;
        let lastIndex = 0;

        while ((match = sectionRegex.exec(latexText)) !== null) {
            if (match.index > 0) {
                const prevSection = latexText.substring(lastIndex, match.index).trim();
                if (prevSection) {
                    sections.push(prevSection);
                }
            }
            lastIndex = match.index;
        }

        if (lastIndex < latexText.length) {
            const lastSection = latexText.substring(lastIndex).trim();
            if (lastSection) {
                sections.push(lastSection);
            }
        }

        return sections;
    }

    const convertParagraphs = async (paragraph: string, name: string) => {
        const markdownProcessor = new StreamingMarkdownProcessor();

        const { apiKey, } = await getCurrentModelConfig();

        await chatByTemplate(prompt, {
            input: paragraph
        }, {
            model: apiKey ? undefined : DEFAULT_MODEL,
            stream: true,
            temperature: 0.1,
            max_tokens: 8000
        },
            async (done, result) => {
                // console.log(result.delta?.content)
                if (done) {
                    // 处理最后剩余的内容
                    const finalParagraphs = await markdownProcessor.finalize();
                    for (const paragraph of finalParagraphs) {
                        if (paragraph.trim()) {  // 只插入非空段落
                            // range = range.insertOoxml(paragraph, Word.InsertLocation.after);
                            // await insertMarkdown(paragraph)
                            try {
                                setMarksExpand({ [name]: true });
                                setMarksMap((prevMarksMap) => {
                                    return {
                                        ...prevMarksMap,
                                        [name]: (prevMarksMap?.[name] || "") + '\n\n' + paragraph,
                                    };
                                })
                                moveMarkInView(name)
                                await docApi.insertText(paragraph);
                            } catch (e) {
                                console.error('Error inserting text:', e);
                                setError(t('try_insert_manually'));
                                // setMarks((prevMarks) => [...prevMarks, paragraph]);
                            }

                        }
                    }
                    return;
                }

                if (result?.delta?.content) {
                    // 处理流式内容
                    const { newParagraphs, remainingBuffer } =
                        await markdownProcessor.processStream(result.delta.content);

                    // 只插入新的段落
                    for (const paragraph of newParagraphs) {
                        if (paragraph.trim()) {  // 只插入非空段落
                            // range = range.insertOoxml(paragraph, Word.InsertLocation.after);
                            try {
                                setMarksExpand({ [name]: true });
                                setMarksMap((prevMarksMap) => {
                                    return {
                                        ...prevMarksMap,
                                        [name]: (prevMarksMap?.[name] || "") + '\n\n' + paragraph,
                                    };
                                });
                                moveMarkInView(name)
                                await docApi.insertText(paragraph)

                            } catch (e) {
                                console.error('Error inserting text:', e);
                                setError(t('try_insert_manually'));
                                // setMarks((prevMarks) => [...prevMarks, paragraph]);
                            }
                        }
                    }
                }
            }
        );
        // const result = await chatByTemplate(prompt, {
        //     input: paragraph
        // }, {
        //     model: apiKey ? undefined : 'gpt-4o-mini',
        //     stream: true,
        //     temperature: 0.1
        // }, () => { });
        // try {
        //     const paragraph = result.content;
        //     await docApi.insertText(paragraph)
        // } catch (e) {
        //     console.error('Error inserting text:', e);
        //     setError(t('try_insert_manually'));
        //     setMarks((prevMarks) => [...prevMarks, paragraph]);
        // }
    }
    const convert = async (content: string, name: string) => {

        const paragraphs = splitBySection(content);
        console.log('paragraphs', paragraphs)
        for (const paragraph of paragraphs) {
            await convertParagraphs(paragraph, name);
        }
    }

    const convertByPandoc = async (file: File, name: string) => {
        const fd = new FormData();
        fd.append('document', file);
        fd.append('outputFormat', 'docx');
        const token = await getToken();
        const res = await fetch(`${SHEET_CHAT_SITE}/api/pandoc/convert`, {
            method: 'POST',
            body: fd,
            headers: {
                Authorization: `Bearer ${token}`,
            }
        });

        const json = await res.json();

        if (!res.ok) throw new Error(json.error || 'Conversion failed');

        if (!json.data) throw new Error('No data returned from conversion');

        const blob = b64toBlob(json.data, json.format);
        const url = URL.createObjectURL(blob);
        const link = `
        <a href="${url}" download="${json.filename}" style="color:#0069d9;font-weight:bold;">
            <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" class="lucide lucide-arrow-down-to-line-icon lucide-arrow-down-to-line"><path d="M12 17V3"/><path d="m6 11 6 6 6-6"/><path d="M19 21H5"/></svg>
        </a>`;
        setLinksMap((prevLinksMap) => ({
            ...prevLinksMap,
            [name]: link
        }));
        await docApi.insertFileFromBase64(json.data, 'After');
    }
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

    const startConvert = async () => {
        setRunning(true);
        setError('');
        setMarks([]);
        setMarksMap(() => ({}));
        setTasks(() => ([]));
        setStatus(() => ({}));
        setMarksExpand(() => ({}));

        const texts = [];
        if (input) {
            const contentType = checkContentType(input);
            let name, type;
            if (contentType === 'latex') {
                name = 'input.tex';
                type = 'application/x-tex';
            } else if (contentType === 'markdown') {
                name = 'input.md';
                type = 'text/markdown';
            } else {
                name = 'input.txt';
                type = 'text/plain';
            }
            const file = new File([input], name, { type });
            texts.push({
                name: 'Input',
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

        setTasks(texts);

        const status = texts.reduce((acc, text) => {
            return {
                ...acc,
                [text.name]: 'Pending'
            }
        }, {});

        setStatus(status);
        if (engine === 'sally') {
            for (const text of texts) {
                setTaskStatus(text.name, 'Processing');
                try {
                    await convert(text.content, text.name);
                    setTaskStatus(text.name, 'Success');
                } catch (e) {
                    setTaskStatus(text.name, 'Failed');
                    setError(e.message);
                }
            }
        } else if (engine === 'pandoc') {
            for (const text of texts) {
                setTaskStatus(text.name, 'Processing');
                try {
                    await convertByPandoc(text.file, text.name);
                    setTaskStatus(text.name, 'Success');
                } catch (e) {
                    try {
                        await convert(text.content, text.name);
                        setTaskStatus(text.name, 'Success');
                    } catch (e) {
                        setTaskStatus(text.name, 'Failed');
                        setError(e.message);
                    }
                }
            }
        }
        // for (const text of texts) {
        //     setTaskStatus(text.name, 'Processing');
        //     try {
        //         await convertByPandoc(text.file, text.name);
        //         setTaskStatus(text.name, 'Success');
        //     } catch (e) {
        //         try {
        //             await convert(text.content, text.name);
        //             setTaskStatus(text.name, 'Success');
        //         } catch (e) {
        //             setTaskStatus(text.name, 'Failed');
        //             setError(e.message);
        //         }
        //     }
        // }
        setRunning(false);
        setMarksExpand({});

    }
    const handleStop = async () => {
        if (window.abort) {
            window.abort();
        }
        setRunning(false);
        // await stopChat();
    }
    const onFileSelect = async (files: File[]) => {
        const oldFiles = fileList.filter((file: File) => !files.some((item: File) => item.name === file.name && item.size === file.size));
        const newFiles = oldFiles.concat(files);
        setFileList(newFiles);
    };
    const onFileRemove = (index: number) => {
        const newFiles = fileList.filter((item, i) => i !== index);
        setFileList(newFiles);
    };
    const expand = (name: string) => {
        setMarksExpand((prevExpanded) => {
            const newExpanded = { ...prevExpanded };
            newExpanded[name] = !newExpanded[name];
            return newExpanded;
        });
        setTimeout(() => {
            const element = document.getElementById(name);
            if (element) {
                element.scrollIntoView({ behavior: 'smooth', block: 'start' });
            }
        }, 500);
    }
    const moveMarkInView = (name: string) => {
        const element = document.getElementById(`mark_${name}`);
        if (element) {
            element.scrollIntoView({ behavior: 'smooth', block: 'end' });
        }
    }
    const onInputChange = (e: React.ChangeEvent<HTMLTextAreaElement>) => {
        const value = e.target.value || "";
        setInput(value);
    }

    return (
        <div className="w-full flex-1 flex flex-col  mx-auto px-2 space-y-2 overflow-auto">
            <div className='flex flex-row items-center justify-between pt-2 px-0'>
                <LicenseSetting className="text-sm rounded-sm" />
            </div>
            <div className='relative w-full'>
                <Textarea
                    value={input}
                    onChange={onInputChange}
                    placeholder={t('latext_to_word_tip')}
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
            <div className="flex flex-col space-y-2 pt-2 px-0">
                <Label className="text-sm font-medium">{t('conversion_engine')}</Label>
                <RadioGroup defaultValue={engine} onValueChange={setEngine} className="flex flex-row items-center space-x-2">
                    <Tooltip tip={t('sally_description')}>
                        <div className='flex flex-row items-center space-x-2 cursor-pointer'>
                            <RadioGroupItem className='cursor-pointer' value="sally" id="sally" />
                            <Label className='cursor-pointer' htmlFor="sally">Sally</Label>
                        </div>
                    </Tooltip>
                    <Tooltip className='flex flex-row items-center space-x-2 cursor-pointer' tip={t('pandoc_description')}>
                        <div className='flex flex-row items-center space-x-2 cursor-pointer'>
                            <RadioGroupItem className='cursor-pointer' value="pandoc" id="pandoc" />
                            <Label className='cursor-pointer' htmlFor="pandoc">Pandoc</Label>
                        </div>
                    </Tooltip>
                </RadioGroup>
                <AlertLocal hideIcon={true} storeKey='latex_to_word_tip'>
                    <div>
                        <p>
                            <span className="font-medium">Sally</span>
                            <span className="text-muted-foreground ml-2">
                                {t('sally_description')}
                            </span>
                        </p>
                        <p>
                            <span className="font-medium">Pandoc</span>
                            <span className="text-muted-foreground ml-2">
                                {t('pandoc_description')}
                            </span>
                        </p>
                    </div>
                </AlertLocal>
            </div>
            <div className='flex flex-row items-center justify-start pt-2 px-0 space-x-2'>
                <Button
                    loading={running}
                    className="w-auto sm:w-auto px-4"
                    onClick={startConvert}
                >
                    {t('convert')}
                </Button>
                {
                    running && (
                        <Button
                            variant='secondary'
                            disabled={!running}
                            className="w-auto sm:w-auto px-4"
                            onClick={handleStop}
                        >
                            {t('base:common.stop_output')}
                        </Button>
                    )
                }

            </div>
            <div className='w-full px-0 py-2 space-y-1'>
                {
                    tasks.filter(p => status[p.name]).map((file, index) => {
                        return (
                            <div key={index} className='flex flex-col' id={file.name}>
                                <div className="flex items-center justify-between p-2 border rounded-md cursor-pointer" onClick={expand.bind(null, file.name)}>
                                    <span className='flex flex-row items-center flex-1 whitespace-nowrap overflow-hidden text-sm text-ellipsis'>
                                        {
                                            marksMap[file.name] && (
                                                <>
                                                    {
                                                        marksExpand[file.name] && <ChevronUp className='mr-1 h-5 w-5 text-gray-400' />
                                                    }
                                                    {
                                                        !marksExpand[file.name] && <ChevronDown className='mr-1 h-5 w-5 text-gray-400' />
                                                    }
                                                </>
                                            )
                                        }
                                        <span>
                                            {file.name || file.content}
                                        </span>
                                    </span>
                                    <div className='flex flex-row items-center space-x-2'>
                                        {
                                            (status?.[file?.name] === 'Success' && linksMap[file.name]) && (
                                                <div className='bg-gray-100 hover:bg-gray-200 rounded px-2 py-1 text-xs font-medium cursor-pointer' dangerouslySetInnerHTML={{
                                                    __html: linksMap[file.name]
                                                }}>
                                                </div>
                                            )
                                        }
                                        <span className={cn("px-2 py-1 text-xs font-medium  bg-gray-100 rounded",
                                            status?.[file?.name] === 'Success' ? 'text-green-700' : 'text-red-700'
                                        )}>
                                            {status?.[file?.name]}
                                        </span>
                                    </div>
                                </div>
                                {
                                    marksExpand[file.name] && (
                                        <div key={index} id={`mark_${file.name}`}>
                                            {
                                                marksMap[file.name] && (
                                                    <Markdown key={index} className='bubble text mt-2 mb-8 px-0'>
                                                        {marksMap[file.name]}
                                                    </Markdown>
                                                )
                                            }

                                        </div>
                                    )
                                }
                            </div>

                        )
                    })
                }
            </div>
            {
                error && (
                    <div className='w-full p-2 overflow-auto text-sm'>
                        {error}
                    </div>
                )
            }

            {/* <div className='w-full p-2 flex-1 overflow-auto'>
                {
                    marks.map((mark, index) => {
                        return (
                            <Markdown key={index} className='bubble text mb-8 px-0'>
                                {mark}
                            </Markdown>
                        )
                    })
                }
            </div> */}
        </div>
    );
};

export default LatexToWordConverter;
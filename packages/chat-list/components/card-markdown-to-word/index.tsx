import React, { useState } from 'react';
import { useTranslation } from 'react-i18next';
import WordStyleConfigDialog from 'chat-list/components/word-style-config';
import useLocalStore from 'chat-list/hook/useLocalStore';
import { WordStyleConfig } from 'chat-list/types/word-style';
import { WORD_STYLE_CONFIG_KEY } from 'chat-list/config/word-style';
import { markdownToWordOOXML } from 'chat-list/utils/mark-to-ooxml';
import { ooxmlToWordBuffer } from 'chat-list/utils/ooxml-to-word';
import { getProjectFileService } from 'chat-list/service/file';
import { FileText, CheckCircle, AlertCircle, Loader } from 'lucide-react';

interface CardMarkdownToWordProps {
    filePath: string;
    fileName: string;
    content: string;
    onSaved?: (savedPath: string) => void;
}

const CardMarkdownToWord: React.FC<CardMarkdownToWordProps> = ({ filePath, fileName, content, onSaved }) => {
    const { t } = useTranslation(['mark', 'base']);
    const { value: wordStyleConfig, setValue: setWordStyleConfig } = useLocalStore<WordStyleConfig>(WORD_STYLE_CONFIG_KEY, null);
    const [running, setRunning] = useState(false);
    const [status, setStatus] = useState<'idle' | 'loading' | 'success' | 'error'>('idle');
    const [error, setError] = useState('');
    const [savedPath, setSavedPath] = useState('');

    const onExportWord = async (config: WordStyleConfig) => {
        try {
            setWordStyleConfig(config);
            setRunning(true);
            setStatus('loading');
            setError('');

            // Convert markdown to OOXML
            const ooxmls = await markdownToWordOOXML(content, config);
            if (!ooxmls || ooxmls.length === 0) {
                throw new Error('Conversion produced no output');
            }

            const ooxml = ooxmls[0].ooxml;

            // Convert OOXML to Word buffer
            const buffer = await ooxmlToWordBuffer(ooxml);
            const blob = new Blob([buffer], {
                type: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
            });

            // Determine output path: same directory as the input, with .docx extension
            const dir = filePath.substring(0, filePath.lastIndexOf('/') + 1);
            const baseName = fileName.replace(/\.[^/.]+$/, '');
            const outputPath = `${dir}${baseName}.docx`;

            // Save to project directory
            const fileService = getProjectFileService();
            if (!fileService) {
                throw new Error('No project selected. Please select a project first.');
            }

            await fileService.writeBinary(outputPath, blob, {
                mimeType: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
            });

            setSavedPath(outputPath);
            setStatus('success');
            onSaved?.(outputPath);
        } catch (e: any) {
            console.error('Export Word failed:', e);
            setStatus('error');
            setError(e.message || 'Export failed');
        } finally {
            setRunning(false);
        }
    };

    return (
        <div className="w-full flex flex-col mx-auto space-y-3 overflow-auto border rounded-lg bg-card p-4">
            {/* File info */}
            <div className="flex flex-row items-center gap-2">
                <FileText className="h-5 w-5 text-blue-500 shrink-0" />
                <span className="font-medium text-sm truncate" title={filePath}>
                    {fileName}
                </span>
            </div>

            <p className="text-xs text-muted-foreground">
                {t('mark:mark_to_word_tip', 'Convert this Markdown file to Word (.docx) and save to the project directory.')}
            </p>

            {/* Actions */}
            <div className="flex flex-row items-center gap-2">
                <WordStyleConfigDialog
                    loading={running}
                    initConfig={wordStyleConfig}
                    onExport={onExportWord}
                />
            </div>

            {/* Status messages */}
            {status === 'loading' && (
                <div className="flex flex-row items-center gap-2 text-sm text-muted-foreground">
                    <Loader className="h-4 w-4 animate-spin" />
                    <span>{t('base:common.processing', 'Converting...')}</span>
                </div>
            )}

            {status === 'success' && (
                <div className="flex flex-row items-center gap-2 text-sm text-green-600">
                    <CheckCircle className="h-4 w-4" />
                    <span>
                        {t('base:common.saved', 'Saved to')}: <code className="text-xs bg-muted px-1 py-0.5 rounded">{savedPath}</code>
                    </span>
                </div>
            )}

            {status === 'error' && (
                <div className="flex flex-row items-center gap-2 text-sm text-red-500">
                    <AlertCircle className="h-4 w-4" />
                    <span>{error}</span>
                </div>
            )}
        </div>
    );
};

export default CardMarkdownToWord;
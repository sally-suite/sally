import React, { useState, useRef, useCallback } from 'react';
import { Button } from 'chat-list/components/ui/button';
import { CheckCircle, AlertCircle, User, Users, EyeOff, Bold, Italic, Underline, Copy, Check, Loader2, SendHorizontal, FileOutput } from 'lucide-react';
import { copyByClipboard } from 'chat-list/utils';
import { useTranslation } from 'react-i18next';
import emailApi from '@api/email';

export interface IEmailRecipient {
    displayName?: string;
    emailAddress: string;
}

interface CardEmailPreviewProps {
    subject: string;
    body: string;
    isHtml?: boolean;
    to: IEmailRecipient[];
    cc?: IEmailRecipient[];
    bcc?: IEmailRecipient[];
    onCancel?: () => void;
    mode?: 'send' | 'write';
}

const formatRecipients = (recipients: IEmailRecipient[]): string => {
    return recipients
        .map(r => r.displayName ? `${r.displayName} <${r.emailAddress}>` : r.emailAddress)
        .join(', ');
};

const CardEmailPreview: React.FC<CardEmailPreviewProps> = ({
    subject,
    body,
    isHtml = false,
    to,
    cc = [],
    bcc = [],
    onCancel,
    mode = 'send',
}) => {
    const { t } = useTranslation(['base']);
    const [status, setStatus] = useState<'idle' | 'loading' | 'success' | 'error'>('idle');
    const [error, setError] = useState('');
    const [copied, setCopied] = useState(false);
    const editorRef = useRef<HTMLDivElement>(null);

    const getEditorContent = useCallback((): string => {
        console.log(editorRef.current?.innerHTML);
        return editorRef.current?.innerHTML || '';
    }, []);

    const mapRecipients = (recipients: IEmailRecipient[]): { displayName: string; emailAddress: string }[] => {
        return recipients.map(r => ({
            displayName: r.displayName || '',
            emailAddress: r.emailAddress,
        }));
    };

    const handleSend = async () => {
        try {
            setStatus('loading');
            setError('');
            if (!emailApi.sendEmail) {
                throw new Error(t('email.card.platform_not_available', 'sendEmail is not available on this platform'));
            }
            await emailApi.sendEmail({
                subject,
                body: getEditorContent(),
                bodyType: 'html',
                to: mapRecipients(to),
                cc: mapRecipients(cc),
                bcc: mapRecipients(bcc),
            });
            setStatus('success');
        } catch (e: any) {
            console.error('Send email failed:', e);
            setStatus('error');
            setError(e.message || t('email.card.send_failed', 'Failed to send email'));
        }
    };

    const handleWrite = async () => {
        try {
            setStatus('loading');
            setError('');

            await emailApi.setSubject(subject);
            await emailApi.setBody(getEditorContent(), 'html');

            if (to && to.length > 0) {
                await emailApi.setToRecipients(mapRecipients(to));
            }
            if (cc && cc.length > 0) {
                await emailApi.setCCRecipients(mapRecipients(cc));
            }
            if (bcc && bcc.length > 0) {
                await emailApi.setBCCRecipients(mapRecipients(bcc));
            }

            setStatus('success');
        } catch (e: any) {
            console.error('Write email failed:', e);
            setStatus('error');
            setError(e.message || t('email.card.write_failed', 'Failed to write email to Outlook'));
        }
    };

    const execCommand = (command: string, value?: string) => {
        document.execCommand(command, false, value);
        editorRef.current?.focus();
    };

    const handleCopy = async () => {
        const html = getEditorContent();
        const text = editorRef.current?.innerText || '';
        await copyByClipboard(text, html);
        setCopied(true);
        setTimeout(() => setCopied(false), 2000);
    };

    const hasCc = cc && cc.length > 0;
    const hasBcc = bcc && bcc.length > 0;

    const isSendMode = mode === 'send';
    const isWriteMode = mode === 'write';

    return (
        <div className="w-full flex flex-col mx-auto space-y-3 overflow-auto border rounded-lg bg-card p-4">
            {/* Subject */}
            <div className="space-y-1">
                <label className="text-xs font-medium text-muted-foreground">{t('email.card.subject', 'Subject')}</label>
                <p className="text-sm font-semibold">{subject}</p>
            </div>

            {/* To */}
            <div className="space-y-1">
                <div className="flex flex-row items-center gap-1">
                    <User className="h-3.5 w-3.5 text-muted-foreground" />
                    <label className="text-xs font-medium text-muted-foreground">{t('email.card.to', 'To')}</label>
                </div>
                <p className="text-sm text-muted-foreground">{formatRecipients(to)}</p>
            </div>

            {/* CC */}
            {hasCc && (
                <div className="space-y-1">
                    <div className="flex flex-row items-center gap-1">
                        <Users className="h-3.5 w-3.5 text-muted-foreground" />
                        <label className="text-xs font-medium text-muted-foreground">{t('email.card.cc', 'CC')}</label>
                    </div>
                    <p className="text-sm text-muted-foreground">{formatRecipients(cc)}</p>
                </div>
            )}

            {/* BCC */}
            {hasBcc && (
                <div className="space-y-1">
                    <div className="flex flex-row items-center gap-1">
                        <EyeOff className="h-3.5 w-3.5 text-muted-foreground" />
                        <label className="text-xs font-medium text-muted-foreground">{t('email.card.bcc', 'BCC')}</label>
                    </div>
                    <p className="text-sm text-muted-foreground">{formatRecipients(bcc)}</p>
                </div>
            )}

            {/* Rich text editor */}
            <div className="space-y-0">
                <label className="text-xs font-medium text-muted-foreground">{t('email.card.body', 'Body')}</label>
                {/* Toolbar */}
                <div className="flex flex-row items-center gap-0.5 border rounded-t-md bg-muted/30 px-1 py-0.5">
                    <button
                        type="button"
                        onClick={() => execCommand('bold')}
                        className="p-1 rounded hover:bg-muted transition-colors"
                        title={t('email.card.bold', 'Bold')}
                    >
                        <Bold className="h-3.5 w-3.5" />
                    </button>
                    <button
                        type="button"
                        onClick={() => execCommand('italic')}
                        className="p-1 rounded hover:bg-muted transition-colors"
                        title={t('email.card.italic', 'Italic')}
                    >
                        <Italic className="h-3.5 w-3.5" />
                    </button>
                    <button
                        type="button"
                        onClick={() => execCommand('underline')}
                        className="p-1 rounded hover:bg-muted transition-colors"
                        title={t('email.card.underline', 'Underline')}
                    >
                        <Underline className="h-3.5 w-3.5" />
                    </button>
                </div>
                {/* Editable area */}
                <div
                    ref={editorRef}
                    className="markdown border border-t-0 rounded-b-md p-3 min-h-[120px] max-h-80 overflow-auto text-sm "
                    contentEditable
                    suppressContentEditableWarning
                    dangerouslySetInnerHTML={
                        isHtml ? { __html: body } : undefined
                    }
                >
                    {!isHtml ? body : undefined}
                </div>
            </div>

            {/* Actions */}
            <div className="flex flex-row items-center gap-2 pt-1">
                {isSendMode && (
                    <Button
                        variant="default"
                        size="sm"
                        onClick={handleSend}
                        disabled={status === 'loading'}
                    >
                        {status === 'loading' ? (
                            <Loader2 className="h-4 w-4 animate-spin mr-1" />
                        ) : (
                            <SendHorizontal className="h-4 w-4 mr-1" />
                        )}
                        {t('common.send', 'Send Email')}
                    </Button>
                )}
                {isWriteMode && (
                    <Button
                        variant="default"
                        size="sm"
                        onClick={handleWrite}
                        disabled={status === 'loading'}
                    >
                        {status === 'loading' ? (
                            <Loader2 className="h-4 w-4 animate-spin mr-1" />
                        ) : (
                            <FileOutput className="h-4 w-4 mr-1" />
                        )}
                        {t('common.insert', 'Insert')}
                    </Button>
                )}
                <Button
                    variant="outline"
                    size="sm"
                    onClick={handleCopy}
                    disabled={status === 'loading'}
                >
                    {copied ? (
                        <Check className="h-4 w-4 mr-1" />
                    ) : (
                        <Copy className="h-4 w-4 mr-1" />
                    )}
                    {t('common.copy', 'Copy')}
                </Button>
                {onCancel && status === 'idle' && (
                    <Button variant="secondary" size="sm" onClick={onCancel}>
                        {t('common.cancel', 'Cancel')}
                    </Button>
                )}
            </div>

            {/* Status messages */}
            {status === 'success' && (
                <div className="flex flex-row items-center gap-2 text-sm text-green-600">
                    <CheckCircle className="h-4 w-4" />
                    <span>
                        {isSendMode
                            ? t('email.card.send_success', 'Email sent successfully!')
                            : t('email.card.write_success', 'Email written to Outlook successfully!')
                        }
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

export default CardEmailPreview;
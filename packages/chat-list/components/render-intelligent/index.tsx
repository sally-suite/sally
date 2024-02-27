import React, { useContext, useEffect, useState } from 'react'
import { Textarea } from 'chat-list/components/ui/textarea';
import Button from 'chat-list/components/button';
import Markdown from 'chat-list/components/markdown';
import { getValuesByRange } from 'chat-list/service/sheet'
import Loading from '../loading';
import { useTranslation } from 'react-i18next'
import tool from 'chat-list/tools/sheet/intelligent/apply-prompt-by-row'
import { ChatContext } from 'chat-list/store/chatContext';
import { IChatMessage } from 'chat-list/types/message';

export default function IntelligentRender() {
    const context = useContext(ChatContext);
    const { t } = useTranslation(['intelligent']);
    const [inputValue, setInputValue] = useState('');
    const [result, setResult] = useState('');
    const [template, setTemplate] = useState('');
    const [loading, setLoading] = useState(true);
    const handleInputChange = (e: React.ChangeEvent<HTMLTextAreaElement>) => {
        setInputValue(e.target.value);
    };

    const ask = async () => {
        // const titles = ['chunk', 'vector'];
        const result = await tool.func({
            requirements: inputValue,
            context: context
        } as any) as unknown as IChatMessage

        setResult(result.content);

    }

    const init = async () => {
        // const titles = ['chunk', 'vector'];
        setLoading(true);
        const firtRow = await getValuesByRange('1:1');
        const titles = firtRow[0];
        // use titles to build a template
        const content = titles.filter(p => p).map((title) => {
            return `[${title}]\n{${title}}`
        }).join('\n\n');

        const temp = `#User Requirement\n{requirement}\n\n# Context Information\n${content}`

        setTemplate(temp)
        setLoading(false);
    }
    useEffect(() => {
        init();
    }, [])
    return (
        <div className="flex flex-col p-2">
            {
                loading && (
                    <Loading className='h-20' text='Building prompt template information ' />
                )
            }
            {
                !loading && (
                    <>
                        <p className='pb-2'>{t('template_desc', "This is a prompt template constructed from the table's column information, and we'll generate results by row.")}</p>
                        {/* <Textarea rows={10} value={template} onChange={(e) => setTemplate(e.target.value)} /> */}
                        {/* <Markdown className='mt-2 p-2' copyContentBtn={false}>
                            {template}
                        </Markdown> */}
                        <p className=' bg-slate-700 text-white whitespace-pre-wrap p-2 '>
                            {template}
                        </p>
                        <Button
                            className='mt-2 mx-2'
                            onClick={init}
                        >
                            {t('refresh', 'Refresh')}
                        </Button>
                    </>

                )
            }

            <Textarea
                rows={3}
                value={inputValue}
                onChange={handleInputChange}
                className="border p-2 mt-2"
                placeholder={t('enter_requirement', "Enter your requirement.")}
            />
            <div className='flex flex-row items-center'>
                <Button
                    className='mt-2 mx-2'
                    onClick={ask}
                >
                    {t('sent', 'Sent')}
                </Button>
            </div>
            <Markdown className='mt-2 p-2'>
                {result}
            </Markdown>
        </div>
    );
}

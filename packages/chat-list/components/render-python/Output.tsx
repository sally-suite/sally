import { renderFilesToMarkdown } from 'chat-list/tools/sheet/python/util'
import React, { useEffect, useState } from 'react'
import Markdown from '../markdown';
import Loading from '../loading';
import { ChevronDown, ChevronUp } from 'lucide-react';
import { useTranslation } from 'react-i18next';

interface IOutputProps {
    folder: string;
}

export default function Output(props: IOutputProps) {
    const { folder } = props;
    const [marks, setMarks] = useState<{ name: string, content: string }[]>([]);
    const [fileStatus, setFileStatus] = useState<{ [x: string]: boolean }>({})
    const [loading, setLoading] = useState(true)
    const { t } = useTranslation('coder');
    const init = async () => {
        try {
            setLoading(true)
            const marks = await renderFilesToMarkdown(folder);
            setMarks(marks);
            setLoading(false)
        } finally {
            setLoading(false)
        }
    }
    const onExpand = (name: string) => {
        setFileStatus({
            ...fileStatus,
            [name]: !fileStatus[name]
        });
    }

    useEffect(() => {
        init();
    }, [])
    if (loading) {
        return (
            <Loading />
        )
    }
    if (marks.length == 0) {
        return (
            <div className=' text-sm py-4 text-gray-500 text-center'>
                {t("folder_is_empty")}
            </div>
        )
    }
    return (
        <div className=' text-sm'>
            {
                marks.map(({ name, content }, i) => {
                    return (
                        <div key={i} className='border-b'>
                            <div className='flex flex-row items-center justify-between p-2 cursor-pointer hover:bg-gray-100' onClick={onExpand.bind(null, name)} >
                                {name}
                                {
                                    !fileStatus[name] ? <ChevronUp className=' text-gray-500' height={20} width={20} /> : <ChevronDown className=' text-gray-500' height={20} width={20} />
                                }
                            </div>
                            {
                                !fileStatus[name] && (
                                    <div className='p-2'>
                                        <Markdown copyContentBtn={false} >
                                            {content}
                                        </Markdown>
                                    </div>
                                )
                            }
                        </div>
                    )
                })
            }
        </div>
    )
}

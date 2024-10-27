import React, { useMemo } from 'react'
import { useTranslation } from 'react-i18next';

export default function PaperTools() {
    const { t } = useTranslation(['base', 'tool']);
    const tooList = useMemo(() => {
        return [
            {
                code: 'translate',
                icon: 'translate',
            },
            {
                code: 'summarize',
                icon: '',
            },
            {
                code: 'optimize',
                icon: '',
            },
            {
                code: 'contine_write',
                icon: '',
            },
            {
                code: 'make_longer',
                icon: '',
            },
            {
                code: 'make_shorter',
                icon: '',
            },
            {
                code: 'make_titles',
                icon: '',
            },
            {
                code: 'search_images',
                icon: '',
            },
            // {
            //     code: 'add_emoji',
            //     icon: '',
            // },
            {
                code: 'visualize_as_table',
                icon: '',
            },
            {
                code: 'remove_line_breaks',
                icon: 'Remove line breaks',
            },
            {
                code: 'generate_references',
                icon: '',
            }
        ]
    }, []);
    const callTool = (tool: any) => {
        console.log(tool)
    }
    return (
        <div>
            <div>
                Tools
            </div>
            <div className='grid grid-cols-2 sm:grid-cols-4 gap-1 mt-2 '>
                {
                    tooList.map((tool, i) => {
                        return (
                            <div
                                className='flex items-center justify-center py-1 px-1 text-center cursor-pointer rounded-xl border border-slate-200 bg-white select-none hover:bg-slate-100 hover:border-slate-100 transform transition-transform duration-200 hover:scale-102 active:scale-[98%] overflow-hidden'
                                key={i}
                                onClick={callTool.bind(null, tool)}
                            >
                                {t(`doc.${tool.code}`)}
                            </div>
                        )
                    })
                }
            </div>
        </div>
    )
}

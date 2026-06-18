import React, { useEffect, useCallback } from 'react';
import { X, Folder } from 'lucide-react';
import useChatState from 'chat-list/hook/useChatState';


export default function index() {
    // const { t } = useTranslation();
    const { setDataContext, dataContext, messages, fileList, setFileList, currentProject } = useChatState();
    // const [text, setText] = useState('');


    const handleClick = useCallback(() => {
        const electronAPI = (window as any).electronAPI;
        if (dataContext && electronAPI?.openPath) {
            electronAPI.openPath(dataContext);
        }
    }, [dataContext]);

    useEffect(() => {
        if (messages.length == 0 && currentProject && currentProject.storage === 'local' && currentProject.path) {
            setDataContext(currentProject.path);
        } else {
            setDataContext('');
        }
    }, [messages]);

    useEffect(() => {
        if (currentProject && currentProject.storage === 'local' && currentProject.path) {
            setDataContext(currentProject.path);
        } else {
            setDataContext('');
        }
    }, [currentProject]);

    if (!dataContext) {
        return null;
    }

    return (
        <div className='flex flex-row items-center h-6 mb-1 px-1 w-auto text-sm bg-white border-b justify-start sm:w-auto  rounded-t-sm '>
            <Folder height={14} width={14} className='text-gray-500 flex-shrink-0' />
            <div
                className='flex-1 ml-1 text-gray-500 whitespace-nowrap overflow-hidden text-ellipsis cursor-pointer hover:underline'
                onClick={handleClick}
                title='Open in file manager'
            >
                {dataContext}
            </div>
        </div>
    );
}

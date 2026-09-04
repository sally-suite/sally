import React, { useEffect, useState } from 'react';
import { Card, } from 'chat-list/components/ui/card';
import { Button } from 'chat-list/components/button';
import { Edit, Plus, Trash2, Eye } from 'lucide-react';
import IconButton from 'chat-list/components/icon-button';
import usePrompts from 'chat-list/hook/usePrompts';
import PromptFormModal from './PromptFormModal';
import Loading from '../loading';
import Modal from 'chat-list/components/modal';
import { useTranslation } from 'react-i18next';
import useChatState from 'chat-list/hook/useChatState';

// 列表中提示词文本的截断长度
const PROMPT_PREVIEW_LENGTH = 80;

function truncatePrompt(text: string) {
    if (!text) return '';
    if (text.length <= PROMPT_PREVIEW_LENGTH) return text;
    return text.slice(0, PROMPT_PREVIEW_LENGTH) + '...';
}

const PromptManagement = () => {
    const { docType } = useChatState();
    const { prompts, loadPrompts, removePropmt, loading } = usePrompts(docType);
    const [isDialogOpen, setIsDialogOpen] = useState(false);
    const [editingPrompt, setEditingPrompt] = useState<any>(null);
    const [viewingPrompt, setViewingPrompt] = useState<any>(null);
    const { t } = useTranslation(['base']);

    const openAdd = () => {
        setEditingPrompt(null);
        setIsDialogOpen(true);
    }

    const handleEdit = (item: any) => {
        setEditingPrompt(item);
        setIsDialogOpen(true);
    }

    const handleDelete = async (item: any) => {
        await removePropmt(item.id)
        await loadPrompts();
    };

    const handleSuccess = async () => {
        await loadPrompts();
    };

    const init = async () => {
        await loadPrompts();
    }

    useEffect(() => {
        init();
    }, [])

    if (loading) {
        return (
            <div className='w-full flex flex-col items-center justify-center'>
                <Loading />
            </div>
        )
    }

    return (
        <div className="w-full flex-1 flex flex-col  mx-auto p-2 space-y-2 overflow-hidden">
            <div className='w-full flex flex-row items-center justify-start'>
                <Button icon={Plus} variant='secondary' size='sm' onClick={openAdd} className="w-auto sm:w-auto">
                    {t('common.add_prompt')}
                </Button>
            </div>
            {
                prompts.length === 0 && (
                    <div className='w-full flex flex-col items-center justify-center'>
                        <p className='text-gray-500 text-sm'>
                            {t('common.no_prompt')}
                        </p>
                    </div>
                )
            }
            <div className='w-full p-0 flex-1 overflow-auto space-y-2'>
                {prompts.map((prompt, index) => (
                    <Card key={index} className="p-2">
                        <div className="flex justify-between items-start relative">
                            <div className="space-y-2 flex-1 pr-14">
                                <h3 className="font-medium">{prompt.name}</h3>
                                <p className="text-sm text-gray-500 whitespace-pre-wrap break-words">
                                    {truncatePrompt(prompt.prompt)}
                                </p>
                            </div>
                            {
                                prompt.isOfficial && (
                                    <div className='flex flex-row items-center space-x-1 absolute top-1 right-1'>
                                        {/* <Button
                                            icon={Eye}
                                            variant='secondary'
                                            size='sm'
                                            onClick={() => setViewingPrompt(prompt)}
                                        >
                                            {t('common.view', '查看')}
                                        </Button> */}
                                        <IconButton
                                            icon={Eye}
                                            onClick={() => setViewingPrompt(prompt)}
                                            className=" h-6 w-6"
                                        >
                                        </IconButton>
                                    </div>
                                )
                            }
                            {
                                !prompt.isOfficial && (
                                    <div className='flex flex-row items-center space-x-1 absolute top-1 right-1'>
                                        <IconButton
                                            icon={Edit}
                                            onClick={() => handleEdit(prompt)}
                                            className=" h-6 w-6"
                                        >
                                        </IconButton>
                                        <IconButton
                                            icon={Trash2}
                                            onClick={() => handleDelete(prompt)}
                                            className="text-red-500 hover:text-red-700 h-6 w-6"
                                        >
                                        </IconButton>
                                    </div>
                                )
                            }
                        </div>
                    </Card>
                ))}
            </div>
            <PromptFormModal
                open={isDialogOpen}
                initialData={editingPrompt}
                onClose={() => setIsDialogOpen(false)}
                onSuccess={handleSuccess}
            />
            <Modal
                open={!!viewingPrompt}
                title={t('common.prompt_detail', '提示词内容')}
                onClose={() => setViewingPrompt(null)}
                showConfirm={false}
            >
                <div className="max-h-[50vh] overflow-auto">
                    <p className="text-sm whitespace-pre-wrap break-words leading-relaxed">
                        {viewingPrompt?.prompt}
                    </p>
                </div>
            </Modal>
        </div>
    );
};

export default PromptManagement;
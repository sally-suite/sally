import React, { useState, useEffect } from 'react';
import { Input } from 'chat-list/components/ui/input';
import { Textarea } from 'chat-list/components/ui/textarea';
import Modal from 'chat-list/components/modal';
import { useTranslation } from 'react-i18next';
import usePrompts from 'chat-list/hook/usePrompts';
import useChatState from 'chat-list/hook/useChatState';

interface PromptFormData {
    id: string;
    name: string;
    prompt: string;
}

interface PromptFormModalProps {
    open: boolean;
    initialData?: PromptFormData;
    onClose: () => void;
    onSuccess: () => void;
}

const PromptFormModal: React.FC<PromptFormModalProps> = ({
    open,
    initialData,
    onClose,
    onSuccess,
}) => {
    const { t } = useTranslation(['base']);
    const { docType } = useChatState();
    const { addPrompts } = usePrompts(docType);

    const [formData, setFormData] = useState<PromptFormData>({
        id: '',
        name: '',
        prompt: ''
    });

    // 当 initialData 或 open 状态改变时更新表单数据
    useEffect(() => {
        if (open) {
            if (initialData) {
                setFormData(initialData);
            } else {
                setFormData({ id: '', name: '', prompt: '' });
            }
        }
    }, [open, initialData]);

    const handleNameChange = (e: React.ChangeEvent<HTMLInputElement>) => {
        setFormData({ ...formData, name: e.target.value });
    };

    const handlePromptChange = (e: React.ChangeEvent<HTMLTextAreaElement>) => {
        setFormData({ ...formData, prompt: e.target.value });
    };

    const handleConfirm = async () => {
        if (formData.name && formData.prompt) {
            await addPrompts(formData.name, formData.prompt, formData.id);
            setFormData({ id: '', name: '', prompt: '' });
            onSuccess();
            onClose();
        }
    };

    const handleClose = () => {
        setFormData({ id: '', name: '', prompt: '' });
        onClose();
    };

    return (
        <Modal
            title={formData.id ? t('common.edit') : t('common.add_prompt')}
            open={open}
            onClose={handleClose}
            confirmText={formData.id ? t('common.update') : t('common.save')}
            showClose={true}
            closeText={t('common.close')}
            onConfirm={handleConfirm}
        >
            <div className="space-y-2">
                <Input
                    placeholder={t('common.short_name')}
                    value={formData.name}
                    onChange={handleNameChange}
                    className="w-full"
                />
                <Textarea
                    placeholder={t('common.prompt_placeholder')}
                    value={formData.prompt}
                    onChange={handlePromptChange}
                    className="w-full min-h-[100px]"
                />
            </div>
        </Modal>
    );
};

export default PromptFormModal;

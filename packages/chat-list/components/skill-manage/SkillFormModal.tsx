import React, { useEffect, useState } from 'react';
import { Input } from 'chat-list/components/ui/input';
import { Textarea } from 'chat-list/components/ui/textarea';
import Modal from 'chat-list/components/modal';
import { useTranslation } from 'react-i18next';
import { saveSkill, UserSkill } from 'chat-list/service/user-skill';
import { notifySkillsChanged } from 'chat-list/store/sidebar-subpage';

interface SkillFormModalProps {
    open: boolean;
    initialData?: UserSkill;
    onClose: () => void;
    onSuccess: () => void;
}

const emptyForm: UserSkill = {
    name: '',
    description: '',
    instruction: '',
    createdAt: ''
};

const SkillFormModal: React.FC<SkillFormModalProps> = ({
    open,
    initialData,
    onClose,
    onSuccess,
}) => {
    const { t } = useTranslation(['base']);
    const [formData, setFormData] = useState<UserSkill>(emptyForm);

    useEffect(() => {
        if (!open) return;
        if (initialData) {
            setFormData(initialData);
            return;
        }
        setFormData(emptyForm);
    }, [open, initialData]);

    const handleConfirm = async () => {
        if (!formData.name || !formData.instruction) return;
        await saveSkill({
            ...formData,
            createdAt: formData.createdAt || new Date().toISOString()
        });
        notifySkillsChanged();
        onSuccess();
        onClose();
    };

    const handleClose = () => {
        setFormData(emptyForm);
        onClose();
    };

    return (
        <Modal
            title={formData.createdAt ? `${t('common.edit')} Skill` : `${t('common.add')} Skill`}
            open={open}
            onClose={handleClose}
            confirmText={formData.createdAt ? t('common.update') : t('common.save')}
            showClose={true}
            closeText={t('common.close')}
            onConfirm={handleConfirm}
        >
            <div className="space-y-2">
                <Input
                    placeholder="Skill name"
                    value={formData.name}
                    onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                    className="w-full"
                    disabled={!!formData.createdAt}
                />
                <Input
                    placeholder="Short description"
                    value={formData.description}
                    onChange={(e) => setFormData({ ...formData, description: e.target.value })}
                    className="w-full"
                />
                <Textarea
                    placeholder="Skill instruction"
                    value={formData.instruction}
                    onChange={(e) => setFormData({ ...formData, instruction: e.target.value })}
                    className="w-full min-h-[140px]"
                />
            </div>
        </Modal>
    );
};

export default SkillFormModal;

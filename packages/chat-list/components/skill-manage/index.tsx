import React, { useEffect, useState } from 'react';
import { Card } from 'chat-list/components/ui/card';
import { Button } from 'chat-list/components/button';
import { Edit, Plus, Rocket, Trash2 } from 'lucide-react';
import IconButton from 'chat-list/components/icon-button';
import Loading from 'chat-list/components/loading';
import SkillFormModal from './SkillFormModal';
import { getSkills, removeSkill, UserSkill } from 'chat-list/service/user-skill';
import api from '@api/index';
import { chatActions } from 'chat-list/store/chat-adapter';
import { notifySkillsChanged } from 'chat-list/store/sidebar-subpage';

const SkillManagement = () => {
    const [skills, setSkills] = useState<UserSkill[]>([]);
    const docType = chatActions.docType;
    const [loading, setLoading] = useState(false);
    const [isDialogOpen, setIsDialogOpen] = useState(false);
    const [editingSkill, setEditingSkill] = useState<UserSkill | null>(null);

    const loadData = async () => {
        setLoading(true);
        const result = await getSkills(docType);
        setSkills((result || []).sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || '')));
        setLoading(false);
    };

    const openAdd = () => {
        setEditingSkill(null);
        setIsDialogOpen(true);
    };

    const handleEdit = (item: UserSkill) => {
        setEditingSkill(item);
        setIsDialogOpen(true);
    };

    const handleDelete = async (item: UserSkill) => {
        await removeSkill(item.name);
        await loadData();
        notifySkillsChanged();
    };

    const handlePublish = async (item: UserSkill) => {
        if (!item.id) return;
        try {
            await api.publishSkill({ id: item.id });
            await loadData();
        } catch (e: any) {
            console.error(e);
        }
    };

    useEffect(() => {
        loadData();
    }, []);

    if (loading) {
        return (
            <div className='w-full flex flex-col items-center justify-center'>
                <Loading />
            </div>
        );
    }

    return (
        <div className="w-full flex-1 flex flex-col mx-auto p-2 space-y-2 overflow-hidden">
            <div className='w-full flex flex-row items-center justify-start'>
                <Button icon={Plus} variant='secondary' size='sm' onClick={openAdd} className="w-auto sm:w-auto">
                    Add Skill
                </Button>
            </div>
            {skills.length === 0 && (
                <div className='w-full flex flex-col items-center justify-center'>
                    <p className='text-gray-500 text-sm'>No skills found</p>
                </div>
            )}
            <div className='w-full p-0 flex-1 overflow-auto space-y-2'>
                {skills.map((skill) => (
                    <Card key={skill.name} className="p-2">
                        <div className="flex justify-between items-start relative">
                            <div className="space-y-2 flex-1 pr-12">
                                <h3 className="font-medium">{skill.name}</h3>
                                {skill.description && <p className="text-sm text-gray-500">{skill.description}</p>}
                                <p className="text-sm text-gray-500 whitespace-pre-wrap break-words max-h-20 overflow-hidden">{skill.instruction}</p>
                            </div>
                            <div className='flex flex-row items-center space-x-1 absolute top-1 right-1'>
                                {/* {item.listingStatus !== 'approved' && item.listingStatus !== 'pending' && (
                                    <IconButton
                                        icon={Rocket}
                                        onClick={() => handlePublish(item)}
                                        className="h-6 w-6"
                                        title="Submit to Skill Hub"
                                    />
                                )} */}
                                <IconButton
                                    icon={Edit}
                                    onClick={() => handleEdit(skill)}
                                    className="h-6 w-6"
                                />
                                <IconButton
                                    icon={Trash2}
                                    onClick={() => handleDelete(skill)}
                                    className="text-red-500 hover:text-red-700 h-6 w-6"
                                />
                            </div>
                        </div>
                    </Card>
                ))}
            </div>
            <SkillFormModal
                open={isDialogOpen}
                initialData={editingSkill}
                onClose={() => setIsDialogOpen(false)}
                onSuccess={loadData}
            />
        </div>
    );
};

export default SkillManagement;

import React, { useEffect, useState } from 'react';
import { Wand2, Loader2 } from 'lucide-react';
import {
    Popover,
    PopoverContent,
    PopoverTrigger,
} from 'chat-list/components/ui/popover';
import Tooltip from 'chat-list/components/tooltip';
import { snakeToWords } from 'chat-list/utils';
import { cn } from 'chat-list/lib/utils';
import { useTranslation } from 'react-i18next';
import { chatActions } from 'chat-list/store/chat-adapter';
import { skillList } from 'chat-list/skills';

interface SkillActionProps {
    className?: string;
}

export default function SkillAction(props: SkillActionProps) {
    const { className } = props;
    const { t } = useTranslation(['base', 'skill']);
    const docType = chatActions.docType;
    const setText = chatActions.setText;
    const [open, setOpen] = useState(false);
    const [skills, setSkills] = useState<{ name: string; displayName?: string; description: string; instruction: string }[]>([]);
    const [loading, setLoading] = useState(false);

    const loadSkills = async () => {
        if (!docType) return;
        setLoading(true);
        try {
            const list = await skillList(docType);
            setSkills(list);
        } catch (e) {
            console.error('Failed to load skills', e);
        } finally {
            setLoading(false);
        }
    };

    useEffect(() => {
        if (open) {
            loadSkills();
        }
    }, [open]);

    const onSelect = (item: { name: string; displayName?: string }) => {
        setText(`/${item.name} `);
        setOpen(false);
    };

    return (
        <Popover open={open} onOpenChange={setOpen}>
            <PopoverTrigger asChild>
                <div className={cn(className)}>
                    <Tooltip tip={t('common.skill_tip', 'Click to quickly use skills in chat.')}>
                        <div className='w-auto border-none px-1 py-3 cursor-pointer hover:text-primary transition-colors'>
                            <Wand2 height={18} width={18} />
                        </div>
                    </Tooltip>
                </div>
            </PopoverTrigger>
            <PopoverContent
                className="w-64 p-0"
                align="start"
                side="top"
            >
                <div className="flex flex-col">
                    <h3 className='px-3 py-2 text-sm font-semibold border-b border-slate-100'>
                        {t('common.skill', 'Skills')}
                    </h3>
                    {loading ? (
                        <div className="flex justify-center items-center py-4">
                            <Loader2 className="animate-spin h-5 w-5 text-primary" />
                        </div>
                    ) : skills.length === 0 ? (
                        <div className="text-sm text-gray-400 py-2 text-center">
                            {'No skills available'}
                        </div>
                    ) : (
                        <div className='flex flex-col'>
                            {skills.map((item, i) => (
                                <div
                                    className='flex items-center justify-start py-2 px-3 cursor-pointer select-none hover:bg-primary/10 border-b border-slate-100 last:border-b-0'
                                    key={i}
                                    onClick={onSelect.bind(null, item)}
                                >
                                    <span className="text-sm">
                                        {item.displayName || t(`skill:${item.name}`, snakeToWords(item.name))}
                                    </span>
                                </div>
                            ))}
                        </div>
                    )}
                </div>
            </PopoverContent>
        </Popover>
    );
}

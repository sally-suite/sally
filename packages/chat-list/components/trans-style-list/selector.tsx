import React, { useEffect } from 'react';
import styles from './index.module.css';
import { TRANSLATE_STYLE } from "chat-list/data/translate/languages";
import cn from 'classnames';
import { useTranslation } from 'react-i18next';

export type ILangItem = {
    value: string;
    text: string;
};

interface LangSelectorProps {
    className?: string;
    value: string;
    languages?: ILangItem[];
    onChange: (value: string) => void;
}

const LangSelector: React.FC<LangSelectorProps> = ({ value, className = '', onChange }) => {
    const { t } = useTranslation('translate');

    return (
        <div className={styles.container}>
            <select className={cn(styles.select, className)} value={value} onChange={(e) => onChange(e.target.value)}>
                {TRANSLATE_STYLE.map((item) => (
                    <option key={item.value} value={item.value} className={styles.option}>
                        {t(`tone.${item.value}`, item.label)}
                    </option>
                ))}
            </select>
        </div>
    );
};

export default LangSelector;

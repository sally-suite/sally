import React from 'react';
import styles from './index.module.css';
import { LANGUAGE_MAP } from 'chat-list/data/translate/languages';

export type ILangItem = {
    value: string;
    text: string;
};

interface LangSelectorProps {
    value: string;
    languages?: ILangItem[];
    onChange: (value: string) => void;
}

const LangSelector: React.FC<LangSelectorProps> = ({ value, languages = LANGUAGE_MAP, onChange }) => {
    return (
        <div className={styles.container}>
            <select className={styles.select} value={value} onChange={(e) => onChange(e.target.value)}>
                {languages.map((lang) => (
                    <option key={lang.value} value={lang.value} className={styles.option}>
                        {lang.text}
                    </option>
                ))}
            </select>
        </div>
    );
};

export default LangSelector;

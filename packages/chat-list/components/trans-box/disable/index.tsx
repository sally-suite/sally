import React, { useEffect, useState } from 'react';
import styles from './index.module.css';
import plugins from '../plugins'
// import useChromeStore from 'chat-list/hook/useChromeStore';
import Toolbar from '../toolbar';
import Checkbox from '../checkbox';

export interface ISettingProps {
    value: {
        localDisable: boolean;
        globalDisable: boolean;
    }
    onClose: () => void;
    onChange: (value: {
        localDisable: boolean;
        globalDisable: boolean;
    }) => void;
}

export default function Setting(props: ISettingProps) {
    const { onClose, value = { localDisable: false, globalDisable: false }, onChange } = props;
    const onCheckChange = (name: string) => {
        const v: any = { ...value };
        v[name] = !v[name];
        onChange(v);
    }

    return (
        <div className={styles.setting}>
            <div className={styles.title}>
                Disable Setting
            </div>
            <div className={styles.options}>
                <div className={styles.optionItem} onClick={onCheckChange.bind(null, 'localDisable')}>
                    <Checkbox checked={value.localDisable} onChange={() => void 0} />
                    Disable on Current Page
                </div>
                <div className={styles.optionItem} onClick={onCheckChange.bind(null, 'globalDisable')}>
                    <Checkbox checked={value.globalDisable} onChange={() => void 0} />
                    Disable Globally
                </div>
            </div>
            <div style={{ display: 'flex', justifyContent: 'flex-end', marginTop: '20px' }}>
                <button className={styles.button} onClick={() => {
                    onClose?.();
                }}>
                    Close
                </button>
            </div>
        </div>
    )
}

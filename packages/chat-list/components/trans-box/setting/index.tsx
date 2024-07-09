import React, { useEffect, useState } from 'react';
import styles from './index.module.css';
import plugins from '../plugins'
// import useChromeStore from 'chat-list/hook/useChromeStore';
import Toolbar from '../toolbar';
import Checkbox from '../checkbox';

export interface ISettingProps {
    list: { id: string, name: string }[]
    onClose: () => void;
    onChange: (list: { id: string, name: string }[]) => void;
}

export default function Setting(props: ISettingProps) {
    const { onClose, list, onChange } = props;
    // const { value: list, setValue: setList } = useChromeStore<{ id: string, name: string }[]>('sally-plugins-setting', []);
    // const [list, setList] = useState(value);
    const [plgs, setPlgs] = useState([])
    const onCheckPlugins = (id: string) => {
        const checked = list.find(p => p.id === id) ? true : false;
        if (!checked) {
            onChange(list.concat({ id, name: plugins.find(item => item.id === id)?.name }));
        } else {
            onChange(list.filter(item => item.id !== id));

        }
    }

    useEffect(() => {
        const ps = list.map(item => {
            return plugins
                .find(item2 => item2.id === item.id)
        })
        setPlgs(ps);

    }, [list])

    return (
        <div className={styles.setting}>
            <div className={styles.title}>
                Toolbar Setting
            </div>
            <div className={styles.toolbar}>
                <Toolbar plugins={plgs} openSidePanel={null} />
            </div>
            <div className={styles.plugins}>
                {
                    plugins.map((item, index) => {
                        return (
                            <div key={index} className={styles.plgitem} onClick={onCheckPlugins.bind(null, item.id)}>
                                <Checkbox checked={list.find(p => p.id === item.id) ? true : false} onChange={() => void 0} />
                                {item.name}
                            </div>
                        )
                    })
                }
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

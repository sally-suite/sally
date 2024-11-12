import React, { useEffect, useState } from 'react';
import styles from './index.module.css';
import plugins from '../plugins'
// import useChromeStore from 'chat-list/hook/useChromeStore';
import Toolbar from '../toolbar';
import Checkbox from '../checkbox';
import { useTranslation } from 'react-i18next';
import LanguageSwitch from '../language-switch'
export interface ISettingProps {
    disableSetting: { localDisable: boolean, globalDisable: boolean },
    list: { id: string, name: string }[]
    onClose: () => void;
    onChange: (list: { id: string, name: string }[]) => void;
    onDisableSetting: (disableSetting: { localDisable: boolean, globalDisable: boolean }) => void;
}

export default function Setting(props: ISettingProps) {
    const { list, onChange, disableSetting = { localDisable: false, globalDisable: false }, onDisableSetting } = props;
    const { t } = useTranslation('side')
    const [plgs, setPlgs] = useState([])
    const onCheckPlugins = (id: string) => {
        const checked = list.find(p => p.id === id) ? true : false;
        if (!checked) {
            onChange(list.concat({ id, name: plugins.find(item => item.id === id)?.name }));
        } else {
            onChange(list.filter(item => item.id !== id));

        }
    }

    const onCheckChange = (name: string) => {
        const v: any = { ...disableSetting };
        v[name] = !v[name];
        onDisableSetting?.(v);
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
            {/* <div className=" text-base font-bold">
                {t('setting')}
            </div> */}
            <div className='mt-4'>
                <div className="text-base font-bold">
                    🛠️ {t('toolbar_setting')}
                </div>
                <div className={styles.toolbar}>
                    <Toolbar plugins={plgs} openSidePanel={null} />
                </div>
                <div className={styles.plugins}>
                    {
                        plugins.map((item, index) => {
                            const Icon = item.icon;
                            return (
                                <div key={index} className="flex flex-row items-center justify-center mx-1 cursor-pointer" onClick={onCheckPlugins.bind(null, item.id)}>
                                    <Checkbox checked={list.find(p => p.id === item.id) ? true : false} onChange={() => void 0} />
                                    <span onClickCapture={(e) => {
                                        e.stopPropagation();
                                        e.preventDefault();
                                        onCheckPlugins(item.id)
                                    }}>
                                        <Icon height={16} width={16} className=' flex-shrink-0' />
                                    </span>
                                    <span className='ml-1 text-sm whitespace-nowrap'>
                                        {t(item.id, item.name)}
                                    </span>
                                </div>
                            )
                        })
                    }
                </div>
            </div>
            <div className='mt-4'>
                <div className="text-base font-bold">
                    {t('language_setting')}
                </div>
                <div className={styles.toolbar}>
                    <LanguageSwitch />
                </div>
            </div>
            <div className='mt-4'>
                <div className="text-base font-bold">
                    🚫 {t('disable_setting')}
                </div>
                <div className="flex flex-col items-start text-sm mt-2 mb-4">
                    <div className="flex flex-row items-center justify-center cursor-pointer" onClick={onCheckChange.bind(null, 'localDisable')}>
                        <Checkbox checked={disableSetting.localDisable} onChange={() => void 0} />
                        {t('disable_on_current_page')}
                    </div>
                    <div className="flex flex-row items-center justify-center cursor-pointer" onClick={onCheckChange.bind(null, 'globalDisable')}>
                        <Checkbox checked={disableSetting.globalDisable} onChange={() => void 0} />
                        {t('disable_globally')}
                    </div>
                </div>
            </div>
        </div>
    )
}

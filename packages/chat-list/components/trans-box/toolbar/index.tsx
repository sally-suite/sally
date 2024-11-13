import React from 'react';
import styles from './index.module.css';
import { IPagePlugin, IPluginComponentProps } from '../plugins/types';
import cn from 'classnames';
import Icon from 'chat-list/components/icon';
import { LucideIcon, X } from 'lucide-react';
import Tooltip from 'chat-list/components/tooltip';
import { useTranslation } from 'react-i18next';
import DropdownMenu from '../dropdown-menu';

export type CloseType = 'close' | 'hide_until_next_visit' | 'disable_on_current_page' | 'disable_globally';

export interface IToolbarProps {
    selectedText?: string;
    plugins: IPagePlugin[],
    active?: string,
    onChangeActive?: (id: string, e: Event) => void,
    onClose?: (type?: CloseType) => void,
    openSidePanel?: () => void,
}

const DISABLE_OPTIONS = [
    {
        value: 'hide_until_next_visit',
    },
    {
        value: 'disable_on_current_page',
    },
    {
        value: 'disable_globally',
    }
]

export default function Toolbar(props: IToolbarProps) {

    const { selectedText, plugins, active, onChangeActive = () => void 0, onClose, openSidePanel } = props;
    const { t } = useTranslation(['side'])

    const onToolItemClick = (id: string, e: Event) => {
        e.stopPropagation();
        onChangeActive?.(id, e);
    }
    return (
        <div className={styles.bar}
            onMouseUp={(e) => {
                e.stopPropagation();
            }}
        >
            {
                plugins.map((plg) => {

                    if (plg.component) {
                        const Icon = plg.icon as LucideIcon;
                        return (
                            <Tooltip tip={t(plg.id)} key={plg.id}>
                                <div
                                    key={plg.id}
                                    className={cn(styles.barItem, {
                                        [styles.active]: active == plg.id,
                                    })}
                                    onClick={onToolItemClick.bind(null, plg.id)}
                                >
                                    <Icon
                                        height={16}
                                        width={16}
                                        className={cn(styles.textGray)}
                                    />
                                </div>
                            </Tooltip>
                        )
                    } else {
                        const Icon = plg.icon as React.FC<IPluginComponentProps>;
                        return (
                            <Tooltip tip={t(plg.id)} key={plg.id}>
                                <div
                                    key={plg.id}
                                    className={cn(styles.barItem, {
                                        [styles.active]: active == plg.id,
                                    })}
                                >
                                    <Icon
                                        selectedText={selectedText}
                                        className={cn(styles.textGray)} onClose={function (): void {
                                            throw new Error('Function not implemented.');
                                        }} />
                                </div>
                            </Tooltip>
                        )
                    }

                })
            }
            {/* <div className={styles.barItem} onClick={openSidePanel}>
                <Icon
                    name="logo"
                    style={{
                        display: 'flex',
                        height: 24,
                        width: 24,
                        flexShrink: 0,
                        alignItems: 'center',
                        justifyContent: 'center'
                    }}
                />
            </div> */}


            <DropdownMenu
                options={DISABLE_OPTIONS.map(({ value }) => {
                    return {
                        value,
                        text: t(value)
                    }
                })}
                onChange={(v: CloseType) => {
                    onClose?.(v)
                }} >
                <div className={styles.barItem} onClick={(e) => {
                    e.stopPropagation();
                    onClose?.('close')
                }} >
                    <X height={16}
                        width={16} className={styles.textGray} />
                </div>
            </DropdownMenu>
        </div>
    )
}

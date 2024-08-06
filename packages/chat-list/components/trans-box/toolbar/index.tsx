import React from 'react';
import styles from './index.module.css';
import { IPagePlugin, IPluginComponentProps } from '../plugins/types';
import cn from 'classnames';
import Icon from 'chat-list/components/icon';
import { LucideIcon, X } from 'lucide-react';

export interface IToolbarProps {
    selectedText?: string;
    plugins: IPagePlugin[],
    active?: string,
    onChangeActive?: (id: string, e: Event) => void,
    onClose?: () => void,
    openSidePanel?: () => void,
}

export default function Toolbar(props: IToolbarProps) {

    const { selectedText, plugins, active, onChangeActive = () => void 0, onClose, openSidePanel } = props;
    const onToolItemClick = (id: string, e: Event) => {
        console.log(id, e)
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
                        )
                    } else {
                        const Icon = plg.icon as React.FC<IPluginComponentProps>;
                        return (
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

            <div className={styles.barItem} onClick={onClose} >
                <X height={16}
                    width={16} className={styles.textGray} />
            </div>
        </div>
    )
}

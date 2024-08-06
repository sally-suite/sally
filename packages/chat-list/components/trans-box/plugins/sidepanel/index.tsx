/* eslint-disable @typescript-eslint/ban-ts-comment */
import Icon from 'chat-list/components/icon';
import { IPagePlugin } from '../types';
// import CopyButton from './copy'
import React from 'react';

function openSidePanel(selectedText: string) {
    //@ts-ignore
    chrome?.storage?.local?.set({ selectedText });
    //@ts-ignore
    chrome?.runtime?.sendMessage({ action: "openSidePanel" });
}

const SidePanel: IPagePlugin = {
    id: 'side_panel',
    name: 'Side Panel',
    icon: ({ selectedText }: any) => {
        return (
            <div onClick={openSidePanel.bind(null, selectedText)}>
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
            </div>

        )
    }
}

export default SidePanel;
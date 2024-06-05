import React, { useEffect, useRef, useState } from 'react';
import cn from 'classnames';
import { Languages, MessagesSquare, Settings } from 'lucide-react'
import Icon from 'chat-list/components/icon';
import useLocalStore from 'chat-list/hook/useLocalStore';
import TransInput from 'chat-list/components/trans-box';
import ChatBox from 'chat-list/components/chat-box';
import styles from './content.module.css';

const App = () => {
    const [open, setOpen] = useState(false);
    const [isDragging, setIsDragging] = useState(false);
    const [startX, setStartX] = useState(0);
    const [startWidth, setStartWidth] = useState(0);
    const [minWidth] = useState(300);
    const editorRef = useRef(null);
    const { value: transInputEnable, setValue: setTransInputEnable } = useLocalStore('trans-box-enable', true);
    const { value: pageChatEnable, setValue: setPageChatEnable } = useLocalStore('page-chat-enable', true);

    const handleMouseDown = (e) => {
        setIsDragging(true);
        setStartX(e.pageX);
        setStartWidth(editorRef.current.offsetWidth);
    };

    // const handleMouseMove = useCallback(throttle((e) => {
    //     console.log(e)
    //     if (!isDragging) return;

    //     const newHeight = startWidth + startX - e.pageX;

    //     if (newHeight > minWidth) {
    //         editorRef.current.style.width = newHeight + 'px';
    //     }
    // }, 50), [startX, isDragging])
    const handleMouseMove = (e) => {
        console.log(e)
        if (!isDragging) return;

        const newHeight = startWidth + startX - e.pageX;

        if (newHeight > minWidth) {
            editorRef.current.style.width = newHeight + 'px';
        }
    }

    const handleMouseUp = () => {
        setIsDragging(false);
    };

    // 当鼠标离开编辑器区域时，也停止拖动
    const handleMouseLeave = () => {
        setIsDragging(false);
    };
    const back = () => {
        window.location.href = '/';
    }
    const onClose = () => {
        setTransInputEnable(false);
    }
    function openSidePanel() {
        //eslint-disable-next-line @typescript-eslint/ban-ts-comment
        //@ts-ignore
        chrome?.runtime?.sendMessage({ action: "openSidePanel" });
    }
    useEffect(() => {
        const loading = document.getElementById('loading');
        if (loading) {
            loading.remove();
        }
    }, []);

    React.useEffect(() => {
        if (isDragging) {
            document.addEventListener('mousemove', handleMouseMove);
            document.addEventListener('mouseup', handleMouseUp);
            document.addEventListener('mouseleave', handleMouseLeave);
        } else {
            document.removeEventListener('mousemove', handleMouseMove);
            document.removeEventListener('mouseup', handleMouseUp);
            document.removeEventListener('mouseleave', handleMouseLeave);
        }
        return () => {
            document.removeEventListener('mousemove', handleMouseMove);
            document.removeEventListener('mouseup', handleMouseUp);
            document.removeEventListener('mouseleave', handleMouseLeave);
        };
    }, [isDragging]);

    return (
        <div>
            {
                transInputEnable && <TransInput onClose={onClose} />
            }
            {/* {
                pageChatEnable && <ChatBox />
            } */}
            <div className={cn(styles.container, { [styles.containerExpanded]: transInputEnable })}>

                <div
                    className={cn(styles.group, {
                        [styles.groupGreen]: transInputEnable,
                        [styles.groupGray]: !transInputEnable,
                    })}
                    onClick={() => setTransInputEnable(!transInputEnable)}
                >
                    <Languages
                        height={28}
                        width={18}
                        className={cn({
                            [styles.textGreen]: transInputEnable,
                            [styles.textGray]: !transInputEnable,
                        })}
                    />
                </div>
                <div className={styles.iconContainer} onClick={openSidePanel}>
                    <Icon
                        name="logo"
                        style={{
                            display: 'flex',
                            height: 24,
                            width: 24,
                            flexShrink: 0,
                            alignItems: 'center',
                            justifyContent: 'center',
                        }}
                    />
                </div>
            </div>

        </div>
    );
};

export default App;

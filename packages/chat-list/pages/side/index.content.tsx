import React, { useEffect, useRef, useState } from 'react';
import cn from 'classnames';
import { Languages } from 'lucide-react'
import Icon from 'chat-list/components/icon';
import useLocalStore from 'chat-list/hook/useLocalStore';
import TransInput from 'chat-list/components/trans-box';

import styles from './content.module.css';
import { getLocalStore } from 'chat-list/local/local';

const App = () => {
    const [open, setOpen] = useState(false);
    const [isDragging, setIsDragging] = useState(false);
    const [startY, setStartY] = useState(0);
    const [startWidth, setStartWidth] = useState(0);
    const [minWidth] = useState(300);
    const [initialTop, setInitialTop] = useState(0);

    const editorRef = useRef(null);
    const pathname = window.location.pathname;
    const { value: enable, setValue: setEnable } = useLocalStore(`sally-side_${pathname}`, false);

    const { value: transInputEnable, setValue: setTransInputEnable } = useLocalStore(`trans-box_${pathname}`, false);
    const { value: position, setValue: setPosition } = useLocalStore<{ top: number, right: number }>(`trans-pos`, { top: 500, right: 4 });

    const { value: pageChatEnable, setValue: setPageChatEnable } = useLocalStore('page-chat-enable', true);

    const handleMouseDown = (e) => {
        setIsDragging(true);
        setStartY(e.pageY);
        setInitialTop(editorRef.current.offsetTop);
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

        if (!isDragging) return;


        const deltaY = e.pageY - startY;

        editorRef.current.style.top = `${initialTop + deltaY}px`;
        editorRef.current.style.bottom = 'auto'
        // 加入边界检查，禁止拖拽到屏幕外
        if (editorRef.current.offsetLeft < 0) {
            editorRef.current.style.left = '0px';
        }
        if (editorRef.current.offsetTop < 0) {
            editorRef.current.style.top = '0px';
        }
        if (editorRef.current.offsetLeft + editorRef.current.offsetWidth > window.innerWidth) {
            editorRef.current.style.left = `${window.innerWidth - editorRef.current.offsetWidth}px`;
        }
        if (editorRef.current.offsetTop + editorRef.current.offsetHeight > window.innerHeight) {
            editorRef.current.style.top = `${window.innerHeight - editorRef.current.offsetHeight}px`;
        }

    }

    const handleMouseUp = () => {
        setIsDragging(false);
        setPosition({
            top: editorRef.current.offsetTop,
            right: 4
        });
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
    function onScreenshot(file: string) {
        //eslint-disable-next-line @typescript-eslint/ban-ts-comment
        //@ts-ignore
        chrome?.runtime?.sendMessage({ type: 'image', src: file });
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

    // 添加快捷键监听器
    useEffect(() => {
        const handleKeyDown = (e: any) => {
            if ((e.ctrlKey || e.metaKey) && e.key === 'i') {
                const enable = getLocalStore(`trans-box_${pathname}`)
                setTransInputEnable(!enable);
                e.preventDefault();
            }
        };

        document.addEventListener('keydown', handleKeyDown);
        return () => {
            document.removeEventListener('keydown', handleKeyDown);
        };
    }, []);

    return (
        <div>
            {
                transInputEnable && <TransInput onClose={onClose} />
            }
            <div ref={editorRef}
                onMouseDown={handleMouseDown}
                className={cn(styles.container,
                    { [styles.containerExpanded]: transInputEnable })

                }
                style={{
                    top: `${position.top}px`,
                    right: `${position.right}px`,
                }}
            >
                {/* <div
                    className={cn(styles.group, {
                        [styles.groupGreen]: pageChatEnable,
                        [styles.groupGray]: !pageChatEnable,
                    })}
                    onClick={() => setPageChatEnable(!pageChatEnable)}
                >
                    <MessagesSquare
                        height={28}
                        width={18}
                        className={cn({
                            [styles.textGreen]: pageChatEnable,
                            [styles.textGray]: !pageChatEnable,
                        })}
                    />
                </div> */}

                {/* <div
                    className={cn(styles.group, styles.groupGray)}
                >
                    <ScreenShot onScreenshot={onScreenshot} />
                </div> */}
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
                            justifyContent: 'center'
                        }}
                    />
                </div>
            </div>
        </div>
    );
};

export default App;

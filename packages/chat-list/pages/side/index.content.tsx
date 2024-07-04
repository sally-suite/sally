import React, { useEffect, useRef, useState } from 'react';
import cn from 'classnames';
import { Languages, MessagesSquare, PencilLine, X, XCircle } from 'lucide-react'
import Icon from 'chat-list/components/icon';
import useLocalStore from 'chat-list/hook/useLocalStore';
import TransInput from 'chat-list/components/trans-box/translate';
import Writing from 'chat-list/components/trans-box/writing';
import ChatBox from 'chat-list/components/trans-box/chat';
import styles from './content.module.css';
import { getLocalStore } from 'chat-list/local/local';
import Container from 'chat-list/components/trans-box/container';

const App = () => {
    const [open, setOpen] = useState(false);
    const [isDragging, setIsDragging] = useState(false);
    const [startY, setStartY] = useState(0);
    const [startWidth, setStartWidth] = useState(0);
    const [minWidth] = useState(300);
    const [initialTop, setInitialTop] = useState(0);

    const editorRef = useRef(null);
    const pathname = window.location.pathname;
    const [barVisible, setBarVisible] = useState(false);
    // const { value: enable, setValue: setEnable } = useLocalStore(`sally-side_${pathname}`, true);
    const [enable, setEnable] = useState(true)
    // const { value: transInputEnable, setValue: setTransInputEnable } = useLocalStore(`trans-box_${pathname}`, false);
    const { value: position, setValue: setPosition } = useLocalStore<{ top: number, right: number }>(`trans-pos`, { top: 500, right: 4 });
    const [boxVisible, setBoxVisible] = useState<{ [x: string]: boolean }>({})
    const [boxPosition, setBoxPosition] = useState({ top: 0, left: 0 })
    const [barPosition, setBarPosition] = useState({ top: 0, left: 0 })
    const [selectedText, setSelectedText] = useState('');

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
        setBarVisible(false);
        setBoxVisible({})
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

    function setBoxVisibleByKey(key: string, e: Event) {
        e.preventDefault();
        e.stopPropagation();
        const target = e.currentTarget as HTMLElement;
        const { top, left, height } = target.parentElement.getBoundingClientRect();
        setBoxPosition({
            top: top + height + 10,
            left: left + 4,
        })
        setBoxVisible({
            [key]: true,
        })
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
            if ((e.ctrlKey || e.metaKey)) {
                if (e.key === 't') {
                    e.preventDefault();
                    setBoxPosition({
                        top: 20,
                        left: window.innerWidth - 400,
                    })
                    setBoxVisible({
                        translate: !boxVisible['translate']
                    })
                } else if (e.key === 'o') {
                    e.preventDefault();

                    setBoxPosition({
                        top: 20,
                        left: window.innerWidth - 400,
                    })
                    setBoxVisible({
                        chat: !boxVisible['chat']
                    })
                } else if (e.key === 'w') {
                    e.preventDefault();
                    setBoxPosition({
                        top: 20,
                        left: window.innerWidth - 400,
                    })
                    setBoxVisible({
                        writing: !boxVisible['writing']
                    })

                }

            }
        };


        document.addEventListener('keydown', handleKeyDown);

        return () => {
            document.removeEventListener('keydown', handleKeyDown);

        };
    }, []);
    // 判断父元素是否有id为sally-input的元素
    const isSallyContainer = (element: any): boolean => {
        if (!element) return false;
        if (element.id === 'sally-container') return true;
        return isSallyContainer(element.parentElement);
    }

    // 添加快捷键监听器
    useEffect(() => {
        const handleMouseUp = (e: any) => {

            const isContainer = isSallyContainer(e.target);
            if (isContainer) {
                // console.log('isContainer')
                return;
            }

            const selectedText = window.getSelection().toString().trim();
            if (!selectedText) {
                if (barVisible) {
                    onClose();
                    return;
                }
                return;
            }
            setSelectedText(selectedText);
            setBarVisible(true);
            const left = window.innerWidth - 150;
            setBarPosition({
                top: e.clientY - 60,
                left: e.clientX > left ? left : e.clientX
            });
        };

        document.addEventListener('mouseup', handleMouseUp);

        return () => {
            document.removeEventListener('mouseup', handleMouseUp);

        };
    }, [barVisible]);

    // useEffect(() => {

    //     const onSelection = (e: any) => {
    //         const selectedText = window.getSelection().toString().trim();
    //         if (!selectedText) {
    //             return;
    //         }
    //         setSelectedText(selectedText);
    //     }

    //     document.addEventListener('selectionchange', onSelection)

    //     return () => {
    //         document.removeEventListener('selectionchange', onSelection)
    //     };
    // }, []);

    if (!enable) return null;

    return (
        <div>
            {
                barVisible && (
                    <div className={styles.bar}
                        style={{
                            top: `${barPosition.top}px`,
                            left: `${barPosition.left}px`,
                        }}
                        onMouseUp={(e) => {
                            e.stopPropagation();
                        }}
                    >
                        <div
                            className={cn(styles.barItem, {
                                [styles.active]: boxVisible['translate'],
                            })}
                            onClick={setBoxVisibleByKey.bind(null, 'translate')}

                        >
                            <Languages
                                height={16}
                                width={16}
                                className={styles.textGray}
                            />
                        </div>
                        <div
                            className={cn(styles.barItem, {
                                [styles.active]: boxVisible['writing'],
                            })}
                            onClick={setBoxVisibleByKey.bind(null, 'writing')}

                        >
                            <PencilLine
                                height={16}
                                width={16}
                                className={styles.textGray}
                            />
                        </div>
                        <div
                            className={cn(styles.barItem, {
                                [styles.active]: boxVisible['chat'],
                            })}
                            onClick={setBoxVisibleByKey.bind(null, 'chat')}
                        >
                            <MessagesSquare
                                height={16}
                                width={16}
                                className={styles.textGray}
                            />
                        </div>


                        <div className={styles.barItem} onClick={onClose} >
                            <X height={16}
                                width={16} className={styles.textGray} />
                        </div>
                    </div>
                )
            }
            {
                boxVisible['chat'] && (
                    <Container position={boxPosition} >
                        <ChatBox selectedText={selectedText} onClose={onClose} />
                    </Container>
                )
            }
            {
                boxVisible['translate'] && (
                    <Container position={boxPosition} >
                        <TransInput selectedText={selectedText} onClose={onClose} />
                    </Container>
                )
            }
            {
                boxVisible['writing'] && (
                    <Container position={boxPosition} >
                        <Writing selectedText={selectedText} onClose={onClose} />
                    </Container>
                )
            }

            <div ref={editorRef}
                onMouseDown={handleMouseDown}
                className={cn(styles.sidebar)}
                style={{
                    top: `${position.top}px`,
                    right: `${position.right}px`,
                    overflow: "hidden",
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
                    className={cn(styles.barItem, {
                        [styles.active]: boxVisible['chat'],
                    })}
                    onClick={(e) => {
                        e.preventDefault();
                        e.stopPropagation();
                        setBoxPosition({
                            top: position.top - 180,
                            left: window.innerWidth - 400,
                        })
                        setBoxVisible({ chat: true })
                    }}
                >
                    <MessagesSquare
                        height={16}
                        width={16}

                        className={cn(styles.textGray)}
                    />
                </div>
                <div
                    className={cn(styles.barItem, {
                        [styles.active]: boxVisible['writing'],
                    })}
                    onClick={(e) => {

                        e.preventDefault();
                        e.stopPropagation();
                        setBoxPosition({
                            top: position.top - 180,
                            left: window.innerWidth - 420,
                        })
                        setBoxVisible({ writing: true })

                    }}
                >
                    <PencilLine
                        height={16}
                        width={16}
                        className={styles.textGray}
                    />
                </div>
                <div
                    className={cn(styles.barItem, {
                        [styles.active]: boxVisible['translate'],
                    })}
                    onClick={(e) => {
                        e.preventDefault();
                        e.stopPropagation();
                        setBoxPosition({
                            top: position.top - 180,
                            left: window.innerWidth - 400,
                        })
                        setBoxVisible({ translate: true })
                    }}
                >
                    <Languages
                        height={16}
                        width={16}
                        className={styles.textGray}
                    />
                </div>
                <div className={styles.barItem} onClick={() => setEnable(false)} >
                    <X height={16}
                        width={16} className={styles.textGray} />
                </div>
                <div className={styles.barItem} onClick={openSidePanel}>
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

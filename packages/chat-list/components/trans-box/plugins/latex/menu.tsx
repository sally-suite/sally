import { Braces } from 'lucide-react'
import DropdownMenu from '../../dropdown-menu'
import React, { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { tools } from 'chat-list/service/latex'
import ReactDOM from "react-dom";
import { SALLY_ROOT_ID, SALLY_ROOT_TAG } from 'chat-list/config/side'

const Modal = ({ isOpen, children }: any) => {
    if (!isOpen) return null;

    // 指定渲染到的DOM节点 
    const modalRoot = document.getElementById(SALLY_ROOT_TAG).shadowRoot.querySelector(`#${SALLY_ROOT_ID}`) as HTMLElement;

    return ReactDOM.createPortal(children,
        modalRoot // 将组件挂载到 modal-root 节点下
    );
};

export default function menu(props: IIconProps) {
    const { onActive } = props;
    const [boxPosition, setBoxPosition] = useState({ top: 0, left: 0 })
    const [isPined, setIsPined] = useState(false)
    const { t } = useTranslation(['latex'])
    const [action, setAction] = useState<{ code: string, name: string } | null>(null)
    const [options, setOptions] = useState([])

    function getCenterPosition(popupWidth = 300, popupHeight = 300) {
        // 获取浏览器窗口的宽度和高度
        const windowWidth = window.innerWidth;
        const windowHeight = window.innerHeight;

        // 计算居中位置
        const left = (windowWidth - popupWidth) / 2;
        const top = (windowHeight - popupHeight) / 2;

        return { left, top };
    }
    const onMenuSelect = (value: string, subValue?: string) => {
        // // console.log(value)
        // const tool = options.find((item) => item.value === value)
        // // 获取鼠标位置
        // const { left, top } = getCenterPosition(450, 500);
        // setBoxPosition({ left, top })
        // setAction({ code: value, name: tool?.text || '' })
        const icon = tools.find((item) => item.code === value)?.icon
        onActive?.({ code: value, icon, subCode: subValue }, null)
    }
    function onPositionChange(position: any) {
        setBoxPosition(position)
    }
    const onPinPanel = (pined: boolean) => {
        setIsPined(pined);
    }
    const onClose = () => {
        setAction(null)
    }
    const initOptions = () => {
        const opts = tools.map((item) => {
            if (item.code == 'change_tone') {
                return {
                    value: item.code,
                    text: t(item.code),
                    icon: item.icon,
                    tip: t(`${item.code}.tip`),
                }
            }
            return {
                value: item.code,
                text: t(item.code),
                icon: item.icon,
                tip: t(`${item.code}.tip`),
            }
        });
        setOptions(opts)
    }
    useEffect(() => {
        initOptions();
    }, [])

    return (
        <>
            <DropdownMenu options={options} onChange={onMenuSelect}>
                <Braces height={16} width={16} />
            </DropdownMenu>
            {/* {
                action && (
                    <Modal isOpen={!!action} onClose={onClose} >
                        <Container
                            title={`${t(action.code)}`}
                            width={450}
                            pin={isPined}
                            onPin={onPinPanel}
                            position={boxPosition}
                            onPositionChange={onPositionChange}
                            onClose={onClose}>
                            <Writing
                                tool={action}
                                selectedText={selectedText}
                                selectedRange={selectedRange}
                            />
                        </Container>
                    </Modal>
                )
            } */}
        </>

    )
}

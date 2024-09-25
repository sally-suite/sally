import { Presentation, SlideElement, Slide } from 'chat-list/types/api/slide';
import React, { useEffect, useRef, useState } from 'react';
import { Popover, PopoverContent, PopoverTrigger } from '../ui/popover';
// import { LineChart, BarChart, XAxis, YAxis, Tooltip, Legend, Line, Bar } from 'recharts';


// 组件 props 类型
interface SlideElementProps {
    element: SlideElement;
    onSelectElement?: (element: SlideElement) => void;
}

interface SlideProps {
    slide: Slide;
    onSelect?: (slide: Slide) => void;
    onSelectElement?: (element: SlideElement, index: number) => void;
}


interface PPTRendererProps {
    slides: Slide[];
    onSelectSlide?: (slide: Slide, index: number) => void;
    onSelectElement?: (element: SlideElement, slideIndex: number, elementIndex: number) => void;
}

const SlideEle: React.FC<SlideElementProps> = ({ element, onSelectElement }) => {
    const convertMarginToPad = (margin: number | [number, number, number, number]) => {
        if (!margin) {
            return 0;
        }
        if (Array.isArray(margin)) {
            return margin.map((m) => pTtoPx(m)).join('px ') + 'px';
        }
        return pTtoPx(margin) + 'px';
    }
    const pTtoPx = (value: number) => value * 1.33;

    const style: React.CSSProperties = {
        position: 'absolute',
        left: `${element.position.x * 96}px`,
        top: `${element.position.y * 96}px`,
        width: `${element.size.width * 96}px`,
        height: `${element.size.height * 96}px`,
    };

    switch (element.type) {
        case 'title':
        case 'text':
            if (Array.isArray(element.content)) {
                const blocks = element.content.map((block, index) => {
                    const textStyle: React.CSSProperties = {
                        fontSize: `${pTtoPx(block.style.fontSize)}px`,
                        color: block.style.fontColor,
                        fontFamily: block.style.fontFamily,
                        fontWeight: block.style.bold ? 'bold' : 'normal',
                        fontStyle: block.style.italic ? 'italic' : 'normal',
                        textDecoration: block.style?.underline ? 'underline' : 'none',
                        listStyleType: block.style?.bullet ? 'disc' : 'none',
                        marginLeft: block.style?.bullet ? '20px' : '0',
                        lineHeight: `${pTtoPx(block.style.lineSpacing)}px`,
                        paddingTop: `${pTtoPx(block.style.spaceBefore)}px`,
                        paddingBottom: `${pTtoPx(block.style.spaceAfter)}px`,
                    };
                    return <p key={index} style={textStyle} className='p-0 m-0'>{block.text}</p>;
                })
                return <div style={style} >{blocks}</div>;
            } else {
                const padding = convertMarginToPad(element.style.margin);
                // eslint-disable-next-line no-case-declarations
                const textStyle: React.CSSProperties = {
                    ...style,
                    fontSize: `${pTtoPx(element.style.fontSize)}px`,
                    color: element.style.fontColor,
                    fontFamily: element.style.fontFamily,
                    fontWeight: element.style.bold ? 'bold' : 'normal',
                    fontStyle: element.style.italic ? 'italic' : 'normal',
                    textDecoration: element.style.underline ? 'underline' : 'none',
                    listStyleType: element.style.bullet ? 'disc' : 'none',
                    marginLeft: element.style.bullet ? '20px' : '0',
                    lineHeight: `${pTtoPx(element.style.lineSpacing)}px`,
                    paddingTop: `${pTtoPx(element.style.spaceBefore)}px`,
                    paddingBottom: `${pTtoPx(element.style.spaceAfter)}px`,
                    padding,
                    textAlign: element.style.align,
                };
                return <div style={textStyle}>{element.content}</div>;
            }
        case 'shape':
            // eslint-disable-next-line no-case-declarations
            const textStyle: React.CSSProperties = {
                ...style,
                backgroundColor: element.style?.fill?.color || '#FFFFFF',
                opacity: (1 - (element.style?.fill?.transparency / 100)) || 1,
                borderRadius: element.style?.rectRadius * 100
            };
            return <div style={textStyle}></div>;

        case 'image':
            return (
                <img
                    src={element.src}
                    className='border'
                    alt="Slide content"
                    style={{
                        ...style,
                        objectFit: 'cover'
                    }}
                    onClick={(e) => {
                        if (onSelectElement) {
                            onSelectElement?.(element)
                        }
                    }}
                />
            );
        // case 'chart':
        //     const ChartComponent = element.chartType === 'BAR' ? BarChart : LineChart;
        //     const DataComponent = element.chartType === 'BAR' ? Bar : Line;
        //     return (
        //         <div style={style}>
        //             <ChartComponent width={Number(style.width)} height={Number(style.height)} data={element.data}>
        //                 <XAxis dataKey="label" />
        //                 <YAxis />
        //                 <Tooltip />
        //                 <Legend />
        //                 <DataComponent type="monotone" dataKey="value" fill="#8884d8" />
        //             </ChartComponent>
        //         </div>
        //     );
        default:
            return null;
    }
};

const SlidePage: React.FC<SlideProps> = ({ slide, onSelect, onSelectElement }) => {
    const contianerRef = useRef(null)
    const slideRef = useRef(null);
    const [elements, setElements] = useState([]);
    const width = 1276.8;
    const height = 720;
    const slideStyle: React.CSSProperties = {
        width: '1276.8px',
        height: '720px',
        position: 'relative',
        backgroundColor: slide.background.color || '#FFFFFF',
        backgroundImage: slide.background.image ? `url(${slide.background.image})` : 'none',
        backgroundSize: 'cover',
        marginBottom: '20px',
        overflow: 'hidden',
    };
    const resizeSlide = () => {
        const containerWidth = contianerRef.current.clientWidth;
        // const containerHeight = contianerRef.current.clientHeight;

        // 计算缩放比例
        const scaleX = containerWidth / width;
        // const scaleY = containerHeight / height;
        // const scale = Math.min(scaleX, scaleY); // 取最小比例以确保内容不溢出
        contianerRef.current.style.height = `${height * scaleX}px`;
        slideRef.current.style.transform = `scale(${scaleX})`;
        // slideRef.current.style.opacity = 1;
    }
    const sleep = (ms: number) => new Promise(resolve => setTimeout(resolve, ms));
    const annimation = async () => {
        for (const element of slide.elements) {
            await sleep(300)
            setElements(prevElements => [...prevElements, element]);
        }
    }
    const init = async () => {
        // if (elements.length == 0) {
        //     annimation();
        // } else {
        //     // 
        // }
        setElements(slide.elements)
    }
    const onSelectSlide = () => {
        console.log('onSelectSlide')
        onSelect?.(slide)
    }

    useEffect(() => {
        resizeSlide();
    }, [])

    useEffect(() => {
        init()
    }, [slide.elements])

    return (
        <div ref={contianerRef}
            className='relative'
            style={{
                width: '100%',
            }}
            onClick={onSelectSlide}
        >
            <div ref={slideRef} style={slideStyle} className=' border-4 absolute top-0 left-0 transform origin-top-left hover:cursor-pointer shadow-xl hover:shadow-2xl'>
                {elements.map((element, index) => (
                    <SlideEle key={index} element={element} onSelectElement={() => {
                        onSelectElement?.(element, index)
                    }} />
                ))}
            </div>
        </div>
    );
};

const PPTRenderer: React.FC<PPTRendererProps> = ({ slides, onSelectSlide, onSelectElement }) => {
    return (
        <div className='grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-2'>
            {slides.map((slide, index) => (
                <SlidePage
                    key={index}
                    slide={slide}
                    onSelect={() => {
                        onSelectSlide?.(slide, index)
                    }}
                    onSelectElement={(element, i) => {
                        onSelectElement?.(element, index, i)
                    }}
                />
            ))}
        </div>
    );
};

export default PPTRenderer;
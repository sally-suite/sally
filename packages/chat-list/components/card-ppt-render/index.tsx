import { Presentation, SlideElement, Slide } from 'chat-list/types/api/slide';
import React from 'react';
// import { LineChart, BarChart, XAxis, YAxis, Tooltip, Legend, Line, Bar } from 'recharts';


// 组件 props 类型
interface SlideElementProps {
    element: SlideElement;
}

interface SlideProps {
    slide: Slide;
}

interface PPTRendererProps {
    presentation: Presentation
}

const SlideEle: React.FC<SlideElementProps> = ({ element }) => {
    const convertMarginToPad = (margin: number | [number, number, number, number]) => {
        console.log(margin)
        if (!margin) {
            return 0;
        }
        if (Array.isArray(margin)) {
            return margin.map((m) => m).join('px ') + 'px';
        }
        return margin * 96;
    }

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
                        fontSize: `${block.style.fontSize}px`,
                        color: block.style.fontColor,
                        fontFamily: block.style.fontFamily,
                        fontWeight: block.style.bold ? 'bold' : 'normal',
                        fontStyle: block.style.italic ? 'italic' : 'normal',
                        textDecoration: block.style?.underline ? 'underline' : 'none',
                        listStyleType: block.style?.bullet ? 'disc' : 'none',
                        marginLeft: block.style?.bullet ? '20px' : '0',
                        lineHeight: `${block.style.lineSpacing}px`,
                        paddingTop: `${block.style.spaceBefore}px`,
                        paddingBottom: `${block.style.spaceAfter}px`,
                    };
                    return <p key={index} style={textStyle} className='p-0 m-0'>{block.text}</p>;
                })
                return <div style={style} >{blocks}</div>;
            } else {
                const padding = convertMarginToPad(element.style.margin);
                console.log(padding)
                // eslint-disable-next-line no-case-declarations
                const textStyle: React.CSSProperties = {
                    ...style,
                    fontSize: `${element.style.fontSize}px`,
                    color: element.style.fontColor,
                    fontFamily: element.style.fontFamily,
                    fontWeight: element.style.bold ? 'bold' : 'normal',
                    fontStyle: element.style.italic ? 'italic' : 'normal',
                    textDecoration: element.style.underline ? 'underline' : 'none',
                    listStyleType: element.style.bullet ? 'disc' : 'none',
                    marginLeft: element.style.bullet ? '20px' : '0',
                    lineHeight: `${element.style.lineSpacing}px`,
                    paddingTop: `${element.style.spaceBefore}px`,
                    paddingBottom: `${element.style.spaceAfter}px`,
                    padding
                };
                return <div style={textStyle}>{element.content}</div>;
            }
        case 'shape':
            // eslint-disable-next-line no-case-declarations
            const textStyle: React.CSSProperties = {
                ...style,
                backgroundColor: element.style?.fill?.color || '#FFFFFF',
                opacity: (element.style?.fill?.transparency / 100) || 1,
            };
            return <div style={textStyle}></div>;

        case 'image':
            return <img src={element.src} className='border' alt="Slide content" style={{ ...style, objectFit: 'cover' }} />;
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

const SlidePage: React.FC<SlideProps> = ({ slide }) => {
    const slideStyle: React.CSSProperties = {
        width: '960px',
        height: '540px',
        position: 'relative',
        backgroundColor: slide.background.color || '#FFFFFF',
        backgroundImage: slide.background.image ? `url(${slide.background.image})` : 'none',
        backgroundSize: 'cover',
        marginBottom: '20px',
        overflow: 'hidden',
    };

    return (
        <div style={slideStyle} className=' border'>
            {slide.elements.map((element, index) => (
                <SlideEle key={index} element={element} />
            ))}
        </div>
    );
};

const PPTRenderer: React.FC<PPTRendererProps> = ({ presentation }) => {
    return (
        <div>
            {presentation.slides.map((slide, index) => (
                <SlidePage key={index} slide={slide} />
            ))}
        </div>
    );
};

export default PPTRenderer;
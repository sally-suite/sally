import React, { useEffect, useRef, useState } from 'react';
import { svgAsPng } from 'chat-list/utils';
import IconButton from 'chat-list/components/icon-button';
import { FileOutput } from 'lucide-react';
import { useTranslation } from 'react-i18next';

export default function Svg(props: any) {
    const { onInsert, ...rest } = props;
    const [hover, setHover] = useState(false);
    const { t } = useTranslation();
    const image = useRef(null);
    const container = useRef<SVGElement>(null);
    const [imageData, setImageData] = useState<{ dataUrl: string, width: number, height: number }>({});
    const initImage = async () => {
        try {
            const svg = container.current as SVGElement;
            const rect = svg.getBoundingClientRect();
            const width = rect.width;
            const height = rect.height;
            const { data: dataUrl } = await svgAsPng(svg, 2);
            setImageData({
                dataUrl,
                width,
                height
            });
        } catch (e) {
            console.log(e);
        }
    };

    const onInsertCell = async () => {
        onInsert?.(image.current, imageData.dataUrl);
    };

    const onMouseEnter = () => {
        setHover(true)
    }
    const onMouseLeave = () => {
        setHover(false)
    }

    useEffect(() => {
        initImage();
    }, []);
    return (

        <div className=' flex flex-row items-start justify-center relative ' onMouseEnter={onMouseEnter} onMouseLeave={onMouseLeave}>
            {
                !imageData.dataUrl && (
                    <svg ref={container} style={{
                        display: 'inline-block'
                    }} {...props} >
                    </svg>
                )
            }
            {
                imageData.dataUrl && (
                    <img ref={image} src={imageData.dataUrl} alt="" style={{
                        width: imageData.width,
                        height: imageData.height,
                        display: 'inline-block'
                    }} />
                )
            }
            {
                hover && (
                    <div className="inline-flex flex-row text-sm justify-start absolute top-1 right-1 space-x-1">
                        <IconButton
                            onClick={onInsertCell}
                            icon={FileOutput}
                            className=' w-auto ml-0 px-1 py-3 border-none '
                        >
                            {t('common.insert')}
                        </IconButton>
                    </div>
                )
            }
        </div>

    );
}

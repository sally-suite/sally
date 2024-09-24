import React, { useEffect, useRef, useState } from 'react';
import CardPPTRender from 'chat-list/components/card-ppt-render'
import Button from 'chat-list/components/button';
import { generatePPT } from './ppt';
import { templates, covers, ends, slides, catalogs } from './templates'
import sample from './data/sample.json';
import ThemeColors from './data/color.json'
import ThemeSelector, { ThemeItem } from './theme-selector'
import { ISlideItem } from 'chat-list/types/api/slide';

const width = 1276.8;
const height = 720;

interface PresentationProps {
    slideData: ISlideItem[],
}

const PPTRender = (props: PresentationProps) => {
    const { slideData = sample } = props;
    const [colors, setColors] = useState<any>(ThemeColors[0]);
    const [pages, setPages] = useState([]);
    const [temps, setTemps] = useState([]);
    const [fonts, setFonts] = useState({
        title: 'Arial',
        body: 'Arial',
        web: {
            title: 'Arial',
            body: 'Arial'
        }
    })

    const download = () => {
        generatePPT({
            slides: pages,
            theme: {
                colors: colors,
                fonts: fonts
            },
            metadata: {
                title: '量子力学基础：定态问题',
                subject: '量子力学',
                author: '量子物理学教授',
                company: '某大学物理系',
            },
        });

    }

    const onThemeChange = (theme: ThemeItem) => {
        console.log(theme)
        setColors(theme.colors)
        setFonts(theme.fonts)
    }
    const insert = () => {
        console.log('todo')
    }
    const generate = () => {
        const temps = slideData.map((item) => {
            let temp;
            const i = (Math.random() * 3).toFixed(0) as unknown as number;
            if (item.type == 'cover') {
                temp = covers[i];
            } else if (item.type === 'end') {
                temp = ends[i];
            } else if (item.type == 'catalog') {
                temp = catalogs[i];
            } else {
                temp = slides[i];
            }
            return temp;
        })
        setTemps(temps);
    }

    useEffect(() => {
        const loading = document.getElementById('loading');
        if (loading) {
            loading.remove();
        }
    }, []);


    useEffect(() => {
        generate();
    }, [slideData])

    useEffect(() => {
        const pages = temps.map((temp: any, index: number) => {
            return temp(slideData[index], {
                colors: colors,
                fonts: fonts.web
            })
        })
        setPages(pages);
    }, [colors, fonts, temps])
    return (
        <div className="flex flex-col h-screen w-full overflow-auto">
            <CardPPTRender
                presentation={{
                    slides: pages,
                    theme: {
                        colors: colors,
                        fonts: fonts.web
                    }
                }}
            />
            <ThemeSelector onChange={onThemeChange} />
            <div className='flex flex-row space-x-1 p-2'>
                <Button variant='outline' onClick={insert}>
                    插入
                </Button>
                <Button variant='outline' onClick={download}>
                    下载
                </Button>
                <Button variant='outline' onClick={generate}>
                    重新生成
                </Button>
            </div>
        </div>
    );
};

export default PPTRender;

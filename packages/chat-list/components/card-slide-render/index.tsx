import React, { useContext, useEffect, useRef, useState } from 'react';
import CardPPTRender from 'chat-list/components/card-ppt-render'
import Button from 'chat-list/components/button';
import { generatePPT } from 'chat-list/utils/slide';
import { covers, ends, slides, catalogs, overviews, getTemplate } from './templates'
// import sample from './data/sample.json';
import ThemeColors from 'chat-list/data/slides/theme.json'
import ThemeSelector, { ThemeItem } from './theme-selector'
import { ISlideItem, Metadata, Slide, SlideElement } from 'chat-list/types/api/slide';
import slideApi from '@api/slide';
import Modal from '../modal';
import { Popover, PopoverContent, PopoverTrigger } from '../ui/popover';
import { SlideContext, SlideProvider } from './context'
import { useTranslation } from 'react-i18next';
// const width = 1276.8;
// const height = 720;

interface PresentationProps {
    theme?: string;
    slideData: ISlideItem[];
    metadata: Metadata;
}

const PPTRender = () => {
    const { slideData, metadata, theme: defaultTheme, slideImages = [] } = useContext(SlideContext);
    const [theme, setTheme] = useState(defaultTheme);
    const [colors, setColors] = useState<any>(null);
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
    const [slideTemps, setSlideTemps] = useState([]);
    const [openTempWin, setOpenTempWin] = useState(false);
    const [selectedSlide, setSelectedSlide] = useState<ISlideItem>(null);
    const [selectedElement, setSelectedElement] = useState<SlideElement>(null);

    const [openImageWin, setOpenImageWin] = useState(false)

    const { t } = useTranslation();
    const download = () => {
        generatePPT({
            slides: pages,
            theme: {
                colors: colors,
                fonts: fonts
            },
            metadata: metadata
        });

    }

    const onThemeChange = (theme: ThemeItem) => {
        console.log(theme)
        setTheme(theme.name)
        setColors(theme.colors)
        setFonts(theme.fonts)
    }
    const insert = () => {
        console.log('todo')
        slideApi.generatePresentation({
            slides: pages,
            theme: {
                colors: colors,
                fonts: fonts
            },
            metadata: metadata
        })
    }
    const randomTemp = (type: string,) => {
        const templates = getTemplate(type);
        const i = (Math.random() * (templates.length - 1)).toFixed(0) as unknown as number;
        const temp = templates[i];
        return temp;
        // if (type == 'cover') {
        //     const i = (Math.random() * (covers.length - 1)).toFixed(0) as unknown as number;
        //     temp = covers[i];
        // } else if (type === 'overview') {
        //     temp = overviews[i];
        // } else if (type === 'catalog') {
        //     temp = catalogs[i];
        // } else if (type === 'end') {
        //     temp = ends[i];
        // } else if (type == 'section') {
        //     temp = catalogs[i];
        // } else {
        //     temp = slides[i];
        // }
        // return temp;
    }
    const generate = () => {
        const templates = slideData.map((item, index) => {
            if (index < temps.length) {
                return temps[index]
            }
            return randomTemp(item.type);
        })
        setTemps(templates);

        // const tarTheme: any = ThemeColors.find(p => p.name == theme);
        // setColors(tarTheme.colors)
        // setFonts(tarTheme.fonts)
    }
    const randomGenerate = () => {
        const templates = slideData.map((item, index) => {
            return randomTemp(item.type);
        })
        setTemps(templates);
    }
    const onSelectSlide = async (slide: Slide, index: number) => {
        console.log('todo')
        setSelectedSlide(slideData[index]);
        // temps[index] = randomTemp(slideData[index].type);
        // setTemps([...temps])
        const ts = getTemplate(slideData[index].type);
        const pages = await Promise.all(ts.map((temp: any, i: number) => {
            return temp(slideData[index], {
                colors: colors,
                fonts: fonts.web
            })
        }));
        setSlideTemps(pages);
        setOpenTempWin(true);
    }
    const onSelectElement = (element: SlideElement, slideIndex: number, elementIndex: number) => {
        setSelectedElement(element);
        setOpenImageWin(true);
    }
    const onSelectImage = (image: string) => {
        console.log(image)
        selectedElement.src = image;
        generate();
    }
    const onSelectSlideTemp = (slide: Slide, index: number) => {
        console.log('todo')
        setOpenTempWin(false);
        const ts = getTemplate(selectedSlide.type);
        temps[slideData.indexOf(selectedSlide)] = ts[index];
        setTemps([...temps])
    }

    useEffect(() => {
        generate();
    }, [slideData])
    const init = async () => {
        const pages = await Promise.all(temps.map((temp: any, index: number) => {
            return temp(slideData[index], {
                colors: colors,
                fonts: fonts.web
            })
        }));

        setPages(pages);
    }
    useEffect(() => {
        init();
    }, [colors, fonts, temps])

    return (
        <div className="flex flex-col w-full overflow-auto">
            <CardPPTRender
                onSelectSlide={onSelectSlide}
                // onSelectElement={onSelectElement}
                slides={pages}
            />
            <Modal
                title={selectedSlide?.title}
                open={openTempWin}
                onClose={() => setOpenTempWin(false)}
                showClose={false}
                showConfirm={false}

            >
                <div className=' h-[400px] overflow-auto'>
                    <CardPPTRender
                        onSelectSlide={onSelectSlideTemp}
                        slides={slideTemps}
                    />
                </div>
            </Modal>
            <Modal
                title={'Image List'}
                open={openImageWin}
                onClose={() => setOpenImageWin(false)}
                showClose={false}
                showConfirm={false}

            >
                <div className='flex flex-col space-y-2 h-[400px] overflow-auto'>
                    {
                        slideImages?.map((item, i) => {
                            return (
                                <div key={i} className='flex flex-col' >
                                    <h3 className='text-base font-bold'>
                                        {item.title}
                                    </h3>
                                    <div className='grid grid-cols-2 gap-2'>
                                        {
                                            item.images.map((image, index) => {
                                                return (
                                                    <img key={index} src={image} className='w-full object-contain rounded-sm cursor-pointer' onClick={onSelectImage.bind(null, image)} />
                                                )
                                            })
                                        }
                                    </div>
                                </div>
                            )
                        })
                    }
                </div>
            </Modal>
            <ThemeSelector value={theme} onChange={onThemeChange} />
            <div className='flex flex-row space-x-1 p-2'>
                <Button variant='outline' onClick={insert}>
                    {t('common.insert')}
                </Button>
                <Button variant='outline' onClick={download}>
                    {t('common.download')}
                </Button>
                <Button variant='outline' onClick={randomGenerate}>
                    {t('common.random_layout')}
                </Button>
            </div>
        </div>
    );
};

interface SlideRenderProps {
    theme?: string;
    slideData: ISlideItem[];
    slideImages: { title: string, images: string[] }[];
    metadata: Metadata;
}

export default function SlideRender(props: SlideRenderProps) {
    const { slideData, slideImages, metadata, theme } = props;

    return (
        <SlideProvider
            slideData={slideData}
            slideImages={slideImages}
            metadata={metadata}
            theme={theme}
        >
            <PPTRender />
        </SlideProvider>
    )
}

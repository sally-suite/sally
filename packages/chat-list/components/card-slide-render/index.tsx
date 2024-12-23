import React, { useEffect, useRef, useState } from 'react';
import CardPPTRender from 'chat-list/components/card-ppt-render'
import PPTPreview from 'chat-list/components/card-ppt-render/preview'

import Button from 'chat-list/components/button';
import { generatePPT } from 'chat-list/service/slide';
import { getSlideTemplate, ITemplate } from './templates'
// import sample from './data/sample.json';
import ThemeSelector, { ThemeItem } from './theme-selector'
import { ISlideItem, Metadata, Slide, SlideElement, Theme } from 'chat-list/types/api/slide';
import slideApi from '@api/slide';
import ThemeSelect from 'chat-list/components/theme-selector';
// import { SlideContext, SlideProvider } from './context'
import { useTranslation } from 'react-i18next';
import {
    Sheet,
    SheetContent,
    SheetHeader,
    SheetTitle,
} from "chat-list/components/ui/sheet"
import { corpImageByRatio, getImgSize } from 'chat-list/utils';
import useChatState from 'chat-list/hook/useChatState';
import { cn } from 'chat-list/lib/utils';
import Loading from '../loading';
import ImageSelector from './image-selector-v2';
import ImageSelectorPanel from './image-selector-panel';
import { Download, FileOutput, LayoutDashboard, Paintbrush, Palette } from 'lucide-react';


// const width = 1276.8;
// const height = 720;



const SlideRender = (props: SlideRenderProps) => {
    const { slideData: defaultSlideData, metadata, theme: defaultTheme, slideImages = [], status } = props;// useContext(SlideContext);
    const { docType, platform, setPreview } = useChatState();
    const [slideData, setSlideData] = useState(defaultSlideData);

    const [theme, setTheme] = useState(defaultTheme);
    const [colors, setColors] = useState<any>({
        "name": "Pearl",
        "primary": "#1B1B27",
        "highlight": "#ECECF3",
        "title": "#1B1B27",
        "body": "#3C3939",
        "background": "#FFFFFF",
        "pageBackground": "#ECECF3",
        "complementary": "#27271B"
    });
    const [pages, setPages] = useState<Slide[]>([]);
    const [temps, setTemps] = useState<ITemplate[]>([]);
    const [tempOptions, setTempOptions] = useState<{ [x: number]: Theme }>({});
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
    const [selectedSlideIndex, setSelectedSlideIndex] = useState<number>(0);
    const [selectedSlideElementIndex, setSelectedSlideElementIndex] = useState<number>(0);
    const [imageIndex, setImageIndex] = useState(0);
    const [openImageWin, setOpenImageWin] = useState(false);
    const [openThemeSelector, setOpenThemeSelector] = useState(false);
    const [loading, setLoading] = useState(false);
    const slidesRef = useRef(null);
    const isAddImage = !!slideImages.length;
    const { t } = useTranslation();

    const download = async () => {
        if (platform != 'office') {
            await generatePPT({
                slides: pages,
                theme: {
                    colors: colors,
                    fonts: fonts
                },
                metadata: metadata
            });
        } else {
            // const base64 = await generatePPT({
            //     slides: pages,
            //     theme: {
            //         colors: colors,
            //         fonts: fonts
            //     },
            //     metadata: metadata
            // });
            // // base64字符串转File
            // const file = await base64ToFile(base64, metadata.title + '.pptx', 'application/vnd.openxmlformats-officedocument.presentationml.presentation');
            // const newBlob = await upload(`office-file/${file.name}`, file, {
            //     access: 'public',
            //     handleUploadUrl: '/api/file/upload',

            // });
            // console.log(newBlob)
            // if (newBlob) {
            //     window.open(newBlob.url, '_blank');
            // }
        }
    }

    const onThemeChange = (theme: ThemeItem) => {

        setTheme(theme.name);
        // setColors(theme.colors);
        setFonts(theme.fonts);

        renderSlide(slideData, temps, theme.colors, theme.fonts);
    }
    const insert = async () => {
        // console.log('todo')
        // console.log('slide', {
        //     slides: pages,
        //     theme: {
        //         colors: colors,
        //         fonts: fonts
        //     },
        //     metadata: metadata
        // })
        if (platform == 'office') {
            await slideApi.generatePresentation({
                slides: pages,
                theme: {
                    colors: colors,
                    fonts: fonts
                },
                metadata: metadata
            });
        } else if (platform == 'google') {
            for await (const slide of pages) {
                await slideApi.generateSlide([slide]);
            }
        }

    }
    const randomTemp = (type: string,) => {
        const templates = getSlideTemplate(type, isAddImage);

        if (!templates.length) return null;

        const i = (Math.random() * (templates.length - 1)).toFixed(0) as unknown as number;
        const temp = templates[i];
        return temp || templates[0];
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
        setTemps(templates.filter(p => !!p));

        // const tarTheme: any = ThemeColors.find(p => p.name == theme);
        // setColors(tarTheme.colors)
        // setFonts(tarTheme.fonts)
    }
    const randomGenerate = () => {
        // const templates = slideData.map((item, index) => {
        //     return randomTemp(item.type);
        // })
        // setTemps(templates);
        init(slideData);
    }
    const onSelectSlide = async (slide: Slide, index: number) => {
        if (openTempWin) {
            console.log('====')
            // setOpenTempWin(false);
            return;
        }
        console.log('++++')
        const selectedSlide = slideData[index];
        setSelectedSlide(selectedSlide);
        setSelectedSlideIndex(index);
        setLoading(true);
        setOpenTempWin(true);
        const ts = getSlideTemplate(selectedSlide.type, isAddImage);
        const pages = await Promise.all(ts.map(async (temp: any, i: number) => {
            try {
                const render = temp.render;
                if (temp.image && temp.imageRatio) {
                    const img = selectedSlide.image[0];
                    const imgRatio = temp.imageRatio;
                    // 按imgRatio比例裁剪img
                    const tarImage = await corpImageByRatio(img.src, imgRatio, null, 'cover');
                    selectedSlide.image[0].src = tarImage;
                }
                const result = await render(selectedSlide, {
                    colors: colors,
                    fonts: fonts.web
                });
                return result;
            } catch (error) {
                return null;
            }
        }));
        const slideTemps = pages.filter(p => !!p);
        setSlideTemps(slideTemps);
        setOpenTempWin(true);
        setLoading(false);

        // setPreview({
        //     title: selectedSlide.title,
        //     component: (
        //         <PPTPreview
        //             key={selectedSlide.title}
        //             onSelectSlide={onSelectSlideTemp.bind(null, selectedSlide, index)}
        //             slides={slideTemps}
        //         />
        //     )
        // })
    }
    const onSelectElement = (element: SlideElement, slideIndex: number, elementIndex: number) => {
        if (openImageWin) {
            setOpenImageWin(false);
            return;
        }
        // console.log(element, slideIndex, elementIndex)
        const selectedSlide = slideData[slideIndex];
        setSelectedSlide(selectedSlide);
        setSelectedElement(element);
        setSelectedSlideIndex(slideIndex);
        setSelectedSlideElementIndex(elementIndex);
        const imgIndex = pages[slideIndex].elements.filter(p => p.type == 'image').findIndex(p => p.src == element.src);
        setImageIndex(imgIndex);

        setOpenImageWin(true);
        // setTimeout(() => {
        //     setPreview({
        //         title: selectedSlide?.title,
        //         // className: 'w-[500px] flex-initial',
        //         component: (
        //             <ImageSelectorPanel
        //                 title={selectedSlide?.title}
        //                 images={slideImages}
        //                 aspect={temps[slideIndex]?.imageRatio}
        //                 onSelect={onSelectImage.bind(null, slideIndex, imgIndex)}
        //             />
        //         )
        //     })
        // }, 100)

    }
    const onInsertSlide = async (slide: Slide, index: number) => {
        console.log(slide)
        if (platform == 'office') {
            await slideApi.generatePresentation({
                slides: [slide],
                theme: {
                    colors: colors,
                    fonts: fonts
                },
                metadata: metadata
            });
        } else if (platform == 'google') {
            await slideApi.generateSlide([slide]);
        }
    }
    const onChangeTemplate = (slide: any, index: number) => {

        onSelectSlide(slide, index);
    }
    const onSelectImage = async (image: string,) => {
        let tarImage = slideData[selectedSlideIndex].image[imageIndex];
        if (!tarImage) {
            slideData[selectedSlideIndex].image[imageIndex] = { src: image, width: 'auto', height: 'auto' };
            tarImage = slideData[selectedSlideIndex].image[imageIndex];
        };
        tarImage.src = 'loading';
        setSlideData([...slideData])
        // setOpenImageWin(false);

        // await generate();
        // const imgBase64 = await proxyImage(image);
        renderSlide(slideData, temps, colors, fonts);
        setTimeout(async () => {
            const img = await getImgSize(image)
            tarImage.width = img.width;
            tarImage.height = img.height;
            tarImage.src = image;
            setSlideData([...slideData])
            renderSlide(slideData, temps, colors, fonts);
            setOpenImageWin(false);
        }, 100)


    }

    const onThemeSelect = (theme: any, font: any) => {
        setTheme(theme.name);
        setColors(theme);
        setFonts(font);
        renderSlide(slideData, temps, theme, font);
    }
    const onSelectSlideTemp = (slide: any, index: number) => {
        // console.log(selectedSlide, selectedSlideIndex, slide, index)
        setOpenTempWin(false);

        const ts = getSlideTemplate(selectedSlide.type, isAddImage);
        temps[selectedSlideIndex] = ts[index];
        setTemps([...temps])
        renderSlide(slideData, temps, colors, fonts);
    }
    const renderSlide = async (slideData: ISlideItem[], temps: ITemplate[], colors: any, fonts: any) => {
        const pages = await Promise.all(temps.map(async (temp: any, index: number) => {
            try {
                const option = tempOptions[index] || {}
                const render = temp.render;
                const result = await render(slideData[index], {
                    colors: colors,
                    fonts: fonts.web,
                    ...option
                });
                return result;
            } catch (error) {
                return null;
            }
        }));
        setPages(pages.filter(p => !!p));
    }

    const init = async (slideData: ISlideItem[]) => {
        const templates = slideData.map((item, index) => {
            return randomTemp(item.type);
        })
        // console.log(templates)
        const temps = templates.filter(p => !!p);
        const pages = await Promise.all(temps.map(async (temp: any, index: number) => {
            try {
                const option = tempOptions[index] || {}
                const render = temp.render;
                if (temp.image && temp.imageRatio) {
                    const img = slideData[index].image[0];
                    const imgRatio = temp.imageRatio;
                    // 按imgRatio比例裁剪img
                    const tarImage = await corpImageByRatio(img.src, imgRatio, null, 'cover');
                    slideData[index].image[0].src = tarImage;
                }
                const result = await render(slideData[index], {
                    colors: colors,
                    fonts: fonts.web,
                    ...option
                });
                return result;
            } catch (error) {
                return null;
            }
        }));
        setTemps(temps);
        setPages(pages.filter(p => !!p));
    }

    useEffect(() => {
        init(defaultSlideData);
    }, [defaultSlideData])

    useEffect(() => {
        setSlideData(defaultSlideData)
        setTimeout(() => {
            slidesRef.current.scrollTop = slidesRef.current.scrollHeight;
        }, 1000)
    }, [defaultSlideData])

    return (
        <div className={cn(
            "flex flex-row w-full overflow-auto rounded-sm",
            docType == 'chat' ? " h-full" : " h-auto"
        )}>
            <div className='flex flex-1 flex-col items-center overflow-hidden'>
                <div className='flex-1 overflow-auto p-2 scroll-smooth' ref={slidesRef}>
                    <CardPPTRender
                        onInsert={onInsertSlide}
                        onSelectElement={onSelectElement}
                        onChangeTemplate={onChangeTemplate}
                        slides={pages}
                    />

                    {status === 'generating' && (
                        <div className=' h-20 flex justify-center items-center'>
                            <Loading className='h-8' />
                        </div>
                    )}
                </div>
                <div className='p-2 w-full'>
                    {/* <ThemeSelector value={theme} onChange={onThemeChange} /> */}
                    {/* <h2 className="font-bold mt-2 text-gray-800">
                    Crop Image
                </h2>
                <div className="flex items-center space-x-2">
                    <Switch id="airplane-mode" />
                </div> */}
                    <div className='flex flex-row space-x-1 mt-2 '>
                        {
                            docType == 'slide' && (
                                <Button icon={FileOutput} variant='outline' onClick={insert}>
                                    {t('common.insert')}
                                </Button>
                            )
                        }
                        {
                            platform !== 'office' && (
                                <Button icon={Download} variant='outline' className='sm:w-auto' onClick={download}>
                                    {t('common.download')}
                                </Button>
                            )
                        }
                        <Button icon={Palette} variant='outline' onClick={() => {
                            setOpenThemeSelector(true)
                        }}>
                            {t('common.theme')}
                        </Button>
                        <Button icon={LayoutDashboard} variant='outline' className='sm:w-auto' onClick={randomGenerate}>
                            {t('common.random_layout')}
                        </Button>
                    </div>
                </div>
            </div>

            {/* {
                docType == 'chat' && openImageWin && (
                    <ImageSelectorPanel
                        title={selectedSlide?.title}
                        images={slideImages}
                        aspect={temps[selectedSlideIndex]?.imageRatio}
                        onSelect={onSelectImage.bind(null, selectedSlideIndex, imageIndex)}
                    />
                )
            } */}

            <Sheet open={openTempWin} onOpenChange={(open) => {
                if (!open) {
                    setOpenTempWin(false)
                }
            }}>
                {/* <SheetTrigger>Open</SheetTrigger> */}
                <SheetContent side={docType == 'chat' ? 'right' : 'bottom'} className='bg-opacity-0'>
                    <SheetHeader>
                        <SheetTitle>
                            {selectedSlide?.title}
                        </SheetTitle>
                    </SheetHeader>
                    <div className={cn(
                        'overflow-auto p-2',
                        docType == 'chat' ? 'h-full' : 'h-[300px]'
                    )}>

                        {
                            loading && (
                                <div className='mt-10'>
                                    <Loading className='h-8' />
                                </div>
                            )
                        }
                        {
                            !loading && (
                                <PPTPreview
                                    onSelectSlide={onSelectSlideTemp}
                                    slides={slideTemps}
                                />
                            )
                        }
                    </div>
                </SheetContent>
            </Sheet>

            <ImageSelector
                title={selectedSlide?.title}
                images={slideImages}
                aspect={temps[selectedSlideIndex]?.imageRatio}
                onSelect={onSelectImage}
                open={openImageWin}
                onClose={() => {
                    setOpenImageWin(false)
                }}
            />

            <ThemeSelect
                sample={{
                    title: (selectedSlide || defaultSlideData[0])?.title,
                    body: (selectedSlide || defaultSlideData[0])?.text
                }}
                open={openThemeSelector}
                onClose={() => {
                    setOpenThemeSelector(false)
                }}
                onChange={onThemeSelect}
            />

        </div>
    );
};

interface SlideRenderProps {
    theme?: string;
    slideData: ISlideItem[];
    slideImages: { title: string, images: string[] }[];
    metadata: Metadata;
    status: 'generating' | 'done';
}

export default SlideRender;

// export default function SlideRender(props: SlideRenderProps) {
//     const { slideData, slideImages, metadata, theme, } = props;

//     return (
//         <SlideProvider
//             slideData={slideData}
//             slideImages={slideImages}
//             metadata={metadata}
//             theme={theme}
//         >
//             <PPTRender />
//         </SlideProvider>
//     )
// }

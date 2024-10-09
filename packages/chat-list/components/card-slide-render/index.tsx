import React, { useEffect, useRef, useState } from 'react';
import CardPPTRender from 'chat-list/components/card-ppt-render'
import PPTPreview from 'chat-list/components/card-ppt-render/preview'

import Button from 'chat-list/components/button';
import { generatePPT } from 'chat-list/service/slide';
import { getTemplate } from './templates'
// import sample from './data/sample.json';
import ThemeSelector, { ThemeItem } from './theme-selector'
import { ISlideItem, Metadata, Slide, SlideElement, Theme } from 'chat-list/types/api/slide';
import slideApi from '@api/slide';
// import { SlideContext, SlideProvider } from './context'
import { useTranslation } from 'react-i18next';
import {
    Sheet,
    SheetContent,
    SheetHeader,
    SheetTitle,
} from "chat-list/components/ui/sheet"
import { getImgSize } from 'chat-list/utils';
import useChatState from 'chat-list/hook/useChatState';
import { cn } from 'chat-list/lib/utils';
import Loading from '../loading';
import ImageSelector from './image-selector-v2';


// const width = 1276.8;
// const height = 720;



const SlideRender = (props: SlideRenderProps) => {
    const { slideData: defaultSlideData, metadata, theme: defaultTheme, slideImages = [], status } = props;// useContext(SlideContext);
    const { docType, platform } = useChatState();
    const [slideData, setSlideData] = useState(defaultSlideData);

    const [theme, setTheme] = useState(defaultTheme);
    const [colors, setColors] = useState<any>(null);
    const [pages, setPages] = useState<Slide[]>([]);
    const [temps, setTemps] = useState([]);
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
    const [openImageWin, setOpenImageWin] = useState(false)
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
        console.log(theme)
        setTheme(theme.name)
        setColors(theme.colors)
        setFonts(theme.fonts)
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
        const templates = getTemplate(type, isAddImage);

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
        const templates = slideData.map((item, index) => {
            return randomTemp(item.type);
        })
        setTemps(templates);
    }
    const onSelectSlide = async (slide: Slide, index: number) => {
        setSelectedSlide(slideData[index]);
        setLoading(true);
        setOpenTempWin(true);
        const ts = getTemplate(slideData[index].type, isAddImage);
        const pages = await Promise.all(ts.map(async (temp: any, i: number) => {
            try {
                const result = await temp(slideData[index], {
                    colors: colors,
                    fonts: fonts.web
                });
                return result;
            } catch (error) {
                return null;
            }
        }));
        setSlideTemps(pages.filter(p => !!p));
        // setOpenTempWin(true);
        setLoading(false);
    }
    const onSelectElement = (element: SlideElement, slideIndex: number, elementIndex: number) => {
        console.log(element, slideIndex, elementIndex)
        setSelectedElement(element);
        setSelectedSlideIndex(slideIndex);
        setSelectedSlideElementIndex(elementIndex);
        const imgIndex = pages[slideIndex].elements.filter(p => p.type == 'image').findIndex(p => p.src == element.src);
        setImageIndex(imgIndex);
        setOpenImageWin(true);
    }
    const onSelectImage = async (image: string) => {
        let tarImage = slideData[selectedSlideIndex].image[imageIndex];
        if (!tarImage) {
            slideData[selectedSlideIndex].image[imageIndex] = { src: image, width: 'auto', height: 'auto' };
            tarImage = slideData[selectedSlideIndex].image[imageIndex];
        };
        tarImage.src = 'loading';
        setSlideData([...slideData])
        setOpenImageWin(false);

        await generate();
        // const imgBase64 = await proxyImage(image);
        const img = await getImgSize(image)
        tarImage.width = img.width;
        tarImage.height = img.height;
        tarImage.src = image;
        setSlideData([...slideData])

        generate();
    }
    const onSelectSlideTemp = (slide: Slide, index: number) => {
        setOpenTempWin(false);
        const ts = getTemplate(selectedSlide.type, isAddImage);
        temps[slideData.indexOf(selectedSlide)] = ts[index];
        setTemps([...temps])
    }

    useEffect(() => {
        generate();
        // slidesRef.current.scrollTop = slidesRef.current.scrollHeight;

    }, [slideData])

    const init = async () => {
        if (!temps || temps.length == 0) {
            return;
        }
        const pages = await Promise.all(temps.map(async (temp: any, index: number) => {
            try {
                const option = tempOptions[index] || {}
                const result = await temp(slideData[index], {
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
    useEffect(() => {
        init();
    }, [colors, fonts, temps])

    useEffect(() => {
        setSlideData(defaultSlideData)
        setTimeout(() => {
            slidesRef.current.scrollTop = slidesRef.current.scrollHeight;
        }, 1000)
    }, [defaultSlideData])

    return (
        <div className={cn(
            "flex flex-col w-full overflow-auto rounded-sm ",
            docType == 'chat' ? " h-full" : " h-auto"
        )}>
            <div className='flex-1 overflow-auto p-2 scroll-smooth' ref={slidesRef}>
                <CardPPTRender
                    onSelectSlide={onSelectSlide}
                    onSelectElement={onSelectElement}
                    slides={pages}
                />

                {status === 'generating' && (
                    <div className=' h-20 flex justify-center items-center'>
                        <Loading className='h-8' />
                    </div>
                )}
            </div>
            <Sheet open={openTempWin} onOpenChange={() => {
                setOpenTempWin(false)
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
            {/* <Sheet open={openImageWin} onOpenChange={() => {
                setOpenImageWin(false)
            }}>
                <SheetContent side={docType == 'chat' ? 'right' : 'bottom'} className='bg-opacity-0'>
                    <SheetHeader>
                        <SheetTitle>
                            {selectedSlide?.title}
                        </SheetTitle>
                    </SheetHeader>
                    <div
                        className={cn(
                            'flex flex-col space-y-2 p-2 overflow-auto',
                            docType == 'chat' ? 'h-full' : 'h-[300px]'
                        )}

                    >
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
                                                        <img key={index} src={image} className='w-full object-contain rounded-[4px] cursor-pointer' onClick={onSelectImage.bind(null, image)} />
                                                    )
                                                })
                                            }
                                        </div>
                                    </div>
                                )
                            })
                        }
                    </div>
                </SheetContent>
            </Sheet> */}
            <ImageSelector
                title={selectedSlide?.title}
                images={slideImages}
                aspect={(selectedElement?.size?.width || 1) / (selectedElement?.size?.height || 1)}
                onSelect={onSelectImage}
                open={openImageWin}
                onClose={() => {
                    setOpenImageWin(false)
                }}
            />

            <div className='p-2'>
                <ThemeSelector value={theme} onChange={onThemeChange} />
                {/* <h2 className="font-bold mt-2 text-gray-800">
                    Crop Image
                </h2>
                <div className="flex items-center space-x-2">
                    <Switch id="airplane-mode" />
                </div> */}
                <div className='flex flex-row space-x-1 mt-2 '>
                    {
                        docType == 'slide' && (
                            <Button variant='outline' onClick={insert}>
                                {t('common.insert')}
                            </Button>
                        )
                    }
                    {
                        platform !== 'office' && (
                            <Button variant='outline' className='sm:w-auto' onClick={download}>
                                {t('common.download')}
                            </Button>
                        )
                    }
                    <Button variant='outline' className='sm:w-auto' onClick={randomGenerate}>
                        {t('common.random_layout')}
                    </Button>
                </div>
            </div>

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

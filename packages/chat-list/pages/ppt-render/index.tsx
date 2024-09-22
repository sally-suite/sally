import React, { useEffect, useState } from 'react';
import { isMobile } from 'chat-list/utils';
import CardPPTRender from 'chat-list/components/card-ppt-render'
import data from './data';
import { Presentation } from 'chat-list/types/api/slide';
import Button from 'chat-list/components/button';
import PPTEditor from './components/PPTEditor'
import { generatePPT } from './ppt';
import { templates } from './templates'
import sample from './data/sample.json';
import ColorSelector from './color-selector'
const App = () => {
    const [open, setOpen] = useState(false);
    const back = () => {
        window.location.href = '/';
    }

    const download = () => {
        const allSlides = templates.map((temp: any, index: number) => {
            const slides = sample.map((item) => {
                return temp(item)
            })
            return slides
        })
        generatePPT({
            slides: allSlides.flat(),
            theme: {
                colors: {
                    primary: '#004D40',
                    secondary: '#00695C',
                },
                fonts: {
                    title: 'Arial',
                    body: 'Arial',
                },
            },
            metadata: {
                title: '量子力学基础：定态问题',
                subject: '量子力学',
                author: '量子物理学教授',
                company: '某大学物理系',
            },
        });

    }

    useEffect(() => {
        const loading = document.getElementById('loading');
        if (loading) {
            loading.remove();
        }
    }, []);

    return (
        <div className="flex flex-col h-screen w-full overflow-auto">
            <div>
                <Button onClick={download}>
                    下载
                </Button>
            </div>

            {/* <PPTEditor /> */}
            <ColorSelector />
            {
                templates.map((temp: any, index: number) => {
                    const slides = sample.map((item) => {
                        return temp(item)
                    })
                    console.log(slides)
                    return (
                        <CardPPTRender presentation={{ slides }} key={index} />
                    )
                })
            }
        </div>
    );
};

export default App;

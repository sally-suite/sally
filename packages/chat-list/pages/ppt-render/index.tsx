import React, { useEffect, useState } from 'react';
import { isMobile } from 'chat-list/utils';
import CardPPTRender from 'chat-list/components/card-ppt-render'
import data from './data';
import { Presentation } from 'chat-list/types/api/slide';
import Button from 'chat-list/components/button';
import { generatePPT } from './ppt'
const mobile = isMobile();
const App = () => {
    const [open, setOpen] = useState(false);
    const back = () => {
        window.location.href = '/';
    }

    const download = () => {
        generatePPT(data as Presentation);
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
            <CardPPTRender presentation={data as Presentation} />
        </div>
    );
};

export default App;

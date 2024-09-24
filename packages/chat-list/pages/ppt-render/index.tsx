import React, { useEffect, useRef, useState } from 'react';
import CardPPTRender from 'chat-list/components/card-ppt-render'
import Button from 'chat-list/components/button';
import { generatePPT } from './ppt';
import { templates, covers, ends, slides, catalogs } from './templates'
import sample from './data/sample.json';
import ThemeColors from './data/color.json'
import ThemeSelector, { ThemeItem } from './theme-selector'
import { ISlideItem } from 'chat-list/types/api/slide';
import CardSlideRender from 'chat-list/components/card-slide-render'
const width = 1276.8;
const height = 720;



const PPTRender = () => {

    return (
        <div className="flex flex-col h-screen w-full overflow-auto">
            <CardSlideRender slideData={sample} metadata={{
                title: '李小龙',
                author: '张三',
                subject: '数学',
                company: '北京智谱华章'
            }} />
        </div>
    );
};

export default PPTRender;

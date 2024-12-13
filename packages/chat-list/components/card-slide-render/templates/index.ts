import temp1 from './temp1'
import temp2 from './temp2'
import temp3 from './temp3'
import temp4 from './temp4'
import temp5 from './temp5'
import temp6 from './temp6'
import temp7 from './temp7'
import temp8 from './temp8'
import temp9 from './temp9'

import cover1 from './cover1'
import cover2 from './cover2'
import cover3 from './cover3'
import catelog1 from './catelog1'
import catelog2 from './catelog2'
import overview from './overview'
import end from './end'
import { ISlideItem, Slide, Theme } from 'chat-list/types/api/slide'

export const templates = [cover1, catelog1, temp1, temp2, temp3, end]

export const covers = [cover1, cover2, cover3];

export const catalogs = [catelog1, catelog2];

export const ends = [end, end];

// export const slides = [temp1, temp2, temp3, temp4, temp5, temp6, temp7, temp8, temp9];
export const slides = [temp1, temp2, temp3, temp4, temp5, temp6, temp7, temp8, temp9];

export const overviews = [overview, overview];

export const getTemplate = (type: string, addImage: boolean) => {
    switch (type) {
        case 'cover':
            return covers.filter(p => addImage ? true : p.image == addImage).map(p => p.render);
        case 'catalog':
            return catalogs.filter(p => addImage ? true : p.image == addImage).map(p => p.render);
        case 'end':
            return ends.filter(p => addImage ? true : p.image == addImage).map(p => p.render);
        case 'slide':
            return slides.filter(p => addImage ? true : p.image == addImage).map(p => p.render);
        case 'overview':
            return overviews.filter(p => addImage ? true : p.image == addImage).map(p => p.render);
        default:
            return slides.filter(p => addImage ? true : p.image == addImage).map(p => p.render);
    }
}


export const getSlideTemplate = (type: string, addImage: boolean): ITemplate[] => {
    switch (type) {
        case 'cover':
            return covers.filter(p => addImage ? true : p.image == addImage)
        case 'catalog':
            return catalogs.filter(p => addImage ? true : p.image == addImage)
        case 'end':
            return ends.filter(p => addImage ? true : p.image == addImage)
        case 'slide':
            return slides.filter(p => addImage ? true : p.image == addImage)
        case 'overview':
            return overviews.filter(p => addImage ? true : p.image == addImage)
        default:
            return slides.filter(p => addImage ? true : p.image == addImage)
    }
}

export interface ITemplate {
    render: (slideItem: ISlideItem, theme: Theme) => Promise<Slide>,
    name: string,
    image?: boolean,
    imageRatio?: number
}
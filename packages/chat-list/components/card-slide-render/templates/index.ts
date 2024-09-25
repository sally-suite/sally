import temp1 from './temp1'
import temp2 from './temp2'
import temp3 from './temp3'
import temp4 from './temp4'
import cover1 from './cover1'
import cover2 from './cover2'
import catelog1 from './catelog1'
import catelog2 from './catelog2'
import overview from './overview'
import end from './end'

export const templates = [cover1, catelog1, temp1, temp2, temp3, end]

export const covers = [cover1, cover2];

export const catalogs = [catelog1, catelog2];

export const ends = [end, end, end, end];

export const slides = [temp1, temp2, temp3, temp4];

export const overviews = [overview, overview, overview, overview];

export const getTemplate = (type: string) => {
    switch (type) {
        case 'cover':
            return covers
        case 'catalog':
            return catalogs
        case 'end':
            return ends
        case 'slide':
            return slides
        case 'overview':
            return overviews
        default:
            return slides
    }
}
import userApi from '@api/user';
import { ISlideItem, Metadata } from 'chat-list/types/api/slide';

import React, { createContext, useCallback, useEffect, useLayoutEffect, useState } from 'react';


interface ISlideContextState {
  slideData: ISlideItem[];
  slideImages: { title: string, images: string[] }[]
  metadata: Metadata;
  theme: string;
}

interface ISlideProviderProps {
  children: React.ReactNode;
  slideData: ISlideItem[];
  slideImages: { title: string, images: string[] }[];
  metadata: Metadata;
  theme: string;
}

const SlideContext = createContext<ISlideContextState>(null);

const SlideProvider = ({ children, slideData, slideImages, metadata, theme: defaultTheme }: ISlideProviderProps) => {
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
  return (
    <SlideContext.Provider value={{
      slideData,
      slideImages,
      metadata,
      theme
    }}>
      {children}
    </SlideContext.Provider>
  );
};

export { SlideContext, SlideProvider };

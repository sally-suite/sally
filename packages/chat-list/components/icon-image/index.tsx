import React from 'react'
export interface IconImageProps {
    src: string;
    alt?: string;
    className?: string;
}
export default function IconImage(props: IconImageProps) {
    const { src, alt, className } = props;
    return (
        <img src={src} alt={alt} className={className} />
    )
}

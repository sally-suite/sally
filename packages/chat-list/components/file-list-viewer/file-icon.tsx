import React from 'react';

const TYPE_COLORS: Record<string, string> = {
    doc: '#2B579A', docx: '#2B579A', rtf: '#2B579A', odt: '#2B579A', pages: '#2B579A',
    xls: '#217346', xlsx: '#217346', csv: '#217346', tsv: '#217346', ods: '#217346', numbers: '#217346',
    ppt: '#D24726', pptx: '#D24726', odp: '#D24726', keynote: '#D24726',
    pdf: '#D93025',
    md: '#087EA4', markdown: '#087EA4', mdx: '#087EA4',
    txt: '#8E9AA5', log: '#8E9AA5', ini: '#8E9AA5', cfg: '#8E9AA5', conf: '#8E9AA5', text: '#8E9AA5',
    jpg: '#9C4DCC', jpeg: '#9C4DCC', png: '#9C4DCC', gif: '#9C4DCC', svg: '#9C4DCC',
    webp: '#9C4DCC', bmp: '#9C4DCC', ico: '#9C4DCC', tiff: '#9C4DCC', heic: '#9C4DCC',
    raw: '#9C4DCC', cr2: '#9C4DCC', nef: '#9C4DCC', heif: '#9C4DCC', avif: '#9C4DCC', eps: '#9C4DCC',
    js: '#3B82C4', jsx: '#3B82C4', ts: '#3178C6', tsx: '#3178C6', py: '#3776AB',
    java: '#E76F00', c: '#555555', cpp: '#00599C', h: '#555555', hpp: '#00599C',
    go: '#00ADD8', rs: '#DEA584', rb: '#CC342D', php: '#777BB4', swift: '#F05138',
    kt: '#7F52FF', scala: '#DC322F', vue: '#42B883', svelte: '#FF3E00',
    html: '#E44D26', css: '#2965F1', scss: '#CD6799', less: '#2B5E8E',
    json: '#8CA01D', xml: '#0060AC', yaml: '#CB171E', yml: '#CB171E', toml: '#9C4121',
    sh: '#4EAA25', bash: '#4EAA25', zsh: '#4EAA25', ps1: '#012456', bat: '#519aba', sql: '#DD6B20',
    mp4: '#E4573D', avi: '#E4573D', mkv: '#E4573D', mov: '#E4573D', webm: '#E4573D',
    mp3: '#E8A33D', wav: '#E8A33D', flac: '#E8A33D', ogg: '#E8A33D', m4a: '#E8A33D',
    zip: '#C9A227', rar: '#C9A227', '7z': '#C9A227', tar: '#C9A227', gz: '#C9A227', bz2: '#C9A227', xz: '#C9A227',
    ttf: '#5B6ABF', otf: '#5B6ABF', woff: '#5B6ABF', woff2: '#5B6ABF', eot: '#5B6ABF',
};

const DEFAULT_COLOR = '#7C8794';

export function getFileExtensionColor(filename: string): string {
    const ext = filename.split('.').pop()?.toLowerCase() || '';
    return TYPE_COLORS[ext] || DEFAULT_COLOR;
}

interface FileIconProps {
    filename: string;
    className?: string;
}

export function FileIcon({ filename, className }: FileIconProps) {
    const ext = (filename.split('.').pop() || '').toUpperCase();
    const color = getFileExtensionColor(filename);
    const fontSize = ext.length <= 3 ? 10 : ext.length === 4 ? 8 : 7;

    return (
        <svg
            viewBox="0 0 28 28"
            fill="none"
            aria-hidden="true"
            className={className || "h-4 w-4 flex-shrink-0"}
        >
            <path
                d="M7 2.5 H15.5 L22.5 9.5 V24 A1.5 1.5 0 0 1 21 25.5 H7 A1.5 1.5 0 0 1 5.5 24 V4 A1.5 1.5 0 0 1 7 2.5 Z"
                fill="#FDFDFD"
                stroke="#B9C0C7"
                strokeWidth="1"
            />
            <path
                d="M15.5 2.5 V8 A1.5 1.5 0 0 0 17 9.5 H22.5 Z"
                fill="#E4E8EC"
                stroke="#B9C0C7"
                strokeWidth="1"
                strokeLinejoin="round"
            />
            <rect x="8.5" y="12.5" width="9" height="1.2" rx="0.6" fill="#D5DADF" />
            <rect x="8.5" y="15.5" width="6" height="1.2" rx="0.6" fill="#D5DADF" />
            <rect x="1" y="15" width="26" height="12" rx="2" fill={color} />
            <text
                x="14"
                y="21.3"
                textAnchor="middle"
                dominantBaseline="middle"
                fill="#FFFFFF"
                fontFamily="ui-sans-serif, system-ui, -apple-system, sans-serif"
                fontWeight="700"
                fontSize={fontSize}
                letterSpacing="0.2"
            >
                {ext}
            </text>
        </svg>
    );
}

export default FileIcon;

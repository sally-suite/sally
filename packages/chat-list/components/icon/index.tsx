/* eslint-disable react/react-in-jsx-scope */
import React from 'react';
import { SVGProps } from 'react';
import './svg-icons-register';
interface IProps {
  width?: number;
  height?: number;
  name: string;
  prefix?: string;
}

const SvgIcon: React.FC<SVGProps<SVGSVGElement> & IProps> = ({
  name,
  width,
  height,
  prefix = 'icon',
  ...props
}) => {
  const symbolId = `#${prefix}-${name}`;

  return (
    <svg
      {...props}
      aria-hidden="true"
      style={{
        width: width || '2em',
        height: height || '2em',
        verticalAlign: '-0.15em',
        fill: 'currentColor',
        overflow: 'hidden',
        ...props.style,
      }}
    >
      <use xlinkHref={symbolId} />
    </svg>
  );
};

export default SvgIcon;

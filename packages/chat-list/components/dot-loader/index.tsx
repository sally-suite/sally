import React from 'react'

export default function DotLoader({ width = 4 }: { width: number }) {
  return (
    <div className="dots-loader">
      <div style={{ width: `${width}px`, height: `${width}px` }}></div>
      <div style={{ width: `${width}px`, height: `${width}px` }}></div>
      <div style={{ width: `${width}px`, height: `${width}px` }}></div>
    </div>
  )
}

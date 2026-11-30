import { memo } from 'react'
import { renderTex } from './tex'

interface Props {
  children: string
  display?: boolean
  className?: string
  style?: React.CSSProperties
}

/** Inline or display KaTeX. Rendered to a string, so it is cheap to re-render with live values. */
export const Tex = memo(function Tex({ children, display = false, className, style }: Props) {
  return (
    <span
      className={className}
      style={style}
      dangerouslySetInnerHTML={{ __html: renderTex(children, display) }}
    />
  )
})

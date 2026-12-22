// A description with the brand and part number marked, like a highlighter pen.
export default function HighlightedText({ text, answer }) {
  // The API counts whole characters, so split the same way (emoji count as one).
  const characters = Array.from(text)
  const marks = [
    { span: answer?.brand_span, kind: 'brand', title: 'Brand' },
    { span: answer?.part_span, kind: 'part', title: 'Part number' },
  ]
    .filter((mark) => mark.span)
    .sort((a, b) => a.span[0] - b.span[0])

  const pieces = []
  let position = 0
  for (const { span, kind, title } of marks) {
    pieces.push(characters.slice(position, span[0]).join(''))
    pieces.push(
      <mark key={kind} className={`marker marker-${kind}`} title={title}>
        {characters.slice(span[0], span[1]).join('')}
      </mark>,
    )
    position = span[1]
  }
  pieces.push(characters.slice(position).join(''))

  return <span>{pieces}</span>
}

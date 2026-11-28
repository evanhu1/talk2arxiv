import { createContext, useContext } from 'react'
import type { Element, ElementContent, Root, RootContent } from 'hast'

// Maps a section number as the paper prints it ("3.3.3", "A", "A.2") to the
// ID of its <section> element in the reader.
export type SectionIndex = ReadonlyMap<string, string>

interface SectionLinks {
  index: SectionIndex
  go: (id: string) => void
}

// The paper page provides this so that chat answers can link to sections.
export const SectionLinksContext = createContext<SectionLinks | null>(null)
export const useSectionLinks = () => useContext(SectionLinksContext)

const NUMBER = String.raw`(?:\d+|[A-Z])(?:\.\d+)*(?!\w|\.\d)`
const LABEL = new RegExp(`^${NUMBER}$`)

// LaTeXML headings: <section id="S3.SS3.SSS3"><h4 class="ltx_title"><span class="ltx_tag">3.3.3 </span>.
// Appendices print "Appendix A". bioRxiv sections have no numbers.
export function buildSectionIndex(root: HTMLElement): Map<string, string> {
  const index = new Map<string, string>()
  const tags = '.ltx_tag_section, .ltx_tag_subsection, .ltx_tag_subsubsection, .ltx_tag_appendix'
  for (const tag of root.querySelectorAll<HTMLElement>(`section > .ltx_title > :is(${tags})`)) {
    const label = sectionLabel(tag.textContent ?? '')
    const section = tag.parentElement!.parentElement!
    if (label && section.id && !index.has(label)) index.set(label, section.id)
  }
  return index
}

export function sectionLabel(tag: string): string | null {
  const label = tag.replace(/^\s*(?:appendix|section)\s+/i, '').trim().replace(/[.:]$/, '')
  return LABEL.test(label) ? label : null
}

export type Piece = string | { text: string; id: string }

const KEYWORD = String.raw`(?:[Ss]ections?|[Ss]ecs?\.|§§?|[Aa]ppendix|[Aa]ppendices|[Aa]pps?\.)`
const JOIN = String.raw`(?:\s*,\s*(?:and\s+|or\s+)?|\s+and\s+|\s+or\s+|\s*&\s*|\s*[–—-]\s*|\s+to\s+)`
// "Section 3.3.3", "Sections 2.1 and 4", "§3–5", "Appendix B.2".
const REFERENCE = new RegExp(String.raw`(?<!\w)(${KEYWORD}\s?)(${NUMBER}(?:${JOIN}${NUMBER})*)`, 'g')
const NUMBERS = new RegExp(NUMBER, 'g')

// Splits text into plain strings and links to the paper's sections. The first
// link of a reference spans its keyword too, so "Section 3.3.3" is one link.
// Numbers the paper does not have stay plain text.
export function linkSections(text: string, index: SectionIndex): Piece[] {
  const pieces: Piece[] = []
  let last = 0
  const plain = (end: number) => {
    if (end > last) pieces.push(text.slice(last, end))
    last = end
  }
  for (const match of text.matchAll(REFERENCE)) {
    const numbersStart = match.index + match[1].length
    for (const number of match[2].matchAll(NUMBERS)) {
      const id = index.get(number[0])
      if (!id) continue
      const start = numbersStart + number.index
      const end = start + number[0].length
      plain(number.index === 0 ? match.index : start)
      pieces.push({ text: text.slice(last, end), id })
      last = end
    }
  }
  plain(text.length)
  return pieces
}

// Leave code, math, and existing links as they are.
const skips = (el: Element) => {
  if (['a', 'code', 'pre', 'svg', 'math'].includes(el.tagName)) return true
  const className = el.properties.className
  return Array.isArray(className) && className.some((name) => String(name).startsWith('katex'))
}

// A rehype plugin. Its option is the index of the open paper's sections.
export function rehypeSectionLinks(index: SectionIndex) {
  const walk = (node: Root | Element) => {
    node.children = node.children.flatMap((child: RootContent): RootContent[] => {
      if (child.type === 'element' && !skips(child)) walk(child)
      if (child.type !== 'text') return [child]
      return linkSections(child.value, index).map((piece): ElementContent =>
        typeof piece === 'string'
          ? { type: 'text', value: piece }
          : {
              type: 'element',
              tagName: 'a',
              properties: { href: `#${piece.id}`, dataSection: piece.id },
              children: [{ type: 'text', value: piece.text }],
            },
      )
    }) as typeof node.children
  }
  return (tree: Root) => {
    if (index.size) walk(tree)
  }
}

// Scrolls the reader to a section, then briefly marks its heading. The mark
// waits for a smooth scroll to end, so that the reader sees it.
export function scrollToSection(section: HTMLElement, scroller: HTMLElement | null) {
  const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches
  const startTop = scroller?.scrollTop
  section.scrollIntoView({ behavior: reduceMotion ? 'auto' : 'smooth', block: 'start' })
  const heading = section.querySelector<HTMLElement>(':scope > .ltx_title')
  if (!heading || reduceMotion) return

  let done = false
  const flash = () => {
    if (done) return
    done = true
    heading.classList.remove('section-flash')
    void heading.offsetWidth // Restart the animation on a second click.
    heading.classList.add('section-flash')
    heading.addEventListener('animationend', () => heading.classList.remove('section-flash'), { once: true })
  }
  if (scroller && 'onscrollend' in window) scroller.addEventListener('scrollend', flash, { once: true })
  else setTimeout(flash, 600)
  // A section already in view does not scroll, so no scrollend comes.
  setTimeout(() => {
    if (scroller?.scrollTop === startTop) flash()
  }, 100)
}

import { describe, expect, it } from 'vitest'
import { linkSections, sectionLabel } from './sectionLinks'

const index = new Map([
  ['3', 'S3'],
  ['3.3', 'S3.SS3'],
  ['3.3.3', 'S3.SS3.SSS3'],
  ['4', 'S4'],
  ['A', 'A1'],
  ['B.2', 'A2.SS2'],
])

describe('sectionLabel', () => {
  it('reads LaTeXML heading tags', () => {
    expect(sectionLabel('3.3.3 ')).toBe('3.3.3')
    expect(sectionLabel('Appendix A ')).toBe('A')
    expect(sectionLabel('B.2 ')).toBe('B.2')
    expect(sectionLabel('Figure 1:')).toBeNull()
  })
})

describe('linkSections', () => {
  it('links the keyword and the number together', () => {
    expect(linkSections('See Section 3.3.3 for details.', index)).toEqual([
      'See ',
      { text: 'Section 3.3.3', id: 'S3.SS3.SSS3' },
      ' for details.',
    ])
  })

  it('links each number in a list', () => {
    expect(linkSections('Sections 3.3 and 4 agree', index)).toEqual([
      { text: 'Sections 3.3', id: 'S3.SS3' },
      ' and ',
      { text: '4', id: 'S4' },
      ' agree',
    ])
  })

  it('reads short forms and appendices', () => {
    expect(linkSections('(§3, Sec. 4, Appendix B.2)', index)).toEqual([
      '(',
      { text: '§3', id: 'S3' },
      ', ',
      { text: 'Sec. 4', id: 'S4' },
      ', ',
      { text: 'Appendix B.2', id: 'A2.SS2' },
      ')',
    ])
  })

  it('leaves numbers the paper does not have as plain text', () => {
    expect(linkSections('Section 7.1 and Section 3.', index)).toEqual([
      'Section 7.1 and ',
      { text: 'Section 3', id: 'S3' },
      '.',
    ])
  })

  it('does not link a shorter part of a longer number', () => {
    expect(linkSections('Section 3.3.9 and Section 3x', index)).toEqual(['Section 3.3.9 and Section 3x'])
  })

  it('ignores words that only contain a capital letter', () => {
    expect(linkSections('Section And more', index)).toEqual(['Section And more'])
  })
})

import { readFileSync } from 'node:fs'

import { describe, expect, it } from 'vitest'

import { baseLaneId, clonedLaneIds, laneWithBaseId, siblingLaneId, withLaneIdsReplaced } from './laneIds'

interface ReplacementCase {
  name: string
  laneIds: Record<string, string>
  text: string
  expected: string
}

const replacementCases: ReplacementCase[] = JSON.parse(readFileSync('server/testdata/lane-ids.json', 'utf8'))

describe('lane ids per workflow (#471)', () => {
  it.each(replacementCases)('replaces lane ids in a prompt: $name', ({ text, laneIds, expected }) => {
    expect(withLaneIdsReplaced(text, new Map(Object.entries(laneIds)))).toBe(expected)
  })

  it('reads the base id and the sibling of a cloned id', () => {
    expect(['in-dev', 'in-dev--3f9a1c2e', 'in-dev--3F9A1C2E', 'in-dev--3f9a'].map(baseLaneId)).toEqual([
      'in-dev',
      'in-dev',
      'in-dev--3F9A1C2E',
      'in-dev--3f9a'
    ])
    expect(siblingLaneId('in-dev--3f9a1c2e', 'in-production')).toBe('in-production--3f9a1c2e')
    expect(siblingLaneId('in-dev', 'in-production')).toBe('in-production')
    expect(laneWithBaseId([{ id: 'in-development--3f9a1c2e' }, { id: 'in-dev--3f9a1c2e' }], 'in-dev')?.id).toBe('in-dev--3f9a1c2e')
  })

  it('gives all lanes one new suffix, keeps No status and gives a second lane with one base id a random id', () => {
    const clonedIds = clonedLaneIds(['unassigned', 'prd--3f9a1c2e', 'in-dev', 'prd'])
    const suffix = clonedIds.get('in-dev')!.slice('in-dev'.length)
    expect(suffix).toMatch(/^--[0-9a-f]{8}$/)
    expect([...clonedIds.keys()]).toEqual(['prd--3f9a1c2e', 'in-dev', 'prd'])
    expect(clonedIds.get('prd--3f9a1c2e')).toBe(`prd${suffix}`)
    expect(clonedIds.get('prd')).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-/)
  })
})

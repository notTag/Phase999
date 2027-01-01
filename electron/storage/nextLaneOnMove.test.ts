import path from 'node:path'
import { DatabaseSync } from 'node:sqlite'

import { describe, expect, it } from 'vitest'

import { DATABASE_FILE_NAME } from './stateRepository.js'
import { openStorage, queryRows, usesApi } from './testing/backends.js'
import { freshUserDataPath, stateWithBoard } from './testing/boards.js'

const [{ path: projectPath }] = stateWithBoard().snapshot.projects

const rulesTo = (laneId: string, rule = '') => JSON.stringify([{ rule, laneId }])
const spacedRulesTo = (laneId: string) => `[ { "rule" : " \\n\\t", "laneId" : "${laneId}" } ]`
const sqlText = (value: string | null) => (value === null ? 'NULL' : `'${value}'`)

const reopenedTickets = async (userDataPath: string) => {
  const state = await openStorage(userDataPath).getState()
  return state.boards![projectPath].tickets
}

const openBoard = async () => {
  const userDataPath = freshUserDataPath()
  const repository = openStorage(userDataPath)
  await repository.saveState(stateWithBoard())
  const sql = (statement: string) => queryRows(userDataPath, statement)
  const nextLaneOf = async (id: string) => {
    const [row] = await sql(`SELECT lane_id, move_to_lane_id, next_lane_rules_json FROM tickets WHERE id = '${id}'`)
    return { laneId: row.lane_id, pick: row.move_to_lane_id, rules: row.next_lane_rules_json }
  }
  const setNextLane = (id: string, pick: string | null, rules: string | null) =>
    sql(`UPDATE tickets SET move_to_lane_id = ${sqlText(pick)}, next_lane_rules_json = ${sqlText(rules)} WHERE id = '${id}'`)
  return { userDataPath, repository, sql, nextLaneOf, setNextLane }
}

describe('#368 a plain SQL move and the next lane', () => {
  it('clears a used pick and an unconditional rule', async () => {
    const { sql, nextLaneOf, setNextLane } = await openBoard()
    await setNextLane('ticket-a', 'prd', rulesTo('prd'))
    await sql("UPDATE tickets SET lane_id = 'prd' WHERE id = 'ticket-a'")
    expect(await nextLaneOf('ticket-a')).toEqual({ laneId: 'prd', pick: null, rules: null })
  })

  it('keeps both when the lane stays the same', async () => {
    const { sql, nextLaneOf, setNextLane } = await openBoard()
    await setNextLane('ticket-a', 'prd', rulesTo('prd'))
    await sql("UPDATE tickets SET lane_id = lane_id, title = 'Renamed' WHERE id = 'ticket-a'")
    expect(await nextLaneOf('ticket-a')).toEqual({ laneId: 'idea', pick: 'prd', rules: rulesTo('prd') })
  })

  it('keeps a different pick or target lane written by the same statement', async () => {
    const { sql, nextLaneOf, setNextLane } = await openBoard()
    await setNextLane('ticket-a', 'prd', rulesTo('prd'))
    await sql(`UPDATE tickets SET lane_id = 'prd', move_to_lane_id = 'done', next_lane_rules_json = '${rulesTo('done')}' WHERE id = 'ticket-a'`)
    expect(await nextLaneOf('ticket-a')).toEqual({ laneId: 'prd', pick: 'done', rules: rulesTo('done') })
  })

  it('clears a pick and a target lane the same statement repeats, whatever the JSON spacing', async () => {
    const { sql, nextLaneOf, setNextLane } = await openBoard()
    await setNextLane('ticket-a', 'done', spacedRulesTo('done'))
    await sql(`UPDATE tickets SET lane_id = 'prd', move_to_lane_id = 'done', next_lane_rules_json = '${rulesTo('done')}' WHERE id = 'ticket-a'`)
    expect(await nextLaneOf('ticket-a')).toEqual({ laneId: 'prd', pick: null, rules: null })
  })

  it.each([
    ['a conditional rule', rulesTo('prd', 'has UI')],
    ['several rules', '[{"rule":"","laneId":"prd"},{"rule":"","laneId":"done"}]'],
    ['an empty target', rulesTo('')],
    ['no rules', '[]'],
    ['an object', '{"rule":"","laneId":"prd"}'],
    ['a list of text', '["prd"]'],
    ['an empty text', ''],
    ['broken JSON', '[{broken'],
    ['a character Postgres cannot store', '[{"rule":"\\u0000","laneId":"prd"}]'],
    ['NULL', null]
  ])('moves the ticket and keeps %s', async (_name, rules) => {
    const { sql, nextLaneOf, setNextLane } = await openBoard()
    await setNextLane('ticket-a', 'prd', rules)
    await sql("UPDATE tickets SET lane_id = 'prd' WHERE id = 'ticket-a'")
    expect(await nextLaneOf('ticket-a')).toEqual({ laneId: 'prd', pick: null, rules })
  })

  it('handles each ticket of one statement on its own', async () => {
    const { sql, nextLaneOf, setNextLane } = await openBoard()
    await setNextLane('ticket-a', 'prd', rulesTo('prd', 'has UI'))
    await setNextLane('ticket-b', 'done', rulesTo('done'))
    await sql("UPDATE tickets SET lane_id = 'in-pr'")
    expect(await nextLaneOf('ticket-a')).toEqual({ laneId: 'in-pr', pick: null, rules: rulesTo('prd', 'has UI') })
    expect(await nextLaneOf('ticket-b')).toEqual({ laneId: 'in-pr', pick: null, rules: null })
  })

  it('returns the cleared pick when the app changes the lane', async () => {
    const { userDataPath, repository, setNextLane } = await openBoard()
    await setNextLane('ticket-a', 'prd', rulesTo('prd'))
    const moved = await repository.updateTicket('ticket-a', { laneId: 'done' })
    expect(moved.laneId).toBe('done')
    expect(moved.moveToLaneId).toBeUndefined()
    expect(moved.nextLaneRules).toBeUndefined()
    const stored = (await reopenedTickets(userDataPath)).find(({ id }) => id === 'ticket-a')
    expect(stored).toEqual(moved)
  })

  it('takes back the next lane when the app undoes a lane change', async () => {
    const { repository, nextLaneOf, setNextLane } = await openBoard()
    await setNextLane('ticket-a', 'prd', rulesTo('prd'))
    await repository.updateTicket('ticket-a', { laneId: 'done' })
    await repository.updateTicket('ticket-a', { laneId: 'idea', moveToLaneId: 'prd', nextLaneRules: [{ rule: '', laneId: 'prd' }] })
    expect(await nextLaneOf('ticket-a')).toEqual({ laneId: 'idea', pick: 'prd', rules: rulesTo('prd') })
  })
})

describe.skipIf(usesApi)('#368 upgrading a version 16 file', () => {
  it('clears next lanes the ticket has already left, once', async () => {
    const { userDataPath, sql, nextLaneOf, setNextLane } = await openBoard()
    await sql("UPDATE tickets SET lane_id = 'prd'")
    const downgrade = () => {
      const olderApp = new DatabaseSync(path.join(userDataPath, DATABASE_FILE_NAME))
      olderApp.exec('DROP TRIGGER tickets_next_lane_on_move; UPDATE schema_meta SET version = 16')
      olderApp.close()
    }

    await setNextLane('ticket-a', 'idea', rulesTo('idea'))
    await setNextLane('ticket-b', 'done', rulesTo('prd'))
    downgrade()
    await reopenedTickets(userDataPath)
    expect(await nextLaneOf('ticket-a')).toEqual({ laneId: 'prd', pick: null, rules: null })
    expect(await nextLaneOf('ticket-b')).toEqual({ laneId: 'prd', pick: 'done', rules: rulesTo('prd') })

    await setNextLane('ticket-a', 'idea', rulesTo('idea'))
    await reopenedTickets(userDataPath)
    expect(await nextLaneOf('ticket-a')).toEqual({ laneId: 'prd', pick: 'idea', rules: rulesTo('idea') })

    await setNextLane('ticket-a', 'done', '[{broken')
    await setNextLane('ticket-b', null, rulesTo('idea', 'is a bug'))
    downgrade()
    await reopenedTickets(userDataPath)
    expect(await nextLaneOf('ticket-a')).toEqual({ laneId: 'prd', pick: 'done', rules: '[{broken' })
    expect(await nextLaneOf('ticket-b')).toEqual({ laneId: 'prd', pick: null, rules: rulesTo('idea', 'is a bug') })
  })
})

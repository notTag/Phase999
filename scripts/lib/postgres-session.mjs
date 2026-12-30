import { SQL } from 'bun'

const database = new SQL(process.argv[2], { max: 1 })

for await (const line of console) {
  if (!line) continue
  const { id, sql } = JSON.parse(line)
  try {
    const rows = await database.unsafe(sql)
    console.log(JSON.stringify({ id, rows: [...rows] }))
  } catch (error) {
    console.log(JSON.stringify({ id, error: error.message }))
  }
}
await database.close()

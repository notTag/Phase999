import { SQL } from 'bun'

const [databaseUrl, statement] = process.argv.slice(2)
const database = new SQL(databaseUrl, { max: 1 })
const rows = await database.unsafe(statement)
await database.close()
console.log(JSON.stringify([...rows]))

import { onOneLine, silenceExperimentalWarnings } from './lib/script-output.mjs'
import './lib/typescript-resolver.mjs'

silenceExperimentalWarnings()
try {
  const { runTicketCommand, USAGE, userDataPathFrom } = await import('./lib/ticket-cli.mjs')
  const { apiCliFor } = await import('./lib/api-cli.mjs')
  const commandArguments = process.argv.slice(2)
  const runApiCli = apiCliFor(userDataPathFrom(commandArguments))
  if (runApiCli) process.exitCode = runApiCli(commandArguments).exitCode
  else if (commandArguments.includes('--help')) console.log(USAGE)
  else console.log(JSON.stringify(runTicketCommand(commandArguments), null, 2))
} catch (error) {
  console.error(onOneLine(error.message))
  process.exitCode = 1
}

import './lib/typescript-resolver.mjs'

const silenceExperimentalWarnings = () => {
  process.removeAllListeners('warning')
  process.on('warning', (warning) => {
    if (warning.name !== 'ExperimentalWarning') console.error(`${warning.name}: ${warning.message}`)
  })
}

const onOneLine = (text) => text.replace(/\s*\n\s*/g, ' ')

silenceExperimentalWarnings()
try {
  const { runTicketCommand, USAGE } = await import('./lib/ticket-cli.mjs')
  const commandArguments = process.argv.slice(2)
  if (commandArguments.includes('--help')) console.log(USAGE)
  else console.log(JSON.stringify(runTicketCommand(commandArguments), null, 2))
} catch (error) {
  console.error(onOneLine(error.message))
  process.exitCode = 1
}

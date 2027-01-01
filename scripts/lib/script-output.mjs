export const silenceExperimentalWarnings = () => {
  process.removeAllListeners('warning')
  process.on('warning', (warning) => {
    if (warning.name !== 'ExperimentalWarning') console.error(`${warning.name}: ${warning.message}`)
  })
}

export const onOneLine = (text) => text.replace(/\s*\n\s*/g, ' ')

const REPORT_INTERVAL_MS = 30_000

const formatElapsed = (elapsedMs) => {
  const totalSeconds = Math.round(elapsedMs / 1000)
  const minutes = Math.floor(totalSeconds / 60)
  const seconds = totalSeconds % 60
  return `${minutes}m ${seconds}s`
}

// Apple can take many minutes and notarytool's output is captured, so without
// this the build looks hung.
export const withNotarizeProgress = async (label, notarizeArtifact) => {
  const startedAt = Date.now()
  const elapsed = () => formatElapsed(Date.now() - startedAt)

  console.log(`  • waiting on Apple notarization: ${label} (often 2-10 minutes)`)
  const reportTimer = setInterval(() => {
    console.log(`  • still waiting on Apple notarization: ${label} (${elapsed()})`)
  }, REPORT_INTERVAL_MS)

  try {
    const result = await notarizeArtifact()
    console.log(`  • Apple notarization finished: ${label} (${elapsed()})`)
    return result
  } finally {
    clearInterval(reportTimer)
  }
}

// electron-builder's afterPack hook. electron-builder signs and notarizes the
// .app in one step with no hook between them, so wrap its notarize method.
export default function reportAppNotarization({ packager }) {
  // `dist:local` turns notarization off, so there is nothing to wait for.
  if (packager.platformSpecificBuildOptions.notarize === false) return

  const { helper } = packager
  const notarizeApp = helper.notarizeIfProvided.bind(helper)
  helper.notarizeIfProvided = (appPath) => withNotarizeProgress('app', () => notarizeApp(appPath))
}

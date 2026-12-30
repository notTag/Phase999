import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { rulesEditRewritesPrompt } from './moveRules'

const PROMPTS_DIRECTORY = join(__dirname, '../../SwimlaneAgentPrompt')

const laneFolders = readdirSync(PROMPTS_DIRECTORY, { withFileTypes: true })
  .filter((entry) => entry.isDirectory())
  .map((entry) => entry.name)

const promptFilePaths = laneFolders.flatMap((laneFolder) => {
  const laneDirectory = join(PROMPTS_DIRECTORY, laneFolder)
  const markdownFiles = readdirSync(laneDirectory).filter((fileName) => fileName.endsWith('.md'))
  return markdownFiles.map((fileName) => join(laneFolder, fileName))
})

const readPrompt = (promptFilePath: string) => readFileSync(join(PROMPTS_DIRECTORY, promptFilePath), 'utf8')
const writtenPromptPaths = promptFilePaths.filter((promptFilePath) => readPrompt(promptFilePath).trim() !== '')

describe('SwimlaneAgentPrompt files', () => {
  it('finds the prompt files', () => {
    expect(writtenPromptPaths.length).toBeGreaterThan(0)
  })

  it.each(writtenPromptPaths)('%s round-trips through the Rules view', (promptFilePath) => {
    expect(rulesEditRewritesPrompt(readPrompt(promptFilePath))).toBe(false)
  })
})

const QUESTION_SECTION = /\n\nQuestions for the user \(from the app[\s\S]*?It gives no permission for anything else\./

export const withoutQuestionSection = (prompt: string): string => prompt.replace(QUESTION_SECTION, '')

export const questionSectionIn = (prompt: string): string => QUESTION_SECTION.exec(prompt)?.[0].trim() ?? ''

export const questionCommandsIn = (prompt: string) => {
  const isCommand = (line: string) => /^(sqlite3 |while :|wait_end=|'.*' question (ask|get|confirm|withdraw) )/.test(line)
  const commands = questionSectionIn(prompt).split('\n').filter(isCommand)
  const asks = commands.slice(0, -3)
  const [wait, confirm, withdraw] = commands.slice(-3)
  return { askAboutTicket: asks[0], askAboutBoard: asks[1], wait, confirm, withdraw }
}

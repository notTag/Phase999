import { variableToken } from './agents.js'
import type { BoardVariable } from './board.js'
import { onOneLine } from './moveRules.js'
import { ORCHESTRATOR_PROMPT_TOKENS } from './orchestrator.js'

const VARIABLE_KEY = /^[A-Za-z0-9_]+$/

const BUILT_IN_TOKENS: readonly string[] = Object.values(ORCHESTRATOR_PROMPT_TOKENS)

export interface VariableProblem {
  field?: keyof BoardVariable
  message: string
}

export const cleanVariable = ({ key, value }: BoardVariable): BoardVariable => ({ key: onOneLine(key), value: onOneLine(value) })

export const sameVariableKey = (first: string, second: string): boolean => first.toLowerCase() === second.toLowerCase()

const keyProblem = (key: string, otherVariables: BoardVariable[]): string | undefined => {
  if (!key) return 'Not saved: enter a key.'
  if (!VARIABLE_KEY.test(key)) return 'Not saved: use only letters (A-Z), digits and underscores in the key.'
  const duplicate = otherVariables.find((other) => sameVariableKey(other.key, key))
  if (duplicate) return `Not saved: this board already has the key ${duplicate.key}. Case is ignored.`
  const isBuiltIn = BUILT_IN_TOKENS.includes(variableToken(key))
  return isBuiltIn ? `Not saved: the app already uses the name ${key.toLowerCase()}. Pick another key.` : undefined
}

export const variableProblem = (variable: BoardVariable, otherVariables: BoardVariable[]): VariableProblem | undefined => {
  const { key, value } = cleanVariable(variable)
  const keyMessage = keyProblem(key, otherVariables)
  if (keyMessage) return { field: 'key', message: keyMessage }
  return value ? undefined : { field: 'value', message: 'Not saved: enter a value.' }
}

export const validVariables = (variables: BoardVariable[]): BoardVariable[] => {
  const cleanVariables = variables.map(cleanVariable)
  cleanVariables.forEach((variable, index) => {
    const problem = variableProblem(variable, cleanVariables.slice(0, index))
    if (problem) throw new Error(problem.message)
  })
  return cleanVariables
}

export const boardVariablesHelp = (variables: BoardVariable[] = []): string => {
  if (variables.length === 0) return ''
  const variableLines = variables.map(({ key, value }) => `{{${key}}}: ${value}`)
  const helpLines = ["This board's variables:", ...variableLines].join('\n')
  return `\n\n${helpLines}`
}

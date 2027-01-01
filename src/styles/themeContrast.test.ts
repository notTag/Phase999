import { readFileSync } from 'node:fs'

import { themeList, toCssVariables, type Theme } from '@nick_tag_tech/themes'
import { expect, it } from 'vitest'

interface Color {
  channels: number[]
  alpha: number
}

interface ContrastRule {
  token: string
  backgrounds: string[]
  floor: number
  knownFailures: Record<string, number>
}

const ROW_HOVER = '--color-row-hover'
const SURFACES = ['--color-surface', '--color-surface-raised']
const VISIBLE_STATE_FLOOR = 1.32
const READABLE_TEXT_FLOOR = 4.5

const CONTRAST_RULES: ContrastRule[] = [
  { token: ROW_HOVER, backgrounds: SURFACES, floor: VISIBLE_STATE_FLOOR, knownFailures: {} },
  {
    token: '--color-hover',
    backgrounds: [...SURFACES, '--color-surface-overlay'],
    floor: VISIBLE_STATE_FLOOR,
    knownFailures: {
      gruvbox: 1,
      'theme-plus': 1,
      'solarized-dark': 1.02,
      'monokai-dimmed': 1.04,
      'dark-plus': 1.05,
      'solarized-light': 1.05,
      'lunar-pink': 1.06,
      'claude-code': 1.07,
      'dark-modern': 1.08,
      red: 1.08,
      'synthwave-84': 1.09,
      codex: 1.11,
      hermes: 1.12,
      'hc-light': 1.14,
    },
  },
  {
    token: '--color-selection',
    backgrounds: SURFACES,
    floor: VISIBLE_STATE_FLOOR,
    knownFailures: { 'solarized-dark': 1.15, 'solarized-light': 1.22, hermes: 1.3 },
  },
  {
    token: '--color-text-on-accent',
    backgrounds: ['--color-accent'],
    floor: READABLE_TEXT_FLOOR,
    knownFailures: {
      'hc-dark': 1.97,
      'synthwave-84': 2.27,
      'theme-plus': 2.36,
      'solarized-light': 2.72,
      red: 2.86,
      'solarized-dark': 3.16,
    },
  },
]

function readRowHoverByThemeType(): Record<Theme['type'], string> {
  const source = readFileSync(new URL('./base.css', import.meta.url), 'utf8')
  const css = source.replace(/\/\*[\s\S]*?\*\//g, '')
  const declarationCount = css.split(`${ROW_HOVER}:`).length - 1
  const cssRules = [...css.matchAll(/([^{}]+)\{([^{}]*)\}/g)]

  const valueIn = (selector: string) => {
    const declarations = cssRules
      .filter(([, ruleSelector]) => ruleSelector.trim() === selector)
      .flatMap(([, , body]) => body.split(';'))
      .map((declaration) => declaration.trim())
    const rowHover = declarations.find((declaration) => declaration.startsWith(`${ROW_HOVER}:`))
    if (!rowHover) throw new Error(`base.css has no ${ROW_HOVER} in ${selector}`)
    return rowHover.slice(`${ROW_HOVER}:`.length).trim()
  }

  const rowHoverByThemeType = { light: valueIn(':root'), dark: valueIn("[data-theme-type='dark']") }
  if (declarationCount !== 2) {
    throw new Error(`base.css declares ${ROW_HOVER} ${declarationCount} times, expected 2`)
  }
  return rowHoverByThemeType
}

function parseColor(value: string): Color {
  const hex = /^#([\da-f]{2})([\da-f]{2})([\da-f]{2})([\da-f]{2})?$/i.exec(value)
  if (hex) {
    const [, red, green, blue, alpha = 'ff'] = hex
    const channels = [red, green, blue].map((channel) => parseInt(channel, 16))
    return { channels, alpha: parseInt(alpha, 16) / 255 }
  }

  const rgb = /^rgb\((\d+) (\d+) (\d+) \/ (\d+(?:\.\d+)?)%\)$/.exec(value)
  if (rgb) {
    const [red, green, blue, alphaPercent] = rgb.slice(1).map(Number)
    return { channels: [red, green, blue], alpha: alphaPercent / 100 }
  }

  throw new Error(`Unknown color format: ${value}`)
}

function blend(foreground: Color, background: Color): Color {
  const channels = foreground.channels.map((channel, index) => {
    const backgroundChannel = background.channels[index]
    return channel * foreground.alpha + backgroundChannel * (1 - foreground.alpha)
  })
  return { channels, alpha: 1 }
}

function relativeLuminance({ channels }: Color): number {
  const [red, green, blue] = channels.map((channel) => {
    const share = channel / 255
    return share <= 0.04045 ? share / 12.92 : ((share + 0.055) / 1.055) ** 2.4
  })
  return 0.2126 * red + 0.7152 * green + 0.0722 * blue
}

function contrastRatio(foregroundValue: string, backgroundValue: string): number {
  const background = parseColor(backgroundValue)
  if (background.alpha < 1) throw new Error(`Background is not opaque: ${backgroundValue}`)

  const visibleForeground = blend(parseColor(foregroundValue), background)
  const luminances = [relativeLuminance(visibleForeground), relativeLuminance(background)]
  return (Math.max(...luminances) + 0.05) / (Math.min(...luminances) + 0.05)
}

function lowestContrast(variables: Record<string, string>, { token, backgrounds }: ContrastRule) {
  const measurements = backgrounds.map((background) => ({
    background,
    ratio: contrastRatio(variables[token], variables[background]),
  }))
  return measurements.reduce((lowest, next) => (next.ratio < lowest.ratio ? next : lowest))
}

function problemWith(
  theme: Theme,
  variables: Record<string, string>,
  rule: ContrastRule,
): string | undefined {
  const { background, ratio } = lowestContrast(variables, rule)
  const listedRatio = rule.knownFailures[theme.id]
  const isListed = listedRatio !== undefined
  const meetsFloor = ratio >= rule.floor
  const roundedRatio = Number(ratio.toFixed(2))
  const measurement = `${theme.id}: ${rule.token} on ${background} is ${ratio.toFixed(4)}, floor ${rule.floor}`

  if (meetsFloor && isListed) return `${measurement}. It passes now, remove it from knownFailures`
  if (!meetsFloor && !isListed) return `${measurement}. New failure`
  if (!meetsFloor && roundedRatio < listedRatio) return `${measurement}. Worse than the listed ${listedRatio}`
  return undefined
}

function listedThemesThatAreGone({ token, knownFailures }: ContrastRule): string[] {
  const themeIds = themeList.map((theme): string => theme.id)
  return Object.keys(knownFailures)
    .filter((listedId) => !themeIds.includes(listedId))
    .map((listedId) => `${listedId}: not in themeList, remove it from knownFailures of ${token}`)
}

it('keeps state tokens above their contrast floor in every theme', () => {
  expect(themeList, 'themeList is empty').not.toHaveLength(0)
  const rowHoverByThemeType = readRowHoverByThemeType()

  const themeProblems = themeList.flatMap((theme) => {
    const variables = {
      ...toCssVariables(theme.colors),
      [ROW_HOVER]: rowHoverByThemeType[theme.type],
    }
    return CONTRAST_RULES.map((rule) => problemWith(theme, variables, rule))
  })
  const problems = [...themeProblems, ...CONTRAST_RULES.flatMap(listedThemesThatAreGone)]

  expect(problems.filter(Boolean)).toEqual([])
})

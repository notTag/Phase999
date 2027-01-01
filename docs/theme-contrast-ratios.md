# Theme contrast ratios

Contrast ratios for the 17 themes in `@nick_tag_tech/themes` 0.1.2, measured 2027-01-01. **Bold** is below the minimum.

- Text minimum: 4.5 (WCAG AA for normal-size text)
- Hover and selection minimum: 1.32, the floor used by `src/styles/themeContrast.test.ts`
- Method: WCAG relative luminance, with see-through colors blended onto the background first, as in that test
- Backgrounds: `--color-surface`, `--color-surface-raised` and `--color-surface-overlay`
- These are ratios between theme colors, not measurements of the running app. Opacity or a different background in a component changes the result

## Summary

Themes below the minimum on at least one background:

| Color          | Minimum | Themes below |
| -------------- | ------- | ------------ |
| Main text      | 4.5     | 2            |
| Muted text     | 4.5     | 8            |
| Text on accent | 4.5     | 6            |
| Hover          | 1.32    | 14           |
| Row hover      | 1.32    | 0            |
| Selection      | 1.32    | 3            |

## Main text (`--color-text`)

| Theme               | Surface  | Raised   | Overlay  | Lowest   |
| ------------------- | -------- | -------- | -------- | -------- |
| Solarized Light     | **4.13** | **3.64** | **3.07** | **3.07** |
| Solarized Dark      | 4.75     | 5.30     | **4.01** | **4.01** |
| Theme +             | 6.57     | 7.22     | 6.11     | 6.11     |
| Bear Theme          | 7.67     | 8.20     | 6.68     | 6.68     |
| Noctis              | 9.38     | 10.17    | 6.94     | 6.94     |
| Monokai Dimmed      | 9.88     | 8.86     | 7.27     | 7.27     |
| Gruvbox Theme       | 10.75    | 11.95    | 8.45     | 8.45     |
| Dark Modern         | 10.26    | 11.06    | 10.15    | 10.15    |
| Dark+               | 11.25    | 10.33    | 11.25    | 10.33    |
| Light High Contrast | 14.55    | 13.34    | 11.87    | 11.87    |
| Lunar Pink Theme    | 13.68    | 14.11    | 12.55    | 12.55    |
| Claude Code         | 14.11    | 15.15    | 12.93    | 12.93    |
| Codex               | 15.01    | 15.82    | 13.28    | 13.28    |
| Hermes              | 15.08    | 14.33    | 13.47    | 13.47    |
| Red                 | 16.84    | 17.33    | 13.97    | 13.97    |
| SynthWave '84       | 15.28    | 16.50    | 18.03    | 15.28    |
| Dark High Contrast  | 21.00    | 19.80    | 19.80    | 19.80    |

## Muted text (`--color-text-muted`)

| Theme               | Surface  | Raised   | Overlay  | Lowest   |
| ------------------- | -------- | -------- | -------- | -------- |
| Solarized Light     | **2.48** | **2.18** | **1.84** | **1.84** |
| Solarized Dark      | **3.37** | **3.76** | **2.85** | **2.85** |
| Theme +             | **3.73** | **4.10** | **3.47** | **3.47** |
| Bear Theme          | **3.74** | **4.00** | **3.26** | **3.26** |
| Noctis              | 5.85     | 6.34     | **4.33** | **4.33** |
| Monokai Dimmed      | 4.89     | **4.38** | **3.60** | **3.60** |
| Gruvbox Theme       | 5.30     | 5.90     | **4.17** | **4.17** |
| Dark Modern         | 6.08     | 6.55     | 6.01     | 6.01     |
| Dark+               | 4.52     | **4.15** | 4.52     | **4.15** |
| Light High Contrast | 5.74     | 5.27     | 4.69     | 4.69     |
| Lunar Pink Theme    | 6.00     | 6.19     | 5.50     | 5.50     |
| Claude Code         | 6.77     | 7.26     | 6.20     | 6.20     |
| Codex               | 6.93     | 7.30     | 6.13     | 6.13     |
| Hermes              | 7.00     | 6.65     | 6.25     | 6.25     |
| Red                 | 7.17     | 7.38     | 5.95     | 5.95     |
| SynthWave '84       | 4.66     | 5.04     | 5.50     | 4.66     |
| Dark High Contrast  | 13.08    | 12.33    | 12.33    | 12.33    |

## Accent, hover and selection

Text on accent is measured on `--color-accent`. The others show the lowest ratio over the three backgrounds.

| Theme               | Text on accent | Hover    | Row hover | Selection |
| ------------------- | -------------- | -------- | --------- | --------- |
| Solarized Light     | **2.72**       | **1.05** | 1.33      | **1.19**  |
| Solarized Dark      | **3.16**       | **1.02** | 1.51      | **1.03**  |
| Theme +             | **2.36**       | **1.00** | 1.56      | 1.49      |
| Bear Theme          | 6.03           | 1.32     | 1.53      | 1.86      |
| Noctis              | 5.49           | 1.33     | 1.51      | 1.45      |
| Monokai Dimmed      | 6.72           | **1.04** | 1.55      | 1.32      |
| Gruvbox Theme       | 5.94           | **1.00** | 1.54      | 1.40      |
| Dark Modern         | 4.53           | **1.08** | 1.52      | 1.36      |
| Dark+               | 4.53           | **1.05** | 1.55      | 1.57      |
| Light High Contrast | 8.98           | **1.14** | 1.34      | 1.35      |
| Lunar Pink Theme    | 7.09           | **1.06** | 1.46      | 1.34      |
| Claude Code         | 5.77           | **1.07** | 1.50      | 1.33      |
| Codex               | 9.84           | **1.11** | 1.48      | 1.49      |
| Hermes              | 6.06           | **1.12** | 1.46      | **1.30**  |
| Red                 | **2.86**       | **1.08** | 1.38      | 1.49      |
| SynthWave '84       | **2.27**       | **1.09** | 1.51      | 1.44      |
| Dark High Contrast  | **1.97**       | 1.39     | 1.35      | 3.85      |

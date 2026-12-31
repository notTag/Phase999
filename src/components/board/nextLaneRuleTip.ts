type NextLaneRuleTipOptions = { requiresRuleText?: boolean; hasOtherwise?: boolean }

export function nextLaneRuleTip({ requiresRuleText, hasOtherwise }: NextLaneRuleTipOptions = {}) {
  const noMatchTarget = hasOtherwise ? 'the Otherwise lane' : "the lane's Next Lane"
  const emptyRuleNote = requiresRuleText ? '' : ' One rule with no text = always go there.'
  return `Checked in order; the ticket goes to the first lane whose rule matches.${emptyRuleNote} No match → ${noMatchTarget}.`
}

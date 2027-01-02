package adapter

import (
	"cmp"
	"maps"
	"regexp"
	"slices"
	"strings"
	"unicode"
	"unicode/utf8"
)

var (
	workflowSuffix      = regexp.MustCompile(`--[0-9a-f]{8}$`)
	distinctID          = regexp.MustCompile(`[-\p{N}]`)
	laneWordFollows     = regexp.MustCompile(`^[ \t]+(?:[sS]wim[ -]?)?[lL]ane(?:[^\p{L}\p{N}_]|$)`)
	laneIDFieldPrecedes = regexp.MustCompile(`(?:(?:^|[^\p{L}\p{N}])(?:[sS]wim[ -]?)?lane|Lane|LANE)(?:[ _]?(?:id|Id|ID)(?:[ \t]*[:=][ \t]*|[ \t]+)|[ \t]*=[ \t]*)$`)
	lanePlacePrecedes   = regexp.MustCompile(`(?:^|[^\p{L}\p{N}])(?:[tT]o|[iI]n|[iI]nto|[fF]rom)[ \t]+(?:[sS]wim[ -]?)?[lL]ane[ \t]+$`)
	laneWordPrecedes    = regexp.MustCompile(`(?:(?:^|[^\p{L}\p{N}])(?:[sS]wim[ -]?)?lane|Lane|LANE)(?:[ \t]*:[ \t]*|[ \t]+)$`)
	laneFlagPrecedes    = regexp.MustCompile(`(?:^|[^\p{L}\p{N}_-])--(?:to|from|lane|watch-lane|next-lane|hold-lane)(?:[ \t]+|=)$`)
	moveWord            = regexp.MustCompile(`(?:^|[^\p{L}\p{N}])[mM]ov(?:e|es|ed|ing)(?:[^\p{L}\p{N}]|$)`)
	toPrecedes          = regexp.MustCompile(`(?:^|[^\p{L}\p{N}])to[ \t]+$`)
	mentionEnds         = regexp.MustCompile(`^(?:\p{P}|[ \t\r]*$)`)
	enclosingPairs      = []string{"''", `""`, "``", "()", "‘’", "“”"}
)

func baseLaneID(laneID string) string {
	return workflowSuffix.ReplaceAllString(laneID, "")
}

func siblingLaneID(laneID, siblingBaseID string) string {
	return siblingBaseID + workflowSuffix.FindString(laneID)
}

func laneIDWithBase(laneIDs []string, baseID string) string {
	index := slices.IndexFunc(laneIDs, func(laneID string) bool { return baseLaneID(laneID) == baseID })
	if index < 0 {
		return ""
	}
	return laneIDs[index]
}

func keepsIDInClone(laneID string) bool {
	return laneID == UnassignedLaneID
}

func isLetterOrDigit(character rune) bool {
	return unicode.IsLetter(character) || unicode.IsNumber(character)
}

func isWholeID(before, after string) bool {
	previous, _ := utf8.DecodeLastRuneInString(before)
	if before != "" && (isLetterOrDigit(previous) || strings.ContainsRune("_-/.", previous)) {
		return false
	}
	next, nextSize := utf8.DecodeRuneInString(after)
	if after != "" && (isLetterOrDigit(next) || strings.ContainsRune("_-/", next)) {
		return false
	}
	afterNext, _ := utf8.DecodeRuneInString(after[nextSize:])
	return next != '.' || !isLetterOrDigit(afterNext)
}

func isLaneMention(lineBefore, lineAfter string) bool {
	previous, previousSize := utf8.DecodeLastRuneInString(lineBefore)
	next, nextSize := utf8.DecodeRuneInString(lineAfter)
	isBetweenCharacters := previousSize > 0 && nextSize > 0
	if isBetweenCharacters && slices.Contains(enclosingPairs, string(previous)+string(next)) {
		return true
	}
	if laneWordFollows.MatchString(lineAfter) {
		return true
	}
	alwaysNamesLane := []*regexp.Regexp{laneIDFieldPrecedes, lanePlacePrecedes, laneFlagPrecedes}
	if slices.ContainsFunc(alwaysNamesLane, func(pattern *regexp.Regexp) bool { return pattern.MatchString(lineBefore) }) {
		return true
	}
	if !mentionEnds.MatchString(lineAfter) {
		return false
	}
	saysMove := moveWord.MatchString(lineBefore) || moveWord.MatchString(lineAfter)
	return laneWordPrecedes.MatchString(lineBefore) || (saysMove && toPrecedes.MatchString(lineBefore))
}

func isReplaceableMention(laneID, before, after string) bool {
	if !isWholeID(before, after) {
		return false
	}
	if distinctID.MatchString(laneID) {
		return true
	}
	lineBefore := before[strings.LastIndexByte(before, '\n')+1:]
	lineAfter, _, _ := strings.Cut(after, "\n")
	return isLaneMention(lineBefore, lineAfter)
}

func withLaneIDsReplaced(text string, laneIDs map[string]string) string {
	longestFirst := slices.SortedFunc(maps.Keys(laneIDs), func(first, second string) int {
		return cmp.Or(cmp.Compare(len(second), len(first)), strings.Compare(first, second))
	})
	var replaced strings.Builder
	for position := 0; position < len(text); {
		before, rest := text[:position], text[position:]
		index := slices.IndexFunc(longestFirst, func(laneID string) bool {
			return strings.HasPrefix(rest, laneID) && isReplaceableMention(laneID, before, rest[len(laneID):])
		})
		if index < 0 {
			replaced.WriteByte(text[position])
			position++
			continue
		}
		laneID := longestFirst[index]
		replaced.WriteString(laneIDs[laneID])
		position += len(laneID)
	}
	return replaced.String()
}

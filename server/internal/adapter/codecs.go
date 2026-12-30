package adapter

import (
	"bytes"
	"encoding/json"
	"errors"
	"math"
	"regexp"
	"slices"
	"strings"
)

type Row map[string]any

type Object map[string]json.RawMessage

type codec struct {
	read  func(stored any) json.RawMessage
	store func(value json.RawMessage) (any, error)
}

const (
	defaultPollMinutes = 2
	maxSafeInteger     = 1<<53 - 1
)

var PullRequestStates = []string{"open", "draft", "merged", "closed"}

const defaultLaneRunner = "agent"

var laneRunners = []string{defaultLaneRunner, "script", "none"}

var storyPointScale = []int64{1, 2, 3, 5, 8, 13}

var semanticVersion = regexp.MustCompile(`^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)(?:-((?:0|[1-9]\d*|\d*[a-zA-Z-][0-9a-zA-Z-]*)(?:\.(?:0|[1-9]\d*|\d*[a-zA-Z-][0-9a-zA-Z-]*))*))?(?:\+([0-9a-zA-Z-]+(?:\.[0-9a-zA-Z-]+)*))?$`)

var jsonEscape = regexp.MustCompile(`\\(?:u202[89]|.)`)

var (
	errNeedsText        = errors.New("must be text")
	errNeedsFilledText  = errors.New("must be text that isn't blank")
	errNeedsWholeNumber = errors.New("must be a whole number")
	errNeedsFlag        = errors.New("must be true or false")
	errNeedsTextList    = errors.New("must be a list of text")
	errNeedsLaneRunner  = errors.New("must be one of " + strings.Join(laneRunners, ", "))
	errNeedsStoryPoints = errors.New("must be one of 1, 2, 3, 5, 8, 13")
	errNeedsVariables   = errors.New("must be a list of variables like {\"key\": \"…\", \"value\": \"…\"}")
	errNeedsState       = errors.New("must be one of " + strings.Join(PullRequestStates, ", "))
)

var (
	requiredText  = codec{read: readValue, store: storeRequiredText}
	filledText    = codec{read: readValue, store: storeFilledText}
	optionalText  = codec{read: readValue, store: optional(storeRequiredText)}
	userID        = codec{read: readValue, store: optional(storeFilledText)}
	textOrBlank   = codec{read: readFilledText, store: storeTextOrBlank}
	number        = codec{read: readValue, store: optional(storeWholeNumber)}
	flag          = codec{read: readFlag, store: storeFlag}
	version       = codec{read: readValue, store: optional(storeVersion)}
	state         = codec{read: readValue, store: optional(storePullRequestState)}
	agentRun      = storedJSON(isJSONObject, "must be an object")
	textList      = codec{read: readJSON, store: optional(storeTextList)}
	checklist     = storedJSON(isChecklist, "must be a list of items like {\"text\": \"…\", \"done\": false}")
	laneVisits    = storedJSON(isJSONObject, "can't be edited")
	ticketNumbers = codec{read: readTicketNumbers, store: optional(storeTicketNumbers)}
	storyPoints   = codec{read: readStoryPoints, store: optional(storeStoryPoints)}
	startRequest  = filledTexts([]string{"id", "laneId"}, "must be an object like {\"id\": \"…\", \"laneId\": \"…\"}")
	startRefusal  = filledTexts([]string{"id", "laneId", "reason"}, "must be an object like {\"id\": \"…\", \"laneId\": \"…\", \"reason\": \"…\"}")
	rules         = codec{read: readNextLaneRules, store: optional(storeNextLaneRules)}

	textOrEmpty   = codec{read: readValue, store: storeTextOrBlank}
	flagUnlessOff = codec{read: readFlag, store: storeFlagUnlessOff}
	laneRunner    = codec{read: readFilledText, store: storeLaneRunner}
	pollMinutes   = codec{read: readValue, store: storePollMinutes}
	graphPoint    = storedJSON(isGraphPoint, "must be an object like {\"x\": 0, \"y\": 0}")
	remotePaths   = storedJSON(decodes[map[string]string], "must be an object of text values")
)

func encodeJSON(value any) json.RawMessage {
	var encoded bytes.Buffer
	encoder := json.NewEncoder(&encoded)
	encoder.SetEscapeHTML(false)
	if err := encoder.Encode(value); err != nil {
		panic(err)
	}
	return withLiteralLineSeparators(bytes.TrimSpace(encoded.Bytes()))
}

func withLiteralLineSeparators(encoded []byte) []byte {
	return jsonEscape.ReplaceAllFunc(encoded, func(escape []byte) []byte {
		switch string(escape) {
		case `\u2028`:
			return []byte("\u2028")
		case `\u2029`:
			return []byte("\u2029")
		}
		return escape
	})
}

func JSONTextContent(text string) string {
	quoted := string(encodeJSON(text))
	return quoted[1 : len(quoted)-1]
}

func isNull(value json.RawMessage) bool {
	return string(bytes.TrimSpace(value)) == "null"
}

func decode[T any](value json.RawMessage) (T, bool) {
	var decoded T
	if len(value) == 0 || isNull(value) {
		return decoded, false
	}
	err := json.Unmarshal(value, &decoded)
	return decoded, err == nil
}

func decodes[T any](value json.RawMessage) bool {
	_, valid := decode[T](value)
	return valid
}

func readValue(stored any) json.RawMessage {
	if stored == nil {
		return nil
	}
	return encodeJSON(stored)
}

func readFilledText(stored any) json.RawMessage {
	if stored == "" {
		return nil
	}
	return readValue(stored)
}

func readFlag(stored any) json.RawMessage {
	return encodeJSON(stored == int64(1))
}

func readJSON(stored any) json.RawMessage {
	text, _ := stored.(string)
	value := json.RawMessage(text)
	if !json.Valid(value) || isNull(value) {
		return nil
	}
	return value
}

func optional(store func(json.RawMessage) (any, error)) func(json.RawMessage) (any, error) {
	return func(value json.RawMessage) (any, error) {
		if isNull(value) {
			return nil, nil
		}
		return store(value)
	}
}

func storeRequiredText(value json.RawMessage) (any, error) {
	text, valid := decode[string](value)
	if !valid {
		return nil, errNeedsText
	}
	return text, nil
}

func storeFilledText(value json.RawMessage) (any, error) {
	text, _ := decode[string](value)
	if strings.TrimSpace(text) == "" {
		return nil, errNeedsFilledText
	}
	return text, nil
}

func storeTextOrBlank(value json.RawMessage) (any, error) {
	if isNull(value) {
		return "", nil
	}
	return storeRequiredText(value)
}

func storeWholeNumber(value json.RawMessage) (any, error) {
	wholeNumber, valid := decode[int64](value)
	if !valid {
		return nil, errNeedsWholeNumber
	}
	return wholeNumber, nil
}

func readStoryPoints(stored any) json.RawMessage {
	points, isNumber := stored.(int64)
	if !isNumber || !slices.Contains(storyPointScale, points) {
		return nil
	}
	return encodeJSON(points)
}

func storeStoryPoints(value json.RawMessage) (any, error) {
	points, _ := decode[int64](value)
	if !slices.Contains(storyPointScale, points) {
		return nil, errNeedsStoryPoints
	}
	return points, nil
}

func storeFlag(value json.RawMessage) (any, error) {
	isSet, valid := decode[bool](value)
	if !valid && !isNull(value) {
		return nil, errNeedsFlag
	}
	if isSet {
		return int64(1), nil
	}
	return int64(0), nil
}

func storeFlagUnlessOff(value json.RawMessage) (any, error) {
	if isNull(value) {
		return int64(1), nil
	}
	return storeFlag(value)
}

func storeLaneRunner(value json.RawMessage) (any, error) {
	if isNull(value) {
		return "", nil
	}
	runner, _ := decode[string](value)
	if !slices.Contains(laneRunners, runner) {
		return nil, errNeedsLaneRunner
	}
	if runner == defaultLaneRunner {
		return "", nil
	}
	return runner, nil
}

func storePollMinutes(value json.RawMessage) (any, error) {
	if isNull(value) {
		return int64(defaultPollMinutes), nil
	}
	minutes, valid := decode[float64](value)
	if !valid {
		return nil, errNeedsWholeNumber
	}
	isWholeMinutes := minutes >= 1 && minutes == math.Trunc(minutes) && minutes <= maxSafeInteger
	if !isWholeMinutes {
		return int64(defaultPollMinutes), nil
	}
	return int64(minutes), nil
}

func isGraphPoint(value json.RawMessage) bool {
	point, valid := decode[map[string]json.RawMessage](value)
	return valid && decodes[float64](point["x"]) && decodes[float64](point["y"])
}

func storePullRequestState(value json.RawMessage) (any, error) {
	name, _ := decode[string](value)
	if !slices.Contains(PullRequestStates, name) {
		return nil, errNeedsState
	}
	return name, nil
}

func storeVersion(value json.RawMessage) (any, error) {
	input, valid := decode[string](value)
	if !valid {
		return nil, errNeedsText
	}
	if strings.TrimSpace(input) == "" {
		return nil, nil
	}
	return normalizeVersion(input)
}

func normalizeVersion(input string) (string, error) {
	normalized := strings.TrimSpace(input)
	if strings.HasPrefix(strings.ToLower(normalized), "v") {
		normalized = normalized[1:]
	}
	if !semanticVersion.MatchString(normalized) {
		return "", Refuse(ErrInvalid, "Not a semantic version (MAJOR.MINOR.PATCH): %q", input)
	}
	return normalized, nil
}

func storedJSON(isValid func(json.RawMessage) bool, requirement string) codec {
	store := func(value json.RawMessage) (any, error) {
		if !isValid(value) {
			return nil, errors.New(requirement)
		}
		var compact bytes.Buffer
		if err := json.Compact(&compact, value); err != nil {
			return nil, err
		}
		return compact.String(), nil
	}
	return codec{read: readJSON, store: optional(store)}
}

func filledTexts(names []string, requirement string) codec {
	pickTexts := func(value json.RawMessage) json.RawMessage {
		fields, _ := decode[Object](value)
		texts := map[string]string{}
		for _, name := range names {
			text, _ := decode[string](fields[name])
			if strings.TrimSpace(text) == "" {
				return nil
			}
			texts[name] = text
		}
		return encodeJSON(texts)
	}
	store := func(value json.RawMessage) (any, error) {
		texts := pickTexts(value)
		if texts == nil {
			return nil, errors.New(requirement)
		}
		return string(texts), nil
	}
	read := func(stored any) json.RawMessage { return pickTexts(readJSON(stored)) }
	return codec{read: read, store: optional(store)}
}

func storeTextList(value json.RawMessage) (any, error) {
	if !isTextList(value) {
		return nil, errNeedsTextList
	}
	entries, _ := decode[[]string](value)
	return string(encodeJSON(entries)), nil
}

func isJSONObject(value json.RawMessage) bool {
	return decodes[Object](value)
}

func isTextList(value json.RawMessage) bool {
	entries, valid := decode[[]json.RawMessage](value)
	return valid && !slices.ContainsFunc(entries, func(entry json.RawMessage) bool {
		return !decodes[string](entry)
	})
}

func isChecklist(value json.RawMessage) bool {
	items, valid := decode[[]Object](value)
	return valid && !slices.ContainsFunc(items, func(item Object) bool {
		return !decodes[string](item["text"]) || !decodes[bool](item["done"])
	})
}

type nextLaneRule struct {
	Rule   string `json:"rule"`
	LaneID string `json:"laneId"`
}

func nextLaneRulesFrom(value json.RawMessage) (validRules []nextLaneRule, entryCount int, isList bool) {
	entries, isList := decode[[]json.RawMessage](value)
	validRules = []nextLaneRule{}
	for _, entry := range entries {
		fields, _ := decode[Object](entry)
		rule, hasRule := decode[string](fields["rule"])
		laneID, hasLane := decode[string](fields["laneId"])
		if hasRule && hasLane {
			validRules = append(validRules, nextLaneRule{Rule: rule, LaneID: laneID})
		}
	}
	return validRules, len(entries), isList
}

func readNextLaneRules(stored any) json.RawMessage {
	validRules, _, isList := nextLaneRulesFrom(readJSON(stored))
	if !isList {
		return nil
	}
	return encodeJSON(validRules)
}

func storeNextLaneRules(value json.RawMessage) (any, error) {
	validRules, entryCount, isList := nextLaneRulesFrom(value)
	if !isList || len(validRules) != entryCount {
		return nil, errors.New("must be a list of rules like {\"rule\": \"…\", \"laneId\": \"…\"}")
	}
	if len(validRules) == 0 {
		return nil, nil
	}
	return string(encodeJSON(validRules)), nil
}

func hasUnconditionalNextLane(storedRules any) bool {
	validRules, _, _ := nextLaneRulesFrom(readJSON(storedRules))
	if len(validRules) != 1 {
		return false
	}
	onlyRule := validRules[0]
	return strings.TrimSpace(onlyRule.Rule) == "" && onlyRule.LaneID != ""
}

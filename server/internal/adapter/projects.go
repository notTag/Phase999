package adapter

import (
	"context"
	"encoding/json"
	"errors"
	"maps"
	"regexp"
	"slices"
	"strings"
	"unicode"
)

var (
	projectStatuses   = []string{"active", "ongoing", "paused", "completed", "archived", "hidden", "unknown"}
	projectPriorities = []string{"high", "medium", "low", "none"}
)

var projectFields = []field{
	{"path", "path", filledText},
	{"name", "name", requiredText},
	{"status", "status", requiredText},
	{"priority", "priority", requiredText},
	{"notes", "notes", requiredText},
	{"source", "source", requiredText},
	{"packageManager", "package_manager", optionalText},
	{"githubUrl", "github_url", optionalText},
	{"github", "github_json", storedJSON(isJSONObject, "must be an object")},
	{"hasGit", "has_git", flag},
	{"hasPackageJson", "has_package_json", flag},
	{"hasReadme", "has_readme", flag},
	{"lastModifiedAt", "last_modified_at", optionalText},
	{"lastScannedAt", "last_scanned_at", requiredText},
	{"archived", "archived", flag},
	{"statusBeforeHidden", "status_before_hidden", optionalText},
}

var projectEditFields = []field{
	{"notes", "notes", requiredText},
	{"priority", "priority", oneOf(projectPriorities)},
	{"status", "status", oneOf(projectStatuses)},
	{"globalAgentRules", "global_agent_rules_json", codec{store: storeTextList}},
	{"globalOrchestratorRules", "global_orchestrator_rules_json", codec{store: storeTextList}},
	{"standingAnswers", "standing_answers_json", codec{store: storeStandingAnswers}},
	{"variables", "variables_json", codec{store: storeVariables}},
	{"leadOrchestratorPrompt", "lead_orchestrator_prompt", requiredText},
	{"defaultWorkflowId", "default_workflow_id", userID},
}

var leadSettingFields = []field{
	{"orchestratorFilePath", "lead_orchestrator_file_path", requiredText},
	{"orchestratorPollMinutes", "lead_orchestrator_poll_minutes", codec{read: readValue, store: storeLeadPollMinutes}},
	{"orchestratorPollActive", "lead_orchestrator_poll_active", codec{read: readFlag, store: storeSentFlag}},
	{"orchestratorAgentId", "lead_orchestrator_agent_id", codec{read: readFilledText, store: storeRequiredText}},
	{"orchestratorModel", "lead_orchestrator_model", codec{read: readFilledText, store: storeRequiredText}},
}

var variableKey = regexp.MustCompile(`^[A-Za-z0-9_]+$`)

var lineBreaks = regexp.MustCompile(`[\s\v\p{Z}\x{feff}]*[\r\n\x{2028}\x{2029}][\s\v\p{Z}\x{feff}]*`)

func oneOf(names []string) codec {
	return codec{read: readValue, store: func(value json.RawMessage) (any, error) {
		name, _ := decode[string](value)
		if !slices.Contains(names, name) {
			return nil, errors.New("must be one of " + strings.Join(names, ", "))
		}
		return name, nil
	}}
}

func storeLeadPollMinutes(value json.RawMessage) (any, error) {
	minutes, valid := decode[int64](value)
	if !valid || minutes < 1 {
		return nil, errors.New("must be a whole number of at least 1")
	}
	return minutes, nil
}

func storeSentFlag(value json.RawMessage) (any, error) {
	if isNull(value) {
		return nil, errNeedsFlag
	}
	return storeFlag(value)
}

func storeStandingAnswers(value json.RawMessage) (any, error) {
	if !isTextList(value) {
		return nil, errNeedsTextList
	}
	answers, _ := decode[[]string](value)
	keptAnswers := []string{}
	for _, answer := range answers {
		if line := onOneLine(answer); line != "" {
			keptAnswers = append(keptAnswers, line)
		}
	}
	return string(encodeJSON(keptAnswers)), nil
}

type boardVariable struct {
	Key   string `json:"key"`
	Value string `json:"value"`
}

func storeVariables(value json.RawMessage) (any, error) {
	entries, isList := decode[[]Object](value)
	if !isList {
		return nil, errNeedsVariables
	}
	variables := []boardVariable{}
	usedKeys := map[string]bool{}
	for _, entry := range entries {
		sentKey, hasKey := decode[string](entry["key"])
		sentValue, hasValue := decode[string](entry["value"])
		if !hasKey || !hasValue {
			return nil, errNeedsVariables
		}
		variable := boardVariable{Key: onOneLine(sentKey), Value: onOneLine(sentValue)}
		lowercaseKey := strings.ToLower(variable.Key)
		switch {
		case !variableKey.MatchString(variable.Key):
			return nil, errors.New("must have keys of letters (A-Z), digits and underscores")
		case usedKeys[lowercaseKey]:
			return nil, errors.New("must not repeat the key " + variable.Key)
		case variable.Value == "":
			return nil, errors.New("must have a value for " + variable.Key)
		}
		usedKeys[lowercaseKey] = true
		variables = append(variables, variable)
	}
	return string(encodeJSON(variables)), nil
}

func onOneLine(text string) string {
	return lineBreaks.ReplaceAllString(trimSpace(text), " ")
}

func isSpace(character rune) bool {
	const byteOrderMark, nextLine = '\ufeff', '\u0085'
	return character == byteOrderMark || (unicode.IsSpace(character) && character != nextLine)
}

func trimSpace(text string) string {
	return strings.TrimFunc(text, isSpace)
}

func visibleProjects(ctx context.Context, reader Reader, user User, projectPaths ...string) ([]Row, error) {
	membershipMatch := Row{"user_id": user.ID}
	if len(projectPaths) > 0 {
		membershipMatch["project_path"] = projectPaths
	}
	memberships, err := reader.Rows(ctx, Selection{Table: "project_members", Columns: []string{"project_path"}, Match: membershipMatch})
	if err != nil {
		return nil, err
	}
	return reader.Rows(ctx, Selection{
		Table:   "projects",
		Match:   Row{"path": textsIn(memberships, "project_path")},
		OrderBy: []string{"name", "path"},
	})
}

func textsIn(rows []Row, column string) []string {
	texts := make([]string, 0, len(rows))
	for _, row := range rows {
		texts = append(texts, textOf(row[column]))
	}
	return texts
}

func (adapter *Adapter) ListProjects(ctx context.Context, user User, projectPath string) ([]Object, error) {
	projects := []Object{}
	err := adapter.gateway.InSnapshot(ctx, func(reader Reader) error {
		var wantedPaths []string
		if projectPath != "" {
			wantedPaths = append(wantedPaths, projectPath)
		}
		rows, err := visibleProjects(ctx, reader, user, wantedPaths...)
		if err != nil {
			return err
		}
		if projectPath != "" && len(rows) == 0 {
			return noProject(projectPath)
		}
		for _, row := range rows {
			projects = append(projects, objectFrom(projectFields, row))
		}
		return nil
	})
	return projects, err
}

func (adapter *Adapter) EditProject(ctx context.Context, body Object) (Object, error) {
	const leadSettings = "leadOrchestratorSettings"
	projectPath, fields, err := splitProject(body)
	if err != nil {
		return nil, err
	}
	if err := requireOnly(fields, append(namesOf(projectEditFields), leadSettings)...); err != nil {
		return nil, err
	}
	if len(fields) == 0 {
		return nil, Refuse(ErrInvalid, "Nothing to update.")
	}
	leadColumns := Row{}
	if sentSettings, isSent := fields[leadSettings]; isSent {
		settings, isObject := decode[Object](sentSettings)
		if !isObject {
			return nil, Refuse(ErrInvalid, "%s must be an object.", leadSettings)
		}
		if leadColumns, err = sentColumns(leadSettingFields, settings); err != nil {
			return nil, err
		}
		delete(fields, leadSettings)
	}
	changes, err := sentColumns(projectEditFields, fields)
	if err != nil {
		return nil, err
	}
	maps.Copy(changes, leadColumns)
	var edited Object
	err = adapter.changeBoard(ctx, projectPath, func(board board) error {
		if workflowID, isSent := changes["default_workflow_id"].(string); isSent {
			if err := board.requireStoredWorkflow(ctx, workflowID); err != nil {
				return err
			}
		}
		if err := board.tx.Update(ctx, "projects", Row{"path": projectPath}, changes); err != nil {
			return err
		}
		project, err := board.project(ctx)
		edited = objectFrom(projectFields, project)
		return err
	})
	return edited, err
}

func (board board) requireStoredWorkflow(ctx context.Context, workflowID string) error {
	if _, err := board.ensureActiveWorkflow(ctx); err != nil {
		return err
	}
	_, err := board.workflow(ctx, workflowID)
	return err
}

type Setting struct {
	Key   string `json:"key"`
	Value string `json:"value"`
}

func (adapter *Adapter) Setting(ctx context.Context, user User, key string) (Setting, error) {
	setting := Setting{Key: key}
	err := adapter.gateway.InSnapshot(ctx, func(reader Reader) error {
		row, err := onlyRow(ctx, reader, Selection{Table: "user_settings", Match: Row{"user_id": user.ID, "key": key}})
		if err != nil {
			return err
		}
		if row == nil {
			return Refuse(ErrNotFound, "Setting %s is not saved.", key)
		}
		setting.Value = textOf(row["value"])
		return nil
	})
	return setting, err
}

func (adapter *Adapter) SaveSetting(ctx context.Context, user User, key string, body Object) (Setting, error) {
	if err := requireOnly(body, "value"); err != nil {
		return Setting{}, err
	}
	value, err := storeRequiredText(body["value"])
	if err != nil {
		return Setting{}, invalidField("value", err)
	}
	setting := Setting{Key: key, Value: value.(string)}
	err = adapter.gateway.InExclusiveTransaction(ctx, func(tx Transaction) error {
		if err := tx.EnsureUser(ctx, user.ID); err != nil {
			return err
		}
		return saveSetting(ctx, tx, user, setting)
	})
	return setting, err
}

func saveSetting(ctx context.Context, tx Transaction, user User, setting Setting) error {
	values := Row{"user_id": user.ID, "key": setting.Key, "value": setting.Value}
	return tx.Save(ctx, "user_settings", []string{"user_id", "key"}, values)
}

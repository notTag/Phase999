package cli

import (
	"bytes"
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"maps"
	"path/filepath"
	"slices"
	"strings"

	"github.com/notTag/Phase999/server/internal/adapter"
)

type Settings struct {
	Port       int
	DataFolder string
}

type command struct {
	options     []string
	positionals int
	run         func(ctx context.Context, board board, options options, positionals []string) (any, error)
}

const unlimited = -1

var Usage = `Usage: server <command> [--project <path>] [--user-data <dir>]
  ticket get <n> [--fields a,b]
  ticket list [--lane <lane>] [--watch-lane <lane>] [--numbers 1,2] [--search <text>] [--fields a,b] [--limit <count>]
  ticket create --title <t> [--lane <lane>] [--description-file f] [--labels a,b] [--waits-for 1,2] [--hold-lane <lane>]
  ticket update <n> [--title t] [--description-file f | --append-description-file f] [--branch b] [--worktree p]
                    [--labels a,b] [--images-file f] [--next-lane <lane>] [--waits-for 1,2] [--hold-lane <lane>]
                    [--story-points 1|2|3|5|8|13] [--request-start <lane>] [--to <lane>] [--from <lane>]
  ticket move <n> --to <lane> [--from <lane>]
  ticket pr <n> --url <url> [--state ` + strings.Join(adapter.PullRequestStates, "|") + `] [--to <lane>] [--from <lane>]
  ticket agent-run <n> [--path a.b]
  ticket checklist <n> [--add <text> | --done 1,3 | --undone 2 | --file <json>]
  ticket version <version> <n>...
  lanes list [--lane <lane>] [--fields a,b]
  question ask --asker ticket-agent|lane-orchestrator|lead --text-file f [--recommendation-file f]
               [--ticket <n>] [--lane <lane>] [--session <id>] [--outlives-lane true]
  question get <id>
  question confirm <id>
  question withdraw <id>
A lane is an id or a name. An empty string clears --branch, --worktree, --labels, --next-lane, --story-points, --waits-for, --hold-lane and --request-start.
--waits-for holds the ticket's agent from the hold lane on (in-development unless set) until those tickets are finished.
--request-start asks the app to start the ticket's agent, naming the lane you expect the ticket to be in.
--from changes nothing unless the ticket is in that lane. --watch-lane finds tickets in the lane whose run started there;
with --numbers it returns both sets. --fields also takes one value in the run, such as agentRun.status.
question ask stores a question for the user and prints it with its id. Without --lane it gets the ticket's lane.
Leaving that lane ends an open question, unless it was asked with --outlives-lane true.
question confirm says you got the answer. It and question withdraw print whether they changed anything.`

var commands = map[string]command{
	"lanes list":        {options: []string{"lane", "fields"}, run: listLanes},
	"ticket list":       {options: []string{"lane", "watch-lane", "numbers", "search", "fields", "limit"}, run: listTickets},
	"ticket get":        {options: []string{"fields"}, positionals: 1, run: getTicket},
	"ticket create":     {options: []string{"title", "lane", "description-file", "labels", "waits-for", "hold-lane"}, run: createTicket},
	"ticket update":     {options: updateOptions, positionals: 1, run: updateTicket},
	"ticket move":       {options: []string{"to", "from"}, positionals: 1, run: moveTicket},
	"ticket pr":         {options: []string{"url", "state", "to", "from"}, positionals: 1, run: setPullRequest},
	"ticket agent-run":  {options: []string{"path"}, positionals: 1, run: getAgentRun},
	"ticket checklist":  {options: checklistOptions, positionals: 1, run: runChecklist},
	"ticket version":    {positionals: unlimited, run: setVersion},
	"question ask":      {options: askOptions, run: askQuestion},
	"question get":      {positionals: 1, run: getQuestion},
	"question confirm":  {positionals: 1, run: confirmAnswer},
	"question withdraw": {positionals: 1, run: withdrawQuestion},
}

func Handles(arguments []string) bool {
	return len(arguments) > 0 && slices.Contains([]string{"ticket", "lanes", "question", "--help"}, arguments[0])
}

func Run(ctx context.Context, arguments []string, settings Settings, output io.Writer) error {
	if slices.Contains(arguments, "--help") {
		_, err := fmt.Fprintln(output, Usage)
		return err
	}
	commandName := strings.Join(arguments[:min(2, len(arguments))], " ")
	command, isKnown := commands[commandName]
	if !isKnown {
		commandNames := slices.Sorted(maps.Keys(commands))
		return fmt.Errorf("Unknown command %q. Commands: %s. See --help.", commandName, strings.Join(commandNames, ", "))
	}
	optionNames := append([]string{"project", "user-data"}, command.options...)
	options, positionals, err := parseArguments(arguments[2:], optionNames)
	if err != nil {
		return err
	}
	if command.positionals != unlimited && len(positionals) > command.positionals {
		return fmt.Errorf("Unexpected argument %q.", positionals[command.positionals])
	}
	result, err := runOnBoard(ctx, command, options, positionals, settings)
	if err != nil {
		return err
	}
	return printJSON(output, result)
}

func runOnBoard(ctx context.Context, command command, options options, positionals []string, settings Settings) (any, error) {
	projectPath, err := folderOption(options, "project", mainCheckoutPath)
	if err != nil {
		return nil, err
	}
	defaultDataFolder := func() (string, error) { return filepath.Abs(settings.DataFolder) }
	settings.DataFolder, err = folderOption(options, "user-data", defaultDataFolder)
	if err != nil {
		return nil, err
	}
	client, err := newClient(settings)
	if err != nil {
		return nil, err
	}
	board, err := openBoard(ctx, client, projectPath, filepath.Join(settings.DataFolder, "attachments"))
	if err != nil {
		return nil, err
	}
	return command.run(ctx, board, options, positionals)
}

func folderOption(options options, name string, defaultFolder func() (string, error)) (string, error) {
	if !options.has(name) {
		return defaultFolder()
	}
	folder, err := options.required(name)
	if err != nil {
		return "", err
	}
	return filepath.Abs(folder)
}

func printJSON(output io.Writer, value any) error {
	content, err := encoded(value)
	if err != nil {
		return err
	}
	var indented bytes.Buffer
	if err := json.Indent(&indented, content, "", "  "); err != nil {
		return err
	}
	_, err = indented.WriteTo(output)
	return err
}

func firstOf(positionals []string) string {
	if len(positionals) == 0 {
		return ""
	}
	return positionals[0]
}

func requestedFields(options options) ([]string, error) {
	text, err := options.required("fields")
	if err != nil {
		return nil, err
	}
	names := splitList(text)
	if len(names) == 0 {
		return nil, errors.New("Missing --fields.")
	}
	return names, nil
}

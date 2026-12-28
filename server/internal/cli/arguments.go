package cli

import (
	"errors"
	"fmt"
	"slices"
	"strconv"
	"strings"
)

type options map[string]string

func (options options) has(name string) bool {
	_, isPresent := options[name]
	return isPresent
}

func (options options) required(name string) (string, error) {
	value := strings.TrimSpace(options[name])
	if value == "" {
		return "", fmt.Errorf("Missing --%s.", name)
	}
	return value, nil
}

func parseArguments(arguments, optionNames []string) (options, []string, error) {
	parsed := options{}
	var positionals []string
	for index := 0; index < len(arguments); index++ {
		argument := arguments[index]
		if argument == "--" {
			return parsed, append(positionals, arguments[index+1:]...), nil
		}
		if !strings.HasPrefix(argument, "--") {
			positionals = append(positionals, argument)
			continue
		}
		name, value, hasInlineValue := strings.Cut(strings.TrimPrefix(argument, "--"), "=")
		if !slices.Contains(optionNames, name) {
			return nil, nil, fmt.Errorf("Unknown option '--%s'. Options: --%s", name, strings.Join(optionNames, ", --"))
		}
		if !hasInlineValue {
			index++
			isMissing := index == len(arguments) || strings.HasPrefix(arguments[index], "--")
			if isMissing {
				return nil, nil, fmt.Errorf("Option '--%s' needs a value. Write --%s=<value> if the value starts with --.", name, name)
			}
			value = arguments[index]
		}
		parsed[name] = value
	}
	return parsed, positionals, nil
}

func parseTicketNumber(token string) (int64, error) {
	digits := strings.TrimPrefix(token, "#")
	number, err := strconv.ParseInt(digits, 10, 64)
	isPlainNumber := err == nil && number > 0 && digits == strconv.FormatInt(number, 10)
	if !isPlainNumber {
		return 0, fmt.Errorf("Not a ticket number: %q", token)
	}
	return number, nil
}

func parseTicketNumbers(tokens []string) ([]int64, error) {
	var numbers []int64
	for _, token := range splitList(strings.Join(tokens, ",")) {
		number, err := parseTicketNumber(token)
		if err != nil {
			return nil, err
		}
		if !slices.Contains(numbers, number) {
			numbers = append(numbers, number)
		}
	}
	if len(numbers) == 0 {
		return nil, errors.New("Missing ticket numbers.")
	}
	return numbers, nil
}

func parsePositions(text string) ([]int, error) {
	var positions []int
	for _, token := range splitList(text) {
		position, err := strconv.Atoi(token)
		if err != nil {
			return nil, fmt.Errorf("Not a checklist position: %q", token)
		}
		positions = append(positions, position)
	}
	if len(positions) == 0 {
		return nil, errors.New("Missing checklist positions, such as 1,3.")
	}
	return positions, nil
}

func splitList(text string) []string {
	entries := []string{}
	for _, segment := range strings.Split(text, ",") {
		entry := strings.TrimSpace(segment)
		if entry != "" && !slices.Contains(entries, entry) {
			entries = append(entries, entry)
		}
	}
	return entries
}

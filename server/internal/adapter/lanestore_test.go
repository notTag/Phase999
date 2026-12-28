package adapter

import "testing"

func TestLaneFolderNamesMatchTheApp(t *testing.T) {
	folderNames := map[string]string{
		"In Review/QA":  "In-Review-QA",
		" ../../etc ":   "etc",
		`a\b: "c"?`:     "a-b-c",
		"a - - b--":     "a-b",
		"v1.2.":         "v1.2.",
		"one\u00a0two":  "one-two",
		"...":           "lane",
		"":              "lane",
		"Überprüfung ✓": "Überprüfung-✓",
	}
	for laneName, expected := range folderNames {
		if folderName := laneFolderName(laneName); folderName != expected {
			t.Errorf("#340: %q gave %q, want %q", laneName, folderName, expected)
		}
	}
}

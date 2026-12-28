package testsupport

import (
	"go/parser"
	"go/token"
	"io/fs"
	"path/filepath"
	"strings"
	"testing"
)

func TestOnlyOwningPackagesImportDatabaseDrivers(t *testing.T) {
	owners := map[string]string{
		"github.com/jackc/pgx": "internal/postgres",
		"modernc.org/sqlite":   "internal/migration",
	}
	serverFolder := filepath.Join("..", "..")
	err := filepath.WalkDir(serverFolder, func(path string, entry fs.DirEntry, err error) error {
		if err != nil {
			return err
		}
		relativePath, err := filepath.Rel(serverFolder, path)
		if err != nil {
			return err
		}
		isProductionCode := strings.HasSuffix(path, ".go") && !strings.HasSuffix(path, "_test.go")
		if !isProductionCode || strings.HasPrefix(relativePath, "internal/testsupport") {
			return nil
		}
		file, err := parser.ParseFile(token.NewFileSet(), path, nil, parser.ImportsOnly)
		if err != nil {
			return err
		}
		for _, imported := range file.Imports {
			importPath := strings.Trim(imported.Path.Value, `"`)
			for driver, owner := range owners {
				if strings.HasPrefix(importPath, driver) && filepath.Dir(relativePath) != owner {
					t.Errorf("#338: %s imports %s, which only %s may import", relativePath, driver, owner)
				}
			}
		}
		return nil
	})
	if err != nil {
		t.Fatal(err)
	}
}

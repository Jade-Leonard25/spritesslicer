package main

import (
	"sync"
	"testing"

	"gorm.io/gorm/schema"
)

func TestAuthUniqueConstraintNames(t *testing.T) {
	tests := []struct {
		model  any
		column string
		want   string
	}{
		{model: &AuthUser{}, column: "email", want: "user_email_unique"},
	}

	for _, test := range tests {
		parsed, err := schema.Parse(test.model, &sync.Map{}, authNamingStrategy{})
		if err != nil {
			t.Fatalf("parse model: %v", err)
		}
		field := parsed.LookUpField(test.column)
		if field == nil || !field.Unique {
			t.Errorf("%s.%s should use a unique constraint", parsed.Table, test.column)
			continue
		}
		if got := (authNamingStrategy{}).UniqueName(parsed.Table, field.DBName); got != test.want {
			t.Errorf("unique constraint name = %q, want %q", got, test.want)
		}
	}
}

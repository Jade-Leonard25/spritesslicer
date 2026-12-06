package main

import (
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
	"time"
)

func TestValidFeedbackInput(t *testing.T) {
	tests := []struct {
		name        string
		problemType string
		complaint   string
		want        bool
	}{
		{name: "bug", problemType: "bug", complaint: "The editor crashed.", want: true},
		{name: "question", problemType: "question", complaint: "How do I export?", want: true},
		{name: "idea", problemType: "idea", complaint: "Add a tile palette.", want: true},
		{name: "other", problemType: "other", complaint: "A message.", want: true},
		{name: "unknown type", problemType: "invalid", complaint: "A message.", want: false},
		{name: "empty message", problemType: "bug", complaint: " ", want: false},
		{name: "oversized message", problemType: "bug", complaint: strings.Repeat("x", maxFeedbackMessageLength+1), want: false},
		{name: "unicode length", problemType: "bug", complaint: strings.Repeat("🟪", maxFeedbackMessageLength+1), want: false},
	}

	for _, test := range tests {
		t.Run(test.name, func(t *testing.T) {
			if got := validFeedbackInput(test.problemType, test.complaint); got != test.want {
				t.Fatalf("validFeedbackInput() = %t, want %t", got, test.want)
			}
		})
	}
}

func TestFeedbackHandlerRequiresSession(t *testing.T) {
	handler := requireSession(
		[]byte("a-test-session-signing-key-with-at-least-32-bytes"),
		feedbackHandler(nil),
	)
	request := httptest.NewRequest(http.MethodPost, "/api/feedback", strings.NewReader(
		`{"category":"idea","message":"Add a tile palette."}`,
	))
	response := httptest.NewRecorder()

	handler.ServeHTTP(response, request)
	if response.Code != http.StatusUnauthorized {
		t.Fatalf("unauthenticated feedback status = %d, want %d", response.Code, http.StatusUnauthorized)
	}
}

func TestFeedbackHandlerRejectsInvalidCategoryBeforeDatabaseAccess(t *testing.T) {
	key := []byte("a-test-session-signing-key-with-at-least-32-bytes")
	user := authenticatedUser{ID: "user-123", Email: "player@example.com", Name: "Player"}
	token, err := newDashboardSessionToken(user, key, time.Now().Add(time.Hour))
	if err != nil {
		t.Fatal(err)
	}
	handler := requireSession(key, feedbackHandler(nil))
	request := httptest.NewRequest(http.MethodPost, "/api/feedback", strings.NewReader(
		`{"problem_type":"invalid","complaint":"A message."}`,
	))
	request.Header.Set("Authorization", "Bearer "+token)
	response := httptest.NewRecorder()

	handler.ServeHTTP(response, request)
	if response.Code != http.StatusBadRequest {
		t.Fatalf("invalid feedback status = %d, want %d", response.Code, http.StatusBadRequest)
	}
}

func TestNewUUID(t *testing.T) {
	value, err := newUUID()
	if err != nil {
		t.Fatal(err)
	}
	if !isValidUUID(value) {
		t.Fatalf("generated ID %q is not a UUID", value)
	}
	if value[14] != '4' {
		t.Fatalf("generated UUID version = %q, want 4", value[14])
	}
}

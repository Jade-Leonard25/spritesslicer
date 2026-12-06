package main

import (
	"context"
	"encoding/json"
	"io"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
	"time"

	"golang.org/x/oauth2"
)

type testRoundTripper func(*http.Request) (*http.Response, error)

func (roundTrip testRoundTripper) RoundTrip(request *http.Request) (*http.Response, error) {
	return roundTrip(request)
}

func TestPasswordHashRoundTrip(t *testing.T) {
	password := "Caf\u00e9 passphrase"
	hash, err := hashPassword(password)
	if err != nil {
		t.Fatal(err)
	}
	if !verifyPassword(hash, "Cafe\u0301 passphrase") {
		t.Fatal("expected normalized password to verify")
	}
	if verifyPassword(hash, "wrong passphrase") {
		t.Fatal("expected wrong password to fail")
	}
	if verifyPassword("not-a-valid-hash", password) {
		t.Fatal("expected malformed hash to fail")
	}
}

func TestVerifyExistingScryptPasswordHash(t *testing.T) {
	hash := "0123456789abcdef0123456789abcdef:3482ec07de755a58b6d105fe4e7d4162a1484cc2897a3dad4e767241b4a88feec6dd266b27f1255aeedf28d6bea1a4d8a8293e644173d5b60385f458996db198"
	if !verifyPassword(hash, "Café passphrase") {
		t.Fatal("expected existing scrypt password hash to verify")
	}
}

func TestDashboardSessionTokenVerification(t *testing.T) {
	key := []byte("a-test-session-signing-key-with-at-least-32-bytes")
	user := authenticatedUser{ID: "user-123", Email: "player@example.com", Name: "Player"}
	now := time.Now()
	token, err := newDashboardSessionToken(user, key, now.Add(time.Hour))
	if err != nil {
		t.Fatal(err)
	}

	handler := requireSession(key, http.HandlerFunc(currentUserHandler))
	request := httptest.NewRequest(http.MethodGet, "/api/me", nil)
	request.Header.Set("Authorization", "Bearer "+token)
	response := httptest.NewRecorder()
	handler.ServeHTTP(response, request)
	if response.Code != http.StatusOK {
		t.Fatalf("valid session status = %d, want %d", response.Code, http.StatusOK)
	}
	var result struct {
		User authenticatedUser `json:"user"`
	}
	if err := json.Unmarshal(response.Body.Bytes(), &result); err != nil {
		t.Fatal(err)
	}
	if result.User != user {
		t.Fatalf("authenticated user = %#v, want %#v", result.User, user)
	}

	if _, ok := verifyDashboardSessionToken(token+"x", key, now); ok {
		t.Fatal("expected a modified token to fail verification")
	}
	expiredToken, err := newDashboardSessionToken(user, key, now.Add(-time.Second))
	if err != nil {
		t.Fatal(err)
	}
	if _, ok := verifyDashboardSessionToken(expiredToken, key, now); ok {
		t.Fatal("expected an expired token to fail verification")
	}
}

func TestGitHubProfileUsesVerifiedEmail(t *testing.T) {
	ctx := context.WithValue(context.Background(), oauth2.HTTPClient, &http.Client{
		Transport: testRoundTripper(func(request *http.Request) (*http.Response, error) {
			if request.Header.Get("Authorization") != "Bearer access-token" {
				t.Fatalf("authorization header = %q", request.Header.Get("Authorization"))
			}
			body := `{"id":123,"login":"sprite-user","name":"","email":"unverified@example.com"}`
			if request.URL.Path == "/user/emails" {
				body = `[{"email":"primary@example.com","primary":true,"verified":false},{"email":"verified@example.com","primary":false,"verified":true}]`
			}
			return &http.Response{
				StatusCode: http.StatusOK,
				Header:     make(http.Header),
				Body:       io.NopCloser(strings.NewReader(body)),
				Request:    request,
			}, nil
		}),
	})
	service := &authService{github: &oauth2.Config{}}
	profile, err := service.githubProfile(ctx, &oauth2.Token{AccessToken: "access-token"})
	if err != nil {
		t.Fatal(err)
	}
	if profile.Email != "verified@example.com" {
		t.Fatalf("profile email = %q, want verified email", profile.Email)
	}
	if profile.Name != "sprite-user" {
		t.Fatalf("profile name = %q, want GitHub login fallback", profile.Name)
	}
}

func TestAuthProvidersOnlyExposeConfigurationStatus(t *testing.T) {
	service := &authService{
		google: &oauth2.Config{ClientID: "google-id", ClientSecret: "google-secret"},
		github: &oauth2.Config{ClientID: "github-id"},
	}
	request := httptest.NewRequest(http.MethodGet, "/api/auth/providers", nil)
	response := httptest.NewRecorder()
	service.authProviders(response, request)
	if response.Code != http.StatusOK {
		t.Fatalf("provider status = %d, want %d", response.Code, http.StatusOK)
	}
	var result map[string]bool
	if err := json.Unmarshal(response.Body.Bytes(), &result); err != nil {
		t.Fatal(err)
	}
	if !result["google"] || result["github"] {
		t.Fatalf("configured providers = %#v, want Google only", result)
	}
	if strings.Contains(response.Body.String(), "google-secret") {
		t.Fatal("provider status must not reveal OAuth credentials")
	}
}

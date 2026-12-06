package main

import (
	"net/http"
	"net/http/httptest"
	"testing"
	"time"
)

func TestCommunityNotificationRoutesRequireSession(t *testing.T) {
	key := []byte("a-test-session-signing-key-with-at-least-32-bytes")
	for _, test := range []struct {
		method  string
		path    string
		handler http.Handler
	}{
		{method: http.MethodGet, path: "/api/notifications", handler: listCommunityNotificationsHandler(nil)},
		{method: http.MethodPost, path: "/api/notifications/123e4567-e89b-42d3-a456-426614174000/read", handler: markCommunityNotificationReadHandler(nil)},
	} {
		request := httptest.NewRequest(test.method, test.path, nil)
		response := httptest.NewRecorder()
		requireSession(key, test.handler).ServeHTTP(response, request)
		if response.Code != http.StatusUnauthorized {
			t.Errorf("%s status = %d, want %d", test.path, response.Code, http.StatusUnauthorized)
		}
	}
}

func TestCommunityNotificationsSkipSelfActivity(t *testing.T) {
	if err := createCommunityNotification(nil, "author-id", "author-id", "Author", "post-id", "like", time.Now()); err != nil {
		t.Fatal(err)
	}
}

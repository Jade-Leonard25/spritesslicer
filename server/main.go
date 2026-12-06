package main

import (
	"context"
	"errors"
	"fmt"
	"log"
	"net/http"
	"net/url"
	"os"
	"os/signal"
	"strings"
	"syscall"
	"time"

	"github.com/joho/godotenv"
	"golang.org/x/oauth2"
	"golang.org/x/oauth2/github"
	"golang.org/x/oauth2/google"
	"gorm.io/driver/postgres"
	"gorm.io/gorm"
)

func main() {
	if err := run(); err != nil {
		log.Fatal(err)
	}
}

func run() error {
	if err := godotenv.Load(); err != nil && !errors.Is(err, os.ErrNotExist) {
		return fmt.Errorf("load .env: %w", err)
	}

	databaseURL := strings.TrimSpace(os.Getenv("DATABASE_URL"))
	if databaseURL == "" {
		return errors.New("DATABASE_URL is required")
	}

	port := strings.TrimSpace(os.Getenv("PORT"))
	if port == "" {
		port = "8080"
	}

	apiBaseURL := strings.TrimSpace(os.Getenv("PUBLIC_API_URL"))
	if apiBaseURL == "" {
		apiBaseURL = "http://localhost:" + port
	}
	apiBaseURL, err := normalizeOrigin(apiBaseURL)
	if err != nil {
		return fmt.Errorf("invalid PUBLIC_API_URL: %w", err)
	}

	dashboardURL := strings.TrimSpace(os.Getenv("PUBLIC_DASHBOARD_URL"))
	if dashboardURL == "" {
		dashboardURL = "https://dashboard-spriteslicer.netlify.app"
	}
	dashboardURL, err = normalizeOrigin(dashboardURL)
	if err != nil {
		return fmt.Errorf("invalid PUBLIC_DASHBOARD_URL: %w", err)
	}

	sessionSigningKey := []byte(strings.TrimSpace(os.Getenv("SESSION_SIGNING_KEY")))
	if len(sessionSigningKey) < 32 {
		return errors.New("SESSION_SIGNING_KEY must contain at least 32 bytes")
	}

	allowedOrigins, err := parseAllowedOrigins(os.Getenv("CORS_ALLOWED_ORIGINS"))
	if err != nil {
		return err
	}

	database, err := gorm.Open(postgres.Open(databaseURL), &gorm.Config{
		NamingStrategy: authNamingStrategy{},
	})
	if err != nil {
		return fmt.Errorf("connect to PostgreSQL: %w", err)
	}
	sqlDB, err := database.DB()
	if err != nil {
		return fmt.Errorf("get PostgreSQL connection: %w", err)
	}
	defer sqlDB.Close()
	sqlDB.SetMaxIdleConns(1)

	pingCtx, cancelPing := context.WithTimeout(context.Background(), 10*time.Second)
	defer cancelPing()
	if err := sqlDB.PingContext(pingCtx); err != nil {
		return fmt.Errorf("ping PostgreSQL: %w", err)
	}
	if err := database.AutoMigrate(
		&AuthUser{},
		&AuthAccount{},
		&AuthVerification{},
		&DashboardTicket{},
		&OAuthState{},
		&CommunityPost{},
		&CommunityReply{},
		&CommunityReplyLike{},
		&CommunityLike{},
		&CommunityNotification{},
	); err != nil {
		return fmt.Errorf("auto-migrate auth tables: %w", err)
	}
	sqlDB.SetMaxIdleConns(0)

	auth := &authService{
		database:          database,
		dashboardURL:      dashboardURL,
		sessionSigningKey: sessionSigningKey,
		google: &oauth2.Config{
			ClientID:     os.Getenv("GOOGLE_CLIENT_ID"),
			ClientSecret: os.Getenv("GOOGLE_CLIENT_SECRET"),
			RedirectURL:  apiBaseURL + "/api/auth/google/callback",
			Scopes:       []string{"openid", "email", "profile"},
			Endpoint:     google.Endpoint,
		},
		github: &oauth2.Config{
			ClientID:     os.Getenv("GITHUB_CLIENT_ID"),
			ClientSecret: os.Getenv("GITHUB_CLIENT_SECRET"),
			RedirectURL:  apiBaseURL + "/api/auth/github/callback",
			Scopes:       []string{"read:user", "user:email"},
			Endpoint:     github.Endpoint,
		},
	}

	mux := http.NewServeMux()
	mux.HandleFunc("GET /healthz", healthHandler())
	mux.HandleFunc("GET /api/auth/providers", auth.authProviders)
	mux.HandleFunc("POST /api/auth/signup", auth.signUp)
	mux.HandleFunc("POST /api/auth/signin", auth.signIn)
	mux.HandleFunc("GET /api/auth/google/start", auth.startGoogleSignIn)
	mux.HandleFunc("GET /api/auth/google/callback", auth.googleCallback)
	mux.HandleFunc("GET /api/auth/github/start", auth.startGitHubSignIn)
	mux.HandleFunc("GET /api/auth/github/callback", auth.githubCallback)
	mux.HandleFunc("POST /api/auth/ticket/exchange", auth.exchangeTicket)
	mux.Handle("GET /api/me", requireSession(sessionSigningKey, http.HandlerFunc(currentUserHandler)))
	feedbackEndpoint := requireSession(sessionSigningKey, feedbackHandler(database))
	mux.Handle("POST /feedback", feedbackEndpoint)
	mux.Handle("POST /api/feedback", feedbackEndpoint)
	mux.Handle("GET /api/community/posts", optionalSession(sessionSigningKey, http.HandlerFunc(listCommunityPostsHandler(database))))
	mux.Handle("GET /api/community/posts/{id}", optionalSession(sessionSigningKey, getCommunityPostHandler(database)))
	mux.Handle("GET /api/community/posts/{id}/replies", optionalSession(sessionSigningKey, listCommunityRepliesHandler(database)))
	mux.Handle("POST /api/community/posts/{id}/likes", requireSession(sessionSigningKey, toggleCommunityLikeHandler(database)))
	mux.Handle("POST /api/community/posts/{id}/replies", requireSession(sessionSigningKey, addCommunityReplyHandler(database)))
	mux.Handle("POST /api/community/replies/{id}/likes", requireSession(sessionSigningKey, toggleCommunityReplyLikeHandler(database)))
	mux.Handle("GET /api/notifications", requireSession(sessionSigningKey, listCommunityNotificationsHandler(database)))
	mux.Handle("POST /api/notifications/{id}/read", requireSession(sessionSigningKey, markCommunityNotificationReadHandler(database)))

	server := &http.Server{
		Addr:              ":" + port,
		Handler:           corsMiddleware(allowedOrigins, mux),
		ReadHeaderTimeout: 5 * time.Second,
		ReadTimeout:       15 * time.Second,
		WriteTimeout:      15 * time.Second,
		IdleTimeout:       60 * time.Second,
	}

	serverErrors := make(chan error, 1)
	go func() {
		log.Printf("Go API listening on %s", server.Addr)
		serverErrors <- server.ListenAndServe()
	}()

	shutdownCtx, stop := signal.NotifyContext(context.Background(), os.Interrupt, syscall.SIGTERM)
	defer stop()

	select {
	case err := <-serverErrors:
		if errors.Is(err, http.ErrServerClosed) {
			return nil
		}
		return fmt.Errorf("serve HTTP: %w", err)
	case <-shutdownCtx.Done():
		ctx, cancel := context.WithTimeout(context.Background(), 10*time.Second)
		defer cancel()
		if err := server.Shutdown(ctx); err != nil {
			return fmt.Errorf("shut down HTTP server: %w", err)
		}
		return nil
	}
}

func parseAllowedOrigins(value string) (map[string]struct{}, error) {
	origins := make(map[string]struct{})
	for _, entry := range strings.Split(value, ",") {
		origin := strings.TrimSpace(entry)
		if origin == "" {
			continue
		}
		normalized, err := normalizeOrigin(origin)
		if err != nil {
			return nil, fmt.Errorf("invalid CORS origin %q: %w", origin, err)
		}
		origins[normalized] = struct{}{}
	}
	if len(origins) == 0 {
		return nil, errors.New("CORS_ALLOWED_ORIGINS must contain at least one origin")
	}
	return origins, nil
}

func normalizeOrigin(origin string) (string, error) {
	parsed, err := url.Parse(origin)
	if err != nil {
		return "", err
	}
	if (parsed.Scheme != "http" && parsed.Scheme != "https") ||
		parsed.Host == "" ||
		parsed.User != nil ||
		(parsed.Path != "" && parsed.Path != "/") ||
		parsed.RawQuery != "" ||
		parsed.Fragment != "" {
		return "", errors.New("expected an http or https origin without a path")
	}
	return strings.ToLower(parsed.Scheme) + "://" + strings.ToLower(parsed.Host), nil
}

func corsMiddleware(allowedOrigins map[string]struct{}, next http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		origin := r.Header.Get("Origin")
		if origin != "" {
			normalized, err := normalizeOrigin(origin)
			_, allowed := allowedOrigins[normalized]
			isOAuthCallback := r.Method == http.MethodGet &&
				(r.URL.Path == "/api/auth/google/callback" || r.URL.Path == "/api/auth/github/callback")
			if (err != nil || !allowed) && !isOAuthCallback {
				writeJSON(w, http.StatusForbidden, map[string]string{"error": "origin is not allowed"})
				return
			}
			if err == nil && allowed {
				w.Header().Set("Access-Control-Allow-Origin", normalized)
				w.Header().Set("Vary", "Origin")
			}
		}

		if r.Method == http.MethodOptions {
			w.Header().Set("Access-Control-Allow-Methods", "GET, POST, OPTIONS")
			w.Header().Set("Access-Control-Allow-Headers", "Authorization, Content-Type")
			w.Header().Set("Access-Control-Max-Age", "600")
			w.WriteHeader(http.StatusNoContent)
			return
		}

		next.ServeHTTP(w, r)
	})
}

func healthHandler() http.HandlerFunc {
	return func(w http.ResponseWriter, r *http.Request) {
		writeJSON(w, http.StatusOK, map[string]string{"status": "ok"})
	}
}

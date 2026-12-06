package main

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"log"
	"net/http"
	"net/url"
	"strings"
	"time"

	"github.com/jackc/pgx/v5/pgconn"
	"golang.org/x/oauth2"
	"gorm.io/gorm"
	"gorm.io/gorm/clause"
)

const (
	sessionLifetime        = 8 * time.Hour
	dashboardTicketTTL     = time.Minute
	oauthStateTTL          = 10 * time.Minute
	googleUserInfoEndpoint = "https://www.googleapis.com/oauth2/v2/userinfo"
)

type authService struct {
	database          *gorm.DB
	google            *oauth2.Config
	github            *oauth2.Config
	dashboardURL      string
	sessionSigningKey []byte
}

func (service *authService) authProviders(w http.ResponseWriter, _ *http.Request) {
	writeJSON(w, http.StatusOK, map[string]bool{
		"google": service.google.ClientID != "" && service.google.ClientSecret != "",
		"github": service.github.ClientID != "" && service.github.ClientSecret != "",
	})
}

func (service *authService) signUp(w http.ResponseWriter, r *http.Request) {
	var request struct {
		Name     string `json:"name"`
		Email    string `json:"email"`
		Password string `json:"password"`
		State    string `json:"state"`
	}
	if err := decodeJSON(w, r, &request); err != nil {
		writeJSON(w, http.StatusBadRequest, map[string]string{"error": "invalid request"})
		return
	}

	request.Name = strings.TrimSpace(request.Name)
	request.Email = strings.ToLower(strings.TrimSpace(request.Email))
	if !validateCredentialInput(request.Name, request.Email, request.Password, true) || !isValidState(request.State) {
		writeJSON(w, http.StatusBadRequest, map[string]string{"error": "provide a valid name, email, password, and sign-in state"})
		return
	}

	passwordHash, err := hashPassword(request.Password)
	if err != nil {
		log.Printf("hash account password: %v", err)
		writeJSON(w, http.StatusInternalServerError, map[string]string{"error": "could not create account"})
		return
	}
	userID, err := randomID()
	if err != nil {
		writeJSON(w, http.StatusInternalServerError, map[string]string{"error": "could not create account"})
		return
	}
	now := time.Now()
	user := AuthUser{
		ID:        userID,
		Name:      request.Name,
		Email:     request.Email,
		CreatedAt: now,
		UpdatedAt: now,
	}
	passwordAccount := AuthAccount{
		ID:         userID,
		AccountID:  userID,
		ProviderID: "credential",
		UserID:     userID,
		Password:   &passwordHash,
		CreatedAt:  now,
		UpdatedAt:  now,
	}
	ticket, err := newOpaqueToken()
	if err != nil {
		writeJSON(w, http.StatusInternalServerError, map[string]string{"error": "could not create account"})
		return
	}

	err = service.database.Transaction(func(tx *gorm.DB) error {
		if err := tx.Create(&user).Error; err != nil {
			return err
		}
		if err := tx.Create(&passwordAccount).Error; err != nil {
			return err
		}
		return service.createDashboardTicket(tx, user.ID, ticket, request.State, now)
	})
	if err != nil {
		if isUniqueViolation(err) {
			writeJSON(w, http.StatusConflict, map[string]string{"error": "an account with this email already exists"})
			return
		}
		log.Printf("create account: %v", err)
		writeJSON(w, http.StatusInternalServerError, map[string]string{"error": "could not create account"})
		return
	}
	writeJSON(w, http.StatusCreated, map[string]string{"ticket": ticket, "state": request.State})
}

func (service *authService) signIn(w http.ResponseWriter, r *http.Request) {
	var request struct {
		Email    string `json:"email"`
		Password string `json:"password"`
		State    string `json:"state"`
	}
	if err := decodeJSON(w, r, &request); err != nil {
		writeJSON(w, http.StatusBadRequest, map[string]string{"error": "invalid request"})
		return
	}
	request.Email = strings.ToLower(strings.TrimSpace(request.Email))
	if !validateCredentialInput("", request.Email, request.Password, false) || !isValidState(request.State) {
		writeJSON(w, http.StatusBadRequest, map[string]string{"error": "provide a valid email, password, and sign-in state"})
		return
	}

	var user AuthUser
	err := service.database.Where("email = ?", request.Email).First(&user).Error
	if err != nil && !errors.Is(err, gorm.ErrRecordNotFound) {
		log.Printf("find account for sign-in: %v", err)
		writeJSON(w, http.StatusInternalServerError, map[string]string{"error": "could not sign in"})
		return
	}
	var passwordAccount AuthAccount
	if err == nil {
		err = service.database.Where("user_id = ? AND provider_id = ?", user.ID, "credential").First(&passwordAccount).Error
	}
	if err != nil && !errors.Is(err, gorm.ErrRecordNotFound) {
		log.Printf("load password account: %v", err)
		writeJSON(w, http.StatusInternalServerError, map[string]string{"error": "could not sign in"})
		return
	}
	if err != nil || passwordAccount.Password == nil || !verifyPassword(*passwordAccount.Password, request.Password) {
		writeJSON(w, http.StatusUnauthorized, map[string]string{"error": "email or password is incorrect"})
		return
	}

	ticket, err := newOpaqueToken()
	if err != nil {
		writeJSON(w, http.StatusInternalServerError, map[string]string{"error": "could not sign in"})
		return
	}
	now := time.Now()
	if err := service.database.Transaction(func(tx *gorm.DB) error {
		return service.createDashboardTicket(tx, user.ID, ticket, request.State, now)
	}); err != nil {
		log.Printf("create sign-in ticket: %v", err)
		writeJSON(w, http.StatusInternalServerError, map[string]string{"error": "could not sign in"})
		return
	}
	writeJSON(w, http.StatusOK, map[string]string{"ticket": ticket, "state": request.State})
}

func (service *authService) startGoogleSignIn(w http.ResponseWriter, r *http.Request) {
	if service.google.ClientID == "" || service.google.ClientSecret == "" {
		writeJSON(w, http.StatusServiceUnavailable, map[string]string{"error": "Google sign-in is not configured"})
		return
	}
	dashboardState := r.URL.Query().Get("state")
	if !isValidState(dashboardState) {
		writeJSON(w, http.StatusBadRequest, map[string]string{"error": "valid sign-in state required"})
		return
	}

	state, err := newOpaqueToken()
	if err != nil {
		writeJSON(w, http.StatusInternalServerError, map[string]string{"error": "could not start Google sign-in"})
		return
	}
	now := time.Now()
	oauthState := OAuthState{
		StateHash:      hashOpaqueToken(state),
		DashboardState: dashboardState,
		ExpiresAt:      now.Add(oauthStateTTL),
		CreatedAt:      now,
	}
	if err := service.database.Transaction(func(tx *gorm.DB) error {
		if err := tx.Where("expires_at < ?", now).Delete(&OAuthState{}).Error; err != nil {
			return err
		}
		return tx.Create(&oauthState).Error
	}); err != nil {
		log.Printf("save Google OAuth state: %v", err)
		writeJSON(w, http.StatusInternalServerError, map[string]string{"error": "could not start Google sign-in"})
		return
	}

	http.SetCookie(w, &http.Cookie{
		Name:     "frameslice_oauth_state",
		Value:    state,
		Path:     "/api/auth/google",
		HttpOnly: true,
		Secure:   strings.HasPrefix(service.google.RedirectURL, "https://"),
		SameSite: http.SameSiteLaxMode,
		MaxAge:   int(oauthStateTTL.Seconds()),
	})
	http.Redirect(w, r, service.google.AuthCodeURL(state, oauth2.AccessTypeOnline), http.StatusFound)
}

func (service *authService) startGitHubSignIn(w http.ResponseWriter, r *http.Request) {
	if service.github.ClientID == "" || service.github.ClientSecret == "" {
		writeJSON(w, http.StatusServiceUnavailable, map[string]string{"error": "GitHub sign-in is not configured"})
		return
	}
	dashboardState := r.URL.Query().Get("state")
	if !isValidState(dashboardState) {
		writeJSON(w, http.StatusBadRequest, map[string]string{"error": "valid sign-in state required"})
		return
	}

	state, err := newOpaqueToken()
	if err != nil {
		writeJSON(w, http.StatusInternalServerError, map[string]string{"error": "could not start GitHub sign-in"})
		return
	}
	now := time.Now()
	oauthState := OAuthState{
		StateHash:      hashOpaqueToken(state),
		DashboardState: dashboardState,
		ExpiresAt:      now.Add(oauthStateTTL),
		CreatedAt:      now,
	}
	if err := service.database.Transaction(func(tx *gorm.DB) error {
		if err := tx.Where("expires_at < ?", now).Delete(&OAuthState{}).Error; err != nil {
			return err
		}
		return tx.Create(&oauthState).Error
	}); err != nil {
		log.Printf("save GitHub OAuth state: %v", err)
		writeJSON(w, http.StatusInternalServerError, map[string]string{"error": "could not start GitHub sign-in"})
		return
	}

	http.SetCookie(w, &http.Cookie{
		Name:     "frameslice_github_oauth_state",
		Value:    state,
		Path:     "/api/auth/github",
		HttpOnly: true,
		Secure:   strings.HasPrefix(service.github.RedirectURL, "https://"),
		SameSite: http.SameSiteLaxMode,
		MaxAge:   int(oauthStateTTL.Seconds()),
	})
	http.Redirect(w, r, service.github.AuthCodeURL(state), http.StatusFound)
}

func (service *authService) githubCallback(w http.ResponseWriter, r *http.Request) {
	state := r.URL.Query().Get("state")
	cookie, cookieErr := r.Cookie("frameslice_github_oauth_state")
	if state == "" || cookieErr != nil || cookie.Value != state {
		http.Redirect(w, r, service.dashboardURL+"/auth/error", http.StatusFound)
		return
	}
	http.SetCookie(w, &http.Cookie{
		Name:     "frameslice_github_oauth_state",
		Value:    "",
		Path:     "/api/auth/github",
		HttpOnly: true,
		Secure:   strings.HasPrefix(service.github.RedirectURL, "https://"),
		SameSite: http.SameSiteLaxMode,
		MaxAge:   -1,
	})

	var savedState OAuthState
	now := time.Now()
	err := service.database.Transaction(func(tx *gorm.DB) error {
		if err := tx.Clauses(clause.Locking{Strength: "UPDATE"}).
			Where("state_hash = ? AND expires_at > ?", hashOpaqueToken(state), now).
			First(&savedState).Error; err != nil {
			return err
		}
		return tx.Delete(&savedState).Error
	})
	if err != nil || r.URL.Query().Get("error") != "" {
		if err != nil {
			log.Printf("load GitHub OAuth state: %v", err)
		}
		http.Redirect(w, r, service.dashboardURL+"/auth/error", http.StatusFound)
		return
	}
	code := r.URL.Query().Get("code")
	if code == "" {
		http.Redirect(w, r, service.dashboardURL+"/auth/error", http.StatusFound)
		return
	}

	ctx, cancel := context.WithTimeout(r.Context(), 15*time.Second)
	defer cancel()
	token, err := service.github.Exchange(ctx, code)
	if err != nil {
		log.Printf("exchange GitHub authorization code: %v", err)
		http.Redirect(w, r, service.dashboardURL+"/auth/error", http.StatusFound)
		return
	}
	profile, err := service.githubProfile(ctx, token)
	if err != nil {
		log.Printf("load GitHub profile: %v", err)
		http.Redirect(w, r, service.dashboardURL+"/auth/error", http.StatusFound)
		return
	}

	ticket, err := newOpaqueToken()
	if err != nil {
		http.Redirect(w, r, service.dashboardURL+"/auth/error", http.StatusFound)
		return
	}
	_, err = service.findOrCreateGitHubUser(profile, ticket, savedState.DashboardState)
	if err != nil {
		log.Printf("complete GitHub sign-in: %v", err)
		http.Redirect(w, r, service.dashboardURL+"/auth/error", http.StatusFound)
		return
	}
	http.Redirect(w, r, dashboardCallbackURL(service.dashboardURL, ticket, savedState.DashboardState), http.StatusFound)
}

type githubProfile struct {
	ID        int64  `json:"id"`
	Login     string `json:"login"`
	Name      string `json:"name"`
	AvatarURL string `json:"avatar_url"`
	Email     string `json:"-"`
}

type githubEmail struct {
	Email    string `json:"email"`
	Primary  bool   `json:"primary"`
	Verified bool   `json:"verified"`
}

func (service *authService) githubProfile(ctx context.Context, token *oauth2.Token) (githubProfile, error) {
	var profile githubProfile
	client := service.github.Client(ctx, token)
	request, err := http.NewRequestWithContext(ctx, http.MethodGet, "https://api.github.com/user", nil)
	if err != nil {
		return profile, err
	}
	request.Header.Set("Accept", "application/vnd.github+json")
	response, err := client.Do(request)
	if err != nil {
		return profile, err
	}
	defer response.Body.Close()
	if response.StatusCode != http.StatusOK {
		return profile, fmt.Errorf("GitHub user endpoint returned HTTP %d", response.StatusCode)
	}
	if err := json.NewDecoder(io.LimitReader(response.Body, 1<<20)).Decode(&profile); err != nil {
		return profile, err
	}
	if profile.ID <= 0 {
		return profile, errors.New("GitHub returned an invalid user ID")
	}

	request, err = http.NewRequestWithContext(ctx, http.MethodGet, "https://api.github.com/user/emails", nil)
	if err != nil {
		return profile, err
	}
	request.Header.Set("Accept", "application/vnd.github+json")
	response, err = client.Do(request)
	if err != nil {
		return profile, err
	}
	defer response.Body.Close()
	if response.StatusCode != http.StatusOK {
		return profile, fmt.Errorf("GitHub email endpoint returned HTTP %d", response.StatusCode)
	}
	var emails []githubEmail
	if err := json.NewDecoder(io.LimitReader(response.Body, 1<<20)).Decode(&emails); err != nil {
		return profile, err
	}
	for _, email := range emails {
		if email.Primary && email.Verified && isValidEmail(strings.ToLower(strings.TrimSpace(email.Email))) {
			profile.Email = strings.ToLower(strings.TrimSpace(email.Email))
			break
		}
	}
	if profile.Email == "" {
		for _, email := range emails {
			if email.Verified && isValidEmail(strings.ToLower(strings.TrimSpace(email.Email))) {
				profile.Email = strings.ToLower(strings.TrimSpace(email.Email))
				break
			}
		}
	}
	if profile.Email == "" {
		return profile, errors.New("GitHub did not return a verified email")
	}
	profile.Name = strings.TrimSpace(profile.Name)
	if profile.Name == "" {
		profile.Name = strings.TrimSpace(profile.Login)
	}
	if profile.Name == "" {
		profile.Name = profile.Email
	}
	return profile, nil
}

func (service *authService) findOrCreateGitHubUser(profile githubProfile, ticket, state string) (AuthUser, error) {
	var user AuthUser
	now := time.Now()
	err := service.database.Transaction(func(tx *gorm.DB) error {
		var account AuthAccount
		err := tx.Where("provider_id = ? AND account_id = ?", "github", fmt.Sprint(profile.ID)).First(&account).Error
		if err == nil {
			if err := tx.First(&user, "id = ?", account.UserID).Error; err != nil {
				return err
			}
			return service.createDashboardTicket(tx, user.ID, ticket, state, now)
		}
		if !errors.Is(err, gorm.ErrRecordNotFound) {
			return err
		}

		err = tx.Where("email = ?", profile.Email).First(&user).Error
		if errors.Is(err, gorm.ErrRecordNotFound) {
			userID, err := randomID()
			if err != nil {
				return err
			}
			user = AuthUser{
				ID:            userID,
				Name:          profile.Name,
				Email:         profile.Email,
				EmailVerified: true,
				CreatedAt:     now,
				UpdatedAt:     now,
			}
			if profile.AvatarURL != "" {
				user.Image = &profile.AvatarURL
			}
			if err := tx.Create(&user).Error; err != nil {
				return err
			}
		} else if err != nil {
			return err
		} else {
			user.EmailVerified = true
			user.UpdatedAt = now
			if user.Image == nil && profile.AvatarURL != "" {
				user.Image = &profile.AvatarURL
			}
			if err := tx.Save(&user).Error; err != nil {
				return err
			}
		}

		accountID, err := randomID()
		if err != nil {
			return err
		}
		account = AuthAccount{
			ID:         accountID,
			AccountID:  fmt.Sprint(profile.ID),
			ProviderID: "github",
			UserID:     user.ID,
			CreatedAt:  now,
			UpdatedAt:  now,
		}
		if err := tx.Create(&account).Error; err != nil {
			return err
		}
		return service.createDashboardTicket(tx, user.ID, ticket, state, now)
	})
	return user, err
}

func (service *authService) googleCallback(w http.ResponseWriter, r *http.Request) {
	state := r.URL.Query().Get("state")
	cookie, cookieErr := r.Cookie("frameslice_oauth_state")
	if state == "" || cookieErr != nil || cookie.Value != state {
		http.Redirect(w, r, service.dashboardURL+"/auth/error", http.StatusFound)
		return
	}
	http.SetCookie(w, &http.Cookie{
		Name:     "frameslice_oauth_state",
		Value:    "",
		Path:     "/api/auth/google",
		HttpOnly: true,
		Secure:   strings.HasPrefix(service.google.RedirectURL, "https://"),
		SameSite: http.SameSiteLaxMode,
		MaxAge:   -1,
	})

	var savedState OAuthState
	now := time.Now()
	err := service.database.Transaction(func(tx *gorm.DB) error {
		if err := tx.Clauses(clause.Locking{Strength: "UPDATE"}).
			Where("state_hash = ? AND expires_at > ?", hashOpaqueToken(state), now).
			First(&savedState).Error; err != nil {
			return err
		}
		return tx.Delete(&savedState).Error
	})
	if err != nil {
		http.Redirect(w, r, service.dashboardURL+"/auth/error", http.StatusFound)
		return
	}
	if r.URL.Query().Get("error") != "" {
		http.Redirect(w, r, service.dashboardURL+"/auth/error", http.StatusFound)
		return
	}
	code := r.URL.Query().Get("code")
	if code == "" {
		http.Redirect(w, r, service.dashboardURL+"/auth/error", http.StatusFound)
		return
	}

	ctx, cancel := context.WithTimeout(r.Context(), 15*time.Second)
	defer cancel()
	token, err := service.google.Exchange(ctx, code)
	if err != nil {
		log.Printf("exchange Google authorization code: %v", err)
		http.Redirect(w, r, service.dashboardURL+"/auth/error", http.StatusFound)
		return
	}
	profile, err := service.googleProfile(ctx, token)
	if err != nil || !profile.VerifiedEmail || profile.ID == "" {
		if err != nil {
			log.Printf("load Google profile: %v", err)
		}
		http.Redirect(w, r, service.dashboardURL+"/auth/error", http.StatusFound)
		return
	}

	ticket, err := newOpaqueToken()
	if err != nil {
		http.Redirect(w, r, service.dashboardURL+"/auth/error", http.StatusFound)
		return
	}
	_, err = service.findOrCreateGoogleUser(profile, ticket, savedState.DashboardState)
	if err != nil {
		log.Printf("complete Google sign-in: %v", err)
		http.Redirect(w, r, service.dashboardURL+"/auth/error", http.StatusFound)
		return
	}
	http.Redirect(w, r, dashboardCallbackURL(service.dashboardURL, ticket, savedState.DashboardState), http.StatusFound)
}

type googleProfile struct {
	ID            string `json:"id"`
	Email         string `json:"email"`
	VerifiedEmail bool   `json:"verified_email"`
	Name          string `json:"name"`
	Picture       string `json:"picture"`
}

func (service *authService) googleProfile(ctx context.Context, token *oauth2.Token) (googleProfile, error) {
	var profile googleProfile
	request, err := http.NewRequestWithContext(ctx, http.MethodGet, googleUserInfoEndpoint, nil)
	if err != nil {
		return profile, err
	}
	response, err := service.google.Client(ctx, token).Do(request)
	if err != nil {
		return profile, err
	}
	defer response.Body.Close()
	if response.StatusCode != http.StatusOK {
		return profile, fmt.Errorf("Google user-info returned HTTP %d", response.StatusCode)
	}
	if err := json.NewDecoder(io.LimitReader(response.Body, 1<<20)).Decode(&profile); err != nil {
		return profile, err
	}
	profile.Email = strings.ToLower(strings.TrimSpace(profile.Email))
	if !isValidEmail(profile.Email) {
		return profile, errors.New("Google returned an invalid email")
	}
	return profile, nil
}

func (service *authService) findOrCreateGoogleUser(profile googleProfile, ticket, state string) (AuthUser, error) {
	var user AuthUser
	now := time.Now()
	err := service.database.Transaction(func(tx *gorm.DB) error {
		var account AuthAccount
		err := tx.Where("provider_id = ? AND account_id = ?", "google", profile.ID).First(&account).Error
		if err == nil {
			if err := tx.First(&user, "id = ?", account.UserID).Error; err != nil {
				return err
			}
			return service.createDashboardTicket(tx, user.ID, ticket, state, now)
		}
		if !errors.Is(err, gorm.ErrRecordNotFound) {
			return err
		}

		err = tx.Where("email = ?", profile.Email).First(&user).Error
		if errors.Is(err, gorm.ErrRecordNotFound) {
			userID, err := randomID()
			if err != nil {
				return err
			}
			name := strings.TrimSpace(profile.Name)
			if name == "" {
				name = profile.Email
			}
			user = AuthUser{
				ID:            userID,
				Name:          name,
				Email:         profile.Email,
				EmailVerified: true,
				CreatedAt:     now,
				UpdatedAt:     now,
			}
			if profile.Picture != "" {
				user.Image = &profile.Picture
			}
			if err := tx.Create(&user).Error; err != nil {
				return err
			}
		} else if err != nil {
			return err
		} else {
			user.EmailVerified = true
			user.UpdatedAt = now
			if user.Image == nil && profile.Picture != "" {
				user.Image = &profile.Picture
			}
			if err := tx.Save(&user).Error; err != nil {
				return err
			}
		}

		accountID, err := randomID()
		if err != nil {
			return err
		}
		account = AuthAccount{
			ID:         accountID,
			AccountID:  profile.ID,
			ProviderID: "google",
			UserID:     user.ID,
			CreatedAt:  now,
			UpdatedAt:  now,
		}
		if err := tx.Create(&account).Error; err != nil {
			return err
		}
		return service.createDashboardTicket(tx, user.ID, ticket, state, now)
	})
	return user, err
}

func (service *authService) exchangeTicket(w http.ResponseWriter, r *http.Request) {
	var request struct {
		Ticket string `json:"ticket"`
		State  string `json:"state"`
	}
	if err := decodeJSON(w, r, &request); err != nil {
		writeJSON(w, http.StatusBadRequest, map[string]string{"error": "invalid ticket exchange request"})
		return
	}
	if _, ok := decodeToken(request.Ticket); !ok || !isValidState(request.State) {
		writeJSON(w, http.StatusBadRequest, map[string]string{"error": "invalid ticket exchange request"})
		return
	}

	now := time.Now()
	var user AuthUser
	err := service.database.Transaction(func(tx *gorm.DB) error {
		var ticket DashboardTicket
		if err := tx.Clauses(clause.Locking{Strength: "UPDATE"}).
			Where("token_hash = ? AND state = ? AND expires_at > ?", hashOpaqueToken(request.Ticket), request.State, now).
			First(&ticket).Error; err != nil {
			return err
		}
		if err := tx.Delete(&ticket).Error; err != nil {
			return err
		}
		if err := tx.First(&user, "id = ?", ticket.UserID).Error; err != nil {
			return err
		}
		return nil
	})
	if err != nil {
		if !errors.Is(err, gorm.ErrRecordNotFound) {
			log.Printf("exchange dashboard ticket: %v", err)
		}
		writeJSON(w, http.StatusUnauthorized, map[string]string{"error": "sign-in ticket is invalid or expired"})
		return
	}
	token, err := newDashboardSessionToken(
		authenticatedUser{ID: user.ID, Email: user.Email, Name: user.Name},
		service.sessionSigningKey,
		now.Add(sessionLifetime),
	)
	if err != nil {
		log.Printf("sign dashboard session: %v", err)
		writeJSON(w, http.StatusInternalServerError, map[string]string{"error": "could not complete sign-in"})
		return
	}

	writeJSON(w, http.StatusOK, map[string]any{
		"token": token,
		"user":  authenticatedUser{ID: user.ID, Email: user.Email, Name: user.Name},
	})
}

func (service *authService) createDashboardTicket(tx *gorm.DB, userID, ticket, state string, now time.Time) error {
	if err := tx.Where("expires_at < ?", now).Delete(&DashboardTicket{}).Error; err != nil {
		return err
	}
	return tx.Create(&DashboardTicket{
		TokenHash: hashOpaqueToken(ticket),
		State:     state,
		ExpiresAt: now.Add(dashboardTicketTTL),
		UserID:    userID,
	}).Error
}

func dashboardCallbackURL(baseURL, ticket, state string) string {
	return baseURL + "/auth/callback?ticket=" + url.QueryEscape(ticket) + "&state=" + url.QueryEscape(state)
}

func isUniqueViolation(err error) bool {
	var postgresError *pgconn.PgError
	return errors.As(err, &postgresError) && postgresError.Code == "23505"
}

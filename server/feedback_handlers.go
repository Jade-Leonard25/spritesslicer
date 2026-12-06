package main

import (
	"crypto/rand"
	"encoding/hex"
	"log"
	"net/http"
	"strings"
	"time"
	"unicode/utf8"

	"gorm.io/gorm"
)

const maxFeedbackMessageLength = 2000

func feedbackHandler(database *gorm.DB) http.HandlerFunc {
	return func(w http.ResponseWriter, r *http.Request) {
		user, ok := dashboardClaimsFromContext(r.Context())
		if !ok {
			writeJSON(w, http.StatusUnauthorized, map[string]string{"error": "authentication required"})
			return
		}

		var request struct {
			Username    string `json:"username"`
			Email       string `json:"email"`
			ProblemType string `json:"problem_type"`
			Complaint   string `json:"complaint"`
		}
		if err := decodeJSON(w, r, &request); err != nil {
			writeJSON(w, http.StatusBadRequest, map[string]string{"error": "invalid feedback request"})
			return
		}

		request.ProblemType = strings.ToLower(strings.TrimSpace(request.ProblemType))
		request.Complaint = strings.TrimSpace(request.Complaint)
		if !validFeedbackInput(request.ProblemType, request.Complaint) {
			writeJSON(w, http.StatusBadRequest, map[string]string{"error": "choose a problem type and enter a message of up to 2000 characters"})
			return
		}

		id, err := newUUID()
		if err != nil {
			log.Printf("create feedback ID: %v", err)
			writeJSON(w, http.StatusInternalServerError, map[string]string{"error": "could not submit feedback"})
			return
		}
		post := CommunityPost{
			ID:          id,
			UserID:      user.ID,
			Username:    user.Name,
			Email:       user.Email,
			ProblemType: request.ProblemType,
			Complaint:   request.Complaint,
			CreatedAt:   time.Now(),
		}
		if err := database.Create(&post).Error; err != nil {
			log.Printf("save feedback: %v", err)
			writeJSON(w, http.StatusInternalServerError, map[string]string{"error": "could not submit feedback"})
			return
		}
		writeJSON(w, http.StatusCreated, map[string]string{"id": id, "message": "feedback submitted"})
	}
}

func validFeedbackInput(category, message string) bool {
	switch category {
	case "bug", "crash", "account", "question", "idea", "other":
	default:
		return false
	}
	message = strings.TrimSpace(message)
	length := utf8.RuneCountInString(message)
	return length > 0 && length <= maxFeedbackMessageLength
}

func newUUID() (string, error) {
	value := make([]byte, 16)
	if _, err := rand.Read(value); err != nil {
		return "", err
	}
	value[6] = (value[6] & 0x0f) | 0x40
	value[8] = (value[8] & 0x3f) | 0x80
	encoded := hex.EncodeToString(value)
	return encoded[:8] + "-" + encoded[8:12] + "-" + encoded[12:16] + "-" + encoded[16:20] + "-" + encoded[20:], nil
}

func isValidUUID(value string) bool {
	if len(value) != 36 || value[8] != '-' || value[13] != '-' || value[18] != '-' || value[23] != '-' {
		return false
	}
	_, err := hex.DecodeString(strings.ReplaceAll(value, "-", ""))
	return err == nil
}

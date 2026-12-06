package main

import (
	"errors"
	"log"
	"net/http"
	"strings"
	"time"
	"unicode/utf8"

	"gorm.io/gorm"
	"gorm.io/gorm/clause"
)

const (
	maxCommunityPosts   = 50
	maxCommunityReplies = 50
)

type communityPostResponse struct {
	ID          string    `json:"id"`
	Username    string    `json:"username"`
	ProblemType string    `json:"problem_type"`
	Complaint   string    `json:"complaint"`
	CreatedAt   time.Time `json:"created_at"`
	Likes       int64     `json:"likes"`
	Replies     int64     `json:"replies"`
	LikedByMe   bool      `json:"liked_by_me"`
}

type communityReplyResponse struct {
	ID        string    `json:"id"`
	Username  string    `json:"username"`
	Message   string    `json:"message"`
	CreatedAt time.Time `json:"created_at"`
}

func listCommunityPostsHandler(database *gorm.DB) http.HandlerFunc {
	return func(w http.ResponseWriter, r *http.Request) {
		var posts []CommunityPost
		if err := database.Order("created_at DESC").Limit(maxCommunityPosts).Find(&posts).Error; err != nil {
			log.Printf("list community posts: %v", err)
			writeJSON(w, http.StatusInternalServerError, map[string]string{"error": "could not load community posts"})
			return
		}

		result := make([]communityPostResponse, 0, len(posts))
		if len(posts) == 0 {
			writeJSON(w, http.StatusOK, map[string]any{"posts": result})
			return
		}

		postIDs := make([]string, 0, len(posts))
		for _, post := range posts {
			postIDs = append(postIDs, post.ID)
		}
		type countRow struct {
			PostID string `gorm:"column:post_id"`
			Count  int64  `gorm:"column:count"`
		}
		var likeCounts, replyCounts []countRow
		if err := database.Model(&CommunityLike{}).
			Select("post_id, COUNT(*) AS count").
			Where("post_id IN ?", postIDs).
			Group("post_id").
			Scan(&likeCounts).Error; err != nil {
			log.Printf("count community likes: %v", err)
			writeJSON(w, http.StatusInternalServerError, map[string]string{"error": "could not load community posts"})
			return
		}
		if err := database.Model(&CommunityReply{}).
			Select("post_id, COUNT(*) AS count").
			Where("post_id IN ?", postIDs).
			Group("post_id").
			Scan(&replyCounts).Error; err != nil {
			log.Printf("count community replies: %v", err)
			writeJSON(w, http.StatusInternalServerError, map[string]string{"error": "could not load community posts"})
			return
		}

		likesByPost := make(map[string]int64, len(likeCounts))
		for _, count := range likeCounts {
			likesByPost[count.PostID] = count.Count
		}
		repliesByPost := make(map[string]int64, len(replyCounts))
		for _, count := range replyCounts {
			repliesByPost[count.PostID] = count.Count
		}

		likedByMe := make(map[string]bool)
		if user, ok := dashboardClaimsFromContext(r.Context()); ok {
			var likedPostIDs []string
			if err := database.Model(&CommunityLike{}).
				Where("user_id = ? AND post_id IN ?", user.ID, postIDs).
				Pluck("post_id", &likedPostIDs).Error; err != nil {
				log.Printf("load current user's community likes: %v", err)
				writeJSON(w, http.StatusInternalServerError, map[string]string{"error": "could not load community posts"})
				return
			}
			for _, postID := range likedPostIDs {
				likedByMe[postID] = true
			}
		}

		for _, post := range posts {
			result = append(result, communityPostResponse{
				ID:          post.ID,
				Username:    post.Username,
				ProblemType: post.ProblemType,
				Complaint:   post.Complaint,
				CreatedAt:   post.CreatedAt,
				Likes:       likesByPost[post.ID],
				Replies:     repliesByPost[post.ID],
				LikedByMe:   likedByMe[post.ID],
			})
		}
		writeJSON(w, http.StatusOK, map[string]any{"posts": result})
	}
}

func listCommunityRepliesHandler(database *gorm.DB) http.HandlerFunc {
	return func(w http.ResponseWriter, r *http.Request) {
		postID := r.PathValue("id")
		if !isValidUUID(postID) {
			writeJSON(w, http.StatusBadRequest, map[string]string{"error": "invalid community post ID"})
			return
		}
		if _, ok := loadCommunityPost(w, database, postID); !ok {
			return
		}

		var replies []CommunityReply
		if err := database.Where("post_id = ?", postID).
			Order("created_at ASC").
			Limit(maxCommunityReplies).
			Find(&replies).Error; err != nil {
			log.Printf("list replies for community post %s: %v", postID, err)
			writeJSON(w, http.StatusInternalServerError, map[string]string{"error": "could not load replies"})
			return
		}
		result := make([]communityReplyResponse, 0, len(replies))
		for _, reply := range replies {
			result = append(result, communityReplyResponse{
				ID:        reply.ID,
				Username:  reply.Username,
				Message:   reply.Message,
				CreatedAt: reply.CreatedAt,
			})
		}
		writeJSON(w, http.StatusOK, map[string]any{"replies": result})
	}
}

func toggleCommunityLikeHandler(database *gorm.DB) http.HandlerFunc {
	return func(w http.ResponseWriter, r *http.Request) {
		postID := r.PathValue("id")
		if !isValidUUID(postID) {
			writeJSON(w, http.StatusBadRequest, map[string]string{"error": "invalid community post ID"})
			return
		}
		post, ok := loadCommunityPost(w, database, postID)
		if !ok {
			return
		}
		user, ok := dashboardClaimsFromContext(r.Context())
		if !ok {
			writeJSON(w, http.StatusUnauthorized, map[string]string{"error": "authentication required"})
			return
		}

		liked := false
		err := database.Transaction(func(tx *gorm.DB) error {
			var existing CommunityLike
			err := tx.Where("post_id = ? AND user_id = ?", post.ID, user.ID).First(&existing).Error
			if err == nil {
				if err := tx.Delete(&existing).Error; err != nil {
					return err
				}
				return nil
			}
			if !errors.Is(err, gorm.ErrRecordNotFound) {
				return err
			}

			id, err := newUUID()
			if err != nil {
				return err
			}
			like := CommunityLike{ID: id, PostID: post.ID, UserID: user.ID, CreatedAt: time.Now()}
			if err := tx.Clauses(clause.OnConflict{DoNothing: true}).Create(&like).Error; err != nil {
				return err
			}
			var count int64
			if err := tx.Model(&CommunityLike{}).
				Where("post_id = ? AND user_id = ?", post.ID, user.ID).
				Count(&count).Error; err != nil {
				return err
			}
			liked = count > 0
			return nil
		})
		if err != nil {
			log.Printf("toggle like for community post %s: %v", postID, err)
			writeJSON(w, http.StatusInternalServerError, map[string]string{"error": "could not update like"})
			return
		}

		var likeCount int64
		if err := database.Model(&CommunityLike{}).Where("post_id = ?", post.ID).Count(&likeCount).Error; err != nil {
			log.Printf("count likes for community post %s: %v", postID, err)
			writeJSON(w, http.StatusInternalServerError, map[string]string{"error": "could not update like"})
			return
		}
		writeJSON(w, http.StatusOK, map[string]any{"liked": liked, "likes": likeCount})
	}
}

func addCommunityReplyHandler(database *gorm.DB) http.HandlerFunc {
	return func(w http.ResponseWriter, r *http.Request) {
		postID := r.PathValue("id")
		if !isValidUUID(postID) {
			writeJSON(w, http.StatusBadRequest, map[string]string{"error": "invalid community post ID"})
			return
		}
		post, ok := loadCommunityPost(w, database, postID)
		if !ok {
			return
		}
		user, ok := dashboardClaimsFromContext(r.Context())
		if !ok {
			writeJSON(w, http.StatusUnauthorized, map[string]string{"error": "authentication required"})
			return
		}
		var request struct {
			Message string `json:"message"`
		}
		if err := decodeJSON(w, r, &request); err != nil {
			writeJSON(w, http.StatusBadRequest, map[string]string{"error": "invalid reply"})
			return
		}
		request.Message = strings.TrimSpace(request.Message)
		length := utf8.RuneCountInString(request.Message)
		if length == 0 || length > maxFeedbackMessageLength {
			writeJSON(w, http.StatusBadRequest, map[string]string{"error": "reply must contain 1 to 2000 characters"})
			return
		}

		id, err := newUUID()
		if err != nil {
			log.Printf("create community reply ID: %v", err)
			writeJSON(w, http.StatusInternalServerError, map[string]string{"error": "could not add reply"})
			return
		}
		reply := CommunityReply{
			ID:        id,
			PostID:    post.ID,
			UserID:    user.ID,
			Username:  user.Name,
			Message:   request.Message,
			CreatedAt: time.Now(),
		}
		if err := database.Create(&reply).Error; err != nil {
			log.Printf("save reply to community post %s: %v", postID, err)
			writeJSON(w, http.StatusInternalServerError, map[string]string{"error": "could not add reply"})
			return
		}
		writeJSON(w, http.StatusCreated, map[string]communityReplyResponse{
			"reply": {
				ID:        reply.ID,
				Username:  reply.Username,
				Message:   reply.Message,
				CreatedAt: reply.CreatedAt,
			},
		})
	}
}

func loadCommunityPost(w http.ResponseWriter, database *gorm.DB, id string) (CommunityPost, bool) {
	var post CommunityPost
	err := database.First(&post, "id = ?", id).Error
	if errors.Is(err, gorm.ErrRecordNotFound) {
		writeJSON(w, http.StatusNotFound, map[string]string{"error": "community post not found"})
		return post, false
	}
	if err != nil {
		log.Printf("load community post %s: %v", id, err)
		writeJSON(w, http.StatusInternalServerError, map[string]string{"error": "could not load community post"})
		return post, false
	}
	return post, true
}

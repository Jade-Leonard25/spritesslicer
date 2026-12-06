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
	maxCommunityPosts         = 50
	maxCommunityReplies       = 50
	maxCommunityNotifications = 50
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
	ID            string    `json:"id"`
	ParentReplyID *string   `json:"parent_reply_id"`
	Username      string    `json:"username"`
	Message       string    `json:"message"`
	CreatedAt     time.Time `json:"created_at"`
	Likes         int64     `json:"likes"`
	LikedByMe     bool      `json:"liked_by_me"`
}

type communityNotificationResponse struct {
	ID        string     `json:"id"`
	Type      string     `json:"type"`
	ActorName string     `json:"actor_name"`
	PostID    string     `json:"post_id"`
	CreatedAt time.Time  `json:"created_at"`
	ReadAt    *time.Time `json:"read_at"`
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

func getCommunityPostHandler(database *gorm.DB) http.HandlerFunc {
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

		var likeCount, replyCount int64
		if err := database.Model(&CommunityLike{}).Where("post_id = ?", post.ID).Count(&likeCount).Error; err != nil {
			log.Printf("count likes for community post %s: %v", postID, err)
			writeJSON(w, http.StatusInternalServerError, map[string]string{"error": "could not load community post"})
			return
		}
		if err := database.Model(&CommunityReply{}).Where("post_id = ?", post.ID).Count(&replyCount).Error; err != nil {
			log.Printf("count replies for community post %s: %v", postID, err)
			writeJSON(w, http.StatusInternalServerError, map[string]string{"error": "could not load community post"})
			return
		}

		likedByMe := false
		if user, ok := dashboardClaimsFromContext(r.Context()); ok {
			var likedCount int64
			if err := database.Model(&CommunityLike{}).
				Where("post_id = ? AND user_id = ?", post.ID, user.ID).
				Count(&likedCount).Error; err != nil {
				log.Printf("load current user's like for community post %s: %v", postID, err)
				writeJSON(w, http.StatusInternalServerError, map[string]string{"error": "could not load community post"})
				return
			}
			likedByMe = likedCount > 0
		}

		writeJSON(w, http.StatusOK, map[string]communityPostResponse{
			"post": {
				ID:          post.ID,
				Username:    post.Username,
				ProblemType: post.ProblemType,
				Complaint:   post.Complaint,
				CreatedAt:   post.CreatedAt,
				Likes:       likeCount,
				Replies:     replyCount,
				LikedByMe:   likedByMe,
			},
		})
	}
}

func listCommunityNotificationsHandler(database *gorm.DB) http.HandlerFunc {
	return func(w http.ResponseWriter, r *http.Request) {
		user, ok := dashboardClaimsFromContext(r.Context())
		if !ok {
			writeJSON(w, http.StatusUnauthorized, map[string]string{"error": "authentication required"})
			return
		}

		var notifications []CommunityNotification
		if err := database.Where("recipient_user_id = ?", user.ID).
			Order("created_at DESC").
			Limit(maxCommunityNotifications).
			Find(&notifications).Error; err != nil {
			log.Printf("list notifications for user %s: %v", user.ID, err)
			writeJSON(w, http.StatusInternalServerError, map[string]string{"error": "could not load notifications"})
			return
		}
		var unreadCount int64
		if err := database.Model(&CommunityNotification{}).
			Where("recipient_user_id = ? AND read_at IS NULL", user.ID).
			Count(&unreadCount).Error; err != nil {
			log.Printf("count unread notifications for user %s: %v", user.ID, err)
			writeJSON(w, http.StatusInternalServerError, map[string]string{"error": "could not load notifications"})
			return
		}

		result := make([]communityNotificationResponse, 0, len(notifications))
		for _, notification := range notifications {
			result = append(result, communityNotificationResponse{
				ID:        notification.ID,
				Type:      notification.Type,
				ActorName: notification.ActorName,
				PostID:    notification.PostID,
				CreatedAt: notification.CreatedAt,
				ReadAt:    notification.ReadAt,
			})
		}
		writeJSON(w, http.StatusOK, map[string]any{
			"notifications": result,
			"unread_count":  unreadCount,
		})
	}
}

func markCommunityNotificationReadHandler(database *gorm.DB) http.HandlerFunc {
	return func(w http.ResponseWriter, r *http.Request) {
		notificationID := r.PathValue("id")
		if !isValidUUID(notificationID) {
			writeJSON(w, http.StatusBadRequest, map[string]string{"error": "invalid notification ID"})
			return
		}
		user, ok := dashboardClaimsFromContext(r.Context())
		if !ok {
			writeJSON(w, http.StatusUnauthorized, map[string]string{"error": "authentication required"})
			return
		}

		readAt := time.Now()
		result := database.Model(&CommunityNotification{}).
			Where("id = ? AND recipient_user_id = ? AND read_at IS NULL", notificationID, user.ID).
			Update("read_at", readAt)
		if result.Error != nil {
			log.Printf("mark notification %s read: %v", notificationID, result.Error)
			writeJSON(w, http.StatusInternalServerError, map[string]string{"error": "could not update notification"})
			return
		}
		if result.RowsAffected == 0 {
			var count int64
			if err := database.Model(&CommunityNotification{}).
				Where("id = ? AND recipient_user_id = ?", notificationID, user.ID).
				Count(&count).Error; err != nil {
				log.Printf("check notification %s for user %s: %v", notificationID, user.ID, err)
				writeJSON(w, http.StatusInternalServerError, map[string]string{"error": "could not update notification"})
				return
			}
			if count == 0 {
				writeJSON(w, http.StatusNotFound, map[string]string{"error": "notification not found"})
				return
			}
		}
		w.WriteHeader(http.StatusNoContent)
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
		if len(replies) == 0 {
			writeJSON(w, http.StatusOK, map[string]any{"replies": []communityReplyResponse{}})
			return
		}

		replyIDs := make([]string, 0, len(replies))
		for _, reply := range replies {
			replyIDs = append(replyIDs, reply.ID)
		}
		type countRow struct {
			ReplyID string `gorm:"column:reply_id"`
			Count   int64  `gorm:"column:count"`
		}
		var likeCounts []countRow
		if err := database.Model(&CommunityReplyLike{}).
			Select("reply_id, COUNT(*) AS count").
			Where("reply_id IN ?", replyIDs).
			Group("reply_id").
			Scan(&likeCounts).Error; err != nil {
			log.Printf("count community reply likes: %v", err)
			writeJSON(w, http.StatusInternalServerError, map[string]string{"error": "could not load replies"})
			return
		}
		likesByReply := make(map[string]int64, len(likeCounts))
		for _, count := range likeCounts {
			likesByReply[count.ReplyID] = count.Count
		}
		likedByMe := make(map[string]bool)
		if user, ok := dashboardClaimsFromContext(r.Context()); ok {
			var likedReplyIDs []string
			if err := database.Model(&CommunityReplyLike{}).
				Where("user_id = ? AND reply_id IN ?", user.ID, replyIDs).
				Pluck("reply_id", &likedReplyIDs).Error; err != nil {
				log.Printf("load current user's community reply likes: %v", err)
				writeJSON(w, http.StatusInternalServerError, map[string]string{"error": "could not load replies"})
				return
			}
			for _, replyID := range likedReplyIDs {
				likedByMe[replyID] = true
			}
		}

		result := make([]communityReplyResponse, 0, len(replies))
		for _, reply := range replies {
			result = append(result, communityReplyResponse{
				ID:            reply.ID,
				ParentReplyID: reply.ParentReplyID,
				Username:      reply.Username,
				Message:       reply.Message,
				CreatedAt:     reply.CreatedAt,
				Likes:         likesByReply[reply.ID],
				LikedByMe:     likedByMe[reply.ID],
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
			createdAt := time.Now()
			like := CommunityLike{ID: id, PostID: post.ID, UserID: user.ID, CreatedAt: createdAt}
			createResult := tx.Clauses(clause.OnConflict{DoNothing: true}).Create(&like)
			if createResult.Error != nil {
				return createResult.Error
			}
			if createResult.RowsAffected > 0 {
				if err := createCommunityNotification(
					tx,
					post.UserID,
					user.ID,
					user.Name,
					post.ID,
					"like",
					createdAt,
				); err != nil {
					return err
				}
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

func toggleCommunityReplyLikeHandler(database *gorm.DB) http.HandlerFunc {
	return func(w http.ResponseWriter, r *http.Request) {
		replyID := r.PathValue("id")
		if !isValidUUID(replyID) {
			writeJSON(w, http.StatusBadRequest, map[string]string{"error": "invalid community reply ID"})
			return
		}
		var reply CommunityReply
		if err := database.First(&reply, "id = ?", replyID).Error; errors.Is(err, gorm.ErrRecordNotFound) {
			writeJSON(w, http.StatusNotFound, map[string]string{"error": "community reply not found"})
			return
		} else if err != nil {
			log.Printf("load community reply %s: %v", replyID, err)
			writeJSON(w, http.StatusInternalServerError, map[string]string{"error": "could not load community reply"})
			return
		}
		user, ok := dashboardClaimsFromContext(r.Context())
		if !ok {
			writeJSON(w, http.StatusUnauthorized, map[string]string{"error": "authentication required"})
			return
		}

		liked := false
		if err := database.Transaction(func(tx *gorm.DB) error {
			var existing CommunityReplyLike
			err := tx.Where("reply_id = ? AND user_id = ?", reply.ID, user.ID).First(&existing).Error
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
			like := CommunityReplyLike{
				ID:        id,
				ReplyID:   reply.ID,
				UserID:    user.ID,
				CreatedAt: time.Now(),
			}
			if err := tx.Clauses(clause.OnConflict{DoNothing: true}).Create(&like).Error; err != nil {
				return err
			}
			var count int64
			if err := tx.Model(&CommunityReplyLike{}).
				Where("reply_id = ? AND user_id = ?", reply.ID, user.ID).
				Count(&count).Error; err != nil {
				return err
			}
			liked = count > 0
			return nil
		}); err != nil {
			log.Printf("toggle like for community reply %s: %v", replyID, err)
			writeJSON(w, http.StatusInternalServerError, map[string]string{"error": "could not update reply like"})
			return
		}

		var likeCount int64
		if err := database.Model(&CommunityReplyLike{}).
			Where("reply_id = ?", reply.ID).
			Count(&likeCount).Error; err != nil {
			log.Printf("count likes for community reply %s: %v", replyID, err)
			writeJSON(w, http.StatusInternalServerError, map[string]string{"error": "could not update reply like"})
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
			Message       string `json:"message"`
			ParentReplyID string `json:"parent_reply_id"`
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
		var parentReplyID *string
		if request.ParentReplyID != "" {
			request.ParentReplyID = strings.TrimSpace(request.ParentReplyID)
			if !isValidUUID(request.ParentReplyID) {
				writeJSON(w, http.StatusBadRequest, map[string]string{"error": "invalid parent reply ID"})
				return
			}
			var parentReply CommunityReply
			err := database.Where("id = ? AND post_id = ?", request.ParentReplyID, post.ID).First(&parentReply).Error
			if errors.Is(err, gorm.ErrRecordNotFound) {
				writeJSON(w, http.StatusNotFound, map[string]string{"error": "parent reply not found"})
				return
			}
			if err != nil {
				log.Printf("load parent reply %s: %v", request.ParentReplyID, err)
				writeJSON(w, http.StatusInternalServerError, map[string]string{"error": "could not add reply"})
				return
			}
			parentReplyID = &request.ParentReplyID
		}

		id, err := newUUID()
		if err != nil {
			log.Printf("create community reply ID: %v", err)
			writeJSON(w, http.StatusInternalServerError, map[string]string{"error": "could not add reply"})
			return
		}
		reply := CommunityReply{
			ID:            id,
			PostID:        post.ID,
			ParentReplyID: parentReplyID,
			UserID:        user.ID,
			Username:      user.Name,
			Message:       request.Message,
			CreatedAt:     time.Now(),
		}
		if err := database.Transaction(func(tx *gorm.DB) error {
			if err := tx.Create(&reply).Error; err != nil {
				return err
			}
			return createCommunityNotification(
				tx,
				post.UserID,
				user.ID,
				user.Name,
				post.ID,
				"reply",
				reply.CreatedAt,
			)
		}); err != nil {
			log.Printf("save reply to community post %s: %v", postID, err)
			writeJSON(w, http.StatusInternalServerError, map[string]string{"error": "could not add reply"})
			return
		}
		writeJSON(w, http.StatusCreated, map[string]communityReplyResponse{
			"reply": {
				ID:            reply.ID,
				ParentReplyID: reply.ParentReplyID,
				Username:      reply.Username,
				Message:       reply.Message,
				CreatedAt:     reply.CreatedAt,
				Likes:         0,
				LikedByMe:     false,
			},
		})
	}
}

func createCommunityNotification(
	tx *gorm.DB,
	recipientUserID, actorUserID, actorName, postID, notificationType string,
	createdAt time.Time,
) error {
	if recipientUserID == actorUserID {
		return nil
	}
	id, err := newUUID()
	if err != nil {
		return err
	}
	return tx.Create(&CommunityNotification{
		ID:              id,
		RecipientUserID: recipientUserID,
		ActorUserID:     actorUserID,
		ActorName:       actorName,
		PostID:          postID,
		Type:            notificationType,
		CreatedAt:       createdAt,
	}).Error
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

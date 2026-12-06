package main

import (
	"time"

	"gorm.io/gorm/schema"
)

type AuthUser struct {
	ID            string    `gorm:"column:id;type:text;primaryKey"`
	Name          string    `gorm:"column:name;type:text;not null"`
	Email         string    `gorm:"column:email;type:text;not null;unique"`
	EmailVerified bool      `gorm:"column:email_verified;not null;default:false"`
	Image         *string   `gorm:"column:image;type:text"`
	CreatedAt     time.Time `gorm:"column:created_at;type:timestamp;not null;default:now()"`
	UpdatedAt     time.Time `gorm:"column:updated_at;type:timestamp;not null;default:now()"`
}

func (AuthUser) TableName() string {
	return "user"
}

type AuthAccount struct {
	ID                    string     `gorm:"column:id;type:text;primaryKey"`
	AccountID             string     `gorm:"column:account_id;type:text;not null"`
	ProviderID            string     `gorm:"column:provider_id;type:text;not null"`
	UserID                string     `gorm:"column:user_id;type:text;not null;index:account_userId_idx"`
	AccessToken           *string    `gorm:"column:access_token;type:text"`
	RefreshToken          *string    `gorm:"column:refresh_token;type:text"`
	IDToken               *string    `gorm:"column:id_token;type:text"`
	AccessTokenExpiresAt  *time.Time `gorm:"column:access_token_expires_at;type:timestamp"`
	RefreshTokenExpiresAt *time.Time `gorm:"column:refresh_token_expires_at;type:timestamp"`
	Scope                 *string    `gorm:"column:scope;type:text"`
	Password              *string    `gorm:"column:password;type:text"`
	CreatedAt             time.Time  `gorm:"column:created_at;type:timestamp;not null;default:now()"`
	UpdatedAt             time.Time  `gorm:"column:updated_at;type:timestamp;not null"`
	User                  AuthUser   `gorm:"foreignKey:UserID;references:ID;constraint:OnDelete:CASCADE,OnUpdate:NO ACTION"`
}

func (AuthAccount) TableName() string {
	return "account"
}

type AuthVerification struct {
	ID         string    `gorm:"column:id;type:text;primaryKey"`
	Identifier string    `gorm:"column:identifier;type:text;not null;index:verification_identifier_idx"`
	Value      string    `gorm:"column:value;type:text;not null"`
	ExpiresAt  time.Time `gorm:"column:expires_at;type:timestamp;not null"`
	CreatedAt  time.Time `gorm:"column:created_at;type:timestamp;not null;default:now()"`
	UpdatedAt  time.Time `gorm:"column:updated_at;type:timestamp;not null;default:now()"`
}

func (AuthVerification) TableName() string {
	return "verification"
}

type DashboardTicket struct {
	TokenHash string    `gorm:"column:token_hash;type:text;primaryKey"`
	State     string    `gorm:"column:state;type:text;not null"`
	ExpiresAt time.Time `gorm:"column:expires_at;type:timestamp;not null;index:dashboard_ticket_expiresAt_idx"`
	UserID    string    `gorm:"column:user_id;type:text;not null;index:dashboard_ticket_userId_idx"`
	User      AuthUser  `gorm:"foreignKey:UserID;references:ID;constraint:OnDelete:CASCADE,OnUpdate:NO ACTION"`
}

func (DashboardTicket) TableName() string {
	return "dashboard_ticket"
}

type OAuthState struct {
	StateHash      string    `gorm:"column:state_hash;type:text;primaryKey"`
	DashboardState string    `gorm:"column:dashboard_state;type:text;not null"`
	ExpiresAt      time.Time `gorm:"column:expires_at;type:timestamp;not null;index"`
	CreatedAt      time.Time `gorm:"column:created_at;type:timestamp;not null;default:now()"`
}

func (OAuthState) TableName() string {
	return "oauth_state"
}

type CommunityPost struct {
	ID          string    `gorm:"column:id;type:uuid;primaryKey"`
	UserID      string    `gorm:"column:user_id;type:text;not null;index:community_post_user_id_idx"`
	Username    string    `gorm:"column:username;type:text;not null"`
	Email       string    `gorm:"column:email;type:text;not null"`
	ProblemType string    `gorm:"column:problem_type;type:text;not null"`
	Complaint   string    `gorm:"column:complaint;type:text;not null"`
	CreatedAt   time.Time `gorm:"column:created_at;type:timestamp;not null;default:now()"`
	User        AuthUser  `gorm:"foreignKey:UserID;references:ID;constraint:OnDelete:CASCADE,OnUpdate:NO ACTION"`
}

func (CommunityPost) TableName() string {
	return "community_post"
}

type CommunityReply struct {
	ID            string        `gorm:"column:id;type:uuid;primaryKey"`
	PostID        string        `gorm:"column:post_id;type:uuid;not null;index:community_reply_post_id_idx"`
	ParentReplyID *string       `gorm:"column:parent_reply_id;type:uuid;index:community_reply_parent_idx"`
	UserID        string        `gorm:"column:user_id;type:text;not null;index:community_reply_user_id_idx"`
	Username      string        `gorm:"column:username;type:text;not null"`
	Message       string        `gorm:"column:message;type:text;not null"`
	CreatedAt     time.Time     `gorm:"column:created_at;type:timestamp;not null;default:now()"`
	Post          CommunityPost `gorm:"foreignKey:PostID;references:ID;constraint:OnDelete:CASCADE,OnUpdate:NO ACTION"`
	User          AuthUser      `gorm:"foreignKey:UserID;references:ID;constraint:OnDelete:CASCADE,OnUpdate:NO ACTION"`
}

func (CommunityReply) TableName() string {
	return "community_reply"
}

type CommunityReplyLike struct {
	ID        string    `gorm:"column:id;type:uuid;primaryKey"`
	ReplyID   string    `gorm:"column:reply_id;type:uuid;not null;uniqueIndex:community_reply_like_reply_user_unique"`
	UserID    string    `gorm:"column:user_id;type:text;not null;uniqueIndex:community_reply_like_reply_user_unique"`
	CreatedAt time.Time `gorm:"column:created_at;type:timestamp;not null;default:now()"`
}

func (CommunityReplyLike) TableName() string {
	return "community_reply_like"
}

type CommunityLike struct {
	ID        string        `gorm:"column:id;type:uuid;primaryKey"`
	PostID    string        `gorm:"column:post_id;type:uuid;not null;uniqueIndex:community_like_post_user_unique"`
	UserID    string        `gorm:"column:user_id;type:text;not null;uniqueIndex:community_like_post_user_unique"`
	CreatedAt time.Time     `gorm:"column:created_at;type:timestamp;not null;default:now()"`
	Post      CommunityPost `gorm:"foreignKey:PostID;references:ID;constraint:OnDelete:CASCADE,OnUpdate:NO ACTION"`
	User      AuthUser      `gorm:"foreignKey:UserID;references:ID;constraint:OnDelete:CASCADE,OnUpdate:NO ACTION"`
}

func (CommunityLike) TableName() string {
	return "community_like"
}

type CommunityNotification struct {
	ID              string     `gorm:"column:id;type:uuid;primaryKey"`
	RecipientUserID string     `gorm:"column:recipient_user_id;type:text;not null;index:community_notification_recipient_created_idx,priority:1"`
	ActorUserID     string     `gorm:"column:actor_user_id;type:text;not null"`
	ActorName       string     `gorm:"column:actor_name;type:text;not null"`
	PostID          string     `gorm:"column:post_id;type:uuid;not null"`
	Type            string     `gorm:"column:type;type:text;not null"`
	CreatedAt       time.Time  `gorm:"column:created_at;type:timestamp;not null;index:community_notification_recipient_created_idx,priority:2"`
	ReadAt          *time.Time `gorm:"column:read_at;type:timestamp"`
}

func (CommunityNotification) TableName() string {
	return "community_notification"
}

type authNamingStrategy struct {
	schema.NamingStrategy
}

func (authNamingStrategy) RelationshipFKName(relation schema.Relationship) string {
	switch relation.Schema.Table {
	case "account":
		return "account_user_id_user_id_fk"
	case "dashboard_ticket":
		return "dashboard_ticket_user_id_user_id_fk"
	default:
		return schema.NamingStrategy{}.RelationshipFKName(relation)
	}
}

func (authNamingStrategy) UniqueName(table, column string) string {
	switch table + "." + column {
	case "user.email":
		return "user_email_unique"
	default:
		return schema.NamingStrategy{}.UniqueName(table, column)
	}
}

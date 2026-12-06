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

type AuthSession struct {
	ID        string    `gorm:"column:id;type:text;primaryKey"`
	ExpiresAt time.Time `gorm:"column:expires_at;type:timestamp;not null"`
	Token     string    `gorm:"column:token;type:text;not null;unique"`
	CreatedAt time.Time `gorm:"column:created_at;type:timestamp;not null;default:now()"`
	UpdatedAt time.Time `gorm:"column:updated_at;type:timestamp;not null"`
	IPAddress *string   `gorm:"column:ip_address;type:text"`
	UserAgent *string   `gorm:"column:user_agent;type:text"`
	UserID    string    `gorm:"column:user_id;type:text;not null;index:session_userId_idx"`
	User      AuthUser  `gorm:"foreignKey:UserID;references:ID;constraint:OnDelete:CASCADE,OnUpdate:NO ACTION"`
}

func (AuthSession) TableName() string {
	return "session"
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

type betterAuthNamingStrategy struct {
	schema.NamingStrategy
}

func (betterAuthNamingStrategy) RelationshipFKName(relation schema.Relationship) string {
	switch relation.Schema.Table {
	case "account":
		return "account_user_id_user_id_fk"
	case "session":
		return "session_user_id_user_id_fk"
	default:
		return schema.NamingStrategy{}.RelationshipFKName(relation)
	}
}

func (betterAuthNamingStrategy) UniqueName(table, column string) string {
	switch table + "." + column {
	case "user.email":
		return "user_email_unique"
	case "session.token":
		return "session_token_unique"
	default:
		return schema.NamingStrategy{}.UniqueName(table, column)
	}
}

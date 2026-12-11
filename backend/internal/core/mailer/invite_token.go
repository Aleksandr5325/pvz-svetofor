package mailer

import (
	"crypto/aes"
	"crypto/cipher"
	"encoding/base64"
	"fmt"
)

// InviteTokenCipher шифрует код для очереди писем.
type InviteTokenCipher struct {
	aead cipher.AEAD
}

// NewInviteTokenCipher создаёт AES-256-GCM из 32-байтового ключа в Base64.
func NewInviteTokenCipher(encodedKey string) (*InviteTokenCipher, error) {
	key, err := base64.StdEncoding.DecodeString(encodedKey)
	if err != nil || len(key) != 32 {
		return nil, fmt.Errorf("INVITE_MAIL_KEY must be a Base64-encoded 32-byte key")
	}

	block, err := aes.NewCipher(key)
	if err != nil {
		return nil, fmt.Errorf("create invitation cipher: %w", err)
	}

	aead, err := cipher.NewGCMWithRandomNonce(block)
	if err != nil {
		return nil, fmt.Errorf("create invitation GCM: %w", err)
	}
	return &InviteTokenCipher{aead: aead}, nil
}

// Seal шифрует код и связывает шифротекст с адресом получателя.
func (c *InviteTokenCipher) Seal(token, recipient string) []byte {
	return c.aead.Seal(nil, nil, []byte(token), []byte(recipient))
}

// Open расшифровывает код для указанного получателя.
func (c *InviteTokenCipher) Open(ciphertext []byte, recipient string) (string, error) {
	token, err := c.aead.Open(nil, nil, ciphertext, []byte(recipient))
	if err != nil {
		return "", fmt.Errorf("decrypt invitation code: %w", err)
	}
	return string(token), nil
}

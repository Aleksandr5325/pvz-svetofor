// Package mailer передаёт письма SMTP-серверу.
package mailer

import (
	"context"
	"fmt"
	"io"
	"mime"
	"mime/quotedprintable"
	"net"
	"net/mail"
	"net/smtp"
	"time"
)

// SMTPSender отправляет текстовые письма через тестовый SMTP.
type SMTPSender struct {
	addr string
	host string
	from string
}

// NewSMTPSender проверяет адрес сервера и отправителя.
func NewSMTPSender(addr, from string) (*SMTPSender, error) {
	host, _, err := net.SplitHostPort(addr)
	if err != nil {
		return nil, fmt.Errorf("parse SMTP address: %w", err)
	}

	sender, err := mail.ParseAddress(from)
	if err != nil {
		return nil, fmt.Errorf("parse SMTP sender: %w", err)
	}
	return &SMTPSender{addr: addr, host: host, from: sender.Address}, nil
}

// Send передаёт письмо SMTP-серверу и ждёт подтверждения приёма.
func (s *SMTPSender) Send(ctx context.Context, to, subject, body string) error {
	recipient, err := mail.ParseAddress(to)
	if err != nil {
		return fmt.Errorf("parse SMTP recipient: %w", err)
	}

	ctx, cancel := context.WithTimeout(ctx, 5*time.Second)
	defer cancel()

	dialer := net.Dialer{}
	conn, err := dialer.DialContext(ctx, "tcp", s.addr)
	if err != nil {
		return fmt.Errorf("connect to SMTP: %w", err)
	}
	defer conn.Close()

	stop := context.AfterFunc(ctx, func() { _ = conn.Close() })
	defer stop()

	client, err := smtp.NewClient(conn, s.host)
	if err != nil {
		return fmt.Errorf("read SMTP greeting: %w", err)
	}
	if err := client.Mail(s.from); err != nil {
		return fmt.Errorf("set SMTP sender: %w", err)
	}
	if err := client.Rcpt(recipient.Address); err != nil {
		return fmt.Errorf("set SMTP recipient: %w", err)
	}

	data, err := client.Data()
	if err != nil {
		return fmt.Errorf("start SMTP message: %w", err)
	}

	const headers = "From: %s\r\nTo: %s\r\nSubject: %s\r\nDate: %s\r\n" +
		"MIME-Version: 1.0\r\nContent-Type: text/plain; charset=UTF-8\r\n" +
		"Content-Transfer-Encoding: quoted-printable\r\n\r\n"
	if _, err := fmt.Fprintf(data, headers, s.from, recipient.Address,
		mime.QEncoding.Encode("UTF-8", subject), time.Now().Format(time.RFC1123Z)); err != nil {
		return fmt.Errorf("write SMTP headers: %w", err)
	}

	writer := quotedprintable.NewWriter(data)
	if _, err := io.WriteString(writer, body); err != nil {
		return fmt.Errorf("write SMTP body: %w", err)
	}
	if err := writer.Close(); err != nil {
		return fmt.Errorf("flush SMTP body: %w", err)
	}
	if err := data.Close(); err != nil {
		return fmt.Errorf("finish SMTP message: %w", err)
	}

	_ = client.Quit()
	return nil
}

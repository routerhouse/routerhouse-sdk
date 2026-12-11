// Hand-written (not generated): checks RouterHouse webhook requests. Standard library only.

package routerhouse

import (
	"crypto/hmac"
	"crypto/sha256"
	"encoding/hex"
	"encoding/json"
	"regexp"
	"strconv"
	"strings"
	"time"
)

// WebhookOptions: Tolerance is the largest gap between the signature time and now (default 300 s); Now overrides the
// clock (tests).
type WebhookOptions struct {
	Tolerance time.Duration
	Now       time.Time
}

var hex64 = regexp.MustCompile(`^[0-9a-fA-F]{64}$`)
var unixT = regexp.MustCompile(`^\d{1,12}$`)

// VerifyWebhook reports whether rawBody (the exact bytes received; never re-encode parsed JSON) was signed by
// RouterHouse with your endpoint secret and the timestamp is within the tolerance. The header is RouterHouse-Signature:
// t=<unix seconds>,v1=<hex HMAC-SHA256(secret, "<t>.<raw body>")>. The compare is constant-time (hmac.Equal). Keep the
// event ids you handled: retries and resends reuse the id.
func VerifyWebhook(rawBody []byte, header string, secret string, opts WebhookOptions) bool {
	if header == "" || secret == "" {
		return false
	}
	var t int64 = -1
	var sigs [][]byte
	for _, part := range strings.Split(header, ",") {
		k, v, ok := strings.Cut(part, "=")
		if !ok {
			continue
		}
		k, v = strings.TrimSpace(k), strings.TrimSpace(v)
		switch {
		case k == "t" && unixT.MatchString(v):
			n, err := strconv.ParseInt(v, 10, 64)
			if err == nil {
				t = n
			}
		case k == "v1" && hex64.MatchString(v):
			b, err := hex.DecodeString(v)
			if err == nil {
				sigs = append(sigs, b)
			}
		}
	}
	if t < 0 || len(sigs) == 0 {
		return false
	}
	tol := opts.Tolerance
	if tol == 0 {
		tol = 300 * time.Second
	}
	if tol < 0 {
		return false
	}
	now := opts.Now
	if now.IsZero() {
		now = time.Now()
	}
	gap := now.Sub(time.Unix(t, 0))
	if gap < 0 {
		gap = -gap
	}
	if gap > tol {
		return false
	}
	m := hmac.New(sha256.New, []byte(secret))
	m.Write([]byte(strconv.FormatInt(t, 10) + "."))
	m.Write(rawBody)
	mac := m.Sum(nil)
	ok := false
	for _, s := range sigs {
		if hmac.Equal(mac, s) {
			ok = true
		}
	}
	return ok
}

// WebhookEventEnvelope is the outer shape of every webhook event.
type WebhookEventEnvelope struct {
	ID        string          `json:"id"`
	Type      string          `json:"type"`
	CreatedAt string          `json:"createdAt"`
	Data      json.RawMessage `json:"data"`
}

// ParseWebhook checks the signature, then decodes the event. ok is false when the signature does not check out.
func ParseWebhook(rawBody []byte, header string, secret string, opts WebhookOptions) (ev WebhookEventEnvelope, ok bool) {
	if !VerifyWebhook(rawBody, header, secret, opts) {
		return ev, false
	}
	if err := json.Unmarshal(rawBody, &ev); err != nil {
		return ev, false
	}
	return ev, true
}

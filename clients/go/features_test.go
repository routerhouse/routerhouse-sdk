package routerhouse

import (
	"context"
	"encoding/json"
	"errors"
	"net/http"
	"net/http/httptest"
	"os"
	"strings"
	"sync/atomic"
	"testing"
	"time"
)

type vectorFile struct {
	Secret string `json:"secret"`
	Cases  []struct {
		Name         string `json:"name"`
		Body         string `json:"body"`
		Header       string `json:"header"`
		Now          int64  `json:"now"`
		ToleranceSec int64  `json:"toleranceSec"`
		Valid        bool   `json:"valid"`
	} `json:"cases"`
}

func TestWebhookSharedVectors(t *testing.T) {
	b, err := os.ReadFile("../../tools/fixtures/webhook-vectors.json")
	if err != nil {
		t.Fatal(err)
	}
	var v vectorFile
	if err := json.Unmarshal(b, &v); err != nil {
		t.Fatal(err)
	}
	if len(v.Cases) < 10 {
		t.Fatal("the vector file lists the cases")
	}
	for _, c := range v.Cases {
		tol := time.Duration(c.ToleranceSec) * time.Second
		got := VerifyWebhook([]byte(c.Body), c.Header, v.Secret, WebhookOptions{Tolerance: tol, Now: time.Unix(c.Now, 0)})
		if got != c.Valid {
			t.Errorf("%s: got %v, want %v", c.Name, got, c.Valid)
		}
	}
}

func TestWebhookExampleFixture(t *testing.T) {
	b, err := os.ReadFile("../../examples/fixtures/webhook.json")
	if err != nil {
		t.Fatal(err)
	}
	var fx struct {
		Secret string `json:"secret"`
		T      int64  `json:"t"`
		Body   string `json:"body"`
		Header string `json:"header"`
	}
	if err := json.Unmarshal(b, &fx); err != nil {
		t.Fatal(err)
	}
	ev, ok := ParseWebhook([]byte(fx.Body), fx.Header, fx.Secret, WebhookOptions{Now: time.Unix(fx.T+10, 0)})
	if !ok || ev.Type != "order.filled" {
		t.Fatalf("fixture did not verify: %v %+v", ok, ev)
	}
	if VerifyWebhook([]byte(fx.Body), fx.Header, fx.Secret, WebhookOptions{Now: time.Unix(fx.T+301, 0)}) {
		t.Fatal("a 301 s old signature must be refused (replay)")
	}
}

func TestRetriesAndKinds(t *testing.T) {
	var gets, posts int32
	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		w.Header().Set("Content-Type", "application/json")
		switch {
		case r.Method == http.MethodPost:
			atomic.AddInt32(&posts, 1)
			w.WriteHeader(503)
			w.Write([]byte(`{"error":{"code":"BUSY","message":"busy"}}`))
		case strings.HasPrefix(r.URL.Path, "/v1/chains"):
			if atomic.AddInt32(&gets, 1) < 3 {
				w.Header().Set("Retry-After", "0")
				w.WriteHeader(429)
				w.Write([]byte(`{"error":{"code":"RATE_LIMITED","message":"slow"}}`))
				return
			}
			w.Write([]byte(`{"chains":[]}`))
		case strings.HasPrefix(r.URL.Path, "/v1/tokens/search"):
			w.WriteHeader(404)
			w.Write([]byte(`{"error":{"code":"NOT_FOUND","message":"Unknown path"}}`))
		default:
			w.WriteHeader(422)
			w.Write([]byte(`{"error":{"code":"FAIR_PRICE_REFUSED","message":"too far"}}`))
		}
	}))
	defer srv.Close()
	c := New("")
	c.BaseURL = srv.URL
	c.Retries = 3
	var retried []string
	c.OnRetry = func(attempt int, wait time.Duration, e *Error) { retried = append(retried, e.Code) }
	if _, err := c.GetChains(context.Background()); err != nil {
		t.Fatalf("GetChains after two 429s: %v", err)
	}
	if len(retried) != 2 {
		t.Fatalf("retried %v", retried)
	}
	_, err := c.CreateWebhook(context.Background(), map[string]any{"url": "https://example.com/h"})
	if !errors.Is(err, ErrBusy) || atomic.LoadInt32(&posts) != 1 {
		t.Fatalf("a POST after 503 is not retried: %v, %d posts", err, posts)
	}
	_, err = c.GetQuote(context.Background(), QuoteParams{ChainID: "8453", InputToken: "0x0000000000000000000000000000000000000000", OutputToken: "0x0000000000000000000000000000000000000001", Amount: "1"})
	if !errors.Is(err, ErrPriceRefused) || errors.Is(err, ErrNoRoute) {
		t.Fatalf("FAIR_PRICE_REFUSED is a price-refused error: %v", err)
	}
	ctx, cancel := context.WithCancel(context.Background())
	cancel()
	if _, err := c.GetChains(ctx); !errors.Is(err, context.Canceled) {
		t.Fatalf("a cancelled context stops the call: %v", err)
	}
}

func TestOrderIssues(t *testing.T) {
	raw := json.RawMessage(`{"transaction":null,"issues":{"balance":{"token":"0xusdc","have":"0","need":"1000000"},"gas":null}}`)
	is, err := OrderIssues(raw)
	if err != nil || len(is) != 1 || is[0].Kind != "balance" || is[0].Need != "1000000" {
		t.Fatalf("issues %+v %v", is, err)
	}
	if err := CheckOrderIssues(raw); !errors.Is(err, ErrInsufficientBalance) {
		t.Fatalf("CheckOrderIssues: %v", err)
	}
	if err := CheckOrderIssues(json.RawMessage(`{"transaction":{}}`)); err != nil {
		t.Fatal(err)
	}
}

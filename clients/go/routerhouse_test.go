package routerhouse

import (
	"context"
	"encoding/json"
	"errors"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
)

func TestQuoteAndErrors(t *testing.T) {
	var gotPath, gotKey string
	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		gotPath, gotKey = r.URL.String(), r.Header.Get("X-API-Key")
		w.Header().Set("Content-Type", "application/json")
		if strings.HasPrefix(r.URL.Path, "/v1/chains") {
			w.Header().Set("Retry-After", "2")
			w.WriteHeader(429)
			w.Write([]byte(`{"error":{"code":"RATE_LIMITED","message":"slow"}}`))
			return
		}
		w.Write([]byte(`{"outAmount":"14531027","venues":[{"name":"Uniswap v3","chosen":true}],"routerFee":{"bps":15}}`))
	}))
	defer srv.Close()
	c := New("rk_x")
	c.BaseURL = srv.URL
	c.Retries = 0
	raw, err := c.GetQuote(context.Background(), QuoteParams{ChainID: "8453", InputToken: "0x0000000000000000000000000000000000000000", OutputToken: "0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913", Amount: "10000000000000000", ExcludeVenues: []string{"A", "B"}})
	if err != nil {
		t.Fatal(err)
	}
	// the answer is an EVM Quote or a Solana quote (oneOf): decode an EVM answer into Quote
	var q Quote
	if err := json.Unmarshal(*raw, &q); err != nil {
		t.Fatal(err)
	}
	if q.OutAmount != "14531027" || len(q.Venues) != 1 || !q.Venues[0].Chosen {
		t.Fatalf("bad quote %+v", q)
	}
	if !strings.Contains(gotPath, "excludeVenues=A%2CB") || gotKey != "rk_x" {
		t.Fatalf("bad request %s %s", gotPath, gotKey)
	}
	_, err = c.GetChains(context.Background())
	var e *Error
	if !errors.As(err, &e) || e.Code != "RATE_LIMITED" || !e.Retryable() || e.RetryAfter.Seconds() != 2 {
		t.Fatalf("bad error %v", err)
	}
}

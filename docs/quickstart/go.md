# Quickstart: Go

```sh
go get github.com/routerhouse/routerhouse-sdk/clients/go
```

```go
import routerhouse "github.com/routerhouse/routerhouse-sdk/clients/go"

c := routerhouse.New("") // or your Railhaus key
q, err := c.GetQuote(ctx, routerhouse.QuoteParams{
	ChainID: "8453", InputToken: "0x0000000000000000000000000000000000000000",
	OutputToken: "0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913", Amount: "10000000000000000",
})
var apiErr *routerhouse.Error
if errors.As(err, &apiErr) && apiErr.Retryable() { /* wait apiErr.RetryAfter */ }
```

Standard library only. `GetOrder` returns the transaction (or approval steps) for your signer. Generated from the
OpenAPI spec.

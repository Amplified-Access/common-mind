---
topic: observability
last_verified: 2026-11-30
sources:
  - internal/transport/middleware/sentry.go
  - internal/transport/middleware/sentry_test.go
  - internal/transport/handlers/routes.go
  - internal/transport/handlers/sentry_routes_test.go
  - internal/server/server.go
  - pkg/logger/sentry.go
  - pkg/logger/sentry_test.go
  - cmd/api/main.go
  - internal/bootstrap/bootstrap.go
  - .env.example
  - go.mod
  - ../.github/workflows/backend-cd.yml
---

# Observability (Sentry)

Sentry receives handler panics (error events), request traces (transactions) and warning/error logs. The Sentry project is `commonmind-server` in the `commonmind-7m` organisation; the web app and the standalone Data Lab report to `commonmind-frontend` (see `RUNBOOK.md`). Prometheus metrics and pprof are covered in [routing](routing.md).

## Sentry SDK

| Package | Version |
|---|---|
| `github.com/getsentry/sentry-go` | v0.50.0 |
| `github.com/getsentry/sentry-go/gin` | v0.50.0 |
| `github.com/getsentry/sentry-go/slog` | v0.50.0 |

## `internal/transport/middleware/sentry.go`

```go
type SentryOptions struct {
    DSN              string           // empty disables Sentry
    Environment      string           // the app's ENV; empty → SDK reads SENTRY_ENVIRONMENT
    TracesSampleRate float64          // fraction of requests traced, [0, 1]
    Transport        sentry.Transport // nil in production; tests pass an in-memory transport
}

func TracesSampleRate(env string) float64                    // "staging"/"production" → 0.1, anything else → 1.0
func SentryClientOptions(opts SentryOptions) sentry.ClientOptions
func SentryMiddleware(opts SentryOptions) gin.HandlerFunc
func PanicStatus() gin.HandlerFunc                             // marks an unwritten response 500 on panic, re-panics
```

`SentryClientOptions` maps the struct onto the SDK:

```go
sentry.ClientOptions{
    Dsn:              opts.DSN,
    Environment:      opts.Environment,
    EnableTracing:    true,
    TracesSampleRate: opts.TracesSampleRate,
    AttachStacktrace: true,
    Transport:        opts.Transport,
}
```

- `AttachStacktrace` matters for panics with a plain string (`panic("…")`): the SDK reports those as a message, which has no stack trace without it. A panic with an `error` is reported as an exception with its stack either way.
- `SendDefaultPII` stays off (its default): no IP addresses, cookies or request bodies.
- `Release` is deliberately not set (see [Release](#release)).

`SentryMiddleware` behaviour:
- `opts.DSN == ""` → returns `func(c *gin.Context) { c.Next() }` (no-op; `sentry.Init` is never called).
- `sentry.Init(SentryClientOptions(opts))` fails (e.g. malformed DSN) → logs `slog.Warn("sentry: init failed, continuing without error tracking", ...)` and returns the no-op. Startup is never blocked.
- Otherwise → returns `sentrygin.New(sentrygin.Options{Repanic: true})`. It starts a transaction per request (named `"<METHOD> <route>"`, e.g. `GET /health`), reports a panic as a `fatal` event, then re-panics so an outer `gin.Recovery()` writes the 500.

## Middleware order

`RegisterRoutes` in `internal/transport/handlers/routes.go`:

```go
func (h *Handler) RegisterRoutes(rps float64, burst int, sentryOpts middleware.SentryOptions, allowedOrigins []string) http.Handler
```

```go
r.Use(middleware.RequestID())
r.Use(gin.Recovery(), gin.Logger())          // debug mode; release: gin.Recovery(), middleware.Logger()
r.Use(middleware.SentryMiddleware(sentryOpts))
r.Use(middleware.PanicStatus())
r.Use(middleware.PrometheusMiddleware())
r.Use(middleware.RateLimit(rps, burst))
r.Use(cors.New(...))                          // AllowHeaders includes sentry-trace and baggage
```

A middleware registered later runs inside the earlier ones. `gin.Recovery()` must come **before** `SentryMiddleware`: the panic reaches Sentry first, Sentry reports and re-panics, and Recovery answers 500. With Sentry registered before Recovery, Recovery would swallow the panic and Sentry would never see it.

`PanicStatus()` sits just inside Sentry. Sentry finishes the request's transaction while the panic passes through, before Recovery writes the 500, so without it the transaction would record Gin's default 200. `PanicStatus` marks an unwritten response as 500 and re-panics; the stack trace still reaches the code that panicked. `TestRegisterRoutes_HandlerPanic_IsReportedToSentry` guards this order.

CORS allows the `sentry-trace` and `baggage` request headers, which the Sentry SDK in the web app and the Data Lab adds to their calls to `NEXT_PUBLIC_BACKEND_URL`, so a page's API requests join the page's trace.

## Wiring (`internal/server/server.go`)

```go
// Release is left to the SDK, which reads SENTRY_RELEASE.
sentryOpts := middleware.SentryOptions{
    DSN:              app.Config.SentryDSN,
    Environment:      app.Config.Env,
    TracesSampleRate: middleware.TracesSampleRate(app.Config.Env),
}
routes := h.RegisterRoutes(app.Config.RateLimitRPS, app.Config.RateLimitBurst, sentryOpts, app.Config.CORSAllowedOrigins)
// Sentry starts in RegisterRoutes; from here warnings and errors go to it as logs too.
slog.SetDefault(logger.WithSentry(slog.Default()))
```

## Logs (`pkg/logger/sentry.go`)

`logger.WithSentry(l)` returns a logger that writes everything `l` does (stdout, as before) and also sends **warn, error and fatal** records to Sentry Logs through `sentryslog`, joined into one handler with `slog.NewMultiHandler`. Info is left out because the request logger (`middleware.Logger`) writes one Info line per request; its 4xx (Warn) and 5xx (Error) lines do reach Sentry. The client IP (`ip` attribute) is dropped before sending.

- When Sentry isn't running (`!sentry.CurrentHub().Client().IsEnabled()`) it returns `l` unchanged.
- It must be called **after** `sentry.Init`: the Sentry handler binds to the client that exists when it is made. That's why it runs in `NewServer`, after `RegisterRoutes`, and not in `bootstrap.Run`.
- sentry-go v0.50 replaces a nil client with a shared no-op one, so "is Sentry on" is `Client().IsEnabled()`, never `Client() != nil`.

## Environment

Events, transactions and logs are tagged with `ENV` (`local`, `staging`, `production`). Trace sampling follows it too:

| `ENV` | `TracesSampleRate` |
|---|---|
| `staging`, `production` | `0.1` |
| anything else (incl. empty, `local`) | `1.0` |

## Release

`ClientOptions.Release` is left empty, so sentry-go fills it itself (`defaultRelease()` in the SDK), first match wins:

1. `SENTRY_RELEASE`
2. CI/platform variables: `HEROKU_BUILD_COMMIT`, `HEROKU_SLUG_COMMIT`, `SOURCE_VERSION`, `CODEBUILD_RESOLVED_SOURCE_VERSION`, `CIRCLE_SHA1`, `GAE_DEPLOYMENT_ID`, `GITHUB_SHA`, `COMMIT_REF`, `VERCEL_GIT_COMMIT_SHA`, `ZEIT_*_COMMIT_SHA`
3. `vcs.revision` from the binary's build info
4. `git describe --long --always --dirty`, if `git` is on the PATH (locally this gives e.g. `v1.0.0-41-g0e9be7d-dirty`)

`SENTRY_RELEASE` is not read by `loadConfig()`; it is not on `Config`.

## Shutdown flush

`cmd/api/main.go`, at the end of the graceful-shutdown sequence:

```go
// Send any Sentry events and logs still buffered (a no-op when Sentry is off).
if sentry.CurrentHub().Client().IsEnabled() && !sentry.Flush(2*time.Second) {
    slog.Warn("sentry: flush timed out, some events may be lost")
}
```

## Environment variables

| Variable | Read by | Default | Effect |
|---|---|---|---|
| `SENTRY_DSN` | `loadConfig()` → `Config.SentryDSN` | `""` | Empty disables Sentry. Not validated. |
| `SENTRY_RELEASE` | sentry-go directly | `""` | Release tag on every event; set to the deployed git SHA. Empty → the fallbacks above. |
| `ENV` | `loadConfig()` → `Config.Env` | — | Sentry environment and trace sample rate. |

Locally, put them in `backend/.env` (loaded by `godotenv/autoload`). In staging/production, `SENTRY_DSN` is a Railway service variable, and `.github/workflows/backend-cd.yml` sets `SENTRY_RELEASE` to `github.sha` with `railway variable set … --skip-deploys` just before `railway up` (see `RUNBOOK.md`).

## Checking it end to end

With `SENTRY_DSN` set, add a temporary route that panics (`r.GET("/sentry-test-error", func(c *gin.Context) { panic("Sentry test error " + c.Query("id")) })`), start the server, and call it with a run ID (`curl "localhost:8080/sentry-test-error?id=$(date +%s)"`). Defining the route sends nothing; the request does. The issue shows up within seconds:

```bash
sentry issue list commonmind-7m/commonmind-server --query "Sentry test error" --period 1h
sentry issue view <SHORT-ID> --json --fields shortId,title,permalink
```

`sentry issue list` truncates titles in its table; match the run ID with `--json`, or search with `sentry api "organizations/commonmind-7m/issues/?query=<id>&statsPeriod=1h"`. An event with a stack trace groups differently from one without, so the same message can open a second issue. Remove the route afterwards.

## Testing

Tests never contact Sentry. They pass a syntactically valid DSN (`https://key@o0.ingest.sentry.io/0`) plus an in-memory `sentry.Transport` that records events, and unbind the global client afterwards.

| Test | Covers |
|---|---|
| `internal/transport/middleware/sentry_test.go` | `TracesSampleRate` per env; `SentryClientOptions` (tracing and stack traces on, `Release` empty, transport passed through); no-op without DSN and with an invalid DSN; a panic reported with environment, release from `SENTRY_RELEASE` (`t.Setenv`) and level `fatal`, then 500 from `gin.Recovery` |
| `internal/transport/handlers/sentry_routes_test.go` | Through the real `RegisterRoutes` chain: a panic in `HealthHandler` yields one error event (its stack trace reaching `GetHealth`) and one `GET /health` transaction with status `internal_error`, and a 500 |
| `pkg/logger/sentry_test.go` | `WithSentry` returns the logger unchanged without Sentry; with it, warn and error reach Sentry (info doesn't), everything still reaches the local handler, and `ip` isn't sent |

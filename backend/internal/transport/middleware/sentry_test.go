package middleware_test

import (
	"context"
	"net/http"
	"net/http/httptest"
	"sync"
	"testing"
	"time"

	sentry "github.com/getsentry/sentry-go"
	"github.com/gin-gonic/gin"

	"backend/internal/transport/middleware"
)

// testDSN is syntactically valid but never contacted: tests that initialise
// the SDK pass an in-memory transport.
const testDSN = "https://key@o0.ingest.sentry.io/0"

// recordingTransport is an in-memory sentry.Transport that keeps every event
// the SDK hands it. It replaces the network, not the database.
type recordingTransport struct {
	mu     sync.Mutex
	events []*sentry.Event
}

func (t *recordingTransport) Configure(sentry.ClientOptions)        {}
func (t *recordingTransport) Flush(time.Duration) bool              { return true }
func (t *recordingTransport) FlushWithContext(context.Context) bool { return true }
func (t *recordingTransport) Close()                                {}
func (t *recordingTransport) SendEvent(e *sentry.Event) {
	t.mu.Lock()
	defer t.mu.Unlock()
	t.events = append(t.events, e)
}

// errorEvents returns the captured events that are not performance transactions.
func (t *recordingTransport) errorEvents() []*sentry.Event {
	t.mu.Lock()
	defer t.mu.Unlock()
	var out []*sentry.Event
	for _, e := range t.events {
		if e.Type != "transaction" {
			out = append(out, e)
		}
	}
	return out
}

// resetSentry unbinds the global client so one test's SDK setup does not leak
// into the next.
func resetSentry(t *testing.T) {
	t.Helper()
	t.Cleanup(func() { sentry.CurrentHub().BindClient(nil) })
}

func TestTracesSampleRate(t *testing.T) {
	tests := []struct {
		env  string
		want float64
	}{
		{env: "", want: 1.0},
		{env: "local", want: 1.0},
		{env: "development", want: 1.0},
		{env: "staging", want: 0.1},
		{env: "production", want: 0.1},
	}
	for _, tt := range tests {
		t.Run("env="+tt.env, func(t *testing.T) {
			if got := middleware.TracesSampleRate(tt.env); got != tt.want {
				t.Errorf("TracesSampleRate(%q) = %v, want %v", tt.env, got, tt.want)
			}
		})
	}
}

func TestSentryClientOptions(t *testing.T) {
	transport := &recordingTransport{}
	got := middleware.SentryClientOptions(middleware.SentryOptions{
		DSN:              testDSN,
		Environment:      "production",
		TracesSampleRate: 0.1,
		Transport:        transport,
	})

	if got.Dsn != testDSN {
		t.Errorf("Dsn = %q, want %q", got.Dsn, testDSN)
	}
	if got.Environment != "production" {
		t.Errorf("Environment = %q, want %q", got.Environment, "production")
	}
	if !got.EnableTracing {
		t.Error("EnableTracing = false, want true")
	}
	// Panics with a plain string and captured messages carry a stack trace too.
	if !got.AttachStacktrace {
		t.Error("AttachStacktrace = false, want true")
	}
	if got.TracesSampleRate != 0.1 {
		t.Errorf("TracesSampleRate = %v, want 0.1", got.TracesSampleRate)
	}
	// Release is left empty so the SDK falls back to SENTRY_RELEASE.
	if got.Release != "" {
		t.Errorf("Release = %q, want empty (SDK reads SENTRY_RELEASE)", got.Release)
	}
	if got.Transport != transport {
		t.Error("Transport was not passed through")
	}
}

func TestSentryMiddleware_NoDSN_IsNoOp(t *testing.T) {
	gin.SetMode(gin.TestMode)
	r := gin.New()
	r.Use(middleware.SentryMiddleware(middleware.SentryOptions{}))
	r.GET("/", func(c *gin.Context) { c.Status(http.StatusOK) })

	w := httptest.NewRecorder()
	req := httptest.NewRequest(http.MethodGet, "/", nil)
	r.ServeHTTP(w, req)

	if w.Code != http.StatusOK {
		t.Errorf("expected 200, got %d", w.Code)
	}
}

func TestSentryMiddleware_InvalidDSN_IsNoOp(t *testing.T) {
	resetSentry(t)
	gin.SetMode(gin.TestMode)
	r := gin.New()
	r.Use(middleware.SentryMiddleware(middleware.SentryOptions{DSN: "not-a-dsn"}))
	r.GET("/", func(c *gin.Context) { c.Status(http.StatusOK) })

	w := httptest.NewRecorder()
	r.ServeHTTP(w, httptest.NewRequest(http.MethodGet, "/", nil))

	if w.Code != http.StatusOK {
		t.Errorf("expected 200, got %d", w.Code)
	}
}

func TestSentryMiddleware_WithDSN_ReturnsHandler(t *testing.T) {
	resetSentry(t)
	h := middleware.SentryMiddleware(middleware.SentryOptions{DSN: testDSN, Transport: &recordingTransport{}})
	if h == nil {
		t.Fatal("expected non-nil handler")
	}
}

// A panic below the Sentry middleware is reported with the configured
// environment and the release from SENTRY_RELEASE, then re-panicked so an
// outer gin.Recovery can still answer 500.
func TestSentryMiddleware_Panic_ReportsEventWithEnvironmentAndRelease(t *testing.T) {
	resetSentry(t)
	t.Setenv("SENTRY_RELEASE", "abc123")
	gin.SetMode(gin.TestMode)

	transport := &recordingTransport{}
	r := gin.New()
	r.Use(gin.Recovery())
	r.Use(middleware.SentryMiddleware(middleware.SentryOptions{
		DSN:              testDSN,
		Environment:      "staging",
		TracesSampleRate: 1.0,
		Transport:        transport,
	}))
	r.GET("/boom", func(c *gin.Context) { panic("boom") })

	w := httptest.NewRecorder()
	r.ServeHTTP(w, httptest.NewRequest(http.MethodGet, "/boom", nil))

	if w.Code != http.StatusInternalServerError {
		t.Errorf("expected 500 from gin.Recovery, got %d", w.Code)
	}
	events := transport.errorEvents()
	if len(events) != 1 {
		t.Fatalf("expected 1 error event, got %d", len(events))
	}
	if events[0].Environment != "staging" {
		t.Errorf("Environment = %q, want %q", events[0].Environment, "staging")
	}
	if events[0].Release != "abc123" {
		t.Errorf("Release = %q, want %q (from SENTRY_RELEASE)", events[0].Release, "abc123")
	}
	if events[0].Level != sentry.LevelFatal {
		t.Errorf("Level = %q, want %q", events[0].Level, sentry.LevelFatal)
	}
}

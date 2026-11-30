package handlers

import (
	"net/http"
	"net/http/pprof"

	"github.com/gin-contrib/cors"
	"github.com/gin-gonic/gin"
	"github.com/prometheus/client_golang/prometheus/promhttp"
	swaggerFiles "github.com/swaggo/files"
	ginSwagger "github.com/swaggo/gin-swagger"

	_ "backend/docs/swagger"
	"backend/internal/transport/middleware"
)

// RegisterRoutes creates the Gin engine, applies middleware, and registers all routes.
// rps and burst configure IP-based rate limiting; pass rps<=0 to disable.
// sentryOpts configures Sentry error tracking and tracing; an empty DSN disables it.
// allowedOrigins is the list of CORS allowed origins; defaults to localhost:3000 when empty.
// Firebase auth is read from h.verifier; nil disables auth (dev only).
func (h *Handler) RegisterRoutes(rps float64, burst int, sentryOpts middleware.SentryOptions, allowedOrigins []string) http.Handler {
	r := gin.New()

	// Order matters: a middleware registered later runs inside the earlier ones.
	// gin.Recovery must wrap Sentry, so Sentry sees a handler panic first,
	// reports it, re-panics (Repanic: true), and Recovery then writes the 500.
	r.Use(middleware.RequestID())

	// Use Gin's colorful logger locally; structured slog logger in staging/production.
	if gin.Mode() == gin.DebugMode {
		r.Use(gin.Recovery(), gin.Logger())
	} else {
		r.Use(gin.Recovery(), middleware.Logger())
	}

	r.Use(middleware.SentryMiddleware(sentryOpts))
	r.Use(middleware.PanicStatus())
	r.Use(middleware.PrometheusMiddleware())
	r.Use(middleware.RateLimit(rps, burst))

	r.Use(cors.New(cors.Config{
		AllowOrigins: allowedOrigins,
		AllowMethods: []string{"GET", "POST", "PUT", "DELETE", "OPTIONS", "PATCH"},
		// sentry-trace and baggage carry the web app's trace on to the API's.
		AllowHeaders:     []string{"Accept", "Authorization", "Content-Type", "sentry-trace", "baggage"},
		AllowCredentials: true,
	}))

	r.GET("/", h.HelloWorldHandler)
	r.GET("/health", h.HealthHandler)
	r.GET("/ws", h.WsHandler)

	// In staging/production, restrict /metrics to loopback and RFC 1918 addresses
	// so Prometheus can scrape from the internal network but external clients cannot.
	if gin.Mode() == gin.ReleaseMode {
		r.GET("/metrics", middleware.LocalNetworkOnly(), gin.WrapH(promhttp.Handler()))
	} else {
		r.GET("/metrics", gin.WrapH(promhttp.Handler()))
	}

	r.GET("/swagger/*any", ginSwagger.WrapHandler(swaggerFiles.Handler))

	// /debug/pprof — always restricted to loopback / RFC 1918 (never public).
	debug := r.Group("/debug/pprof", middleware.LocalNetworkOnly())
	{
		debug.GET("/", gin.WrapF(pprof.Index))
		debug.GET("/cmdline", gin.WrapF(pprof.Cmdline))
		debug.GET("/profile", gin.WrapF(pprof.Profile))
		debug.GET("/symbol", gin.WrapF(pprof.Symbol))
		debug.POST("/symbol", gin.WrapF(pprof.Symbol))
		debug.GET("/trace", gin.WrapF(pprof.Trace))
		debug.GET("/:profile", gin.WrapF(pprof.Index))
	}

	// Asynqmon job-monitoring UI — debug/local only.
	if gin.Mode() == gin.DebugMode && h.queueUI != nil {
		r.GET("/admin/queues", gin.WrapH(h.queueUI))
		r.Any("/admin/queues/*path", gin.WrapH(h.queueUI))
	}

	// Public Data Lab reads: the landing page shows them before sign-in.
	publicLab := r.Group("/api/v1/data-lab")
	publicLab.GET("/languages", h.ListLanguagesHandler)
	publicLab.GET("/progress", h.ProgressHandler)
	publicLab.GET("/features", h.FeaturesHandler)

	// The Data Lab admin: the team's view of every volunteer's work, behind
	// the shared ADMIN_PASSWORD rather than a Firebase sign-in.
	if h.dataLabAdmin != nil && h.adminPassword != "" {
		admin := r.Group("/api/v1/admin/data-lab", middleware.AdminPassword(h.adminPassword))
		admin.GET("/translators", h.AdminTranslatorsHandler)
		admin.GET("/translators/:id", h.AdminTranslatorHandler)
		admin.GET("/contributions", h.AdminContributionsHandler)
		admin.PUT("/translators/:id/languages/:language", h.AdminSetLevelHandler)
	}

	api := r.Group("/api/v1")
	if h.verifier != nil {
		api.Use(middleware.FirebaseAuth(h.verifier))
	}
	api.GET("/me", h.MeHandler)

	lab := api.Group("/data-lab")
	lab.GET("/me", h.DataLabMeHandler)
	lab.POST("/onboarding", h.OnboardHandler)
	lab.POST("/consent/voice", h.AcceptVoiceConsentHandler)
	lab.POST("/consent/video", h.AcceptVideoConsentHandler)
	lab.GET("/tasks/next", h.NextTaskHandler)
	lab.POST("/recordings", h.StartRecordingHandler)
	lab.POST("/contributions", h.ContributeHandler)
	lab.GET("/reviews/next", h.NextReviewHandler)
	lab.POST("/reviews", h.ReviewHandler)

	if h.userRepo != nil {
		api.PATCH("/me", h.UpdateMeHandler)
		api.DELETE("/me", h.DeleteMeHandler)
	}

	return r
}

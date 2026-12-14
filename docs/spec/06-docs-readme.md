# Phase 6 — README and AI Usage Log

Skills: `antislop-copywriting`, `antislop-human`. Plain, honest, concise. The README must be written for evaluators first.

## Required README sections, in this order
1. **Overview and live URL** (if deployed; otherwise say not deployed and why).
2. **Quick start:** prerequisites, `npm run setup`, `.env` from `.env.example`, `npm run dev`, `npm test`, `npm run build`. Include a `curl` demo: login → create order → patch status, plus `AUTH_ENABLED=false` shortcut. Demo accounts per role.
3. **Features by tier** (P0, P1, P2) and API reference table.
4. **Architecture overview:** ASCII diagram (Vue 3/Pinia → Express API → services → repositories → SQLite; event bus → SSE/long-poll; job queue → DLQ), layer responsibilities, data model, link to `docs/schema.sql`, seed data note.
5. **Technical choices and library justification table** (every dependency, one line why, and the alternative rejected).
6. **Scalability:** indexes and pagination for thousands of orders, stateless API, PostgreSQL migration, read replicas, partitioning or archiving by `created_at`, Redis caching and invalidation, load balancer and autoscaling, CDN, CAP and eventual consistency trade-offs, backward-compatible migrations, canary and rolling deploys, rollback, disaster recovery, cost notes.
7. **Extending to microservices:** extract an Order Service (bounded context, own database, API gateway, auth at the edge), message broker (Kafka or RabbitMQ) replacing the in-process bus, outbox pattern for reliable events, saga orchestration across Order, Scheduling and Notification services, idempotent consumers, service-to-service auth, observability (tracing, metrics), and migration steps from the modular monolith.
8. **Testing strategy:** pyramid, what each suite proves, how to run, coverage, chaos tests, a11y checks, what is not covered.
9. **Security:** JWT rotation, cookie and CSRF reasoning, rate limiting, validation, headers.
10. **Assumptions and trade-offs:** single-node SQLite, roles, demo auth, Malaysian time, status flow, priority formula and why it is explainable.
11. **Deferred / Roadmap:** distributed lock and leader election, encryption at rest, virtualization, partitioning, with reasons.
12. **Stakeholder paragraph:** one non-technical paragraph for manufacturing executives on how AI-prioritised orders, automated status tracking and self-healing queues advance SuDu AI's goal of automating 80% of routine operations.
13. **AI Usage Log** (exact title). Tools: OpenCode Desktop with DeepSeek via TokenRouter. For each entry: exact prompt, full or relevant output, how it was incorporated or modified. Link to full transcripts in `docs/ai-log/`. State honestly what was hand-edited.

## Exit criteria
Every Task.txt documentation bullet visibly present. Links resolve. Commands in the README were run as written. Save `docs/ai-log/phase-6.md`, update `PROGRESS.md`, commit.

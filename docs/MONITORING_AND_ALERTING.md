# Production Monitoring and Alerting Runbook

This document defines the production observability, telemetry, and alerting architecture for the AIT World Service Portal.

---

## 1. Core Metrics & Alerting Thresholds

| Metric | Target / SLA | Alert Threshold | Severity | Recommended Notification Channel | Action Runbook |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **5xx Error Rate** | < 0.1% | > 1.0% over 5 mins | **P1 - Critical** | PagerDuty / On-call Phone / Slack #incidents | Check recent deployments, error logs, and `/api/health`. Roll back if related to code release. |
| **Login Failures** | < 5 / hr | > 5 failures in 5m from single IP or > 20 globally | **P2 - High** | Slack #security-alerts | Verify brute-force lockout status in `LoginAttempt` table. Block offending IP range if botnet. |
| **OTP Failures** | < 2% | > 3 consecutive failures for single target | **P3 - Warning** | Slack #security-alerts | Confirm whether user is encountering SMS/Email delivery latency or if credential stuffing. |
| **Database Errors** | 0% | > 0.5% query failure or pool wait > 5s | **P1 - Critical** | PagerDuty / Slack #incidents | Check Neon / PostgreSQL connection pool saturation, idle transactions, and CPU spikes. |
| **Google Sheets Sync Failures**| < 0.5% | > 3 consecutive sync failures | **P2 - High** | Slack #ops-integrations | Check service account OAuth token, rate limits on Google Sheets API, and re-sync queue. |
| **Email Dispatch Failures** | < 1% | > 2% SMTP failures in 15m | **P2 - High** | Slack #ops-integrations | Verify SMTP provider (SendGrid / SES / Resend) credits, credentials, and bounce rates. |
| **P95 Request Latency** | < 300ms | > 800ms sustained over 5m | **P2 - High** | Slack #ops-performance | Check slow query logs, database indexes, and server CPU/memory throttling. |
| **P99 Request Latency** | < 800ms | > 2000ms sustained over 5m | **P2 - High** | Slack #ops-performance | Inspect long-running database transactions or external API timeouts. |
| **CPU Saturation** | < 60% | > 80% sustained over 10m | **P2 - High** | CloudWatch / Slack #ops-infrastructure | Scale up container/server instance or optimize expensive background tasks. |
| **Memory Saturation** | < 70% | > 85% sustained over 10m | **P1 - Critical** | PagerDuty / Slack #ops-infrastructure | Inspect for Node.js memory leaks, heap consumption in file uploads, restart container. |

---

## 2. Healthcheck Endpoint (`/api/health`)

The portal includes an active healthcheck endpoint at:
`GET /api/health`

### Response Payload:
```json
{
  "status": "healthy",
  "timestamp": "2026-09-03T12:00:00.000Z",
  "uptimeSeconds": 14205,
  "database": {
    "status": "healthy",
    "latencyMs": 14
  },
  "memory": {
    "rssMb": 88.42,
    "heapUsedMb": 42.15,
    "heapTotalMb": 65.3
  },
  "version": "1.0.0"
}
```

### Uptime Monitor Integration:
- Configure uptime probes (AWS Route53 Health Checks, Datadog Synthetics, Pingdom, or BetterUptime) to poll `/api/health` every **30 seconds**.
- An HTTP status code of `503` indicates database unreachability or severe degradation.

---

## 3. Structured Event Logging Telemetry

All critical business events are emitted via `logger.event(...)` as single-line JSON logs in production. Log aggregators (CloudWatch Insights, Datadog Log Management, Grafana Loki) can parse and alert on the following event taxonomy:

### Event Taxonomy
- `ticket_created`: Emitted when customer or company creates a new ticket.
- `ticket_started`: Emitted when engineer starts work (`ASSIGNED` or `REOPENED` $\rightarrow$ `IN_PROGRESS`).
- `ticket_resolution_submitted`: Emitted when engineer submits diagnosis and parts.
- `ticket_closed`: Emitted upon customer OTP verification and ticket closure.
- `ticket_reopened`: Emitted when customer reopens a ticket.
- `otp_requested`: Emitted when an OTP verification code is dispatched.
- `otp_verified`: Emitted on successful OTP verification.
- `otp_failed`: Emitted on invalid, expired, or locked-out OTP attempts.
- `login_success` & `login_failure`: Emitted by the authentication subsystem.

### Datadog / CloudWatch Log Query Examples

#### Find OTP Brute-force Attempts in Last 15 Minutes:
```sql
fields @timestamp, target, reason, ip
| filter event = "otp_failed"
| stats count() as failed_attempts by target, ip
| filter failed_attempts > 3
```

#### Find High-Latency Database Queries:
```sql
fields @timestamp, context, error.message
| filter level = "error" and message like /API Error/
| sort @timestamp desc
| limit 50
```

---

## 4. Alert Routing & Escalation Matrix

1. **P1 (Critical - Outage or Data Integrity Risk)**:
   - Automated escalation: PagerDuty on-call engineer alerted within 2 minutes.
   - Secondary escalation: Lead Architect alerted if unacknowledged within 10 minutes.
2. **P2 (High - Degraded Feature or Security Anomaly)**:
   - Slack notification to `#ait-portal-alerts` with 30-minute acknowledgement SLA.
3. **P3 (Warning - Non-blocking Operational Warning)**:
   - Recorded in daily operational summary report.

CREATE TABLE login_attempt_limits (
    email_hash text PRIMARY KEY,
    window_start timestamptz NOT NULL DEFAULT now(),
    attempts integer NOT NULL DEFAULT 1
);

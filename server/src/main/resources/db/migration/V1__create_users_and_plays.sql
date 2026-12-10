CREATE TABLE users (
    id uuid PRIMARY KEY,
    email varchar(254) NOT NULL UNIQUE,
    password_hash text NOT NULL,
    display_name varchar(80) NOT NULL DEFAULT '',
    created_at timestamptz NOT NULL DEFAULT now(),
    play_revision bigint NOT NULL DEFAULT 0
);

CREATE TABLE plays (
    user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    id text NOT NULL,
    created_at timestamptz NOT NULL,
    problem_occurred_at date,
    completed_at timestamptz,
    deleted_at timestamptz,
    situation text NOT NULL,
    cause text NOT NULL,
    problem text NOT NULL,
    response text NOT NULL,
    execution_state text CHECK (execution_state IN ('EXECUTED', 'PARTIALLY_EXECUTED', 'NOT_EXECUTED')),
    execution_explanation text NOT NULL,
    result_state text CHECK (result_state IN ('RESOLVED', 'PARTIALLY_RESOLVED', 'UNRESOLVED', 'UNCERTAIN')),
    result_explanation text NOT NULL,
    stress_change text CHECK (stress_change IN ('DECREASE', 'NO_CHANGE', 'INCREASE')),
    control_change text CHECK (control_change IN ('DECREASE', 'NO_CHANGE', 'INCREASE')),
    next_action_state text CHECK (next_action_state IN ('DEFINED', 'NO_CHANGE', 'UNKNOWN')),
    next_action_content text NOT NULL,
    insight text NOT NULL,
    PRIMARY KEY (user_id, id),
    CHECK (length(id) BETWEEN 1 AND 256 AND length(btrim(situation)) > 0),
    CHECK (completed_at IS NULL OR (
        length(btrim(cause)) > 0 AND length(btrim(problem)) > 0 AND length(btrim(response)) > 0
        AND execution_state IS NOT NULL AND result_state IS NOT NULL
        AND stress_change IS NOT NULL AND control_change IS NOT NULL
        AND next_action_state IS NOT NULL
        AND (next_action_state <> 'DEFINED' OR length(btrim(next_action_content)) > 0)
    ))
);
CREATE INDEX plays_completed_idx ON plays (user_id, completed_at DESC) WHERE deleted_at IS NULL;
CREATE INDEX plays_trash_idx ON plays (user_id, deleted_at DESC) WHERE deleted_at IS NOT NULL;

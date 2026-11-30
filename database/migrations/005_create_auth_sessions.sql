CREATE TABLE auth_sessions (
    jti UUID PRIMARY KEY,
    user_id BIGINT NOT NULL
        REFERENCES users(id) ON DELETE CASCADE,
    expires_at TIMESTAMPTZ NOT NULL,
    revoked_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_auth_sessions_user
ON auth_sessions(user_id);

CREATE INDEX idx_auth_sessions_expiry
ON auth_sessions(expires_at);
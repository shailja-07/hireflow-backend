

CREATE TYPE user_role AS ENUM (
    'RECRUITER',
    'INTERVIEWER'
);

CREATE TYPE job_status AS ENUM (
    'OPEN',
    'CLOSED'
);

CREATE TYPE application_stage AS ENUM (
    'APPLIED',
    'SCREENING',
    'INTERVIEW',
    'OFFER',
    'HIRED',
    'REJECTED'
);

CREATE TYPE application_event_type AS ENUM (
    'APPLICATION_CREATED',
    'APPLICATION_UPDATED',
    'STAGE_CHANGED',
    'REJECTED',
    'REINSTATED',
    'INTERVIEWER_ASSIGNED',
    'INTERVIEWER_UNASSIGNED',
    'FEEDBACK_SUBMITTED',
    'INTERVIEW_SCHEDULED',
    'INTERVIEW_UPDATED'
);

CREATE TYPE interview_status AS ENUM (
    'SCHEDULED',
    'COMPLETED',
    'CANCELLED'
);




CREATE TABLE users (
    id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,

    name VARCHAR(120) NOT NULL,

    email VARCHAR(255) NOT NULL,

    password_hash TEXT NOT NULL,

    role user_role NOT NULL,

    is_active BOOLEAN NOT NULL DEFAULT TRUE,

    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),

    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE UNIQUE INDEX users_email_unique
ON users (LOWER(email));




CREATE TABLE job_openings (
    id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,

    title VARCHAR(200) NOT NULL,

    department VARCHAR(120) NOT NULL,

    description TEXT NOT NULL,

    status job_status NOT NULL DEFAULT 'OPEN',

    archived_at TIMESTAMPTZ,

    created_by BIGINT NOT NULL
        REFERENCES users(id) ON DELETE RESTRICT,

    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),

    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_jobs_status
ON job_openings(status);

CREATE INDEX idx_jobs_archived
ON job_openings(archived_at);




CREATE TABLE candidates (
    id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,

    name VARCHAR(150) NOT NULL,

    email VARCHAR(255) NOT NULL,

    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),

    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE UNIQUE INDEX candidates_email_unique
ON candidates (LOWER(email));




CREATE TABLE applications (
    id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,

    candidate_id BIGINT NOT NULL
        REFERENCES candidates(id) ON DELETE RESTRICT,

    job_id BIGINT NOT NULL
        REFERENCES job_openings(id) ON DELETE RESTRICT,

    source VARCHAR(100) NOT NULL,

    notes TEXT,

    stage application_stage NOT NULL DEFAULT 'APPLIED',

    rejected_from_stage application_stage,

    applied_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),

    stage_changed_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),

    hired_at TIMESTAMPTZ,

    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),

    CONSTRAINT valid_rejection_state CHECK (
        (
            stage = 'REJECTED'
            AND rejected_from_stage IS NOT NULL
            AND rejected_from_stage <> 'REJECTED'
        )
        OR
        (
            stage <> 'REJECTED'
            AND rejected_from_stage IS NULL
        )
    ),

    CONSTRAINT valid_hired_timestamp CHECK (
        (stage = 'HIRED' AND hired_at IS NOT NULL)
        OR
        (stage <> 'HIRED' AND hired_at IS NULL)
    )
);

CREATE INDEX idx_applications_candidate
ON applications(candidate_id);

CREATE INDEX idx_applications_job
ON applications(job_id);

CREATE INDEX idx_applications_stage
ON applications(stage);

CREATE INDEX idx_applications_applied_at
ON applications(applied_at DESC);

CREATE INDEX idx_applications_stage_changed
ON applications(stage_changed_at);

CREATE INDEX idx_applications_source
ON applications(source);




CREATE TABLE application_assignments (
    id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,

    application_id BIGINT NOT NULL
        REFERENCES applications(id) ON DELETE RESTRICT,

    interviewer_id BIGINT NOT NULL
        REFERENCES users(id) ON DELETE RESTRICT,

    assigned_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),

    CONSTRAINT unique_application_interviewer
    UNIQUE(application_id, interviewer_id)
);

CREATE INDEX idx_assignments_interviewer
ON application_assignments(interviewer_id);


-- Only INTERVIEWER accounts can be assigned.

CREATE OR REPLACE FUNCTION validate_interviewer_assignment()
RETURNS TRIGGER AS $$
BEGIN
    IF NOT EXISTS (
        SELECT 1
        FROM users
        WHERE id = NEW.interviewer_id
          AND role = 'INTERVIEWER'
          AND is_active = TRUE
    ) THEN
        RAISE EXCEPTION
            'Only active interviewer accounts can be assigned';
    END IF;

    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER trigger_validate_assignment
BEFORE INSERT OR UPDATE OF interviewer_id
ON application_assignments
FOR EACH ROW
EXECUTE FUNCTION validate_interviewer_assignment();




CREATE TABLE application_events (
    id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,

    application_id BIGINT NOT NULL
        REFERENCES applications(id) ON DELETE RESTRICT,

    actor_id BIGINT
        REFERENCES users(id) ON DELETE RESTRICT,

    event_type application_event_type NOT NULL,

    old_stage application_stage,

    new_stage application_stage,

    metadata JSONB NOT NULL DEFAULT '{}'::JSONB,

    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_events_application
ON application_events(application_id, created_at DESC);

CREATE INDEX idx_events_actor
ON application_events(actor_id);




CREATE TABLE feedback (
    id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,

    application_id BIGINT NOT NULL
        REFERENCES applications(id) ON DELETE RESTRICT,

    interviewer_id BIGINT NOT NULL
        REFERENCES users(id) ON DELETE RESTRICT,

    content TEXT NOT NULL,

    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),

    CONSTRAINT feedback_content_not_empty
    CHECK (LENGTH(TRIM(content)) > 0)
);

CREATE INDEX idx_feedback_application
ON feedback(application_id, created_at DESC);


-- Feedback must come from an assigned interviewer.

CREATE OR REPLACE FUNCTION validate_feedback_author()
RETURNS TRIGGER AS $$
BEGIN
    IF NOT EXISTS (
        SELECT 1
        FROM users u
        JOIN application_assignments aa
          ON aa.interviewer_id = u.id
        WHERE u.id = NEW.interviewer_id
          AND u.role = 'INTERVIEWER'
          AND u.is_active = TRUE
          AND aa.application_id = NEW.application_id
    ) THEN
        RAISE EXCEPTION
            'Feedback author must be an assigned interviewer';
    END IF;

    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER trigger_validate_feedback
BEFORE INSERT ON feedback
FOR EACH ROW
EXECUTE FUNCTION validate_feedback_author();




CREATE TABLE interviews (
    id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,

    application_id BIGINT NOT NULL
        REFERENCES applications(id) ON DELETE RESTRICT,

    interviewer_id BIGINT NOT NULL
        REFERENCES users(id) ON DELETE RESTRICT,

    scheduled_at TIMESTAMPTZ NOT NULL,

    status interview_status NOT NULL DEFAULT 'SCHEDULED',

    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),

    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_interviews_scheduled
ON interviews(scheduled_at);

CREATE INDEX idx_interviews_application
ON interviews(application_id);

CREATE INDEX idx_interviews_interviewer
ON interviews(interviewer_id);




CREATE TABLE alert_dismissals (
    id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,

    application_id BIGINT NOT NULL
        REFERENCES applications(id) ON DELETE RESTRICT,

    stage_entered_at TIMESTAMPTZ NOT NULL,

    dismissed_by BIGINT NOT NULL
        REFERENCES users(id) ON DELETE RESTRICT,

    dismissed_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),

    CONSTRAINT unique_alert_dismissal
    UNIQUE(application_id, stage_entered_at)
);

CREATE INDEX idx_alert_dismissals_application
ON alert_dismissals(application_id, stage_entered_at);




CREATE OR REPLACE FUNCTION prevent_history_mutation()
RETURNS TRIGGER AS $$
BEGIN
    RAISE EXCEPTION
        'This record is immutable and cannot be modified or deleted';
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER prevent_event_update
BEFORE UPDATE OR DELETE ON application_events
FOR EACH ROW
EXECUTE FUNCTION prevent_history_mutation();

CREATE TRIGGER prevent_feedback_update
BEFORE UPDATE OR DELETE ON feedback
FOR EACH ROW
EXECUTE FUNCTION prevent_history_mutation();




CREATE OR REPLACE FUNCTION update_updated_at()
RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at = NOW();
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER update_users_timestamp
BEFORE UPDATE ON users
FOR EACH ROW
EXECUTE FUNCTION update_updated_at();

CREATE TRIGGER update_jobs_timestamp
BEFORE UPDATE ON job_openings
FOR EACH ROW
EXECUTE FUNCTION update_updated_at();

CREATE TRIGGER update_candidates_timestamp
BEFORE UPDATE ON candidates
FOR EACH ROW
EXECUTE FUNCTION update_updated_at();

CREATE TRIGGER update_applications_timestamp
BEFORE UPDATE ON applications
FOR EACH ROW
EXECUTE FUNCTION update_updated_at();

CREATE TRIGGER update_interviews_timestamp
BEFORE UPDATE ON interviews
FOR EACH ROW
EXECUTE FUNCTION update_updated_at();

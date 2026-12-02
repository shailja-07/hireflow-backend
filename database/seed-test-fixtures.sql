

BEGIN;

DO $$
DECLARE
  recruiter_id BIGINT;
  interviewer1_id BIGINT;
  interviewer2_id BIGINT;
  interviewer3_id BIGINT;
  backend_job_id BIGINT;
  frontend_job_id BIGINT;
  iot_job_id BIGINT;
  archived_job_id BIGINT;
  v_candidate_id BIGINT;
  app_id BIGINT;
  rec RECORD;
  interviewer_id BIGINT;
BEGIN
  SELECT id INTO recruiter_id FROM users WHERE LOWER(email) = 'recruiter@hireflow.demo' AND role = 'RECRUITER';
  SELECT id INTO interviewer1_id FROM users WHERE LOWER(email) = 'interviewer1@hireflow.demo' AND role = 'INTERVIEWER';
  SELECT id INTO interviewer2_id FROM users WHERE LOWER(email) = 'interviewer2@hireflow.demo' AND role = 'INTERVIEWER';
  SELECT id INTO interviewer3_id FROM users WHERE LOWER(email) = 'interviewer3@hireflow.demo' AND role = 'INTERVIEWER';

  IF recruiter_id IS NULL OR interviewer1_id IS NULL OR interviewer2_id IS NULL OR interviewer3_id IS NULL THEN
    RAISE EXCEPTION 'Demo users missing. Run npm run seed first.';
  END IF;

  SELECT id INTO frontend_job_id FROM job_openings WHERE title = 'Frontend Developer' AND department = 'Engineering' ORDER BY id LIMIT 1;
  IF frontend_job_id IS NULL THEN
    INSERT INTO job_openings (title, department, description, created_by)
    VALUES ('Frontend Developer', 'Engineering', 'React, JavaScript, accessibility and frontend testing. [TEST FIXTURE]', recruiter_id)
    RETURNING id INTO frontend_job_id;
  END IF;

  SELECT id INTO iot_job_id FROM job_openings WHERE title = 'IoT Engineer' AND department = 'Research & Development' ORDER BY id LIMIT 1;
  IF iot_job_id IS NULL THEN
    INSERT INTO job_openings (title, department, description, created_by)
    VALUES ('IoT Engineer', 'Research & Development', 'Embedded systems, ESP32, MQTT and device integration. [TEST FIXTURE]', recruiter_id)
    RETURNING id INTO iot_job_id;
  END IF;

  SELECT id INTO archived_job_id FROM job_openings WHERE title = 'QA Automation Engineer - Archived Demo' AND department = 'Quality Assurance' ORDER BY id LIMIT 1;
  IF archived_job_id IS NULL THEN
    INSERT INTO job_openings (title, department, description, created_by, archived_at)
    VALUES ('QA Automation Engineer - Archived Demo', 'Quality Assurance', 'Archived position for testing archive and restore workflows. [TEST FIXTURE]', recruiter_id, NOW() - INTERVAL '2 days')
    RETURNING id INTO archived_job_id;
  END IF;

  -- name, email, job id, stage, source, days since application, days in current stage, rejected-from-stage
  FOR rec IN SELECT * FROM (VALUES
    ('Meera Iyer', 'meera.fixture@example.com', frontend_job_id, 'APPLIED', 'LinkedIn', 2, 2, NULL),
    ('Arjun Nair', 'arjun.fixture@example.com', frontend_job_id, 'SCREENING', 'Referral', 19, 13, NULL),
    ('Kavya Reddy', 'kavya.fixture@example.com', frontend_job_id, 'INTERVIEW', 'Careers Page', 16, 3, NULL),
    ('Dev Patel', 'dev.fixture@example.com', frontend_job_id, 'OFFER', 'Naukri', 21, 4, NULL),
    ('Nisha Rao', 'nisha.fixture@example.com', frontend_job_id, 'HIRED', 'Employee Referral', 40, 2, NULL),
    ('Kabir Das', 'kabir.fixture@example.com', iot_job_id, 'REJECTED', 'LinkedIn', 24, 15, 'SCREENING'),
    ('Tara Menon', 'tara.fixture@example.com', iot_job_id, 'SCREENING', 'Campus', 17, 12, NULL),
    ('Ishaan Bose', 'ishaan.fixture@example.com', iot_job_id, 'INTERVIEW', 'Careers Page', 14, 1, NULL),
    ('Riya Khanna', 'riya.fixture@example.com', iot_job_id, 'OFFER', 'Referral', 11, 2, NULL),
    ('Aditya Sen', 'aditya.fixture@example.com', archived_job_id, 'APPLIED', 'LinkedIn', 8, 8, NULL),
    ('Zoya Ali', 'zoya.fixture@example.com', frontend_job_id, 'SCREENING', 'Naukri', 30, 20, NULL),
    ('Neil Thomas', 'neil.fixture@example.com', iot_job_id, 'INTERVIEW', 'Referral', 9, 2, NULL)
  ) AS v(candidate_name, candidate_email, job_id, stage, source, days_ago, stalled_days, rejected_from)
  LOOP
    INSERT INTO candidates (name, email)
    VALUES (rec.candidate_name, rec.candidate_email)
    ON CONFLICT ((LOWER(email))) DO UPDATE SET name = EXCLUDED.name
    RETURNING id INTO v_candidate_id;

    app_id := NULL;
    SELECT a.id INTO app_id FROM applications a
    WHERE a.candidate_id = v_candidate_id AND a.job_id = rec.job_id AND a.notes = 'TEST_FIXTURE'
    ORDER BY a.id LIMIT 1;

    IF app_id IS NULL THEN
      INSERT INTO applications (candidate_id, job_id, source, notes, stage, rejected_from_stage,
        applied_at, stage_changed_at, hired_at, deleted_at)
      VALUES (
        v_candidate_id, rec.job_id, rec.source, 'TEST_FIXTURE', rec.stage::application_stage,
        rec.rejected_from::application_stage,
        NOW() - make_interval(days => rec.days_ago),
        NOW() - make_interval(days => rec.stalled_days),
        CASE WHEN rec.stage = 'HIRED' THEN NOW() - make_interval(days => rec.stalled_days) ELSE NULL END,
        CASE WHEN rec.candidate_email = 'neil.fixture@example.com' THEN NOW() - INTERVAL '1 day' ELSE NULL END
      ) RETURNING id INTO app_id;

      INSERT INTO application_events (application_id, actor_id, event_type, metadata, created_at)
      VALUES (app_id, recruiter_id, 'APPLICATION_CREATED', jsonb_build_object('source', rec.source, 'fixture', true), NOW() - make_interval(days => rec.days_ago));

      IF rec.stage IN ('SCREENING', 'INTERVIEW', 'OFFER', 'HIRED') THEN
        INSERT INTO application_events (application_id, actor_id, event_type, old_stage, new_stage, metadata, created_at)
        VALUES (app_id, recruiter_id, 'STAGE_CHANGED', 'APPLIED', rec.stage::application_stage,
          jsonb_build_object('fixture', true), NOW() - make_interval(days => rec.stalled_days));
      ELSIF rec.stage = 'REJECTED' THEN
        INSERT INTO application_events (application_id, actor_id, event_type, old_stage, new_stage, metadata, created_at)
        VALUES (app_id, recruiter_id, 'REJECTED', rec.rejected_from::application_stage, 'REJECTED',
          jsonb_build_object('fixture', true), NOW() - make_interval(days => rec.stalled_days));
      END IF;
    END IF;

    -- Assign interviewers to eligible fixture applications.
    IF rec.candidate_email IN ('kavya.fixture@example.com', 'ishaan.fixture@example.com', 'neil.fixture@example.com') THEN
      INSERT INTO application_assignments (application_id, interviewer_id)
      VALUES (app_id, interviewer1_id) ON CONFLICT DO NOTHING;
      INSERT INTO application_assignments (application_id, interviewer_id)
      VALUES (app_id, interviewer2_id) ON CONFLICT DO NOTHING;
    ELSIF rec.candidate_email IN ('arjun.fixture@example.com', 'tara.fixture@example.com') THEN
      INSERT INTO application_assignments (application_id, interviewer_id)
      VALUES (app_id, interviewer3_id) ON CONFLICT DO NOTHING;
    ELSIF rec.candidate_email = 'riya.fixture@example.com' THEN
      INSERT INTO application_assignments (application_id, interviewer_id)
      VALUES (app_id, interviewer1_id) ON CONFLICT DO NOTHING;
    END IF;
  END LOOP;

  -- Interview fixtures: future scheduled, past completed and cancelled.
  SELECT id INTO app_id FROM applications a JOIN candidates c ON c.id = a.candidate_id
  WHERE c.email = 'kavya.fixture@example.com' AND a.notes = 'TEST_FIXTURE' ORDER BY a.id LIMIT 1;
  IF NOT EXISTS (SELECT 1 FROM interviews WHERE application_id = app_id AND interviewer_id = interviewer1_id) THEN
    INSERT INTO interviews (application_id, interviewer_id, scheduled_at, status)
    VALUES (app_id, interviewer1_id, NOW() + INTERVAL '2 days', 'SCHEDULED');
  END IF;
  IF NOT EXISTS (SELECT 1 FROM interviews WHERE application_id = app_id AND interviewer_id = interviewer2_id) THEN
    INSERT INTO interviews (application_id, interviewer_id, scheduled_at, status)
    VALUES (app_id, interviewer2_id, NOW() - INTERVAL '2 days', 'COMPLETED');
  END IF;

  SELECT id INTO app_id FROM applications a JOIN candidates c ON c.id = a.candidate_id
  WHERE c.email = 'ishaan.fixture@example.com' AND a.notes = 'TEST_FIXTURE' ORDER BY a.id LIMIT 1;
  IF NOT EXISTS (SELECT 1 FROM interviews WHERE application_id = app_id AND interviewer_id = interviewer3_id) THEN
    INSERT INTO application_assignments (application_id, interviewer_id) VALUES (app_id, interviewer3_id) ON CONFLICT DO NOTHING;
    INSERT INTO interviews (application_id, interviewer_id, scheduled_at, status)
    VALUES (app_id, interviewer3_id, NOW() - INTERVAL '1 day', 'CANCELLED');
  END IF;

  -- Feedback must be authored by an interviewer assigned to that application.
  SELECT id INTO app_id FROM applications a JOIN candidates c ON c.id = a.candidate_id
  WHERE c.email = 'kavya.fixture@example.com' AND a.notes = 'TEST_FIXTURE' ORDER BY a.id LIMIT 1;
  IF NOT EXISTS (SELECT 1 FROM feedback WHERE application_id = app_id AND interviewer_id = interviewer2_id) THEN
    INSERT INTO feedback (application_id, interviewer_id, content)
    VALUES (app_id, interviewer2_id, 'TEST FIXTURE: Strong JavaScript fundamentals and clear communication. Recommend proceeding to the next round.');
    INSERT INTO application_events (application_id, actor_id, event_type, metadata)
    VALUES (app_id, interviewer2_id, 'FEEDBACK_SUBMITTED', jsonb_build_object('fixture', true));
  END IF;

  -- A dismissed stalled alert, and a separate still-active stalled alert.
  SELECT a.id INTO app_id FROM applications a JOIN candidates c ON c.id = a.candidate_id
  WHERE c.email = 'arjun.fixture@example.com' AND a.notes = 'TEST_FIXTURE' ORDER BY a.id LIMIT 1;
  IF NOT EXISTS (SELECT 1 FROM alert_dismissals WHERE application_id = app_id) THEN
    INSERT INTO alert_dismissals (application_id, stage_entered_at, dismissed_by)
    SELECT id, stage_changed_at, recruiter_id FROM applications WHERE id = app_id
    ON CONFLICT DO NOTHING;
  END IF;

END $$;

COMMIT;

-- Quick verification summary
SELECT 'users' AS item, COUNT(*) AS total FROM users WHERE email LIKE '%@hireflow.demo'
UNION ALL SELECT 'fixture_jobs', COUNT(*) FROM job_openings WHERE title LIKE '%Demo' OR title IN ('Frontend Developer', 'IoT Engineer')
UNION ALL SELECT 'fixture_applications', COUNT(*) FROM applications WHERE notes = 'TEST_FIXTURE'
UNION ALL SELECT 'fixture_assignments', COUNT(*) FROM application_assignments aa JOIN applications a ON a.id = aa.application_id WHERE a.notes = 'TEST_FIXTURE'
UNION ALL SELECT 'fixture_interviews', COUNT(*) FROM interviews i JOIN applications a ON a.id = i.application_id WHERE a.notes = 'TEST_FIXTURE'
UNION ALL SELECT 'fixture_feedback', COUNT(*) FROM feedback f JOIN applications a ON a.id = f.application_id WHERE a.notes = 'TEST_FIXTURE'
UNION ALL SELECT 'fixture_dismissals', COUNT(*) FROM alert_dismissals d JOIN applications a ON a.id = d.application_id WHERE a.notes = 'TEST_FIXTURE';

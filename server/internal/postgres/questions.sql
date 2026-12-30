CREATE TABLE questions (
  id text COLLATE "C" PRIMARY KEY,
  project_path text COLLATE "C" NOT NULL REFERENCES projects (path) ON DELETE CASCADE,
  ticket_id text COLLATE "C",
  ticket_number bigint,
  lane_id text COLLATE "C",
  asker text COLLATE "C" NOT NULL CHECK (asker IN ('ticket-agent', 'lane-orchestrator', 'lead')),
  session_id text COLLATE "C",
  question text COLLATE "C" NOT NULL CHECK (btrim(question, E' \t\n\r') <> ''),
  recommendation text COLLATE "C",
  outlives_lane integer NOT NULL DEFAULT 0 CHECK (outlives_lane IN (0, 1)),
  state text COLLATE "C" NOT NULL DEFAULT 'open' CHECK (state IN ('open', 'answered', 'over', 'withdrawn')),
  answer text COLLATE "C" CHECK (btrim(answer, E' \t\n\r') <> ''),
  over_reason text COLLATE "C" CHECK (over_reason IN ('moved', 'deleted')),
  asked_at text COLLATE "C" NOT NULL,
  answered_at text COLLATE "C",
  delivered_at text COLLATE "C",
  ended_at text COLLATE "C",
  CHECK ((ticket_id IS NULL) = (ticket_number IS NULL)),
  CHECK ((answer IS NOT NULL) = (state = 'answered')),
  CHECK ((answered_at IS NOT NULL) = (state = 'answered')),
  CHECK (delivered_at IS NULL OR state = 'answered'),
  CHECK ((over_reason IS NOT NULL) = (state = 'over')),
  CHECK ((ended_at IS NOT NULL) = (state IN ('over', 'withdrawn')))
);

CREATE INDEX questions_by_board ON questions (project_path, asked_at);
CREATE INDEX questions_by_ticket ON questions (ticket_id);

CREATE FUNCTION tickets_questions_over_on_move() RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  UPDATE questions SET state = 'over', over_reason = 'moved', ended_at = statement_time_text()
  WHERE ticket_id = OLD.id AND lane_id = OLD.lane_id AND state = 'open' AND outlives_lane = 0;
  RETURN NULL;
END;
$$;

CREATE TRIGGER tickets_questions_over_on_move
AFTER UPDATE OF lane_id ON tickets
FOR EACH ROW WHEN (NEW.lane_id IS DISTINCT FROM OLD.lane_id)
EXECUTE FUNCTION tickets_questions_over_on_move();

CREATE FUNCTION tickets_questions_over_on_delete() RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  UPDATE questions SET state = 'over', over_reason = 'deleted', ended_at = statement_time_text()
  WHERE ticket_id = OLD.id AND state = 'open';
  RETURN NULL;
END;
$$;

CREATE TRIGGER tickets_questions_over_on_delete
AFTER DELETE ON tickets
FOR EACH ROW
EXECUTE FUNCTION tickets_questions_over_on_delete();

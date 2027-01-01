CREATE FUNCTION unconditional_next_lane(rules_json text) RETURNS text
LANGUAGE plpgsql IMMUTABLE
AS $$
DECLARE
  rules json;
  only_rule json;
BEGIN
  rules := rules_json::json;
  only_rule := rules -> 0;
  IF json_array_length(rules) = 1 AND btrim(only_rule ->> 'rule', E' \t\n\r') = '' THEN
    RETURN nullif(only_rule ->> 'laneId', '');
  END IF;
  RETURN NULL;
EXCEPTION WHEN data_exception THEN
  RETURN NULL;
END;
$$;

CREATE FUNCTION tickets_next_lane_on_move() RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  UPDATE tickets SET move_to_lane_id = NULL
  WHERE id = NEW.id AND NEW.move_to_lane_id IS NOT DISTINCT FROM OLD.move_to_lane_id;
  UPDATE tickets SET next_lane_rules_json = NULL
  WHERE id = NEW.id AND unconditional_next_lane(NEW.next_lane_rules_json) = unconditional_next_lane(OLD.next_lane_rules_json);
  RETURN NULL;
END;
$$;

CREATE TRIGGER tickets_next_lane_on_move
AFTER UPDATE OF lane_id ON tickets
FOR EACH ROW WHEN (NEW.lane_id IS DISTINCT FROM OLD.lane_id)
EXECUTE FUNCTION tickets_next_lane_on_move();

UPDATE tickets SET move_to_lane_id = NULL
WHERE EXISTS (
  SELECT 1 FROM ticket_lane_visits
  WHERE ticket_id = tickets.id AND left_at IS NOT NULL AND lane_id = tickets.move_to_lane_id
);

UPDATE tickets SET next_lane_rules_json = NULL
WHERE EXISTS (
  SELECT 1 FROM ticket_lane_visits
  WHERE ticket_id = tickets.id AND left_at IS NOT NULL AND lane_id = unconditional_next_lane(tickets.next_lane_rules_json)
);

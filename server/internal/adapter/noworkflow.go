package adapter

import "maps"

func landsInNoWorkflow(current, changes Row) bool {
	return withColumns(current, changes)["lane_id"] == NoWorkflowLaneID
}

func clearNextStepsInNoWorkflow(current, changes Row) {
	if !landsInNoWorkflow(current, changes) {
		return
	}
	maps.Copy(changes, Row{
		"move_to_lane_id":      nil,
		"next_lane_rules_json": nil,
		"waits_for_json":       nil,
		"hold_lane_id":         nil,
		"ready_lane_id":        nil,
	})
}

func requireAllowedNextSteps(current, changes Row) error {
	if err := requireNextLaneTargets(current, changes); err != nil {
		return err
	}
	staysInNoWorkflow := current["lane_id"] == NoWorkflowLaneID && landsInNoWorkflow(current, changes)
	if !staysInNoWorkflow {
		return nil
	}
	return refuseNextSteps(current, changes)
}

func requireNextLaneTargets(current, changes Row) error {
	nextLaneID := newValue(current, changes, "move_to_lane_id")
	return refuseNoWorkflowAsNextLane(nextLaneID, newValue(current, changes, "next_lane_rules_json"))
}

func requireLaneNextLaneTargets(laneColumns Row) error {
	return refuseNoWorkflowAsNextLane(laneColumns["next_lane_id"], laneColumns["next_lane_rules_json"])
}

func refuseNoWorkflowAsNextLane(nextLaneID, storedRules any) error {
	targetLaneIDs := []string{optionalTextOf(nextLaneID)}
	rules, _, _ := nextLaneRulesFrom(readJSON(storedRules))
	for _, rule := range rules {
		targetLaneIDs = append(targetLaneIDs, rule.LaneID)
	}
	for _, laneID := range targetLaneIDs {
		if laneID == NoWorkflowLaneID {
			return Refuse(ErrInvalid, "%s can't be a Next Lane.", NoWorkflowLaneName)
		}
	}
	return nil
}

func refuseNextSteps(current, changes Row) error {
	rules, _, _ := nextLaneRulesFrom(readJSON(newValue(current, changes, "next_lane_rules_json")))
	setsNextLane := optionalTextOf(newValue(current, changes, "move_to_lane_id")) != "" || len(rules) > 0
	if setsNextLane {
		return Refuse(ErrInvalid, "Tickets in %s can't have a Next Lane.", NoWorkflowLaneName)
	}
	addedWait := Row{"waits_for_json": newValue(current, changes, "waits_for_json")}
	setsWait := len(awaitedNumbers(addedWait)) > 0 || optionalTextOf(newValue(current, changes, "hold_lane_id")) != ""
	if setsWait {
		return Refuse(ErrInvalid, "Tickets in %s can't wait for other tickets.", NoWorkflowLaneName)
	}
	return nil
}

func newValue(current, changes Row, column string) any {
	value, isSent := changes[column]
	if !isSent || value == current[column] {
		return nil
	}
	return value
}

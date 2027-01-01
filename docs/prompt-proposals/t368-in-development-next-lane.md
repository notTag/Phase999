---
ticket: 368
lane: in-development
prompt: agent
---
The prompt typed out the next lane's name, so a rename left the old one behind. Accept this only once a release with #368 is installed: before that, a used Next Lane pick could send the ticket back.

```diff
@@
-5. Upon completion of steps 1-5, move the ticket to the "Merge Request Review" swimlane (in-pr) and update it's status.
+5. Upon completion of steps 1-5, move the ticket to the "{{next_lane}}" swimlane ({{next_lane_id}}) and update it's status.
```

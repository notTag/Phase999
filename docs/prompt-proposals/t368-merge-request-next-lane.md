---
ticket: 368
lane: in-pr
prompt: agent
---
The prompt typed out the next lane's name, so a rename left the old one behind. Accept this only once a release with #368 is installed: before that, a used Next Lane pick could send the ticket back.

```diff
@@
-1. Move the ticket to "Release" (in-dev).
+1. Move the ticket to "{{next_lane}}" ({{next_lane_id}}).
```

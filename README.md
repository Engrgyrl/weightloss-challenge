# 6-Week Weightloss Challenge

Public web app for the six-week weightloss challenge. The default schedule starts on the configured challenge start date and continues in 7-day steps.

The whole site stays locked until someone enters the shared group password. After that, participants see the leaderboard and rules. Weekly winners are on the leaderboard. Those responses include names and percentages only. Participant sessions last through the end of the challenge. Ref sessions are shorter.

The ref panel uses a separate admin password. Refs see the original admin header and navigation, including Weekly Winners and Share. The Share tab can export a PNG and CSV with names and percentages only. The ref panel covers participants, fees, the weigh-in grid, drawings, settings, leaderboard CSV, and JSON backup export and import. Participants cannot open Share, Weekly Winners, or any export. Old `/share` and `/winners` links open the leaderboard for participants.

The Weigh-in refs setting defaults to Tereasa or Leslie. Challenge start date defaults to 2027-01-05, and the weigh-in cutoff defaults to 12:00 PM MT. A single week can override its date for a holiday. Rules, headers, winners, the share view, CSV headers, and on-time defaults all use those settings. Weights stay tied to week numbers.

Raw weights never appear in viewer API responses, HTML, or share exports. Challenge data is stored in the app database. Log out and the switch to participant view end that browser session on the server.

Access codes are supplied as `CHALLENGE_VIEWER_CODE` and `CHALLENGE_ADMIN_CODE`. The session signing key is created at runtime and stored in the database.

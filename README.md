# 6-Week Weightloss Challenge

Public web app for the six-week weightloss challenge. The default schedule starts on the configured challenge start date and continues in 7-day steps.

The whole site stays locked until someone enters the shared group password. After that, participants see the leaderboard, weekly winners, and rules. Those responses include names and percentages only. Participant sessions last through the end of the challenge. Ref sessions are shorter.

The ref panel uses a separate admin password. It covers participants, fees, the weigh-in grid, drawings, settings, leaderboard PNG and CSV exports, and JSON backup export and import. Participants cannot export anything. Old `/share` and `/winners` links open the leaderboard.

The Weigh-in refs setting defaults to Tereasa or Leslie. Challenge start date defaults to 2027-01-05, and the weigh-in cutoff defaults to 12:00 PM MT. A single week can override its date for a holiday. Rules, headers, winners, CSV headers, and on-time defaults all use those settings. Weights stay tied to week numbers.

Raw weights never appear in viewer API responses, HTML, or leaderboard exports. Challenge data is stored in the app database. Log out and the switch to participant view end that browser session on the server.

Access codes are supplied as `CHALLENGE_VIEWER_CODE` and `CHALLENGE_ADMIN_CODE`. The session signing key is created at runtime and stored in the database.

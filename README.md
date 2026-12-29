# 6-Week Weightloss Challenge

Public web app for the six-week weightloss challenge. The default schedule starts on the configured challenge start date and continues in 7-day steps.

The whole site stays locked until someone enters the shared group password. After that, viewers see the leaderboard, weekly winners, rules, and share view. Those responses include names and percentages only.

The ref panel uses a separate admin password. It covers participants, fees, the weigh-in grid, drawings, settings, share PNG and CSV exports, and JSON backup export and import. Group viewers can open the share view, and they cannot export anything.

The Weigh-in refs setting defaults to Tereasa or Leslie. Challenge start date defaults to 2027-01-05, and the weigh-in cutoff defaults to 12:00 PM MT. A single week can override its date for a holiday. Rules, headers, winners, the share view, CSV headers, and on-time defaults all use those settings. Weights stay tied to week numbers.

Raw weights never appear in viewer API responses, HTML, or share exports. Challenge data is stored in the app database.

Access codes are supplied as `CHALLENGE_VIEWER_CODE` and `CHALLENGE_ADMIN_CODE`. The session signing key is created at runtime and stored in the database.

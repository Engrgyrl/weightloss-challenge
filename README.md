# 6-Week Weightloss Challenge

Public web app for the Jan 5–Feb 16, 2027 challenge.

The whole site stays locked until someone enters the shared group password. After that, viewers see the leaderboard, weekly winners, rules, and share view. Those responses include names and percentages only.

The ref panel uses a separate admin password. It covers participants, fees, the weigh-in grid, drawings, settings, share PNG and CSV exports, and JSON backup export and import. Group viewers can open the share view, and they cannot export anything.

The Weigh-in refs setting defaults to Tereasa or Leslie. The rules use that setting, for example: Weigh in each Tuesday by 12:00 PM noon MT with Tereasa or Leslie.

Raw weights never appear in viewer API responses, HTML, or share exports. Challenge data is stored in the app database.

Access codes are supplied as `CHALLENGE_VIEWER_CODE` and `CHALLENGE_ADMIN_CODE`. The session signing key is created at runtime and stored in the database.

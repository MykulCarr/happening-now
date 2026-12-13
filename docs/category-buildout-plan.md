# Every category built out like Sports: the plan (not built)

Written Dec 12, 2026 for #rggqu. **Nothing here is built.** It turns the
idea ("build out every news category the way Sports would be") into one
repeatable pattern and an order, so each category is its own small round
rather than one giant build. Sports goes first (#1g2ft, its mock-up is in
`docs/sports-page-mockup/`); nothing below starts until Mike has reacted to
that mock-up, because Sports decides the shape the rest copy.

## Where the categories are today

`data/topic-sources.json` has 18 topic tabs with **4 to 10 outlets each**
(103 in all), every one national or international, none local. A reader can
now pick each tab's outlets with the same browse-and-peek picker as
National (#hgcjt, built Dec 12, 2026), so layer 3 below already has its
tools; what is missing is depth and the local layers. By contrast, News has four layers (Local, State,
National, International), a 471-feed local list and a browse-and-peek picker.

## The pattern, in four layers

Each built-out category gets the same layers the News page already has,
plus one new idea, **follows**:

1. **Local**: outlets and sections that cover the reader's city, found from
   their saved location the way `news-picker-local.js` does. Lives in
   `data/local-stations.json` as an optional `topics` field on an entry
   (e.g. a paper's sports section feed tagged `sports`), so there is still
   one local list, not one per category.
2. **State / regional**: the same, at state level (`_state` entries).
3. **National and international**: the existing `topic-sources.json` list,
   grown (the per-category picker is already built, #hgcjt).
4. **Follows**: named things a reader picks to follow (a team, a beat, a
   park, a band). Each follow is only a list of real feeds, never a keyword
   filter over someone else's headlines (filters leak, as the Reddit
   safety filter showed). A follow with no working feed is not offered.

Rules carried over unchanged: free to read, publisher-direct RSS, every
feed probed through `/v1/rss/raw` with and without `_hn`, freshness checked
by `npm run check-feeds`, peek numbers measured never typed, real data or
nothing.

## How well each category fits

Fit = how much of the four layers real, free feeds can actually fill. This
is a judgment from the feed families the project already knows; none of the
local candidates below has been probed yet, and each must be before it
counts.

| Category | Local layer | Follows | Fit |
| --- | --- | --- | --- |
| Sports | strong: most local papers and TV stations have a sports section feed | teams, leagues | **best** (first) |
| Outdoors (new tab) | good: state parks, wildlife agencies, local outdoor writers | parks, trails, seasons | good |
| Arts & entertainment | good: alt-weeklies and local arts sections list events | venues, art forms | good |
| Health | fair: KFF Health News and States Newsroom cover state health policy | conditions, beats | fair |
| Faith (new tab) | thin, and sensitive: needs a balanced list across traditions | traditions | fair, needs a careful editorial call |
| Science | thin locally (university news feeds) | fields (space, climate...) | national-first |
| Tech | almost none locally | companies, beats | national-first |
| Food, travel, books, music, gaming | thin locally | genres, outlets | national-first |

"National-first" categories get layers 3 and 4 only; that is still most of
the value (a deeper list and follows) without inventing a local layer that
would sit empty for most towns.

## Recommended order

1. **Sports** (#1g2ft, #7h9cw): sets the pattern. Scores only if a free,
   reliable, keyless source exists; headlines alone are fine otherwise.
2. **Outdoors**: new tab, strong local layer, fits the calm site.
3. **Arts & entertainment**: local events coverage is what readers can't
   get from national outlets.
4. **Health**, then the national-first ones in whatever order readers ask.
5. **Faith** only after Mike decides how to keep it balanced.

## What each round is

Same steps every time, each its own to-do:
(1) mock-up of the category's page or tab, approved; (2) catalog work:
probe and add feeds, tag local entries; (3) build on the shared pieces
Sports leaves behind (picker, follows, settings); (4) `check-feeds` and the
digest sweep pick the new feeds up automatically, so upkeep needs no new job.

The shared pieces (a per-category saved list in `cfg`, the `topics` tag on
local entries, a follow list) are the structural change; they are designed
once, with Sports, and need Mike's OK then. Later categories are data work.

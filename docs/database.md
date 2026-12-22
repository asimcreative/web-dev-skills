# Database skills for AI coding agents

MySQL and SQL design, speed and recovery. This category has 25 free, open-source agent skills. Each one is a plain `SKILL.md` file you can read before you install it.

Install one skill, for example the first in the list:

```bash
npx skills add asimcreative/web-dev-skills --skill mysql-schema-design
```

Install the whole category in Claude Code:

```text
/plugin marketplace add asimcreative/web-dev-skills
/plugin install database@web-dev-skills
```

## All 25 Database skills

| Skill | What it does |
| --- | --- |
| [mysql-schema-design](../plugins/database/skills/mysql-schema-design/SKILL.md) | Tables, keys, types and constraints from requirements |
| [mysql-index-design](../plugins/database/skills/mysql-index-design/SKILL.md) | Choose composite and covering indexes from real queries |
| [mysql-explain-reader](../plugins/database/skills/mysql-explain-reader/SKILL.md) | Read EXPLAIN and EXPLAIN ANALYZE and act on it |
| [mysql-slow-log-triage](../plugins/database/skills/mysql-slow-log-triage/SKILL.md) | Rank queries by total cost and fix the top ones |
| [mysql-online-ddl](../plugins/database/skills/mysql-online-ddl/SKILL.md) | Alter large tables without locking the site |
| [mysql-deadlock-analysis](../plugins/database/skills/mysql-deadlock-analysis/SKILL.md) | Read the deadlock report and remove the cause |
| [mysql-backup-restore](../plugins/database/skills/mysql-backup-restore/SKILL.md) | Backups that are proven by a restore drill |
| [mysql-point-in-time-recovery](../plugins/database/skills/mysql-point-in-time-recovery/SKILL.md) | Recover to just before a mistake with binary logs |
| [mysql-charset-utf8mb4](../plugins/database/skills/mysql-charset-utf8mb4/SKILL.md) | Fix mojibake and convert to utf8mb4 safely |
| [mysql-replication-basics](../plugins/database/skills/mysql-replication-basics/SKILL.md) | Replicas, lag and reading your own writes |
| [mysql-users-privileges](../plugins/database/skills/mysql-users-privileges/SKILL.md) | Least privilege accounts and safe remote access |
| [mysql-config-tuning](../plugins/database/skills/mysql-config-tuning/SKILL.md) | Size buffer pool and connections from measurements |
| [mysql-duplicate-cleanup](../plugins/database/skills/mysql-duplicate-cleanup/SKILL.md) | Find, merge and prevent duplicate rows |
| [mysql-large-delete-archive](../plugins/database/skills/mysql-large-delete-archive/SKILL.md) | Delete or archive millions of rows in batches |
| [mysql-window-functions](../plugins/database/skills/mysql-window-functions/SKILL.md) | Rankings, running totals and gaps with window functions |
| [mysql-recursive-cte](../plugins/database/skills/mysql-recursive-cte/SKILL.md) | Trees, categories and date series with recursive CTEs |
| [mysql-json-columns](../plugins/database/skills/mysql-json-columns/SKILL.md) | When JSON fits, and indexing it with generated columns |
| [mysql-fulltext-search](../plugins/database/skills/mysql-fulltext-search/SKILL.md) | Full-text indexes, modes and word length limits |
| [mysql-report-queries](../plugins/database/skills/mysql-report-queries/SKILL.md) | Correct aggregates without join fan-out |
| [mysql-pagination](../plugins/database/skills/mysql-pagination/SKILL.md) | Keyset pagination instead of deep OFFSET |
| [mysql-data-anonymize](../plugins/database/skills/mysql-data-anonymize/SKILL.md) | Make a production copy safe for development |
| [mysql-to-postgres](../plugins/database/skills/mysql-to-postgres/SKILL.md) | Plan and check a MySQL to PostgreSQL move |
| [sqlite-in-production](../plugins/database/skills/sqlite-in-production/SKILL.md) | WAL, locking, backups and when to leave SQLite |
| [redis-data-patterns](../plugins/database/skills/redis-data-patterns/SKILL.md) | Keys, expiry, locks and queues with Redis |
| [database-access-audit](../plugins/database/skills/database-access-audit/SKILL.md) | Find who and what can read sensitive tables |

[All categories](../README.md#skill-categories)

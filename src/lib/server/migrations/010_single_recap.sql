-- At most one recap: a refresh rewrites it in place. Keep the newest one with a
-- text (or the newest at all), with the first place any of them had in the
-- queue, the last scheduled slot, and a refresh in flight if there was one.
CREATE TEMP TABLE recap_kept AS SELECT
	coalesce(
		(SELECT id FROM recap WHERE text IS NOT NULL ORDER BY id DESC LIMIT 1),
		(SELECT max(id) FROM recap)
	) AS id,
	(SELECT min(queue_position) FROM recap) AS queue_position,
	(SELECT slot FROM recap WHERE slot IS NOT NULL ORDER BY id DESC LIMIT 1) AS slot,
	EXISTS (SELECT 1 FROM recap WHERE status = 'pending') AS pending;

DELETE FROM recap WHERE id IS NOT (SELECT id FROM recap_kept);

UPDATE recap SET
	queue_position = kept.queue_position,
	slot = kept.slot,
	status = CASE WHEN kept.pending THEN 'pending' ELSE recap.status END
FROM recap_kept AS kept
WHERE recap.id = kept.id;

DROP TABLE recap_kept;

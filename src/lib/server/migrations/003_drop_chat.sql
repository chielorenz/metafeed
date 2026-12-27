-- The questions on an article are gone: their messages and jobs too.
DROP TABLE IF EXISTS chat_messages;
DELETE FROM jobs WHERE type = 'chat';

-- Teams: named private group conversations (D119). The enum value is added on
-- its own because Postgres can't use a new value in the transaction that adds it.
alter type public.chat_channel_kind add value if not exists 'team';

-- Card limits must remain strictly positive even if a client bypasses domain validation.
alter table atlas_private.liability_entries
 add constraint liability_card_settings_limit_positive check (
  record->>'kind' <> 'card_settings'
  or record->>'limitCents' ~ '^[1-9][0-9]{0,10}$'
 );

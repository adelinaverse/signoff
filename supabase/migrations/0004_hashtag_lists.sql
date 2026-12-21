-- A hashtag list per client: groups of hashtags to offer first, and hashtags retired for that client.
-- Run once in the Supabase SQL editor.

create table hashtag_lists (
  workspace_id uuid primary key references workspaces (id) on delete cascade,
  -- [{ "name": "Brand", "tags": ["#OoranyaEstate"] }, ...]
  groups jsonb not null default '[]',
  retired text[] not null default '{}',
  updated_at timestamptz not null default now()
);

alter table hashtag_lists enable row level security;

create policy admins_manage_hashtag_lists on hashtag_lists
  for all using (is_agency_admin()) with check (is_agency_admin());

-- Ooranya Estate's list, December 2026
insert into hashtag_lists (workspace_id, groups, retired)
select id,
  '[
    {"name": "Brand", "tags": ["#OoranyaEstate"]},
    {"name": "Location", "tags": ["#Beveridge", "#MitchellShire", "#BeveridgeLocal", "#MelbourneNorth"]},
    {"name": "First home and finance", "tags": ["#FirstHomeBuyer", "#FirstHomeOwnerGrant"]},
    {"name": "Land and build", "tags": ["#HouseAndLandMelbourne", "#LandForSale", "#NewHomeMelbourne", "#BuildingANewHome"]}
  ]'::jsonb,
  array['#RealEstate', '#MelbourneProperty', '#BuildYourFuture', '#DreamHome', '#Reels', '#Explore', '#CountryVictoria']
from workspaces
where name ilike 'Ooranya%'
on conflict (workspace_id) do update
  set groups = excluded.groups, retired = excluded.retired, updated_at = now();

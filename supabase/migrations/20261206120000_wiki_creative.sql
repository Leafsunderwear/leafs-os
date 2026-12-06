-- LEAFS OS — Phase 3 & 4: Wiki (replaces Notion) and Creative Studio with review (replaces Creative Tracker + Frame.io).

-- ---------------------------------------------------------------------------
-- Permissions
-- ---------------------------------------------------------------------------
insert into public.permissions (key, module, description) values
  ('creative.write', 'creative', 'Create and edit creatives and briefs in scope')
on conflict (key) do nothing;

insert into public.role_permissions (role_id, permission_key)
select r.id, m.perm from public.roles r
join (values
  ('department_manager', 'creative.write'), ('employee', 'creative.write'), ('creative_strategist', 'creative.write'),
  ('creative_strategist', 'wiki.write')
) as m(role_key, perm) on m.role_key = r.key
on conflict do nothing;

-- ---------------------------------------------------------------------------
-- Wiki
-- ---------------------------------------------------------------------------
create table public.wiki_pages (
  id uuid primary key default gen_random_uuid(),
  parent_id uuid references public.wiki_pages (id) on delete cascade,
  title text not null default 'Untitled' check (length(title) between 1 and 200),
  body text not null default '' check (length(body) <= 200000),
  department_id uuid references public.departments (id) on delete set null,   -- null = whole company
  position integer not null default 0,
  created_by uuid not null default auth.uid() references public.profiles (id),
  updated_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  archived_at timestamptz,
  search tsvector generated always as (
    setweight(to_tsvector('simple', coalesce(title, '')), 'A') || setweight(to_tsvector('simple', coalesce(body, '')), 'B')
  ) stored
);
create index wiki_pages_parent on public.wiki_pages (parent_id, position);
create index wiki_pages_search on public.wiki_pages using gin (search);

create table public.wiki_page_versions (
  id uuid primary key default gen_random_uuid(),
  page_id uuid not null references public.wiki_pages (id) on delete cascade,
  title text not null,
  body text not null,
  edited_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now()
);
create index wiki_versions_page on public.wiki_page_versions (page_id, created_at desc);

create or replace function app.can_read_wiki_row(p_dept uuid, p_creator uuid)
returns boolean language sql stable security definer set search_path = ''
as $$
  select app.is_active_user() and (
    p_creator = (select auth.uid())
    or (p_dept is null and app.has_permission_anywhere('wiki.read'))
    or (p_dept is not null and (app.has_permission('wiki.read', p_dept) or (p_dept = app.my_department() and app.has_permission_anywhere('wiki.read'))))
  );
$$;

create or replace function app.can_write_wiki_row(p_dept uuid, p_creator uuid)
returns boolean language sql stable security definer set search_path = ''
as $$
  select app.is_active_user() and (
    p_creator = (select auth.uid())
    or app.has_permission('wiki.write', p_dept)
  );
$$;

create or replace function app.wiki_page_readable(p_page uuid)
returns boolean language sql stable security definer set search_path = ''
as $$ select exists (select 1 from public.wiki_pages w where w.id = p_page and app.can_read_wiki_row(w.department_id, w.created_by)); $$;

alter table public.wiki_pages enable row level security;
alter table public.wiki_page_versions enable row level security;

create policy wiki_read on public.wiki_pages for select to authenticated
  using (app.can_read_wiki_row(department_id, created_by));
-- Creating needs wiki.write in the page's scope (company-wide pages: a company-wide grant).
create policy wiki_insert on public.wiki_pages for insert to authenticated
  with check (created_by = (select auth.uid()) and app.has_permission('wiki.write', department_id));
create policy wiki_update on public.wiki_pages for update to authenticated
  using (app.can_write_wiki_row(department_id, created_by))
  with check (app.can_write_wiki_row(department_id, created_by));
create policy wiki_delete on public.wiki_pages for delete to authenticated
  using (app.is_superadmin());

create policy wiki_versions_read on public.wiki_page_versions for select to authenticated
  using (app.wiki_page_readable(page_id));

-- Every save stamps the editor; a snapshot of the previous text is kept when someone else edits,
-- or when the same person comes back after 10 minutes (so autosave does not flood the history).
create or replace function app.wiki_before_update()
returns trigger language plpgsql security definer set search_path = ''
as $$
begin
  if new.title is distinct from old.title or new.body is distinct from old.body then
    if old.updated_by is distinct from (select auth.uid()) or old.updated_at < now() - interval '10 minutes' then
      insert into public.wiki_page_versions (page_id, title, body, edited_by, created_at)
      values (old.id, old.title, old.body, coalesce(old.updated_by, old.created_by), old.updated_at);
    end if;
    new.updated_by := (select auth.uid());
    new.updated_at := now();
  end if;
  return new;
end;
$$;
create trigger wiki_pages_before_update before update on public.wiki_pages
  for each row execute function app.wiki_before_update();

create or replace function app.wiki_after_insert()
returns trigger language plpgsql security definer set search_path = ''
as $$
begin
  insert into public.activity_events (actor_id, verb, entity_type, entity_id, data)
  values (new.created_by, 'wiki.created', 'wiki', new.id, jsonb_build_object('title', new.title));
  return new;
end;
$$;
create trigger wiki_pages_after_insert after insert on public.wiki_pages
  for each row execute function app.wiki_after_insert();

-- ---------------------------------------------------------------------------
-- Creative Studio
-- ---------------------------------------------------------------------------
create sequence public.creative_number_seq;

create table public.creatives (
  id uuid primary key default gen_random_uuid(),
  number integer not null default nextval('public.creative_number_seq') unique,
  title text not null check (length(title) between 1 and 300),
  stage text not null default 'idea' check (stage in ('idea', 'brief', 'production', 'review', 'approved', 'live', 'archived')),
  format text not null default 'video' check (format in ('video', 'static', 'ugc', 'carousel', 'other')),
  channel text not null default 'meta' check (channel in ('meta', 'tiktok', 'email', 'website', 'other')),
  product text,
  angle text,
  hook text,
  brief text not null default '' check (length(brief) <= 100000),
  department_id uuid references public.departments (id) on delete set null,
  project_id uuid references public.projects (id) on delete set null,
  owner_id uuid references public.profiles (id) on delete set null,       -- strategist who owns the brief
  assignee_id uuid references public.profiles (id) on delete set null,    -- editor / designer making it
  due_date date,
  live_url text,
  created_by uuid not null default auth.uid() references public.profiles (id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
alter sequence public.creative_number_seq owned by public.creatives.number;
create index creatives_stage on public.creatives (stage, updated_at desc);
create trigger creatives_touch before update on public.creatives for each row execute function app.touch_updated_at();

create table public.creative_versions (
  id uuid primary key default gen_random_uuid(),
  creative_id uuid not null references public.creatives (id) on delete cascade,
  version integer not null,
  storage_path text,                 -- object in the private 'creatives' bucket
  external_url text,                 -- or a link (Google Drive, Dropbox) for files above the upload limit
  file_name text,
  mime_type text,
  size_bytes bigint,
  note text,
  review_status text not null default 'pending' check (review_status in ('pending', 'approved', 'changes_requested')),
  decided_by uuid references public.profiles (id) on delete set null,
  decided_at timestamptz,
  uploaded_by uuid not null default auth.uid() references public.profiles (id),
  created_at timestamptz not null default now(),
  unique (creative_id, version),
  check (storage_path is not null or external_url is not null)
);

create table public.creative_comments (
  id uuid primary key default gen_random_uuid(),
  creative_id uuid not null references public.creatives (id) on delete cascade,
  version_id uuid references public.creative_versions (id) on delete cascade,
  body text not null check (length(body) between 1 and 5000),
  timecode numeric check (timecode >= 0),                 -- seconds into a video
  pos_x numeric check (pos_x between 0 and 1),            -- pin on a still image (fraction of width)
  pos_y numeric check (pos_y between 0 and 1),
  author_id uuid not null default auth.uid() references public.profiles (id),
  resolved_at timestamptz,
  resolved_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now()
);
create index creative_comments_version on public.creative_comments (version_id, timecode);

create or replace function app.can_read_creative_row(p_dept uuid, p_owner uuid, p_assignee uuid, p_creator uuid)
returns boolean language sql stable security definer set search_path = ''
as $$
  select app.is_active_user() and (
    (select auth.uid()) in (p_owner, p_assignee, p_creator)
    or app.has_permission('creative.read', p_dept)
  );
$$;

create or replace function app.can_write_creative_row(p_dept uuid, p_owner uuid, p_assignee uuid, p_creator uuid)
returns boolean language sql stable security definer set search_path = ''
as $$
  select app.is_active_user() and (
    (select auth.uid()) in (p_owner, p_assignee, p_creator)
    or app.has_permission('creative.write', p_dept)
  );
$$;

create or replace function app.can_read_creative(p_creative uuid)
returns boolean language sql stable security definer set search_path = ''
as $$ select exists (select 1 from public.creatives c where c.id = p_creative
  and app.can_read_creative_row(c.department_id, c.owner_id, c.assignee_id, c.created_by)); $$;

create or replace function app.can_write_creative(p_creative uuid)
returns boolean language sql stable security definer set search_path = ''
as $$ select exists (select 1 from public.creatives c where c.id = p_creative
  and app.can_write_creative_row(c.department_id, c.owner_id, c.assignee_id, c.created_by)); $$;

create or replace function app.can_approve_creative(p_creative uuid)
returns boolean language sql stable security definer set search_path = ''
as $$ select exists (select 1 from public.creatives c where c.id = p_creative
  and app.has_permission('creative.approve', c.department_id)); $$;

alter table public.creatives enable row level security;
alter table public.creative_versions enable row level security;
alter table public.creative_comments enable row level security;

create policy creatives_read on public.creatives for select to authenticated
  using (app.can_read_creative_row(department_id, owner_id, assignee_id, created_by));
create policy creatives_insert on public.creatives for insert to authenticated
  with check (created_by = (select auth.uid()) and app.has_permission('creative.write', department_id));
create policy creatives_update on public.creatives for update to authenticated
  using (app.can_write_creative_row(department_id, owner_id, assignee_id, created_by))
  with check (app.can_write_creative_row(department_id, owner_id, assignee_id, created_by));
create policy creatives_delete on public.creatives for delete to authenticated using (app.is_superadmin());

create policy versions_read on public.creative_versions for select to authenticated using (app.can_read_creative(creative_id));
create policy versions_insert on public.creative_versions for insert to authenticated
  with check (uploaded_by = (select auth.uid()) and app.can_write_creative(creative_id) and review_status = 'pending');
-- Review decisions only by people who may approve; enforced again in the trigger below.
create policy versions_review on public.creative_versions for update to authenticated
  using (app.can_approve_creative(creative_id)) with check (app.can_approve_creative(creative_id));

create policy ccomments_read on public.creative_comments for select to authenticated using (app.can_read_creative(creative_id));
create policy ccomments_insert on public.creative_comments for insert to authenticated
  with check (author_id = (select auth.uid()) and app.can_read_creative(creative_id));
create policy ccomments_update on public.creative_comments for update to authenticated
  using (app.can_write_creative(creative_id) or author_id = (select auth.uid()) or app.can_approve_creative(creative_id))
  with check (app.can_write_creative(creative_id) or author_id = (select auth.uid()) or app.can_approve_creative(creative_id));
create policy ccomments_delete on public.creative_comments for delete to authenticated
  using (author_id = (select auth.uid()));

-- Versions are numbered per creative; uploading moves the creative into review.
create or replace function app.creative_version_before_insert()
returns trigger language plpgsql security definer set search_path = ''
as $$
begin
  select coalesce(max(version), 0) + 1 into new.version from public.creative_versions where creative_id = new.creative_id;
  return new;
end;
$$;
create trigger creative_versions_number before insert on public.creative_versions
  for each row execute function app.creative_version_before_insert();

create or replace function app.creative_version_after_insert()
returns trigger language plpgsql security definer set search_path = ''
as $$
declare c public.creatives%rowtype;
begin
  update public.creatives set stage = 'review' where id = new.creative_id and stage in ('idea', 'brief', 'production', 'review')
    returning * into c;
  if c.id is null then select * into c from public.creatives where id = new.creative_id; end if;
  insert into public.activity_events (actor_id, verb, entity_type, entity_id, data)
  values (new.uploaded_by, 'creative.version_added', 'creative', c.id,
          jsonb_build_object('identifier', 'CR-' || c.number, 'title', c.title, 'version', new.version));
  insert into public.notifications (user_id, type, title, body, entity_type, entity_id, actor_id)
  select distinct u, 'creative.review_requested', 'CR-' || c.number || ' · v' || new.version || ' ready for review', c.title,
         'creative', c.id, new.uploaded_by
  from unnest(array[c.owner_id, c.created_by]) as u
  where u is not null and u <> new.uploaded_by;
  return new;
end;
$$;
create trigger creative_versions_after_insert after insert on public.creative_versions
  for each row execute function app.creative_version_after_insert();

-- A review decision: stamp who decided, move the creative, notify the maker.
create or replace function app.creative_version_review()
returns trigger language plpgsql security definer set search_path = ''
as $$
declare c public.creatives%rowtype;
begin
  -- Only the review fields may change after upload.
  if new.creative_id <> old.creative_id or new.version <> old.version or new.storage_path is distinct from old.storage_path
     or new.external_url is distinct from old.external_url or new.uploaded_by <> old.uploaded_by then
    raise exception 'Only the review decision of a version can change';
  end if;
  if new.review_status is distinct from old.review_status then
    new.decided_by := (select auth.uid());
    new.decided_at := now();
    select * into c from public.creatives where id = new.creative_id;
    if new.review_status = 'approved' then
      update public.creatives set stage = 'approved' where id = c.id and stage in ('review', 'production', 'brief', 'idea');
    elsif new.review_status = 'changes_requested' then
      update public.creatives set stage = 'production' where id = c.id and stage in ('review', 'approved');
    end if;
    insert into public.activity_events (actor_id, verb, entity_type, entity_id, data)
    values ((select auth.uid()), 'creative.' || new.review_status, 'creative', c.id,
            jsonb_build_object('identifier', 'CR-' || c.number, 'title', c.title, 'version', new.version));
    insert into public.notifications (user_id, type, title, body, entity_type, entity_id, actor_id)
    select distinct u, 'creative.' || new.review_status,
           'CR-' || c.number || ' · v' || new.version || case new.review_status when 'approved' then ' approved' when 'changes_requested' then ': changes requested' else ' back to pending' end,
           c.title, 'creative', c.id, (select auth.uid())
    from unnest(array[new.uploaded_by, c.assignee_id]) as u
    where u is not null and u <> (select auth.uid());
  end if;
  return new;
end;
$$;
create trigger creative_versions_review before update on public.creative_versions
  for each row execute function app.creative_version_review();

create or replace function app.creative_comment_notify()
returns trigger language plpgsql security definer set search_path = ''
as $$
declare c public.creatives%rowtype; v integer;
begin
  select * into c from public.creatives where id = new.creative_id;
  select version into v from public.creative_versions where id = new.version_id;
  insert into public.notifications (user_id, type, title, body, entity_type, entity_id, actor_id)
  select distinct u, 'creative.commented',
         'CR-' || c.number || coalesce(' · v' || v, '') || coalesce(' @ ' || to_char(make_interval(secs => floor(new.timecode)), 'MI:SS'), ''),
         left(new.body, 240), 'creative', c.id, new.author_id
  from unnest(array[c.owner_id, c.assignee_id, c.created_by]) as u
  where u is not null and u <> new.author_id;
  return new;
end;
$$;
create trigger creative_comments_notify after insert on public.creative_comments
  for each row execute function app.creative_comment_notify();

-- Assigning someone notifies them.
create or replace function app.creative_assign_notify()
returns trigger language plpgsql security definer set search_path = ''
as $$
begin
  if new.assignee_id is not null and new.assignee_id is distinct from old.assignee_id and new.assignee_id <> (select auth.uid()) then
    insert into public.notifications (user_id, type, title, body, entity_type, entity_id, actor_id)
    values (new.assignee_id, 'creative.assigned', 'CR-' || new.number || ' assigned to you', new.title, 'creative', new.id, (select auth.uid()));
  end if;
  if new.stage is distinct from old.stage then
    insert into public.activity_events (actor_id, verb, entity_type, entity_id, data)
    values ((select auth.uid()), 'creative.stage_changed', 'creative', new.id,
            jsonb_build_object('identifier', 'CR-' || new.number, 'title', new.title, 'from', old.stage, 'to', new.stage));
  end if;
  return new;
end;
$$;
create trigger creatives_after_update after update on public.creatives
  for each row execute function app.creative_assign_notify();

create or replace function app.creative_after_insert()
returns trigger language plpgsql security definer set search_path = ''
as $$
begin
  insert into public.activity_events (actor_id, verb, entity_type, entity_id, data)
  values (new.created_by, 'creative.created', 'creative', new.id, jsonb_build_object('identifier', 'CR-' || new.number, 'title', new.title));
  if new.assignee_id is not null and new.assignee_id <> new.created_by then
    insert into public.notifications (user_id, type, title, body, entity_type, entity_id, actor_id)
    values (new.assignee_id, 'creative.assigned', 'CR-' || new.number || ' assigned to you', new.title, 'creative', new.id, new.created_by);
  end if;
  return new;
end;
$$;
create trigger creatives_after_insert after insert on public.creatives
  for each row execute function app.creative_after_insert();

-- Activity is readable where its record is.
drop policy activity_read on public.activity_events;
create policy activity_read on public.activity_events for select to authenticated using (
  actor_id = (select auth.uid())
  or (entity_type = 'task' and app.can_read_task(entity_id))
  or (entity_type = 'project' and app.can_read_project(entity_id))
  or (entity_type = 'goal' and app.goal_readable(entity_id))
  or (entity_type = 'wiki' and app.wiki_page_readable(entity_id))
  or (entity_type = 'creative' and app.can_read_creative(entity_id))
);

-- ---------------------------------------------------------------------------
-- File storage: private bucket, objects stored under '<creative id>/<file>'
-- ---------------------------------------------------------------------------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('creatives', 'creatives', false, 52428800,
        array['video/mp4', 'video/quicktime', 'video/webm', 'image/jpeg', 'image/png', 'image/webp', 'image/gif', 'application/pdf'])
on conflict (id) do nothing;

create or replace function app.creative_from_path(p_name text)
returns uuid language plpgsql immutable set search_path = ''
as $$
begin
  return split_part(p_name, '/', 1)::uuid;
exception when others then
  return null;
end;
$$;

create policy creatives_files_read on storage.objects for select to authenticated
  using (bucket_id = 'creatives' and app.can_read_creative(app.creative_from_path(name)));
create policy creatives_files_insert on storage.objects for insert to authenticated
  with check (bucket_id = 'creatives' and app.can_write_creative(app.creative_from_path(name)));

-- ---------------------------------------------------------------------------
-- Grants
-- ---------------------------------------------------------------------------
revoke all on public.wiki_pages, public.wiki_page_versions, public.creatives, public.creative_versions,
  public.creative_comments from anon;
grant execute on all functions in schema app to authenticated;
revoke execute on function app.wiki_before_update(), app.wiki_after_insert(), app.creative_version_before_insert(),
  app.creative_version_after_insert(), app.creative_version_review(), app.creative_comment_notify(),
  app.creative_assign_notify(), app.creative_after_insert() from authenticated, public;
-- The blanket grant above would re-open helpers that judge access for someone else: close them again.
revoke execute on function app.has_permission_for(uuid, text, uuid), app.can_read_task_for(uuid, uuid) from authenticated, public;
revoke execute on function app.attendee_notify(), app.apply_goal_update(), app.mention_notify() from authenticated, public;

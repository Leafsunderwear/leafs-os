/**
 * Row Level Security tests per role.
 * Builds a fresh database from the real migrations, then checks what each role can and cannot do.
 * Needs a Postgres superuser connection in TEST_DATABASE_ADMIN_URL (CI and local); skipped otherwise.
 */
import { readFileSync, readdirSync } from "node:fs";
import path from "node:path";
import { Client } from "pg";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

const ADMIN_URL = process.env.TEST_DATABASE_ADMIN_URL;
const DB = "leafs_os_rls_test";
const root = path.resolve(__dirname, "../..");

let db: Client;
const ids: Record<string, string> = {};

async function sql<T = Record<string, unknown>>(text: string, params: unknown[] = []) {
  return (await db.query(text, params)).rows as T[];
}

/** Runs `fn` as an authenticated user (or anon) inside a transaction that is always rolled back. */
async function as<T>(user: string | null, fn: () => Promise<T>, aal: "aal1" | "aal2" = "aal2"): Promise<T> {
  await db.query("begin");
  try {
    if (user === null) {
      await db.query("set local role anon");
    } else {
      await db.query("set local role authenticated");
      await db.query("select set_config('request.jwt.claim.sub', $1, true)", [ids[user]]);
      await db.query("select set_config('request.jwt.claim.aal', $1, true)", [aal]);
    }
    return await fn();
  } finally {
    await db.query("rollback");
  }
}

async function expectDenied(p: Promise<unknown>) {
  await expect(p).rejects.toThrow(/row-level security|permission denied|Only an admin|Super Admin/);
}

const taskIds = async () => (await sql<{ identifier: string }>("select identifier from tasks order by identifier")).map((r) => r.identifier);

describe.skipIf(!ADMIN_URL)("RLS per role", () => {
  beforeAll(async () => {
    const admin = new Client({ connectionString: ADMIN_URL });
    await admin.connect();
    await admin.query(`drop database if exists ${DB} with (force)`);
    await admin.query(`create database ${DB}`);
    await admin.end();

    const url = new URL(ADMIN_URL!);
    url.pathname = `/${DB}`;
    db = new Client({ connectionString: url.toString() });
    await db.connect();

    await db.query(readFileSync(path.join(root, "tests/db/supabase-stub.sql"), "utf8"));
    const migDir = path.join(root, "supabase/migrations");
    for (const f of readdirSync(migDir).filter((f) => f.endsWith(".sql")).sort()) {
      await db.query(readFileSync(path.join(migDir, f), "utf8"));
    }

    const dept = async (slug: string) => (await sql<{ id: string }>("select id from departments where slug=$1", [slug]))[0].id;
    const role = async (key: string) => (await sql<{ id: string }>("select id from roles where key=$1", [key]))[0].id;
    ids.creative = await dept("creative");
    ids.marketing = await dept("marketing");
    ids.cs = await dept("customer-success");
    ids.leadership = await dept("leadership");

    // Invitations first (as the system), then the auth users that accept them.
    const invite = async (email: string, roleKey: string, deptId: string | null) =>
      sql("insert into invitations (email, role_id, department_id) values ($1,$2,$3)", [email, await role(roleKey), deptId]);
    await invite("mitch@leafs-underwear.com", "founder", null);
    await invite("nick@leafs-underwear.com", "founder", null);
    await invite("jordy@gmail.com", "freelancer", null);
    await invite("sanne@leafs-underwear.com", "cs_agent", ids.cs);
    await invite("eva@leafs-underwear.com", "employee", ids.creative);

    const user = async (key: string, email: string) =>
      (ids[key] = (await sql<{ id: string }>("insert into auth.users (email) values ($1) returning id", [email]))[0].id);
    await user("mitch", "mitch@leafs-underwear.com");
    await user("nick", "nick@leafs-underwear.com");
    await user("jordy", "jordy@gmail.com");
    await user("sanne", "sanne@leafs-underwear.com");
    await user("eva", "eva@leafs-underwear.com");
    await user("stranger", "stranger@gmail.com");
    await user("newcomer", "newcomer@leafs-underwear.com");

    // Work data, created by Mitch through RLS like the app would.
    await db.query("begin");
    await db.query("set local role authenticated");
    await db.query("select set_config('request.jwt.claim.sub', $1, true)", [ids.mitch]);
    const todo = (await sql<{ id: string }>("select id from statuses where project_id is null and name='To do'"))[0].id;
    ids.todo = todo;
    ids.done = (await sql<{ id: string }>("select id from statuses where project_id is null and name='Done'"))[0].id;
    const project = async (key: string, deptId: string, visibility: string) =>
      (await sql<{ id: string }>(
        "insert into projects (key,name,department_id,visibility,created_by) values ($1,$1,$2,$3,$4) returning id",
        [key, deptId, visibility, ids.mitch],
      ))[0].id;
    ids.CRE = await project("CRE", ids.creative, "department");
    ids.MKT = await project("MKT", ids.marketing, "department");
    ids.LEAD = await project("LEAD", ids.leadership, "members");
    ids.ALL = await project("ALL", ids.leadership, "company");
    await sql("insert into project_members (project_id,user_id,member_role) values ($1,$2,'owner'),($1,$3,'owner') on conflict do nothing", [ids.LEAD, ids.mitch, ids.nick]);
    const task = async (projectId: string | null, title: string) =>
      (await sql<{ id: string }>("insert into tasks (project_id,title,status_id) values ($1,$2,$3) returning id", [projectId, title, todo]))[0].id;
    ids.cre1 = await task(ids.CRE, "Edit v2 — 50 washes");
    ids.cre2 = await task(ids.CRE, "Brief anti-chafe static");
    ids.mkt1 = await task(ids.MKT, "Launch statics");
    ids.lead1 = await task(ids.LEAD, "Q1 budget");
    ids.all1 = await task(ids.ALL, "Company offsite");
    await sql("insert into task_assignees (task_id,user_id) values ($1,$2)", [ids.cre1, ids.jordy]);
    await db.query("commit");

    await db.query("begin");
    await db.query("set local role authenticated");
    await db.query("select set_config('request.jwt.claim.sub', $1, true)", [ids.sanne]);
    ids.personal = (await sql<{ id: string }>("insert into tasks (title,status_id) values ('Call DayOne',$1) returning id", [todo]))[0].id;
    await db.query("commit");
  });

  afterAll(async () => {
    await db?.end();
  });

  it("gives tasks readable identifiers per project", async () => {
    expect(await taskIds()).toEqual(["ALL-1", "CRE-1", "CRE-2", "LEAD-1", "MKT-1", "T-1"]);
  });

  it("creates profiles: invited and company-domain users active, strangers deactivated", async () => {
    const rows = await sql<{ email: string; status: string }>("select email,status from profiles order by email");
    const status = Object.fromEntries(rows.map((r) => [r.email, r.status]));
    expect(status["jordy@gmail.com"]).toBe("active");
    expect(status["newcomer@leafs-underwear.com"]).toBe("active");
    expect(status["stranger@gmail.com"]).toBe("deactivated");
  });

  it("founder sees every task", async () => {
    expect(await as("mitch", taskIds)).toEqual(["ALL-1", "CRE-1", "CRE-2", "LEAD-1", "MKT-1", "T-1"]);
  });

  it("freelancer sees only the task assigned to him", async () => {
    expect(await as("jordy", taskIds)).toEqual(["CRE-1"]);
  });

  it("freelancer cannot add tasks to a project he is not a member of", async () => {
    await as("jordy", () =>
      expectDenied(sql("insert into tasks (project_id,title,status_id) values ($1,'x',$2)", [ids.CRE, ids.todo])),
    );
  });

  it("freelancer can move his own task to Done, which sets completed_at", async () => {
    await as("jordy", async () => {
      const rows = await sql<{ completed_at: Date | null }>(
        "update tasks set status_id=$1 where id=$2 returning completed_at", [ids.done, ids.cre1]);
      expect(rows).toHaveLength(1);
      expect(rows[0].completed_at).not.toBeNull();
    });
  });

  it("freelancer only sees people he works with, not the directory", async () => {
    const emails = await as("jordy", async () =>
      (await sql<{ email: string }>("select email from profiles order by email")).map((r) => r.email));
    expect(emails).toEqual(["jordy@gmail.com", "mitch@leafs-underwear.com"]);
  });

  it("freelancer cannot read the audit log or other people's roles", async () => {
    await as("jordy", async () => {
      expect(await sql("select * from audit_log")).toHaveLength(0);
      const roles = await sql<{ user_id: string }>("select user_id from user_roles");
      expect(roles.every((r) => r.user_id === ids.jordy)).toBe(true);
    });
  });

  it("department employee sees own department and company projects only", async () => {
    expect(await as("eva", taskIds)).toEqual(["ALL-1", "CRE-1", "CRE-2"]);
  });

  it("members-only project stays hidden from non-members", async () => {
    // Since 18 Dec CS agents have no Projects: only the task assigned to them.
    expect(await as("sanne", taskIds)).toEqual(["T-1"]);
  });

  it("personal tasks stay private to their creator", async () => {
    expect(await as("eva", taskIds)).not.toContain("T-1");
  });

  it("deactivated users see no work at all", async () => {
    expect(await as("stranger", taskIds)).toEqual([]);
  });

  it("company-domain user without a role sees no department work", async () => {
    expect(await as("newcomer", taskIds)).toEqual([]);
  });

  it("anonymous visitors cannot read anything", async () => {
    await as(null, () => expectDenied(sql("select * from profiles")));
  });

  it("non-admin cannot change own status or department", async () => {
    await as("eva", () =>
      expectDenied(sql("update profiles set department_id=$1 where id=$2", [ids.marketing, ids.eva])),
    );
  });

  it("non-admin can change own name", async () => {
    await as("eva", async () => {
      const rows = await sql("update profiles set full_name='Eva' where id=$1 returning id", [ids.eva]);
      expect(rows).toHaveLength(1);
    });
  });

  it("non-admin cannot grant themselves a role", async () => {
    await as("eva", async () => {
      const founder = (await sql<{ id: string }>("select id from roles where key='founder'"))[0].id;
      await expectDenied(sql("insert into user_roles (user_id,role_id) values ($1,$2)", [ids.eva, founder]));
    });
  });

  it("role changes land in the audit log with the actor", async () => {
    await as("mitch", async () => {
      const mb = (await sql<{ id: string }>("select id from roles where key='media_buyer'"))[0].id;
      await sql("insert into user_roles (user_id,role_id,granted_by) values ($1,$2,$3)", [ids.eva, mb, ids.mitch]);
      const log = await sql<{ actor_id: string; action: string }>(
        "select actor_id, action from audit_log where entity_type='user_roles' order by id desc limit 1");
      expect(log[0]).toEqual({ actor_id: ids.mitch, action: "insert" });
    });
  });

  it("the last active Super Admin cannot be removed or deactivated", async () => {
    const founderRow = async (user: string) =>
      (await sql<{ id: string }>(
        "select ur.id from user_roles ur join roles r on r.id=ur.role_id where r.key='founder' and ur.user_id=$1",
        [ids[user]],
      ))[0].id;
    await as("mitch", async () => {
      await sql("delete from user_roles where id=$1", [await founderRow("nick")]);
      await expect(sql("delete from user_roles where id=$1", [await founderRow("mitch")])).rejects.toThrow(/last active Super Admin/);
    });
    await as("mitch", async () => {
      await sql("delete from user_roles where id=$1", [await founderRow("nick")]);
      await expect(sql("update profiles set status='deactivated' where id=$1", [ids.mitch])).rejects.toThrow(/last active Super Admin/);
    });
  });

  it("deactivating a user removes their access immediately", async () => {
    await sql("update profiles set status='deactivated' where id=$1", [ids.eva]);
    expect(await as("eva", taskIds)).toEqual([]);
    await sql("update profiles set status='active' where id=$1", [ids.eva]);
  });

  it("assigning a task notifies the assignee, and only them", async () => {
    expect(await as("jordy", () => sql("select type from notifications"))).toEqual([{ type: "task.assigned" }]);
    expect(await as("eva", () => sql("select * from notifications"))).toHaveLength(0);
  });

  it("users cannot write to the activity stream or audit log directly", async () => {
    await as("mitch", () =>
      expectDenied(sql("insert into audit_log (action, entity_type) values ('x','y')")),
    );
  });

  it("the creator of a project becomes its owner", async () => {
    const rows = await sql<{ member_role: string }>(
      "select member_role from project_members where project_id=$1 and user_id=$2", [ids.CRE, ids.mitch]);
    expect(rows).toEqual([{ member_role: "owner" }]);
  });

  it("an employee can create projects in their own department only", async () => {
    await as("eva", async () => {
      const rows = await sql("insert into projects (key,name,department_id,created_by) values ('EVA','Eva',$1,$2) returning id", [ids.creative, ids.eva]);
      expect(rows).toHaveLength(1);
    });
    await as("eva", () =>
      expectDenied(sql("insert into projects (key,name,department_id,created_by) values ('EVM','Eva',$1,$2)", [ids.marketing, ids.eva])),
    );
  });

  it("a comment notifies the assignee and creator, never the author", async () => {
    await db.query("begin");
    await db.query("set local role authenticated");
    await db.query("select set_config('request.jwt.claim.sub', $1, true)", [ids.jordy]);
    await sql("insert into comments (entity_type, entity_id, body) values ('task',$1,'v2 is up')", [ids.cre1]);
    await db.query("commit");
    const notified = (await sql<{ user_id: string }>(
      "select user_id from notifications where type='task.commented' and entity_id=$1", [ids.cre1])).map((r) => r.user_id);
    expect(notified).toEqual([ids.mitch]);
  });

  it("people cannot comment on tasks they cannot see", async () => {
    await as("jordy", () =>
      expectDenied(sql("insert into comments (entity_type, entity_id, body) values ('task',$1,'hi')", [ids.mkt1])),
    );
  });

  /* ---------- Calendar, announcements, goals, mentions ---------- */

  async function asCommit<T>(user: string, fn: () => Promise<T>): Promise<T> {
    await db.query("begin");
    await db.query("set local role authenticated");
    await db.query("select set_config('request.jwt.claim.sub', $1, true)", [ids[user]]);
    try { const r = await fn(); await db.query("commit"); return r; } catch (e) { await db.query("rollback"); throw e; }
  }
  const titles = async (table: string) => (await sql<{ title: string }>(`select title from ${table} order by title`)).map((r) => r.title);

  it("company events are visible to staff but not to freelancers; invitees see theirs", async () => {
    await asCommit("mitch", async () => {
      await sql("insert into calendar_events (title, calendar, starts_at, ends_at) values ('Company kickoff','company', now(), now() + interval '1 hour')");
      const ev = await sql<{ id: string }>("insert into calendar_events (title, calendar, department_id, starts_at, ends_at) values ('Creative review','department',$1, now(), now() + interval '1 hour') returning id", [ids.creative]);
      ids.creativeReview = ev[0].id;
      await sql("insert into event_attendees (event_id, user_id) values ($1,$2)", [ids.creativeReview, ids.jordy]);
    });
    expect(await as("eva", () => titles("calendar_events"))).toEqual(["Company kickoff", "Creative review"]);
    expect(await as("sanne", () => titles("calendar_events"))).toEqual(["Company kickoff"]);
    expect(await as("jordy", () => titles("calendar_events"))).toEqual(["Creative review"]);
    const n = await as("jordy", () => sql<{ type: string }>("select type from notifications where type='event.invited'"));
    expect(n).toHaveLength(1);
  });

  it("only permitted roles write to the company calendar", async () => {
    await as("eva", () => expectDenied(sql("insert into calendar_events (title, calendar, starts_at, ends_at) values ('x','company', now(), now())")));
    await as("jordy", () => expectDenied(sql("insert into calendar_events (title, calendar, department_id, starts_at, ends_at) values ('x','department',$1, now(), now())", [ids.creative])));
    await as("eva", async () => {
      expect(await sql("insert into calendar_events (title, starts_at, ends_at) values ('Focus time', now(), now()) returning id")).toHaveLength(1);
    });
  });

  it("attendees can add meeting notes and action items; others cannot", async () => {
    await as("jordy", async () => {
      expect(await sql("insert into action_items (event_id, title) values ($1,'Export v3') returning id", [ids.creativeReview])).toHaveLength(1);
    });
    await as("eva", () => expectDenied(sql("insert into action_items (event_id, title) values ($1,'x')", [ids.creativeReview])));
  });

  it("company announcements reach staff, not freelancers; only permitted roles publish", async () => {
    await asCommit("mitch", () => sql("insert into announcements (title, body) values ('Welcome','Hello team')"));
    expect(await as("eva", () => titles("announcements"))).toEqual(["Welcome"]);
    expect(await as("jordy", () => titles("announcements"))).toEqual([]);
    await as("eva", () => expectDenied(sql("insert into announcements (title, body) values ('x','y')")));
  });

  it("goals: company goals readable by staff, editable by goal writers; updates move progress", async () => {
    const goal = await asCommit("mitch", () =>
      sql<{ id: string }>("insert into goals (title, level, owner_id, target_value, unit) values ('Q1 revenue','company',$1,100000,'€') returning id", [ids.mitch]));
    ids.goal = goal[0].id;
    expect(await as("eva", () => titles("goals"))).toEqual(["Q1 revenue"]);
    expect(await as("jordy", () => titles("goals"))).toEqual([]);
    await as("eva", async () => {
      const r = await sql("update goals set target_value = 1 where id=$1 returning id", [ids.goal]);
      expect(r).toHaveLength(0);
    });
    await as("eva", () => expectDenied(sql("insert into goal_updates (goal_id, value, status) values ($1, 5, 'on_track')", [ids.goal])));
    await asCommit("mitch", () => sql("insert into goal_updates (goal_id, value, status) values ($1, 42000, 'at_risk')", [ids.goal]));
    const g = await sql<{ current_value: string; status: string }>("select current_value, status from goals where id=$1", [ids.goal]);
    expect(g[0]).toEqual({ current_value: "42000", status: "at_risk" });
    await as("eva", async () => {
      expect(await sql("insert into goals (title, level, owner_id, target_value) values ('Learn Figma','personal',$1,100) returning id", [ids.eva])).toHaveLength(1);
    });
  });

  it("a mention notifies only people who can read the task", async () => {
    await asCommit("mitch", async () => {
      const c = await sql<{ id: string }>("insert into comments (entity_type, entity_id, body) values ('task',$1,'@Eva @Sanne check this') returning id", [ids.cre2]);
      await sql("insert into comment_mentions (comment_id, user_id) values ($1,$2),($1,$3)", [c[0].id, ids.eva, ids.sanne]);
    });
    expect(await as("eva", () => sql("select * from notifications where type='mention'"))).toHaveLength(1);
    expect(await as("sanne", () => sql("select * from notifications where type='mention'"))).toHaveLength(0);
  });

  it("access-for-others helpers are not callable by users", async () => {
    await as("eva", () => expectDenied(sql("select app.can_read_task_for($1,$2)", [ids.sanne, ids.cre1])));
  });
  it("wiki: company pages for staff, department pages for that department, history on edits", async () => {
    await asCommit("mitch", async () => {
      ids.wikiHandbook = (await sql<{ id: string }>("insert into wiki_pages (title, body) values ('Handbook','v1') returning id"))[0].id;
      await sql("insert into wiki_pages (title, department_id) values ('Creative SOP',$1)", [ids.creative]);
      await sql("insert into wiki_pages (title, department_id) values ('CS macros',$1)", [ids.cs]);
    });
    expect(await as("eva", () => titles("wiki_pages"))).toEqual(["Creative SOP", "Handbook"]);
    expect(await as("sanne", () => titles("wiki_pages"))).toEqual(["CS macros", "Handbook"]);
    expect(await as("jordy", () => titles("wiki_pages"))).toEqual([]);
    // Eva may read but not write company pages.
    await as("eva", async () => {
      expect(await sql("update wiki_pages set body='hacked' where id=$1 returning id", [ids.wikiHandbook])).toHaveLength(0);
    });
    await as("eva", () => expectDenied(sql("insert into wiki_pages (title) values ('x')")));
    await asCommit("nick", () => sql("update wiki_pages set body='v2' where id=$1", [ids.wikiHandbook]));
    const versions = await as("eva", () => sql<{ body: string }>("select body from wiki_page_versions where page_id=$1", [ids.wikiHandbook]));
    expect(versions.map((v) => v.body)).toEqual(["v1"]);
  });

  it("creatives: department sees the pipeline, an assigned freelancer sees only his creative", async () => {
    await asCommit("mitch", async () => {
      ids.cr1 = (await sql<{ id: string }>("insert into creatives (title, department_id, assignee_id, owner_id) values ('50 washes edit',$1,$2,$3) returning id", [ids.creative, ids.jordy, ids.mitch]))[0].id;
      await sql("insert into creatives (title, department_id) values ('Anti-chafe static',$1)", [ids.creative]);
    });
    expect(await as("eva", () => titles("creatives"))).toEqual(["50 washes edit", "Anti-chafe static"]);
    expect(await as("jordy", () => titles("creatives"))).toEqual(["50 washes edit"]);
    expect(await as("sanne", () => titles("creatives"))).toEqual([]);
    expect(await as("jordy", () => sql("select * from notifications where type='creative.assigned'"))).toHaveLength(1);
  });

  it("review: maker uploads a version, only approvers decide, decisions notify the maker", async () => {
    await asCommit("jordy", () => sql("insert into creative_versions (creative_id, storage_path) values ($1, $2)", [ids.cr1, ids.cr1 + "/v1.mp4"]));
    const v = await sql<{ id: string; version: number }>("select id, version from creative_versions where creative_id=$1", [ids.cr1]);
    expect(v[0].version).toBe(1);
    expect((await sql<{ stage: string }>("select stage from creatives where id=$1", [ids.cr1]))[0].stage).toBe("review");
    expect(await as("mitch", () => sql("select * from notifications where type='creative.review_requested'"))).toHaveLength(1);
    // The freelancer cannot approve his own work.
    await as("jordy", async () => {
      expect(await sql("update creative_versions set review_status='approved' where id=$1 returning id", [v[0].id])).toHaveLength(0);
    });
    await asCommit("jordy", () => sql("insert into creative_comments (creative_id, version_id, body, timecode) values ($1,$2,'Logo too late?', 3.5)", [ids.cr1, v[0].id]));
    await asCommit("mitch", () => sql("update creative_versions set review_status='changes_requested' where id=$1", [v[0].id]));
    expect((await sql<{ stage: string }>("select stage from creatives where id=$1", [ids.cr1]))[0].stage).toBe("production");
    expect(await as("jordy", () => sql("select * from notifications where type='creative.changes_requested'"))).toHaveLength(1);
    await as("sanne", () => expectDenied(sql("insert into creative_comments (creative_id, body) values ($1,'x')", [ids.cr1])));
  });

  it("creative files: only people who can see the creative read or upload its files", async () => {
    await asCommit("jordy", () => sql("insert into storage.objects (bucket_id, name) values ('creatives', $1 || '/cut.mp4')", [ids.cr1]));
    expect(await as("eva", () => sql("select name from storage.objects"))).toHaveLength(1);
    expect(await as("sanne", () => sql("select name from storage.objects"))).toHaveLength(0);
    await as("sanne", () => expectDenied(sql("insert into storage.objects (bucket_id, name) values ('creatives', $1 || '/x.mp4')", [ids.cr1])));
  });
  it("AI studio: only roles with studio.use see or write studio records and files", async () => {
    await asCommit("mitch", async () => {
      await sql("insert into studio_projects (id, doc) values ('abcdefgh1234', '{}'::jsonb)");
      await sql("insert into storage.objects (bucket_id, name) values ('studio', 'abcdefgh1234.png')");
    });
    expect(await as("nick", () => sql("select id from studio_projects"))).toHaveLength(1);
    expect(await as("eva", () => sql("select id from studio_projects"))).toHaveLength(0);
    expect(await as("jordy", () => sql("select name from storage.objects where bucket_id='studio'"))).toHaveLength(0);
    await as("eva", () => expectDenied(sql("insert into studio_projects (id, doc) values ('zzzzzzzz9999', '{}'::jsonb)")));
    await as("eva", () => expectDenied(sql("insert into storage.objects (bucket_id, name) values ('studio', 'x.png')")));
  });
  it("command center: figures per source only for the people allowed to see them", async () => {
    await db.query("insert into metrics_daily (source, metric, date, value) values ('shopify','total_sales','2026-12-01',100),('commslayer','conversations','2026-12-01',5)");
    await db.query("insert into inventory_levels (variant_id, product_title, available) values ('v1','Boxer',12)");
    const sources = async (u: string) => (await as(u, () => sql<{ source: string }>("select distinct source from metrics_daily order by 1"))).map((r) => r.source);
    expect(await sources("mitch")).toEqual(["commslayer", "shopify"]);
    expect(await sources("sanne")).toEqual(["commslayer"]);       // CS agent in Customer Success
    expect(await sources("eva")).toEqual([]);                     // employee in Creative
    expect(await sources("jordy")).toEqual([]);                   // freelancer
    expect(await as("sanne", () => sql("select * from inventory_levels"))).toHaveLength(1); // ops.read_stock
    expect(await as("eva", () => sql("select * from inventory_levels"))).toHaveLength(0);
    await as("mitch", () => expectDenied(sql("insert into metrics_daily (source, metric, date, value) values ('shopify','x','2026-12-01',1)")));
    await db.query("insert into metrics_daily (source, metric, date, value) values ('meta','spend','2026-12-01',40)");
    expect(await sources("mitch")).toEqual(["commslayer", "meta", "shopify"]);
    expect(await sources("sanne")).toEqual(["commslayer"]);      // support does not see ad spend
  });
  it("asset library: everyone with wiki access reads it, only maintainers change it", async () => {
    await asCommit("mitch", async () => {
      await sql("insert into library_assets (title, kind, storage_path, mime) values ('Logo black', 'logo', 'a1/logo.png', 'image/png')");
      await sql("insert into storage.objects (bucket_id, name) values ('library', 'a1/logo.png')");
    });
    expect(await as("eva", () => sql("select id from library_assets"))).toHaveLength(1);    // employee: wiki.read → assets.read
    expect(await as("eva", () => sql("select name from storage.objects where bucket_id='library'"))).toHaveLength(1);
    expect(await as("sanne", () => sql("select id from library_assets"))).toHaveLength(0); // CS: no Asset Library since 18 Dec
    expect(await as("stranger", () => sql("select id from library_assets"))).toHaveLength(0);
    await as("eva", () => expectDenied(sql("insert into library_assets (title, kind, storage_path, mime) values ('x', 'other', 'x/x.png', 'image/png')")));
    await as("eva", () => expectDenied(sql("insert into storage.objects (bucket_id, name) values ('library', 'x/x.png')")));
    expect(await as("eva", () => sql("delete from library_assets returning id"))).toHaveLength(0);
    expect(await as("nick", () => sql("update library_assets set use_in_ai = true returning id"))).toHaveLength(1);
  });
  it("board groups: readable with the board, writable by its editors, tasks stay in their own board's groups", async () => {
    let creGroup = "";
    await asCommit("mitch", async () => {
      creGroup = (await sql<{ id: string }>("insert into task_groups (project_id, name) values ($1, 'This week') returning id", [ids.CRE]))[0].id;
      await sql("insert into task_groups (project_id, name) values ($1, 'Q1')", [ids.LEAD]);
    });
    expect(await as("eva", () => sql("select name from task_groups order by name"))).toEqual([{ name: "This week" }]); // Creative employee: not LEAD
    await as("eva", () => expectDenied(sql("insert into task_groups (project_id, name) values ($1, 'x')", [ids.LEAD])));
    await as("mitch", () => expect(sql("update tasks set group_id = $1 where id = $2", [creGroup, ids.mkt1])).rejects.toThrow(/another board/));
    expect(await as("mitch", () => sql("update tasks set group_id = $1, start_date = '2026-12-01', due_date = '2026-12-05' where id = $2 returning id", [creGroup, ids.cre1]))).toHaveLength(1);
  });
  it("operations, finance and marketing: each workspace only for its people; new hires see their own onboarding", async () => {
    let tpl = "", step = "", run = "";
    await asCommit("mitch", async () => {
      tpl = (await sql<{ id: string }>("insert into onboarding_templates (title) values ('Video editor') returning id"))[0].id;
      step = (await sql<{ id: string }>("insert into onboarding_steps (template_id, title) values ($1, 'Read the hub') returning id", [tpl]))[0].id;
      run = (await sql<{ id: string }>("insert into onboardings (template_id, person_id, person_name) values ($1, $2, 'Jordy') returning id", [tpl, ids.jordy]))[0].id;
      await sql("insert into onboarding_templates (title) values ('CS agent')");
      await sql("insert into tools (name, credentials_location) values ('Shopify', '1Password › Shared')");
      await sql("insert into finance_costs (name, category, amount, frequency) values ('Supabase', 'software', 25, 'monthly')");
      await sql("insert into campaigns (name) values ('Launch Q1')");
    });
    // Jordy (freelancer) sees only his own onboarding and its template, and can tick its steps.
    expect(await as("jordy", () => sql("select title from onboarding_templates"))).toEqual([{ title: "Video editor" }]);
    expect(await as("jordy", () => sql("insert into onboarding_progress (onboarding_id, step_id) values ($1, $2) returning step_id", [run, step]))).toHaveLength(1);
    expect(await as("jordy", () => sql("select * from tools"))).toHaveLength(0);
    expect(await as("eva", () => sql("select * from tools"))).toHaveLength(1);                 // employee: ops.read
    await as("eva", () => expectDenied(sql("insert into tools (name) values ('x')")));
    // Finance: founders only.
    expect(await as("eva", () => sql("select * from finance_costs"))).toHaveLength(0);
    expect(await as("nick", () => sql("select * from finance_costs"))).toHaveLength(1);
    await as("eva", () => expectDenied(sql("insert into finance_cash (date, kind, amount) values ('2026-12-01', 'balance', 1000)")));
    // Marketing: employees read, cannot write; CS agents do not see campaigns.
    expect(await as("eva", () => sql("select * from campaigns"))).toHaveLength(1);
    expect(await as("sanne", () => sql("select * from campaigns"))).toHaveLength(0);
    await as("eva", () => expectDenied(sql("insert into campaigns (name) values ('x')")));
  });
  it("custom columns and folders: board editors add columns and values, values stay on their own board; research chats are private", async () => {
    let col = "";
    await asCommit("mitch", async () => {
      col = (await sql<{ id: string }>("insert into board_columns (project_id, name, type) values ($1, 'Budget', 'money') returning id", [ids.CRE]))[0].id;
      await sql("insert into board_columns (project_id, name, type) values ($1, 'Owner sign-off', 'checkbox')", [ids.LEAD]);
      await sql("insert into project_folders (name) values ('Launch Q1')");
    });
    expect(await as("eva", () => sql("select name from board_columns"))).toEqual([{ name: "Budget" }]); // not the LEAD board
    await as("eva", () => expectDenied(sql("insert into board_columns (project_id, name, type) values ($1, 'x', 'text')", [ids.LEAD])));
    expect(await as("mitch", () => sql("insert into task_column_values (task_id, column_id, value) values ($1, $2, '120') returning task_id", [ids.cre1, col]))).toHaveLength(1);
    await as("mitch", () => expectDenied(sql("insert into task_column_values (task_id, column_id, value) values ($1, $2, '1')", [ids.mkt1, col]))); // task of another board
    expect(await as("eva", () => sql("select name from project_folders"))).toHaveLength(1);
    await as("jordy", () => expectDenied(sql("insert into project_folders (name) values ('x')")));
    // Research: only with research.use, and every chat is private to its owner.
    let chat = "";
    await asCommit("mitch", async () => {
      chat = (await sql<{ id: string }>("insert into research_chats (title) values ('Riding up') returning id"))[0].id;
      await sql("insert into research_messages (chat_id, role, content) values ($1, 'user', 'q')", [chat]);
    });
    expect(await as("nick", () => sql("select * from research_chats"))).toHaveLength(0);
    expect(await as("nick", () => sql("select * from research_messages"))).toHaveLength(0);
    await as("eva", () => expectDenied(sql("insert into research_chats (title) values ('x')")));    // employee: no research.use
    expect(await as("mitch", () => sql("select * from research_messages"))).toHaveLength(1);
  });
  it("a Super Admin linked to one department still has every right everywhere; task files and links follow the task", async () => {
    // Nick's founder role is moved to Leadership, like the live account.
    await db.query("update user_roles set department_id = $1 where user_id = $2", [ids.leadership, ids.nick]);
    try {
      expect(await as("nick", () => sql("insert into projects (key, name, department_id, visibility, created_by) values ('NCRE', 'x', $1, 'department', $2) returning id", [ids.creative, ids.nick]))).toHaveLength(1);
      expect(await as("nick", () => sql("select app.has_permission('finance.write', $1) as ok", [ids.marketing]))).toEqual([{ ok: true }]);
    } finally {
      await db.query("update user_roles set department_id = null where user_id = $1", [ids.nick]);
    }
    // A department-scoped employee does not gain rights elsewhere.
    await as("eva", () => expectDenied(sql("insert into projects (key, name, department_id, visibility, created_by) values ('EMKT', 'x', $1, 'department', $2)", [ids.marketing, ids.eva])));
    // Attachments: editors of the board add files under the task's folder; others can't see them.
    await asCommit("mitch", async () => {
      await sql("insert into task_attachments (task_id, kind, name, storage_path) values ($1, 'file', 'brief.pdf', $2)", [ids.cre1, `${ids.cre1}/brief.pdf`]);
      await sql("insert into storage.objects (bucket_id, name) values ('task-files', $1)", [`${ids.cre1}/brief.pdf`]);
      await sql("insert into task_attachments (task_id, kind, name, url) values ($1, 'link', 'Frame.io', 'https://frame.io/x')", [ids.cre1]);
      await sql("insert into entity_links (from_type, from_id, to_type, to_id, created_by) values ('task', $1, 'task', $2, $3)", [ids.cre1, ids.cre2, ids.mitch]);
    });
    expect(await as("eva", () => sql("select name from task_attachments order by name"))).toHaveLength(2);
    expect(await as("eva", () => sql("select name from storage.objects where bucket_id = 'task-files'"))).toHaveLength(1);
    expect(await as("sanne", () => sql("select name from task_attachments"))).toHaveLength(0);
    expect(await as("sanne", () => sql("select name from storage.objects where bucket_id = 'task-files'"))).toHaveLength(0);
    await as("mitch", () => expectDenied(sql("insert into task_attachments (task_id, kind, name, storage_path) values ($1, 'file', 'x', $2)", [ids.cre1, `${ids.mkt1}/x.pdf`])));
    await as("sanne", () => expectDenied(sql("insert into storage.objects (bucket_id, name) values ('task-files', $1)", [`${ids.cre1}/x.pdf`])));
    expect(await as("eva", () => sql("select to_id from entity_links where from_id = $1", [ids.cre1]))).toHaveLength(1);
  });

  it("access changes need two-step sign-in, even for a Super Admin", async () => {
    const editor = (await sql<{ id: string }>("select id from roles where key='video_editor'"))[0].id;
    await as("mitch", () => expectDenied(sql("insert into role_permissions (role_id, permission_key) values ($1, 'finance.read')", [editor])), "aal1");
    await as("mitch", () => expectDenied(sql("insert into user_roles (user_id, role_id) values ($1, $2)", [ids.jordy, editor])), "aal1");
    await as("mitch", () => expectDenied(sql("insert into invitations (email, role_id) values ('x@y.com', $1)", [editor])), "aal1");
    await as("mitch", async () => {
      await sql("insert into role_permissions (role_id, permission_key) values ($1, 'finance.read')", [editor]);
      await sql("insert into invitations (email, role_id) values ('x@y.com', $1)", [editor]);
    }, "aal2");
  });

  it("only a Super Admin edits role permissions; admins without it cannot", async () => {
    const editor = (await sql<{ id: string }>("select id from roles where key='video_editor'"))[0].id;
    await as("sanne", () => expectDenied(sql("insert into role_permissions (role_id, permission_key) values ($1, 'finance.read')", [editor])));
    expect(await as("eva", () => sql("delete from role_permissions where role_id=$1 returning 1", [editor]))).toHaveLength(0);
  });

  it("invitations are limited to 20 an hour per admin", async () => {
    const editor = (await sql<{ id: string }>("select id from roles where key='video_editor'"))[0].id;
    await as("mitch", async () => {
      for (let i = 0; i < 20; i++) await sql("insert into invitations (email, role_id, invited_by) values ($1, $2, $3)", [`p${i}@x.com`, editor, ids.mitch]);
      await expectDenied(sql("insert into invitations (email, role_id, invited_by) values ('p21@x.com', $1, $2)", [editor, ids.mitch]));
    });
  });

  it("roles as set on 18 Dec: editors get projects, studio and assets; CS only CS knowledge", async () => {
    const perms = async (key: string) => (await sql<{ k: string }>("select rp.permission_key k from role_permissions rp join roles r on r.id=rp.role_id where r.key=$1 order by 1", [key])).map((x) => x.k);
    expect(await perms("video_editor")).toEqual(["assets.read_media", "company.read", "creative.read_assigned", "projects.read", "projects.write", "studio.use", "wiki.read"]);
    expect(await perms("cs_agent")).toEqual(["company.read", "cs.read", "ops.read_stock", "wiki.read"]);
  });

  it("an invitation can grant the role in several departments", async () => {
    const editor = (await sql<{ id: string }>("select id from roles where key='video_editor'"))[0].id;
    await sql("insert into invitations (email, role_id, department_id, extra_department_ids) values ('ed@x.com', $1, $2, array[$3]::uuid[])", [editor, ids.creative, ids.marketing]);
    const u = (await sql<{ id: string }>("insert into auth.users (email) values ('ed@x.com') returning id"))[0].id;
    const r = await sql<{ department_id: string }>("select department_id from user_roles where user_id=$1 order by department_id", [u]);
    expect(r.map((x) => x.department_id).sort()).toEqual([ids.creative, ids.marketing].sort());
    await sql("delete from auth.users where id=$1", [u]);
  });

  it("video editors see brand and product media, not documents — files included", async () => {
    const editor = (await sql<{ id: string }>("select id from roles where key='video_editor'"))[0].id;
    await asCommit("mitch", async () => {
      await sql("insert into library_assets (title, kind, storage_path, mime) values ('Black boxer', 'product_photo', 'm1/boxer.jpg', 'image/jpeg'), ('Contract', 'document', 'm2/contract.pdf', 'application/pdf')");
      await sql("insert into storage.objects (bucket_id, name) values ('library', 'm1/boxer.jpg'), ('library', 'm2/contract.pdf')");
      await sql("insert into user_roles (user_id, role_id, department_id) values ($1, $2, $3)", [ids.jordy, editor, ids.creative]);
    });
    const titles = (await as("jordy", () => sql<{ title: string }>("select title from library_assets order by title"))).map((r) => r.title);
    expect(titles).toContain("Black boxer");
    expect(titles).not.toContain("Contract");
    const files = (await as("jordy", () => sql<{ name: string }>("select name from storage.objects where bucket_id='library'"))).map((r) => r.name);
    expect(files).toContain("m1/boxer.jpg");
    expect(files).not.toContain("m2/contract.pdf");
    await asCommit("mitch", () => sql("delete from user_roles where user_id=$1 and role_id=$2", [ids.jordy, editor]));
  });
});

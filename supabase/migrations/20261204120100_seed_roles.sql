-- LEAFS OS — reference data: permissions, system roles, departments, default workflow.
-- Matches the role matrix in the architecture document (4 Dec 2026).

insert into public.permissions (key, module, description) values
  ('*',                           'system',        'Everything (Super Admin)'),
  ('admin.users.read',            'admin',         'See users, invitations and role assignments'),
  ('admin.users.manage',          'admin',         'Invite, edit and deactivate users'),
  ('admin.roles.manage',          'admin',         'Assign roles to users'),
  ('admin.audit.read',            'admin',         'Read the audit log'),
  ('directory.read',              'people',        'See the employee directory'),
  ('people.team.read',            'people',        'See own team''s non-sensitive people data'),
  ('people.sensitive.read',       'people',        'See sensitive employee records'),
  ('projects.read',               'work',          'Read projects in scope'),
  ('projects.write',              'work',          'Edit projects and tasks in scope'),
  ('projects.create',             'work',          'Create projects in scope'),
  ('projects.read_all',           'work',          'Read every project'),
  ('projects.write_all',          'work',          'Edit every project'),
  ('links.read_all',              'work',          'Read every link between records'),
  ('commandcenter.read',          'commandcenter', 'Command Center in scope'),
  ('commandcenter.read_marketing','commandcenter', 'Marketing figures in the Command Center'),
  ('finance.read',                'finance',       'Finance workspace'),
  ('finance.read_department_budget','finance',     'Budget of own department'),
  ('creative.read',               'creative',      'Creative Studio in scope'),
  ('creative.read_assigned',      'creative',      'Only creatives assigned to you'),
  ('creative.approve',            'creative',      'Approve or reject creatives'),
  ('marketing.read',              'marketing',     'Marketing workspace'),
  ('marketing.write',             'marketing',     'Edit campaigns, budgets and experiments'),
  ('cs.read',                     'cs',            'Customer Success workspace'),
  ('ops.read',                    'operations',    'Operations workspace'),
  ('ops.read_stock',              'operations',    'Read stock levels'),
  ('wiki.read',                   'knowledge',     'Read the wiki'),
  ('wiki.write',                  'knowledge',     'Write wiki pages');

insert into public.roles (key, name, description, is_system) values
  ('founder',             'Founder / Super Admin',  'Full access to every department and all company data', true),
  ('department_manager',  'Department Manager',     'Leads a department; assign with a department', true),
  ('employee',            'Employee',               'Works inside a department; assign with a department', true),
  ('creative_strategist', 'Creative Strategist',    'Owns briefs, angles and creative approvals', true),
  ('video_editor',        'Video Editor',           'Works on assigned creatives only', true),
  ('media_buyer',         'Media Buyer',            'Runs campaigns; reads marketing figures', true),
  ('cs_agent',            'Customer Success Agent', 'Handles customer success work', true),
  ('freelancer',          'Freelancer',             'Sees only assigned projects and tasks', true),
  ('external_partner',    'External Partner',       'Sees only what is explicitly shared', true);

insert into public.role_permissions (role_id, permission_key)
select r.id, p.key
from public.roles r
join (values
  ('founder', '*'),
  ('department_manager', 'projects.read'), ('department_manager', 'projects.write'), ('department_manager', 'projects.create'),
  ('department_manager', 'directory.read'), ('department_manager', 'people.team.read'),
  ('department_manager', 'commandcenter.read'), ('department_manager', 'finance.read_department_budget'),
  ('department_manager', 'creative.read'), ('department_manager', 'creative.approve'),
  ('department_manager', 'marketing.read'), ('department_manager', 'marketing.write'),
  ('department_manager', 'cs.read'), ('department_manager', 'ops.read'),
  ('department_manager', 'wiki.read'), ('department_manager', 'wiki.write'),
  ('employee', 'projects.read'), ('employee', 'projects.write'), ('employee', 'projects.create'),
  ('employee', 'directory.read'), ('employee', 'creative.read'), ('employee', 'marketing.read'),
  ('employee', 'cs.read'), ('employee', 'ops.read'), ('employee', 'wiki.read'),
  ('creative_strategist', 'projects.read'), ('creative_strategist', 'projects.write'), ('creative_strategist', 'projects.create'),
  ('creative_strategist', 'directory.read'), ('creative_strategist', 'creative.read'), ('creative_strategist', 'creative.approve'),
  ('creative_strategist', 'marketing.read'), ('creative_strategist', 'wiki.read'),
  ('video_editor', 'creative.read_assigned'), ('video_editor', 'wiki.read'),
  ('media_buyer', 'projects.read'), ('media_buyer', 'directory.read'), ('media_buyer', 'commandcenter.read_marketing'),
  ('media_buyer', 'creative.read'), ('media_buyer', 'marketing.read'), ('media_buyer', 'marketing.write'), ('media_buyer', 'wiki.read'),
  ('cs_agent', 'projects.read'), ('cs_agent', 'projects.write'), ('cs_agent', 'directory.read'),
  ('cs_agent', 'cs.read'), ('cs_agent', 'ops.read_stock'), ('cs_agent', 'wiki.read')
) as m(role_key, perm) on m.role_key = r.key
join public.permissions p on p.key = m.perm;

insert into public.departments (slug, name) values
  ('leadership', 'Leadership'),
  ('creative', 'Creative'),
  ('marketing', 'Marketing'),
  ('customer-success', 'Customer Success'),
  ('operations', 'Operations'),
  ('finance', 'Finance');

insert into public.statuses (project_id, name, category, position, color) values
  (null, 'Backlog',     'todo',        0, '#8a918d'),
  (null, 'To do',       'todo',        1, '#5f6663'),
  (null, 'In progress', 'in_progress', 2, '#1d6b3a'),
  (null, 'In review',   'review',      3, '#b37a00'),
  (null, 'Done',        'done',        4, '#005c28'),
  (null, 'Canceled',    'canceled',    5, '#8a918d');

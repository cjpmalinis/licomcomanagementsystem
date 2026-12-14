-- LIGAO COMMUNITY COLLEGE
-- Student and Academic Management System
-- Run this script in Supabase SQL Editor using the project owner account.
-- Review and test in a non-production project before importing real student data.

create extension if not exists pgcrypto;

do $$ begin
  create type public.app_role as enum ('admin','registrar','teacher','student');
exception when duplicate_object then null; end $$;

do $$ begin
  create type public.attendance_status as enum ('present','late','absent','excused');
exception when duplicate_object then null; end $$;

create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  full_name text not null default '',
  email text not null default '',
  role public.app_role not null default 'student',
  is_active boolean not null default true,
  created_at timestamptz not null default now()
);

create table if not exists public.courses (
  id uuid primary key default gen_random_uuid(),
  code text not null unique,
  name text not null unique,
  is_active boolean not null default true,
  created_at timestamptz not null default now()
);

create table if not exists public.academic_years (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  semester text not null check (semester in ('1st Semester','2nd Semester','Summer')),
  starts_on date,
  ends_on date,
  is_current boolean not null default false,
  created_at timestamptz not null default now(),
  unique(name,semester)
);

create table if not exists public.sections (
  id uuid primary key default gen_random_uuid(),
  course_id uuid not null references public.courses(id),
  year_level smallint not null check (year_level between 1 and 6),
  section_code text not null,
  academic_year_id uuid references public.academic_years(id),
  created_at timestamptz not null default now(),
  unique(course_id,year_level,section_code,academic_year_id)
);

create table if not exists public.students (
  id uuid primary key default gen_random_uuid(),
  profile_id uuid unique references public.profiles(id) on delete set null,
  student_number text not null unique,
  first_name text not null,
  middle_name text,
  last_name text not null,
  birth_date date,
  sex text,
  email text,
  mobile_number text,
  address text,
  guardian_name text,
  guardian_contact text,
  course_id uuid references public.courses(id),
  year_level smallint check (year_level between 1 and 6),
  student_status text not null default 'regular'
    check (student_status in ('regular','irregular','transferred','graduated','dropped','loa')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.subjects (
  id uuid primary key default gen_random_uuid(),
  code text not null unique,
  title text not null,
  description text,
  units numeric(4,1) not null default 3 check (units >= 0),
  year_level smallint check (year_level between 1 and 6),
  semester text check (semester in ('1st Semester','2nd Semester','Summer')),
  course_id uuid references public.courses(id),
  prerequisite_subject_id uuid references public.subjects(id),
  is_active boolean not null default true,
  created_at timestamptz not null default now()
);

create table if not exists public.subject_offerings (
  id uuid primary key default gen_random_uuid(),
  subject_id uuid not null references public.subjects(id),
  academic_year_id uuid not null references public.academic_years(id),
  section_id uuid references public.sections(id),
  section_code text not null,
  instructor_id uuid references public.profiles(id),
  max_students integer check (max_students is null or max_students > 0),
  is_open boolean not null default true,
  created_at timestamptz not null default now(),
  unique(subject_id,academic_year_id,section_code)
);

create table if not exists public.class_schedules (
  id uuid primary key default gen_random_uuid(),
  subject_offering_id uuid not null references public.subject_offerings(id) on delete cascade,
  day_of_week smallint not null check (day_of_week between 0 and 6),
  starts_at time not null,
  ends_at time not null,
  room text,
  created_at timestamptz not null default now(),
  check (ends_at > starts_at)
);

create table if not exists public.enrollments (
  id uuid primary key default gen_random_uuid(),
  student_id uuid not null references public.students(id) on delete cascade,
  academic_year_id uuid not null references public.academic_years(id),
  status text not null default 'enrolled' check (status in ('enrolled','pending','cancelled','completed')),
  enrolled_at timestamptz not null default now(),
  unique(student_id,academic_year_id)
);

create table if not exists public.enrollment_subjects (
  id uuid primary key default gen_random_uuid(),
  enrollment_id uuid not null references public.enrollments(id) on delete cascade,
  subject_offering_id uuid not null references public.subject_offerings(id),
  status text not null default 'enrolled' check (status in ('enrolled','dropped','completed')),
  created_at timestamptz not null default now(),
  unique(enrollment_id,subject_offering_id)
);

create table if not exists public.attendance (
  id uuid primary key default gen_random_uuid(),
  student_id uuid not null references public.students(id) on delete cascade,
  subject_offering_id uuid not null references public.subject_offerings(id),
  attendance_date date not null default current_date,
  status public.attendance_status not null,
  method text not null default 'manual' check (method in ('manual','qr')),
  recorded_by uuid references public.profiles(id),
  remarks text,
  created_at timestamptz not null default now(),
  unique(student_id,subject_offering_id,attendance_date)
);

create table if not exists public.grades (
  id uuid primary key default gen_random_uuid(),
  student_id uuid not null references public.students(id) on delete cascade,
  subject_offering_id uuid not null references public.subject_offerings(id),
  component text not null,
  score numeric(7,2) not null,
  max_score numeric(7,2),
  remarks text,
  recorded_by uuid references public.profiles(id),
  created_at timestamptz not null default now()
);

create table if not exists public.audit_logs (
  id bigint generated always as identity primary key,
  actor_id uuid references public.profiles(id),
  action text not null,
  table_name text not null,
  record_id text,
  details jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create index if not exists idx_students_course on public.students(course_id,year_level);
create index if not exists idx_offerings_instructor on public.subject_offerings(instructor_id);
create index if not exists idx_enrollment_student on public.enrollments(student_id,academic_year_id);
create index if not exists idx_attendance_date on public.attendance(attendance_date,subject_offering_id);
create index if not exists idx_grades_student on public.grades(student_id,subject_offering_id);

-- Seed the eight college programs. Safe to re-run.
insert into public.courses(code,name) values
 ('BSED-MATH','BSED MATH'),
 ('BSED-SOCSTUD','BSED SOCIAL STUDIES'),
 ('BSED-VALUES','BSED VALUES EDUCATION'),
 ('BSED-ENGLISH','BSED ENGLISH'),
 ('BSED-FILIPINO','BSED FILIPINO'),
 ('BEED','BEED'),
 ('BECED','BECED'),
 ('AB-ECON','AB ECONOMICS')
on conflict (code) do update set name=excluded.name;

-- Profile creation trigger: newly registered Auth users get a default student role.
create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = public
as $$
begin
  insert into public.profiles(id,full_name,email,role)
  values(new.id,coalesce(new.raw_user_meta_data->>'full_name',''),coalesce(new.email,''),'student')
  on conflict (id) do nothing;
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created after insert on auth.users
for each row execute procedure public.handle_new_user();

create or replace function public.current_role()
returns public.app_role language sql stable security definer set search_path=public
as $$ select role from public.profiles where id=auth.uid() and is_active=true $$;

create or replace function public.is_staff()
returns boolean language sql stable security definer set search_path=public
as $$ select coalesce(public.current_role() in ('admin','registrar','teacher'),false) $$;

create or replace function public.is_admin_or_registrar()
returns boolean language sql stable security definer set search_path=public
as $$ select coalesce(public.current_role() in ('admin','registrar'),false) $$;

create or replace function public.is_assigned_teacher(offering uuid)
returns boolean language sql stable security definer set search_path=public
as $$ select exists(select 1 from public.subject_offerings so where so.id=offering and so.instructor_id=auth.uid()) $$;

-- RLS
alter table public.profiles enable row level security;
alter table public.courses enable row level security;
alter table public.academic_years enable row level security;
alter table public.sections enable row level security;
alter table public.students enable row level security;
alter table public.subjects enable row level security;
alter table public.subject_offerings enable row level security;
alter table public.class_schedules enable row level security;
alter table public.enrollments enable row level security;
alter table public.enrollment_subjects enable row level security;
alter table public.attendance enable row level security;
alter table public.grades enable row level security;
alter table public.audit_logs enable row level security;

-- Drop/recreate policies to allow safe reapplication.
do $$ declare p record; begin
  for p in select schemaname,tablename,policyname from pg_policies where schemaname='public'
  loop execute format('drop policy if exists %I on %I.%I',p.policyname,p.schemaname,p.tablename); end loop;
end $$;

create policy "profiles self or admin" on public.profiles for select to authenticated
using (id=auth.uid() or public.current_role()='admin');
create policy "admin updates profiles" on public.profiles for update to authenticated
using (public.current_role()='admin') with check (public.current_role()='admin');

create policy "courses readable" on public.courses for select to authenticated using (true);
create policy "registrar manages courses" on public.courses for all to authenticated
using (public.is_admin_or_registrar()) with check (public.is_admin_or_registrar());

create policy "academic years readable" on public.academic_years for select to authenticated using (true);
create policy "registrar manages academic years" on public.academic_years for all to authenticated
using (public.is_admin_or_registrar()) with check (public.is_admin_or_registrar());

create policy "sections readable" on public.sections for select to authenticated using (true);
create policy "registrar manages sections" on public.sections for all to authenticated
using (public.is_admin_or_registrar()) with check (public.is_admin_or_registrar());

create policy "students staff or own" on public.students for select to authenticated
using (public.is_staff() or profile_id=auth.uid());
create policy "registrar manages students" on public.students for all to authenticated
using (public.is_admin_or_registrar()) with check (public.is_admin_or_registrar());

create policy "subjects readable" on public.subjects for select to authenticated using (true);
create policy "registrar manages subjects" on public.subjects for all to authenticated
using (public.is_admin_or_registrar()) with check (public.is_admin_or_registrar());

create policy "offerings readable" on public.subject_offerings for select to authenticated
using (public.is_staff() or exists(
  select 1 from public.enrollment_subjects es
  join public.enrollments e on e.id=es.enrollment_id
  join public.students s on s.id=e.student_id
  where es.subject_offering_id=id and s.profile_id=auth.uid()
));
create policy "registrar manages offerings" on public.subject_offerings for all to authenticated
using (public.is_admin_or_registrar()) with check (public.is_admin_or_registrar());

create policy "schedules readable" on public.class_schedules for select to authenticated using (true);
create policy "registrar manages schedules" on public.class_schedules for all to authenticated
using (public.is_admin_or_registrar()) with check (public.is_admin_or_registrar());

create policy "enrollments visible" on public.enrollments for select to authenticated
using (public.is_staff() or exists(select 1 from public.students s where s.id=student_id and s.profile_id=auth.uid()));
create policy "registrar manages enrollments" on public.enrollments for all to authenticated
using (public.is_admin_or_registrar()) with check (public.is_admin_or_registrar());

create policy "enrollment subjects visible" on public.enrollment_subjects for select to authenticated
using (public.is_staff() or exists(
  select 1 from public.enrollments e join public.students s on s.id=e.student_id
  where e.id=enrollment_id and s.profile_id=auth.uid()
));
create policy "registrar manages enrollment subjects" on public.enrollment_subjects for all to authenticated
using (public.is_admin_or_registrar()) with check (public.is_admin_or_registrar());

create policy "attendance visible" on public.attendance for select to authenticated
using (public.is_staff() or exists(select 1 from public.students s where s.id=student_id and s.profile_id=auth.uid()));
create policy "teachers record assigned attendance" on public.attendance for insert to authenticated
with check (public.is_admin_or_registrar() or (public.current_role()='teacher' and public.is_assigned_teacher(subject_offering_id)));
create policy "teachers update assigned attendance" on public.attendance for update to authenticated
using (public.is_admin_or_registrar() or (public.current_role()='teacher' and public.is_assigned_teacher(subject_offering_id)))
with check (public.is_admin_or_registrar() or (public.current_role()='teacher' and public.is_assigned_teacher(subject_offering_id)));

create policy "grades visible" on public.grades for select to authenticated
using (public.is_staff() or exists(select 1 from public.students s where s.id=student_id and s.profile_id=auth.uid()));
create policy "teachers insert assigned grades" on public.grades for insert to authenticated
with check (public.is_admin_or_registrar() or (public.current_role()='teacher' and public.is_assigned_teacher(subject_offering_id)));
create policy "teachers update assigned grades" on public.grades for update to authenticated
using (public.is_admin_or_registrar() or (public.current_role()='teacher' and public.is_assigned_teacher(subject_offering_id)))
with check (public.is_admin_or_registrar() or (public.current_role()='teacher' and public.is_assigned_teacher(subject_offering_id)));

create policy "audit admin read" on public.audit_logs for select to authenticated using (public.current_role()='admin');
create policy "authenticated audit insert" on public.audit_logs for insert to authenticated with check (actor_id=auth.uid());

-- IMPORTANT FIRST ADMIN SETUP:
-- 1. Create the first user in Supabase Authentication > Users.
-- 2. Find that user's UUID in Authentication > Users.
-- 3. Run this command after replacing the UUID and name:
-- update public.profiles set role='admin', full_name='System Administrator'
-- where id='00000000-0000-0000-0000-000000000000';
--
-- Add Registrar, Teacher, and Student Auth users in Supabase Auth.
-- Then update their profiles.role and create the matching students row with profile_id
-- for student self-service access. Never expose the service-role key in the frontend.

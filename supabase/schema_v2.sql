-- ============================================================
-- LIGAO COMMUNITY COLLEGE
-- STUDENT AND ACADEMIC MANAGEMENT SYSTEM (LCC-SAMS)
-- Consolidated Supabase schema — Version 2
--
-- Run this entire file in Supabase SQL Editor.
-- Designed for a fresh project; safe to re-run for this schema.
-- This script does NOT drop tables or delete records.
-- ============================================================

create extension if not exists pgcrypto;

-- 1. ENUM TYPES
do $$ begin
  create type public.app_role as enum ('admin','registrar','teacher','student');
exception when duplicate_object then null;
end $$;

do $$ begin
  create type public.attendance_status as enum ('present','late','absent','excused');
exception when duplicate_object then null;
end $$;

-- 2. CORE TABLES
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
  unique(name, semester),
  check (starts_on is null or ends_on is null or ends_on >= starts_on)
);

create table if not exists public.sections (
  id uuid primary key default gen_random_uuid(),
  course_id uuid not null references public.courses(id),
  year_level smallint not null check (year_level between 1 and 6),
  section_code text not null,
  academic_year_id uuid not null references public.academic_years(id),
  created_at timestamptz not null default now(),
  unique(course_id, year_level, section_code, academic_year_id)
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
  unique(subject_id, academic_year_id, section_code)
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
  status text not null default 'enrolled'
    check (status in ('enrolled','pending','cancelled','completed')),
  enrolled_at timestamptz not null default now(),
  unique(student_id, academic_year_id)
);

create table if not exists public.enrollment_subjects (
  id uuid primary key default gen_random_uuid(),
  enrollment_id uuid not null references public.enrollments(id) on delete cascade,
  subject_offering_id uuid not null references public.subject_offerings(id),
  status text not null default 'enrolled'
    check (status in ('enrolled','dropped','completed')),
  created_at timestamptz not null default now(),
  unique(enrollment_id, subject_offering_id)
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
  unique(student_id, subject_offering_id, attendance_date)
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
  created_at timestamptz not null default now(),
  check (max_score is null or max_score > 0)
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

-- 3. INDEXES
create index if not exists idx_students_course on public.students(course_id, year_level);
create index if not exists idx_students_profile on public.students(profile_id);
create index if not exists idx_offerings_instructor on public.subject_offerings(instructor_id);
create index if not exists idx_offerings_period_section on public.subject_offerings(academic_year_id, section_id);
create index if not exists idx_sections_course_year_period on public.sections(course_id, year_level, academic_year_id);
create index if not exists idx_enrollment_student on public.enrollments(student_id, academic_year_id);
create index if not exists idx_enrollment_subject_offering on public.enrollment_subjects(subject_offering_id);
create index if not exists idx_attendance_date on public.attendance(attendance_date, subject_offering_id);
create index if not exists idx_attendance_student on public.attendance(student_id);
create index if not exists idx_grades_student on public.grades(student_id, subject_offering_id);

-- 4. LIGAO COMMUNITY COLLEGE PROGRAMS
insert into public.courses(code, name) values
 ('BSED-MATH','BSED MATH'),
 ('BSED-SOCSTUD','BSED SOCIAL STUDIES'),
 ('BSED-VALUES','BSED VALUES EDUCATION'),
 ('BSED-ENGLISH','BSED ENGLISH'),
 ('BSED-FILIPINO','BSED FILIPINO'),
 ('BEED','BEED'),
 ('BECED','BECED'),
 ('AB-ECON','AB ECONOMICS')
on conflict (code) do update set name = excluded.name;

-- 5. AUTH PROFILE TRIGGER
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.profiles (id, full_name, email, role)
  values (
    new.id,
    coalesce(new.raw_user_meta_data->>'full_name', ''),
    coalesce(new.email, ''),
    'student'
  )
  on conflict (id) do nothing;
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
after insert on auth.users
for each row execute procedure public.handle_new_user();

-- 6. UPDATED_AT TRIGGER
create or replace function public.set_updated_at()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

drop trigger if exists set_students_updated_at on public.students;
create trigger set_students_updated_at
before update on public.students
for each row execute procedure public.set_updated_at();

-- 7. SECURITY HELPER FUNCTIONS
-- SECURITY DEFINER helpers avoid recursive RLS policy evaluation.
create or replace function public.current_role()
returns public.app_role
language sql
stable
security definer
set search_path = public
as $$
  select p.role
  from public.profiles p
  where p.id = auth.uid() and p.is_active = true
  limit 1
$$;

create or replace function public.is_admin_or_registrar()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select coalesce(public.current_role() in ('admin','registrar'), false)
$$;

create or replace function public.is_teacher()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select coalesce(public.current_role() = 'teacher', false)
$$;

create or replace function public.is_enrolled_student(p_student_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.students s
    where s.id = p_student_id and s.profile_id = auth.uid()
  )
$$;

create or replace function public.teacher_has_offering(p_offering_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.subject_offerings so
    where so.id = p_offering_id and so.instructor_id = auth.uid()
  )
$$;

create or replace function public.teacher_has_student(p_student_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.enrollment_subjects es
    join public.enrollments e on e.id = es.enrollment_id
    join public.subject_offerings so on so.id = es.subject_offering_id
    where e.student_id = p_student_id
      and e.status = 'enrolled'
      and es.status = 'enrolled'
      and so.instructor_id = auth.uid()
  )
$$;

-- 8. ENABLE ROW LEVEL SECURITY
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

-- 9. POLICIES
-- Drop only this application's named policies. Do not remove unrelated policies.
drop policy if exists "profiles self admin registrar read" on public.profiles;
drop policy if exists "profiles admin update" on public.profiles;
drop policy if exists "courses authenticated read" on public.courses;
drop policy if exists "courses registrar manage" on public.courses;
drop policy if exists "academic years authenticated read" on public.academic_years;
drop policy if exists "academic years registrar manage" on public.academic_years;
drop policy if exists "sections authenticated read" on public.sections;
drop policy if exists "sections registrar manage" on public.sections;
drop policy if exists "students permitted read" on public.students;
drop policy if exists "students registrar manage" on public.students;
drop policy if exists "subjects authenticated read" on public.subjects;
drop policy if exists "subjects registrar manage" on public.subjects;
drop policy if exists "offerings permitted read" on public.subject_offerings;
drop policy if exists "offerings registrar manage" on public.subject_offerings;
drop policy if exists "schedules permitted read" on public.class_schedules;
drop policy if exists "schedules registrar manage" on public.class_schedules;
drop policy if exists "enrollments permitted read" on public.enrollments;
drop policy if exists "enrollments registrar manage" on public.enrollments;
drop policy if exists "enrollment subjects permitted read" on public.enrollment_subjects;
drop policy if exists "enrollment subjects registrar manage" on public.enrollment_subjects;
drop policy if exists "attendance permitted read" on public.attendance;
drop policy if exists "attendance staff insert" on public.attendance;
drop policy if exists "attendance staff update" on public.attendance;
drop policy if exists "grades permitted read" on public.grades;
drop policy if exists "grades staff insert" on public.grades;
drop policy if exists "grades staff update" on public.grades;
drop policy if exists "audit admin read" on public.audit_logs;
drop policy if exists "audit actor insert" on public.audit_logs;

-- Profiles: users can read their own profile; admin and registrar can see staff directory.
create policy "profiles self admin registrar read"
on public.profiles for select to authenticated
using (id = auth.uid() or public.is_admin_or_registrar());

create policy "profiles admin update"
on public.profiles for update to authenticated
using (public.current_role() = 'admin')
with check (public.current_role() = 'admin');

-- Reference/catalog tables.
create policy "courses authenticated read"
on public.courses for select to authenticated using (true);
create policy "courses registrar manage"
on public.courses for all to authenticated
using (public.is_admin_or_registrar())
with check (public.is_admin_or_registrar());

create policy "academic years authenticated read"
on public.academic_years for select to authenticated using (true);
create policy "academic years registrar manage"
on public.academic_years for all to authenticated
using (public.is_admin_or_registrar())
with check (public.is_admin_or_registrar());

create policy "sections authenticated read"
on public.sections for select to authenticated using (true);
create policy "sections registrar manage"
on public.sections for all to authenticated
using (public.is_admin_or_registrar())
with check (public.is_admin_or_registrar());

create policy "subjects authenticated read"
on public.subjects for select to authenticated using (true);
create policy "subjects registrar manage"
on public.subjects for all to authenticated
using (public.is_admin_or_registrar())
with check (public.is_admin_or_registrar());

-- Student profiles: Registrar/Admin see all; students see their own row;
-- teachers see only students enrolled in their assigned offerings.
create policy "students permitted read"
on public.students for select to authenticated
using (
  public.is_admin_or_registrar()
  or public.is_enrolled_student(id)
  or (public.is_teacher() and public.teacher_has_student(id))
);

create policy "students registrar manage"
on public.students for all to authenticated
using (public.is_admin_or_registrar())
with check (public.is_admin_or_registrar());

-- Subject offerings: staff see assigned classes / registrar-managed classes;
-- students see only the offerings in which they are enrolled.
create policy "offerings permitted read"
on public.subject_offerings for select to authenticated
using (
  public.is_admin_or_registrar()
  or (public.is_teacher() and instructor_id = auth.uid())
  or exists (
    select 1
    from public.enrollment_subjects es
    join public.enrollments e on e.id = es.enrollment_id
    join public.students s on s.id = e.student_id
    where es.subject_offering_id = subject_offerings.id
      and es.status = 'enrolled'
      and e.status = 'enrolled'
      and s.profile_id = auth.uid()
  )
);

create policy "offerings registrar manage"
on public.subject_offerings for all to authenticated
using (public.is_admin_or_registrar())
with check (public.is_admin_or_registrar());

create policy "schedules permitted read"
on public.class_schedules for select to authenticated
using (
  public.is_admin_or_registrar()
  or public.teacher_has_offering(subject_offering_id)
  or exists (
    select 1
    from public.enrollment_subjects es
    join public.enrollments e on e.id = es.enrollment_id
    join public.students s on s.id = e.student_id
    where es.subject_offering_id = class_schedules.subject_offering_id
      and es.status = 'enrolled'
      and e.status = 'enrolled'
      and s.profile_id = auth.uid()
  )
);

create policy "schedules registrar manage"
on public.class_schedules for all to authenticated
using (public.is_admin_or_registrar())
with check (public.is_admin_or_registrar());

-- Enrollment visibility is limited to Registrar/Admin, the enrolled student,
-- and instructors of the student's enrolled subject offerings.
create policy "enrollments permitted read"
on public.enrollments for select to authenticated
using (
  public.is_admin_or_registrar()
  or public.is_enrolled_student(student_id)
  or (public.is_teacher() and public.teacher_has_student(student_id))
);

create policy "enrollments registrar manage"
on public.enrollments for all to authenticated
using (public.is_admin_or_registrar())
with check (public.is_admin_or_registrar());

create policy "enrollment subjects permitted read"
on public.enrollment_subjects for select to authenticated
using (
  public.is_admin_or_registrar()
  or exists (
    select 1 from public.enrollments e
    where e.id = enrollment_subjects.enrollment_id
      and (
        public.is_enrolled_student(e.student_id)
        or (public.is_teacher() and public.teacher_has_student(e.student_id))
      )
  )
);

create policy "enrollment subjects registrar manage"
on public.enrollment_subjects for all to authenticated
using (public.is_admin_or_registrar())
with check (public.is_admin_or_registrar());

-- Attendance: students can see their own; teachers can see/write only assigned classes.
create policy "attendance permitted read"
on public.attendance for select to authenticated
using (
  public.is_admin_or_registrar()
  or public.is_enrolled_student(student_id)
  or (public.is_teacher() and public.teacher_has_offering(subject_offering_id))
);

create policy "attendance staff insert"
on public.attendance for insert to authenticated
with check (
  public.is_admin_or_registrar()
  or (public.is_teacher() and public.teacher_has_offering(subject_offering_id))
);

create policy "attendance staff update"
on public.attendance for update to authenticated
using (
  public.is_admin_or_registrar()
  or (public.is_teacher() and public.teacher_has_offering(subject_offering_id))
)
with check (
  public.is_admin_or_registrar()
  or (public.is_teacher() and public.teacher_has_offering(subject_offering_id))
);

-- Grades: students can see their own; teachers can manage grades for assigned classes.
create policy "grades permitted read"
on public.grades for select to authenticated
using (
  public.is_admin_or_registrar()
  or public.is_enrolled_student(student_id)
  or (public.is_teacher() and public.teacher_has_offering(subject_offering_id))
);

create policy "grades staff insert"
on public.grades for insert to authenticated
with check (
  public.is_admin_or_registrar()
  or (public.is_teacher() and public.teacher_has_offering(subject_offering_id))
);

create policy "grades staff update"
on public.grades for update to authenticated
using (
  public.is_admin_or_registrar()
  or (public.is_teacher() and public.teacher_has_offering(subject_offering_id))
)
with check (
  public.is_admin_or_registrar()
  or (public.is_teacher() and public.teacher_has_offering(subject_offering_id))
);

create policy "audit admin read"
on public.audit_logs for select to authenticated
using (public.current_role() = 'admin');

create policy "audit actor insert"
on public.audit_logs for insert to authenticated
with check (actor_id = auth.uid());

-- 10. GRANTS
-- RLS remains the row-level security boundary. These grants allow the
-- Supabase authenticated API role to reach the tables and apply RLS policies.
grant usage on schema public to authenticated;
grant select, insert, update, delete on
  public.profiles,
  public.courses,
  public.academic_years,
  public.sections,
  public.students,
  public.subjects,
  public.subject_offerings,
  public.class_schedules,
  public.enrollments,
  public.enrollment_subjects,
  public.attendance,
  public.grades,
  public.audit_logs
to authenticated;
grant usage, select on all sequences in schema public to authenticated;

-- 11. POST-INSTALL VERIFICATION
-- This query should return the 13 application tables.
select table_name
from information_schema.tables
where table_schema = 'public'
  and table_type = 'BASE TABLE'
  and table_name in (
    'profiles','courses','academic_years','sections','students','subjects',
    'subject_offerings','class_schedules','enrollments','enrollment_subjects',
    'attendance','grades','audit_logs'
  )
order by table_name;

-- 12. FIRST ADMIN ACCOUNT
-- First create the administrator through Supabase Dashboard > Authentication > Users.
-- Then copy the user's UUID and run this separately, replacing the placeholder:
--
-- update public.profiles
-- set role = 'admin', full_name = 'LCC System Administrator'
-- where id = 'PASTE-AUTH-USER-UUID-HERE';
--
-- Create Registrar/Teacher/Student Auth users through Supabase Auth.
-- The trigger creates a profile with default role 'student'.
-- Then update staff roles, e.g.:
--
-- update public.profiles set role = 'registrar', full_name = 'Registrar Name'
-- where email = 'registrar@example.com';
--
-- update public.profiles set role = 'teacher', full_name = 'Instructor Name'
-- where email = 'teacher@example.com';
--
-- Link a student login to a student record:
--
-- update public.students
-- set profile_id = (select id from public.profiles where email = 'student@example.com')
-- where student_number = 'LCC-2026-0001';

-- END OF LCC-SAMS CONSOLIDATED SCHEMA
